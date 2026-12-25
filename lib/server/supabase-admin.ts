import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Client Supabase lato server con chiave service-role (SOLO env Vercel,
// mai NEXT_PUBLIC, mai nel codice). Bypassa le RLS: usarlo solo nelle
// route protette (cron con CRON_SECRET, email solo admin).
export function getAdminClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export const adminConfigured = () =>
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);

// Email di tutti gli iscritti da Supabase Auth (paginato).
export async function listAllUserEmails(admin: SupabaseClient): Promise<string[]> {
  const emails: string[] = [];
  const perPage = 200;
  for (let page = 1; page <= 50; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
    if (error) throw new Error(`Lettura iscritti non riuscita: ${error.message}`);
    for (const u of data.users) {
      if (u.email && u.email_confirmed_at) emails.push(u.email.toLowerCase());
    }
    if (data.users.length < perPage) break;
  }
  return [...new Set(emails)];
}

const adminEmails = () =>
  (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

// Verifica che la richiesta arrivi da un utente loggato il cui indirizzo
// è in ADMIN_EMAILS. Il client manda il token di sessione Supabase.
export async function requireAdmin(
  req: Request
): Promise<{ ok: true; email: string } | { ok: false; status: number; error: string }> {
  const allowed = adminEmails();
  if (!allowed.length) {
    return { ok: false, status: 503, error: "Configurazione email non completa: manca ADMIN_EMAILS su Vercel." };
  }
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return { ok: false, status: 401, error: "Accesso richiesto." };
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    return { ok: false, status: 503, error: "Configurazione email non completa: mancano le variabili Supabase su Vercel." };
  }
  const client = createClient(url, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data, error } = await client.auth.getUser(token);
  const email = data.user?.email?.toLowerCase();
  if (error || !email) return { ok: false, status: 401, error: "Sessione non valida: esci e rientra nell'app." };
  if (!allowed.includes(email)) return { ok: false, status: 403, error: "Questa sezione è riservata all'amministratore." };
  return { ok: true, email };
}
