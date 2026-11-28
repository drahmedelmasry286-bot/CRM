-- Callbacks agents promise to make, shown on each agent's day calendar
create table if not exists lead_callbacks (
  id text primary key default 'SC_'||substr(gen_random_uuid()::text,1,8),
  lead_id text references leads(id) on delete cascade,
  agent_id text references staff(id),
  t timestamptz not null, note text, done boolean not null default false, done_at timestamptz,
  created_at timestamptz default now()
);
create index if not exists lead_callbacks_t on lead_callbacks(t);
alter table lead_callbacks enable row level security;
create policy "staff read" on lead_callbacks for select to authenticated using (app_role() is not null);
create policy "staff insert" on lead_callbacks for insert to authenticated with check (app_role() in ('admin','subadmin','agent','supervisor','reception','marketing'));
create policy "staff update" on lead_callbacks for update to authenticated using (app_role() in ('admin','subadmin','agent','supervisor','reception','marketing'));
create policy "staff delete" on lead_callbacks for delete to authenticated using (app_role() in ('admin','subadmin','supervisor'));
grant all on lead_callbacks to authenticated;
-- templates and settings can be edited by supervisors too
create or replace function can_write(tbl text) returns boolean language sql stable as $$
  select case
    when app_role() in ('admin','subadmin') then true
    when tbl in ('leads','lead_events','lead_calls','booking_requests','form_submissions') then app_role() in ('agent','supervisor','reception','marketing')
    when tbl in ('wa_templates') then app_role() in ('supervisor','marketing')
    when tbl in ('appointments','appointment_events','waitlist','tasks','patients','attachments','packages','material_use','wa_log') then app_role() in ('reception','doctor','drassist','nurse','nurseassist','agent','supervisor')
    when tbl in ('materials') then app_role() in ('reception','nurse','accountant')
    when tbl in ('inbody','measurements') then app_role() in ('reception','doctor','drassist','nurse','nurseassist')
    when tbl in ('lab_results','prescriptions','preop_assessments','postop_visits','doctor_notes') then app_role() in ('doctor','drassist','nurse')
    when tbl in ('invoices','installments','payments','refunds','expenses','deposits','day_closings') then app_role() in ('reception','accountant')
    when tbl in ('settings') then app_role() in ('supervisor')
    when tbl in ('audit_log','notifications') then true
    else false end
$$;
