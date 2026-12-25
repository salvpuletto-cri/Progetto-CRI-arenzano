import { NextResponse } from "next/server";
import { getAdminClient, listAllUserEmails, listSubscribers, requireAdmin } from "@/lib/server/supabase-admin";
import { renderVolunteerEmailHtml } from "@/lib/server/email-template";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Email di gruppo ai volontari iscritti (aggiornamenti app), via Brevo (gratuito, mittente brevosend.com senza dominio proprio).
// Solo amministratore (ADMIN_EMAILS + sessione Supabase valida).
// GET: stato configurazione + oggetto/testo predefiniti (prima mail).
// POST {action:"preview"}: conteggio destinatari, nessun invio.
// POST {action:"test", subject, text, confirm:true}: prova solo all'admin loggato.
// POST {action:"send", subject, text, confirm:true}: invio a tutti,
// una email per destinatario (indirizzi non esposti tra volontari).
// Limite Brevo gratuito: 300 email/giorno. Oltre 250 iscritti l'invio
// viene bloccato con avviso, per non lasciare fuori qualcuno a metà.

const DEFAULT_SUBJECT =
  "Turni 118: novità nell'app — viabilità A10, archivio checklist e secondo equipaggio";
const DEFAULT_TEXT = `Ciao a tutti,

nell'app Turni 118 ci sono alcune novità:

- Scheda Viabilità: chiusure e traffico intorno alla sede, con in evidenza le chiusure autostradali A10 (tratti Arenzano–allacciamento A26 e Arenzano–Varazze). A inizio turno (08:00, 14:00 o 20:00), se la squadra è di almeno due persone e risultano problemi, l'app pubblica un avviso in Bacheca con banner in evidenza. Dalla scheda potete anche toccare «Controlla ora» e attivare le notifiche viabilità sul telefono.
- Archivio checklist: le checklist chiuse restano consultabili, con PDF scaricabile e firma di chi ha chiuso il turno.
- Checklist per ambulanza: quella della 3091 è definitiva, verificata sul mezzo; quelle di 3092 e 6096 per ora sono provvisorie, uguali alla 3091, e le verificheremo in sede mezzo per mezzo.
- Secondo equipaggio: quando serve, è possibile segnare anche un secondo equipaggio sul turno.

App: https://progetto-cri-arenzano.vercel.app

Se qualcosa non vi torna o trovate un problema, segnalatemelo pure: serve a migliorare l'app per tutti.

Grazie,
Salvatore`;

const MAX_RECIPIENTS = 250;

function configState() {
  const missing: string[] = [];
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) missing.push("SUPABASE_SERVICE_ROLE_KEY");
  if (!process.env.BREVO_API_KEY) missing.push("BREVO_API_KEY");
  if (!process.env.EMAIL_FROM) missing.push("EMAIL_FROM");
  if (!process.env.ADMIN_EMAILS) missing.push("ADMIN_EMAILS");
  return { configured: missing.length === 0, missing };
}

const json = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

export async function GET(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return json({ ok: false, error: auth.error }, auth.status);
  return json({
    ok: true,
    admin: auth.email,
    ...configState(),
    defaultSubject: DEFAULT_SUBJECT,
    defaultText: DEFAULT_TEXT,
    maxRecipients: MAX_RECIPIENTS,
  });
}


async function sendViaBrevo(to: string, subject: string, text: string): Promise<string | null> {
  let res: Response;
  try {
    res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": process.env.BREVO_API_KEY as string,
        "Content-Type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({
        sender: {
          email: process.env.EMAIL_FROM,
          name: process.env.EMAIL_FROM_NAME || "Turni 118 Croce Rossa Arenzano",
        },
        to: [{ email: to }],
        subject,
        // Testo identico a quello del pannello + versione impaginata HTML
        // (stesso template per prova solo a me e invio al gruppo).
        textContent: text,
        htmlContent: renderVolunteerEmailHtml(subject, text),
      }),
    });
  } catch {
    return "Brevo non raggiungibile: controlla la connessione e riprova.";
  }
  if (res.ok) return null;
  let detail = "";
  try {
    const data = await res.json() as { code?: string; message?: string };
    detail = [data.code, data.message].filter(Boolean).join(": ").slice(0, 240);
  } catch {
    detail = (await res.text().catch(() => "")).replace(/\s+/g, " ").slice(0, 240);
  }
  return `Brevo ha rifiutato l'invio (HTTP ${res.status})${detail ? `: ${detail}` : ""}.`;
}

export async function POST(req: Request) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return json({ ok: false, error: auth.error }, auth.status);

  let body: { action?: string; subject?: string; text?: string; confirm?: boolean };
  try {
    body = await req.json();
  } catch {
    return json({ ok: false, error: "Richiesta non valida." }, 400);
  }

  if (body.action === "test") {
    if (body.confirm !== true) {
      return json({ ok: false, error: "Prova non confermata." }, 400);
    }
    const baseSubject = (body.subject ?? "").trim() || DEFAULT_SUBJECT;
    const subject = /^\[PROVA\]/i.test(baseSubject) ? baseSubject : `[PROVA] ${baseSubject}`;
    const text = (body.text ?? "").trim() || DEFAULT_TEXT;
    const { configured, missing } = configState();
    if (!configured) {
      return json(
        { ok: false, error: `Configurazione email non completa: mancano ${missing.join(", ")} su Vercel. Nessuna email inviata.`, missing },
        503
      );
    }
    // Destinatario sempre e solo l'admin della sessione verificata:
    // nessun indirizzo libero accettato dal client.
    const failure = await sendViaBrevo(auth.email, subject, text);
    if (failure) return json({ ok: false, sent: 0, test: true, to: auth.email, error: `${failure} Nessuna email di prova inviata.` }, 502);
    return json({ ok: true, sent: 1, test: true, to: auth.email, subject });
  }

  const admin = getAdminClient();
  if (!admin) {
    return json(
      { ok: false, error: "Configurazione email non completa: manca SUPABASE_SERVICE_ROLE_KEY su Vercel.", ...configState() },
      503
    );
  }
  let recipients: string[];
  try {
    recipients = await listAllUserEmails(admin);
  } catch (err) {
    return json({ ok: false, error: err instanceof Error ? err.message : "Lettura iscritti non riuscita." }, 500);
  }

  if (body.action === "subscribers") {
    try {
      const subscribers = await listSubscribers(admin);
      return json({ ok: true, subscribers, recipients: subscribers.length });
    } catch (err) {
      return json({ ok: false, error: err instanceof Error ? err.message : "Lettura iscritti non riuscita." }, 500);
    }
  }

  if (body.action === "preview") {
    return json({
      ok: true,
      recipients: recipients.length,
      ...configState(),
      warning:
        recipients.length > MAX_RECIPIENTS
          ? `Iscritti ${recipients.length}: oltre il limite prudente di ${MAX_RECIPIENTS} (Brevo gratuito 300/giorno). Invio bloccato finché non si decide come dividerlo.`
          : null,
    });
  }

  if (body.action !== "send") return json({ ok: false, error: "Azione non riconosciuta." }, 400);
  if (body.confirm !== true) {
    return json({ ok: false, error: "Invio non confermato: prima anteprima, poi conferma esplicita." }, 400);
  }
  const subject = (body.subject ?? "").trim() || DEFAULT_SUBJECT;
  const text = (body.text ?? "").trim() || DEFAULT_TEXT;
  const { configured, missing } = configState();
  if (!configured) {
    return json(
      { ok: false, error: `Configurazione email non completa: mancano ${missing.join(", ")} su Vercel. Nessuna email inviata.`, missing },
      503
    );
  }
  if (!recipients.length) return json({ ok: false, error: "Nessun iscritto con email confermata: nessuna email inviata." }, 400);
  if (recipients.length > MAX_RECIPIENTS) {
    return json(
      { ok: false, error: `Iscritti ${recipients.length}, oltre il limite prudente di ${MAX_RECIPIENTS} (Brevo gratuito 300/giorno): invio bloccato, nessuna email inviata.` },
      409
    );
  }

  // Invio via API transazionale Brevo, una email per destinatario
  // (gli indirizzi non sono esposti tra volontari), 10 alla volta.
  let sent = 0;
  const failures: string[] = [];
  for (let i = 0; i < recipients.length && !failures.length; i += 10) {
    const chunk = recipients.slice(i, i + 10);
    const results = await Promise.all(chunk.map((to) => sendViaBrevo(to, subject, text)));
    for (const r of results) {
      if (r) failures.push(r);
      else sent++;
    }
  }
  if (failures.length) {
    return json(
      { ok: false, sent, recipients: recipients.length, error: `Invio interrotto dopo ${sent} email. ${failures[0]}` },
      502
    );
  }
  return json({ ok: true, sent, recipients: recipients.length, subject });
}
