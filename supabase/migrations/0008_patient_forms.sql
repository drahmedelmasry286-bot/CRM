-- 0008: public patient intake form + "Forms" role
-- 1) Patients fill the intake form from a public link (no login). They can only ADD a submission;
--    they can never read, change or delete anything.
-- 2) A new staff role "forms" that sees form submissions only (enforced here in the database,
--    not just hidden in the menu).

-- ---------- new role ----------
alter table staff drop constraint if exists staff_role_check;
alter table staff add constraint staff_role_check check (role in
  ('admin','subadmin','doctor','drassist','nurse','nurseassist','reception','agent','supervisor','accountant','marketing','forms'));

-- ---------- review details on each submission ----------
alter table form_submissions add column if not exists patient_id text references patients(id) on delete set null;
alter table form_submissions add column if not exists reviewed_by text references staff(id) on delete set null;
alter table form_submissions add column if not exists reviewed_at timestamptz;
alter table form_submissions add column if not exists lang text;
create index if not exists form_submissions_at on form_submissions(at desc);

-- ---------- public (anonymous) submit ----------
-- anon gets INSERT on this one table only, and every row it adds is checked:
-- fresh, unreviewed, a sane size, a name and an Egyptian mobile number.
grant insert on form_submissions to anon;
drop policy if exists "public form insert" on form_submissions;
create policy "public form insert" on form_submissions for insert to anon with check (
  status = 'new'
  and patient_id is null and reviewed_by is null and reviewed_at is null
  and at > now() - interval '5 minutes' and at < now() + interval '5 minutes'
  and channel like 'Patient form link%'
  and jsonb_typeof(data) = 'object'
  and pg_column_size(data) < 20000
  and length(coalesce(data->>'name', '')) between 2 and 120
  and coalesce(data->>'phone', '') ~ '^01[0125][0-9]{8}$'
);

-- ---------- the "forms" role sees only submissions (plus clinic setup lists the app needs to start) ----------
do $$ declare t text; begin
  for t in select tablename from pg_tables where schemaname = 'public'
           and tablename not in ('form_submissions','staff','settings','doctors','rooms','specialties','services','lab_tests','meds_catalog','payment_methods','materials') loop
    if exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = 'staff read') then
      execute format('alter policy "staff read" on %I using (app_role() is not null and app_role() <> ''forms'')', t);
    end if;
  end loop;
end $$;

-- forms staff can mark submissions as reviewed (write rules otherwise unchanged from 0004)
create or replace function can_write(tbl text) returns boolean language sql stable as $$
  select case
    when app_role() in ('admin','subadmin') then true
    when tbl in ('form_submissions') then app_role() in ('agent','supervisor','reception','marketing','forms')
    when tbl in ('leads','lead_events','lead_calls','booking_requests') then app_role() in ('agent','supervisor','reception','marketing')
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
-- deleting a submission stays with admin / sub-admin
drop policy if exists "staff delete" on form_submissions;
create policy "staff delete" on form_submissions for delete to authenticated using (app_role() in ('admin','subadmin'));
