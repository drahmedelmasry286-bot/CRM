-- Row level security: every table needs a signed-in, active staff member.
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname='public' loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy "staff read" on %I for select to authenticated using (app_role() is not null)', t);
  end loop;
end $$;

-- who can write what
create or replace function can_write(tbl text) returns boolean language sql stable as $$
  select case
    when app_role() in ('admin','subadmin') then true
    when tbl in ('leads','lead_events','lead_calls','booking_requests','form_submissions') then app_role() in ('agent','supervisor','reception','marketing')
    when tbl in ('appointments','appointment_events','waitlist','tasks','patients','attachments','packages','material_use','wa_log') then app_role() in ('reception','doctor','drassist','nurse','nurseassist','agent','supervisor')
    when tbl in ('inbody','measurements') then app_role() in ('reception','doctor','drassist','nurse','nurseassist')
    when tbl in ('lab_results','prescriptions','preop_assessments','postop_visits','doctor_notes') then app_role() in ('doctor','drassist','nurse')
    when tbl in ('invoices','installments','payments','refunds','expenses','deposits','day_closings') then app_role() in ('reception','accountant')
    when tbl in ('audit_log','notifications') then true
    else false end
$$;
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname='public' loop
    execute format('create policy "staff insert" on %I for insert to authenticated with check (can_write(%L))', t, t);
    execute format('create policy "staff update" on %I for update to authenticated using (can_write(%L)) with check (can_write(%L))', t, t, t);
    execute format('create policy "staff delete" on %I for delete to authenticated using (can_write(%L) and app_role() in (''admin'',''subadmin'',''reception'',''accountant'',''doctor'',''agent'',''supervisor''))', t, t);
  end loop;
end $$;
-- finance is hidden from clinical roles that should not see money
drop policy "staff read" on payments; create policy "money read" on payments for select to authenticated using (app_role() in ('admin','subadmin','reception','accountant','supervisor'));
drop policy "staff read" on expenses; create policy "money read" on expenses for select to authenticated using (app_role() in ('admin','subadmin','accountant'));
-- the view runs with the caller's rights
alter view invoice_balances set (security_invoker = true);

-- storage bucket for patient files
insert into storage.buckets (id, name, public) values ('patient-files','patient-files', false) on conflict do nothing;
create policy "staff files read" on storage.objects for select to authenticated using (bucket_id='patient-files' and app_role() is not null);
create policy "staff files write" on storage.objects for insert to authenticated with check (bucket_id='patient-files' and app_role() is not null);

-- API roles (Supabase grants these by default; kept here so a fresh database matches)
grant usage on schema public to authenticated, anon;
grant all on all tables in schema public to authenticated;
grant all on all sequences in schema public to authenticated;
grant execute on all functions in schema public to authenticated;
