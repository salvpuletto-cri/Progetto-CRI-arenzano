-- ============================================================
-- Turni 118 Croce Rossa — schema Supabase
-- Incolla tutto questo file in Supabase > SQL Editor > Run.
-- Sicuro da rieseguire: usa IF NOT EXISTS / DROP POLICY IF EXISTS.
-- ============================================================

create extension if not exists pgcrypto;

-- Profili volontari (1 riga per utente Auth)
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  phone text not null,
  default_role text not null default 'Soccorritore',
  created_at timestamptz not null default now()
);

-- Turni di copertura sede / servizio 118
create table if not exists public.shifts (
  id uuid primary key default gen_random_uuid(),
  shift_date date not null,
  start_time time not null,
  end_time time not null,
  kind text not null default 'Feriale serale',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (shift_date, start_time, end_time)
);

-- Iscrizioni ai posti equipaggio (un posto per ruolo in ogni turno)
create table if not exists public.signups (
  id uuid primary key default gen_random_uuid(),
  shift_id uuid not null references public.shifts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null,
  created_at timestamptz not null default now(),
  unique (shift_id, role),
  unique (shift_id, user_id)
);

-- Voci checklist compilate per turno (template definito nell'app)
create table if not exists public.checklist_entries (
  id uuid primary key default gen_random_uuid(),
  shift_id uuid not null references public.shifts(id) on delete cascade,
  item_key text not null,
  category text not null,
  label text not null,
  status text not null default 'presente' check (status in ('presente','manca','sostituire')),
  note text,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (shift_id, item_key)
);

-- Chiusura checklist del turno (km, carburante, note)
create table if not exists public.checklist_closures (
  shift_id uuid primary key references public.shifts(id) on delete cascade,
  km integer,
  fuel text,
  notes text,
  closed_by uuid references public.profiles(id) on delete set null,
  closed_at timestamptz not null default now()
);

-- Bacheca: cambiamenti visibili a tutti i volontari autenticati
create table if not exists public.activity (
  id uuid primary key default gen_random_uuid(),
  type text not null,
  message text not null,
  shift_id uuid references public.shifts(id) on delete set null,
  actor_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists shifts_date_idx on public.shifts(shift_date, start_time);
create index if not exists signups_shift_idx on public.signups(shift_id);
create index if not exists checklist_shift_idx on public.checklist_entries(shift_id);
create index if not exists activity_created_idx on public.activity(created_at desc);

-- ---------- Row Level Security ----------
alter table public.profiles enable row level security;
alter table public.shifts enable row level security;
alter table public.signups enable row level security;
alter table public.checklist_entries enable row level security;
alter table public.checklist_closures enable row level security;
alter table public.activity enable row level security;

-- Profili: lettura per autenticati (serve per mostrare i nomi in turno),
-- creazione/modifica solo del proprio profilo.
drop policy if exists "profiles read" on public.profiles;
create policy "profiles read" on public.profiles for select to authenticated using (true);
drop policy if exists "profiles insert own" on public.profiles;
create policy "profiles insert own" on public.profiles for insert to authenticated with check (id = auth.uid());
drop policy if exists "profiles update own" on public.profiles;
create policy "profiles update own" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- Turni: lettura per autenticati; creazione per autenticati (schema sede);
-- modifica/cancellazione solo di chi li ha creati.
drop policy if exists "shifts read" on public.shifts;
create policy "shifts read" on public.shifts for select to authenticated using (true);
drop policy if exists "shifts insert" on public.shifts;
create policy "shifts insert" on public.shifts for insert to authenticated with check (created_by = auth.uid());
drop policy if exists "shifts update own" on public.shifts;
create policy "shifts update own" on public.shifts for update to authenticated using (created_by = auth.uid()) with check (created_by = auth.uid());
drop policy if exists "shifts delete own" on public.shifts;
create policy "shifts delete own" on public.shifts for delete to authenticated using (created_by = auth.uid());

-- Iscrizioni: lettura per autenticati; ognuno iscrive/cancella solo se stesso.
drop policy if exists "signups read" on public.signups;
create policy "signups read" on public.signups for select to authenticated using (true);
drop policy if exists "signups insert own" on public.signups;
create policy "signups insert own" on public.signups for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "signups delete own" on public.signups;
create policy "signups delete own" on public.signups for delete to authenticated using (user_id = auth.uid());

-- Checklist: lettura per autenticati; compilazione per autenticati.
-- Scelta motivata: in sede la checklist la compila chi è presente,
-- anche se non è formalmente iscritto al turno (es. cambio equipaggio).
-- updated_by registra chi ha segnato ogni voce.
drop policy if exists "checklist read" on public.checklist_entries;
create policy "checklist read" on public.checklist_entries for select to authenticated using (true);
drop policy if exists "checklist insert" on public.checklist_entries;
create policy "checklist insert" on public.checklist_entries for insert to authenticated with check (updated_by = auth.uid());
drop policy if exists "checklist update" on public.checklist_entries;
create policy "checklist update" on public.checklist_entries for update to authenticated using (true) with check (updated_by = auth.uid());

drop policy if exists "closures read" on public.checklist_closures;
create policy "closures read" on public.checklist_closures for select to authenticated using (true);
drop policy if exists "closures insert" on public.checklist_closures;
create policy "closures insert" on public.checklist_closures for insert to authenticated with check (closed_by = auth.uid());
drop policy if exists "closures update" on public.checklist_closures;
create policy "closures update" on public.checklist_closures for update to authenticated using (true) with check (closed_by = auth.uid());

-- Bacheca: lettura per autenticati; ognuno pubblica solo a proprio nome.
drop policy if exists "activity read" on public.activity;
create policy "activity read" on public.activity for select to authenticated using (true);
drop policy if exists "activity insert own" on public.activity;
create policy "activity insert own" on public.activity for insert to authenticated with check (actor_id = auth.uid());
-- Permessi per gli utenti autenticati (le policy RLS restano attive)
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.shifts to authenticated;
grant select, insert, delete on public.signups to authenticated;
grant select, insert, update on public.checklist_entries to authenticated;
grant select, insert, update on public.checklist_closures to authenticated;
grant select, insert on public.activity to authenticated;
-- Turni 118: secondo equipaggio con altra ambulanza
-- Incolla tutto in Supabase > SQL Editor > Run. Sicuro da rieseguire.

-- Equipaggi del turno e ambulanza assegnata a ciascuno.
create table if not exists public.shift_crews (
  shift_id uuid not null references public.shifts(id) on delete cascade,
  crew integer not null check (crew in (1, 2)),
  vehicle text check (vehicle in ('3091', '3092', '6096')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (shift_id, crew)
);
-- La stessa ambulanza non può stare in due equipaggi dello stesso turno.
create unique index if not exists shift_crews_vehicle_unique
  on public.shift_crews (shift_id, vehicle) where vehicle is not null;

alter table public.shift_crews enable row level security;
drop policy if exists "shift crews read" on public.shift_crews;
create policy "shift crews read" on public.shift_crews
  for select to authenticated using (true);
drop policy if exists "shift crews insert" on public.shift_crews;
create policy "shift crews insert" on public.shift_crews
  for insert to authenticated with check (created_by = auth.uid());
drop policy if exists "shift crews update" on public.shift_crews;
create policy "shift crews update" on public.shift_crews
  for update to authenticated using (true) with check (true);
drop policy if exists "shift crews delete" on public.shift_crews;
create policy "shift crews delete" on public.shift_crews
  for delete to authenticated using (true);
grant select, insert, update, delete on public.shift_crews to authenticated;

-- Iscrizioni: equipaggio 1 o 2 (una persona resta in un solo equipaggio per turno).
alter table public.signups add column if not exists crew integer not null default 1
  check (crew in (1, 2));
alter table public.signups drop constraint if exists signups_shift_id_role_key;
create unique index if not exists signups_shift_crew_role_unique
  on public.signups (shift_id, crew, role);

-- Checklist separata per equipaggio.
alter table public.checklist_entries add column if not exists crew integer not null default 1
  check (crew in (1, 2));
alter table public.checklist_entries drop constraint if exists checklist_entries_shift_id_item_key_key;
create unique index if not exists checklist_entries_shift_crew_item_unique
  on public.checklist_entries (shift_id, crew, item_key);

alter table public.checklist_closures add column if not exists crew integer not null default 1
  check (crew in (1, 2));
alter table public.checklist_closures drop constraint if exists checklist_closures_pkey;
create unique index if not exists checklist_closures_shift_crew_unique
  on public.checklist_closures (shift_id, crew);
