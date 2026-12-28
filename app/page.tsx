"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase, supabaseConfigured } from "@/lib/supabase";
import { DEFAULT_ROLE, isRole, normalizeRole, roleLabel, ROLES } from "@/lib/roles";

// Checklist "Allegato A: Controllo Ambulanza" CRI Comitato di Arenzano
// (foto cartacea fornita da Salvatore il 18 dicembre 2026; voci barrate
// a penna escluse). La lista qui sotto è quella verificata in ambulanza
// con Salvatore il 21 dicembre 2026: è la checklist della 3091.
// Le checklist sono leggermente diverse per mezzo (Salvatore, 25/12/2026):
// 3092 e 6096 usano provvisoriamente la stessa lista, con struttura
// separata in VEHICLE_CHECKLIST_OVERRIDES, finché non vengono verificate
// in sede. Vedi docs/checklist-per-ambulanza.md per come personalizzarle.
const VEHICLES = ["3091", "3092", "6096"] as const;
type Vehicle = (typeof VEHICLES)[number];
type CheckItem = { label: string };
type ChecklistSection = { category: string; items: CheckItem[] };
const CHECKLIST_3091: ChecklistSection[] = [
  { category: "Attrezzatura ambulanza", items: [
    { label: "Barella" }, { label: "Coperta" }, { label: "Sedia" },
    { label: "Barella a cucchiaio (Scoop)" }, { label: "Borsa accessori Scoop (cinghie e ferma capo)" },
    { label: "Tavola spinale" },
    { label: "Collari cervicali (rosso/verde - giallo/arancione)" },
    { label: "Rotolo carta" },
    { label: "Guanti taglia S" }, { label: "Guanti taglia M" }, { label: "Guanti taglia L" },
    { label: "Scatola porta aghi" }, { label: "Ked completo" }, { label: "Aspiratore automatico" }, { label: "Pedilok" }, { label: "N° 3 caschetti di protezione" },
    { label: "N° 2 bombolini O2" }, { label: "Pressione bombole O2 (sostituire se < 50 atm)" },
  ] },
  { category: "Panca", items: [
    { label: "Materassino a depressione con pompetta" },
    { label: "Telo portaferiti" },
  ] },
  { category: "Vano alto sinistro posteriore", items: [
    { label: "Ferma capo (base + 2 lacci + cuscino)" },
    { label: "Ragno" }, { label: "Steccobende" },
  ] },
  { category: "Vano alto sinistro anteriore", items: [
    { label: "AMBU con reservoir" }, { label: "AMBU pediatrico" },
    { label: "N° 4 soluzioni di fisiologica 0,9% cloruro di sodio e acqua distillata" },
    { label: "N° 12 ghiaccio" }, { label: "N° 6 sacchettini" },
    { label: "Acqua ossigenata" }, { label: "Garze non sterili" },
    { label: "Telini sterili" },
  ] },
  { category: "1° cassetto", items: [
    { label: "Forbici Robins" }, { label: "Tiralingua" },
    { label: "Apribocca" }, { label: "Fonendo" },
    { label: "Mascherine paziente" }, { label: "N° 3 occhiali protettivi" },
    { label: "Pocket mask" },
  ] },
  { category: "2° cassetto", items: [
    { label: "N° 3 occhialini per l'ossigeno" },
    { label: "N° 3 maschere ossigeno adulti" },
    { label: "N° 3 maschere ossigeno pediatriche" },
  ] },
  { category: "3° cassetto", items: [
    { label: "Canule di aspirazione" }, { label: "Cannule di Guedel" },
  ] },
  { category: "4° cassetto", items: [
    { label: "Kit pediatrico (AMBU pediatrico, filtro per l'AMBU, fonendo pediatrico, cannule di Guedel pediatriche)" },
    { label: "Porta flebo" }, { label: "Maschera di Venturi" },
  ] },
  { category: "Vano sopra panca", items: [
    { label: "Nastrocerotto - Selfix" },
    { label: "Garze sterili e non" }, { label: "Scatola cerotti" },
    { label: "N° 3 teli termici" },
    { label: "Sacchetti vomito" }, { label: "Teli sterili" },
    { label: "Set paziente infetto" }, { label: "Set parto" },
    { label: "Set reimpianto" },
  ] },
  { category: "DAE", items: [
    { label: "Indicatore di stato" }, { label: "N° 1 AMBU" },
    { label: "Tasca interna: rasoi, garze, piastre di ricambio, piastre pediatriche" },
  ] },
  { category: "Rescue Bag Grande - Verde", items: [
    { label: "AMBU con reservoir n°3 masch. pediatriche n°3 masch. adulto" },
    { label: "Canule di Guedel" },
  ] },
  { category: "Rescue Bag Grande - Arancio", items: [
    { label: "Forbici piccole - Tiralingua" },
    { label: "Apribocca - Garze - Garze sterili" },
    { label: "Fisiologica - Selfix - Nastro cerotto" },
  ] },
  { category: "Rescue Bag Grande - Giallo", items: [
    { label: "N° 5 mascherine O2 adulti" }, { label: "N° 3 occhialini" },
  ] },
  { category: "Rescue Bag Grande - Rosso", items: [
    { label: "Fonendo - Sfigmomanometro" }, { label: "Pulsossimetro" }, { label: "Termometro" },
  ] },
  { category: "Rescue Bag Grande - Tasche", items: [
    { label: "Interno laterale: N° 5 mascherine O2 pediatriche" },
    { label: "Interno anteriore: N° 2 teli termici + N° 2 teli sterili" },
    { label: "Interno anteriore: Forbici di Robins" },
    { label: "Tasca esterna: Guanti" },
  ] },
  { category: "Vano sopra cabina guida", items: [
    { label: "N° 4 lenzuola" }, { label: "N° 3 cinghie" }, { label: "N° 3 occhiali di protezione" }, { label: "AMBU con reservoir" },
  ] },
  { category: "Cabina guida", items: [
    { label: "Carburante" }, { label: "N° 3 torce antivento + accendino" },
    { label: "Guanti taglia S (cabina)" }, { label: "Guanti taglia M (cabina)" },
    { label: "Guanti taglia L (cabina)" },
    { label: "Libretto vettura" },
    { label: "Blocco rapportini" }, { label: "N° 2-3 pettorine" },
    { label: "Torcia elettrica (sotto carica)" },
    { label: "Controllo impianto elettrico e luci" }, { label: "Fumogeni" },
    { label: "Gel disinfettante mani" }, { label: "Estintore" },
  ] },
];

// Differenze per mezzo rispetto alla 3091. Vuote finché Salvatore non
// verifica 3092 e 6096 in sede: NON inventare differenze.
// Esempio (da usare solo con differenze dettate da Salvatore):
//   "3092": {
//     remove: { "Panca": ["Telo portaferiti"] },
//     add: { "Cabina guida": ["..."] },
//     rename: { "DAE": { "N° 1 AMBU": "N° 2 AMBU" } },
//   },
type ChecklistOverride = {
  remove?: Record<string, string[]>;
  add?: Record<string, string[]>;
  rename?: Record<string, Record<string, string>>;
};
const VEHICLE_CHECKLIST_OVERRIDES: Record<Vehicle, ChecklistOverride> = {
  "3091": {},
  "3092": {},
  "6096": {},
};

// Mezzi con checklist provvisoria (= 3091) in attesa di verifica in sede.
// Quando un mezzo viene verificato e personalizzato, toglierlo da qui.
const PROVISIONAL_VEHICLES = new Set<string>(["3092", "6096"]);

function checklistForVehicle(vehicle?: string): ChecklistSection[] {
  const override =
    vehicle && (VEHICLES as readonly string[]).includes(vehicle)
      ? VEHICLE_CHECKLIST_OVERRIDES[vehicle as Vehicle]
      : {};
  return CHECKLIST_3091
    .map(({ category, items }) => {
      const removed = new Set(override.remove?.[category] ?? []);
      const renamed = override.rename?.[category] ?? {};
      const kept = items
        .filter((i) => !removed.has(i.label))
        .map((i) => ({ label: renamed[i.label] ?? i.label }));
      const added = (override.add?.[category] ?? [])
        .filter((label) => !kept.some((i) => i.label === label))
        .map((label) => ({ label }));
      return { category, items: [...kept, ...added] };
    })
    .filter(({ items }) => items.length > 0);
}

const itemKey = (category: string, label: string) =>
  `${category}::${label}`.toLowerCase().replace(/\s+/g, "-");

// Voci della checklist di un mezzo: archivio e PDF mostrano solo queste,
// così voci di altri mezzi o di vecchie versioni non ricompaiono.
function keysForVehicle(vehicle?: string): Set<string> {
  return new Set(
    checklistForVehicle(vehicle).flatMap(({ category, items }) =>
      items.map(({ label }) => itemKey(category, label))
    )
  );
}

type Profile = { id: string; name: string; phone: string; default_role: string };
type Shift = { id: string; shift_date: string; start_time: string; end_time: string; kind: string; created_by: string | null };
type Signup = { id: string; shift_id: string; user_id: string; role: string; crew?: number };
type ShiftCrew = { shift_id: string; crew: number; vehicle: string | null };
type Activity = { id: string; message: string; created_at: string };
type Entry = { item_key: string; category: string; label: string; status: string; note: string | null };
type Closure = {
  shift_id: string; crew: number; km: number | null; fuel: string | null;
  notes: string | null; closed_by: string | null; closed_at: string;
};

const statusLabel = (st: string) =>
  st === "presente" ? "Presente" : st === "manca" ? "MANCA" : st === "sostituire" ? "Da sostituire" : st;

function parseClosureNotes(notes: string | null) {
  const m = (notes ?? "").match(/^\[Ambulanza (\d+)\]\s*/);
  return {
    vehicle: m ? m[1] : "",
    notes: m ? (notes ?? "").slice(m[0].length) : (notes ?? ""),
  };
}

function groupEntries(entries: Entry[], vehicle?: string) {
  const order = checklistForVehicle(vehicle).map((c) => c.category);
  const cats = [...new Set(entries.map((e) => e.category))].sort(
    (a, b) => (order.indexOf(a) === -1 ? 999 : order.indexOf(a)) - (order.indexOf(b) === -1 ? 999 : order.indexOf(b))
  );
  return cats.map((category) => ({ category, items: entries.filter((e) => e.category === category) }));
}

function fmtDate(iso: unknown) {
  if (typeof iso !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "Data da verificare";
  const d = new Date(iso + "T12:00:00");
  if (Number.isNaN(d.getTime())) return "Data da verificare";
  return d.toLocaleDateString("it-IT", {
    weekday: "long", day: "numeric", month: "long",
  });
}
const hhmm = (t: unknown) => (typeof t === "string" && /^\d{2}:\d{2}/.test(t) ? t.slice(0, 5) : "--:--");
const safeText = (value: unknown, fallback = "") =>
  typeof value === "string" && value.trim() ? value : fallback;

// --- Controllo viabilità automatico a inizio turno ---
// Finestra: da 30 minuti prima a 60 minuti dopo l'inizio del turno di
// oggi, solo se la squadra è di almeno 2 persone (altrimenti non esce).
// La lettura delle fonti traffico avviene nella route /api/viabilita.
type TrafficProblem = { id: string; text: string; source: string };
type TrafficCheck = {
  at: string;
  shiftLabel: string;
  team: number;
  inWindow: boolean;
  status: string;
  problems: TrafficProblem[];
  published: number;
};
const localIsoDate = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export default function Home() {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"turni" | "viabilita" | "bacheca" | "archivio" | "account">("turni");
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [signups, setSignups] = useState<Signup[]>([]);
  const [shiftCrews, setShiftCrews] = useState<ShiftCrew[]>([]);
  const [profiles, setProfiles] = useState<Record<string, Profile>>({});
  const [activity, setActivity] = useState<Activity[]>([]);
  const [openChecklist, setOpenChecklist] = useState<string | null>(null);
  const [archive, setArchive] = useState<Closure[]>([]);
  const [archiveShifts, setArchiveShifts] = useState<Record<string, Shift>>({});
  const [openArchive, setOpenArchive] = useState<string | null>(null);
  const [archiveEntries, setArchiveEntries] = useState<Entry[]>([]);
  const [archiveBusy, setArchiveBusy] = useState(false);
  const [trafficCheck, setTrafficCheck] = useState<TrafficCheck | null>(null);
  const [trafficBusy, setTrafficBusy] = useState(false);
  const [notifPerm, setNotifPerm] = useState<string>("");
  const trafficAutoDone = useRef<Set<string>>(new Set());
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  // --- auth form state ---
  const [mode, setMode] = useState<"login" | "register" | "forgot" | "reset">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<string>(DEFAULT_ROLE);
  const [busy, setBusy] = useState(false);

  // Non deve mai rigettare: è chiamata dopo iscrizioni/cancellazioni già
  // riuscite, e un suo fallimento non deve trasformarsi in eccezione
  // davanti al volontario. Ogni query è indipendente (allSettled): se
  // una fallisce, le altre aggiornano comunque la pagina.
  const loadAll = useCallback(async () => {
    const today = new Date().toISOString().slice(0, 10);
    const settled = await Promise.allSettled([
      supabase.from("shifts").select("*").gte("shift_date", today).order("shift_date").order("start_time").limit(200),
      supabase.from("signups").select("*"),
      supabase.from("shift_crews").select("*"),
      supabase.from("profiles").select("*"),
      supabase.from("activity").select("*").order("created_at", { ascending: false }).limit(60),
    ]);
    const dataOf = (i: number) =>
      settled[i].status === "fulfilled" ? settled[i].value.data : null;
    const sh = { data: dataOf(0) };
    const si = { data: dataOf(1) };
    const sc = { data: dataOf(2) };
    const pr = { data: dataOf(3) };
    const ac = { data: dataOf(4) };
    // Dati dal database trattati come non fidati: righe incomplete o
    // ruoli legacy non devono mai far crashare la pagina.
    if (Array.isArray(sh.data)) setShifts((sh.data as Shift[])
      .filter((x) => x && typeof x.id === "string")
      .map((x) => ({
        ...x,
        shift_date: safeText(x.shift_date),
        start_time: safeText(x.start_time),
        end_time: safeText(x.end_time),
        kind: safeText(x.kind, "Turno"),
      })));
    if (Array.isArray(si.data)) setSignups((si.data as Signup[])
      .filter((x) => x && typeof x.id === "string" && typeof x.shift_id === "string" && typeof x.user_id === "string")
      .map((x) => ({ ...x, role: roleLabel(x.role), crew: x.crew === 2 ? 2 : 1 })));
    if (Array.isArray(sc.data)) setShiftCrews((sc.data as ShiftCrew[])
      .filter((x) => x && typeof x.shift_id === "string")
      .map((x) => ({ ...x, crew: x.crew === 2 ? 2 : 1, vehicle: typeof x.vehicle === "string" ? x.vehicle : null })));
    if (Array.isArray(pr.data)) setProfiles(Object.fromEntries((pr.data as Profile[])
      .filter((p) => p && typeof p.id === "string")
      .map((p) => [p.id, {
        ...p,
        name: safeText(p.name, "Volontario"),
        phone: safeText(p.phone),
        default_role: roleLabel(p.default_role),
      }])));
    if (Array.isArray(ac.data)) setActivity((ac.data as Activity[])
      .filter((a) => a && typeof a.id === "string")
      .map((a) => ({ ...a, message: safeText(a.message), created_at: safeText(a.created_at) })));
  }, []);

  const loadProfile = useCallback(async (u: User) => {
    const { data } = await supabase.from("profiles").select("*").eq("id", u.id).maybeSingle();
    if (data) {
      const p = data as Profile;
      setProfile({
        ...p,
        name: safeText(p.name, "Volontario"),
        phone: safeText(p.phone),
        default_role: roleLabel(p.default_role),
      });
      return;
    }
    // Primo accesso dopo conferma email: crea il profilo dai dati di registrazione.
    const meta = u.user_metadata ?? {};
    const draft: Profile = {
      id: u.id,
      name: safeText(meta.name),
      phone: safeText(meta.phone),
      default_role: normalizeRole(meta.default_role),
    };
    if (draft.name && draft.phone) {
      const { error } = await supabase.from("profiles").insert(draft);
      if (!error) setProfile(draft);
    }
  }, []);

  useEffect(() => {
    if (!supabaseConfigured) { setLoading(false); return; }
    // Arrivo dal link "password dimenticata" via email
    if (window.location.hash.includes("type=recovery")) setMode("reset");
    supabase.auth.getSession().then(async ({ data }) => {
      setUser(data.session?.user ?? null);
      if (data.session?.user) { await loadProfile(data.session.user); await loadAll(); }
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange(async (_e, session) => {
      setUser(session?.user ?? null);
      if (session?.user) { await loadProfile(session.user); await loadAll(); }
      else setProfile(null);
    });
    return () => sub.subscription.unsubscribe();
  }, [loadAll, loadProfile]);

  async function loadArchive() {
    setArchiveBusy(true);
    const { data } = await supabase.from("checklist_closures").select("*")
      .order("closed_at", { ascending: false }).limit(100);
    const closures = (data ?? []) as Closure[];
    setArchive(closures);
    const ids = [...new Set(closures.map((c) => c.shift_id))];
    if (ids.length) {
      const { data: sh } = await supabase.from("shifts").select("*").in("id", ids);
      if (sh) setArchiveShifts(Object.fromEntries((sh as Shift[]).map((x) => [x.id, x])));
    }
    setArchiveBusy(false);
  }

  async function openArchiveDetail(c: Closure) {
    const key = `${c.shift_id}:${c.crew}`;
    if (openArchive === key) { setOpenArchive(null); return; }
    setOpenArchive(key); setArchiveEntries([]);
    const { data } = await supabase.from("checklist_entries").select("*")
      .eq("shift_id", c.shift_id).eq("crew", c.crew);
    setArchiveEntries((data ?? []) as Entry[]);
  }

  async function downloadPdf(c: Closure) {
    const shift = archiveShifts[c.shift_id];
    let entries = archiveEntries;
    if (openArchive !== `${c.shift_id}:${c.crew}` || entries.length === 0) {
      const { data } = await supabase.from("checklist_entries").select("*")
        .eq("shift_id", c.shift_id).eq("crew", c.crew);
      entries = (data ?? []) as Entry[];
    }
    const { vehicle, notes } = parseClosureNotes(c.notes);
    const { jsPDF } = await import("jspdf");
    const doc = new jsPDF({ unit: "mm", format: "a4" });
    let y = 16;
    const line = (text: string, size = 11, bold = false, gap = 6) => {
      doc.setFont("helvetica", bold ? "bold" : "normal");
      doc.setFontSize(size);
      for (const part of doc.splitTextToSize(text, 180) as string[]) {
        if (y > 282) { doc.addPage(); y = 16; }
        doc.text(part, 15, y); y += gap;
      }
    };
    line("Checklist ambulanza - Turni 118 Croce Rossa", 16, true, 8);
    if (shift) line(`Turno: ${fmtDate(shift.shift_date)} ${hhmm(shift.start_time)}-${hhmm(shift.end_time)}`, 12, true);
    line(`Equipaggio ${c.crew}${vehicle ? ` - Ambulanza ${vehicle}` : ""}`);
    line(`Chiusa da ${c.closed_by ? profiles[c.closed_by]?.name ?? "Volontario" : "Volontario"} il ${new Date(c.closed_at).toLocaleString("it-IT")}`);
    if (c.km != null) line(`Chilometri ambulanza: ${c.km}`);
    if (c.fuel) line(`Carburante: ${c.fuel}`);
    if (notes) line(`Note: ${notes}`);
    y += 3;
    for (const { category, items } of groupEntries(entries.filter((e) => e.item_key !== "firma" && keysForVehicle(vehicle).has(e.item_key)), vehicle)) {
      line(category, 13, true, 7);
      for (const e of items) line(`- ${e.label}: ${statusLabel(e.status)}${e.note ? ` (${e.note})` : ""}`, 11, e.status !== "presente", 5.5);
      y += 3;
    }
    const firma = entries.find((e) => e.item_key === "firma") ?? (c.closed_by ? { label: profiles[c.closed_by]?.name ?? "Volontario" } : undefined);
    if (firma) {
      y += 6;
      if (y > 262) { doc.addPage(); y = 16; }
      doc.setFont("times", "normal"); doc.setFontSize(11);
      doc.text("Firma", 195, y, { align: "right" }); y += 10;
      doc.setFont("times", "italic"); doc.setFontSize(24);
      doc.text(firma.label, 195, y, { align: "right" }); y += 8;
    }
    const datePart = shift?.shift_date ?? c.closed_at.slice(0, 10);
    doc.save(`checklist-${datePart}-equipaggio${c.crew}${vehicle ? `-ambulanza${vehicle}` : ""}.pdf`);
  }

  // Pubblicazione in Bacheca: passaggio secondario rispetto a
  // iscrizione/cancellazione. Non deve mai rigettare: se fallisce,
  // l'azione principale resta valida e il volontario non deve vedere
  // un'eccezione per una riga di Bacheca mancata.
  async function postActivity(message: string, shiftId?: string) {
    if (!user) return;
    try {
      await supabase.from("activity").insert({
        type: "info", message, shift_id: shiftId ?? null, actor_id: user.id,
      });
    } catch {
      // Bacheca non aggiornata: nessun crash, l'azione resta registrata.
    }
  }

  // Turno di oggi nella finestra di inizio (-30/+60 minuti), se esiste.
  function shiftInStartWindow(now = new Date()): Shift | null {
    const today = localIsoDate(now);
    return shifts.find((sh) => {
      if (sh.shift_date !== today) return false;
      const start = new Date(`${sh.shift_date}T${hhmm(sh.start_time)}:00`);
      const diffMin = (now.getTime() - start.getTime()) / 60000;
      return diffMin >= -30 && diffMin <= 60;
    }) ?? null;
  }

  const teamSize = (shiftId: string) =>
    new Set(signups.filter((x) => x.shift_id === shiftId).map((x) => x.user_id)).size;

  async function runTrafficCheck(manual: boolean) {
    if (!user || trafficBusy) return;
    const now = new Date();
    const inWindowShift = shiftInStartWindow(now);
    // Per la prova manuale fuori finestra si guarda il prossimo turno di oggi.
    const today = localIsoDate(now);
    const target = inWindowShift ?? (manual
      ? shifts.filter((sh) => sh.shift_date === today)
          .sort((a, b) => safeText(a.start_time).localeCompare(safeText(b.start_time)))
          .find((sh) => new Date(`${sh.shift_date}T${hhmm(sh.start_time)}:00`) >= new Date(now.getTime() - 60 * 60000)) ?? null
      : null);
    if (!target) {
      if (manual) setTrafficCheck({
        at: now.toISOString(), shiftLabel: "nessun turno oggi", team: 0,
        inWindow: false, problems: [], published: 0,
        status: "Nessun turno in programma oggi: controllo non eseguito.",
      });
      return;
    }
    const team = teamSize(target.id);
    const shiftLabel = `turno ${hhmm(target.start_time)}–${hhmm(target.end_time)}`;
    setTrafficBusy(true);
    try {
      const res = await fetch("/api/viabilita", { cache: "no-store" });
      const data = await res.json() as {
        ok: boolean; checkedAt: string; problems: TrafficProblem[];
        sources: { name: string; ok: boolean; detail: string }[];
      };
      const problems = (Array.isArray(data.problems) ? data.problems : [])
        .filter((x) => x && typeof x.id === "string" && typeof x.text === "string")
        .map((x) => ({ id: x.id, text: x.text, source: safeText(x.source, "fonte traffico") }));
      const sourcesNote = (Array.isArray(data.sources) ? data.sources : [])
        .filter((x) => x && typeof x.name === "string")
        .map((x) => `${x.name}: ${x.ok ? "ok" : "non raggiungibile"}`).join(" · ");
      let published = 0;
      let status: string;
      if (!data.ok) {
        status = `Fonti traffico non raggiungibili: nessun avviso pubblicato. ${sourcesNote}`;
      } else if (problems.length === 0) {
        status = `Nessun problema rilevato vicino alla sede (A10 Arenzano–A26 / Arenzano–Varazze, Aurelia). ${sourcesNote}`;
      } else if (!inWindowShift) {
        status = `Problemi rilevati, ma fuori dalla finestra di inizio turno: non pubblicati in Bacheca (prova manuale). ${sourcesNote}`;
      } else if (team < 2) {
        status = `Problemi rilevati, ma squadra di ${team} ${team === 1 ? "persona" : "persone"}: con meno di 2 la squadra non esce, nessun avviso pubblicato. ${sourcesNote}`;
      } else {
        // Pubblica in Bacheca, deduplicando per turno + problema.
        const { data: existing } = await supabase.from("activity")
          .select("message").eq("shift_id", target.id).limit(100);
        const existingText = (existing ?? []).map((a: { message: string }) => a.message).join("\n");
        for (const prob of problems) {
          const marker = `[viabilita:${target.id}:${prob.id}]`;
          if (existingText.includes(marker)) continue;
          const message =
            `⚠️ VIABILITÀ — Problema vicino alla sede per il ${shiftLabel} ` +
            `(squadra di ${team}): ${prob.text} Fonte: ${prob.source}. ` +
            `Controllate prima di uscire. ${marker}`;
          const { error } = await supabase.from("activity").insert({
            type: "viabilita", message, shift_id: target.id, actor_id: user.id,
          });
          if (!error) published++;
        }
        status = published > 0
          ? `⚠️ ${published} avviso/i di viabilità pubblicato/i in Bacheca. ${sourcesNote}`
          : `Problemi già segnalati in Bacheca per questo turno: nessun doppione. ${sourcesNote}`;
        if (published > 0) {
          await loadAll();
          try {
            if ("Notification" in window && Notification.permission === "granted") {
              new Notification("⚠️ Viabilità Turni 118", {
                body: problems.map((x) => x.text).join(" "),
              });
            }
          } catch {
            // Alcuni browser in-app (es. WhatsApp/iOS) espongono
            // Notification ma non permettono di crearla: l'avviso in
            // Bacheca resta valido e l'app non deve crashare.
          }
        }
      }
      setTrafficCheck({
        at: data.checkedAt ?? now.toISOString(), shiftLabel, team,
        inWindow: !!inWindowShift, status, problems, published,
      });
    } catch {
      setTrafficCheck({
        at: now.toISOString(), shiftLabel, team, inWindow: !!inWindowShift,
        problems: [], published: 0,
        status: "Controllo non riuscito (rete): nessun avviso pubblicato.",
      });
    } finally {
      setTrafficBusy(false);
    }
  }

  // Controllo automatico: quando un volontario apre l'app nella finestra
  // di inizio turno con squadra di almeno 2 persone. Una volta per turno.
  useEffect(() => {
    if (!user || !profile || shifts.length === 0) return;
    // Questo effect si riattiva a ogni cambio iscrizioni (anche dopo una
    // cancellazione): nessuna eccezione qui deve buttare giù la pagina.
    try {
      try { if ("Notification" in window) setNotifPerm(Notification.permission); } catch { setNotifPerm("unsupported"); }
      const shift = shiftInStartWindow();
      if (!shift || trafficAutoDone.current.has(shift.id)) return;
      if (teamSize(shift.id) < 2) return;
      trafficAutoDone.current.add(shift.id);
      void runTrafficCheck(false).catch(() => {
        // Controllo viabilità fallito: nessun avviso, nessun crash.
      });
    } catch {
      // Dati turno inattesi: salta il controllo automatico.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, profile, shifts, signups]);

  async function enableNotifications() {
    try {
      if (!("Notification" in window)) { setNotifPerm("unsupported"); return; }
      const perm = await Notification.requestPermission();
      setNotifPerm(perm);
    } catch {
      setNotifPerm("unsupported");
    }
  }

  // Avviso viabilità recente in Bacheca (ultime 3 ore): banner in evidenza.
  const recentTrafficAlert = activity.find((a) =>
    safeText(a.message).startsWith("⚠️ VIABILITÀ") &&
    Date.now() - new Date(a.created_at).getTime() < 3 * 60 * 60 * 1000
  );

  async function handleAuth(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      if (mode === "register") {
        const { data, error } = await supabase.auth.signUp({
          email, password,
          options: {
            data: { name, phone, default_role: normalizeRole(role) },
            emailRedirectTo: window.location.origin,
          },
        });
        if (error) throw error;
        if (data.user && !data.session) {
          setNotice("Registrazione fatta: ti abbiamo mandato un'email di conferma. Aprila e poi accedi.");
          setMode("login");
        }
      } else if (mode === "login") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else if (mode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: window.location.origin,
        });
        if (error) throw error;
        setNotice("Se l'email è registrata, riceverai un link per impostare una nuova password.");
      } else if (mode === "reset") {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        setNotice("Password aggiornata. Sei dentro.");
        setMode("login");
        window.history.replaceState(null, "", window.location.pathname);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Qualcosa è andato storto.");
    } finally { setBusy(false); }
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault(); if (!user) return; setBusy(true); setError("");
    const draft: Profile = { id: user.id, name, phone, default_role: normalizeRole(role) };
    const { error } = await supabase.from("profiles").upsert(draft);
    if (error) setError(error.message);
    else { setProfile(draft); setNotice("Profilo salvato."); await loadAll(); }
    setBusy(false);
  }

  async function generateSchema(weeks: number) {
    if (!user || !profile) return; setBusy(true); setError(""); setNotice("");
    const rows: Omit<Shift, "id">[] = [];
    const start = new Date(); start.setHours(12, 0, 0, 0);
    for (let i = 0; i < weeks * 7; i++) {
      const d = new Date(start); d.setDate(start.getDate() + i);
      const iso = d.toISOString().slice(0, 10);
      const dow = d.getDay(); // 0 domenica, 6 sabato
      const festivo = dow === 0 || dow === 6;
      if (festivo) {
        rows.push({ shift_date: iso, start_time: "08:00", end_time: "14:00", kind: "Festivo mattina", created_by: user.id });
        rows.push({ shift_date: iso, start_time: "14:00", end_time: "20:00", kind: "Festivo pomeriggio", created_by: user.id });
        rows.push({ shift_date: iso, start_time: "20:00", end_time: "23:00", kind: "Festivo serale", created_by: user.id });
      } else {
        rows.push({ shift_date: iso, start_time: "20:00", end_time: "23:00", kind: "Feriale serale", created_by: user.id });
      }
    }
    const { error } = await supabase.from("shifts")
      .upsert(rows, { onConflict: "shift_date,start_time,end_time", ignoreDuplicates: true });
    if (error) setError(error.message);
    else {
      await postActivity(`${profile.name} ha generato lo schema turni delle prossime ${weeks} settimane.`);
      setNotice("Schema turni generato.");
      await loadAll();
    }
    setBusy(false);
  }

  async function signup(shift: Shift, chosenRole: string, crew: number) {
    if (!user || !profile) return; setError(""); setNotice("");
    const safeRole = normalizeRole(chosenRole);
    const safeCrew = crew === 2 ? 2 : 1;
    let inserted = false;
    try {
      const { error } = await supabase.from("signups")
        .insert({ shift_id: shift.id, user_id: user.id, role: safeRole, crew: safeCrew });
      if (error) { setError("Posto già preso o sei già iscritto a questo turno."); return; }
      inserted = true;
      await postActivity(
        `${safeText(profile.name, "Volontario")} si è segnato come ${safeRole} (Equipaggio ${safeCrew}) il ${fmtDate(shift.shift_date)} ${hhmm(shift.start_time)}–${hhmm(shift.end_time)}.`,
        shift.id
      );
      await loadAll();
      setNotice(`Iscrizione registrata: ${safeRole}, Equipaggio ${safeCrew}.`);
    } catch {
      // Se l'insert è riuscito, l'iscrizione è valida anche se Bacheca o
      // ricarica dati falliscono: non farla rifare al volontario.
      if (inserted) {
        setNotice(`Iscrizione registrata: ${safeRole}, Equipaggio ${safeCrew}. Ricarica la pagina per vederla aggiornata.`);
      } else {
        setError("Iscrizione non riuscita per un problema di rete: ricarica la pagina e riprova.");
      }
    }
  }

  async function cancelSignup(shift: Shift, s: Signup) {
    if (!profile || !user) return; setError(""); setNotice("");
    const crew = s.crew === 2 ? 2 : 1;
    const when = `${fmtDate(shift.shift_date)} ${hhmm(shift.start_time)}–${hhmm(shift.end_time)}`;
    let deleted = false;
    try {
      const { error } = await supabase.from("signups").delete().eq("id", s.id);
      if (error) {
        setError("Cancellazione non riuscita: ricarica la pagina e riprova.");
        return;
      }
      deleted = true;
      // Da qui la cancellazione è registrata: aggiorna subito la pagina
      // e dillo al volontario, anche se Bacheca o ricarica falliscono.
      setSignups((prev) => prev.filter((x) => x.id !== s.id));
      setNotice(`Cancellazione registrata: ${when}, Equipaggio ${crew}, ${roleLabel(s.role)}. Posto libero.`);
      try {
        await postActivity(
          `${safeText(profile.name, "Volontario")} si è cancellato dal turno ${when} (Equipaggio ${crew}, ${roleLabel(s.role)}): posto libero.`,
          shift.id
        );
      } catch {
        // Solo Bacheca mancata: la cancellazione resta valida.
      }
      try {
        await loadAll();
      } catch {
        setNotice(`Cancellazione registrata: ${when}, Equipaggio ${crew}, ${roleLabel(s.role)}. Ricarica la pagina per vederla aggiornata.`);
      }
    } catch {
      // Eccezione di rete/browser: se la delete era già riuscita non
      // far rifare la cancellazione al volontario.
      if (deleted) {
        setSignups((prev) => prev.filter((x) => x.id !== s.id));
        setNotice(`Cancellazione registrata: ${when}, Equipaggio ${crew}, ${roleLabel(s.role)}. Ricarica la pagina per vederla aggiornata.`);
      } else {
        setError("Cancellazione non riuscita per un problema di rete: ricarica la pagina, controlla il turno e riprova solo se risulti ancora segnato.");
      }
    }
  }

  const byShift = useMemo(() => {
    const map = new Map<string, Signup[]>();
    for (const s of signups) map.set(s.shift_id, [...(map.get(s.shift_id) ?? []), s]);
    return map;
  }, [signups]);

  const crewOf = (shiftId: string, crew: number) =>
    shiftCrews.find((c) => c.shift_id === shiftId && c.crew === crew);
  const hasSecondCrew = (shift: Shift) =>
    !!crewOf(shift.id, 2) || (byShift.get(shift.id) ?? []).some((s) => (s.crew ?? 1) === 2);

  // Ambulanze già in uso: altro equipaggio dello stesso turno o turno sovrapposto.
  function busyVehicles(shift: Shift, crew: number) {
    const busy = new Set<string>();
    for (const c of shiftCrews) {
      if (!c.vehicle) continue;
      if (c.shift_id === shift.id && c.crew === crew) continue;
      const other = shifts.find((x) => x.id === c.shift_id);
      if (!other) continue;
      const overlaps = other.shift_date === shift.shift_date &&
        other.start_time < shift.end_time && shift.start_time < other.end_time;
      if (overlaps) busy.add(c.vehicle);
    }
    return busy;
  }

  async function setCrewVehicle(shift: Shift, crew: number, vehicle: string) {
    if (!user) return; setError("");
    const current = crewOf(shift.id, crew)?.vehicle ?? "";
    const next = current === vehicle ? null : vehicle;
    if (next && busyVehicles(shift, crew).has(next)) {
      setError(`Ambulanza ${next} già in uso in questo orario: non è disponibile.`);
      return;
    }
    try {
      const { error } = await supabase.from("shift_crews").upsert(
        { shift_id: shift.id, crew, vehicle: next, created_by: user.id },
        { onConflict: "shift_id,crew" }
      );
      if (error) { setError("Ambulanza già assegnata a un altro equipaggio di questo turno."); return; }
      await loadAll();
    } catch {
      setError("Scelta ambulanza non riuscita per un problema di rete: ricarica la pagina e riprova.");
    }
  }

  async function addSecondCrew(shift: Shift) {
    if (!user || !profile) return; setError(""); setNotice("");
    let inserted = false;
    try {
      const { error } = await supabase.from("shift_crews")
        .insert({ shift_id: shift.id, crew: 2, vehicle: null, created_by: user.id });
      if (error) { setError("Secondo equipaggio non aggiunto: ricarica la pagina e riprova."); return; }
      inserted = true;
      setNotice("Secondo equipaggio aggiunto.");
      await postActivity(
        `${safeText(profile.name, "Volontario")} ha aggiunto il secondo equipaggio il ${fmtDate(shift.shift_date)} ${hhmm(shift.start_time)}–${hhmm(shift.end_time)}.`,
        shift.id
      );
      await loadAll();
    } catch {
      if (inserted) setNotice("Secondo equipaggio aggiunto. Ricarica la pagina per vederlo.");
      else setError("Secondo equipaggio non aggiunto per un problema di rete: ricarica la pagina e riprova.");
    }
  }

  async function removeSecondCrew(shift: Shift) {
    if (!profile || !user) return; setError(""); setNotice("");
    let deleted = false;
    try {
      const { error } = await supabase.from("shift_crews")
        .delete().eq("shift_id", shift.id).eq("crew", 2);
      if (error) { setError("Secondo equipaggio non tolto: ricarica la pagina e riprova."); return; }
      deleted = true;
      setShiftCrews((prev) => prev.filter((c) => !(c.shift_id === shift.id && c.crew === 2)));
      setNotice("Secondo equipaggio tolto.");
      await postActivity(
        `${safeText(profile.name, "Volontario")} ha tolto il secondo equipaggio il ${fmtDate(shift.shift_date)} ${hhmm(shift.start_time)}–${hhmm(shift.end_time)}.`,
        shift.id
      );
      await loadAll();
    } catch {
      if (deleted) setNotice("Secondo equipaggio tolto. Ricarica la pagina per vederlo aggiornato.");
      else setError("Secondo equipaggio non tolto per un problema di rete: ricarica la pagina e riprova.");
    }
  }

  if (!supabaseConfigured) {
    return (
      <div className="wrap"><div className="card">
        <h2>Configurazione mancante</h2>
        <p>Imposta <code>NEXT_PUBLIC_SUPABASE_URL</code> e <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> (vedi README).</p>
      </div></div>
    );
  }
  if (loading) return <div className="wrap"><p>Caricamento…</p></div>;

  // ---------- Schermate di accesso ----------
  if (!user || mode === "reset") {
    return (
      <>
        <header className="top"><div className="inner">
          <div><h1>Turni 118 Croce Rossa</h1><p>Turni di copertura sede e checklist ambulanza</p></div>
        </div></header>
        <div className="wrap">
          <div className="card">
            <h2>{mode === "register" ? "Registrati" : mode === "forgot" ? "Password dimenticata" : mode === "reset" ? "Nuova password" : "Accedi"}</h2>
            <form onSubmit={handleAuth}>
              {mode === "register" && (<>
                <label>Nome e cognome</label>
                <input required value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
                <label>Numero di cellulare</label>
                <input required value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" autoComplete="tel" placeholder="333 1234567" />
                <label>Ruolo abituale</label>
                <select value={role} onChange={(e) => setRole(e.target.value)}>
                  {ROLES.map((r) => <option key={r}>{r}</option>)}
                </select>
              </>)}
              {mode !== "reset" && (<>
                <label>Email</label>
                <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
              </>)}
              {mode !== "forgot" && (<>
                <label>{mode === "reset" ? "Nuova password" : "Password"}</label>
                <input required type="password" minLength={6} value={password} onChange={(e) => setPassword(e.target.value)}
                  autoComplete={mode === "login" ? "current-password" : "new-password"} />
              </>)}
              <button className="primary" disabled={busy}>
                {busy ? "Un attimo…" : mode === "register" ? "Crea il mio account" : mode === "forgot" ? "Mandami il link" : mode === "reset" ? "Salva nuova password" : "Entra"}
              </button>
            </form>
            {error && <div className="err">{error}</div>}
            {notice && <div className="ok">{notice}</div>}
            <p className="muted" style={{ marginTop: 16 }}>
              {mode === "login" && (<>
                Non hai un account? <a className="link" onClick={() => setMode("register")}>Registrati</a>
                {" · "}<a className="link" onClick={() => setMode("forgot")}>Password dimenticata?</a>
              </>)}
              {mode !== "login" && mode !== "reset" && (
                <>Hai già un account? <a className="link" onClick={() => setMode("login")}>Accedi</a></>
              )}
            </p>
          </div>
        </div>
      </>
    );
  }

  // ---------- Profilo da completare ----------
  if (!profile) {
    return (
      <div className="wrap"><div className="card">
        <h2>Completa il tuo profilo</h2>
        <form onSubmit={saveProfile}>
          <label>Nome e cognome</label>
          <input required value={name} onChange={(e) => setName(e.target.value)} />
          <label>Numero di cellulare</label>
          <input required value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" />
          <label>Ruolo abituale</label>
          <select value={role} onChange={(e) => setRole(e.target.value)}>
            {ROLES.map((r) => <option key={r}>{r}</option>)}
          </select>
          <button className="primary" disabled={busy}>Salva profilo</button>
        </form>
        {error && <div className="err">{error}</div>}
      </div></div>
    );
  }

  // ---------- App ----------
  return (
    <>
      <header className="top"><div className="inner">
        <div><h1>Turni 118</h1><p>Ciao {safeText(profile.name, "Volontario")} · {roleLabel(profile.default_role)}</p></div>
        <button className="ghost small" onClick={() => supabase.auth.signOut()}>Esci</button>
      </div></header>
      <div className="wrap">
        <div className="tabs">
          <button className={tab === "turni" ? "active" : ""} onClick={() => setTab("turni")}>Turni</button>
          <button className={tab === "viabilita" ? "active" : ""} onClick={() => setTab("viabilita")}>Viabilità</button>
          <button className={tab === "bacheca" ? "active" : ""} onClick={() => setTab("bacheca")}>Bacheca</button>
          <button className={tab === "archivio" ? "active" : ""} onClick={() => { setTab("archivio"); loadArchive(); }}>Archivio</button>
          <button className={tab === "account" ? "active" : ""} onClick={() => { setName(profile.name); setPhone(profile.phone); setRole(normalizeRole(profile.default_role)); setTab("account"); }}>Account</button>
        </div>
        {error && <div className="err">{error}</div>}
        {notice && <div className="ok">{notice}</div>}
        {recentTrafficAlert && (
          <button className="traffic-banner" onClick={() => setTab("bacheca")}>
            {safeText(recentTrafficAlert.message).replace(/\s*\[viabilita:[^\]]+\]/, "")}
            <span> Tocca per aprire la Bacheca.</span>
          </button>
        )}

        {tab === "turni" && (<>
          <div className="card">
            <h2>Schema sede</h2>
            <p className="muted">Feriali serali 20:00–23:00 · Festivi (sab/dom) 08:00–14:00, 14:00–20:00, 20:00–23:00. I turni già esistenti non vengono duplicati.</p>
            <div className="row">
              <button className="ghost" disabled={busy} onClick={() => generateSchema(2)}>Genera 2 settimane</button>
              <button className="ghost" disabled={busy} onClick={() => generateSchema(4)}>Genera 4 settimane</button>
            </div>
          </div>

          {shifts.length === 0 && <div className="card"><p>Nessun turno in programma. Genera lo schema qui sopra.</p></div>}

          {shifts.map((shift) => {
            const list = byShift.get(shift.id) ?? [];
            const mine = list.find((s) => s.user_id === user.id);
            const crews = hasSecondCrew(shift) ? [1, 2] : [1];
            return (
              <div className="card" key={shift.id}>
                <span className="badge">{shift.kind}</span>
                <h2 style={{ textTransform: "capitalize", marginTop: 8 }}>{fmtDate(shift.shift_date)}</h2>
                <p className="muted">{hhmm(shift.start_time)} – {hhmm(shift.end_time)}</p>
                {crews.map((crew) => {
                  const crewList = list.filter((x) => (x.crew ?? 1) === crew);
                  const vehicle = crewOf(shift.id, crew)?.vehicle ?? "";
                  const busy = busyVehicles(shift, crew);
                  const checkKey = `${shift.id}:${crew}`;
                  return (
                    <div key={crew}>
                      <h3>Equipaggio {crew}{vehicle ? ` · Ambulanza ${vehicle}` : ""}</h3>
                      <label>Ambulanza</label>
                      <div className="seg">
                        {VEHICLES.map((v) => {
                          const unavailable = busy.has(v) && vehicle !== v;
                          return (
                            <button key={v} type="button" disabled={unavailable}
                              className={vehicle === v ? "on-presente" : ""}
                              onClick={() => setCrewVehicle(shift, crew, v)}>
                              {v}{unavailable ? " (in uso)" : ""}
                            </button>
                          );
                        })}
                      </div>
                      {ROLES.map((r) => {
                        const s = crewList.find((x) => x.role === r);
                        return (
                          <div className="slot" key={r}>
                            <div>
                              <div className="role">{r}</div>
                              {s
                                ? <div className="muted">{profiles[s.user_id]?.name ?? "Volontario"}{profiles[s.user_id]?.phone ? ` · ${profiles[s.user_id].phone}` : ""}</div>
                                : <div className="free">Posto libero</div>}
                            </div>
                            {s?.user_id === user.id
                              ? <button className="ghost small" onClick={() => cancelSignup(shift, s)}>Cancellami</button>
                              : !s && !mine
                                ? <button className="ghost small" onClick={() => signup(shift, r, crew)}>Segnami</button>
                                : null}
                          </div>
                        );
                      })}
                      {crewList.filter((x) => !isRole(x.role)).map((s) => (
                        <div className="slot" key={s.id}>
                          <div>
                            <div className="role">{roleLabel(s.role)}</div>
                            <div className="muted">{profiles[s.user_id]?.name ?? "Volontario"}{profiles[s.user_id]?.phone ? ` · ${profiles[s.user_id].phone}` : ""}</div>
                          </div>
                          {s.user_id === user.id && (
                            <button className="ghost small" onClick={() => cancelSignup(shift, s)}>Cancellami</button>
                          )}
                        </div>
                      ))}
                      <button className="ghost" style={{ width: "100%", marginTop: 12 }}
                        onClick={() => setOpenChecklist(openChecklist === checkKey ? null : checkKey)}>
                        {openChecklist === checkKey ? `Chiudi checklist Equipaggio ${crew}` : `Checklist Equipaggio ${crew}${vehicle ? ` · ambulanza ${vehicle}` : ""}`}
                      </button>
                      {openChecklist === checkKey && (
                        <Checklist shift={shift} crew={crew} vehicle={vehicle} userId={user.id} profileName={profile.name}
                          onDone={async (msg) => { await postActivity(msg, shift.id); await loadAll(); }} />
                      )}
                      {crew === 2 && crewList.length === 0 && (
                        <button className="ghost small" style={{ marginTop: 8 }}
                          onClick={() => removeSecondCrew(shift)}>
                          Togli secondo equipaggio
                        </button>
                      )}
                    </div>
                  );
                })}
                {!hasSecondCrew(shift) && (
                  <button className="ghost" style={{ width: "100%", marginTop: 12 }}
                    onClick={() => addSecondCrew(shift)}>
                    Aggiungi secondo equipaggio
                  </button>
                )}
              </div>
            );
          })}
        </>)}

        {tab === "viabilita" && (
          <div className="card">
            <h2>Viabilità zona sede</h2>
            <div style={{ border: "1px solid #e3e3e6", borderRadius: 10, padding: 12, marginBottom: 12 }}>
              <strong>Controllo automatico a inizio turno</strong>
              <p className="muted" style={{ margin: "6px 0" }}>
                Quando un volontario apre l'app da 30 minuti prima a 60 minuti dopo l'inizio
                del turno (08:00, 14:00 o 20:00), l'app controlla la viabilità vicino alla sede:
                A10 tratti Arenzano–allacciamento A26 e Arenzano–Varazze, Aurelia SS1 zona
                Arenzano/Varazze/Cogoleto. Solo se nel turno ci sono almeno 2 persone segnate
                (altrimenti la squadra non esce) e solo se risultano chiusure, code o incidenti,
                l'avviso ⚠️ VIABILITÀ viene pubblicato in Bacheca e mostrato in evidenza qui sopra.
                Se non ci sono problemi, o le fonti non rispondono, non viene pubblicato nulla.
              </p>
              <div className="row" style={{ flexWrap: "wrap" }}>
                <button className="ghost small" disabled={trafficBusy} onClick={() => runTrafficCheck(true)}>
                  {trafficBusy ? "Controllo in corso…" : "Controlla ora"}
                </button>
                {notifPerm !== "granted" && notifPerm !== "unsupported" && (
                  <button className="ghost small" onClick={enableNotifications}>
                    Attiva notifiche viabilità
                  </button>
                )}
                {notifPerm === "granted" && <span className="muted">Notifiche attive su questo telefono.</span>}
                {notifPerm === "denied" && <span className="muted">Notifiche bloccate dal browser: riattivale dalle impostazioni del sito.</span>}
              </div>
              {trafficCheck && (
                <div style={{ marginTop: 10 }}>
                  <p style={{ margin: "4px 0" }}>
                    <strong>Ultimo controllo</strong> {new Date(trafficCheck.at).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}
                    {" · "}{trafficCheck.shiftLabel}
                    {" · "}squadra: {trafficCheck.team} {trafficCheck.team === 1 ? "persona" : "persone"}
                    {trafficCheck.inWindow ? " · finestra di inizio turno" : " · fuori finestra (prova manuale)"}
                  </p>
                  <p style={{ margin: "4px 0" }}>{trafficCheck.status}</p>
                  {trafficCheck.problems.map((prob) => (
                    <p key={prob.id} style={{ margin: "4px 0" }}>⚠️ {prob.text} <span className="muted">({prob.source})</span></p>
                  ))}
                </div>
              )}
            </div>
            <div style={{ background: "#fff4e5", border: "1px solid #f0c36d", borderRadius: 10, padding: 12, marginBottom: 12 }}>
              <strong>⚠️ Chiusure autostradali A10</strong>
              <p style={{ margin: "6px 0" }}>Di notte sono frequenti le chiusure dei tratti <strong>Arenzano – allacciamento A26</strong> e <strong>Arenzano – Varazze</strong>, con uscita obbligatoria e deviazione sull'Aurelia. Controlla sempre prima del turno serale/notturno.</p>
              <div className="row" style={{ flexWrap: "wrap" }}>
                <a className="ghost small" style={{ textDecoration: "none", padding: "8px 12px", borderRadius: 8 }} href="https://www.autostrade.it/it/previsioni" target="_blank" rel="noreferrer">Autostrade: chiusure previste</a>
                <a className="ghost small" style={{ textDecoration: "none", padding: "8px 12px", borderRadius: 8 }} href="https://www.autostrade.it/it/infoviabilita/traffico-in-real-time" target="_blank" rel="noreferrer">Autostrade: traffico in tempo reale</a>
                <a className="ghost small" style={{ textDecoration: "none", padding: "8px 12px", borderRadius: 8 }} href="https://t.me/s/aspiMyWayLiguria" target="_blank" rel="noreferrer">Alert Telegram Autostrade Liguria</a>
                <a className="ghost small" style={{ textDecoration: "none", padding: "8px 12px", borderRadius: 8 }} href="tel:803111">Call center viabilità 803.111</a>
              </div>
            </div>
            <p className="muted">Traffico in tempo reale intorno ad Arenzano: A10, Aurelia e strade limitrofe. Verde scorrevole, giallo rallentamenti, rosso code o blocchi.</p>
            <iframe
              title="Traffico in tempo reale Arenzano"
              src="https://maps.google.com/maps?q=Arenzano%20GE&z=12&layer=t&output=embed"
              style={{ width: "100%", height: 420, border: 0, borderRadius: 10 }}
              loading="lazy"
            />
            <div className="row" style={{ marginTop: 12, flexWrap: "wrap" }}>
              <a className="ghost small" style={{ textDecoration: "none", padding: "8px 12px", borderRadius: 8 }} href="https://www.autostrade.it/it/infoviabilita/traffico-in-real-time" target="_blank" rel="noreferrer">Autostrade: traffico in tempo reale</a>
              <a className="ghost small" style={{ textDecoration: "none", padding: "8px 12px", borderRadius: 8 }} href="https://www.autostrade.it/it/autostrade-per-genova/traffico-fasce-orarie-cantieri-liguria" target="_blank" rel="noreferrer">Tempi di percorrenza Liguria</a>
              <a className="ghost small" style={{ textDecoration: "none", padding: "8px 12px", borderRadius: 8 }} href="https://www.stradeanas.it/it/vai-traffico-in-tempo-reale" target="_blank" rel="noreferrer">ANAS VAI: mappa traffico (cerca Aurelia/Arenzano)</a>
              <a className="ghost small" style={{ textDecoration: "none", padding: "8px 12px", borderRadius: 8 }} href="https://www.waze.com/ul?ll=44.401%2C8.684&z=10" target="_blank" rel="noreferrer">Waze: mappa e percorso per Arenzano</a>
            </div>
            <p className="muted" style={{ marginTop: 12 }}>Per un blocco importante vicino alla sede, segnalalo in Bacheca così lo vedono tutti i volontari in turno.</p>
          </div>
        )}

        {tab === "bacheca" && (
          <div className="card">
            <h2>Bacheca</h2>
            <p className="muted">Iscrizioni, cancellazioni e mancanze segnalate in checklist.</p>
            {activity.length === 0 && <p className="muted">Ancora nessun aggiornamento.</p>}
            {activity.map((a) => (
              <div className={safeText(a.message).startsWith("⚠️ VIABILITÀ") ? "activity-item traffic-item" : "activity-item"} key={a.id}>
                {safeText(a.message).replace(/\s*\[viabilita:[^\]]+\]/, "")}
                <time>{new Date(a.created_at).toLocaleString("it-IT")}</time>
              </div>
            ))}
          </div>
        )}

        {tab === "archivio" && (
          <div className="card">
            <h2>Checklist archiviate</h2>
            <p className="muted">Ogni checklist chiusa resta salvata qui: aprila per consultarla o scaricala in PDF.</p>
            {archiveBusy && <p className="muted">Caricamento…</p>}
            {!archiveBusy && archive.length === 0 && <p className="muted">Ancora nessuna checklist chiusa.</p>}
            {archive.map((c) => {
              const shift = archiveShifts[c.shift_id];
              const { vehicle, notes } = parseClosureNotes(c.notes);
              const key = `${c.shift_id}:${c.crew}`;
              const firma = openArchive === key ? archiveEntries.find((e) => e.item_key === "firma") : undefined;
              const visibleEntries = archiveEntries.filter((e) => e.item_key !== "firma" && keysForVehicle(vehicle).has(e.item_key));
              const problems = openArchive === key ? visibleEntries.filter((e) => e.status !== "presente") : [];
              return (
                <div className="activity-item" key={key}>
                  <div style={{ fontWeight: 600 }}>
                    {shift ? `${fmtDate(shift.shift_date)} ${hhmm(shift.start_time)}–${hhmm(shift.end_time)}` : "Turno"}
                    {` · Equipaggio ${c.crew}${vehicle ? ` · Ambulanza ${vehicle}` : ""}`}
                  </div>
                  <time>
                    Chiusa da {c.closed_by ? profiles[c.closed_by]?.name ?? "Volontario" : "Volontario"} il {new Date(c.closed_at).toLocaleString("it-IT")}
                    {c.km != null ? ` · km ${c.km}` : ""}{c.fuel ? ` · carburante ${c.fuel}` : ""}
                  </time>
                  {notes && <div>{notes}</div>}
                  <div className="row" style={{ marginTop: 8 }}>
                    <button className="ghost small" onClick={() => openArchiveDetail(c)}>
                      {openArchive === key ? "Chiudi" : "Consulta"}
                    </button>
                    <button className="ghost small" onClick={() => downloadPdf(c)}>Scarica PDF</button>
                  </div>
                  {openArchive === key && (
                    <div style={{ marginTop: 10 }}>
                      {archiveEntries.length === 0 && <p className="muted">Caricamento voci…</p>}
                      {(firma || c.closed_by) && (
                        <div style={{ margin: "14px 0 4px", textAlign: "right" }}>
                          <div className="muted">Firma</div>
                          <div style={{ fontFamily: "'Snell Roundhand','Brush Script MT','Segoe Script',cursive", fontStyle: "italic", fontSize: 34, lineHeight: 1.2 }}>{firma?.label ?? profiles[c.closed_by ?? ""]?.name ?? "Volontario"}</div>
                        </div>
                      )}
                      {problems.length > 0 && (
                        <p><strong>Problemi segnalati:</strong> {problems.map((e) => `${e.label} (${statusLabel(e.status)})`).join(", ")}</p>
                      )}
                      {groupEntries(visibleEntries, vehicle).map(({ category, items }) => (
                        <div key={category}>
                          <h3>{category}</h3>
                          {items.map((e) => (
                            <div key={e.item_key} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "3px 0" }}>
                              <span>{e.label}{e.note ? ` (${e.note})` : ""}</span>
                              <strong>{statusLabel(e.status)}</strong>
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {tab === "account" && (
          <div className="card">
            <h2>Il mio account</h2>
            <p className="muted">Email di accesso: {user.email}</p>
            <form onSubmit={saveProfile}>
              <label>Nome e cognome</label>
              <input required value={name} onChange={(e) => setName(e.target.value)} />
              <label>Numero di cellulare</label>
              <input required value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" />
              <label>Ruolo abituale (proposto a ogni iscrizione, sempre modificabile)</label>
              <select value={role} onChange={(e) => setRole(e.target.value)}>
                {ROLES.map((r) => <option key={r}>{r}</option>)}
              </select>
              <button className="primary" disabled={busy}>Salva modifiche</button>
            </form>
            <AdminEmail />
          </div>
        )}
      </div>
    </>
  );
}

// Pannello amministratore: email di gruppo ai volontari iscritti.
// Visibile solo se l'email loggata è in ADMIN_EMAILS (verifica server);
// per tutti gli altri non compare nulla.
function AdminEmail() {
  const [visible, setVisible] = useState(false);
  const [adminEmail, setAdminEmail] = useState("");
  const [configured, setConfigured] = useState(false);
  const [missing, setMissing] = useState<string[]>([]);
  const [subject, setSubject] = useState("");
  const [text, setText] = useState("");
  const [recipients, setRecipients] = useState<number | null>(null);
  const [subscribers, setSubscribers] = useState<{ email: string; name: string | null; phone: string | null; defaultRole: string | null; registeredAt: string | null; confirmedAt: string | null }[] | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function call(method: string, body?: unknown) {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return null;
    const res = await fetch("/api/admin/email", {
      method,
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
      cache: "no-store",
    });
    return { status: res.status, data: await res.json().catch(() => ({})) };
  }

  useEffect(() => {
    (async () => {
      const r = await call("GET");
      if (!r || r.status !== 200) return; // non admin o non configurato: nascosto
      setVisible(true);
      setAdminEmail(r.data.admin ?? "");
      setConfigured(Boolean(r.data.configured));
      setMissing(r.data.missing ?? []);
      setSubject(r.data.defaultSubject ?? "");
      setText(r.data.defaultText ?? "");
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!visible) return null;

  async function preview() {
    setBusy(true); setMsg("");
    const r = await call("POST", { action: "preview" });
    setBusy(false);
    if (!r) { setMsg("Sessione scaduta: esci e rientra."); return; }
    if (r.status !== 200) { setMsg(r.data.error ?? "Anteprima non riuscita."); return; }
    setRecipients(r.data.recipients);
    setConfigured(Boolean(r.data.configured));
    setMissing(r.data.missing ?? []);
    setMsg(r.data.warning ?? `Destinatari: ${r.data.recipients} volontari iscritti. Nessuna email inviata: è solo l'anteprima.`);
  }

  async function showSubscribers() {
    if (subscribers) { setSubscribers(null); return; }
    setBusy(true); setMsg("");
    const r = await call("POST", { action: "subscribers" });
    setBusy(false);
    if (!r) { setMsg("Sessione scaduta: esci e rientra."); return; }
    if (r.status !== 200) { setMsg(r.data.error ?? "Elenco iscritti non riuscito."); return; }
    setSubscribers(r.data.subscribers ?? []);
    setRecipients(r.data.recipients ?? (r.data.subscribers ?? []).length);
  }

  async function sendTest() {
    if (!window.confirm(`Inviare una prova solo a te${adminEmail ? ` (${adminEmail})` : ""}? Nessun volontario la riceverà.`)) return;
    setBusy(true); setMsg("");
    const r = await call("POST", { action: "test", subject, text, confirm: true });
    setBusy(false);
    if (!r) { setMsg("Sessione scaduta: esci e rientra."); return; }
    setMsg(r.status === 200
      ? `Prova inviata solo a te (${r.data.to ?? adminEmail}). Controlla posta in arrivo e spam.`
      : r.data.error ?? "Invio di prova non riuscito.");
  }

  async function send() {
    if (recipients === null) { setMsg("Prima tocca «Anteprima destinatari»."); return; }
    if (!window.confirm(`Inviare questa email a ${recipients} volontari iscritti?`)) return;
    setBusy(true); setMsg("");
    const r = await call("POST", { action: "send", subject, text, confirm: true });
    setBusy(false);
    if (!r) { setMsg("Sessione scaduta: esci e rientra."); return; }
    setMsg(r.status === 200
      ? `Email inviata a ${r.data.sent} volontari.`
      : r.data.error ?? "Invio non riuscito.");
  }

  return (
    <div style={{ borderTop: "1px solid #e3e3e6", marginTop: 20, paddingTop: 16 }}>
      <h3>Email ai volontari (amministratore)</h3>
      {!configured && (
        <p className="muted">
          Configurazione email non completa: mancano {missing.join(", ")} su Vercel.
          Finché non sono inserite, nessuna email può partire.
        </p>
      )}
      <label>Oggetto</label>
      <input value={subject} onChange={(e) => setSubject(e.target.value)} />
      <label>Testo</label>
      <textarea rows={12} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="row" style={{ flexWrap: "wrap", marginTop: 10 }}>
        <button className="ghost small" disabled={busy} onClick={preview}>Anteprima destinatari</button>
        <button className="ghost small" disabled={busy} onClick={sendTest}>Invia prova solo a me</button>
        <button className="ghost small" disabled={busy} onClick={showSubscribers}>{subscribers ? "Nascondi iscritti" : "Vedi iscritti"}</button>
        <button className="primary" style={{ width: "auto" }} disabled={busy || recipients === null} onClick={send}>
          Invia a tutti gli iscritti
        </button>
      </div>
      {msg && <p style={{ marginTop: 10 }}>{msg}</p>}
      {subscribers && (
        <div style={{ marginTop: 12 }}>
          <p><strong>Iscritti ({subscribers.length})</strong></p>
          {subscribers.map((s) => (
            <div key={s.email} style={{ borderTop: "1px solid #e3e3e6", padding: "8px 0" }}>
              <div><strong>{s.name ?? "Senza nome nel profilo"}</strong>{s.defaultRole ? ` · ${s.defaultRole}` : ""}</div>
              <div className="muted">{s.email}{s.phone ? ` · ${s.phone}` : ""}</div>
              {(s.registeredAt || s.confirmedAt) && (
                <div className="muted">
                  {s.registeredAt ? `Registrato il ${new Date(s.registeredAt).toLocaleDateString("it-IT")}` : ""}
                  {s.confirmedAt ? ` · email confermata il ${new Date(s.confirmedAt).toLocaleDateString("it-IT")}` : ""}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Checklist({ shift, crew, vehicle, userId, profileName, onDone }: {
  shift: Shift; crew: number; vehicle: string; userId: string; profileName: string;
  onDone: (msg: string) => Promise<void>;
}) {
  const [entries, setEntries] = useState<Record<string, Entry>>({});
  const [km, setKm] = useState("");
  const [fuel, setFuel] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");


  // Checklist del mezzo scelto dall'equipaggio: cambiando mezzo, le voci
  // comuni mantengono lo stato già segnato (chiave categoria+voce); le
  // voci non presenti sul nuovo mezzo non vengono chiuse né archiviate.
  const visible = checklistForVehicle(vehicle);
  const provisional = PROVISIONAL_VEHICLES.has(vehicle);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("checklist_entries").select("*")
        .eq("shift_id", shift.id).eq("crew", crew);
      if (data) setEntries(Object.fromEntries((data as Entry[]).map((e) => [e.item_key, e])));
      const { data: closure } = await supabase.from("checklist_closures")
        .select("*").eq("shift_id", shift.id).eq("crew", crew).maybeSingle();
      if (closure) {
        setKm(closure.km?.toString() ?? ""); setFuel(closure.fuel ?? "");
        const m = (closure.notes ?? "").match(/^\[Ambulanza (\d+)\]\s*/);
        setNotes(m ? (closure.notes ?? "").slice(m[0].length) : (closure.notes ?? ""));
      }
    })();
  }, [shift.id, crew]);

  async function setStatus(category: string, label: string, status: string) {
    const key = itemKey(category, label);
    const prev = entries[key];
    const entry: Entry = { item_key: key, category, label, status, note: prev?.note ?? null };
    setEntries((s) => ({ ...s, [key]: entry }));
    await supabase.from("checklist_entries").upsert(
      { shift_id: shift.id, crew, ...entry, updated_by: userId, updated_at: new Date().toISOString() },
      { onConflict: "shift_id,crew,item_key" }
    );
  }

  async function close() {
    setBusy(true); setMsg("");
    // Segna "presente" tutto ciò che non è stato toccato
    const rows = visible.flatMap(({ category, items }) => items.map(({ label }) => {
      const key = itemKey(category, label);
      return {
        shift_id: shift.id, crew, item_key: key, category, label,
        status: entries[key]?.status ?? "presente",
        note: entries[key]?.note ?? null, updated_by: userId,
        updated_at: new Date().toISOString(),
      };
    }));
    await supabase.from("checklist_entries").upsert(rows, { onConflict: "shift_id,crew,item_key" });
    // Pulizia: via le voci di vecchie versioni della checklist rimaste salvate
    const keep = new Set(rows.map((r) => r.item_key));
    const { data: existing } = await supabase.from("checklist_entries").select("item_key")
      .eq("shift_id", shift.id).eq("crew", crew);
    const stale = (existing ?? []).map((e: { item_key: string }) => e.item_key)
      .filter((k: string) => k !== "firma" && !keep.has(k));
    if (stale.length) {
      await supabase.from("checklist_entries").delete()
        .eq("shift_id", shift.id).eq("crew", crew).in("item_key", stale);
    }
    await supabase.from("checklist_entries").upsert({
      shift_id: shift.id, crew, item_key: "firma", category: "Firma",
      label: profileName, status: "presente", note: null,
      updated_by: userId, updated_at: new Date().toISOString(),
    }, { onConflict: "shift_id,crew,item_key" });
    const storedNotes = vehicle
      ? `[Ambulanza ${vehicle}]${notes ? " " + notes : ""}`
      : notes || null;
    await supabase.from("checklist_closures").upsert({
      shift_id: shift.id, crew, km: km ? parseInt(km, 10) : null,
      fuel: fuel || null, notes: storedNotes,
      closed_by: userId, closed_at: new Date().toISOString(),
    }, { onConflict: "shift_id,crew" });
    const problems = rows.filter((r) => r.status !== "presente");
    const when = `${fmtDate(shift.shift_date)} ${hhmm(shift.start_time)}–${hhmm(shift.end_time)}`;
    const mezzo = vehicle ? `, ambulanza ${vehicle}` : "";
    const text = problems.length
      ? `Checklist Equipaggio ${crew}${mezzo} ${when} chiusa da ${profileName}: ${problems.map((p) => `${p.label} (${p.status === "manca" ? "MANCA" : "da sostituire"})`).join(", ")}.`
      : `Checklist Equipaggio ${crew}${mezzo} ${when} chiusa da ${profileName}: tutto presente.`;
    await onDone(text);
    setMsg("Checklist chiusa, pubblicata in Bacheca e archiviata: la trovi nella scheda Archivio, anche in PDF.");
    setBusy(false);
  }

  return (
    <div>
      <p className="muted">
        {vehicle
          ? `Checklist Equipaggio ${crew} · ambulanza ${vehicle}`
          : `Checklist Equipaggio ${crew} · scegli l'ambulanza qui sopra prima di chiudere`}
      </p>
      {provisional && (
        <p className="muted">
          Checklist provvisoria uguale alla 3091: da verificare su questo mezzo.
        </p>
      )}
      {visible.map(({ category, items }) => (
        <div key={category}>
          <h3>{category}</h3>
          {items.map(({ label }) => {
            const key = itemKey(category, label);
            const status = entries[key]?.status;
            return (
              <div className="check-item" key={key}>
                <div className="label">{label}</div>
                <div className="seg">
                  {(["presente", "manca", "sostituire"] as const).map((s) => (
                    <button key={s} type="button"
                      className={status === s ? `on-${s}` : ""}
                      onClick={() => setStatus(category, label, s)}>
                      {s === "presente" ? "Presente" : s === "manca" ? "Manca" : "Sostituire"}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ))}
      <label>Chilometri ambulanza</label>
      <input inputMode="numeric" value={km} onChange={(e) => setKm(e.target.value)} placeholder="es. 123456" />
      <label>Carburante</label>
      <select value={fuel} onChange={(e) => setFuel(e.target.value)}>
        <option value="">—</option><option>Pieno</option><option>3/4</option>
        <option>Metà</option><option>1/4</option><option>Riserva</option>
      </select>
      <label>Note e danni rilevanti</label>
      <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Note, danni rilevanti, segnalazioni per chi arriva dopo…" />
      <button className="primary" disabled={busy} onClick={close}>
        {busy ? "Chiusura…" : "Chiudi checklist, pubblica e archivia"}
      </button>
      {msg && <div className="ok">{msg}</div>}
    </div>
  );
}
