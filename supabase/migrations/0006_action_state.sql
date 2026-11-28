-- 0006: Action center — remembers which jobs were marked done, snoozed or reassigned.
-- Safe to run more than once. Run it in the Supabase SQL editor.
create table if not exists action_state (
  id text primary key,                 -- the action's key, e.g. 'ln-L12' (call new lead L12)
  done_at timestamptz, done_by text,
  snooze_until timestamptz,
  assigned_to text references staff(id),
  updated_at timestamptz default now()
);
alter table action_state enable row level security;
drop policy if exists "staff read" on action_state;
drop policy if exists "staff write" on action_state;
drop policy if exists "staff update" on action_state;
drop policy if exists "staff delete" on action_state;
create policy "staff read" on action_state for select to authenticated using (app_role() is not null);
create policy "staff write" on action_state for insert to authenticated with check (app_role() is not null);
create policy "staff update" on action_state for update to authenticated using (app_role() is not null);
create policy "staff delete" on action_state for delete to authenticated using (app_role() is not null);
grant all on action_state to authenticated;
