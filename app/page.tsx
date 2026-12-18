"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase, supabaseConfigured } from "@/lib/supabase";

const ROLES = ["Autista", "Capo equipaggio", "Soccorritore", "Soccorritore 2"] as const;

// Checklist "Allegato A: Controllo Ambulanza" CRI Comitato di Arenzano
// (foto cartacea fornita da Salvatore il 18 dicembre 2026).
// notOn = ID ambulanza per cui la voce è segnata "NO" sul foglio.
// Le voci barrate a penna sul foglio sono escluse.
const VEHICLES = ["93", "94", "96", "98", "99"] as const;
type CheckItem = { label: string; notOn?: string[] };
const CHECKLIST: { category: string; items: CheckItem[] }[] = [
  { category: "Attrezzatura ambulanza", items: [
    { label: "Barella" }, { label: "Coperta" }, { label: "Sedia", notOn: ["99"] },
    { label: "Cucchiaio - Spinale - SCCOP" },
    { label: "Collari cervicali (rosso/verde - giallo/arancione)" },
    { label: "Salviette di carta" },
    { label: "Guanti taglia S" }, { label: "Guanti taglia M" }, { label: "Guanti taglia L" },
  ] },
  { category: "Panca", items: [
    { label: "Materassino a depressione con pompetta", notOn: ["94"] },
    { label: "Scatola porta aghi" }, { label: "Telo portaferiti" },
  ] },
  { category: "Sopra porta", items: [
    { label: "Ferma capo (base + 2 lacci + cuscino)" },
    { label: "Ragno" },
    { label: "Ked completo" }, { label: "Telo da trasporto" },
  ] },
  { category: "Ossigeno e immobilizzazione", items: [
    { label: "Steccobende", notOn: ["94", "96", "98", "99"] },
    { label: "AMBU con reservoir (1 maschera bimbo + 3 adulti)", notOn: ["94", "99"] },
    { label: "N° 6 mascherine O2 adulto" }, { label: "N° 2 bombolini O2" },
    { label: "Pressione bombole O2 (sostituire se < 50 atm)" },
  ] },
  { category: "1° cassetto", items: [
    { label: "Forbici Robins" }, { label: "Forbici piccole" }, { label: "Tiralingua" },
    { label: "Apribocca" }, { label: "Fonendo" },
    { label: "Raccordi canule aspirazione" }, { label: "N° 3 occhiali di protezione" },
  ] },
  { category: "2° cassetto", items: [
    { label: "Canule di Guedel (00-0-1-2-3-4)" },
    { label: "N° 2 masch. O2 pediatriche" }, { label: "N° 1 maschera Venturi" },
  ] },
  { category: "3° cassetto", items: [{ label: "Elettrodi - Gel - Rasoi" }] },
  { category: "Alto sinistra", items: [
    { label: "Canule di aspirazione" },
    { label: "Aspiratore automatico", notOn: ["94", "99"] },
    { label: "N° 4 soluzioni di fisiologica 0,9% cloruro di sodio e acqua distillata" },
    { label: "N° 12 ghiaccio" }, { label: "N° 6 sacchettini" },
    { label: "N° 2 porta flebo" }, { label: "N° 4 lenzuola" },
  ] },
  { category: "Alto destra", items: [
    { label: "N° 3 cinghie" }, { label: "Nastrocerotto - Selfix" },
    { label: "Garze sterili e non" }, { label: "Scatola cerotti" },
    { label: "Salviette ammoniaca" }, { label: "N° 3 teli termici" },
  ] },
  { category: "Tasca destra", items: [
    { label: "Set paziente infetto" }, { label: "Set parto" },
    { label: "Set accesso venoso" }, { label: "Abbattitore odori sgradevoli" },
    { label: "Pedilok", notOn: ["94", "98", "99"] },
  ] },
  { category: "Pediatrico", items: [
    { label: "N° 3 steccobende blu pediatrico", notOn: ["94", "98", "99"] },
    { label: "N° 3 collari cervicali pediatrico", notOn: ["94", "98", "99"] },
    { label: "Rescue bag pediatrica", notOn: ["94", "98", "99"] },
  ] },
  { category: "DAE", items: [
    { label: "Indicatore di stato" }, { label: "Piastre + N° 2 rasoi" },
    { label: "N° 1 batteria di scorta" },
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
    { label: "Fonendo - Sfigmomanometro" }, { label: "Pulsimetro - Termometro" },
    { label: "Pile di ricambio" },
  ] },
  { category: "Rescue Bag Grande - Tasche", items: [
    { label: "Interno laterale: N° 5 mascherine O2 pediatriche" },
    { label: "Interno anteriore: N° 2 teli termici + N° 2 teli sterili" },
    { label: "Interno anteriore: Forbici di Robins" },
    { label: "Tasca esterna: Guanti" },
  ] },
  { category: "Cabina guida", items: [
    { label: "Carburante" }, { label: "N° 3 torce antivento + accendino" },
    { label: "Mascherine" },
    { label: "Guanti taglia S (cabina)" }, { label: "Guanti taglia M (cabina)" },
    { label: "Guanti taglia L (cabina)" },
    { label: "Libretto vettura + Tuttocittà" }, { label: "Sapone lavamani" },
    { label: "Blocco rapportini" }, { label: "N° 2-3 pettorine" },
    { label: "Torcia elettrica (sotto carica)" },
    { label: "Controllo impianto elettrico e luci" }, { label: "Fumogeni" },
  ] },
];

type Profile = { id: string; name: string; phone: string; default_role: string };
type Shift = { id: string; shift_date: string; start_time: string; end_time: string; kind: string; created_by: string | null };
type Signup = { id: string; shift_id: string; user_id: string; role: string };
type Activity = { id: string; message: string; created_at: string };
type Entry = { item_key: string; category: string; label: string; status: string; note: string | null };

const itemKey = (category: string, label: string) =>
  `${category}::${label}`.toLowerCase().replace(/\s+/g, "-");

function fmtDate(iso: string) {
  return new Date(iso + "T12:00:00").toLocaleDateString("it-IT", {
    weekday: "long", day: "numeric", month: "long",
  });
}
const hhmm = (t: string) => t.slice(0, 5);

export default function Home() {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<"turni" | "bacheca" | "account">("turni");
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [signups, setSignups] = useState<Signup[]>([]);
  const [profiles, setProfiles] = useState<Record<string, Profile>>({});
  const [activity, setActivity] = useState<Activity[]>([]);
  const [openChecklist, setOpenChecklist] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  // --- auth form state ---
  const [mode, setMode] = useState<"login" | "register" | "forgot" | "reset">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<string>("Soccorritore");
  const [busy, setBusy] = useState(false);

  const loadAll = useCallback(async () => {
    const today = new Date().toISOString().slice(0, 10);
    const [sh, si, pr, ac] = await Promise.all([
      supabase.from("shifts").select("*").gte("shift_date", today).order("shift_date").order("start_time").limit(200),
      supabase.from("signups").select("*"),
      supabase.from("profiles").select("*"),
      supabase.from("activity").select("*").order("created_at", { ascending: false }).limit(60),
    ]);
    if (sh.data) setShifts(sh.data as Shift[]);
    if (si.data) setSignups(si.data as Signup[]);
    if (pr.data) setProfiles(Object.fromEntries((pr.data as Profile[]).map((p) => [p.id, p])));
    if (ac.data) setActivity(ac.data as Activity[]);
  }, []);

  const loadProfile = useCallback(async (u: User) => {
    const { data } = await supabase.from("profiles").select("*").eq("id", u.id).maybeSingle();
    if (data) { setProfile(data as Profile); return; }
    // Primo accesso dopo conferma email: crea il profilo dai dati di registrazione.
    const meta = u.user_metadata ?? {};
    const draft: Profile = {
      id: u.id,
      name: meta.name ?? "",
      phone: meta.phone ?? "",
      default_role: meta.default_role ?? "Soccorritore",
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

  async function postActivity(message: string, shiftId?: string) {
    if (!user) return;
    await supabase.from("activity").insert({
      type: "info", message, shift_id: shiftId ?? null, actor_id: user.id,
    });
  }

  async function handleAuth(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError(""); setNotice("");
    try {
      if (mode === "register") {
        const { data, error } = await supabase.auth.signUp({
          email, password,
          options: {
            data: { name, phone, default_role: role },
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
    const draft: Profile = { id: user.id, name, phone, default_role: role };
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

  async function signup(shift: Shift, chosenRole: string) {
    if (!user || !profile) return; setError("");
    const { error } = await supabase.from("signups")
      .insert({ shift_id: shift.id, user_id: user.id, role: chosenRole });
    if (error) { setError("Posto già preso o sei già iscritto a questo turno."); return; }
    await postActivity(
      `${profile.name} si è segnato come ${chosenRole} il ${fmtDate(shift.shift_date)} ${hhmm(shift.start_time)}–${hhmm(shift.end_time)}.`,
      shift.id
    );
    await loadAll();
  }

  async function cancelSignup(shift: Shift, s: Signup) {
    if (!profile) return; setError("");
    const { error } = await supabase.from("signups").delete().eq("id", s.id);
    if (error) { setError(error.message); return; }
    await postActivity(
      `${profile.name} si è cancellato dal turno ${fmtDate(shift.shift_date)} ${hhmm(shift.start_time)}–${hhmm(shift.end_time)} (${s.role}): posto libero.`,
      shift.id
    );
    await loadAll();
  }

  const byShift = useMemo(() => {
    const map = new Map<string, Signup[]>();
    for (const s of signups) map.set(s.shift_id, [...(map.get(s.shift_id) ?? []), s]);
    return map;
  }, [signups]);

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
        <div><h1>Turni 118</h1><p>Ciao {profile.name} · {profile.default_role}</p></div>
        <button className="ghost small" onClick={() => supabase.auth.signOut()}>Esci</button>
      </div></header>
      <div className="wrap">
        <div className="tabs">
          <button className={tab === "turni" ? "active" : ""} onClick={() => setTab("turni")}>Turni</button>
          <button className={tab === "bacheca" ? "active" : ""} onClick={() => setTab("bacheca")}>Bacheca</button>
          <button className={tab === "account" ? "active" : ""} onClick={() => { setName(profile.name); setPhone(profile.phone); setRole(profile.default_role); setTab("account"); }}>Account</button>
        </div>
        {error && <div className="err">{error}</div>}
        {notice && <div className="ok">{notice}</div>}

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
            return (
              <div className="card" key={shift.id}>
                <span className="badge">{shift.kind}</span>
                <h2 style={{ textTransform: "capitalize", marginTop: 8 }}>{fmtDate(shift.shift_date)}</h2>
                <p className="muted">{hhmm(shift.start_time)} – {hhmm(shift.end_time)}</p>
                {ROLES.map((r) => {
                  const s = list.find((x) => x.role === r);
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
                          ? <button className="ghost small" onClick={() => signup(shift, r)}>Segnami</button>
                          : null}
                    </div>
                  );
                })}
                <button className="ghost" style={{ width: "100%", marginTop: 12 }}
                  onClick={() => setOpenChecklist(openChecklist === shift.id ? null : shift.id)}>
                  {openChecklist === shift.id ? "Chiudi checklist ambulanza" : "Checklist ambulanza"}
                </button>
                {openChecklist === shift.id && (
                  <Checklist shift={shift} userId={user.id} profileName={profile.name}
                    onDone={async (msg) => { await postActivity(msg, shift.id); await loadAll(); }} />
                )}
              </div>
            );
          })}
        </>)}

        {tab === "bacheca" && (
          <div className="card">
            <h2>Bacheca</h2>
            <p className="muted">Iscrizioni, cancellazioni e mancanze segnalate in checklist.</p>
            {activity.length === 0 && <p className="muted">Ancora nessun aggiornamento.</p>}
            {activity.map((a) => (
              <div className="activity-item" key={a.id}>
                {a.message}
                <time>{new Date(a.created_at).toLocaleString("it-IT")}</time>
              </div>
            ))}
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
          </div>
        )}
      </div>
    </>
  );
}

function Checklist({ shift, userId, profileName, onDone }: {
  shift: Shift; userId: string; profileName: string; onDone: (msg: string) => Promise<void>;
}) {
  const [entries, setEntries] = useState<Record<string, Entry>>({});
  const [vehicle, setVehicle] = useState("");
  const [km, setKm] = useState("");
  const [fuel, setFuel] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  // Voci applicabili all'ambulanza scelta (sul foglio: "NO" = non presente su quel mezzo)
  const visible = CHECKLIST
    .map(({ category, items }) => ({
      category,
      items: items.filter((i) => !vehicle || !i.notOn?.includes(vehicle)),
    }))
    .filter(({ items }) => items.length > 0);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from("checklist_entries").select("*").eq("shift_id", shift.id);
      if (data) setEntries(Object.fromEntries((data as Entry[]).map((e) => [e.item_key, e])));
      const { data: closure } = await supabase.from("checklist_closures")
        .select("*").eq("shift_id", shift.id).maybeSingle();
      if (closure) {
        setKm(closure.km?.toString() ?? ""); setFuel(closure.fuel ?? "");
        const m = (closure.notes ?? "").match(/^\[Ambulanza (\d+)\]\s*/);
        if (m) { setVehicle(m[1]); setNotes((closure.notes ?? "").slice(m[0].length)); }
        else setNotes(closure.notes ?? "");
      }
    })();
  }, [shift.id]);

  async function setStatus(category: string, label: string, status: string) {
    const key = itemKey(category, label);
    const prev = entries[key];
    const entry: Entry = { item_key: key, category, label, status, note: prev?.note ?? null };
    setEntries((s) => ({ ...s, [key]: entry }));
    await supabase.from("checklist_entries").upsert(
      { shift_id: shift.id, ...entry, updated_by: userId, updated_at: new Date().toISOString() },
      { onConflict: "shift_id,item_key" }
    );
  }

  async function close() {
    setBusy(true); setMsg("");
    // Segna "presente" tutto ciò che non è stato toccato
    const rows = visible.flatMap(({ category, items }) => items.map(({ label }) => {
      const key = itemKey(category, label);
      return {
        shift_id: shift.id, item_key: key, category, label,
        status: entries[key]?.status ?? "presente",
        note: entries[key]?.note ?? null, updated_by: userId,
        updated_at: new Date().toISOString(),
      };
    }));
    await supabase.from("checklist_entries").upsert(rows, { onConflict: "shift_id,item_key" });
    const storedNotes = vehicle
      ? `[Ambulanza ${vehicle}]${notes ? " " + notes : ""}`
      : notes || null;
    await supabase.from("checklist_closures").upsert({
      shift_id: shift.id, km: km ? parseInt(km, 10) : null,
      fuel: fuel || null, notes: storedNotes,
      closed_by: userId, closed_at: new Date().toISOString(),
    });
    const problems = rows.filter((r) => r.status !== "presente");
    const when = `${fmtDate(shift.shift_date)} ${hhmm(shift.start_time)}–${hhmm(shift.end_time)}`;
    const mezzo = vehicle ? ` ambulanza ${vehicle}` : "";
    const text = problems.length
      ? `Checklist${mezzo} ${when} chiusa da ${profileName}: ${problems.map((p) => `${p.label} (${p.status === "manca" ? "MANCA" : "da sostituire"})`).join(", ")}.`
      : `Checklist${mezzo} ${when} chiusa da ${profileName}: tutto presente.`;
    await onDone(text);
    setMsg("Checklist chiusa e pubblicata in Bacheca.");
    setBusy(false);
  }

  return (
    <div>
      <label>Ambulanza (ID)</label>
      <div className="seg">
        {VEHICLES.map((v) => (
          <button key={v} type="button"
            className={vehicle === v ? "on-presente" : ""}
            onClick={() => setVehicle(vehicle === v ? "" : v)}>
            {v}
          </button>
        ))}
      </div>
      <p className="muted">
        Controllo ambulanza (Allegato A). Tocca solo ciò che manca o va sostituito:
        alla chiusura il resto viene segnato presente.
        {vehicle ? ` Le voci non previste sull'ambulanza ${vehicle} sono nascoste.` : ""}
      </p>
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
        {busy ? "Chiusura…" : "Chiudi checklist e pubblica in Bacheca"}
      </button>
      {msg && <div className="ok">{msg}</div>}
    </div>
  );
}
