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
