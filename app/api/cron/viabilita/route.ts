import { NextResponse } from "next/server";
import { getAdminClient } from "@/lib/server/supabase-admin";
import { checkTraffic } from "@/lib/server/viabilita";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Controllo viabilità server-side a inizio turno (anche ad app chiusa).
// Richiamato da Vercel Cron (vercel.json) o da uno scheduler esterno.
// Protetto da CRON_SECRET: Authorization: Bearer <segreto> oppure
// header x-cron-secret. Senza segreto configurato rifiuta tutto.
// Regole identiche al controllo lato app: finestra -30/+60 minuti
// dall'inizio del turno di oggi (Europe/Rome), squadra di almeno 2
// persone, avviso in Bacheca solo per problemi reali, deduplicato con
// marcatore [viabilita:<shift_id>:<id>].

function romeNow(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Rome",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    minutes: Number(get("hour")) * 60 + Number(get("minute")),
  };
}

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json(
      { ok: false, error: "Configurazione non completa: manca CRON_SECRET su Vercel." },
      { status: 503, headers: { "cache-control": "no-store" } }
    );
  }
  const given =
    (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim() ||
    (req.headers.get("x-cron-secret") ?? "").trim();
  if (given !== secret) {
    return NextResponse.json(
      { ok: false, error: "Non autorizzato." },
      { status: 401, headers: { "cache-control": "no-store" } }
    );
  }
  const admin = getAdminClient();
  if (!admin) {
    return NextResponse.json(
      { ok: false, error: "Configurazione non completa: manca SUPABASE_SERVICE_ROLE_KEY su Vercel." },
      { status: 503, headers: { "cache-control": "no-store" } }
    );
  }

  const { date, minutes } = romeNow();
  const { data: shifts, error: shErr } = await admin
    .from("shifts").select("*").eq("shift_date", date).order("start_time");
  if (shErr) {
    return NextResponse.json(
      { ok: false, error: `Lettura turni non riuscita: ${shErr.message}` },
      { status: 500, headers: { "cache-control": "no-store" } }
    );
  }
  const inWindow = (shifts ?? []).filter((sh) => {
    const [h, m] = String(sh.start_time).slice(0, 5).split(":").map(Number);
    const diff = minutes - (h * 60 + m);
    return diff >= -30 && diff <= 60;
  });
  if (!inWindow.length) {
    return NextResponse.json(
      { ok: true, action: "nessun-avviso", reason: "Fuori dalla finestra di inizio turno (08:00/14:00/20:00, -30/+60 minuti, Europe/Rome).", date },
      { headers: { "cache-control": "no-store" } }
    );
  }

  const results = [];
  for (const shift of inWindow) {
    const label = `turno ${String(shift.start_time).slice(0, 5)}–${String(shift.end_time).slice(0, 5)}`;
    const { data: signups } = await admin
      .from("signups").select("user_id").eq("shift_id", shift.id);
    const team = new Set((signups ?? []).map((s) => s.user_id)).size;
    if (team < 2) {
      results.push({ shift: label, team, action: "nessun-avviso", reason: "Squadra sotto le 2 persone: la squadra non esce." });
      continue;
    }
    const traffic = await checkTraffic();
    if (!traffic.ok) {
      results.push({ shift: label, team, action: "nessun-avviso", reason: "Fonti traffico non raggiungibili.", sources: traffic.sources });
      continue;
    }
    if (!traffic.problems.length) {
      results.push({ shift: label, team, action: "nessun-avviso", reason: "Nessun problema rilevato vicino alla sede.", sources: traffic.sources });
      continue;
    }
    const { data: existing } = await admin
      .from("activity").select("message").eq("shift_id", shift.id).limit(100);
    const existingText = (existing ?? []).map((a) => a.message).join("\n");
    let published = 0;
    for (const prob of traffic.problems) {
      const marker = `[viabilita:${shift.id}:${prob.id}]`;
      if (existingText.includes(marker)) continue;
      const message =
        `⚠️ VIABILITÀ — Problema vicino alla sede per il ${label} ` +
        `(squadra di ${team}): ${prob.text} Fonte: ${prob.source}. ` +
        `Controllate prima di uscire. ${marker}`;
      const { error } = await admin.from("activity").insert({
        type: "viabilita", message, shift_id: shift.id, actor_id: null,
      });
      if (!error) published++;
    }
    results.push({
      shift: label, team,
      action: published ? "avviso-pubblicato" : "già-segnalato",
      published, problems: traffic.problems, sources: traffic.sources,
    });
  }
  return NextResponse.json(
    { ok: true, date, checkedAt: new Date().toISOString(), results },
    { headers: { "cache-control": "no-store" } }
  );
}
