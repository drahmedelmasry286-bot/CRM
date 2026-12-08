-- 0014: patient journey in the clinic, doctor requests, comments feed, cancel reasons,
--       international mobile numbers on the public form, unused-session refunds, Lab role.

-- ---------- new role: Lab (the lab doctor who takes and enters tests) ----------
alter table staff drop constraint if exists staff_role_check;
alter table staff add constraint staff_role_check check (role in
  ('admin','subadmin','doctor','drassist','nurse','nurseassist','reception','agent','supervisor','accountant','marketing','forms','lab'));

-- ---------- every cancellation keeps its reason ----------
alter table appointments add column if not exists cancel_reason text;
alter table appointments add column if not exists cancelled_by text;
alter table appointments add column if not exists cancelled_at timestamptz;

-- ---------- public form: Egyptian 01xxxxxxxxx, or any country as +<code><number> ----------
drop policy if exists "public form insert" on form_submissions;
create policy "public form insert" on form_submissions for insert to anon with check (
  status = 'new'
  and patient_id is null and reviewed_by is null and reviewed_at is null
  and at > now() - interval '5 minutes' and at < now() + interval '5 minutes'
  and channel like 'Patient form link%'
  and jsonb_typeof(data) = 'object'
  and pg_column_size(data) < 20000
  and length(coalesce(data->>'name', '')) between 2 and 120
  and coalesce(data->>'phone', '') ~ '^(01[0125][0-9]{8}|\+[1-9][0-9]{6,14})$'
);

-- ---------- patient journey: the stations a patient passes through on one visit ----------
-- e.g. Labs (lab doctor) -> InBody (doctor's assistant) -> Doctor. Each station marks the patient In / Done.
create table if not exists visit_steps (
  id text primary key default 'VS_'||substr(gen_random_uuid()::text,1,8),
  appointment_id text not null references appointments(id) on delete cascade,
  patient_id text references patients(id) on delete cascade,
  date date not null default current_date,
  station text not null check (station in ('lab','inbody','doctor','nurse')),
  seq int not null default 1,
  status text not null default 'Waiting' check (status in ('Waiting','In','Done','Skipped')),
  note text,
  by_name text,
  started_at timestamptz, done_at timestamptz,
  created_at timestamptz default now()
);
create index if not exists visit_steps_day on visit_steps(date);
create index if not exists visit_steps_appt on visit_steps(appointment_id);
alter table visit_steps enable row level security;
grant select, insert, update, delete on visit_steps to authenticated;
drop policy if exists "staff read" on visit_steps;
create policy "staff read" on visit_steps for select to authenticated using (app_role() is not null and app_role() not in ('forms'));
drop policy if exists "clinic write" on visit_steps;
create policy "clinic write" on visit_steps for all to authenticated
  using (app_role() in ('admin','subadmin','reception','doctor','drassist','nurse','nurseassist','lab'))
  with check (app_role() in ('admin','subadmin','reception','doctor','drassist','nurse','nurseassist','lab'));

-- ---------- doctor requests: labs, InBody, session, surgery or anything else ----------
create table if not exists doctor_requests (
  id text primary key default 'DR_'||substr(gen_random_uuid()::text,1,8),
  patient_id text not null references patients(id) on delete cascade,
  appointment_id text references appointments(id) on delete set null,
  doctor_id text references doctors(id),
  items text[] not null default '{}',
  other text,
  note text,
  status text not null default 'Open' check (status in ('Open','Done','Cancelled')),
  by_name text, done_by text, done_at timestamptz,
  created_at timestamptz default now()
);
create index if not exists doctor_requests_patient on doctor_requests(patient_id);
alter table doctor_requests enable row level security;
grant select, insert, update, delete on doctor_requests to authenticated;
drop policy if exists "staff read" on doctor_requests;
create policy "staff read" on doctor_requests for select to authenticated using (app_role() is not null and app_role() not in ('forms'));
drop policy if exists "doctor ask" on doctor_requests;
create policy "doctor ask" on doctor_requests for insert to authenticated with check (app_role() in ('admin','subadmin','doctor','drassist','nurse'));
drop policy if exists "follow up" on doctor_requests;
create policy "follow up" on doctor_requests for update to authenticated
  using (app_role() in ('admin','subadmin','doctor','drassist','nurse','reception','lab'))
  with check (app_role() in ('admin','subadmin','doctor','drassist','nurse','reception','lab'));
drop policy if exists "admin delete" on doctor_requests;
create policy "admin delete" on doctor_requests for delete to authenticated using (app_role() in ('admin','subadmin'));

-- ---------- comments feed on the patient file (anyone on the team, with an optional picture) ----------
create table if not exists patient_posts (
  id text primary key default 'PP_'||substr(gen_random_uuid()::text,1,8),
  patient_id text not null references patients(id) on delete cascade,
  text text,
  image_path text,
  context text,
  by_name text, by_role text, staff_id text references staff(id) on delete set null,
  created_at timestamptz default now(),
  check (coalesce(length(text), 0) > 0 or image_path is not null)
);
create index if not exists patient_posts_patient on patient_posts(patient_id, created_at desc);
alter table patient_posts enable row level security;
grant select, insert, update, delete on patient_posts to authenticated;
drop policy if exists "staff read" on patient_posts;
create policy "staff read" on patient_posts for select to authenticated using (app_role() is not null and app_role() not in ('forms','agent','marketing'));
drop policy if exists "staff post" on patient_posts;
create policy "staff post" on patient_posts for insert to authenticated with check (
  app_role() is not null and app_role() not in ('forms','agent','marketing') and staff_id = app_staff_id());
drop policy if exists "own or admin delete" on patient_posts;
create policy "own or admin delete" on patient_posts for delete to authenticated using (staff_id = app_staff_id() or app_role() in ('admin','subadmin'));

-- ---------- unused sessions given back ----------
alter table packages add column if not exists refunded_sessions int not null default 0;

-- ---------- write rules: add the Lab role ----------
create or replace function can_write(tbl text) returns boolean language sql stable as $$
  select case
    when app_role() in ('admin','subadmin') then true
    when tbl in ('form_submissions') then app_role() in ('agent','supervisor','reception','marketing','forms')
    when tbl in ('leads','lead_events','lead_calls','booking_requests') then app_role() in ('agent','supervisor','reception','marketing')
    when tbl in ('wa_templates') then app_role() in ('supervisor','marketing')
    when tbl in ('appointments','appointment_events','waitlist','tasks','patients','attachments','packages','material_use','wa_log') then app_role() in ('reception','doctor','drassist','nurse','nurseassist','agent','supervisor','lab')
    when tbl in ('materials') then app_role() in ('reception','nurse','accountant')
    when tbl in ('inbody','measurements') then app_role() in ('reception','doctor','drassist','nurse','nurseassist','lab')
    when tbl in ('lab_results') then app_role() in ('doctor','drassist','nurse','lab')
    when tbl in ('prescriptions','preop_assessments','postop_visits','doctor_notes') then app_role() in ('doctor','drassist','nurse')
    when tbl in ('invoices','installments','payments','refunds','discounts','expenses','deposits','day_closings') then app_role() in ('reception','accountant')
    when tbl in ('settings') then app_role() in ('supervisor')
    when tbl in ('audit_log','notifications') then true
    else false end
$$;
