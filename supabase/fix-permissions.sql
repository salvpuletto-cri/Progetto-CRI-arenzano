-- Permessi per gli utenti autenticati (le policy RLS restano attive)
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.shifts to authenticated;
grant select, insert, delete on public.signups to authenticated;
grant select, insert, update on public.checklist_entries to authenticated;
grant select, insert, update on public.checklist_closures to authenticated;
grant select, insert on public.activity to authenticated;
