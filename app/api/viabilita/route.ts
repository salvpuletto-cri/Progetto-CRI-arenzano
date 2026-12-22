import { NextResponse } from "next/server";

// Controllo viabilità zona sede (Arenzano), senza chiavi né segreti.
// Fonti pubbliche gratuite, lette lato server per evitare problemi CORS:
//  1) Canale Telegram pubblico "Autostrade per l'Italia - Liguria"
//     (anteprima web t.me/s/...): messaggi orari INFOVIABILITÀ con le
//     chiusure/code sulle tratte liguri, A10 compresa.
//  2) ANAS VAI (JSON eventi rete statale): copre l'Aurelia SS1.
// Se una fonte non risponde viene segnalata come non raggiungibile e
// nessun problema viene inventato.

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Problem = { id: string; text: string; source: string };
type SourceResult = {
  name: string;
  ok: boolean;
  updatedAt: string | null;
  detail: string;
  problems: Problem[];
};

const SEVERE =
  /(tratto chiuso|chius[aoie]\b|uscita obbligatoria|coda|code\b|incidente|blocc|interrott|senso unico alternato|deviazione)/i;

// Tratti A10 rilevanti per la sede: Arenzano–allacciamento A26
// (lato Genova Pra'/Voltri) e Arenzano–Varazze, più entrata/uscita Arenzano.
function relevantA10(line: string): boolean {
  const t = line.toLowerCase();
  if (!SEVERE.test(t)) return false;
  if (/personale su strada/.test(t) && !/chius|coda|incidente/.test(t)) return false;
  if (t.includes("arenzano")) return true;
  // Segmento Varazze–Arenzano scritto senza nominare Arenzano non esiste
  // nelle segnalazioni ASPI (gli estremi sono sempre nominati), quindi
  // Varazze da solo (es. Varazze–Celle) resta fuori: filtro rigoroso.
  return false;
}

// Aurelia SS1 zona Arenzano/Varazze/Cogoleto.
function relevantAurelia(text: string): boolean {
  const t = text.toLowerCase();
  if (!SEVERE.test(t)) return false;
  const place = /(arenzano|varazze|cogoleto)/.test(t);
  const road = /(ss ?1|aurelia|statale 1)/.test(t);
  return place && road;
}

function hashId(text: string): string {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return Math.abs(h).toString(36);
}

function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, " ");
}

async function fetchWithTimeout(url: string, ms = 9000): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, {
      signal: ctrl.signal,
      cache: "no-store",
      headers: {
        "user-agent":
          "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36",
        accept: "text/html,application/json;q=0.9,*/*;q=0.8",
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

async function checkAutostradeTelegram(): Promise<SourceResult> {
  const name = "Autostrade Liguria (Telegram)";
  try {
    const res = await fetchWithTimeout("https://t.me/s/aspiMyWayLiguria");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const html = await res.text();
    const blocks = [
      ...html.matchAll(
        /data-post="([^"]+)"[\s\S]*?tgme_widget_message_text[^>]*>([\s\S]*?)<\/div>[\s\S]*?datetime="([^"]+)"/g
      ),
    ];
    if (!blocks.length) throw new Error("nessun messaggio leggibile");
    const [, post, rawText, datetime] = blocks[blocks.length - 1];
    const lines = decodeEntities(
      rawText.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " ")
    )
      .split("\n")
      .map((l) => l.replace(/\s+/g, " ").trim())
      .filter(Boolean);

    // Solo la sezione A10 dell'ultimo messaggio, e solo se è recente:
    // un messaggio vecchio non deve generare avvisi in Bacheca.
    const ageMin = (Date.now() - new Date(datetime).getTime()) / 60000;
    const problems: Problem[] = [];
    let inA10 = false;
    for (const line of lines) {
      if (/^A\d+\s/.test(line)) inA10 = /^A10\s/i.test(line);
      if (!inA10) continue;
      if (/^A10\s/i.test(line)) continue;
      if (/^(entrata|uscita) consigliata/i.test(line)) continue;
      if (relevantA10(line)) {
        const text = `A10: ${line}`;
        problems.push({ id: hashId(text), text, source: name });
      }
    }
    const fresh = ageMin <= 100;
    return {
      name,
      ok: true,
      updatedAt: datetime,
      detail: fresh
        ? `Ultimo bollettino ${post} di ${Math.max(0, Math.round(ageMin))} minuti fa.`
        : `Ultimo bollettino ${post} di ${Math.round(ageMin)} minuti fa: troppo vecchio, non usato per gli avvisi.`,
      problems: fresh ? problems : [],
    };
  } catch (err) {
    return {
      name, ok: false, updatedAt: null,
      detail: `Fonte non raggiungibile (${err instanceof Error ? err.message : "errore"}).`,
      problems: [],
    };
  }
}

// Estrae testi evento da un JSON di schema non documentato: ogni oggetto
// "foglia" con campi testuali diventa una riga candidata.
function collectEventTexts(node: unknown, out: string[], depth = 0): void {
  if (depth > 6 || out.length > 4000) return;
  if (Array.isArray(node)) {
    for (const item of node) collectEventTexts(item, out, depth + 1);
    return;
  }
  if (node && typeof node === "object") {
    const values = Object.values(node as Record<string, unknown>);
    const strings = values.filter(
      (v): v is string => typeof v === "string" && v.trim().length > 2
    );
    const nested = values.filter((v) => v && typeof v === "object");
    if (strings.length && !nested.length) out.push(strings.join(" - "));
    else for (const v of nested) collectEventTexts(v, out, depth + 1);
  }
}

async function checkAnas(): Promise<SourceResult> {
  const name = "ANAS VAI (Aurelia SS1)";
  try {
    const res = await fetchWithTimeout(
      "https://www.stradeanas.it/anas_vai/getevents?single_data=EVENTI_ALL",
      7000
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data: unknown = await res.json();
    const texts: string[] = [];
    collectEventTexts(data, texts);
    const seen = new Set<string>();
    const problems: Problem[] = [];
    for (const text of texts) {
      if (!relevantAurelia(text)) continue;
      const clean = text.replace(/\s+/g, " ").trim().slice(0, 300);
      const id = hashId(clean);
      if (seen.has(id)) continue;
      seen.add(id);
      problems.push({ id, text: clean, source: name });
    }
    return {
      name, ok: true, updatedAt: new Date().toISOString(),
      detail: `Eventi rete statale letti: ${texts.length}.`,
      problems,
    };
  } catch (err) {
    return {
      name, ok: false, updatedAt: null,
      detail: `Fonte non raggiungibile (${err instanceof Error ? err.message : "errore"}).`,
      problems: [],
    };
  }
}

export async function GET() {
  const sources = await Promise.all([checkAutostradeTelegram(), checkAnas()]);
  const problems = sources.flatMap((s) => s.problems);
  return NextResponse.json(
    {
      ok: sources.some((s) => s.ok),
      checkedAt: new Date().toISOString(),
      problems,
      sources: sources.map(({ problems: _p, ...rest }) => rest),
    },
    { headers: { "cache-control": "no-store" } }
  );
}
