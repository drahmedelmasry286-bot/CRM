-- ================================================================
-- El Masry Clinic CRM — full setup in one file
-- Run once on a NEW Supabase project: SQL Editor → paste → Run.
-- Contains: tables, security rules, functions, test data, test logins.
-- ================================================================

-- ---------------- 0001_schema.sql ----------------
-- El Masry Clinic CRM · schema
create extension if not exists pgcrypto;

-- ---------- staff & roles ----------
create table staff (
  id text primary key default 'u_'||substr(gen_random_uuid()::text,1,8),
  auth_user_id uuid unique references auth.users(id) on delete set null,
  name text not null,
  role text not null check (role in ('admin','subadmin','doctor','drassist','nurse','nurseassist','reception','agent','supervisor','accountant','marketing')),
  email text unique,
  phone text,
  doctor_id text,
  active boolean not null default true,
  shift_from time, shift_to time,
  branch text default 'Main clinic',
  created_at timestamptz not null default now()
);

create or replace function app_role() returns text language sql stable security definer set search_path = public as $$
  select role from staff where auth_user_id = auth.uid() and active
$$;
create or replace function app_staff_id() returns text language sql stable security definer set search_path = public as $$
  select id from staff where auth_user_id = auth.uid() and active
$$;
create or replace function has_role(variadic roles text[]) returns boolean language sql stable as $$
  select coalesce(app_role() = any(roles), false)
$$;

-- ---------- clinic setup ----------
create table specialties (id text primary key, name text not null, slot_minutes int not null default 30);
create table doctors (
  id text primary key, name text not null, specs text[] not null default '{}',
  start_hour int not null default 10, end_hour int not null default 18,
  week jsonb not null default '{}'::jsonb,           -- {"0":[10,18],"5":null,...}
  active boolean not null default true
);
alter table staff add constraint staff_doctor_fk foreign key (doctor_id) references doctors(id);
create table rooms (id text primary key, name text not null, type text not null, doctor_id text references doctors(id));
create table services (
  id text primary key, name text not null, spec text references specialties(id),
  price numeric(12,2) not null default 0, type text not null default 'Visit', session_count int not null default 1, active boolean not null default true
);
create table payment_methods (name text primary key, enabled boolean not null default true);
create table wa_templates (id text primary key, name text not null, title text, body text, status text default 'Approved');
create table lab_tests (id text primary key, panel text, name text not null, unit text, lo numeric, hi numeric, lo_f numeric, hi_f numeric, sort int default 0);
create table meds_catalog (id text primary key, name text not null, form text, dose text, freq text, dur text);
create table materials (id text primary key, name text not null, unit text, stock numeric default 0, min_stock numeric default 0);
create table settings (key text primary key, value jsonb not null);
create table doctor_blocks (id text primary key default 'B_'||substr(gen_random_uuid()::text,1,8), doctor_id text references doctors(id) on delete cascade, date date not null, time_from time not null, time_to time not null, reason text);

-- ---------- leads ----------
create table leads (
  id text primary key default 'L_'||substr(gen_random_uuid()::text,1,8),
  name text not null, phone text not null, source text, campaign text, ad text,
  form jsonb default '{}'::jsonb,
  status text not null default 'New',
  agent_id text references staff(id),
  scheduled_at timestamptz,
  patient_id text,
  created_at timestamptz not null default now()
);
create index on leads(status); create index on leads(agent_id); create index on leads(phone);
create table lead_events (id bigserial primary key, lead_id text references leads(id) on delete cascade, t timestamptz not null default now(), type text, text text, by_name text);
create index on lead_events(lead_id);
create table lead_calls (id text primary key default 'C_'||substr(gen_random_uuid()::text,1,8), lead_id text references leads(id) on delete cascade, t timestamptz not null default now(), outcome text, duration_sec int, comment text, by_name text);
create table form_submissions (id text primary key default 'FS_'||substr(gen_random_uuid()::text,1,8), at timestamptz not null default now(), channel text, status text default 'new', data jsonb not null);
create table booking_requests (id text primary key default 'Q_'||substr(gen_random_uuid()::text,1,8), name text, phone text, source text, spec text, doctor_id text references doctors(id), pref_date date, pref_time text, note text, status text default 'Pending', created_at timestamptz default now());

-- ---------- patients ----------
create table patients (
  id text primary key default 'P_'||substr(gen_random_uuid()::text,1,8),
  file_no text unique,
  name text not null, phone text not null, national_id text, dob date, gender text, address text,
  source text, lead_id text references leads(id), doctor_id text references doctors(id),
  medical jsonb not null default '{}'::jsonb,         -- height, blood, chronic, allergies, pastSurgeries, meds
  questionnaire jsonb not null default '{}'::jsonb,
  intake jsonb not null default '{}'::jsonb,          -- full intake form
  created_at date not null default current_date
);
alter table leads add constraint leads_patient_fk foreign key (patient_id) references patients(id);
create index on patients(phone); create index on patients(doctor_id);

create table inbody (id text primary key default 'IB_'||substr(gen_random_uuid()::text,1,8), patient_id text references patients(id) on delete cascade, date date not null, weight numeric, data jsonb not null default '{}'::jsonb, note text);
create table measurements (id text primary key default 'MS_'||substr(gen_random_uuid()::text,1,8), patient_id text references patients(id) on delete cascade, date date not null, by_name text, v jsonb not null default '{}'::jsonb);
create table lab_results (id text primary key default 'LR_'||substr(gen_random_uuid()::text,1,8), patient_id text references patients(id) on delete cascade, date date not null, timepoint text, lab text, file_url text, by_name text, values jsonb not null default '{}'::jsonb, comment text);
create table prescriptions (id text primary key default 'RX_'||substr(gen_random_uuid()::text,1,8), patient_id text references patients(id) on delete cascade, date date not null, by_name text, status text not null default 'Active', lines jsonb not null default '[]'::jsonb);
create table preop_assessments (id text primary key default 'PQ_'||substr(gen_random_uuid()::text,1,8), patient_id text references patients(id) on delete cascade, date date not null, by_name text, signed_by text, signed_at timestamptz, data jsonb not null default '{}'::jsonb);
create table postop_visits (id text primary key default 'PO_'||substr(gen_random_uuid()::text,1,8), patient_id text references patients(id) on delete cascade, date date not null, kind text, by_name text, data jsonb not null default '{}'::jsonb);
create table doctor_notes (id text primary key default 'N_'||substr(gen_random_uuid()::text,1,8), patient_id text references patients(id) on delete cascade, t timestamptz not null default now(), by_name text, context text not null default 'Note', ref_kind text, ref_key text, text text not null);
create table attachments (id text primary key default 'AT_'||substr(gen_random_uuid()::text,1,8), patient_id text references patients(id) on delete cascade, name text not null, kind text, storage_path text, size_label text, date date default current_date);
create index on inbody(patient_id); create index on lab_results(patient_id); create index on prescriptions(patient_id); create index on doctor_notes(patient_id);

-- ---------- packages, appointments ----------
create table invoices (
  id text primary key default 'INV-'||substr(gen_random_uuid()::text,1,6),
  patient_id text references patients(id) on delete cascade,
  item text not null, doctor_id text references doctors(id),
  price numeric(12,2) not null default 0, discount numeric(12,2) not null default 0,
  discount_status text not null default 'None' check (discount_status in ('None','Pending','Approved','Rejected')),
  date date not null default current_date,
  created_at timestamptz default now()
);
create table installments (id bigserial primary key, invoice_id text references invoices(id) on delete cascade, k int not null, due date not null, amount numeric(12,2) not null, paid_part numeric(12,2) default 0, paid_on date);
create table payments (id text primary key default 'PM_'||substr(gen_random_uuid()::text,1,8), invoice_id text references invoices(id) on delete cascade, date date not null default current_date, amount numeric(12,2) not null, method text, bank text, ref text, by_name text, created_at timestamptz default now());
create table refunds (id text primary key default 'RF_'||substr(gen_random_uuid()::text,1,8), date date not null default current_date, patient_id text references patients(id), invoice_id text references invoices(id), method text, amount numeric(12,2) not null, reason text, by_name text);
create index on invoices(patient_id); create index on payments(invoice_id); create index on payments(date);

create table packages (
  id text primary key default 'PS_'||substr(gen_random_uuid()::text,1,8),
  patient_id text references patients(id) on delete cascade, service_id text references services(id),
  type text, spec text, doctor_id text references doctors(id), session_count int default 1, price numeric(12,2),
  invoice_id text references invoices(id), created date default current_date, status text default 'Active',
  approval text default 'Not needed', checks jsonb default '{}'::jsonb
);
create table appointments (
  id text primary key default 'A_'||substr(gen_random_uuid()::text,1,8),
  date date not null, time time not null,
  doctor_id text references doctors(id), spec text references specialties(id),
  patient_id text references patients(id) on delete set null, lead_id text references leads(id) on delete set null,
  name text not null, phone text,
  status text not null default 'Booked' check (status in ('Booked','Confirmed','Arrived','With doctor','Done','No-show','Cancelled','Rescheduled')),
  type text not null default 'Consultation', room_id text references rooms(id), package_id text references packages(id),
  created_at timestamptz default now()
);
create index on appointments(date); create index on appointments(doctor_id, date); create index on appointments(patient_id);
create table appointment_events (id bigserial primary key, appointment_id text references appointments(id) on delete cascade, t timestamptz not null default now(), text text, by_name text);
create table material_use (id text primary key default 'MU_'||substr(gen_random_uuid()::text,1,8), appointment_id text references appointments(id) on delete set null, date date, material_id text references materials(id), qty numeric);
create table waitlist (id text primary key default 'W_'||substr(gen_random_uuid()::text,1,8), patient_id text references patients(id), doctor_id text references doctors(id), spec text, type text, pref text, from_date date, priority text, note text, status text default 'Waiting', name text, phone text, created_at timestamptz default now());

-- ---------- follow-up, finance, logs ----------
create table tasks (id text primary key default 'T_'||substr(gen_random_uuid()::text,1,8), patient_id text references patients(id) on delete cascade, type text not null, due date not null, status text not null default 'open', owner_id text references staff(id), note text, done_at timestamptz, outcome text);
create index on tasks(status, due);
create table expenses (id text primary key default 'E_'||substr(gen_random_uuid()::text,1,8), date date not null, type text, amount numeric(12,2) not null, description text, receipt text, by_name text);
create table deposits (id text primary key default 'D_'||substr(gen_random_uuid()::text,1,8), date date not null, amount numeric(12,2), bank text, ref text, by_name text);
create table day_closings (id bigserial primary key, date date unique, data jsonb, by_name text, closed_at timestamptz default now());
create table wa_log (id bigserial primary key, t timestamptz default now(), to_name text, template text, status text);
create table audit_log (id bigserial primary key, t timestamptz default now(), user_name text, action text, target text);
create table notifications (id bigserial primary key, t timestamptz default now(), text text, read boolean default false);

-- ---------- views ----------
create or replace view invoice_balances as
  select i.*, coalesce(p.paid,0) as paid, coalesce(r.refunded,0) as refunded,
    (i.price - case when i.discount_status='Approved' then i.discount else 0 end) as net,
    (i.price - case when i.discount_status='Approved' then i.discount else 0 end) - coalesce(p.paid,0) + coalesce(r.refunded,0) as balance
  from invoices i
  left join (select invoice_id, sum(amount) paid from payments group by 1) p on p.invoice_id = i.id
  left join (select invoice_id, sum(amount) refunded from refunds group by 1) r on r.invoice_id = i.id;

-- ---------------- 0002_rls.sql ----------------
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

-- ---------------- 0003_functions.sql ----------------
-- Link a signed-in user to the staff row that has the same email (first sign-in)
create or replace function link_me() returns text language plpgsql security definer set search_path = public as $$
declare em text; sid text;
begin
  select email into em from auth.users where id = auth.uid();
  if em is null then return null; end if;
  update staff set auth_user_id = auth.uid() where lower(email) = lower(em) and auth_user_id is null and active returning id into sid;
  return sid;
end $$;
grant execute on function link_me() to authenticated;

-- ---------------- 0004_more.sql ----------------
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

-- ---------------- seed.sql ----------------
-- Test data for El Masry Clinic CRM (generated from the approved prototype)
create or replace function sd(t text) returns date language sql immutable as $$ select t::date + (current_date - date '2026-11-28') $$;
create or replace function sts(t text) returns timestamptz language sql stable as $$ select (t::timestamp + (current_date - date '2026-11-28') * interval '1 day') at time zone 'Africa/Cairo' $$;

insert into specialties (id, name, slot_minutes) values
('bar', 'Bariatric surgery', 30),
('nut', 'Nutrition', 20),
('inb', 'InBody', 15),
('fu', 'Post-op follow-up', 15),
('endo', 'Endoscopy', 30);
insert into doctors (id, name, specs, start_hour, end_hour, week) values
('d1', 'Dr. Ahmed El Masry', array['bar','fu','endo']::text[], 10, 18, '{"0": [10, 18], "1": [10, 18], "2": [10, 18], "3": [10, 18], "4": [10, 14], "5": null, "6": [10, 18]}'::jsonb),
('d2', 'Dr. Mona Farouk', array['nut','inb']::text[], 11, 19, '{"0": [11, 19], "1": [11, 19], "2": null, "3": [11, 19], "4": [11, 19], "5": null, "6": [11, 19]}'::jsonb),
('d3', 'Dr. Karim Adel', array['bar','fu']::text[], 12, 20, '{"0": [12, 20], "1": [12, 20], "2": [12, 20], "3": [12, 20], "4": [12, 20], "5": null, "6": [12, 20]}'::jsonb);
insert into staff (id, name, role, email, phone, doctor_id, active, shift_from, shift_to) values
('u1', 'Clinic Admin', 'admin', 'admin@clinic.example', '01030000000', null, true, '10:00'::time, '18:00'::time),
('a1', 'Sara Ali', 'agent', 'sara@clinic.example', '01030001117', null, true, '10:00'::time, '18:00'::time),
('a2', 'Omar Hassan', 'agent', 'omar@clinic.example', '01030002234', null, true, '10:00'::time, '18:00'::time),
('a3', 'Nour Khaled', 'agent', 'nour@clinic.example', '01030003351', null, true, '10:00'::time, '18:00'::time),
('s1', 'Mai Samir', 'supervisor', 'mai@clinic.example', '01030004468', null, true, '10:00'::time, '18:00'::time),
('r1', 'Yasmin Adel', 'reception', 'reception@clinic.example', '01030005585', null, true, '10:00'::time, '18:00'::time),
('du1', 'Dr. Ahmed El Masry', 'doctor', 'dr.ahmed@clinic.example', '01030006702', 'd1', true, '10:00'::time, '18:00'::time),
('c1', 'Tamer Nabil', 'accountant', 'accounts@clinic.example', '01030007819', null, true, '10:00'::time, '18:00'::time),
('m1', 'Rana Fathy', 'marketing', 'marketing@clinic.example', '01030008936', null, true, '10:00'::time, '18:00'::time),
('sa1', 'Nadia Fouad', 'subadmin', 'nadia@clinic.example', '01030010053', null, true, '10:00'::time, '18:00'::time),
('da1', 'Hossam Ali', 'drassist', 'hossam@clinic.example', '01030011170', null, true, '10:00'::time, '18:00'::time),
('n1', 'Amal Sayed', 'nurse', 'amal@clinic.example', '01030012287', null, true, '10:00'::time, '18:00'::time),
('na1', 'Mona Ibrahim', 'nurseassist', 'mona@clinic.example', '01030013404', null, true, '10:00'::time, '18:00'::time),
('du2', 'Dr. Mona Farouk', 'doctor', 'dr.mona@clinic.example', '01030000011', 'd2', true, '10:00'::time, '18:00'::time),
('du3', 'Dr. Karim Adel', 'doctor', 'dr.karim@clinic.example', '01030000012', 'd3', true, '12:00'::time, '20:00'::time);
insert into rooms (id, name, type, doctor_id) values
('R1', 'Clinic room 1', 'Consultation', 'd1'),
('R2', 'Clinic room 2', 'Consultation', 'd3'),
('R3', 'Nutrition room', 'Nutrition', 'd2'),
('R4', 'InBody station', 'InBody', 'd2'),
('R5', 'Endoscopy suite', 'Endoscopy', 'd1'),
('R6', 'Operating theatre · partner hospital', 'Surgery', 'd1');
insert into services (id, name, spec, price, type, session_count) values
('pr1', 'Consultation', 'bar', 800, 'Visit', 1),
('pr6', 'Follow-up visit', 'fu', 400, 'Visit', 1),
('pr2', 'Sleeve gastrectomy', 'bar', 120000, 'Surgery', 1),
('pr3', 'Gastric bypass (RYGB)', 'bar', 140000, 'Surgery', 1),
('pr7', 'Mini gastric bypass (MGB / OAGB)', 'bar', 130000, 'Surgery', 1),
('pr8', 'SASI bypass', 'bar', 135000, 'Surgery', 1),
('pr9', 'Revision surgery', 'bar', 160000, 'Surgery', 1),
('pr10', 'Intragastric balloon insertion', 'endo', 45000, 'Surgery', 1),
('pr11', 'Balloon removal', 'endo', 12000, 'Session', 1),
('pr12', 'Upper GI endoscopy', 'endo', 6000, 'Session', 1),
('pr4', 'Nutrition session', 'nut', 500, 'Session', 1),
('pr13', 'Nutrition program (6 sessions)', 'nut', 2700, 'Session', 6),
('pr5', 'InBody scan', 'inb', 300, 'Session', 1),
('pr14', 'InBody package (4 scans)', 'inb', 1000, 'Session', 4),
('pr15', 'Post-op follow-up session', 'fu', 400, 'Session', 1);
insert into payment_methods (name, enabled) values
('Cash', true),
('Card', true),
('InstaPay', true),
('Bank transfer', true),
('Valu', true),
('Souhoola', true),
('Aman', true),
('Forsa', true),
('Contact', true),
('Installments (clinic)', true);
insert into wa_templates (id, name, title, body, status) values
('t1', 'welcome', 'Welcome', 'Hello {{name}}, thank you for contacting Dr. Ahmed El Masry clinic. Our team will call you shortly.', 'Approved'),
('t2', 'missed_call', 'Missed call', 'Hi {{name}}, we tried to call you about your consultation. When is a good time to call back?', 'Approved'),
('t3', 'price_info', 'Price information', 'Hi {{name}}, the consultation fee is 800 EGP. Reply BOOK to reserve your appointment.', 'Approved'),
('t4', 'location', 'Clinic location', 'Our clinic location: [map link]. We are open daily 10:00–20:00.', 'Approved'),
('t5', 'booking_confirm', 'Booking confirmation', '{{name}}, your appointment with {{doctor}} is confirmed for {{date}} at {{time}}.', 'Approved'),
('t6', 'reminder', 'Day-before reminder', 'Reminder: your appointment is tomorrow at {{time}}. Reply 1 to confirm or 2 to reschedule.', 'Approved'),
('t7', 'followup_checkin', 'Follow-up check-in', 'Hi {{name}}, how are you feeling after your procedure? Reply to book your next follow-up.', 'Approved');
insert into lab_tests (id, panel, name, unit, lo, hi, lo_f, hi_f, sort) values
('hgb', 'Blood count', 'Hemoglobin (HGB)', 'g/dL', 13.5, 17.5, 12, 15.5, 0),
('iron', 'Iron studies', 'Serum iron', 'µg/dL', 60, 170, null, null, 1),
('transferrin', 'Iron studies', 'Transferrin', 'mg/dL', 200, 360, null, null, 2),
('ferritin', 'Iron studies', 'Ferritin', 'ng/mL', 30, 400, 15, 150, 3),
('ca', 'Calcium & bone', 'Total calcium', 'mg/dL', 8.6, 10.3, null, null, 4),
('ica', 'Calcium & bone', 'Ionized calcium', 'mmol/L', 1.12, 1.32, null, null, 5),
('pth', 'Calcium & bone', 'PTH', 'pg/mL', 15, 65, null, null, 6),
('vitd', 'Calcium & bone', 'Vitamin D3 (25-OH)', 'ng/mL', 30, 100, null, null, 7),
('mg', 'Minerals & vitamins', 'Magnesium', 'mg/dL', 1.7, 2.2, null, null, 8),
('zinc', 'Minerals & vitamins', 'Zinc', 'µg/dL', 60, 120, null, null, 9),
('b12', 'Minerals & vitamins', 'Vitamin B12', 'pg/mL', 200, 900, null, null, 10),
('alb', 'Protein', 'Albumin', 'g/dL', 3.5, 5, null, null, 11),
('alt', 'Liver enzymes', 'ALT', 'U/L', 7, 56, null, null, 12),
('ast', 'Liver enzymes', 'AST', 'U/L', 10, 40, null, null, 13),
('creat', 'Kidney functions', 'Creatinine', 'mg/dL', 0.6, 1.2, null, null, 14),
('urea', 'Kidney functions', 'Urea', 'mg/dL', 15, 45, null, null, 15),
('hba1c', 'Diabetes', 'HbA1c', '%', 4, 5.6, null, null, 16),
('tsh', 'Thyroid', 'TSH', 'mIU/L', 0.4, 4, null, null, 17);
insert into meds_catalog (id, name, form, dose, freq, dur) values
('m1', 'Omeprazole 40 mg', 'Capsule', '1 capsule', 'Once daily before breakfast', '3 months'),
('m2', 'Bariatric multivitamin', 'Chewable tablet', '1 tablet', 'Once daily', 'Lifelong'),
('m3', 'Calcium citrate + Vitamin D3', 'Tablet', '500 mg', 'Twice daily', 'Lifelong'),
('m4', 'Iron (ferrous) 100 mg', 'Tablet', '1 tablet', 'Once daily', '3 months'),
('m5', 'Vitamin B12 1000 mcg', 'Injection', '1 ampoule IM', 'Monthly', '6 months'),
('m6', 'Enoxaparin (Clexane) 40 mg', 'Injection', '40 mg SC', 'Once daily', '2 weeks'),
('m7', 'Ursodeoxycholic acid 300 mg', 'Capsule', '1 capsule', 'Twice daily', '6 months'),
('m8', 'Whey protein isolate', 'Powder', '1 scoop', 'Twice daily', '6 months'),
('m9', 'Paracetamol 1 g', 'Tablet', '1 tablet', 'Every 8 hours as needed', '1 week');
insert into materials (id, name, unit, stock, min_stock) values
('M1', 'Surgical stapler reload 60 mm', 'pcs', 14, 10),
('M2', 'Trocar 12 mm', 'pcs', 22, 12),
('M3', 'Intragastric balloon kit', 'kit', 3, 4),
('M4', 'Sedation (propofol 20 ml)', 'vial', 30, 15),
('M5', 'Endoscopy bite block', 'pcs', 40, 20),
('M6', 'IV cannula 20G', 'pcs', 85, 50),
('M7', 'InBody electrode wipes', 'pack', 6, 8),
('M8', 'Gloves (box)', 'box', 18, 10);
insert into settings (key, value) values
('lead_ops', '{"mode": "round", "firstCallMin": 15, "reassignMin": 30, "maxOpen": 40, "maxAttempts": 6, "retry": ["2 hours", "Next day", "3 days"], "skipBreak": true, "hoursFrom": "10:00", "hoursTo": "22:00", "staleDays": 14, "rules": [{"id": "R1", "source": "Meta form", "campaign": "", "to": "round"}, {"id": "R2", "source": "Google Ads", "campaign": "", "to": "a2"}, {"id": "R3", "source": "Instagram DM", "campaign": "", "to": "a3"}, {"id": "R4", "source": "WhatsApp", "campaign": "", "to": "round"}, {"id": "R5", "source": "Walk-in", "campaign": "", "to": "reception"}], "targets": {"calls": 60, "bookings": 8, "answerRate": 60}, "state": {"a1": "online", "a2": "oncall", "a3": "break", "s1": "online"}}'::jsonb),
('roles', '{"admin": "Admin", "subadmin": "Sub-admin", "doctor": "Doctor", "drassist": "Doctor assistant", "nurse": "Nurse", "nurseassist": "Nurse assistant", "reception": "Reception", "agent": "Call center agent", "supervisor": "Call center supervisor", "accountant": "Accountant", "marketing": "Marketing"}'::jsonb),
('perms', '{"admin": {"pages": {"dashboard": true, "action": true, "reports": true, "leads": true, "leadops": true, "whatsapp": true, "patients": true, "followups": true, "calendar": true, "reception": true, "queue": true, "sessions": true, "surgeries": true, "payments": true, "accounting": true, "users": true, "settings": true, "audit": true}, "caps": {"patients.create": true, "medical.view": true, "medical.edit": true, "rx.write": true, "money.view": true, "money.collect": true, "discount.approve": true, "phone.view": true, "leads.all": true, "leads.assign": true, "own.only": false, "print": true, "export": true, "settings.edit": true, "users.manage": true}}, "subadmin": {"pages": {"dashboard": true, "action": true, "reports": true, "leads": true, "leadops": true, "whatsapp": true, "patients": true, "followups": true, "calendar": true, "reception": true, "queue": true, "sessions": true, "surgeries": false, "payments": true, "accounting": true, "users": false, "settings": true, "audit": true}, "caps": {"patients.create": true, "medical.view": true, "medical.edit": false, "rx.write": false, "money.view": true, "money.collect": true, "discount.approve": true, "phone.view": true, "leads.all": true, "leads.assign": true, "own.only": false, "print": true, "export": true, "settings.edit": true, "users.manage": false}}, "doctor": {"pages": {"dashboard": true, "action": true, "reports": false, "leads": false, "leadops": false, "whatsapp": false, "patients": true, "followups": true, "calendar": true, "reception": false, "queue": true, "sessions": true, "surgeries": true, "payments": false, "accounting": false, "users": false, "settings": false, "audit": false}, "caps": {"patients.create": true, "medical.view": true, "medical.edit": true, "rx.write": true, "money.view": false, "money.collect": false, "discount.approve": false, "phone.view": true, "leads.all": false, "leads.assign": false, "own.only": true, "print": true, "export": false, "settings.edit": false, "users.manage": false}}, "drassist": {"pages": {"dashboard": true, "action": true, "reports": false, "leads": false, "leadops": false, "whatsapp": false, "patients": true, "followups": true, "calendar": true, "reception": false, "queue": true, "sessions": true, "surgeries": false, "payments": false, "accounting": false, "users": false, "settings": false, "audit": false}, "caps": {"patients.create": true, "medical.view": true, "medical.edit": true, "rx.write": false, "money.view": false, "money.collect": false, "discount.approve": false, "phone.view": true, "leads.all": false, "leads.assign": false, "own.only": true, "print": true, "export": false, "settings.edit": false, "users.manage": false}}, "nurse": {"pages": {"dashboard": true, "action": true, "reports": false, "leads": false, "leadops": false, "whatsapp": false, "patients": true, "followups": false, "calendar": true, "reception": false, "queue": true, "sessions": true, "surgeries": false, "payments": false, "accounting": false, "users": false, "settings": false, "audit": false}, "caps": {"patients.create": false, "medical.view": true, "medical.edit": false, "rx.write": false, "money.view": false, "money.collect": false, "discount.approve": false, "phone.view": true, "leads.all": false, "leads.assign": false, "own.only": false, "print": true, "export": false, "settings.edit": false, "users.manage": false}}, "nurseassist": {"pages": {"dashboard": true, "action": true, "reports": false, "leads": false, "leadops": false, "whatsapp": false, "patients": false, "followups": false, "calendar": true, "reception": false, "queue": false, "sessions": true, "surgeries": false, "payments": false, "accounting": false, "users": false, "settings": false, "audit": false}, "caps": {"patients.create": false, "medical.view": false, "medical.edit": false, "rx.write": false, "money.view": false, "money.collect": false, "discount.approve": false, "phone.view": false, "leads.all": false, "leads.assign": false, "own.only": false, "print": false, "export": false, "settings.edit": false, "users.manage": false}}, "reception": {"pages": {"dashboard": true, "action": true, "reports": false, "leads": false, "leadops": false, "whatsapp": false, "patients": true, "followups": false, "calendar": true, "reception": true, "queue": false, "sessions": true, "surgeries": true, "payments": true, "accounting": false, "users": false, "settings": false, "audit": false}, "caps": {"patients.create": true, "medical.view": false, "medical.edit": false, "rx.write": false, "money.view": true, "money.collect": true, "discount.approve": false, "phone.view": true, "leads.all": false, "leads.assign": false, "own.only": false, "print": true, "export": false, "settings.edit": false, "users.manage": false}}, "agent": {"pages": {"dashboard": true, "action": true, "reports": false, "leads": true, "leadops": true, "whatsapp": false, "patients": false, "followups": true, "calendar": true, "reception": false, "queue": false, "sessions": false, "surgeries": false, "payments": false, "accounting": false, "users": false, "settings": false, "audit": false}, "caps": {"patients.create": false, "medical.view": false, "medical.edit": false, "rx.write": false, "money.view": false, "money.collect": false, "discount.approve": false, "phone.view": true, "leads.all": false, "leads.assign": false, "own.only": false, "print": false, "export": false, "settings.edit": false, "users.manage": false}}, "supervisor": {"pages": {"dashboard": true, "action": true, "reports": true, "leads": true, "leadops": true, "whatsapp": true, "patients": false, "followups": true, "calendar": true, "reception": false, "queue": false, "sessions": false, "surgeries": false, "payments": false, "accounting": false, "users": false, "settings": false, "audit": false}, "caps": {"patients.create": false, "medical.view": false, "medical.edit": false, "rx.write": false, "money.view": false, "money.collect": false, "discount.approve": false, "phone.view": true, "leads.all": true, "leads.assign": true, "own.only": false, "print": false, "export": true, "settings.edit": false, "users.manage": false}}, "accountant": {"pages": {"dashboard": true, "action": true, "reports": true, "leads": false, "leadops": false, "whatsapp": false, "patients": false, "followups": false, "calendar": false, "reception": false, "queue": false, "sessions": true, "surgeries": true, "payments": true, "accounting": true, "users": false, "settings": false, "audit": false}, "caps": {"patients.create": false, "medical.view": false, "medical.edit": false, "rx.write": false, "money.view": true, "money.collect": true, "discount.approve": false, "phone.view": false, "leads.all": false, "leads.assign": false, "own.only": false, "print": true, "export": true, "settings.edit": false, "users.manage": false}}, "marketing": {"pages": {"dashboard": true, "action": true, "reports": true, "leads": true, "leadops": false, "whatsapp": false, "patients": false, "followups": false, "calendar": false, "reception": false, "queue": false, "sessions": false, "surgeries": false, "payments": false, "accounting": false, "users": false, "settings": false, "audit": false}, "caps": {"patients.create": false, "medical.view": false, "medical.edit": false, "rx.write": false, "money.view": false, "money.collect": false, "discount.approve": false, "phone.view": false, "leads.all": true, "leads.assign": false, "own.only": false, "print": false, "export": true, "settings.edit": false, "users.manage": false}}}'::jsonb),
('expense_types', '["Rent", "Salaries", "Medical supplies", "Marketing", "Utilities", "Maintenance", "Other"]'::jsonb);
insert into doctor_blocks (id, doctor_id, date, time_from, time_to, reason) values
('B1', 'd1', sd('2026-12-01'), '14:00'::time, '18:00'::time, 'Surgery list at partner hospital'),
('B2', 'd3', sd('2026-12-07'), '12:00'::time, '20:00'::time, 'Annual leave'),
('B3', 'd2', sd('2026-12-02'), '11:00'::time, '13:00'::time, 'Nutrition workshop');
insert into leads (id, name, phone, source, campaign, ad, form, status, agent_id, scheduled_at, created_at) values
('L1', 'Mariam Adel', '01023456781', 'Meta form', 'Sleeve – Cairo – Nov', 'Ad 1', '{"goal": "Lose 20+ kg", "weight": "95 kg", "city": "Cairo"}'::jsonb, 'Booked', 'a1', null, sts('2026-11-28T09:00')),
('L2', 'Ahmed Samy', '01123464700', 'Meta form', 'Gastric bypass – lead form', 'Ad 2', '{"goal": "Lose 30+ kg", "weight": "98 kg", "city": "Giza"}'::jsonb, 'Booked', 'a2', null, sts('2026-11-28T10:13')),
('L3', 'Nada Hossam', '01223472619', 'Meta form', 'Free consultation – IG', 'Ad 3', '{"goal": "Know my options", "weight": "101 kg", "city": "Alexandria"}'::jsonb, 'Booked', 'a3', null, sts('2026-11-27T11:26')),
('L4', 'Mostafa Kamal', '01523480538', 'Meta form', 'Weight-loss balloon – reels', 'Ad 1', '{"goal": "Revision surgery", "weight": "104 kg", "city": "Mansoura"}'::jsonb, 'Interested', 'a1', null, sts('2026-11-26T12:39')),
('L5', 'Salma Tarek', '01023488457', 'Google Ads', 'Search – sleeve Cairo', '—', '{"goal": "Lose 20+ kg", "weight": "107 kg", "city": "Cairo"}'::jsonb, 'New', 'a2', null, sts('2026-11-25T13:52')),
('L6', 'Youssef Ibrahim', '01123496376', 'Meta form', 'Gastric bypass – lead form', 'Ad 3', '{"goal": "Lose 30+ kg", "weight": "110 kg", "city": "Giza"}'::jsonb, 'No answer', 'a3', null, sts('2026-11-24T14:05')),
('L7', 'Reem Ashraf', '01223504295', 'Instagram DM', 'Organic DM', '—', '{"goal": "Know my options", "weight": "113 kg", "city": "Alexandria"}'::jsonb, 'Thinking', 'a1', null, sts('2026-11-23T15:18')),
('L8', 'Karim Mahmoud', '01523512214', 'Meta form', 'Weight-loss balloon – reels', 'Ad 2', '{"goal": "Revision surgery", "weight": "116 kg", "city": "Mansoura"}'::jsonb, 'Contacted', 'a2', null, sts('2026-11-22T16:31')),
('L9', 'Dina Fawzy', '01023520133', 'Meta form', 'Sleeve – Cairo – Nov', 'Ad 3', '{"goal": "Lose 20+ kg", "weight": "119 kg", "city": "Cairo"}'::jsonb, 'Not interested', 'a3', null, sts('2026-11-21T17:44')),
('L10', 'Hany Saad', '01123528052', 'Meta form', 'Gastric bypass – lead form', 'Ad 1', '{"goal": "Lose 30+ kg", "weight": "122 kg", "city": "Giza"}'::jsonb, 'Booked', 'a1', null, sts('2026-11-20T09:57')),
('L11', 'Aya Mohamed', '01223535971', 'Meta form', 'Free consultation – IG', 'Ad 2', '{"goal": "Know my options", "weight": "125 kg", "city": "Alexandria"}'::jsonb, 'Booked', 'a2', null, sts('2026-11-19T10:10')),
('L12', 'Omar Fathy', '01523543890', 'Google Ads', 'Search – bypass price', '—', '{"goal": "Revision surgery", "weight": "128 kg", "city": "Mansoura"}'::jsonb, 'New', 'a3', null, sts('2026-11-19T11:23')),
('L13', 'Laila Nasser', '01023551809', 'Meta form', 'Sleeve – Cairo – Nov', 'Ad 1', '{"goal": "Lose 20+ kg", "weight": "131 kg", "city": "Cairo"}'::jsonb, 'Booked', 'a1', null, sts('2026-11-18T12:36')),
('L14', 'Tarek Hamdy', '01123559728', 'WhatsApp', 'Clinic WhatsApp', '—', '{"goal": "Lose 30+ kg", "weight": "134 kg", "city": "Giza"}'::jsonb, 'Wrong number', 'a2', null, sts('2026-11-17T13:49')),
('L15', 'Heba Lotfy', '01223567647', 'Meta form', 'Free consultation – IG', 'Ad 3', '{"goal": "Know my options", "weight": "137 kg", "city": "Alexandria"}'::jsonb, 'New', 'a3', null, sts('2026-11-16T14:02')),
('L16', 'Sherif Magdy', '01523575566', 'Referral', 'Referred by Mariam Adel', '—', '{"goal": "Revision surgery", "weight": "140 kg", "city": "Mansoura"}'::jsonb, 'Interested', 'a1', null, sts('2026-11-15T15:15')),
('LH0', 'Noha Nabil', '01096949620', 'Meta form', 'Gastric bypass – lead form', 'Ad 1', '{"goal": "Revision surgery", "weight": "140 kg", "city": "Alexandria"}'::jsonb, 'Not interested', 'a1', null, sts('2026-10-01T17:29')),
('LH1', 'Mohamed Soliman', '01150302460', 'Meta form', 'Gastric bypass – lead form', 'Ad 4', '{"goal": "Lose 20+ kg", "weight": "129 kg", "city": "Cairo"}'::jsonb, 'Booked', 'a2', null, sts('2026-09-21T15:28')),
('LH2', 'Ghada Farouk', '01278550981', 'Facebook DM', 'Page inbox', 'Ad 3', '{"goal": "Revision surgery", "weight": "131 kg", "city": "Mansoura"}'::jsonb, 'Not interested', 'a3', null, sts('2026-11-13T11:14')),
('LH3', 'Hossam Farouk', '01544993019', 'WhatsApp', 'Click-to-WhatsApp', 'Ad 1', '{"goal": "Know my options", "weight": "120 kg", "city": "Cairo"}'::jsonb, 'Booked', 'a1', null, sts('2026-09-19T16:28')),
('LH4', 'Amira Helmy', '01048491430', 'Meta form', 'Weight-loss balloon – reels', 'Ad 2', '{"goal": "Know my options", "weight": "122 kg", "city": "Giza"}'::jsonb, 'Booked', 'a2', null, sts('2026-08-11T20:43')),
('LH5', 'Rasha Zaki', '01119121036', 'Google Ads', 'Search – bypass price', 'Ad 4', '{"goal": "Know my options", "weight": "109 kg", "city": "Cairo"}'::jsonb, 'Not interested', 'a3', null, sts('2026-09-12T20:53')),
('LH6', 'Nour Soliman', '01281698363', 'WhatsApp', 'Click-to-WhatsApp', 'Ad 3', '{"goal": "Lose 30+ kg", "weight": "145 kg", "city": "Alexandria"}'::jsonb, 'Interested', 'a1', null, sts('2026-09-16T18:59')),
('LH7', 'Mohamed Saeed', '01542983739', 'Meta form', 'Weight-loss balloon – reels', 'Ad 1', '{"goal": "Lose 30+ kg", "weight": "138 kg", "city": "Mansoura"}'::jsonb, 'No answer', 'a2', null, sts('2026-09-20T13:10')),
('LH8', 'Doaa Ezzat', '01041147270', 'Google Ads', 'Search – sleeve Cairo', 'Ad 1', '{"goal": "Know my options", "weight": "112 kg", "city": "Tanta"}'::jsonb, 'Thinking', 'a3', null, sts('2026-10-26T19:51')),
('LH9', 'Mohamed Salem', '01193262176', 'Meta form', 'Gastric bypass – lead form', 'Ad 2', '{"goal": "Know my options", "weight": "135 kg", "city": "Alexandria"}'::jsonb, 'Contacted', 'a1', null, sts('2026-08-04T16:31')),
('LH10', 'Reham Farouk', '01283964411', 'Meta form', 'Sleeve – Cairo – Nov', 'Ad 2', '{"goal": "Lose 20+ kg", "weight": "116 kg", "city": "Giza"}'::jsonb, 'Not interested', 'a2', null, sts('2026-09-05T13:19')),
('LH11', 'Rasha Nabil', '01551364804', 'Meta form', 'Weight-loss balloon – reels', 'Ad 3', '{"goal": "Lose 30+ kg", "weight": "97 kg", "city": "Cairo"}'::jsonb, 'Contacted', 'a3', null, sts('2026-10-13T17:28')),
('LH12', 'Sameh Helmy', '01059944978', 'Meta form', 'Weight-loss balloon – reels', 'Ad 1', '{"goal": "Lose 30+ kg", "weight": "113 kg", "city": "Alexandria"}'::jsonb, 'Booked', 'a1', null, sts('2026-08-18T14:51')),
('LH13', 'Khaled Badawy', '01118642030', 'Referral', 'Patient referral', 'Ad 1', '{"goal": "Lose 30+ kg", "weight": "148 kg", "city": "Giza"}'::jsonb, 'No answer', 'a2', null, sts('2026-08-14T11:28')),
('LH14', 'Tamer Saeed', '01288798561', 'Meta form', 'Weight-loss balloon – reels', 'Ad 3', '{"goal": "Lose 20+ kg", "weight": "91 kg", "city": "Alexandria"}'::jsonb, 'Booked', 'a3', null, sts('2026-08-30T18:14')),
('LH15', 'Sara Ragab', '01529905190', 'Meta form', 'Gastric bypass – lead form', 'Ad 2', '{"goal": "Lose 30+ kg", "weight": "146 kg", "city": "Mansoura"}'::jsonb, 'Booked', 'a1', null, sts('2026-10-29T12:11')),
('LH16', 'Hesham Nabil', '01044215467', 'Google Ads', 'Search – sleeve Cairo', 'Ad 1', '{"goal": "Lose 20+ kg", "weight": "130 kg", "city": "Cairo"}'::jsonb, 'Thinking', 'a2', null, sts('2026-09-11T10:26')),
('LH17', 'Tamer Saeed', '01129352225', 'Meta form', 'Free consultation – IG', 'Ad 4', '{"goal": "Lose 20+ kg", "weight": "130 kg", "city": "Alexandria"}'::jsonb, 'Booked', 'a3', null, sts('2026-10-10T16:15')),
('LH18', 'Sameh Badawy', '01240158139', 'Meta form', 'Weight-loss balloon – reels', 'Ad 3', '{"goal": "Lose 20+ kg", "weight": "95 kg", "city": "Giza"}'::jsonb, 'Wrong number', 'a1', null, sts('2026-10-13T15:05')),
('LH19', 'Eman Zaki', '01579836224', 'Meta form', 'Weight-loss balloon – reels', 'Ad 1', '{"goal": "Lose 30+ kg", "weight": "145 kg", "city": "Cairo"}'::jsonb, 'Not interested', 'a2', null, sts('2026-08-22T16:53')),
('LH20', 'Ahmed Mansour', '01090121328', 'WhatsApp', 'Click-to-WhatsApp', 'Ad 3', '{"goal": "Lose 20+ kg", "weight": "132 kg", "city": "Alexandria"}'::jsonb, 'Booked', 'a3', null, sts('2026-09-29T15:56')),
('LH21', 'Sameh Soliman', '01111216876', 'Phone call', 'Hotline', 'Ad 4', '{"goal": "Know my options", "weight": "121 kg", "city": "Cairo"}'::jsonb, 'Interested', 'a1', null, sts('2026-09-02T09:59')),
('LH22', 'Khaled Ragab', '01228880673', 'Meta form', 'Weight-loss balloon – reels', 'Ad 1', '{"goal": "Lose 20+ kg", "weight": "140 kg", "city": "Giza"}'::jsonb, 'Not interested', 'a2', null, sts('2026-09-17T12:01')),
('LH23', 'Nesma Salem', '01540630589', 'Meta form', 'Weight-loss balloon – reels', 'Ad 3', '{"goal": "Revision surgery", "weight": "123 kg", "city": "Mansoura"}'::jsonb, 'No answer', 'a3', null, sts('2026-08-25T14:52')),
('LH24', 'Eman Fouad', '01011940078', 'Meta form', 'Weight-loss balloon – reels', 'Ad 3', '{"goal": "Revision surgery", "weight": "142 kg", "city": "Tanta"}'::jsonb, 'Not interested', 'a1', null, sts('2026-11-03T11:46')),
('LH25', 'Wael Gamal', '01129250551', 'WhatsApp', 'Click-to-WhatsApp', 'Ad 3', '{"goal": "Know my options", "weight": "96 kg", "city": "Mansoura"}'::jsonb, 'Not interested', 'a2', null, sts('2026-11-01T12:06')),
('LH26', 'Mona Zaki', '01239086681', 'Google Ads', 'Search – bypass price', 'Ad 2', '{"goal": "Lose 20+ kg", "weight": "104 kg", "city": "Tanta"}'::jsonb, 'Wrong number', 'a3', null, sts('2026-09-01T19:44')),
('LH27', 'Rana Mansour', '01551170472', 'Instagram DM', 'Organic DM', 'Ad 2', '{"goal": "Lose 20+ kg", "weight": "103 kg", "city": "Cairo"}'::jsonb, 'Booked', 'a1', null, sts('2026-08-16T21:28')),
('LH28', 'Rana Ragab', '01090884828', 'Google Ads', 'Search – sleeve Cairo', 'Ad 1', '{"goal": "Know my options", "weight": "106 kg", "city": "Giza"}'::jsonb, 'Booked', 'a2', null, sts('2026-09-21T15:12')),
('LH29', 'Mostafa Ragab', '01154325740', 'Google Ads', 'Search – sleeve Cairo', 'Ad 2', '{"goal": "Lose 30+ kg", "weight": "105 kg", "city": "Alexandria"}'::jsonb, 'Booked', 'a3', null, sts('2026-10-05T16:11')),
('LH30', 'Nour Salem', '01223804447', 'Meta form', 'Gastric bypass – lead form', 'Ad 3', '{"goal": "Know my options", "weight": "146 kg", "city": "Tanta"}'::jsonb, 'Contacted', 'a1', null, sts('2026-11-08T15:17')),
('LH31', 'Rana Saeed', '01519516323', 'Google Ads', 'Search – sleeve Cairo', 'Ad 2', '{"goal": "Revision surgery", "weight": "149 kg", "city": "Tanta"}'::jsonb, 'Thinking', 'a2', null, sts('2026-10-26T14:12')),
('LH32', 'Amira Zaki', '01021660019', 'WhatsApp', 'Click-to-WhatsApp', 'Ad 3', '{"goal": "Revision surgery", "weight": "92 kg", "city": "Tanta"}'::jsonb, 'Interested', 'a3', null, sts('2026-08-20T12:50')),
('LH33', 'Doaa Zaki', '01126292352', 'Google Ads', 'Search – bypass price', 'Ad 3', '{"goal": "Lose 20+ kg", "weight": "147 kg", "city": "Alexandria"}'::jsonb, 'Booked', 'a1', null, sts('2026-08-14T15:31')),
('LH34', 'Marwa Nabil', '01297643422', 'Google Ads', 'Search – sleeve Cairo', 'Ad 2', '{"goal": "Lose 30+ kg", "weight": "99 kg", "city": "Mansoura"}'::jsonb, 'No answer', 'a2', null, sts('2026-10-30T13:35')),
('LH35', 'Doaa Helmy', '01511961657', 'WhatsApp', 'Click-to-WhatsApp', 'Ad 3', '{"goal": "Lose 20+ kg", "weight": "131 kg", "city": "Mansoura"}'::jsonb, 'Thinking', 'a3', null, sts('2026-11-01T10:27')),
('LH36', 'Noha Zaki', '01064910627', 'Google Ads', 'Search – sleeve Cairo', 'Ad 4', '{"goal": "Know my options", "weight": "149 kg", "city": "Cairo"}'::jsonb, 'Booked', 'a1', null, sts('2026-10-21T17:43')),
('LH37', 'Shaimaa Saeed', '01136717142', 'Instagram DM', 'Organic DM', 'Ad 4', '{"goal": "Know my options", "weight": "95 kg", "city": "Mansoura"}'::jsonb, 'Not interested', 'a2', null, sts('2026-10-17T11:02')),
('LH38', 'Hala Salem', '01278480151', 'WhatsApp', 'Click-to-WhatsApp', 'Ad 3', '{"goal": "Revision surgery", "weight": "145 kg", "city": "Alexandria"}'::jsonb, 'Not interested', 'a3', null, sts('2026-08-18T14:43')),
('LH39', 'Reham Nabil', '01572994055', 'Instagram DM', 'Organic DM', 'Ad 4', '{"goal": "Lose 20+ kg", "weight": "147 kg", "city": "Tanta"}'::jsonb, 'Wrong number', 'a1', null, sts('2026-08-05T12:43')),
('LH40', 'Reham Farouk', '01060567958', 'Meta form', 'Weight-loss balloon – reels', 'Ad 2', '{"goal": "Lose 20+ kg", "weight": "115 kg", "city": "Alexandria"}'::jsonb, 'Thinking', 'a2', null, sts('2026-10-22T21:37')),
('LH41', 'Rana Hassan', '01125438511', 'Walk-in', 'Walk-in', 'Ad 2', '{"goal": "Revision surgery", "weight": "117 kg", "city": "Mansoura"}'::jsonb, 'Thinking', 'a3', null, sts('2026-08-21T21:58')),
('LH42', 'Sara Fouad', '01213441962', 'Google Ads', 'Search – sleeve Cairo', 'Ad 2', '{"goal": "Revision surgery", "weight": "93 kg", "city": "Mansoura"}'::jsonb, 'Not interested', 'a1', null, sts('2026-11-14T14:42')),
('LH43', 'Reham Gamal', '01537263592', 'Phone call', 'Hotline', 'Ad 4', '{"goal": "Lose 20+ kg", "weight": "118 kg", "city": "Mansoura"}'::jsonb, 'Interested', 'a2', null, sts('2026-11-01T16:02')),
('LH44', 'Dalia Helmy', '01028517913', 'Meta form', 'Weight-loss balloon – reels', 'Ad 4', '{"goal": "Lose 30+ kg", "weight": "103 kg", "city": "Mansoura"}'::jsonb, 'Booked', 'a3', null, sts('2026-11-06T10:46')),
('LH45', 'Marwa Gamal', '01179146370', 'Meta form', 'Sleeve – Cairo – Nov', 'Ad 4', '{"goal": "Lose 30+ kg", "weight": "91 kg", "city": "Cairo"}'::jsonb, 'Thinking', 'a1', null, sts('2026-09-03T17:35')),
('LH46', 'Nesma Hassan', '01227033202', 'Google Ads', 'Search – sleeve Cairo', 'Ad 4', '{"goal": "Lose 20+ kg", "weight": "135 kg", "city": "Giza"}'::jsonb, 'Thinking', 'a2', null, sts('2026-08-07T16:39')),
('LH47', 'Sara Hassan', '01583949426', 'Google Ads', 'Search – bypass price', 'Ad 4', '{"goal": "Know my options", "weight": "141 kg", "city": "Mansoura"}'::jsonb, 'Wrong number', 'a3', null, sts('2026-08-13T20:29')),
('LH48', 'Mostafa Hassan', '01040578300', 'Meta form', 'Sleeve – Cairo – Nov', 'Ad 2', '{"goal": "Lose 20+ kg", "weight": "134 kg", "city": "Tanta"}'::jsonb, 'Booked', 'a1', null, sts('2026-10-29T09:25')),
('LH49', 'Nesma Ragab', '01136686258', 'Meta form', 'Free consultation – IG', 'Ad 4', '{"goal": "Lose 20+ kg", "weight": "135 kg", "city": "Alexandria"}'::jsonb, 'Not interested', 'a2', null, sts('2026-08-07T13:06')),
('LH50', 'Ahmed Gamal', '01234106335', 'Meta form', 'Gastric bypass – lead form', 'Ad 1', '{"goal": "Revision surgery", "weight": "140 kg", "city": "Cairo"}'::jsonb, 'No answer', 'a3', null, sts('2026-10-01T18:53')),
('LH51', 'Hala Salem', '01535598979', 'Google Ads', 'Search – sleeve Cairo', 'Ad 3', '{"goal": "Revision surgery", "weight": "105 kg", "city": "Giza"}'::jsonb, 'Booked', 'a1', null, sts('2026-08-14T13:54')),
('LH52', 'Sameh Helmy', '01054474350', 'Instagram DM', 'Organic DM', 'Ad 3', '{"goal": "Revision surgery", "weight": "113 kg", "city": "Cairo"}'::jsonb, 'Wrong number', 'a2', null, sts('2026-08-09T20:43')),
('LH53', 'Rasha Salem', '01183551457', 'Referral', 'Patient referral', 'Ad 3', '{"goal": "Lose 20+ kg", "weight": "132 kg", "city": "Giza"}'::jsonb, 'Not interested', 'a3', null, sts('2026-09-21T18:04')),
('LH54', 'Rasha Nabil', '01223398604', 'Referral', 'Patient referral', 'Ad 1', '{"goal": "Know my options", "weight": "93 kg", "city": "Alexandria"}'::jsonb, 'No answer', 'a1', null, sts('2026-10-03T10:48')),
('LH55', 'Mostafa Badawy', '01570702540', 'Meta form', 'Free consultation – IG', 'Ad 1', '{"goal": "Know my options", "weight": "95 kg", "city": "Giza"}'::jsonb, 'Not interested', 'a2', null, sts('2026-08-04T09:14')),
('LH56', 'Ahmed Saeed', '01034355009', 'Meta form', 'Weight-loss balloon – reels', 'Ad 3', '{"goal": "Know my options", "weight": "137 kg", "city": "Giza"}'::jsonb, 'Booked', 'a3', null, sts('2026-09-14T17:05')),
('LH57', 'Sameh Soliman', '01170850439', 'Instagram DM', 'Organic DM', 'Ad 4', '{"goal": "Know my options", "weight": "149 kg", "city": "Mansoura"}'::jsonb, 'Not interested', 'a1', null, sts('2026-09-14T18:40')),
('LH58', 'Khaled Mansour', '01297472289', 'WhatsApp', 'Click-to-WhatsApp', 'Ad 4', '{"goal": "Know my options", "weight": "107 kg", "city": "Giza"}'::jsonb, 'Booked', 'a2', null, sts('2026-11-20T09:46')),
('LH59', 'Wael Zaki', '01570358376', 'Meta form', 'Sleeve – Cairo – Nov', 'Ad 1', '{"goal": "Revision surgery", "weight": "141 kg", "city": "Giza"}'::jsonb, 'Not interested', 'a3', null, sts('2026-11-15T16:38')),
('LH60', 'Nesma Nabil', '01030202829', 'Referral', 'Patient referral', 'Ad 2', '{"goal": "Know my options", "weight": "119 kg", "city": "Alexandria"}'::jsonb, 'Booked', 'a1', null, sts('2026-10-20T18:25')),
('LH61', 'Hesham Helmy', '01111624106', 'Meta form', 'Free consultation – IG', 'Ad 3', '{"goal": "Lose 20+ kg", "weight": "145 kg", "city": "Tanta"}'::jsonb, 'No answer', 'a2', null, sts('2026-10-21T19:59')),
('LH62', 'Reham Mansour', '01222534507', 'Facebook DM', 'Page inbox', 'Ad 4', '{"goal": "Know my options", "weight": "100 kg", "city": "Giza"}'::jsonb, 'Booked', 'a3', null, sts('2026-08-20T09:02')),
('LH63', 'Amr Mansour', '01595224286', 'Meta form', 'Free consultation – IG', 'Ad 3', '{"goal": "Revision surgery", "weight": "103 kg", "city": "Alexandria"}'::jsonb, 'Wrong number', 'a1', null, sts('2026-11-15T17:35')),
('LH64', 'Hesham Saeed', '01081643609', 'Meta form', 'Gastric bypass – lead form', 'Ad 2', '{"goal": "Know my options", "weight": "144 kg", "city": "Cairo"}'::jsonb, 'Booked', 'a2', null, sts('2026-10-01T14:47')),
('LH65', 'Mona Mansour', '01172762925', 'Google Ads', 'Search – bypass price', 'Ad 3', '{"goal": "Know my options", "weight": "130 kg", "city": "Giza"}'::jsonb, 'Thinking', 'a3', null, sts('2026-08-03T19:10')),
('LH66', 'Nesma Gamal', '01284200675', 'Google Ads', 'Search – sleeve Cairo', 'Ad 2', '{"goal": "Know my options", "weight": "128 kg", "city": "Giza"}'::jsonb, 'Not interested', 'a1', null, sts('2026-08-08T21:51')),
('LH67', 'Hesham Nabil', '01578956806', 'Meta form', 'Free consultation – IG', 'Ad 2', '{"goal": "Know my options", "weight": "99 kg", "city": "Tanta"}'::jsonb, 'Not interested', 'a2', null, sts('2026-11-21T12:06')),
('LH68', 'Eman Shawky', '01057022985', 'Meta form', 'Free consultation – IG', 'Ad 4', '{"goal": "Lose 30+ kg", "weight": "123 kg", "city": "Alexandria"}'::jsonb, 'Not interested', 'a3', null, sts('2026-10-04T11:49')),
('LH69', 'Hala Nabil', '01182133710', 'Meta form', 'Gastric bypass – lead form', 'Ad 1', '{"goal": "Know my options", "weight": "145 kg", "city": "Giza"}'::jsonb, 'Interested', 'a1', null, sts('2026-08-29T20:37')),
('LH70', 'Reham Ragab', '01254652607', 'Facebook DM', 'Page inbox', 'Ad 1', '{"goal": "Lose 30+ kg", "weight": "101 kg", "city": "Giza"}'::jsonb, 'Thinking', 'a2', null, sts('2026-10-25T14:57')),
('LH71', 'Yara Saeed', '01599534939', 'Google Ads', 'Search – bypass price', 'Ad 3', '{"goal": "Lose 30+ kg", "weight": "135 kg", "city": "Cairo"}'::jsonb, 'Wrong number', 'a3', null, sts('2026-10-10T18:53')),
('LH72', 'Doaa Zaki', '01015442132', 'Instagram DM', 'Organic DM', 'Ad 3', '{"goal": "Lose 20+ kg", "weight": "129 kg", "city": "Mansoura"}'::jsonb, 'Wrong number', 'a1', null, sts('2026-09-13T20:47')),
('LH73', 'Mostafa Salem', '01142197012', 'Meta form', 'Weight-loss balloon – reels', 'Ad 1', '{"goal": "Know my options", "weight": "100 kg", "city": "Mansoura"}'::jsonb, 'Booked', 'a2', null, sts('2026-08-10T17:30')),
('LH74', 'Amr Fouad', '01234818635', 'Meta form', 'Sleeve – Cairo – Nov', 'Ad 3', '{"goal": "Lose 30+ kg", "weight": "133 kg", "city": "Tanta"}'::jsonb, 'Booked', 'a3', null, sts('2026-09-04T18:56')),
('LH75', 'Doaa Nabil', '01553067548', 'Facebook DM', 'Page inbox', 'Ad 2', '{"goal": "Lose 20+ kg", "weight": "146 kg", "city": "Giza"}'::jsonb, 'Booked', 'a1', null, sts('2026-11-22T09:44')),
('LH76', 'Wael Ezzat', '01029278141', 'Facebook DM', 'Page inbox', 'Ad 4', '{"goal": "Lose 20+ kg", "weight": "106 kg", "city": "Giza"}'::jsonb, 'No answer', 'a2', null, sts('2026-08-28T09:31')),
('LH77', 'Mohamed Hassan', '01143820215', 'Google Ads', 'Search – sleeve Cairo', 'Ad 2', '{"goal": "Lose 20+ kg", "weight": "125 kg", "city": "Mansoura"}'::jsonb, 'Thinking', 'a3', null, sts('2026-10-19T13:02')),
('LH78', 'Mona Badawy', '01255457126', 'Instagram DM', 'Organic DM', 'Ad 3', '{"goal": "Lose 30+ kg", "weight": "126 kg", "city": "Tanta"}'::jsonb, 'Booked', 'a1', null, sts('2026-09-20T16:56')),
('LH79', 'Mona Fouad', '01593589038', 'Meta form', 'Sleeve – Cairo – Nov', 'Ad 2', '{"goal": "Lose 30+ kg", "weight": "121 kg", "city": "Tanta"}'::jsonb, 'Not interested', 'a2', null, sts('2026-08-16T17:17')),
('LH80', 'Hossam Gamal', '01058353311', 'Meta form', 'Free consultation – IG', 'Ad 4', '{"goal": "Know my options", "weight": "100 kg", "city": "Tanta"}'::jsonb, 'No answer', 'a3', null, sts('2026-11-07T19:24')),
('LH81', 'Noha Helmy', '01134840463', 'Meta form', 'Weight-loss balloon – reels', 'Ad 2', '{"goal": "Revision surgery", "weight": "93 kg", "city": "Tanta"}'::jsonb, 'Not interested', 'a1', null, sts('2026-09-07T12:55')),
('LH82', 'Hala Ezzat', '01243198121', 'Google Ads', 'Search – sleeve Cairo', 'Ad 3', '{"goal": "Lose 20+ kg", "weight": "108 kg", "city": "Cairo"}'::jsonb, 'Wrong number', 'a2', null, sts('2026-11-22T10:37')),
('LH83', 'Rana Farouk', '01569388682', 'Meta form', 'Free consultation – IG', 'Ad 4', '{"goal": "Lose 20+ kg", "weight": "101 kg", "city": "Cairo"}'::jsonb, 'Booked', 'a3', null, sts('2026-09-07T20:55')),
('LH84', 'Nesma Ezzat', '01016150158', 'Google Ads', 'Search – sleeve Cairo', 'Ad 2', '{"goal": "Lose 20+ kg", "weight": "107 kg", "city": "Cairo"}'::jsonb, 'Not interested', 'a1', null, sts('2026-11-09T09:07')),
('LH85', 'Islam Soliman', '01141717245', 'Meta form', 'Free consultation – IG', 'Ad 1', '{"goal": "Know my options", "weight": "133 kg", "city": "Tanta"}'::jsonb, 'Not interested', 'a2', null, sts('2026-08-14T09:41')),
('LH86', 'Asmaa Ezzat', '01281681642', 'Google Ads', 'Search – sleeve Cairo', 'Ad 2', '{"goal": "Revision surgery", "weight": "119 kg", "city": "Cairo"}'::jsonb, 'Thinking', 'a3', null, sts('2026-11-06T14:10')),
('LH87', 'Nesma Helmy', '01579249916', 'WhatsApp', 'Click-to-WhatsApp', 'Ad 1', '{"goal": "Lose 30+ kg", "weight": "135 kg", "city": "Giza"}'::jsonb, 'Not interested', 'a1', null, sts('2026-08-30T19:54')),
('LH88', 'Rana Gamal', '01094859137', 'Instagram DM', 'Organic DM', 'Ad 1', '{"goal": "Revision surgery", "weight": "120 kg", "city": "Cairo"}'::jsonb, 'Not interested', 'a2', null, sts('2026-09-02T14:26')),
('LH89', 'Mahmoud Ragab', '01113176947', 'Phone call', 'Hotline', 'Ad 2', '{"goal": "Know my options", "weight": "146 kg", "city": "Tanta"}'::jsonb, 'Booked', 'a3', null, sts('2026-11-19T15:31')),
('LH90', 'Nour Soliman', '01263507759', 'Google Ads', 'Search – sleeve Cairo', 'Ad 3', '{"goal": "Lose 20+ kg", "weight": "104 kg", "city": "Alexandria"}'::jsonb, 'Booked', 'a1', null, sts('2026-10-24T20:24')),
('LH91', 'Marwa Ragab', '01535271757', 'Meta form', 'Gastric bypass – lead form', 'Ad 3', '{"goal": "Revision surgery", "weight": "114 kg", "city": "Cairo"}'::jsonb, 'No answer', 'a2', null, sts('2026-11-22T18:47')),
('LH92', 'Sara Farouk', '01094418026', 'Referral', 'Patient referral', 'Ad 4', '{"goal": "Lose 20+ kg", "weight": "125 kg", "city": "Alexandria"}'::jsonb, 'Booked', 'a3', null, sts('2026-10-13T18:45')),
('LH93', 'Marwa Helmy', '01140888899', 'Meta form', 'Sleeve – Cairo – Nov', 'Ad 1', '{"goal": "Lose 30+ kg", "weight": "123 kg", "city": "Alexandria"}'::jsonb, 'Booked', 'a1', null, sts('2026-11-14T13:08')),
('LH94', 'Amira Ragab', '01291165111', 'Google Ads', 'Search – sleeve Cairo', 'Ad 4', '{"goal": "Lose 30+ kg", "weight": "132 kg", "city": "Giza"}'::jsonb, 'No answer', 'a2', null, sts('2026-08-29T13:08')),
('LH95', 'Sara Ezzat', '01545903792', 'Referral', 'Patient referral', 'Ad 3', '{"goal": "Lose 30+ kg", "weight": "133 kg", "city": "Tanta"}'::jsonb, 'Thinking', 'a3', null, sts('2026-10-09T10:21')),
('LH96', 'Islam Hassan', '01041293309', 'Phone call', 'Hotline', 'Ad 2', '{"goal": "Lose 20+ kg", "weight": "117 kg", "city": "Cairo"}'::jsonb, 'Not interested', 'a1', null, sts('2026-09-19T12:17')),
('LH97', 'Yara Ragab', '01167042667', 'Meta form', 'Free consultation – IG', 'Ad 4', '{"goal": "Know my options", "weight": "111 kg", "city": "Giza"}'::jsonb, 'Not interested', 'a2', null, sts('2026-11-13T11:16')),
('LH98', 'Doaa Shawky', '01270077800', 'WhatsApp', 'Click-to-WhatsApp', 'Ad 4', '{"goal": "Revision surgery", "weight": "123 kg", "city": "Giza"}'::jsonb, 'Not interested', 'a3', null, sts('2026-08-04T11:10')),
('LH99', 'Reham Gamal', '01552907248', 'Meta form', 'Weight-loss balloon – reels', 'Ad 2', '{"goal": "Lose 30+ kg", "weight": "142 kg", "city": "Mansoura"}'::jsonb, 'Contacted', 'a1', null, sts('2026-11-22T15:09')),
('LH100', 'Shaimaa Hassan', '01031243335', 'Meta form', 'Sleeve – Cairo – Nov', 'Ad 1', '{"goal": "Know my options", "weight": "112 kg", "city": "Mansoura"}'::jsonb, 'Interested', 'a2', null, sts('2026-09-29T13:07')),
('LH101', 'Amr Badawy', '01164869984', 'Meta form', 'Free consultation – IG', 'Ad 3', '{"goal": "Revision surgery", "weight": "131 kg", "city": "Alexandria"}'::jsonb, 'Not interested', 'a3', null, sts('2026-10-11T17:47')),
('LH102', 'Eman Gamal', '01278285470', 'Meta form', 'Gastric bypass – lead form', 'Ad 2', '{"goal": "Revision surgery", "weight": "115 kg", "city": "Giza"}'::jsonb, 'No answer', 'a1', null, sts('2026-08-12T19:15')),
('LH103', 'Noha Fouad', '01585158555', 'Meta form', 'Free consultation – IG', 'Ad 3', '{"goal": "Know my options", "weight": "130 kg", "city": "Alexandria"}'::jsonb, 'Booked', 'a2', null, sts('2026-10-16T10:29')),
('LH104', 'Nesma Soliman', '01099528595', 'Meta form', 'Weight-loss balloon – reels', 'Ad 4', '{"goal": "Know my options", "weight": "134 kg", "city": "Cairo"}'::jsonb, 'Wrong number', 'a3', null, sts('2026-10-17T21:26')),
('LH105', 'Mohamed Badawy', '01192143784', 'Meta form', 'Free consultation – IG', 'Ad 2', '{"goal": "Know my options", "weight": "106 kg", "city": "Tanta"}'::jsonb, 'Not interested', 'a1', null, sts('2026-09-25T19:26')),
('LH106', 'Eman Soliman', '01224325252', 'Walk-in', 'Walk-in', 'Ad 4', '{"goal": "Lose 20+ kg", "weight": "131 kg", "city": "Giza"}'::jsonb, 'Not interested', 'a2', null, sts('2026-09-16T14:46')),
('LH107', 'Dalia Badawy', '01511568544', 'Facebook DM', 'Page inbox', 'Ad 2', '{"goal": "Lose 20+ kg", "weight": "113 kg", "city": "Cairo"}'::jsonb, 'Contacted', 'a3', null, sts('2026-11-16T13:14')),
('LH108', 'Hesham Salem', '01063951166', 'Google Ads', 'Search – bypass price', 'Ad 2', '{"goal": "Know my options", "weight": "129 kg", "city": "Tanta"}'::jsonb, 'Not interested', 'a1', null, sts('2026-10-09T19:19')),
('LH109', 'Rasha Zaki', '01182319076', 'Google Ads', 'Search – sleeve Cairo', 'Ad 3', '{"goal": "Know my options", "weight": "101 kg", "city": "Giza"}'::jsonb, 'Booked', 'a2', null, sts('2026-08-18T15:15')),
('LH110', 'Mostafa Ezzat', '01233158462', 'Referral', 'Patient referral', 'Ad 4', '{"goal": "Know my options", "weight": "93 kg", "city": "Tanta"}'::jsonb, 'No answer', 'a3', null, sts('2026-11-20T21:39')),
('LH111', 'Doaa Shawky', '01530235787', 'Google Ads', 'Search – bypass price', 'Ad 1', '{"goal": "Lose 30+ kg", "weight": "102 kg", "city": "Giza"}'::jsonb, 'Not interested', 'a1', null, sts('2026-11-05T09:56')),
('LH112', 'Eman Helmy', '01061040430', 'Meta form', 'Free consultation – IG', 'Ad 4', '{"goal": "Lose 30+ kg", "weight": "115 kg", "city": "Mansoura"}'::jsonb, 'Thinking', 'a2', null, sts('2026-11-07T11:27')),
('LH113', 'Tamer Zaki', '01164678137', 'Meta form', 'Free consultation – IG', 'Ad 3', '{"goal": "Lose 30+ kg", "weight": "129 kg", "city": "Alexandria"}'::jsonb, 'Thinking', 'a3', null, sts('2026-10-09T21:38')),
('LH114', 'Noha Soliman', '01231798789', 'Facebook DM', 'Page inbox', 'Ad 2', '{"goal": "Lose 20+ kg", "weight": "141 kg", "city": "Giza"}'::jsonb, 'Booked', 'a1', null, sts('2026-11-22T11:36')),
('LH115', 'Nour Soliman', '01518368007', 'Meta form', 'Gastric bypass – lead form', 'Ad 3', '{"goal": "Lose 20+ kg", "weight": "131 kg", "city": "Tanta"}'::jsonb, 'Wrong number', 'a2', null, sts('2026-10-15T10:09')),
('LH116', 'Reham Ezzat', '01030288360', 'Google Ads', 'Search – bypass price', 'Ad 1', '{"goal": "Lose 20+ kg", "weight": "116 kg", "city": "Tanta"}'::jsonb, 'Booked', 'a3', null, sts('2026-10-08T20:39')),
('LH117', 'Mona Badawy', '01197366503', 'Referral', 'Patient referral', 'Ad 2', '{"goal": "Lose 20+ kg", "weight": "94 kg", "city": "Tanta"}'::jsonb, 'Not interested', 'a1', null, sts('2026-10-25T09:15')),
('LH118', 'Islam Gamal', '01268695174', 'Meta form', 'Sleeve – Cairo – Nov', 'Ad 3', '{"goal": "Lose 30+ kg", "weight": "138 kg", "city": "Mansoura"}'::jsonb, 'Not interested', 'a2', null, sts('2026-10-10T11:45')),
('LH119', 'Marwa Ragab', '01560975397', 'Meta form', 'Free consultation – IG', 'Ad 2', '{"goal": "Revision surgery", "weight": "117 kg", "city": "Mansoura"}'::jsonb, 'Contacted', 'a3', null, sts('2026-08-30T20:46')),
('LH120', 'Ghada Soliman', '01067375843', 'Instagram DM', 'Organic DM', 'Ad 2', '{"goal": "Revision surgery", "weight": "100 kg", "city": "Mansoura"}'::jsonb, 'Not interested', 'a1', null, sts('2026-09-29T11:09')),
('LH121', 'Dalia Salem', '01111647580', 'Meta form', 'Weight-loss balloon – reels', 'Ad 2', '{"goal": "Lose 20+ kg", "weight": "108 kg", "city": "Mansoura"}'::jsonb, 'Interested', 'a2', null, sts('2026-08-03T12:26')),
('LH122', 'Hala Hassan', '01215951485', 'Phone call', 'Hotline', 'Ad 4', '{"goal": "Lose 30+ kg", "weight": "95 kg", "city": "Alexandria"}'::jsonb, 'Not interested', 'a3', null, sts('2026-08-08T09:39')),
('LH123', 'Shaimaa Gamal', '01573525353', 'Meta form', 'Gastric bypass – lead form', 'Ad 1', '{"goal": "Know my options", "weight": "124 kg", "city": "Tanta"}'::jsonb, 'Not interested', 'a1', null, sts('2026-08-06T20:15')),
('LH124', 'Wael Zaki', '01045902357', 'Meta form', 'Sleeve – Cairo – Nov', 'Ad 2', '{"goal": "Revision surgery", "weight": "101 kg", "city": "Cairo"}'::jsonb, 'Booked', 'a2', null, sts('2026-08-27T21:31')),
('LH125', 'Rana Nabil', '01165809560', 'Google Ads', 'Search – sleeve Cairo', 'Ad 3', '{"goal": "Revision surgery", "weight": "104 kg", "city": "Mansoura"}'::jsonb, 'Booked', 'a3', null, sts('2026-08-13T12:10')),
('LH126', 'Marwa Gamal', '01210500804', 'Meta form', 'Weight-loss balloon – reels', 'Ad 4', '{"goal": "Lose 30+ kg", "weight": "129 kg", "city": "Giza"}'::jsonb, 'Not interested', 'a1', null, sts('2026-11-15T16:32')),
('LH127', 'Asmaa Soliman', '01535527885', 'Facebook DM', 'Page inbox', 'Ad 1', '{"goal": "Lose 30+ kg", "weight": "105 kg", "city": "Alexandria"}'::jsonb, 'Thinking', 'a2', null, sts('2026-09-15T18:00')),
('LH128', 'Ghada Nabil', '01054541786', 'WhatsApp', 'Click-to-WhatsApp', 'Ad 3', '{"goal": "Lose 20+ kg", "weight": "124 kg", "city": "Mansoura"}'::jsonb, 'No answer', 'a3', null, sts('2026-08-19T13:19')),
('LH129', 'Shaimaa Ezzat', '01197611531', 'Google Ads', 'Search – sleeve Cairo', 'Ad 4', '{"goal": "Know my options", "weight": "138 kg", "city": "Cairo"}'::jsonb, 'Booked', 'a1', null, sts('2026-09-05T18:41')),
('LH130', 'Sameh Zaki', '01295283098', 'WhatsApp', 'Click-to-WhatsApp', 'Ad 2', '{"goal": "Lose 20+ kg", "weight": "114 kg", "city": "Cairo"}'::jsonb, 'Booked', 'a2', null, sts('2026-11-22T21:28')),
('LH131', 'Yara Shawky', '01570633479', 'Meta form', 'Gastric bypass – lead form', 'Ad 2', '{"goal": "Revision surgery", "weight": "121 kg", "city": "Giza"}'::jsonb, 'Not interested', 'a3', null, sts('2026-09-27T17:03')),
('LH132', 'Mona Fouad', '01047745222', 'Meta form', 'Gastric bypass – lead form', 'Ad 3', '{"goal": "Know my options", "weight": "105 kg", "city": "Cairo"}'::jsonb, 'Contacted', 'a1', null, sts('2026-10-06T09:12')),
('LH133', 'Sameh Shawky', '01135667012', 'Meta form', 'Sleeve – Cairo – Nov', 'Ad 2', '{"goal": "Revision surgery", "weight": "141 kg", "city": "Mansoura"}'::jsonb, 'No answer', 'a2', null, sts('2026-11-15T12:05')),
('LH134', 'Mona Gamal', '01237763111', 'Phone call', 'Hotline', 'Ad 3', '{"goal": "Revision surgery", "weight": "103 kg", "city": "Mansoura"}'::jsonb, 'Booked', 'a3', null, sts('2026-10-10T10:51')),
('LH135', 'Doaa Helmy', '01549683109', 'Meta form', 'Weight-loss balloon – reels', 'Ad 1', '{"goal": "Revision surgery", "weight": "121 kg", "city": "Cairo"}'::jsonb, 'Contacted', 'a1', null, sts('2026-10-13T10:19')),
('LH136', 'Mahmoud Helmy', '01019554010', 'Meta form', 'Sleeve – Cairo – Nov', 'Ad 2', '{"goal": "Lose 20+ kg", "weight": "128 kg", "city": "Mansoura"}'::jsonb, 'Booked', 'a2', null, sts('2026-08-06T15:32')),
('LH137', 'Asmaa Farouk', '01177617308', 'Referral', 'Patient referral', 'Ad 4', '{"goal": "Know my options", "weight": "120 kg", "city": "Alexandria"}'::jsonb, 'No answer', 'a3', null, sts('2026-10-30T09:29')),
('LH138', 'Rasha Saeed', '01213475028', 'Instagram DM', 'Organic DM', 'Ad 2', '{"goal": "Lose 30+ kg", "weight": "94 kg", "city": "Alexandria"}'::jsonb, 'Thinking', 'a1', null, sts('2026-09-14T11:04')),
('LH139', 'Rana Shawky', '01535090852', 'Google Ads', 'Search – sleeve Cairo', 'Ad 3', '{"goal": "Lose 30+ kg", "weight": "137 kg", "city": "Cairo"}'::jsonb, 'Booked', 'a2', null, sts('2026-09-25T09:14')),
('LH140', 'Rasha Saeed', '01063988816', 'Meta form', 'Gastric bypass – lead form', 'Ad 1', '{"goal": "Lose 30+ kg", "weight": "111 kg", "city": "Giza"}'::jsonb, 'Booked', 'a3', null, sts('2026-08-10T17:38')),
('LH141', 'Rasha Ragab', '01114971320', 'Meta form', 'Free consultation – IG', 'Ad 3', '{"goal": "Lose 20+ kg", "weight": "137 kg", "city": "Alexandria"}'::jsonb, 'Not interested', 'a1', null, sts('2026-10-20T10:02')),
('LH142', 'Mahmoud Ragab', '01261980125', 'Facebook DM', 'Page inbox', 'Ad 3', '{"goal": "Revision surgery", "weight": "139 kg", "city": "Giza"}'::jsonb, 'Booked', 'a2', null, sts('2026-10-31T09:25')),
('LH143', 'Hesham Shawky', '01512301776', 'Meta form', 'Weight-loss balloon – reels', 'Ad 1', '{"goal": "Lose 20+ kg", "weight": "99 kg", "city": "Tanta"}'::jsonb, 'Booked', 'a3', null, sts('2026-11-08T15:58')),
('LH144', 'Reham Hassan', '01038892202', 'Meta form', 'Free consultation – IG', 'Ad 2', '{"goal": "Revision surgery", "weight": "100 kg", "city": "Cairo"}'::jsonb, 'Contacted', 'a1', null, sts('2026-08-20T10:25')),
('LH145', 'Ahmed Ezzat', '01181345549', 'WhatsApp', 'Click-to-WhatsApp', 'Ad 1', '{"goal": "Lose 30+ kg", "weight": "142 kg", "city": "Mansoura"}'::jsonb, 'Booked', 'a2', null, sts('2026-09-27T14:46')),
('LH146', 'Nour Farouk', '01295677751', 'Meta form', 'Weight-loss balloon – reels', 'Ad 1', '{"goal": "Know my options", "weight": "149 kg", "city": "Alexandria"}'::jsonb, 'Not interested', 'a3', null, sts('2026-08-22T13:02')),
('LH147', 'Wael Shawky', '01523922469', 'Meta form', 'Gastric bypass – lead form', 'Ad 3', '{"goal": "Know my options", "weight": "108 kg", "city": "Alexandria"}'::jsonb, 'Not interested', 'a1', null, sts('2026-10-21T16:07')),
('LH148', 'Noha Ragab', '01041608488', 'Google Ads', 'Search – sleeve Cairo', 'Ad 1', '{"goal": "Know my options", "weight": "93 kg", "city": "Tanta"}'::jsonb, 'Not interested', 'a2', null, sts('2026-10-24T09:39')),
('LH149', 'Sara Salem', '01185448917', 'Meta form', 'Free consultation – IG', 'Ad 1', '{"goal": "Lose 30+ kg", "weight": "93 kg", "city": "Cairo"}'::jsonb, 'Booked', 'a3', null, sts('2026-08-11T13:18')),
('LH150', 'Hossam Soliman', '01292252568', 'Google Ads', 'Search – bypass price', 'Ad 2', '{"goal": "Revision surgery", "weight": "91 kg", "city": "Tanta"}'::jsonb, 'Interested', 'a1', null, sts('2026-10-22T14:56')),
('LH151', 'Mahmoud Farouk', '01539539246', 'Instagram DM', 'Organic DM', 'Ad 4', '{"goal": "Lose 20+ kg", "weight": "115 kg", "city": "Giza"}'::jsonb, 'Booked', 'a2', null, sts('2026-08-18T11:15')),
('LH152', 'Yara Gamal', '01012788133', 'WhatsApp', 'Click-to-WhatsApp', 'Ad 2', '{"goal": "Lose 20+ kg", "weight": "90 kg", "city": "Giza"}'::jsonb, 'Booked', 'a3', null, sts('2026-11-10T18:57')),
('LH153', 'Noha Badawy', '01123664129', 'Walk-in', 'Walk-in', 'Ad 1', '{"goal": "Lose 20+ kg", "weight": "119 kg", "city": "Giza"}'::jsonb, 'Not interested', 'a1', null, sts('2026-11-22T10:08')),
('LH154', 'Yara Helmy', '01274162709', 'Google Ads', 'Search – bypass price', 'Ad 2', '{"goal": "Lose 30+ kg", "weight": "122 kg", "city": "Alexandria"}'::jsonb, 'Booked', 'a2', null, sts('2026-10-24T14:17')),
('LH155', 'Hesham Ezzat', '01535210243', 'Referral', 'Patient referral', 'Ad 3', '{"goal": "Revision surgery", "weight": "139 kg", "city": "Tanta"}'::jsonb, 'Thinking', 'a3', null, sts('2026-09-08T17:38')),
('LH156', 'Rana Soliman', '01018549072', 'WhatsApp', 'Click-to-WhatsApp', 'Ad 3', '{"goal": "Revision surgery", "weight": "105 kg", "city": "Tanta"}'::jsonb, 'Booked', 'a1', null, sts('2026-08-30T12:15')),
('LH157', 'Reham Gamal', '01157101513', 'Meta form', 'Weight-loss balloon – reels', 'Ad 3', '{"goal": "Know my options", "weight": "136 kg", "city": "Tanta"}'::jsonb, 'Thinking', 'a2', null, sts('2026-10-17T10:27')),
('LH158', 'Sara Salem', '01217461833', 'Facebook DM', 'Page inbox', 'Ad 2', '{"goal": "Revision surgery", "weight": "131 kg", "city": "Tanta"}'::jsonb, 'Booked', 'a3', null, sts('2026-09-18T21:29')),
('LH159', 'Rana Salem', '01597673396', 'Meta form', 'Gastric bypass – lead form', 'Ad 2', '{"goal": "Know my options", "weight": "131 kg", "city": "Mansoura"}'::jsonb, 'Not interested', 'a1', null, sts('2026-10-23T13:39')),
('LH160', 'Asmaa Salem', '01078048897', 'Walk-in', 'Walk-in', 'Ad 2', '{"goal": "Lose 30+ kg", "weight": "136 kg", "city": "Giza"}'::jsonb, 'Booked', 'a2', null, sts('2026-08-30T21:26')),
('LH161', 'Asmaa Ragab', '01165664616', 'Google Ads', 'Search – sleeve Cairo', 'Ad 4', '{"goal": "Know my options", "weight": "93 kg", "city": "Mansoura"}'::jsonb, 'Contacted', 'a3', null, sts('2026-10-09T14:08')),
('LH162', 'Reham Gamal', '01250847661', 'Google Ads', 'Search – bypass price', 'Ad 2', '{"goal": "Lose 30+ kg", "weight": "147 kg", "city": "Alexandria"}'::jsonb, 'Interested', 'a1', null, sts('2026-11-06T16:17')),
('LH163', 'Rana Farouk', '01586435369', 'Meta form', 'Weight-loss balloon – reels', 'Ad 1', '{"goal": "Lose 20+ kg", "weight": "97 kg", "city": "Alexandria"}'::jsonb, 'Not interested', 'a2', null, sts('2026-09-30T16:34')),
('LH164', 'Marwa Salem', '01047061896', 'Google Ads', 'Search – sleeve Cairo', 'Ad 3', '{"goal": "Revision surgery", "weight": "105 kg", "city": "Tanta"}'::jsonb, 'Interested', 'a3', null, sts('2026-11-09T16:09')),
('LH165', 'Nour Helmy', '01175149822', 'Google Ads', 'Search – sleeve Cairo', 'Ad 2', '{"goal": "Revision surgery", "weight": "137 kg", "city": "Alexandria"}'::jsonb, 'Not interested', 'a1', null, sts('2026-10-05T09:03')),
('LH166', 'Marwa Hassan', '01242918816', 'Google Ads', 'Search – sleeve Cairo', 'Ad 3', '{"goal": "Lose 20+ kg", "weight": "130 kg", "city": "Cairo"}'::jsonb, 'Interested', 'a2', null, sts('2026-08-10T18:30')),
('LH167', 'Mona Soliman', '01550936976', 'Meta form', 'Sleeve – Cairo – Nov', 'Ad 2', '{"goal": "Lose 20+ kg", "weight": "141 kg", "city": "Mansoura"}'::jsonb, 'Not interested', 'a3', null, sts('2026-08-06T10:27')),
('LH168', 'Marwa Helmy', '01032552588', 'Google Ads', 'Search – sleeve Cairo', 'Ad 2', '{"goal": "Revision surgery", "weight": "90 kg", "city": "Giza"}'::jsonb, 'Not interested', 'a1', null, sts('2026-10-27T10:45')),
('LH169', 'Yara Zaki', '01120102673', 'Walk-in', 'Walk-in', 'Ad 1', '{"goal": "Revision surgery", "weight": "97 kg", "city": "Alexandria"}'::jsonb, 'Wrong number', 'a2', null, sts('2026-09-03T17:02')),
('LQ0', 'Yara Mostafa', '01070000000', 'Meta form', 'Sleeve – Cairo – Nov', null, '{"goal": "Lose 20+ kg", "weight": "95 kg", "city": "Cairo"}'::jsonb, 'New', null, null, sts('2026-11-28T13:37')),
('LQ1', 'Khaled Fathy', '01071234567', 'Google Ads', 'Gastric bypass – lead form', null, '{"goal": "Lose 20+ kg", "weight": "99 kg", "city": "Cairo"}'::jsonb, 'New', 'a2', null, sts('2026-11-28T13:31')),
('LQ2', 'Rana Samir', '01072469134', 'Meta form', 'Sleeve – Cairo – Nov', null, '{"goal": "Lose 20+ kg", "weight": "103 kg", "city": "Cairo"}'::jsonb, 'New', 'a3', null, sts('2026-11-28T13:23')),
('LQ3', 'Mahmoud Adel', '01073703701', 'Instagram DM', null, null, '{"goal": "Lose 20+ kg", "weight": "107 kg", "city": "Cairo"}'::jsonb, 'New', null, null, sts('2026-11-28T13:14')),
('LQ4', 'Heba Nabil', '01074938268', 'WhatsApp', null, null, '{"goal": "Lose 20+ kg", "weight": "111 kg", "city": "Cairo"}'::jsonb, 'New', 'a2', null, sts('2026-11-28T12:59')),
('LQ5', 'Tamer Wagdy', '01076172835', 'Meta form', 'Sleeve – Cairo – Nov', null, '{"goal": "Lose 20+ kg", "weight": "115 kg", "city": "Cairo"}'::jsonb, 'New', 'a3', null, sts('2026-11-28T12:42')),
('LQ6', 'Dina Fouad', '01077407402', 'Google Ads', 'Gastric bypass – lead form', null, '{"goal": "Lose 20+ kg", "weight": "119 kg", "city": "Cairo"}'::jsonb, 'New', null, null, sts('2026-11-28T12:25')),
('LQ7', 'Sherif Kamal', '01078641969', 'Facebook DM', null, null, '{"goal": "Lose 20+ kg", "weight": "123 kg", "city": "Cairo"}'::jsonb, 'New', 'a2', null, sts('2026-11-28T11:50')),
('LD0', 'Mostafa Kamal', '01523480538', 'Instagram DM', null, 'Ad 1', '{"goal": "Revision surgery", "weight": "104 kg", "city": "Mansoura"}'::jsonb, 'New', 'a1', null, sts('2026-11-27T07:40')),
('LD1', 'Salma Tarek', '01023488457', 'WhatsApp', null, '—', '{"goal": "Lose 20+ kg", "weight": "107 kg", "city": "Cairo"}'::jsonb, 'New', 'a2', null, sts('2026-11-27T06:10')),
('LS0', 'Nada Ezzat', '01255000000', 'Meta form', null, null, '{}'::jsonb, 'Thinking', 'a1', null, sts('2026-11-12T13:40')),
('LS1', 'Ayman Saleh', '01257345671', 'Google Ads', null, null, '{}'::jsonb, 'No answer', 'a2', null, sts('2026-11-09T13:40')),
('LS2', 'Mona Lotfy', '01259691342', 'Instagram DM', null, null, '{}'::jsonb, 'Contacted', 'a3', null, sts('2026-11-06T13:40')),
('LS3', 'Hassan Tarek', '01262037013', 'Meta form', null, null, '{}'::jsonb, 'No answer', 'a1', null, sts('2026-11-03T13:40'));
insert into leads (id, name, phone, source, campaign, ad, form, status, agent_id, scheduled_at, created_at) values
('LS4', 'Reem Gaber', '01264382684', 'WhatsApp', null, null, '{}'::jsonb, 'Thinking', 'a2', null, sts('2026-10-31T13:40')),
('LS5', 'Walid Nasr', '01266728355', 'Referral', null, null, '{}'::jsonb, 'Interested', 'a3', null, sts('2026-10-28T14:40'));
insert into lead_events (lead_id, t, type, text, by_name) values
('L1', sts('2026-11-28T09:00'), 'lead', 'Lead created from Meta lead form · Sleeve – Cairo – Nov', 'System'),
('L1', sts('2026-11-28T09:00'), 'assign', 'Auto-assigned to Sara Ali (round-robin)', 'System'),
('L1', sts('2026-11-28T10:15'), 'call', 'Call · Answered', 'Sara Ali'),
('L1', sts('2026-11-28T10:15'), 'status', 'Status changed to Booked · sent to Meta (Conversions API)', 'Sara Ali'),
('L2', sts('2026-11-28T10:13'), 'lead', 'Lead created from Meta lead form · Gastric bypass – lead form', 'System'),
('L2', sts('2026-11-28T10:13'), 'assign', 'Auto-assigned to Omar Hassan (round-robin)', 'System'),
('L2', sts('2026-11-28T11:15'), 'call', 'Call · Answered', 'Omar Hassan'),
('L2', sts('2026-11-28T11:15'), 'status', 'Status changed to Booked · sent to Meta (Conversions API)', 'Omar Hassan'),
('L3', sts('2026-11-27T11:26'), 'lead', 'Lead created from Meta lead form · Free consultation – IG', 'System'),
('L3', sts('2026-11-27T11:26'), 'assign', 'Auto-assigned to Nour Khaled (round-robin)', 'System'),
('L3', sts('2026-11-27T12:15'), 'call', 'Call · Answered', 'Nour Khaled'),
('L3', sts('2026-11-27T12:15'), 'status', 'Status changed to Booked · sent to Meta (Conversions API)', 'Nour Khaled'),
('L4', sts('2026-11-26T12:39'), 'lead', 'Lead created from Meta lead form · Weight-loss balloon – reels', 'System'),
('L4', sts('2026-11-26T12:39'), 'assign', 'Auto-assigned to Sara Ali (round-robin)', 'System'),
('L4', sts('2026-11-26T13:15'), 'call', 'Call · Answered', 'Sara Ali'),
('L4', sts('2026-11-26T13:15'), 'status', 'Status changed to Interested · sent to Meta (Conversions API)', 'Sara Ali'),
('L5', sts('2026-11-25T13:52'), 'lead', 'Lead created · Google Ads · Search – sleeve Cairo', 'System'),
('L5', sts('2026-11-25T13:52'), 'assign', 'Auto-assigned to Omar Hassan (round-robin)', 'System'),
('L6', sts('2026-11-24T14:05'), 'lead', 'Lead created from Meta lead form · Gastric bypass – lead form', 'System'),
('L6', sts('2026-11-24T14:05'), 'assign', 'Auto-assigned to Nour Khaled (round-robin)', 'System'),
('L6', sts('2026-11-24T15:15'), 'call', 'Call · No answer', 'Nour Khaled'),
('L6', sts('2026-11-24T15:15'), 'status', 'Status changed to No answer · sent to Meta (Conversions API)', 'Nour Khaled'),
('L6', sts('2026-11-24T15:15'), 'wa', 'WhatsApp template sent: Missed call', 'System'),
('L7', sts('2026-11-23T15:18'), 'lead', 'Lead created · Instagram DM · Organic DM', 'System'),
('L7', sts('2026-11-23T15:18'), 'assign', 'Auto-assigned to Sara Ali (round-robin)', 'System'),
('L7', sts('2026-11-23T16:15'), 'call', 'Call · Answered', 'Sara Ali'),
('L7', sts('2026-11-23T16:15'), 'status', 'Status changed to Thinking · sent to Meta (Conversions API)', 'Sara Ali'),
('L8', sts('2026-11-22T16:31'), 'lead', 'Lead created from Meta lead form · Weight-loss balloon – reels', 'System'),
('L8', sts('2026-11-22T16:31'), 'assign', 'Auto-assigned to Omar Hassan (round-robin)', 'System'),
('L8', sts('2026-11-22T17:15'), 'call', 'Call · Answered', 'Omar Hassan'),
('L8', sts('2026-11-22T17:15'), 'status', 'Status changed to Contacted · sent to Meta (Conversions API)', 'Omar Hassan'),
('L9', sts('2026-11-21T17:44'), 'lead', 'Lead created from Meta lead form · Sleeve – Cairo – Nov', 'System'),
('L9', sts('2026-11-21T17:44'), 'assign', 'Auto-assigned to Nour Khaled (round-robin)', 'System'),
('L9', sts('2026-11-21T10:15'), 'call', 'Call · Answered', 'Nour Khaled'),
('L9', sts('2026-11-21T10:15'), 'status', 'Status changed to Not interested · sent to Meta (Conversions API)', 'Nour Khaled'),
('L10', sts('2026-11-20T09:57'), 'lead', 'Lead created from Meta lead form · Gastric bypass – lead form', 'System'),
('L10', sts('2026-11-20T09:57'), 'assign', 'Auto-assigned to Sara Ali (round-robin)', 'System'),
('L10', sts('2026-11-20T11:15'), 'call', 'Call · Answered', 'Sara Ali'),
('L10', sts('2026-11-20T11:15'), 'status', 'Status changed to Booked · sent to Meta (Conversions API)', 'Sara Ali'),
('L11', sts('2026-11-19T10:10'), 'lead', 'Lead created from Meta lead form · Free consultation – IG', 'System'),
('L11', sts('2026-11-19T10:10'), 'assign', 'Auto-assigned to Omar Hassan (round-robin)', 'System'),
('L11', sts('2026-11-19T12:15'), 'call', 'Call · Answered', 'Omar Hassan'),
('L11', sts('2026-11-19T12:15'), 'status', 'Status changed to Booked · sent to Meta (Conversions API)', 'Omar Hassan'),
('L12', sts('2026-11-19T11:23'), 'lead', 'Lead created · Google Ads · Search – bypass price', 'System'),
('L12', sts('2026-11-19T11:23'), 'assign', 'Auto-assigned to Nour Khaled (round-robin)', 'System'),
('L13', sts('2026-11-18T12:36'), 'lead', 'Lead created from Meta lead form · Sleeve – Cairo – Nov', 'System'),
('L13', sts('2026-11-18T12:36'), 'assign', 'Auto-assigned to Sara Ali (round-robin)', 'System'),
('L13', sts('2026-11-18T14:15'), 'call', 'Call · Answered', 'Sara Ali'),
('L13', sts('2026-11-18T14:15'), 'status', 'Status changed to Booked · sent to Meta (Conversions API)', 'Sara Ali'),
('L14', sts('2026-11-17T13:49'), 'lead', 'Lead created · WhatsApp · Clinic WhatsApp', 'System'),
('L14', sts('2026-11-17T13:49'), 'assign', 'Auto-assigned to Omar Hassan (round-robin)', 'System'),
('L14', sts('2026-11-17T15:15'), 'call', 'Call · Wrong number', 'Omar Hassan'),
('L14', sts('2026-11-17T15:15'), 'status', 'Status changed to Wrong number · sent to Meta (Conversions API)', 'Omar Hassan'),
('L14', sts('2026-11-17T15:15'), 'wa', 'WhatsApp template sent: Missed call', 'System'),
('L15', sts('2026-11-16T14:02'), 'lead', 'Lead created from Meta lead form · Free consultation – IG', 'System'),
('L15', sts('2026-11-16T14:02'), 'assign', 'Auto-assigned to Nour Khaled (round-robin)', 'System'),
('L16', sts('2026-11-15T15:15'), 'lead', 'Lead created · Referral · Referred by Mariam Adel', 'System'),
('L16', sts('2026-11-15T15:15'), 'assign', 'Auto-assigned to Sara Ali (round-robin)', 'System'),
('L16', sts('2026-11-15T17:15'), 'call', 'Call · Answered', 'Sara Ali'),
('L16', sts('2026-11-15T17:15'), 'status', 'Status changed to Interested · sent to Meta (Conversions API)', 'Sara Ali'),
('LH0', sts('2026-10-01T17:29'), 'lead', 'Lead created · Meta form · Gastric bypass – lead form', 'System'),
('LH0', sts('2026-10-01T17:29'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH0', sts('2026-10-01T17:42'), 'call', 'Call · Answered', 'Sara Ali'),
('LH0', sts('2026-10-02T15:02'), 'call', 'Call · Answered', 'Sara Ali'),
('LH0', sts('2026-10-01T17:45'), 'status', 'Status changed to Not interested', 'Sara Ali'),
('LH1', sts('2026-09-21T15:28'), 'lead', 'Lead created · Meta form · Gastric bypass – lead form', 'System'),
('LH1', sts('2026-09-21T15:28'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH1', sts('2026-09-21T16:54'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH1', sts('2026-09-21T16:57'), 'status', 'Status changed to Booked', 'Omar Hassan'),
('LH2', sts('2026-11-13T11:14'), 'lead', 'Lead created · Facebook DM · Page inbox', 'System'),
('LH2', sts('2026-11-13T11:14'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH2', sts('2026-11-13T11:20'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH2', sts('2026-11-13T11:23'), 'status', 'Status changed to Not interested', 'Nour Khaled'),
('LH3', sts('2026-09-19T16:28'), 'lead', 'Lead created · WhatsApp · Click-to-WhatsApp', 'System'),
('LH3', sts('2026-09-19T16:28'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH3', sts('2026-09-19T16:54'), 'call', 'Call · Answered', 'Sara Ali'),
('LH3', sts('2026-09-19T16:57'), 'status', 'Status changed to Booked', 'Sara Ali'),
('LH4', sts('2026-08-11T20:43'), 'lead', 'Lead created · Meta form · Weight-loss balloon – reels', 'System'),
('LH4', sts('2026-08-11T20:43'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH4', sts('2026-08-11T20:47'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH4', sts('2026-08-11T20:50'), 'status', 'Status changed to Booked', 'Omar Hassan'),
('LH5', sts('2026-09-12T20:53'), 'lead', 'Lead created · Google Ads · Search – bypass price', 'System'),
('LH5', sts('2026-09-12T20:53'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH5', sts('2026-09-12T20:56'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH5', sts('2026-09-12T20:59'), 'status', 'Status changed to Not interested', 'Nour Khaled'),
('LH6', sts('2026-09-16T18:59'), 'lead', 'Lead created · WhatsApp · Click-to-WhatsApp', 'System'),
('LH6', sts('2026-09-16T18:59'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH6', sts('2026-09-16T19:06'), 'call', 'Call · Answered', 'Sara Ali'),
('LH6', sts('2026-09-17T18:34'), 'call', 'Call · Answered', 'Sara Ali'),
('LH6', sts('2026-09-16T19:09'), 'status', 'Status changed to Interested', 'Sara Ali'),
('LH7', sts('2026-09-20T13:10'), 'lead', 'Lead created · Meta form · Weight-loss balloon – reels', 'System'),
('LH7', sts('2026-09-20T13:10'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH7', sts('2026-09-21T14:41'), 'call', 'Call · No answer', 'Omar Hassan'),
('LH7', sts('2026-09-22T04:13'), 'call', 'Call · No answer', 'Omar Hassan'),
('LH7', sts('2026-09-21T14:44'), 'status', 'Status changed to No answer', 'Omar Hassan'),
('LH8', sts('2026-10-26T19:51'), 'lead', 'Lead created · Google Ads · Search – sleeve Cairo', 'System'),
('LH8', sts('2026-10-26T19:51'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH8', sts('2026-10-26T20:12'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH8', sts('2026-10-26T20:15'), 'status', 'Status changed to Thinking', 'Nour Khaled'),
('LH9', sts('2026-08-04T16:31'), 'lead', 'Lead created · Meta form · Gastric bypass – lead form', 'System'),
('LH9', sts('2026-08-04T16:31'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH9', sts('2026-08-04T16:57'), 'call', 'Call · Answered', 'Sara Ali'),
('LH9', sts('2026-08-05T08:03'), 'call', 'Call · Answered', 'Sara Ali'),
('LH9', sts('2026-08-04T17:00'), 'status', 'Status changed to Contacted', 'Sara Ali'),
('LH10', sts('2026-09-05T13:19'), 'lead', 'Lead created · Meta form · Sleeve – Cairo – Nov', 'System'),
('LH10', sts('2026-09-05T13:19'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH10', sts('2026-09-05T14:03'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH10', sts('2026-09-06T02:47'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH10', sts('2026-09-05T14:06'), 'status', 'Status changed to Not interested', 'Omar Hassan'),
('LH11', sts('2026-10-13T17:28'), 'lead', 'Lead created · Meta form · Weight-loss balloon – reels', 'System'),
('LH11', sts('2026-10-13T17:28'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH11', sts('2026-10-13T17:39'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH11', sts('2026-10-13T17:42'), 'status', 'Status changed to Contacted', 'Nour Khaled'),
('LH12', sts('2026-08-18T14:51'), 'lead', 'Lead created · Meta form · Weight-loss balloon – reels', 'System'),
('LH12', sts('2026-08-18T14:51'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH12', sts('2026-08-18T14:54'), 'call', 'Call · Answered', 'Sara Ali'),
('LH12', sts('2026-08-18T14:57'), 'status', 'Status changed to Booked', 'Sara Ali'),
('LH13', sts('2026-08-14T11:28'), 'lead', 'Lead created · Referral · Patient referral', 'System'),
('LH13', sts('2026-08-14T11:28'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH13', sts('2026-08-14T11:32'), 'call', 'Call · No answer', 'Omar Hassan'),
('LH13', sts('2026-08-15T03:54'), 'call', 'Call · No answer', 'Omar Hassan'),
('LH13', sts('2026-08-14T11:35'), 'status', 'Status changed to No answer', 'Omar Hassan'),
('LH14', sts('2026-08-30T18:14'), 'lead', 'Lead created · Meta form · Weight-loss balloon – reels', 'System'),
('LH14', sts('2026-08-30T18:14'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH14', sts('2026-08-30T18:25'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH14', sts('2026-08-30T18:28'), 'status', 'Status changed to Booked', 'Nour Khaled'),
('LH15', sts('2026-10-29T12:11'), 'lead', 'Lead created · Meta form · Gastric bypass – lead form', 'System'),
('LH15', sts('2026-10-29T12:11'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH15', sts('2026-10-29T12:18'), 'call', 'Call · Answered', 'Sara Ali'),
('LH15', sts('2026-10-29T12:21'), 'status', 'Status changed to Booked', 'Sara Ali'),
('LH16', sts('2026-09-11T10:26'), 'lead', 'Lead created · Google Ads · Search – sleeve Cairo', 'System'),
('LH16', sts('2026-09-11T10:26'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH16', sts('2026-09-11T13:51'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH16', sts('2026-09-11T13:54'), 'status', 'Status changed to Thinking', 'Omar Hassan'),
('LH17', sts('2026-10-10T16:15'), 'lead', 'Lead created · Meta form · Free consultation – IG', 'System'),
('LH17', sts('2026-10-10T16:15'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH17', sts('2026-10-10T16:36'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH17', sts('2026-10-10T16:39'), 'status', 'Status changed to Booked', 'Nour Khaled'),
('LH18', sts('2026-10-13T15:05'), 'lead', 'Lead created · Meta form · Weight-loss balloon – reels', 'System'),
('LH18', sts('2026-10-13T15:05'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH18', sts('2026-10-13T15:31'), 'call', 'Call · Wrong number', 'Sara Ali'),
('LH18', sts('2026-10-13T22:57'), 'call', 'Call · No answer', 'Sara Ali'),
('LH18', sts('2026-10-13T15:34'), 'status', 'Status changed to Wrong number', 'Sara Ali'),
('LH19', sts('2026-08-22T16:53'), 'lead', 'Lead created · Meta form · Weight-loss balloon – reels', 'System'),
('LH19', sts('2026-08-22T16:53'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH19', sts('2026-08-22T18:19'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH19', sts('2026-08-22T18:22'), 'status', 'Status changed to Not interested', 'Omar Hassan'),
('LH20', sts('2026-09-29T15:56'), 'lead', 'Lead created · WhatsApp · Click-to-WhatsApp', 'System'),
('LH20', sts('2026-09-29T15:56'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH20', sts('2026-09-29T16:02'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH20', sts('2026-09-29T16:05'), 'status', 'Status changed to Booked', 'Nour Khaled'),
('LH21', sts('2026-09-02T09:59'), 'lead', 'Lead created · Phone call · Hotline', 'System'),
('LH21', sts('2026-09-02T09:59'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH21', sts('2026-09-02T16:00'), 'call', 'Call · Answered', 'Sara Ali'),
('LH21', sts('2026-09-03T15:00'), 'call', 'Call · Answered', 'Sara Ali'),
('LH21', sts('2026-09-02T16:03'), 'status', 'Status changed to Interested', 'Sara Ali'),
('LH22', sts('2026-09-17T12:01'), 'lead', 'Lead created · Meta form · Weight-loss balloon – reels', 'System'),
('LH22', sts('2026-09-17T12:01'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH22', sts('2026-09-17T12:12'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH22', sts('2026-09-17T12:15'), 'status', 'Status changed to Not interested', 'Omar Hassan'),
('LH23', sts('2026-08-25T14:52'), 'lead', 'Lead created · Meta form · Weight-loss balloon – reels', 'System'),
('LH23', sts('2026-08-25T14:52'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH23', sts('2026-08-25T14:55'), 'call', 'Call · No answer', 'Nour Khaled'),
('LH23', sts('2026-08-26T08:10'), 'call', 'Call · No answer', 'Nour Khaled'),
('LH23', sts('2026-08-25T14:58'), 'status', 'Status changed to No answer', 'Nour Khaled'),
('LH24', sts('2026-11-03T11:46'), 'lead', 'Lead created · Meta form · Weight-loss balloon – reels', 'System'),
('LH24', sts('2026-11-03T11:46'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH24', sts('2026-11-03T11:49'), 'call', 'Call · Answered', 'Sara Ali'),
('LH24', sts('2026-11-03T11:52'), 'status', 'Status changed to Not interested', 'Sara Ali'),
('LH25', sts('2026-11-01T12:06'), 'lead', 'Lead created · WhatsApp · Click-to-WhatsApp', 'System'),
('LH25', sts('2026-11-01T12:06'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH25', sts('2026-11-01T12:27'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH25', sts('2026-11-01T12:30'), 'status', 'Status changed to Not interested', 'Omar Hassan'),
('LH26', sts('2026-09-01T19:44'), 'lead', 'Lead created · Google Ads · Search – bypass price', 'System'),
('LH26', sts('2026-09-01T19:44'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH26', sts('2026-09-01T19:50'), 'call', 'Call · Wrong number', 'Nour Khaled'),
('LH26', sts('2026-09-02T21:32'), 'call', 'Call · No answer', 'Nour Khaled'),
('LH26', sts('2026-09-01T19:53'), 'status', 'Status changed to Wrong number', 'Nour Khaled'),
('LH27', sts('2026-08-16T21:28'), 'lead', 'Lead created · Instagram DM · Organic DM', 'System'),
('LH27', sts('2026-08-16T21:28'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH27', sts('2026-08-16T21:54'), 'call', 'Call · Answered', 'Sara Ali'),
('LH27', sts('2026-08-16T21:57'), 'status', 'Status changed to Booked', 'Sara Ali'),
('LH28', sts('2026-09-21T15:12'), 'lead', 'Lead created · Google Ads · Search – sleeve Cairo', 'System'),
('LH28', sts('2026-09-21T15:12'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH28', sts('2026-09-21T15:33'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH28', sts('2026-09-22T16:23'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH28', sts('2026-09-21T15:36'), 'status', 'Status changed to Booked', 'Omar Hassan'),
('LH29', sts('2026-10-05T16:11'), 'lead', 'Lead created · Google Ads · Search – sleeve Cairo', 'System'),
('LH29', sts('2026-10-05T16:11'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH29', sts('2026-10-05T16:32'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH29', sts('2026-10-05T16:35'), 'status', 'Status changed to Booked', 'Nour Khaled'),
('LH30', sts('2026-11-08T15:17'), 'lead', 'Lead created · Meta form · Gastric bypass – lead form', 'System'),
('LH30', sts('2026-11-08T15:17'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH30', sts('2026-11-08T15:24'), 'call', 'Call · Answered', 'Sara Ali'),
('LH30', sts('2026-11-08T15:27'), 'status', 'Status changed to Contacted', 'Sara Ali'),
('LH31', sts('2026-10-26T14:12'), 'lead', 'Lead created · Google Ads · Search – sleeve Cairo', 'System'),
('LH31', sts('2026-10-26T14:12'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH31', sts('2026-10-26T14:23'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH31', sts('2026-10-26T14:26'), 'status', 'Status changed to Thinking', 'Omar Hassan'),
('LH32', sts('2026-08-20T12:50'), 'lead', 'Lead created · WhatsApp · Click-to-WhatsApp', 'System');
insert into lead_events (lead_id, t, type, text, by_name) values
('LH32', sts('2026-08-20T12:50'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH32', sts('2026-08-20T17:39'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH32', sts('2026-08-21T16:17'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH32', sts('2026-08-20T17:42'), 'status', 'Status changed to Interested', 'Nour Khaled'),
('LH33', sts('2026-08-14T15:31'), 'lead', 'Lead created · Google Ads · Search – bypass price', 'System'),
('LH33', sts('2026-08-14T15:31'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH33', sts('2026-08-14T17:32'), 'call', 'Call · Answered', 'Sara Ali'),
('LH33', sts('2026-08-15T07:28'), 'call', 'Call · Answered', 'Sara Ali'),
('LH33', sts('2026-08-14T17:35'), 'status', 'Status changed to Contacted', 'Sara Ali'),
('LH34', sts('2026-10-30T13:35'), 'lead', 'Lead created · Google Ads · Search – sleeve Cairo', 'System'),
('LH34', sts('2026-10-30T13:35'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH34', sts('2026-10-30T13:39'), 'call', 'Call · No answer', 'Omar Hassan'),
('LH34', sts('2026-10-30T20:46'), 'call', 'Call · No answer', 'Omar Hassan'),
('LH34', sts('2026-10-30T13:42'), 'status', 'Status changed to No answer', 'Omar Hassan'),
('LH35', sts('2026-11-01T10:27'), 'lead', 'Lead created · WhatsApp · Click-to-WhatsApp', 'System'),
('LH35', sts('2026-11-01T10:27'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH35', sts('2026-11-01T22:28'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH35', sts('2026-11-01T22:31'), 'status', 'Status changed to Thinking', 'Nour Khaled'),
('LH36', sts('2026-10-21T17:43'), 'lead', 'Lead created · Google Ads · Search – sleeve Cairo', 'System'),
('LH36', sts('2026-10-21T17:43'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH36', sts('2026-10-21T18:34'), 'call', 'Call · Answered', 'Sara Ali'),
('LH36', sts('2026-10-21T18:37'), 'status', 'Status changed to Booked', 'Sara Ali'),
('LH37', sts('2026-10-17T11:02'), 'lead', 'Lead created · Instagram DM · Organic DM', 'System'),
('LH37', sts('2026-10-17T11:02'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH37', sts('2026-10-17T11:13'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH37', sts('2026-10-17T11:16'), 'status', 'Status changed to Not interested', 'Omar Hassan'),
('LH38', sts('2026-08-18T14:43'), 'lead', 'Lead created · WhatsApp · Click-to-WhatsApp', 'System'),
('LH38', sts('2026-08-18T14:43'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH38', sts('2026-08-18T14:54'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH38', sts('2026-08-18T14:57'), 'status', 'Status changed to Not interested', 'Nour Khaled'),
('LH39', sts('2026-08-05T12:43'), 'lead', 'Lead created · Instagram DM · Organic DM', 'System'),
('LH39', sts('2026-08-05T12:43'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH39', sts('2026-08-05T12:46'), 'call', 'Call · Wrong number', 'Sara Ali'),
('LH39', sts('2026-08-06T06:44'), 'call', 'Call · No answer', 'Sara Ali'),
('LH39', sts('2026-08-05T12:49'), 'status', 'Status changed to Wrong number', 'Sara Ali'),
('LH40', sts('2026-10-22T21:37'), 'lead', 'Lead created · Meta form · Weight-loss balloon – reels', 'System'),
('LH40', sts('2026-10-22T21:37'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH40', sts('2026-10-22T23:03'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH40', sts('2026-10-23T06:18'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH40', sts('2026-10-22T23:06'), 'status', 'Status changed to Thinking', 'Omar Hassan'),
('LH41', sts('2026-08-21T21:58'), 'lead', 'Lead created · Walk-in · Walk-in', 'System'),
('LH41', sts('2026-08-21T21:58'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH41', sts('2026-08-21T23:35'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH41', sts('2026-08-21T23:38'), 'status', 'Status changed to Thinking', 'Nour Khaled'),
('LH42', sts('2026-11-14T14:42'), 'lead', 'Lead created · Google Ads · Search – sleeve Cairo', 'System'),
('LH42', sts('2026-11-14T14:42'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH42', sts('2026-11-14T14:49'), 'call', 'Call · Answered', 'Sara Ali'),
('LH42', sts('2026-11-15T16:26'), 'call', 'Call · Answered', 'Sara Ali'),
('LH42', sts('2026-11-14T14:52'), 'status', 'Status changed to Not interested', 'Sara Ali'),
('LH43', sts('2026-11-01T16:02'), 'lead', 'Lead created · Phone call · Hotline', 'System'),
('LH43', sts('2026-11-01T16:02'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH43', sts('2026-11-01T16:13'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH43', sts('2026-11-01T16:16'), 'status', 'Status changed to Interested', 'Omar Hassan'),
('LH44', sts('2026-11-06T10:46'), 'lead', 'Lead created · Meta form · Weight-loss balloon – reels', 'System'),
('LH44', sts('2026-11-06T10:46'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH44', sts('2026-11-06T12:23'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH44', sts('2026-11-06T12:26'), 'status', 'Status changed to Booked', 'Nour Khaled'),
('LH45', sts('2026-09-03T17:35'), 'lead', 'Lead created · Meta form · Sleeve – Cairo – Nov', 'System'),
('LH45', sts('2026-09-03T17:35'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH45', sts('2026-09-03T18:01'), 'call', 'Call · Answered', 'Sara Ali'),
('LH45', sts('2026-09-04T02:56'), 'call', 'Call · Answered', 'Sara Ali'),
('LH45', sts('2026-09-03T18:04'), 'status', 'Status changed to Thinking', 'Sara Ali'),
('LH46', sts('2026-08-07T16:39'), 'lead', 'Lead created · Google Ads · Search – sleeve Cairo', 'System'),
('LH46', sts('2026-08-07T16:39'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH46', sts('2026-08-07T17:23'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH46', sts('2026-08-07T17:26'), 'status', 'Status changed to Thinking', 'Omar Hassan'),
('LH47', sts('2026-08-13T20:29'), 'lead', 'Lead created · Google Ads · Search – bypass price', 'System'),
('LH47', sts('2026-08-13T20:29'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH47', sts('2026-08-13T20:40'), 'call', 'Call · Wrong number', 'Nour Khaled'),
('LH47', sts('2026-08-14T20:48'), 'call', 'Call · No answer', 'Nour Khaled'),
('LH47', sts('2026-08-13T20:43'), 'status', 'Status changed to Wrong number', 'Nour Khaled'),
('LH48', sts('2026-10-29T09:25'), 'lead', 'Lead created · Meta form · Sleeve – Cairo – Nov', 'System'),
('LH48', sts('2026-10-29T09:25'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH48', sts('2026-10-29T11:26'), 'call', 'Call · Answered', 'Sara Ali'),
('LH48', sts('2026-10-29T11:29'), 'status', 'Status changed to Booked', 'Sara Ali'),
('LH49', sts('2026-08-07T13:06'), 'lead', 'Lead created · Meta form · Free consultation – IG', 'System'),
('LH49', sts('2026-08-07T13:06'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH49', sts('2026-08-07T13:17'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH49', sts('2026-08-07T13:20'), 'status', 'Status changed to Not interested', 'Omar Hassan'),
('LH50', sts('2026-10-01T18:53'), 'lead', 'Lead created · Meta form · Gastric bypass – lead form', 'System'),
('LH50', sts('2026-10-01T18:53'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH50', sts('2026-10-01T18:56'), 'call', 'Call · No answer', 'Nour Khaled'),
('LH50', sts('2026-10-02T02:48'), 'call', 'Call · No answer', 'Nour Khaled'),
('LH50', sts('2026-10-01T18:59'), 'status', 'Status changed to No answer', 'Nour Khaled'),
('LH51', sts('2026-08-14T13:54'), 'lead', 'Lead created · Google Ads · Search – sleeve Cairo', 'System'),
('LH51', sts('2026-08-14T13:54'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH51', sts('2026-08-14T19:55'), 'call', 'Call · Answered', 'Sara Ali'),
('LH51', sts('2026-08-15T14:37'), 'call', 'Call · Answered', 'Sara Ali'),
('LH51', sts('2026-08-14T19:58'), 'status', 'Status changed to Booked', 'Sara Ali'),
('LH52', sts('2026-08-09T20:43'), 'lead', 'Lead created · Instagram DM · Organic DM', 'System'),
('LH52', sts('2026-08-09T20:43'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH52', sts('2026-08-09T21:04'), 'call', 'Call · Wrong number', 'Omar Hassan'),
('LH52', sts('2026-08-10T08:07'), 'call', 'Call · No answer', 'Omar Hassan'),
('LH52', sts('2026-08-09T21:07'), 'status', 'Status changed to Wrong number', 'Omar Hassan'),
('LH53', sts('2026-09-21T18:04'), 'lead', 'Lead created · Referral · Patient referral', 'System'),
('LH53', sts('2026-09-21T18:04'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH53', sts('2026-09-21T18:07'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH53', sts('2026-09-22T20:26'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH53', sts('2026-09-21T18:10'), 'status', 'Status changed to Not interested', 'Nour Khaled'),
('LH54', sts('2026-10-03T10:48'), 'lead', 'Lead created · Referral · Patient referral', 'System'),
('LH54', sts('2026-10-03T10:48'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH54', sts('2026-10-03T10:55'), 'call', 'Call · No answer', 'Sara Ali'),
('LH54', sts('2026-10-04T06:22'), 'call', 'Call · No answer', 'Sara Ali'),
('LH54', sts('2026-10-03T10:58'), 'status', 'Status changed to No answer', 'Sara Ali'),
('LH55', sts('2026-08-04T09:14'), 'lead', 'Lead created · Meta form · Free consultation – IG', 'System'),
('LH55', sts('2026-08-04T09:14'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH55', sts('2026-08-04T12:39'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH55', sts('2026-08-04T12:42'), 'status', 'Status changed to Not interested', 'Omar Hassan'),
('LH56', sts('2026-09-14T17:05'), 'lead', 'Lead created · Meta form · Weight-loss balloon – reels', 'System'),
('LH56', sts('2026-09-14T17:05'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH56', sts('2026-09-14T17:08'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH56', sts('2026-09-15T18:45'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH56', sts('2026-09-14T17:11'), 'status', 'Status changed to Booked', 'Nour Khaled'),
('LH57', sts('2026-09-14T18:40'), 'lead', 'Lead created · Instagram DM · Organic DM', 'System'),
('LH57', sts('2026-09-14T18:40'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH57', sts('2026-09-14T19:06'), 'call', 'Call · Answered', 'Sara Ali'),
('LH57', sts('2026-09-15T22:36'), 'call', 'Call · Answered', 'Sara Ali'),
('LH57', sts('2026-09-14T19:09'), 'status', 'Status changed to Not interested', 'Sara Ali'),
('LH58', sts('2026-11-20T09:46'), 'lead', 'Lead created · WhatsApp · Click-to-WhatsApp', 'System'),
('LH58', sts('2026-11-20T09:46'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH58', sts('2026-11-20T19:59'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH58', sts('2026-11-20T20:02'), 'status', 'Status changed to Interested', 'Omar Hassan'),
('LH59', sts('2026-11-15T16:38'), 'lead', 'Lead created · Meta form · Sleeve – Cairo – Nov', 'System'),
('LH59', sts('2026-11-15T16:38'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH59', sts('2026-11-15T16:49'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH59', sts('2026-11-16T09:06'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH59', sts('2026-11-15T16:52'), 'status', 'Status changed to Not interested', 'Nour Khaled'),
('LH60', sts('2026-10-20T18:25'), 'lead', 'Lead created · Referral · Patient referral', 'System'),
('LH60', sts('2026-10-20T18:25'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH60', sts('2026-10-21T00:26'), 'call', 'Call · Answered', 'Sara Ali'),
('LH60', sts('2026-10-21T00:29'), 'status', 'Status changed to Thinking', 'Sara Ali'),
('LH61', sts('2026-10-21T19:59'), 'lead', 'Lead created · Meta form · Free consultation – IG', 'System'),
('LH61', sts('2026-10-21T19:59'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH61', sts('2026-10-21T20:10'), 'call', 'Call · No answer', 'Omar Hassan'),
('LH61', sts('2026-10-22T16:32'), 'call', 'Call · No answer', 'Omar Hassan'),
('LH61', sts('2026-10-21T20:13'), 'status', 'Status changed to No answer', 'Omar Hassan'),
('LH62', sts('2026-08-20T09:02'), 'lead', 'Lead created · Facebook DM · Page inbox', 'System'),
('LH62', sts('2026-08-20T09:02'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH62', sts('2026-08-20T09:13'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH62', sts('2026-08-20T09:16'), 'status', 'Status changed to Booked', 'Nour Khaled'),
('LH63', sts('2026-11-15T17:35'), 'lead', 'Lead created · Meta form · Free consultation – IG', 'System'),
('LH63', sts('2026-11-15T17:35'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH63', sts('2026-11-15T18:26'), 'call', 'Call · Wrong number', 'Sara Ali'),
('LH63', sts('2026-11-16T16:54'), 'call', 'Call · No answer', 'Sara Ali'),
('LH63', sts('2026-11-15T18:29'), 'status', 'Status changed to Wrong number', 'Sara Ali'),
('LH64', sts('2026-10-01T14:47'), 'lead', 'Lead created · Meta form · Gastric bypass – lead form', 'System'),
('LH64', sts('2026-10-01T14:47'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH64', sts('2026-10-01T14:51'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH64', sts('2026-10-01T14:54'), 'status', 'Status changed to Booked', 'Omar Hassan'),
('LH65', sts('2026-08-03T19:10'), 'lead', 'Lead created · Google Ads · Search – bypass price', 'System'),
('LH65', sts('2026-08-03T19:10'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH65', sts('2026-08-03T19:13'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH65', sts('2026-08-04T11:11'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH65', sts('2026-08-03T19:16'), 'status', 'Status changed to Thinking', 'Nour Khaled'),
('LH66', sts('2026-08-08T21:51'), 'lead', 'Lead created · Google Ads · Search – sleeve Cairo', 'System'),
('LH66', sts('2026-08-08T21:51'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH66', sts('2026-08-08T23:52'), 'call', 'Call · Answered', 'Sara Ali'),
('LH66', sts('2026-08-08T23:55'), 'status', 'Status changed to Not interested', 'Sara Ali'),
('LH67', sts('2026-11-21T12:06'), 'lead', 'Lead created · Meta form · Free consultation – IG', 'System'),
('LH67', sts('2026-11-21T12:06'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH67', sts('2026-11-21T12:10'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH67', sts('2026-11-21T12:13'), 'status', 'Status changed to Not interested', 'Omar Hassan'),
('LH68', sts('2026-10-04T11:49'), 'lead', 'Lead created · Meta form · Free consultation – IG', 'System'),
('LH68', sts('2026-10-04T11:49'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH68', sts('2026-10-04T12:10'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH68', sts('2026-10-04T12:13'), 'status', 'Status changed to Not interested', 'Nour Khaled'),
('LH69', sts('2026-08-29T20:37'), 'lead', 'Lead created · Meta form · Gastric bypass – lead form', 'System'),
('LH69', sts('2026-08-29T20:37'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH69', sts('2026-08-29T20:40'), 'call', 'Call · Answered', 'Sara Ali'),
('LH69', sts('2026-08-29T20:43'), 'status', 'Status changed to Interested', 'Sara Ali'),
('LH70', sts('2026-10-25T14:57'), 'lead', 'Lead created · Facebook DM · Page inbox', 'System'),
('LH70', sts('2026-10-25T14:57'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH70', sts('2026-10-25T15:08'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH70', sts('2026-10-25T15:11'), 'status', 'Status changed to Thinking', 'Omar Hassan'),
('LH71', sts('2026-10-10T18:53'), 'lead', 'Lead created · Google Ads · Search – bypass price', 'System'),
('LH71', sts('2026-10-10T18:53'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH71', sts('2026-10-10T19:34'), 'call', 'Call · Wrong number', 'Nour Khaled'),
('LH71', sts('2026-10-11T14:56'), 'call', 'Call · No answer', 'Nour Khaled'),
('LH71', sts('2026-10-10T19:37'), 'status', 'Status changed to Wrong number', 'Nour Khaled'),
('LH72', sts('2026-09-13T20:47'), 'lead', 'Lead created · Instagram DM · Organic DM', 'System'),
('LH72', sts('2026-09-13T20:47'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH72', sts('2026-09-13T20:54'), 'call', 'Call · Wrong number', 'Sara Ali'),
('LH72', sts('2026-09-14T08:46'), 'call', 'Call · No answer', 'Sara Ali'),
('LH72', sts('2026-09-13T20:57'), 'status', 'Status changed to Wrong number', 'Sara Ali'),
('LH73', sts('2026-08-10T17:30'), 'lead', 'Lead created · Meta form · Weight-loss balloon – reels', 'System'),
('LH73', sts('2026-08-10T17:30'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH73', sts('2026-08-10T17:34'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH73', sts('2026-08-10T17:37'), 'status', 'Status changed to Booked', 'Omar Hassan'),
('LH74', sts('2026-09-04T18:56'), 'lead', 'Lead created · Meta form · Sleeve – Cairo – Nov', 'System'),
('LH74', sts('2026-09-04T18:56'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH74', sts('2026-09-04T19:37'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH74', sts('2026-09-06T00:04'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH74', sts('2026-09-04T19:40'), 'status', 'Status changed to Booked', 'Nour Khaled'),
('LH75', sts('2026-11-22T09:44'), 'lead', 'Lead created · Facebook DM · Page inbox', 'System'),
('LH75', sts('2026-11-22T09:44'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH75', sts('2026-11-22T09:47'), 'call', 'Call · Answered', 'Sara Ali'),
('LH75', sts('2026-11-22T09:50'), 'status', 'Status changed to Thinking', 'Sara Ali'),
('LH76', sts('2026-08-28T09:31'), 'lead', 'Lead created · Facebook DM · Page inbox', 'System'),
('LH76', sts('2026-08-28T09:31'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH76', sts('2026-08-28T09:52'), 'call', 'Call · No answer', 'Omar Hassan');
insert into lead_events (lead_id, t, type, text, by_name) values
('LH76', sts('2026-08-28T20:22'), 'call', 'Call · No answer', 'Omar Hassan'),
('LH76', sts('2026-08-28T09:55'), 'status', 'Status changed to No answer', 'Omar Hassan'),
('LH77', sts('2026-10-19T13:02'), 'lead', 'Lead created · Google Ads · Search – sleeve Cairo', 'System'),
('LH77', sts('2026-10-19T13:02'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH77', sts('2026-10-19T13:13'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH77', sts('2026-10-19T13:16'), 'status', 'Status changed to Thinking', 'Nour Khaled'),
('LH78', sts('2026-09-20T16:56'), 'lead', 'Lead created · Instagram DM · Organic DM', 'System'),
('LH78', sts('2026-09-20T16:56'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH78', sts('2026-09-20T17:09'), 'call', 'Call · Answered', 'Sara Ali'),
('LH78', sts('2026-09-20T17:12'), 'status', 'Status changed to Booked', 'Sara Ali'),
('LH79', sts('2026-08-16T17:17'), 'lead', 'Lead created · Meta form · Sleeve – Cairo – Nov', 'System'),
('LH79', sts('2026-08-16T17:17'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH79', sts('2026-08-16T17:21'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH79', sts('2026-08-16T17:24'), 'status', 'Status changed to Not interested', 'Omar Hassan'),
('LH80', sts('2026-11-07T19:24'), 'lead', 'Lead created · Meta form · Free consultation – IG', 'System'),
('LH80', sts('2026-11-07T19:24'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH80', sts('2026-11-07T21:01'), 'call', 'Call · No answer', 'Nour Khaled'),
('LH80', sts('2026-11-08T22:52'), 'call', 'Call · No answer', 'Nour Khaled'),
('LH80', sts('2026-11-07T21:04'), 'status', 'Status changed to No answer', 'Nour Khaled'),
('LH81', sts('2026-09-07T12:55'), 'lead', 'Lead created · Meta form · Weight-loss balloon – reels', 'System'),
('LH81', sts('2026-09-07T12:55'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH81', sts('2026-09-07T13:21'), 'call', 'Call · Answered', 'Sara Ali'),
('LH81', sts('2026-09-07T13:24'), 'status', 'Status changed to Not interested', 'Sara Ali'),
('LH82', sts('2026-11-22T10:37'), 'lead', 'Lead created · Google Ads · Search – sleeve Cairo', 'System'),
('LH82', sts('2026-11-22T10:37'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH82', sts('2026-11-22T14:02'), 'call', 'Call · Wrong number', 'Omar Hassan'),
('LH82', sts('2026-11-22T23:22'), 'call', 'Call · No answer', 'Omar Hassan'),
('LH82', sts('2026-11-22T14:05'), 'status', 'Status changed to Wrong number', 'Omar Hassan'),
('LH83', sts('2026-09-07T20:55'), 'lead', 'Lead created · Meta form · Free consultation – IG', 'System'),
('LH83', sts('2026-09-07T20:55'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH83', sts('2026-09-07T21:01'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH83', sts('2026-09-07T21:04'), 'status', 'Status changed to Booked', 'Nour Khaled'),
('LH84', sts('2026-11-09T09:07'), 'lead', 'Lead created · Google Ads · Search – sleeve Cairo', 'System'),
('LH84', sts('2026-11-09T09:07'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH84', sts('2026-11-09T11:08'), 'call', 'Call · Answered', 'Sara Ali'),
('LH84', sts('2026-11-09T11:11'), 'status', 'Status changed to Not interested', 'Sara Ali'),
('LH85', sts('2026-08-14T09:41'), 'lead', 'Lead created · Meta form · Free consultation – IG', 'System'),
('LH85', sts('2026-08-14T09:41'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH85', sts('2026-08-14T09:52'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH85', sts('2026-08-14T09:55'), 'status', 'Status changed to Not interested', 'Omar Hassan'),
('LH86', sts('2026-11-06T14:10'), 'lead', 'Lead created · Google Ads · Search – sleeve Cairo', 'System'),
('LH86', sts('2026-11-06T14:10'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH86', sts('2026-11-06T14:31'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH86', sts('2026-11-07T11:50'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH86', sts('2026-11-06T14:34'), 'status', 'Status changed to Thinking', 'Nour Khaled'),
('LH87', sts('2026-08-30T19:54'), 'lead', 'Lead created · WhatsApp · Click-to-WhatsApp', 'System'),
('LH87', sts('2026-08-30T19:54'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH87', sts('2026-08-30T20:07'), 'call', 'Call · Answered', 'Sara Ali'),
('LH87', sts('2026-08-31T18:32'), 'call', 'Call · Answered', 'Sara Ali'),
('LH87', sts('2026-08-30T20:10'), 'status', 'Status changed to Not interested', 'Sara Ali'),
('LH88', sts('2026-09-02T14:26'), 'lead', 'Lead created · Instagram DM · Organic DM', 'System'),
('LH88', sts('2026-09-02T14:26'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH88', sts('2026-09-02T17:51'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH88', sts('2026-09-02T17:54'), 'status', 'Status changed to Not interested', 'Omar Hassan'),
('LH89', sts('2026-11-19T15:31'), 'lead', 'Lead created · Phone call · Hotline', 'System'),
('LH89', sts('2026-11-19T15:31'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH89', sts('2026-11-19T15:37'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH89', sts('2026-11-19T15:40'), 'status', 'Status changed to Booked', 'Nour Khaled'),
('LH90', sts('2026-10-24T20:24'), 'lead', 'Lead created · Google Ads · Search – sleeve Cairo', 'System'),
('LH90', sts('2026-10-24T20:24'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH90', sts('2026-10-24T20:27'), 'call', 'Call · Answered', 'Sara Ali'),
('LH90', sts('2026-10-25T08:05'), 'call', 'Call · Answered', 'Sara Ali'),
('LH90', sts('2026-10-24T20:30'), 'status', 'Status changed to Booked', 'Sara Ali'),
('LH91', sts('2026-11-22T18:47'), 'lead', 'Lead created · Meta form · Gastric bypass – lead form', 'System'),
('LH91', sts('2026-11-22T18:47'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH91', sts('2026-11-22T19:08'), 'call', 'Call · No answer', 'Omar Hassan'),
('LH91', sts('2026-11-23T03:24'), 'call', 'Call · No answer', 'Omar Hassan'),
('LH91', sts('2026-11-22T19:11'), 'status', 'Status changed to No answer', 'Omar Hassan'),
('LH92', sts('2026-10-13T18:45'), 'lead', 'Lead created · Referral · Patient referral', 'System'),
('LH92', sts('2026-10-13T18:45'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH92', sts('2026-10-13T18:51'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH92', sts('2026-10-14T17:34'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH92', sts('2026-10-13T18:54'), 'status', 'Status changed to Thinking', 'Nour Khaled'),
('LH93', sts('2026-11-14T13:08'), 'lead', 'Lead created · Meta form · Sleeve – Cairo – Nov', 'System'),
('LH93', sts('2026-11-14T13:08'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH93', sts('2026-11-14T13:59'), 'call', 'Call · Answered', 'Sara Ali'),
('LH93', sts('2026-11-15T10:05'), 'call', 'Call · Answered', 'Sara Ali'),
('LH93', sts('2026-11-14T14:02'), 'status', 'Status changed to Interested', 'Sara Ali'),
('LH94', sts('2026-08-29T13:08'), 'lead', 'Lead created · Google Ads · Search – sleeve Cairo', 'System'),
('LH94', sts('2026-08-29T13:08'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH94', sts('2026-08-29T13:29'), 'call', 'Call · No answer', 'Omar Hassan'),
('LH94', sts('2026-08-29T23:15'), 'call', 'Call · No answer', 'Omar Hassan'),
('LH94', sts('2026-08-29T13:32'), 'status', 'Status changed to No answer', 'Omar Hassan'),
('LH95', sts('2026-10-09T10:21'), 'lead', 'Lead created · Referral · Patient referral', 'System'),
('LH95', sts('2026-10-09T10:21'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH95', sts('2026-10-09T11:02'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH95', sts('2026-10-09T11:05'), 'status', 'Status changed to Thinking', 'Nour Khaled'),
('LH96', sts('2026-09-19T12:17'), 'lead', 'Lead created · Phone call · Hotline', 'System'),
('LH96', sts('2026-09-19T12:17'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH96', sts('2026-09-20T03:18'), 'call', 'Call · Answered', 'Sara Ali'),
('LH96', sts('2026-09-20T18:52'), 'call', 'Call · Answered', 'Sara Ali'),
('LH96', sts('2026-09-20T03:21'), 'status', 'Status changed to Not interested', 'Sara Ali'),
('LH97', sts('2026-11-13T11:16'), 'lead', 'Lead created · Meta form · Free consultation – IG', 'System'),
('LH97', sts('2026-11-13T11:16'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH97', sts('2026-11-13T12:42'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH97', sts('2026-11-13T12:45'), 'status', 'Status changed to Not interested', 'Omar Hassan'),
('LH98', sts('2026-08-04T11:10'), 'lead', 'Lead created · WhatsApp · Click-to-WhatsApp', 'System'),
('LH98', sts('2026-08-04T11:10'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH98', sts('2026-08-04T11:31'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH98', sts('2026-08-04T11:34'), 'status', 'Status changed to Not interested', 'Nour Khaled'),
('LH99', sts('2026-11-22T15:09'), 'lead', 'Lead created · Meta form · Weight-loss balloon – reels', 'System'),
('LH99', sts('2026-11-22T15:09'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH99', sts('2026-11-22T21:10'), 'call', 'Call · Answered', 'Sara Ali'),
('LH99', sts('2026-11-22T21:13'), 'status', 'Status changed to Contacted', 'Sara Ali'),
('LH100', sts('2026-09-29T13:07'), 'lead', 'Lead created · Meta form · Sleeve – Cairo – Nov', 'System'),
('LH100', sts('2026-09-29T13:07'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH100', sts('2026-09-29T13:51'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH100', sts('2026-09-29T13:54'), 'status', 'Status changed to Interested', 'Omar Hassan'),
('LH101', sts('2026-10-11T17:47'), 'lead', 'Lead created · Meta form · Free consultation – IG', 'System'),
('LH101', sts('2026-10-11T17:47'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH101', sts('2026-10-12T05:48'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH101', sts('2026-10-12T05:51'), 'status', 'Status changed to Not interested', 'Nour Khaled'),
('LH102', sts('2026-08-12T19:15'), 'lead', 'Lead created · Meta form · Gastric bypass – lead form', 'System'),
('LH102', sts('2026-08-12T19:15'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH102', sts('2026-08-13T01:16'), 'call', 'Call · No answer', 'Sara Ali'),
('LH102', sts('2026-08-14T02:17'), 'call', 'Call · No answer', 'Sara Ali'),
('LH102', sts('2026-08-13T01:19'), 'status', 'Status changed to No answer', 'Sara Ali'),
('LH103', sts('2026-10-16T10:29'), 'lead', 'Lead created · Meta form · Free consultation – IG', 'System'),
('LH103', sts('2026-10-16T10:29'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH103', sts('2026-10-16T10:33'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH103', sts('2026-10-16T10:36'), 'status', 'Status changed to Booked', 'Omar Hassan'),
('LH104', sts('2026-10-17T21:26'), 'lead', 'Lead created · Meta form · Weight-loss balloon – reels', 'System'),
('LH104', sts('2026-10-17T21:26'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH104', sts('2026-10-17T21:47'), 'call', 'Call · Wrong number', 'Nour Khaled'),
('LH104', sts('2026-10-18T16:16'), 'call', 'Call · No answer', 'Nour Khaled'),
('LH104', sts('2026-10-17T21:50'), 'status', 'Status changed to Wrong number', 'Nour Khaled'),
('LH105', sts('2026-09-25T19:26'), 'lead', 'Lead created · Meta form · Free consultation – IG', 'System'),
('LH105', sts('2026-09-25T19:26'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH105', sts('2026-09-25T19:29'), 'call', 'Call · Answered', 'Sara Ali'),
('LH105', sts('2026-09-25T19:32'), 'status', 'Status changed to Not interested', 'Sara Ali'),
('LH106', sts('2026-09-16T14:46'), 'lead', 'Lead created · Walk-in · Walk-in', 'System'),
('LH106', sts('2026-09-16T14:46'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH106', sts('2026-09-16T14:50'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH106', sts('2026-09-16T14:53'), 'status', 'Status changed to Not interested', 'Omar Hassan'),
('LH107', sts('2026-11-16T13:14'), 'lead', 'Lead created · Facebook DM · Page inbox', 'System'),
('LH107', sts('2026-11-16T13:14'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH107', sts('2026-11-16T13:25'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH107', sts('2026-11-16T13:28'), 'status', 'Status changed to Contacted', 'Nour Khaled'),
('LH108', sts('2026-10-09T19:19'), 'lead', 'Lead created · Google Ads · Search – bypass price', 'System'),
('LH108', sts('2026-10-09T19:19'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH108', sts('2026-10-10T10:20'), 'call', 'Call · Answered', 'Sara Ali'),
('LH108', sts('2026-10-10T10:23'), 'status', 'Status changed to Not interested', 'Sara Ali'),
('LH109', sts('2026-08-18T15:15'), 'lead', 'Lead created · Google Ads · Search – sleeve Cairo', 'System'),
('LH109', sts('2026-08-18T15:15'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH109', sts('2026-08-18T15:19'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH109', sts('2026-08-18T15:22'), 'status', 'Status changed to Booked', 'Omar Hassan'),
('LH110', sts('2026-11-20T21:39'), 'lead', 'Lead created · Referral · Patient referral', 'System'),
('LH110', sts('2026-11-20T21:39'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH110', sts('2026-11-20T23:16'), 'call', 'Call · No answer', 'Nour Khaled'),
('LH110', sts('2026-11-21T16:08'), 'call', 'Call · No answer', 'Nour Khaled'),
('LH110', sts('2026-11-20T23:19'), 'status', 'Status changed to No answer', 'Nour Khaled'),
('LH111', sts('2026-11-05T09:56'), 'lead', 'Lead created · Google Ads · Search – bypass price', 'System'),
('LH111', sts('2026-11-05T09:56'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH111', sts('2026-11-05T10:03'), 'call', 'Call · Answered', 'Sara Ali'),
('LH111', sts('2026-11-05T10:06'), 'status', 'Status changed to Not interested', 'Sara Ali'),
('LH112', sts('2026-11-07T11:27'), 'lead', 'Lead created · Meta form · Free consultation – IG', 'System'),
('LH112', sts('2026-11-07T11:27'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH112', sts('2026-11-07T12:11'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH112', sts('2026-11-07T12:14'), 'status', 'Status changed to Thinking', 'Omar Hassan'),
('LH113', sts('2026-10-09T21:38'), 'lead', 'Lead created · Meta form · Free consultation – IG', 'System'),
('LH113', sts('2026-10-09T21:38'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH113', sts('2026-10-09T22:19'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH113', sts('2026-10-10T18:02'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH113', sts('2026-10-09T22:22'), 'status', 'Status changed to Thinking', 'Nour Khaled'),
('LH114', sts('2026-11-22T11:36'), 'lead', 'Lead created · Facebook DM · Page inbox', 'System'),
('LH114', sts('2026-11-22T11:36'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH114', sts('2026-11-22T12:02'), 'call', 'Call · Answered', 'Sara Ali'),
('LH114', sts('2026-11-22T12:05'), 'status', 'Status changed to Booked', 'Sara Ali'),
('LH115', sts('2026-10-15T10:09'), 'lead', 'Lead created · Meta form · Gastric bypass – lead form', 'System'),
('LH115', sts('2026-10-15T10:09'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH115', sts('2026-10-15T10:53'), 'call', 'Call · Wrong number', 'Omar Hassan'),
('LH115', sts('2026-10-16T05:26'), 'call', 'Call · No answer', 'Omar Hassan'),
('LH115', sts('2026-10-15T10:56'), 'status', 'Status changed to Wrong number', 'Omar Hassan'),
('LH116', sts('2026-10-08T20:39'), 'lead', 'Lead created · Google Ads · Search – bypass price', 'System'),
('LH116', sts('2026-10-08T20:39'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH116', sts('2026-10-08T20:45'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH116', sts('2026-10-08T20:48'), 'status', 'Status changed to Contacted', 'Nour Khaled'),
('LH117', sts('2026-10-25T09:15'), 'lead', 'Lead created · Referral · Patient referral', 'System'),
('LH117', sts('2026-10-25T09:15'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH117', sts('2026-10-25T11:16'), 'call', 'Call · Answered', 'Sara Ali'),
('LH117', sts('2026-10-25T11:19'), 'status', 'Status changed to Not interested', 'Sara Ali'),
('LH118', sts('2026-10-10T11:45'), 'lead', 'Lead created · Meta form · Sleeve – Cairo – Nov', 'System'),
('LH118', sts('2026-10-10T11:45'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH118', sts('2026-10-10T11:56'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH118', sts('2026-10-11T02:06'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH118', sts('2026-10-10T11:59'), 'status', 'Status changed to Not interested', 'Omar Hassan'),
('LH119', sts('2026-08-30T20:46'), 'lead', 'Lead created · Meta form · Free consultation – IG', 'System'),
('LH119', sts('2026-08-30T20:46'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH119', sts('2026-08-30T21:07'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH119', sts('2026-08-30T21:10'), 'status', 'Status changed to Contacted', 'Nour Khaled'),
('LH120', sts('2026-09-29T11:09'), 'lead', 'Lead created · Instagram DM · Organic DM', 'System'),
('LH120', sts('2026-09-29T11:09'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH120', sts('2026-09-29T11:12'), 'call', 'Call · Answered', 'Sara Ali'),
('LH120', sts('2026-09-29T11:15'), 'status', 'Status changed to Not interested', 'Sara Ali'),
('LH121', sts('2026-08-03T12:26'), 'lead', 'Lead created · Meta form · Weight-loss balloon – reels', 'System'),
('LH121', sts('2026-08-03T12:26'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH121', sts('2026-08-03T12:47'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH121', sts('2026-08-03T20:39'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH121', sts('2026-08-03T12:50'), 'status', 'Status changed to Interested', 'Omar Hassan'),
('LH122', sts('2026-08-08T09:39'), 'lead', 'Lead created · Phone call · Hotline', 'System');
insert into lead_events (lead_id, t, type, text, by_name) values
('LH122', sts('2026-08-08T09:39'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH122', sts('2026-08-08T11:16'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH122', sts('2026-08-08T11:19'), 'status', 'Status changed to Not interested', 'Nour Khaled'),
('LH123', sts('2026-08-06T20:15'), 'lead', 'Lead created · Meta form · Gastric bypass – lead form', 'System'),
('LH123', sts('2026-08-06T20:15'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH123', sts('2026-08-06T20:18'), 'call', 'Call · Answered', 'Sara Ali'),
('LH123', sts('2026-08-07T22:24'), 'call', 'Call · Answered', 'Sara Ali'),
('LH123', sts('2026-08-06T20:21'), 'status', 'Status changed to Not interested', 'Sara Ali'),
('LH124', sts('2026-08-27T21:31'), 'lead', 'Lead created · Meta form · Sleeve – Cairo – Nov', 'System'),
('LH124', sts('2026-08-27T21:31'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH124', sts('2026-08-27T21:42'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH124', sts('2026-08-27T21:45'), 'status', 'Status changed to Booked', 'Omar Hassan'),
('LH125', sts('2026-08-13T12:10'), 'lead', 'Lead created · Google Ads · Search – sleeve Cairo', 'System'),
('LH125', sts('2026-08-13T12:10'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH125', sts('2026-08-13T12:31'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH125', sts('2026-08-14T04:28'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH125', sts('2026-08-13T12:34'), 'status', 'Status changed to Booked', 'Nour Khaled'),
('LH126', sts('2026-11-15T16:32'), 'lead', 'Lead created · Meta form · Weight-loss balloon – reels', 'System'),
('LH126', sts('2026-11-15T16:32'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH126', sts('2026-11-15T16:39'), 'call', 'Call · Answered', 'Sara Ali'),
('LH126', sts('2026-11-16T18:03'), 'call', 'Call · Answered', 'Sara Ali'),
('LH126', sts('2026-11-15T16:42'), 'status', 'Status changed to Not interested', 'Sara Ali'),
('LH127', sts('2026-09-15T18:00'), 'lead', 'Lead created · Facebook DM · Page inbox', 'System'),
('LH127', sts('2026-09-15T18:00'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH127', sts('2026-09-15T18:11'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH127', sts('2026-09-15T18:14'), 'status', 'Status changed to Thinking', 'Omar Hassan'),
('LH128', sts('2026-08-19T13:19'), 'lead', 'Lead created · WhatsApp · Click-to-WhatsApp', 'System'),
('LH128', sts('2026-08-19T13:19'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH128', sts('2026-08-19T13:25'), 'call', 'Call · No answer', 'Nour Khaled'),
('LH128', sts('2026-08-20T06:45'), 'call', 'Call · No answer', 'Nour Khaled'),
('LH128', sts('2026-08-19T13:28'), 'status', 'Status changed to No answer', 'Nour Khaled'),
('LH129', sts('2026-09-05T18:41'), 'lead', 'Lead created · Google Ads · Search – sleeve Cairo', 'System'),
('LH129', sts('2026-09-05T18:41'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH129', sts('2026-09-05T18:44'), 'call', 'Call · Answered', 'Sara Ali'),
('LH129', sts('2026-09-05T18:47'), 'status', 'Status changed to Booked', 'Sara Ali'),
('LH130', sts('2026-11-22T21:28'), 'lead', 'Lead created · WhatsApp · Click-to-WhatsApp', 'System'),
('LH130', sts('2026-11-22T21:28'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH130', sts('2026-11-23T00:53'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH130', sts('2026-11-23T20:11'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH130', sts('2026-11-23T00:56'), 'status', 'Status changed to Booked', 'Omar Hassan'),
('LH131', sts('2026-09-27T17:03'), 'lead', 'Lead created · Meta form · Gastric bypass – lead form', 'System'),
('LH131', sts('2026-09-27T17:03'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH131', sts('2026-09-27T17:24'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH131', sts('2026-09-27T17:27'), 'status', 'Status changed to Not interested', 'Nour Khaled'),
('LH132', sts('2026-10-06T09:12'), 'lead', 'Lead created · Meta form · Gastric bypass – lead form', 'System'),
('LH132', sts('2026-10-06T09:12'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH132', sts('2026-10-06T10:03'), 'call', 'Call · Answered', 'Sara Ali'),
('LH132', sts('2026-10-06T22:32'), 'call', 'Call · Answered', 'Sara Ali'),
('LH132', sts('2026-10-06T10:06'), 'status', 'Status changed to Contacted', 'Sara Ali'),
('LH133', sts('2026-11-15T12:05'), 'lead', 'Lead created · Meta form · Sleeve – Cairo – Nov', 'System'),
('LH133', sts('2026-11-15T12:05'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH133', sts('2026-11-15T12:16'), 'call', 'Call · No answer', 'Omar Hassan'),
('LH133', sts('2026-11-16T12:29'), 'call', 'Call · No answer', 'Omar Hassan'),
('LH133', sts('2026-11-15T12:19'), 'status', 'Status changed to No answer', 'Omar Hassan'),
('LH134', sts('2026-10-10T10:51'), 'lead', 'Lead created · Phone call · Hotline', 'System'),
('LH134', sts('2026-10-10T10:51'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH134', sts('2026-10-10T15:40'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH134', sts('2026-10-10T15:43'), 'status', 'Status changed to Booked', 'Nour Khaled'),
('LH135', sts('2026-10-13T10:19'), 'lead', 'Lead created · Meta form · Weight-loss balloon – reels', 'System'),
('LH135', sts('2026-10-13T10:19'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH135', sts('2026-10-13T10:45'), 'call', 'Call · Answered', 'Sara Ali'),
('LH135', sts('2026-10-13T10:48'), 'status', 'Status changed to Contacted', 'Sara Ali'),
('LH136', sts('2026-08-06T15:32'), 'lead', 'Lead created · Meta form · Sleeve – Cairo – Nov', 'System'),
('LH136', sts('2026-08-06T15:32'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH136', sts('2026-08-06T15:43'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH136', sts('2026-08-07T20:15'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH136', sts('2026-08-06T15:46'), 'status', 'Status changed to Booked', 'Omar Hassan'),
('LH137', sts('2026-10-30T09:29'), 'lead', 'Lead created · Referral · Patient referral', 'System'),
('LH137', sts('2026-10-30T09:29'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH137', sts('2026-10-30T11:06'), 'call', 'Call · No answer', 'Nour Khaled'),
('LH137', sts('2026-10-30T18:11'), 'call', 'Call · No answer', 'Nour Khaled'),
('LH137', sts('2026-10-30T11:09'), 'status', 'Status changed to No answer', 'Nour Khaled'),
('LH138', sts('2026-09-14T11:04'), 'lead', 'Lead created · Instagram DM · Organic DM', 'System'),
('LH138', sts('2026-09-14T11:04'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH138', sts('2026-09-14T11:11'), 'call', 'Call · Answered', 'Sara Ali'),
('LH138', sts('2026-09-14T11:14'), 'status', 'Status changed to Thinking', 'Sara Ali'),
('LH139', sts('2026-09-25T09:14'), 'lead', 'Lead created · Google Ads · Search – sleeve Cairo', 'System'),
('LH139', sts('2026-09-25T09:14'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH139', sts('2026-09-25T09:25'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH139', sts('2026-09-25T09:28'), 'status', 'Status changed to Booked', 'Omar Hassan'),
('LH140', sts('2026-08-10T17:38'), 'lead', 'Lead created · Meta form · Gastric bypass – lead form', 'System'),
('LH140', sts('2026-08-10T17:38'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH140', sts('2026-08-10T17:59'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH140', sts('2026-08-11T13:51'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH140', sts('2026-08-10T18:02'), 'status', 'Status changed to Interested', 'Nour Khaled'),
('LH141', sts('2026-10-20T10:02'), 'lead', 'Lead created · Meta form · Free consultation – IG', 'System'),
('LH141', sts('2026-10-20T10:02'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH141', sts('2026-10-20T12:03'), 'call', 'Call · Answered', 'Sara Ali'),
('LH141', sts('2026-10-20T12:06'), 'status', 'Status changed to Not interested', 'Sara Ali'),
('LH142', sts('2026-10-31T09:25'), 'lead', 'Lead created · Facebook DM · Page inbox', 'System'),
('LH142', sts('2026-10-31T09:25'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH142', sts('2026-10-31T10:09'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH142', sts('2026-11-01T14:49'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH142', sts('2026-10-31T10:12'), 'status', 'Status changed to Booked', 'Omar Hassan'),
('LH143', sts('2026-11-08T15:58'), 'lead', 'Lead created · Meta form · Weight-loss balloon – reels', 'System'),
('LH143', sts('2026-11-08T15:58'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH143', sts('2026-11-08T16:39'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH143', sts('2026-11-08T16:42'), 'status', 'Status changed to Booked', 'Nour Khaled'),
('LH144', sts('2026-08-20T10:25'), 'lead', 'Lead created · Meta form · Free consultation – IG', 'System'),
('LH144', sts('2026-08-20T10:25'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH144', sts('2026-08-20T10:32'), 'call', 'Call · Answered', 'Sara Ali'),
('LH144', sts('2026-08-20T10:35'), 'status', 'Status changed to Contacted', 'Sara Ali'),
('LH145', sts('2026-09-27T14:46'), 'lead', 'Lead created · WhatsApp · Click-to-WhatsApp', 'System'),
('LH145', sts('2026-09-27T14:46'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH145', sts('2026-09-27T15:07'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH145', sts('2026-09-27T15:10'), 'status', 'Status changed to Booked', 'Omar Hassan'),
('LH146', sts('2026-08-22T13:02'), 'lead', 'Lead created · Meta form · Weight-loss balloon – reels', 'System'),
('LH146', sts('2026-08-22T13:02'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH146', sts('2026-08-22T13:43'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH146', sts('2026-08-22T13:46'), 'status', 'Status changed to Not interested', 'Nour Khaled'),
('LH147', sts('2026-10-21T16:07'), 'lead', 'Lead created · Meta form · Gastric bypass – lead form', 'System'),
('LH147', sts('2026-10-21T16:07'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH147', sts('2026-10-21T16:10'), 'call', 'Call · Answered', 'Sara Ali'),
('LH147', sts('2026-10-21T16:13'), 'status', 'Status changed to Not interested', 'Sara Ali'),
('LH148', sts('2026-10-24T09:39'), 'lead', 'Lead created · Google Ads · Search – sleeve Cairo', 'System'),
('LH148', sts('2026-10-24T09:39'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH148', sts('2026-10-24T10:23'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH148', sts('2026-10-24T10:26'), 'status', 'Status changed to Not interested', 'Omar Hassan'),
('LH149', sts('2026-08-11T13:18'), 'lead', 'Lead created · Meta form · Free consultation – IG', 'System'),
('LH149', sts('2026-08-11T13:18'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH149', sts('2026-08-11T13:21'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH149', sts('2026-08-11T13:24'), 'status', 'Status changed to Booked', 'Nour Khaled'),
('LH150', sts('2026-10-22T14:56'), 'lead', 'Lead created · Google Ads · Search – bypass price', 'System'),
('LH150', sts('2026-10-22T14:56'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH150', sts('2026-10-22T15:47'), 'call', 'Call · Answered', 'Sara Ali'),
('LH150', sts('2026-10-22T15:50'), 'status', 'Status changed to Interested', 'Sara Ali'),
('LH151', sts('2026-08-18T11:15'), 'lead', 'Lead created · Instagram DM · Organic DM', 'System'),
('LH151', sts('2026-08-18T11:15'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH151', sts('2026-08-18T12:41'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH151', sts('2026-08-18T12:44'), 'status', 'Status changed to Booked', 'Omar Hassan'),
('LH152', sts('2026-11-10T18:57'), 'lead', 'Lead created · WhatsApp · Click-to-WhatsApp', 'System'),
('LH152', sts('2026-11-10T18:57'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH152', sts('2026-11-10T19:03'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH152', sts('2026-11-10T19:06'), 'status', 'Status changed to Booked', 'Nour Khaled'),
('LH153', sts('2026-11-22T10:08'), 'lead', 'Lead created · Walk-in · Walk-in', 'System'),
('LH153', sts('2026-11-22T10:08'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH153', sts('2026-11-22T10:34'), 'call', 'Call · Answered', 'Sara Ali'),
('LH153', sts('2026-11-22T10:37'), 'status', 'Status changed to Not interested', 'Sara Ali'),
('LH154', sts('2026-10-24T14:17'), 'lead', 'Lead created · Google Ads · Search – bypass price', 'System'),
('LH154', sts('2026-10-24T14:17'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH154', sts('2026-10-24T14:38'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH154', sts('2026-10-24T14:41'), 'status', 'Status changed to Booked', 'Omar Hassan'),
('LH155', sts('2026-09-08T17:38'), 'lead', 'Lead created · Referral · Patient referral', 'System'),
('LH155', sts('2026-09-08T17:38'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH155', sts('2026-09-08T17:49'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH155', sts('2026-09-08T17:52'), 'status', 'Status changed to Thinking', 'Nour Khaled'),
('LH156', sts('2026-08-30T12:15'), 'lead', 'Lead created · WhatsApp · Click-to-WhatsApp', 'System'),
('LH156', sts('2026-08-30T12:15'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH156', sts('2026-08-30T12:22'), 'call', 'Call · Answered', 'Sara Ali'),
('LH156', sts('2026-08-30T12:25'), 'status', 'Status changed to Booked', 'Sara Ali'),
('LH157', sts('2026-10-17T10:27'), 'lead', 'Lead created · Meta form · Weight-loss balloon – reels', 'System'),
('LH157', sts('2026-10-17T10:27'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH157', sts('2026-10-17T11:53'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH157', sts('2026-10-17T11:56'), 'status', 'Status changed to Thinking', 'Omar Hassan'),
('LH158', sts('2026-09-18T21:29'), 'lead', 'Lead created · Facebook DM · Page inbox', 'System'),
('LH158', sts('2026-09-18T21:29'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH158', sts('2026-09-18T21:35'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH158', sts('2026-09-19T16:33'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH158', sts('2026-09-18T21:38'), 'status', 'Status changed to Booked', 'Nour Khaled'),
('LH159', sts('2026-10-23T13:39'), 'lead', 'Lead created · Meta form · Gastric bypass – lead form', 'System'),
('LH159', sts('2026-10-23T13:39'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH159', sts('2026-10-23T13:52'), 'call', 'Call · Answered', 'Sara Ali'),
('LH159', sts('2026-10-24T14:02'), 'call', 'Call · Answered', 'Sara Ali'),
('LH159', sts('2026-10-23T13:55'), 'status', 'Status changed to Not interested', 'Sara Ali'),
('LH160', sts('2026-08-30T21:26'), 'lead', 'Lead created · Walk-in · Walk-in', 'System'),
('LH160', sts('2026-08-30T21:26'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH160', sts('2026-08-30T21:37'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH160', sts('2026-08-31T15:00'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH160', sts('2026-08-30T21:40'), 'status', 'Status changed to Booked', 'Omar Hassan'),
('LH161', sts('2026-10-09T14:08'), 'lead', 'Lead created · Google Ads · Search – sleeve Cairo', 'System'),
('LH161', sts('2026-10-09T14:08'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH161', sts('2026-10-09T14:11'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH161', sts('2026-10-09T14:14'), 'status', 'Status changed to Contacted', 'Nour Khaled'),
('LH162', sts('2026-11-06T16:17'), 'lead', 'Lead created · Google Ads · Search – bypass price', 'System'),
('LH162', sts('2026-11-06T16:17'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH162', sts('2026-11-06T16:30'), 'call', 'Call · Answered', 'Sara Ali'),
('LH162', sts('2026-11-06T16:33'), 'status', 'Status changed to Interested', 'Sara Ali'),
('LH163', sts('2026-09-30T16:34'), 'lead', 'Lead created · Meta form · Weight-loss balloon – reels', 'System'),
('LH163', sts('2026-09-30T16:34'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH163', sts('2026-09-30T16:38'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH163', sts('2026-09-30T16:41'), 'status', 'Status changed to Not interested', 'Omar Hassan'),
('LH164', sts('2026-11-09T16:09'), 'lead', 'Lead created · Google Ads · Search – sleeve Cairo', 'System'),
('LH164', sts('2026-11-09T16:09'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH164', sts('2026-11-09T16:12'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH164', sts('2026-11-09T16:15'), 'status', 'Status changed to Interested', 'Nour Khaled'),
('LH165', sts('2026-10-05T09:03'), 'lead', 'Lead created · Google Ads · Search – sleeve Cairo', 'System'),
('LH165', sts('2026-10-05T09:03'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH165', sts('2026-10-05T09:10'), 'call', 'Call · Answered', 'Sara Ali'),
('LH165', sts('2026-10-05T09:13'), 'status', 'Status changed to Not interested', 'Sara Ali'),
('LH166', sts('2026-08-10T18:30'), 'lead', 'Lead created · Google Ads · Search – sleeve Cairo', 'System'),
('LH166', sts('2026-08-10T18:30'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH166', sts('2026-08-10T19:56'), 'call', 'Call · Answered', 'Omar Hassan'),
('LH166', sts('2026-08-10T19:59'), 'status', 'Status changed to Interested', 'Omar Hassan'),
('LH167', sts('2026-08-06T10:27'), 'lead', 'Lead created · Meta form · Sleeve – Cairo – Nov', 'System'),
('LH167', sts('2026-08-06T10:27'), 'assign', 'Auto-assigned to Nour Khaled', 'System'),
('LH167', sts('2026-08-06T10:33'), 'call', 'Call · Answered', 'Nour Khaled'),
('LH167', sts('2026-08-06T10:36'), 'status', 'Status changed to Not interested', 'Nour Khaled'),
('LH168', sts('2026-10-27T10:45'), 'lead', 'Lead created · Google Ads · Search – sleeve Cairo', 'System'),
('LH168', sts('2026-10-27T10:45'), 'assign', 'Auto-assigned to Sara Ali', 'System'),
('LH168', sts('2026-10-27T10:48'), 'call', 'Call · Answered', 'Sara Ali');
insert into lead_events (lead_id, t, type, text, by_name) values
('LH168', sts('2026-10-28T09:42'), 'call', 'Call · Answered', 'Sara Ali'),
('LH168', sts('2026-10-27T10:51'), 'status', 'Status changed to Not interested', 'Sara Ali'),
('LH169', sts('2026-09-03T17:02'), 'lead', 'Lead created · Walk-in · Walk-in', 'System'),
('LH169', sts('2026-09-03T17:02'), 'assign', 'Auto-assigned to Omar Hassan', 'System'),
('LH169', sts('2026-09-04T03:15'), 'call', 'Call · Wrong number', 'Omar Hassan'),
('LH169', sts('2026-09-04T23:51'), 'call', 'Call · No answer', 'Omar Hassan'),
('LH169', sts('2026-09-04T03:18'), 'status', 'Status changed to Wrong number', 'Omar Hassan'),
('LQ0', sts('2026-11-28T13:37'), 'lead', 'Lead created from Meta form', 'System'),
('LQ1', sts('2026-11-28T13:31'), 'lead', 'Lead created from Google Ads', 'System'),
('LQ1', sts('2026-11-28T13:31'), 'assign', 'Auto-assigned (round-robin)', 'System'),
('LQ2', sts('2026-11-28T13:23'), 'lead', 'Lead created from Meta form', 'System'),
('LQ2', sts('2026-11-28T13:23'), 'assign', 'Auto-assigned (round-robin)', 'System'),
('LQ3', sts('2026-11-28T13:14'), 'lead', 'Lead created from Instagram DM', 'System'),
('LQ4', sts('2026-11-28T12:59'), 'lead', 'Lead created from WhatsApp', 'System'),
('LQ4', sts('2026-11-28T12:59'), 'assign', 'Auto-assigned (round-robin)', 'System'),
('LQ5', sts('2026-11-28T12:42'), 'lead', 'Lead created from Meta form', 'System'),
('LQ5', sts('2026-11-28T12:42'), 'assign', 'Auto-assigned (round-robin)', 'System'),
('LQ6', sts('2026-11-28T12:25'), 'lead', 'Lead created from Google Ads', 'System'),
('LQ7', sts('2026-11-28T11:50'), 'lead', 'Lead created from Facebook DM', 'System'),
('LQ7', sts('2026-11-28T11:50'), 'assign', 'Auto-assigned (round-robin)', 'System'),
('LD0', sts('2026-11-27T07:40'), 'lead', 'Lead created from Instagram DM', 'System'),
('LD1', sts('2026-11-27T06:10'), 'lead', 'Lead created from WhatsApp', 'System'),
('LS0', sts('2026-11-12T13:40'), 'lead', 'Lead created', 'System'),
('LS1', sts('2026-11-09T13:40'), 'lead', 'Lead created', 'System'),
('LS2', sts('2026-11-06T13:40'), 'lead', 'Lead created', 'System'),
('LS3', sts('2026-11-03T13:40'), 'lead', 'Lead created', 'System'),
('LS4', sts('2026-10-31T13:40'), 'lead', 'Lead created', 'System'),
('LS5', sts('2026-10-28T14:40'), 'lead', 'Lead created', 'System');
insert into lead_calls (id, lead_id, t, outcome, duration_sec, comment, by_name) values
('L1-C1', 'L1', sts('2026-11-28T10:15'), 'Answered', 120, 'Asked about sleeve price and recovery time', null),
('L2-C2', 'L2', sts('2026-11-28T11:15'), 'Answered', 143, 'Wants to book after talking to family', null),
('L3-C3', 'L3', sts('2026-11-27T12:15'), 'Answered', 166, 'Interested, prefers evening slots', null),
('L4-C4', 'L4', sts('2026-11-26T13:15'), 'Answered', 189, 'Not ready, will think about it', null),
('L6-C6', 'L6', sts('2026-11-24T15:15'), 'No answer', 0, null, null),
('L7-C7', 'L7', sts('2026-11-23T16:15'), 'Answered', 258, 'Interested, prefers evening slots', null),
('L8-C8', 'L8', sts('2026-11-22T17:15'), 'Answered', 281, 'Not ready, will think about it', null),
('L9-C9', 'L9', sts('2026-11-21T10:15'), 'Answered', 304, 'Asked about sleeve price and recovery time', null),
('L10-C10', 'L10', sts('2026-11-20T11:15'), 'Answered', 327, 'Wants to book after talking to family', null),
('L11-C11', 'L11', sts('2026-11-19T12:15'), 'Answered', 350, 'Interested, prefers evening slots', null),
('L13-C13', 'L13', sts('2026-11-18T14:15'), 'Answered', 396, 'Asked about sleeve price and recovery time', null),
('L14-C14', 'L14', sts('2026-11-17T15:15'), 'Wrong number', 0, null, null),
('L16-C16', 'L16', sts('2026-11-15T17:15'), 'Answered', 465, 'Not ready, will think about it', null),
('LH0-CH0', 'LH0', sts('2026-10-01T17:42'), 'Answered', 456, null, null),
('LH0-CH0b', 'LH0', sts('2026-10-02T15:02'), 'Answered', 209, null, null),
('LH1-CH1', 'LH1', sts('2026-09-21T16:54'), 'Answered', 310, null, null),
('LH2-CH2', 'LH2', sts('2026-11-13T11:20'), 'Answered', 275, null, null),
('LH3-CH3', 'LH3', sts('2026-09-19T16:54'), 'Answered', 165, null, null),
('LH4-CH4', 'LH4', sts('2026-08-11T20:47'), 'Answered', 205, null, null),
('LH5-CH5', 'LH5', sts('2026-09-12T20:56'), 'Answered', 127, null, null),
('LH6-CH6', 'LH6', sts('2026-09-16T19:06'), 'Answered', 239, null, null),
('LH6-CH6b', 'LH6', sts('2026-09-17T18:34'), 'Answered', 44, null, null),
('LH7-CH7', 'LH7', sts('2026-09-21T14:41'), 'No answer', 0, null, null),
('LH7-CH7b', 'LH7', sts('2026-09-22T04:13'), 'No answer', 0, null, null),
('LH8-CH8', 'LH8', sts('2026-10-26T20:12'), 'Answered', 224, null, null),
('LH9-CH9', 'LH9', sts('2026-08-04T16:57'), 'Answered', 107, null, null),
('LH9-CH9b', 'LH9', sts('2026-08-05T08:03'), 'Answered', 74, null, null),
('LH10-CH10', 'LH10', sts('2026-09-05T14:03'), 'Answered', 377, null, null),
('LH10-CH10b', 'LH10', sts('2026-09-06T02:47'), 'Answered', 198, null, null),
('LH11-CH11', 'LH11', sts('2026-10-13T17:39'), 'Answered', 298, null, null),
('LH12-CH12', 'LH12', sts('2026-08-18T14:54'), 'Answered', 175, null, null),
('LH13-CH13', 'LH13', sts('2026-08-14T11:32'), 'No answer', 0, null, null),
('LH13-CH13b', 'LH13', sts('2026-08-15T03:54'), 'No answer', 0, null, null),
('LH14-CH14', 'LH14', sts('2026-08-30T18:25'), 'Answered', 267, null, null),
('LH15-CH15', 'LH15', sts('2026-10-29T12:18'), 'Answered', 115, null, null),
('LH16-CH16', 'LH16', sts('2026-09-11T13:51'), 'Answered', 157, null, null),
('LH17-CH17', 'LH17', sts('2026-10-10T16:36'), 'Answered', 368, null, null),
('LH18-CH18', 'LH18', sts('2026-10-13T15:31'), 'Wrong number', 0, null, null),
('LH18-CH18b', 'LH18', sts('2026-10-13T22:57'), 'No answer', 0, null, null),
('LH19-CH19', 'LH19', sts('2026-08-22T18:19'), 'Answered', 393, null, null),
('LH20-CH20', 'LH20', sts('2026-09-29T16:02'), 'Answered', 389, null, null),
('LH21-CH21', 'LH21', sts('2026-09-02T16:00'), 'Answered', 216, null, null),
('LH21-CH21b', 'LH21', sts('2026-09-03T15:00'), 'Answered', 184, null, null),
('LH22-CH22', 'LH22', sts('2026-09-17T12:12'), 'Answered', 186, null, null),
('LH23-CH23', 'LH23', sts('2026-08-25T14:55'), 'No answer', 0, null, null),
('LH23-CH23b', 'LH23', sts('2026-08-26T08:10'), 'No answer', 0, null, null),
('LH24-CH24', 'LH24', sts('2026-11-03T11:49'), 'Answered', 240, null, null),
('LH25-CH25', 'LH25', sts('2026-11-01T12:27'), 'Answered', 285, null, null),
('LH26-CH26', 'LH26', sts('2026-09-01T19:50'), 'Wrong number', 0, null, null),
('LH26-CH26b', 'LH26', sts('2026-09-02T21:32'), 'No answer', 0, null, null),
('LH27-CH27', 'LH27', sts('2026-08-16T21:54'), 'Answered', 192, null, null),
('LH28-CH28', 'LH28', sts('2026-09-21T15:33'), 'Answered', 355, null, null),
('LH28-CH28b', 'LH28', sts('2026-09-22T16:23'), 'Answered', 80, null, null),
('LH29-CH29', 'LH29', sts('2026-10-05T16:32'), 'Answered', 164, null, null),
('LH30-CH30', 'LH30', sts('2026-11-08T15:24'), 'Answered', 174, null, null),
('LH31-CH31', 'LH31', sts('2026-10-26T14:23'), 'Answered', 61, null, null),
('LH32-CH32', 'LH32', sts('2026-08-20T17:39'), 'Answered', 283, null, null),
('LH32-CH32b', 'LH32', sts('2026-08-21T16:17'), 'Answered', 138, null, null),
('LH33-CH33', 'LH33', sts('2026-08-14T17:32'), 'Answered', 450, null, null),
('LH33-CH33b', 'LH33', sts('2026-08-15T07:28'), 'Answered', 45, null, null),
('LH34-CH34', 'LH34', sts('2026-10-30T13:39'), 'No answer', 0, null, null),
('LH34-CH34b', 'LH34', sts('2026-10-30T20:46'), 'No answer', 0, null, null),
('LH35-CH35', 'LH35', sts('2026-11-01T22:28'), 'Answered', 233, null, null),
('LH36-CH36', 'LH36', sts('2026-10-21T18:34'), 'Answered', 73, null, null),
('LH37-CH37', 'LH37', sts('2026-10-17T11:13'), 'Answered', 446, null, null),
('LH38-CH38', 'LH38', sts('2026-08-18T14:54'), 'Answered', 397, null, null),
('LH39-CH39', 'LH39', sts('2026-08-05T12:46'), 'Wrong number', 0, null, null),
('LH39-CH39b', 'LH39', sts('2026-08-06T06:44'), 'No answer', 0, null, null),
('LH40-CH40', 'LH40', sts('2026-10-22T23:03'), 'Answered', 476, null, null),
('LH40-CH40b', 'LH40', sts('2026-10-23T06:18'), 'Answered', 72, null, null),
('LH41-CH41', 'LH41', sts('2026-08-21T23:35'), 'Answered', 282, null, null),
('LH42-CH42', 'LH42', sts('2026-11-14T14:49'), 'Answered', 242, null, null),
('LH42-CH42b', 'LH42', sts('2026-11-15T16:26'), 'Answered', 167, null, null),
('LH43-CH43', 'LH43', sts('2026-11-01T16:13'), 'Answered', 396, null, null),
('LH44-CH44', 'LH44', sts('2026-11-06T12:23'), 'Answered', 217, null, null),
('LH45-CH45', 'LH45', sts('2026-09-03T18:01'), 'Answered', 339, null, null),
('LH45-CH45b', 'LH45', sts('2026-09-04T02:56'), 'Answered', 177, null, null),
('LH46-CH46', 'LH46', sts('2026-08-07T17:23'), 'Answered', 354, null, null),
('LH47-CH47', 'LH47', sts('2026-08-13T20:40'), 'Wrong number', 0, null, null),
('LH47-CH47b', 'LH47', sts('2026-08-14T20:48'), 'No answer', 0, null, null),
('LH48-CH48', 'LH48', sts('2026-10-29T11:26'), 'Answered', 475, null, null),
('LH49-CH49', 'LH49', sts('2026-08-07T13:17'), 'Answered', 303, null, null),
('LH50-CH50', 'LH50', sts('2026-10-01T18:56'), 'No answer', 0, null, null),
('LH50-CH50b', 'LH50', sts('2026-10-02T02:48'), 'No answer', 0, null, null),
('LH51-CH51', 'LH51', sts('2026-08-14T19:55'), 'Answered', 220, null, null),
('LH51-CH51b', 'LH51', sts('2026-08-15T14:37'), 'Answered', 50, null, null),
('LH52-CH52', 'LH52', sts('2026-08-09T21:04'), 'Wrong number', 0, null, null),
('LH52-CH52b', 'LH52', sts('2026-08-10T08:07'), 'No answer', 0, null, null),
('LH53-CH53', 'LH53', sts('2026-09-21T18:07'), 'Answered', 201, null, null),
('LH53-CH53b', 'LH53', sts('2026-09-22T20:26'), 'Answered', 43, null, null),
('LH54-CH54', 'LH54', sts('2026-10-03T10:55'), 'No answer', 0, null, null),
('LH54-CH54b', 'LH54', sts('2026-10-04T06:22'), 'No answer', 0, null, null),
('LH55-CH55', 'LH55', sts('2026-08-04T12:39'), 'Answered', 149, null, null),
('LH56-CH56', 'LH56', sts('2026-09-14T17:08'), 'Answered', 129, null, null),
('LH56-CH56b', 'LH56', sts('2026-09-15T18:45'), 'Answered', 134, null, null),
('LH57-CH57', 'LH57', sts('2026-09-14T19:06'), 'Answered', 408, null, null),
('LH57-CH57b', 'LH57', sts('2026-09-15T22:36'), 'Answered', 58, null, null),
('LH58-CH58', 'LH58', sts('2026-11-20T19:59'), 'Answered', 159, null, null),
('LH59-CH59', 'LH59', sts('2026-11-15T16:49'), 'Answered', 409, null, null),
('LH59-CH59b', 'LH59', sts('2026-11-16T09:06'), 'Answered', 143, null, null),
('LH60-CH60', 'LH60', sts('2026-10-21T00:26'), 'Answered', 418, null, null),
('LH61-CH61', 'LH61', sts('2026-10-21T20:10'), 'No answer', 0, null, null),
('LH61-CH61b', 'LH61', sts('2026-10-22T16:32'), 'No answer', 0, null, null),
('LH62-CH62', 'LH62', sts('2026-08-20T09:13'), 'Answered', 418, null, null),
('LH63-CH63', 'LH63', sts('2026-11-15T18:26'), 'Wrong number', 0, null, null),
('LH63-CH63b', 'LH63', sts('2026-11-16T16:54'), 'No answer', 0, null, null),
('LH64-CH64', 'LH64', sts('2026-10-01T14:51'), 'Answered', 415, null, null),
('LH65-CH65', 'LH65', sts('2026-08-03T19:13'), 'Answered', 181, null, null),
('LH65-CH65b', 'LH65', sts('2026-08-04T11:11'), 'Answered', 192, null, null),
('LH66-CH66', 'LH66', sts('2026-08-08T23:52'), 'Answered', 424, null, null),
('LH67-CH67', 'LH67', sts('2026-11-21T12:10'), 'Answered', 289, null, null),
('LH68-CH68', 'LH68', sts('2026-10-04T12:10'), 'Answered', 405, null, null),
('LH69-CH69', 'LH69', sts('2026-08-29T20:40'), 'Answered', 380, null, null),
('LH70-CH70', 'LH70', sts('2026-10-25T15:08'), 'Answered', 460, null, null),
('LH71-CH71', 'LH71', sts('2026-10-10T19:34'), 'Wrong number', 0, null, null),
('LH71-CH71b', 'LH71', sts('2026-10-11T14:56'), 'No answer', 0, null, null),
('LH72-CH72', 'LH72', sts('2026-09-13T20:54'), 'Wrong number', 0, null, null),
('LH72-CH72b', 'LH72', sts('2026-09-14T08:46'), 'No answer', 0, null, null),
('LH73-CH73', 'LH73', sts('2026-08-10T17:34'), 'Answered', 64, null, null),
('LH74-CH74', 'LH74', sts('2026-09-04T19:37'), 'Answered', 146, null, null),
('LH74-CH74b', 'LH74', sts('2026-09-06T00:04'), 'Answered', 86, null, null),
('LH75-CH75', 'LH75', sts('2026-11-22T09:47'), 'Answered', 347, null, null),
('LH76-CH76', 'LH76', sts('2026-08-28T09:52'), 'No answer', 0, null, null),
('LH76-CH76b', 'LH76', sts('2026-08-28T20:22'), 'No answer', 0, null, null),
('LH77-CH77', 'LH77', sts('2026-10-19T13:13'), 'Answered', 291, null, null),
('LH78-CH78', 'LH78', sts('2026-09-20T17:09'), 'Answered', 82, null, null),
('LH79-CH79', 'LH79', sts('2026-08-16T17:21'), 'Answered', 107, null, null),
('LH80-CH80', 'LH80', sts('2026-11-07T21:01'), 'No answer', 0, null, null),
('LH80-CH80b', 'LH80', sts('2026-11-08T22:52'), 'No answer', 0, null, null),
('LH81-CH81', 'LH81', sts('2026-09-07T13:21'), 'Answered', 380, null, null),
('LH82-CH82', 'LH82', sts('2026-11-22T14:02'), 'Wrong number', 0, null, null),
('LH82-CH82b', 'LH82', sts('2026-11-22T23:22'), 'No answer', 0, null, null),
('LH83-CH83', 'LH83', sts('2026-09-07T21:01'), 'Answered', 243, null, null),
('LH84-CH84', 'LH84', sts('2026-11-09T11:08'), 'Answered', 149, null, null),
('LH85-CH85', 'LH85', sts('2026-08-14T09:52'), 'Answered', 143, null, null),
('LH86-CH86', 'LH86', sts('2026-11-06T14:31'), 'Answered', 466, null, null),
('LH86-CH86b', 'LH86', sts('2026-11-07T11:50'), 'Answered', 196, null, null),
('LH87-CH87', 'LH87', sts('2026-08-30T20:07'), 'Answered', 233, null, null),
('LH87-CH87b', 'LH87', sts('2026-08-31T18:32'), 'Answered', 140, null, null),
('LH88-CH88', 'LH88', sts('2026-09-02T17:51'), 'Answered', 130, null, null),
('LH89-CH89', 'LH89', sts('2026-11-19T15:37'), 'Answered', 123, null, null),
('LH90-CH90', 'LH90', sts('2026-10-24T20:27'), 'Answered', 476, null, null),
('LH90-CH90b', 'LH90', sts('2026-10-25T08:05'), 'Answered', 107, null, null),
('LH91-CH91', 'LH91', sts('2026-11-22T19:08'), 'No answer', 0, null, null),
('LH91-CH91b', 'LH91', sts('2026-11-23T03:24'), 'No answer', 0, null, null),
('LH92-CH92', 'LH92', sts('2026-10-13T18:51'), 'Answered', 360, null, null),
('LH92-CH92b', 'LH92', sts('2026-10-14T17:34'), 'Answered', 93, null, null),
('LH93-CH93', 'LH93', sts('2026-11-14T13:59'), 'Answered', 142, null, null),
('LH93-CH93b', 'LH93', sts('2026-11-15T10:05'), 'Answered', 73, null, null),
('LH94-CH94', 'LH94', sts('2026-08-29T13:29'), 'No answer', 0, null, null),
('LH94-CH94b', 'LH94', sts('2026-08-29T23:15'), 'No answer', 0, null, null),
('LH95-CH95', 'LH95', sts('2026-10-09T11:02'), 'Answered', 236, null, null),
('LH96-CH96', 'LH96', sts('2026-09-20T03:18'), 'Answered', 228, null, null),
('LH96-CH96b', 'LH96', sts('2026-09-20T18:52'), 'Answered', 165, null, null),
('LH97-CH97', 'LH97', sts('2026-11-13T12:42'), 'Answered', 178, null, null),
('LH98-CH98', 'LH98', sts('2026-08-04T11:31'), 'Answered', 106, null, null),
('LH99-CH99', 'LH99', sts('2026-11-22T21:10'), 'Answered', 371, null, null),
('LH100-CH100', 'LH100', sts('2026-09-29T13:51'), 'Answered', 175, null, null),
('LH101-CH101', 'LH101', sts('2026-10-12T05:48'), 'Answered', 277, null, null),
('LH102-CH102', 'LH102', sts('2026-08-13T01:16'), 'No answer', 0, null, null),
('LH102-CH102b', 'LH102', sts('2026-08-14T02:17'), 'No answer', 0, null, null),
('LH103-CH103', 'LH103', sts('2026-10-16T10:33'), 'Answered', 103, null, null),
('LH104-CH104', 'LH104', sts('2026-10-17T21:47'), 'Wrong number', 0, null, null),
('LH104-CH104b', 'LH104', sts('2026-10-18T16:16'), 'No answer', 0, null, null),
('LH105-CH105', 'LH105', sts('2026-09-25T19:29'), 'Answered', 136, null, null),
('LH106-CH106', 'LH106', sts('2026-09-16T14:50'), 'Answered', 163, null, null),
('LH107-CH107', 'LH107', sts('2026-11-16T13:25'), 'Answered', 302, null, null),
('LH108-CH108', 'LH108', sts('2026-10-10T10:20'), 'Answered', 359, null, null),
('LH109-CH109', 'LH109', sts('2026-08-18T15:19'), 'Answered', 440, null, null),
('LH110-CH110', 'LH110', sts('2026-11-20T23:16'), 'No answer', 0, null, null),
('LH110-CH110b', 'LH110', sts('2026-11-21T16:08'), 'No answer', 0, null, null),
('LH111-CH111', 'LH111', sts('2026-11-05T10:03'), 'Answered', 418, null, null),
('LH112-CH112', 'LH112', sts('2026-11-07T12:11'), 'Answered', 101, null, null),
('LH113-CH113', 'LH113', sts('2026-10-09T22:19'), 'Answered', 138, null, null),
('LH113-CH113b', 'LH113', sts('2026-10-10T18:02'), 'Answered', 236, null, null),
('LH114-CH114', 'LH114', sts('2026-11-22T12:02'), 'Answered', 131, null, null),
('LH115-CH115', 'LH115', sts('2026-10-15T10:53'), 'Wrong number', 0, null, null),
('LH115-CH115b', 'LH115', sts('2026-10-16T05:26'), 'No answer', 0, null, null),
('LH116-CH116', 'LH116', sts('2026-10-08T20:45'), 'Answered', 289, null, null),
('LH117-CH117', 'LH117', sts('2026-10-25T11:16'), 'Answered', 109, null, null),
('LH118-CH118', 'LH118', sts('2026-10-10T11:56'), 'Answered', 365, null, null),
('LH118-CH118b', 'LH118', sts('2026-10-11T02:06'), 'Answered', 168, null, null),
('LH119-CH119', 'LH119', sts('2026-08-30T21:07'), 'Answered', 401, null, null),
('LH120-CH120', 'LH120', sts('2026-09-29T11:12'), 'Answered', 333, null, null),
('LH121-CH121', 'LH121', sts('2026-08-03T12:47'), 'Answered', 74, null, null),
('LH121-CH121b', 'LH121', sts('2026-08-03T20:39'), 'Answered', 55, null, null),
('LH122-CH122', 'LH122', sts('2026-08-08T11:16'), 'Answered', 150, null, null),
('LH123-CH123', 'LH123', sts('2026-08-06T20:18'), 'Answered', 426, null, null),
('LH123-CH123b', 'LH123', sts('2026-08-07T22:24'), 'Answered', 148, null, null),
('LH124-CH124', 'LH124', sts('2026-08-27T21:42'), 'Answered', 439, null, null),
('LH125-CH125', 'LH125', sts('2026-08-13T12:31'), 'Answered', 62, null, null),
('LH125-CH125b', 'LH125', sts('2026-08-14T04:28'), 'Answered', 236, null, null),
('LH126-CH126', 'LH126', sts('2026-11-15T16:39'), 'Answered', 320, null, null),
('LH126-CH126b', 'LH126', sts('2026-11-16T18:03'), 'Answered', 226, null, null),
('LH127-CH127', 'LH127', sts('2026-09-15T18:11'), 'Answered', 87, null, null),
('LH128-CH128', 'LH128', sts('2026-08-19T13:25'), 'No answer', 0, null, null),
('LH128-CH128b', 'LH128', sts('2026-08-20T06:45'), 'No answer', 0, null, null),
('LH129-CH129', 'LH129', sts('2026-09-05T18:44'), 'Answered', 209, null, null),
('LH130-CH130', 'LH130', sts('2026-11-23T00:53'), 'Answered', 345, null, null),
('LH130-CH130b', 'LH130', sts('2026-11-23T20:11'), 'Answered', 90, null, null);
insert into lead_calls (id, lead_id, t, outcome, duration_sec, comment, by_name) values
('LH131-CH131', 'LH131', sts('2026-09-27T17:24'), 'Answered', 385, null, null),
('LH132-CH132', 'LH132', sts('2026-10-06T10:03'), 'Answered', 330, null, null),
('LH132-CH132b', 'LH132', sts('2026-10-06T22:32'), 'Answered', 174, null, null),
('LH133-CH133', 'LH133', sts('2026-11-15T12:16'), 'No answer', 0, null, null),
('LH133-CH133b', 'LH133', sts('2026-11-16T12:29'), 'No answer', 0, null, null),
('LH134-CH134', 'LH134', sts('2026-10-10T15:40'), 'Answered', 145, null, null),
('LH135-CH135', 'LH135', sts('2026-10-13T10:45'), 'Answered', 440, null, null),
('LH136-CH136', 'LH136', sts('2026-08-06T15:43'), 'Answered', 142, null, null),
('LH136-CH136b', 'LH136', sts('2026-08-07T20:15'), 'Answered', 212, null, null),
('LH137-CH137', 'LH137', sts('2026-10-30T11:06'), 'No answer', 0, null, null),
('LH137-CH137b', 'LH137', sts('2026-10-30T18:11'), 'No answer', 0, null, null),
('LH138-CH138', 'LH138', sts('2026-09-14T11:11'), 'Answered', 221, null, null),
('LH139-CH139', 'LH139', sts('2026-09-25T09:25'), 'Answered', 168, null, null),
('LH140-CH140', 'LH140', sts('2026-08-10T17:59'), 'Answered', 163, null, null),
('LH140-CH140b', 'LH140', sts('2026-08-11T13:51'), 'Answered', 111, null, null),
('LH141-CH141', 'LH141', sts('2026-10-20T12:03'), 'Answered', 323, null, null),
('LH142-CH142', 'LH142', sts('2026-10-31T10:09'), 'Answered', 460, null, null),
('LH142-CH142b', 'LH142', sts('2026-11-01T14:49'), 'Answered', 66, null, null),
('LH143-CH143', 'LH143', sts('2026-11-08T16:39'), 'Answered', 321, null, null),
('LH144-CH144', 'LH144', sts('2026-08-20T10:32'), 'Answered', 294, null, null),
('LH145-CH145', 'LH145', sts('2026-09-27T15:07'), 'Answered', 261, null, null),
('LH146-CH146', 'LH146', sts('2026-08-22T13:43'), 'Answered', 147, null, null),
('LH147-CH147', 'LH147', sts('2026-10-21T16:10'), 'Answered', 218, null, null),
('LH148-CH148', 'LH148', sts('2026-10-24T10:23'), 'Answered', 401, null, null),
('LH149-CH149', 'LH149', sts('2026-08-11T13:21'), 'Answered', 309, null, null),
('LH150-CH150', 'LH150', sts('2026-10-22T15:47'), 'Answered', 243, null, null),
('LH151-CH151', 'LH151', sts('2026-08-18T12:41'), 'Answered', 331, null, null),
('LH152-CH152', 'LH152', sts('2026-11-10T19:03'), 'Answered', 384, null, null),
('LH153-CH153', 'LH153', sts('2026-11-22T10:34'), 'Answered', 189, null, null),
('LH154-CH154', 'LH154', sts('2026-10-24T14:38'), 'Answered', 136, null, null),
('LH155-CH155', 'LH155', sts('2026-09-08T17:49'), 'Answered', 192, null, null),
('LH156-CH156', 'LH156', sts('2026-08-30T12:22'), 'Answered', 197, null, null),
('LH157-CH157', 'LH157', sts('2026-10-17T11:53'), 'Answered', 343, null, null),
('LH158-CH158', 'LH158', sts('2026-09-18T21:35'), 'Answered', 227, null, null),
('LH158-CH158b', 'LH158', sts('2026-09-19T16:33'), 'Answered', 223, null, null),
('LH159-CH159', 'LH159', sts('2026-10-23T13:52'), 'Answered', 292, null, null),
('LH159-CH159b', 'LH159', sts('2026-10-24T14:02'), 'Answered', 104, null, null),
('LH160-CH160', 'LH160', sts('2026-08-30T21:37'), 'Answered', 98, null, null),
('LH160-CH160b', 'LH160', sts('2026-08-31T15:00'), 'Answered', 154, null, null),
('LH161-CH161', 'LH161', sts('2026-10-09T14:11'), 'Answered', 272, null, null),
('LH162-CH162', 'LH162', sts('2026-11-06T16:30'), 'Answered', 124, null, null),
('LH163-CH163', 'LH163', sts('2026-09-30T16:38'), 'Answered', 241, null, null),
('LH164-CH164', 'LH164', sts('2026-11-09T16:12'), 'Answered', 317, null, null),
('LH165-CH165', 'LH165', sts('2026-10-05T09:10'), 'Answered', 151, null, null),
('LH166-CH166', 'LH166', sts('2026-08-10T19:56'), 'Answered', 432, null, null),
('LH167-CH167', 'LH167', sts('2026-08-06T10:33'), 'Answered', 396, null, null),
('LH168-CH168', 'LH168', sts('2026-10-27T10:48'), 'Answered', 88, null, null),
('LH168-CH168b', 'LH168', sts('2026-10-28T09:42'), 'Answered', 221, null, null),
('LH169-CH169', 'LH169', sts('2026-09-04T03:15'), 'Wrong number', 0, null, null),
('LH169-CH169b', 'LH169', sts('2026-09-04T23:51'), 'No answer', 0, null, null),
('LS0-CS0', 'LS0', sts('2026-11-12T15:40'), 'Answered', 60, null, null),
('LS1-CS1', 'LS1', sts('2026-11-09T15:40'), 'No answer', 0, null, null),
('LS2-CS2', 'LS2', sts('2026-11-06T15:40'), 'Answered', 60, null, null),
('LS3-CS3', 'LS3', sts('2026-11-03T15:40'), 'No answer', 0, null, null),
('LS4-CS4', 'LS4', sts('2026-10-31T15:40'), 'Answered', 60, null, null),
('LS5-CS5', 'LS5', sts('2026-10-28T16:40'), 'Answered', 60, null, null);
insert into lead_callbacks (id, lead_id, agent_id, t, note, done) values
('SCDa10', 'L4', 'a1', sts('2026-11-28T10:30'), 'Call back: wants price for sleeve', false),
('SC5', 'L6', 'a3', sts('2026-11-29T11:00'), 'Call back after missed call', false),
('SCDa30', 'L6', 'a3', sts('2026-11-28T12:00'), 'Call back: wants price for sleeve', false),
('SCt6', 'L7', 'a1', sts('2026-11-28T16:30'), 'Follow-up call — talking to family', false),
('SCDa11', 'L7', 'a1', sts('2026-11-28T12:00'), 'Talk after checking with family', false),
('SCDa20', 'L8', 'a2', sts('2026-11-28T11:15'), 'Call back: wants price for sleeve', false),
('SC13', 'L14', 'a2', sts('2026-11-29T11:00'), 'Call back after missed call', false),
('SCDa12', 'L16', 'a1', sts('2026-11-28T14:45'), 'Send installment options, then call', false),
('SCDa13', 'LH6', 'a1', sts('2026-11-28T17:30'), 'Missed call yesterday, try again', false),
('SCDa21', 'LH7', 'a2', sts('2026-11-28T13:30'), 'Talk after checking with family', false),
('SCDa31', 'LH8', 'a3', sts('2026-11-28T14:45'), 'Talk after checking with family', false),
('SCDa14', 'LH9', 'a1', sts('2026-11-28T19:00'), 'Confirm she got the WhatsApp details', false),
('SCDa32', 'LH11', 'a3', sts('2026-11-28T17:30'), 'Send installment options, then call', false),
('SCDa22', 'LH13', 'a2', sts('2026-11-28T16:00'), 'Send installment options, then call', false),
('SCDa23', 'LH16', 'a2', sts('2026-11-28T18:15'), 'Missed call yesterday, try again', false),
('SCDa15', 'LH21', 'a1', sts('2026-11-28T10:30'), 'Asked to call after work', false),
('SCDa33', 'LH23', 'a3', sts('2026-11-28T19:00'), 'Missed call yesterday, try again', false),
('SCOa10', 'LH30', 'a1', sts('2026-11-27T13:30'), 'Callback from yesterday', false),
('SCDa24', 'LH31', 'a2', sts('2026-11-28T20:30'), 'Confirm she got the WhatsApp details', false),
('SCDa34', 'LH32', 'a3', sts('2026-11-28T10:30'), 'Confirm she got the WhatsApp details', false),
('SCDa25', 'LH34', 'a2', sts('2026-11-28T11:15'), 'Asked to call after work', false),
('SCDa35', 'LH35', 'a3', sts('2026-11-28T12:00'), 'Asked to call after work', false),
('SCOa20', 'LH40', 'a2', sts('2026-11-27T13:30'), 'Callback from yesterday', false),
('SCOa30', 'LH41', 'a3', sts('2026-11-27T13:30'), 'Callback from yesterday', false),
('SCOa21', 'LH43', 'a2', sts('2026-11-27T14:45'), 'Callback from yesterday', false),
('SCOa11', 'LH45', 'a1', sts('2026-11-27T14:45'), 'Callback from yesterday', false),
('SCFa20', 'LH46', 'a2', sts('2026-11-29T11:15'), 'Follow-up call', false),
('SCOa31', 'LH50', 'a3', sts('2026-11-27T14:45'), 'Callback from yesterday', false),
('SCFa10', 'LH54', 'a1', sts('2026-11-29T10:30'), 'Follow-up call', false),
('SCFa21', 'LH61', 'a2', sts('2026-11-30T12:00'), 'Follow-up call', false),
('SCFa30', 'LH65', 'a3', sts('2026-11-29T12:00'), 'Follow-up call', false),
('SCFa11', 'LH69', 'a1', sts('2026-11-30T11:15'), 'Follow-up call', false),
('SCFa22', 'LH70', 'a2', sts('2026-12-01T13:30'), 'Follow-up call', false),
('SCFa23', 'LH76', 'a2', sts('2026-11-29T14:45'), 'Follow-up call', false),
('SCFa31', 'LH77', 'a3', sts('2026-11-30T13:30'), 'Follow-up call', false),
('SCFa32', 'LH80', 'a3', sts('2026-12-01T14:45'), 'Follow-up call', false),
('SCFa33', 'LH86', 'a3', sts('2026-11-29T16:00'), 'Follow-up call', false),
('SCFa12', 'LH99', 'a1', sts('2026-12-01T12:00'), 'Follow-up call', false),
('SCFa13', 'LH102', 'a1', sts('2026-11-29T13:30'), 'Follow-up call', false);
insert into form_submissions (id, at, channel, status, data) values
('FS0', sts('2026-11-28T11:33'), 'Patient form link (WhatsApp)', 'new', '{"name": "Mostafa Kamal", "gender": "Female", "dob": "1994-06-05", "phone": "01523480538", "nationalId": "29406050105678", "occupation": "Engineer", "email": "", "address": "Mansoura", "marital": "Married", "children": "1", "height": "160", "weight": "104", "blood": "O+", "allergies": "None", "prevOps": "No", "ops": [], "chronicYN": "No", "chronic": "", "heard": ["Facebook"]}'::jsonb),
('FS1', sts('2026-11-28T11:22'), 'Patient form link (WhatsApp)', 'new', '{"name": "Reem Mostafa Hassan", "gender": "Female", "dob": "1991-04-12", "phone": "01098765432", "homePhone": "0227654321", "nationalId": "29104120102345", "occupation": "Teacher", "email": "reem.mostafa@gmail.com", "address": "Nasr City, Cairo", "marital": "Married", "children": "2", "height": "162", "weight": "118", "blood": "A+", "allergies": "None", "prevOps": "Yes", "ops": [["C-section", "2019"], ["Appendectomy", "2008"]], "chronicYN": "Yes", "chronic": "Hypertension · Concor 5 mg daily", "heard": ["Facebook", "Friend"], "source": "Website form", "sourceDetail": "Intake form link"}'::jsonb),
('FS2', sts('2026-11-28T10:05'), 'Website intake form', 'new', '{"name": "Karim Adel Fawzy", "gender": "Male", "dob": "1987-09-30", "phone": "01276543210", "nationalId": "28709300203456", "occupation": "Accountant", "email": "karim.fawzy@outlook.com", "address": "Sheikh Zayed, Giza", "marital": "Married", "children": "1", "height": "178", "weight": "146", "blood": "O+", "allergies": "Penicillin", "prevOps": "No", "ops": [], "chronicYN": "Yes", "chronic": "Type 2 diabetes · Metformin 1000 mg twice daily", "heard": ["Google search"], "source": "Website form", "sourceDetail": "doctorahmedelmasry.com"}'::jsonb),
('FS3', sts('2026-11-27T09:40'), 'Reception tablet', 'new', '{"name": "Salma Ibrahim Nour", "gender": "Female", "dob": "1999-01-22", "phone": "01511223344", "nationalId": "29901220104567", "occupation": "Pharmacist", "email": "salma.nour@yahoo.com", "address": "Maadi, Cairo", "marital": "Single", "children": "0", "height": "165", "weight": "104", "blood": "B+", "allergies": "None", "prevOps": "No", "ops": [], "chronicYN": "No", "chronic": "", "heard": ["Instagram", "TikTok"], "source": "Walk-in", "sourceDetail": "Reception tablet"}'::jsonb);
insert into booking_requests (id, name, phone, source, spec, doctor_id, pref_date, pref_time, note, status, created_at) values
('Q1', 'Rania Fathy', '01014587236', 'Website form', 'bar', 'd1', sd('2026-11-30'), 'Evening', 'Wants to know about the sleeve, BMI around 41', 'Pending', sts('2026-11-28T07:42')),
('Q2', 'Kareem Lotfy', '01224578963', 'WhatsApp', 'bar', null, sd('2026-11-29'), 'Morning', 'Previous band, asking about revision', 'Pending', sts('2026-11-27T22:15')),
('Q3', 'Tamer Saeed', '01288798561', 'Patient app', 'nut', 'd2', sd('2026-12-01'), 'Any', 'Next nutrition session', 'Pending', sts('2026-11-27T18:30')),
('Q4', 'Mahmoud Ezz', '01556987412', 'Instagram DM', 'endo', 'd1', sd('2026-12-03'), 'Morning', 'Interested in the balloon', 'Pending', sts('2026-11-28T09:05'));
insert into patients (id, file_no, name, phone, national_id, dob, gender, address, source, lead_id, doctor_id, medical, questionnaire, intake, created_at) values
('P1', '2026-0001', 'Mariam Adel', '01023456781', '29001011234567', sd('1980-01-10'), 'Female', 'Cairo', 'Meta · Sleeve – Cairo – Nov', 'L1', 'd1', '{"height": "165", "blood": "O+", "chronic": "Type 2 diabetes", "allergies": "None", "pastSurgeries": "C-section (2015)", "meds": "Metformin"}'::jsonb, '{"done": true, "smoker": "No", "diabetes": "Type 2", "bp": "Normal", "sleepApnea": "Yes", "tried": "Diets, gym", "goal": "Reach 75 kg", "notes": "Knee pain"}'::jsonb, '{"name": "Mariam Adel", "gender": "Female", "dob": "1980-01-10", "phone": "01023456781", "homePhone": "", "nationalId": "29001011234567", "occupation": "Teacher", "email": "", "address": "Cairo", "marital": "Married", "children": "0", "fileNo": "2026-0001", "fileDate": "2026-09-29", "doctorId": "d1", "height": "165", "weight": "118", "blood": "O+", "allergies": "None", "prevOps": "Yes", "ops": [["C-section (2015)", ""]], "chronicYN": "Yes", "chronic": "Type 2 diabetes · Metformin", "heard": ["Facebook"], "source": "Meta form", "sourceDetail": "Sleeve – Cairo – Nov"}'::jsonb, sd('2026-09-29')),
('P2', '2026-0002', 'Ahmed Samy', '01123464700', '29001011235580', sd('1982-02-11'), 'Male', 'Giza', 'Meta · Gastric bypass – lead form', 'L2', 'd3', '{"height": "178", "blood": "A+", "chronic": "Hypertension", "allergies": "Penicillin", "pastSurgeries": "None", "meds": "Concor 5mg"}'::jsonb, '{"done": true, "smoker": "Yes", "diabetes": "No", "bp": "High", "sleepApnea": "No", "tried": "Keto", "goal": "Lose 30 kg", "notes": ""}'::jsonb, '{"name": "Ahmed Samy", "gender": "Male", "dob": "1982-02-11", "phone": "01123464700", "homePhone": "", "nationalId": "29001011235580", "occupation": "Engineer", "email": "", "address": "Giza", "marital": "Single", "children": "1", "fileNo": "2026-0002", "fileDate": "2026-10-30", "doctorId": "d3", "height": "178", "weight": "131", "blood": "A+", "allergies": "Penicillin", "prevOps": "No", "ops": [], "chronicYN": "Yes", "chronic": "Hypertension · Concor 5mg", "heard": ["Google search"], "source": "Meta form", "sourceDetail": "Gastric bypass – lead form"}'::jsonb, sd('2026-10-30')),
('P3', '2026-0003', 'Nada Hossam', '01223472619', '29001011236593', sd('1984-03-12'), 'Female', 'Alexandria', 'Meta · Free consultation – IG', 'L3', 'd1', '{"height": "169", "blood": "B+", "chronic": "Type 2 diabetes", "allergies": "None", "pastSurgeries": "C-section", "meds": ""}'::jsonb, '{"done": true, "smoker": "No", "diabetes": "Yes", "bp": "Normal", "sleepApnea": "No", "tried": "Balloon", "goal": "Lose 37 kg", "notes": ""}'::jsonb, '{"name": "Nada Hossam", "gender": "Female", "dob": "1984-03-12", "phone": "01223472619", "homePhone": "", "nationalId": "29001011236593", "occupation": "Accountant", "email": "", "address": "Alexandria", "marital": "Married", "children": "2", "fileNo": "2026-0003", "fileDate": "2026-09-14", "doctorId": "d1", "height": "", "weight": "", "blood": "", "allergies": "", "prevOps": "No", "ops": [], "chronicYN": "No", "chronic": "", "heard": ["Friend"], "source": "Meta form", "sourceDetail": "Free consultation – IG"}'::jsonb, sd('2026-09-14')),
('P4', '2026-0004', 'Hany Saad', '01123528052', '29001011243684', sd('1998-01-10'), 'Male', 'Giza', 'Meta · Gastric bypass – lead form', 'L10', 'd1', '{"height": "172", "blood": "B+", "chronic": "None", "allergies": "None", "pastSurgeries": "Gastric balloon 2021", "meds": ""}'::jsonb, '{"done": true, "smoker": "No", "diabetes": "No", "bp": "Normal", "sleepApnea": "No", "tried": "Balloon (2021)", "goal": "Lose 40 kg", "notes": ""}'::jsonb, '{"name": "Hany Saad", "gender": "Male", "dob": "1998-01-10", "phone": "01123528052", "homePhone": "", "nationalId": "29001011243684", "occupation": "Pharmacist", "email": "", "address": "Giza", "marital": "Single", "children": "0", "fileNo": "2026-0004", "fileDate": "2026-07-01", "doctorId": "d1", "height": "172", "weight": "142", "blood": "B+", "allergies": "None", "prevOps": "Yes", "ops": [["Gastric balloon 2021", ""]], "chronicYN": "No", "chronic": "", "heard": ["Instagram"], "source": "Meta form", "sourceDetail": "Gastric bypass – lead form"}'::jsonb, sd('2026-07-01')),
('P5', '2026-0005', 'Aya Mohamed', '01223535971', '29001011244697', sd('2000-02-11'), 'Female', 'Alexandria', 'Meta · Free consultation – IG', 'L11', 'd2', '{"height": "169", "blood": "O-", "chronic": "None", "allergies": "None", "pastSurgeries": "Appendectomy", "meds": ""}'::jsonb, '{"done": true, "smoker": "No", "diabetes": "No", "bp": "Normal", "sleepApnea": "No", "tried": "Balloon", "goal": "Lose 28 kg", "notes": ""}'::jsonb, '{"name": "Aya Mohamed", "gender": "Female", "dob": "2000-02-11", "phone": "01223535971", "homePhone": "", "nationalId": "29001011244697", "occupation": "Business owner", "email": "", "address": "Alexandria", "marital": "Married", "children": "1", "fileNo": "2026-0005", "fileDate": "2026-09-14", "doctorId": "d2", "height": "", "weight": "", "blood": "", "allergies": "", "prevOps": "No", "ops": [], "chronicYN": "No", "chronic": "", "heard": ["Another doctor"], "source": "Meta form", "sourceDetail": "Free consultation – IG"}'::jsonb, sd('2026-09-14')),
('P6', '2026-0006', 'Laila Nasser', '01023551809', '29001011246723', sd('2004-04-13'), 'Female', 'Cairo', 'Meta · Sleeve – Cairo – Nov', 'L13', 'd3', '{"height": "170", "blood": "A-", "chronic": "None", "allergies": "None", "pastSurgeries": "None", "meds": ""}'::jsonb, '{"done": true, "smoker": "Yes", "diabetes": "No", "bp": "Normal", "sleepApnea": "Yes", "tried": "Balloon", "goal": "Lose 39 kg", "notes": ""}'::jsonb, '{"name": "Laila Nasser", "gender": "Female", "dob": "2004-04-13", "phone": "01023551809", "homePhone": "", "nationalId": "29001011246723", "occupation": "Nurse", "email": "", "address": "Cairo", "marital": "Single", "children": "2", "fileNo": "2026-0006", "fileDate": "2026-10-31", "doctorId": "d3", "height": "", "weight": "97", "blood": "", "allergies": "", "prevOps": "No", "ops": [], "chronicYN": "No", "chronic": "", "heard": ["Facebook"], "source": "Meta form", "sourceDetail": "Sleeve – Cairo – Nov"}'::jsonb, sd('2026-10-31')),
('PH0', '2026-0501', 'Mohamed Soliman', '01150302460', null, sd('1990-05-14'), 'Male', 'Cairo', 'Meta form · Gastric bypass – lead form', 'LH1', 'd3', '{"height": "172", "blood": "AB+", "chronic": "None", "allergies": "None", "pastSurgeries": "None", "meds": ""}'::jsonb, '{"done": true, "smoker": "No", "diabetes": "No", "bp": "Normal", "sleepApnea": "No", "tried": "Diet programs", "goal": "Lose 50 kg", "notes": ""}'::jsonb, '{"source": "Meta form", "name": "Mohamed Soliman", "phone": "01150302460", "fileNo": "", "fileDate": "2026-09-26"}'::jsonb, sd('2026-09-26')),
('PH1', '2026-0502', 'Tamer Saeed', '01288798561', null, sd('1997-08-15'), 'Male', 'Alexandria', 'Meta form · Weight-loss balloon – reels', 'LH14', 'd3', '{"height": "180", "blood": "AB+", "chronic": "None", "allergies": "None", "pastSurgeries": "None", "meds": ""}'::jsonb, '{"done": true, "smoker": "No", "diabetes": "No", "bp": "Normal", "sleepApnea": "No", "tried": "Balloon", "goal": "Lose 51 kg", "notes": ""}'::jsonb, '{"source": "Meta form", "name": "Tamer Saeed", "phone": "01288798561", "fileNo": "", "fileDate": "2026-09-03"}'::jsonb, sd('2026-09-03')),
('PH2', '2026-0503', 'Tamer Saeed', '01129352225', null, sd('1991-04-11'), 'Male', 'Alexandria', 'Meta form · Free consultation – IG', 'LH17', 'd1', '{"height": "173", "blood": "A+", "chronic": "Hypertension", "allergies": "None", "pastSurgeries": "None", "meds": ""}'::jsonb, '{"done": true, "smoker": "No", "diabetes": "No", "bp": "High", "sleepApnea": "No", "tried": "Balloon", "goal": "Lose 51 kg", "notes": ""}'::jsonb, '{"source": "Meta form", "name": "Tamer Saeed", "phone": "01129352225", "fileNo": "", "fileDate": "2026-10-16"}'::jsonb, sd('2026-10-16')),
('PH3', '2026-0504', 'Ahmed Mansour', '01090121328', null, sd('1995-08-14'), 'Male', 'Alexandria', 'WhatsApp · Click-to-WhatsApp', 'LH20', 'd3', '{"height": "168", "blood": "B+", "chronic": "Type 2 diabetes", "allergies": "None", "pastSurgeries": "None", "meds": ""}'::jsonb, '{"done": true, "smoker": "No", "diabetes": "Yes", "bp": "Normal", "sleepApnea": "Yes", "tried": "Diet programs", "goal": "Lose 52 kg", "notes": ""}'::jsonb, '{"source": "WhatsApp", "name": "Ahmed Mansour", "phone": "01090121328", "fileNo": "", "fileDate": "2026-10-05"}'::jsonb, sd('2026-10-05')),
('PH4', '2026-0505', 'Rana Ragab', '01090884828', null, sd('1982-01-14'), 'Female', 'Giza', 'Google Ads · Search – sleeve Cairo', 'LH28', 'd1', '{"height": "163", "blood": "O-", "chronic": "Type 2 diabetes", "allergies": "None", "pastSurgeries": "None", "meds": ""}'::jsonb, '{"done": true, "smoker": "Yes", "diabetes": "Yes", "bp": "Normal", "sleepApnea": "No", "tried": "Balloon", "goal": "Lose 52 kg", "notes": ""}'::jsonb, '{"source": "Google Ads", "name": "Rana Ragab", "phone": "01090884828", "fileNo": "", "fileDate": "2026-09-25"}'::jsonb, sd('2026-09-25')),
('PH5', '2026-0506', 'Hala Salem', '01535598979', null, sd('1993-01-13'), 'Female', 'Giza', 'Google Ads · Search – sleeve Cairo', 'LH51', 'd1', '{"height": "157", "blood": "B+", "chronic": "Hypertension", "allergies": "None", "pastSurgeries": "None", "meds": ""}'::jsonb, '{"done": true, "smoker": "No", "diabetes": "No", "bp": "High", "sleepApnea": "No", "tried": "Balloon", "goal": "Lose 53 kg", "notes": ""}'::jsonb, '{"source": "Google Ads", "name": "Hala Salem", "phone": "01535598979", "fileNo": "", "fileDate": "2026-08-18"}'::jsonb, sd('2026-08-18')),
('PH6', '2026-0507', 'Amr Fouad', '01234818635', null, sd('1989-08-10'), 'Male', 'Tanta', 'Meta form · Sleeve – Cairo – Nov', 'LH74', 'd1', '{"height": "177", "blood": "AB+", "chronic": "Hypertension", "allergies": "None", "pastSurgeries": "None", "meds": ""}'::jsonb, '{"done": true, "smoker": "No", "diabetes": "No", "bp": "High", "sleepApnea": "No", "tried": "Diet programs", "goal": "Lose 53 kg", "notes": ""}'::jsonb, '{"source": "Meta form", "name": "Amr Fouad", "phone": "01234818635", "fileNo": "", "fileDate": "2026-09-06"}'::jsonb, sd('2026-09-06')),
('PH7', '2026-0508', 'Rana Farouk', '01569388682', null, sd('1977-01-15'), 'Female', 'Cairo', 'Meta form · Free consultation – IG', 'LH83', 'd1', '{"height": "159", "blood": "O+", "chronic": "None", "allergies": "None", "pastSurgeries": "None", "meds": ""}'::jsonb, '{"done": true, "smoker": "No", "diabetes": "No", "bp": "Normal", "sleepApnea": "Yes", "tried": "Balloon", "goal": "Lose 53 kg", "notes": ""}'::jsonb, '{"source": "Meta form", "name": "Rana Farouk", "phone": "01569388682", "fileNo": "", "fileDate": "2026-09-12"}'::jsonb, sd('2026-09-12')),
('PH8', '2026-0509', 'Mahmoud Ragab', '01113176947', null, sd('1996-08-12'), 'Male', 'Tanta', 'Phone call · Hotline', 'LH89', 'd1', '{"height": "174", "blood": "AB+", "chronic": "Type 2 diabetes", "allergies": "None", "pastSurgeries": "None", "meds": ""}'::jsonb, '{"done": true, "smoker": "No", "diabetes": "Yes", "bp": "Normal", "sleepApnea": "No", "tried": "Balloon", "goal": "Lose 54 kg", "notes": ""}'::jsonb, '{"source": "Phone call", "name": "Mahmoud Ragab", "phone": "01113176947", "fileNo": "", "fileDate": "2026-11-22"}'::jsonb, sd('2026-11-22')),
('PH9', '2026-0510', 'Nour Soliman', '01263507759', null, sd('1990-07-17'), 'Female', 'Alexandria', 'Google Ads · Search – sleeve Cairo', 'LH90', 'd3', '{"height": "166", "blood": "AB+", "chronic": "Hypertension", "allergies": "None", "pastSurgeries": "None", "meds": ""}'::jsonb, '{"done": true, "smoker": "Yes", "diabetes": "No", "bp": "High", "sleepApnea": "No", "tried": "Diet programs", "goal": "Lose 54 kg", "notes": ""}'::jsonb, '{"source": "Google Ads", "name": "Nour Soliman", "phone": "01263507759", "fileNo": "", "fileDate": "2026-10-28"}'::jsonb, sd('2026-10-28')),
('PH10', '2026-0511', 'Wael Zaki', '01045902357', null, sd('1986-02-15'), 'Male', 'Cairo', 'Meta form · Sleeve – Cairo – Nov', 'LH124', 'd1', '{"height": "177", "blood": "AB+", "chronic": "None", "allergies": "None", "pastSurgeries": "None", "meds": ""}'::jsonb, '{"done": true, "smoker": "No", "diabetes": "No", "bp": "Normal", "sleepApnea": "No", "tried": "Balloon", "goal": "Lose 55 kg", "notes": ""}'::jsonb, '{"source": "Meta form", "name": "Wael Zaki", "phone": "01045902357", "fileNo": "", "fileDate": "2026-09-02"}'::jsonb, sd('2026-09-02')),
('PH11', '2026-0512', 'Mona Gamal', '01237763111', null, sd('1993-09-16'), 'Female', 'Mansoura', 'Phone call · Hotline', 'LH134', 'd3', '{"height": "165", "blood": "O+", "chronic": "Hypertension", "allergies": "None", "pastSurgeries": "None", "meds": ""}'::jsonb, '{"done": true, "smoker": "No", "diabetes": "No", "bp": "High", "sleepApnea": "Yes", "tried": "Balloon", "goal": "Lose 25 kg", "notes": ""}'::jsonb, '{"source": "Phone call", "name": "Mona Gamal", "phone": "01237763111", "fileNo": "", "fileDate": "2026-10-16"}'::jsonb, sd('2026-10-16')),
('PH12', '2026-0513', 'Mahmoud Ragab', '01261980125', null, sd('1977-08-17'), 'Male', 'Giza', 'Facebook DM · Page inbox', 'LH142', 'd3', '{"height": "178", "blood": "B+", "chronic": "None", "allergies": "None", "pastSurgeries": "None", "meds": ""}'::jsonb, '{"done": true, "smoker": "No", "diabetes": "No", "bp": "Normal", "sleepApnea": "No", "tried": "Diet programs", "goal": "Lose 26 kg", "notes": ""}'::jsonb, '{"source": "Facebook DM", "name": "Mahmoud Ragab", "phone": "01261980125", "fileNo": "", "fileDate": "2026-11-04"}'::jsonb, sd('2026-11-04')),
('PH13', '2026-0514', 'Ahmed Ezzat', '01181345549', null, sd('1999-01-13'), 'Male', 'Mansoura', 'WhatsApp · Click-to-WhatsApp', 'LH145', 'd3', '{"height": "172", "blood": "B+", "chronic": "Hypertension", "allergies": "None", "pastSurgeries": "None", "meds": ""}'::jsonb, '{"done": true, "smoker": "No", "diabetes": "No", "bp": "High", "sleepApnea": "No", "tried": "Balloon", "goal": "Lose 26 kg", "notes": ""}'::jsonb, '{"source": "WhatsApp", "name": "Ahmed Ezzat", "phone": "01181345549", "fileNo": "", "fileDate": "2026-10-03"}'::jsonb, sd('2026-10-03')),
('PH14', '2026-0515', 'Sara Salem', '01185448917', null, sd('1991-03-18'), 'Female', 'Cairo', 'Meta form · Free consultation – IG', 'LH149', 'd1', '{"height": "165", "blood": "AB+", "chronic": "None", "allergies": "None", "pastSurgeries": "None", "meds": ""}'::jsonb, '{"done": true, "smoker": "Yes", "diabetes": "No", "bp": "Normal", "sleepApnea": "No", "tried": "Balloon", "goal": "Lose 26 kg", "notes": ""}'::jsonb, '{"source": "Meta form", "name": "Sara Salem", "phone": "01185448917", "fileNo": "", "fileDate": "2026-08-14"}'::jsonb, sd('2026-08-14')),
('PH15', '2026-0516', 'Mahmoud Farouk', '01539539246', null, sd('1988-06-16'), 'Male', 'Giza', 'Instagram DM · Organic DM', 'LH151', 'd1', '{"height": "181", "blood": "O-", "chronic": "Hypertension", "allergies": "None", "pastSurgeries": "None", "meds": ""}'::jsonb, '{"done": true, "smoker": "No", "diabetes": "No", "bp": "High", "sleepApnea": "Yes", "tried": "Diet programs", "goal": "Lose 27 kg", "notes": ""}'::jsonb, '{"source": "Instagram DM", "name": "Mahmoud Farouk", "phone": "01539539246", "fileNo": "", "fileDate": "2026-08-20"}'::jsonb, sd('2026-08-20')),
('PH16', '2026-0517', 'Yara Gamal', '01012788133', null, sd('1979-03-12'), 'Female', 'Giza', 'WhatsApp · Click-to-WhatsApp', 'LH152', 'd1', '{"height": "161", "blood": "AB+", "chronic": "Hypertension", "allergies": "None", "pastSurgeries": "None", "meds": ""}'::jsonb, '{"done": true, "smoker": "No", "diabetes": "No", "bp": "High", "sleepApnea": "No", "tried": "Balloon", "goal": "Lose 27 kg", "notes": ""}'::jsonb, '{"source": "WhatsApp", "name": "Yara Gamal", "phone": "01012788133", "fileNo": "", "fileDate": "2026-11-12"}'::jsonb, sd('2026-11-12')),
('PH17', '2026-0518', 'Sara Salem', '01217461833', null, sd('1991-09-13'), 'Female', 'Tanta', 'Facebook DM · Page inbox', 'LH158', 'd3', '{"height": "157", "blood": "O+", "chronic": "Hypertension", "allergies": "None", "pastSurgeries": "None", "meds": ""}'::jsonb, '{"done": true, "smoker": "No", "diabetes": "No", "bp": "High", "sleepApnea": "No", "tried": "Balloon", "goal": "Lose 28 kg", "notes": ""}'::jsonb, '{"source": "Facebook DM", "name": "Sara Salem", "phone": "01217461833", "fileNo": "", "fileDate": "2026-09-21"}'::jsonb, sd('2026-09-21')),
('PH18', '2026-0519', 'Asmaa Salem', '01078048897', null, sd('1985-03-16'), 'Female', 'Giza', 'Walk-in · Walk-in', 'LH160', 'd3', '{"height": "164", "blood": "O-", "chronic": "None", "allergies": "None", "pastSurgeries": "None", "meds": ""}'::jsonb, '{"done": true, "smoker": "No", "diabetes": "No", "bp": "Normal", "sleepApnea": "No", "tried": "Diet programs", "goal": "Lose 28 kg", "notes": ""}'::jsonb, '{"source": "Walk-in", "name": "Asmaa Salem", "phone": "01078048897", "fileNo": "", "fileDate": "2026-09-02"}'::jsonb, sd('2026-09-02'));
update leads set patient_id = v.pid from (values ('L1','P1'), ('L2','P2'), ('L3','P3'), ('L10','P4'), ('L11','P5'), ('L13','P6'), ('LH1','PH0'), ('LH14','PH1'), ('LH17','PH2'), ('LH20','PH3'), ('LH28','PH4'), ('LH51','PH5'), ('LH74','PH6'), ('LH83','PH7'), ('LH89','PH8'), ('LH90','PH9'), ('LH124','PH10'), ('LH134','PH11'), ('LH142','PH12'), ('LH145','PH13'), ('LH149','PH14'), ('LH151','PH15'), ('LH152','PH16'), ('LH158','PH17'), ('LH160','PH18')) v(lid,pid) where leads.id = v.lid;
update patients set dob = (intake->>'dob')::date where intake ? 'dob' and intake->>'dob' <> '';
insert into inbody (id, patient_id, date, weight, data, note) values
('P1-IB0', 'P1', sd('2026-09-29'), 118, '{"fat": 46, "muscle": 30.1}'::jsonb, 'Pre-op baseline'),
('P1-IB1', 'P1', sd('2026-10-29'), 109, '{"fat": 43.5, "muscle": 29.8}'::jsonb, 'Good progress, liquid diet done'),
('P1-IB2', 'P1', sd('2026-11-12'), 110.5, '{"fat": 44.7, "muscle": 26.7, "source": "InBody 570 · synced"}'::jsonb, '1 month post-op'),
('P1-IB3', 'P1', sd('2026-11-21'), 103, '{"fat": 41.2, "muscle": 29.9}'::jsonb, 'Started soft food, hair loss mild'),
('P2-IB0', 'P2', sd('2026-11-25'), 131, '{"fat": 38, "muscle": 44}'::jsonb, null),
('P3-IB0', 'P3', sd('2026-09-14'), 113, '{"fat": 46.1, "muscle": 27.1, "source": "InBody 570 · synced"}'::jsonb, 'First visit'),
('P3-IB1', 'P3', sd('2026-10-09'), 111.1, '{"fat": 45.7, "muscle": 27.2, "source": "InBody 570 · synced"}'::jsonb, 'Diet follow-up'),
('P3-IB2', 'P3', sd('2026-11-03'), 110.4, '{"fat": 46, "muscle": 27.3, "source": "InBody 570 · synced"}'::jsonb, 'Diet follow-up'),
('P3-IB3', 'P3', sd('2026-11-28'), 107.4, '{"fat": 45.9, "muscle": 27, "source": "InBody 570 · synced"}'::jsonb, 'Diet follow-up'),
('P4-IB0', 'P4', sd('2026-07-01'), 142, '{"fat": 44, "muscle": 41}'::jsonb, 'Pre-op'),
('P4-IB1', 'P4', sd('2026-07-31'), 128, '{"fat": 41, "muscle": 40.2}'::jsonb, '1 month post-op'),
('P4-IB2', 'P4', sd('2026-08-30'), 119, '{"fat": 38.5, "muscle": 39.6}'::jsonb, null),
('P4-IB3', 'P4', sd('2026-09-29'), 112, '{"fat": 36, "muscle": 39.1}'::jsonb, null),
('P4-IB4', 'P4', sd('2026-10-29'), 107, '{"fat": 34.2, "muscle": 38.9}'::jsonb, 'Plateau, review diet'),
('P4-IB5', 'P4', sd('2026-11-28'), 110.6, '{"fat": 34.2, "muscle": 34.7, "source": "InBody 570 · synced"}'::jsonb, '5 months post-op'),
('P5-IB0', 'P5', sd('2026-09-14'), 109, '{"fat": 45.2, "muscle": 27.3, "source": "InBody 570 · synced"}'::jsonb, 'First visit'),
('P5-IB1', 'P5', sd('2026-10-09'), 107.3, '{"fat": 45.8, "muscle": 27.4, "source": "InBody 570 · synced"}'::jsonb, 'Diet follow-up'),
('P5-IB2', 'P5', sd('2026-11-03'), 104.8, '{"fat": 45.2, "muscle": 26.8, "source": "InBody 570 · synced"}'::jsonb, 'Diet follow-up'),
('P5-IB3', 'P5', sd('2026-11-28'), 103.9, '{"fat": 44.6, "muscle": 27.1, "source": "InBody 570 · synced"}'::jsonb, 'Diet follow-up'),
('P6-IB0', 'P6', sd('2026-11-14'), 97, '{"fat": 40, "muscle": 27}'::jsonb, null),
('P6-IB1', 'P6', sd('2026-11-20'), 96.7, '{"fat": 45.9, "muscle": 27, "source": "InBody 570 · synced"}'::jsonb, 'Diet follow-up'),
('P6-IB2', 'P6', sd('2026-11-26'), 96.2, '{"fat": 46.6, "muscle": 27.5, "source": "InBody 570 · synced"}'::jsonb, 'Diet follow-up'),
('PH0-IB0', 'PH0', sd('2026-09-26'), 111, '{"fat": 43, "muscle": 33, "source": "InBody 570 · synced", "by": "Yasmin Adel"}'::jsonb, 'First visit'),
('PH0-IB1', 'PH0', sd('2026-10-17'), 109.3, '{"fat": 39.6, "muscle": 37, "source": "InBody 570 · synced"}'::jsonb, 'Diet follow-up'),
('PH0-IB2', 'PH0', sd('2026-11-07'), 107.6, '{"fat": 39.3, "muscle": 37.2, "source": "InBody 570 · synced"}'::jsonb, 'Diet follow-up'),
('PH0-IB3', 'PH0', sd('2026-11-28'), 108.3, '{"fat": 39.8, "muscle": 37.3, "source": "InBody 570 · synced"}'::jsonb, 'Diet follow-up'),
('PH1-IB0', 'PH1', sd('2026-09-03'), 147, '{"fat": 41, "muscle": 28, "source": "InBody 570 · synced", "by": "Yasmin Adel"}'::jsonb, 'First visit'),
('PH1-IB1', 'PH1', sd('2026-09-14'), 145, '{"fat": 45, "muscle": 28, "source": "InBody 570 · synced", "by": "Yasmin Adel"}'::jsonb, 'Pre-op'),
('PH1-IB2', 'PH1', sd('2026-10-15'), 133.2, '{"fat": 43.6, "muscle": 27.8, "source": "InBody 570 · synced", "by": "Yasmin Adel"}'::jsonb, null),
('PH1-IB3', 'PH1', sd('2026-11-14'), 122.6, '{"fat": 42.2, "muscle": 27.6, "source": "InBody 570 · synced", "by": "Yasmin Adel"}'::jsonb, null),
('PH2-IB0', 'PH2', sd('2026-10-16'), 127, '{"fat": 47, "muscle": 29, "source": "InBody 570 · synced", "by": "Yasmin Adel"}'::jsonb, 'First visit'),
('PH2-IB1', 'PH2', sd('2026-11-01'), 124, '{"fat": 45, "muscle": 28, "source": "InBody 570 · synced", "by": "Yasmin Adel"}'::jsonb, 'Pre-op'),
('PH3-IB0', 'PH3', sd('2026-10-05'), 133, '{"fat": 41, "muscle": 33, "source": "InBody 570 · synced", "by": "Yasmin Adel"}'::jsonb, 'First visit'),
('PH3-IB1', 'PH3', sd('2026-10-23'), 131.4, '{"fat": 39.7, "muscle": 37, "source": "InBody 570 · synced"}'::jsonb, 'Diet follow-up'),
('PH3-IB2', 'PH3', sd('2026-11-10'), 130.1, '{"fat": 40.1, "muscle": 36.9, "source": "InBody 570 · synced"}'::jsonb, 'Diet follow-up'),
('PH3-IB3', 'PH3', sd('2026-11-28'), 129.5, '{"fat": 39.3, "muscle": 36.9, "source": "InBody 570 · synced"}'::jsonb, 'Diet follow-up'),
('PH4-IB0', 'PH4', sd('2026-09-25'), 129, '{"fat": 42, "muscle": 33, "source": "InBody 570 · synced", "by": "Yasmin Adel"}'::jsonb, 'First visit'),
('PH4-IB1', 'PH4', sd('2026-10-02'), 129, '{"fat": 42, "muscle": 28, "source": "InBody 570 · synced", "by": "Yasmin Adel"}'::jsonb, 'Pre-op'),
('PH4-IB2', 'PH4', sd('2026-11-02'), 117.1, '{"fat": 40.6, "muscle": 27.8, "source": "InBody 570 · synced", "by": "Yasmin Adel"}'::jsonb, null),
('PH5-IB0', 'PH5', sd('2026-08-18'), 144, '{"fat": 42, "muscle": 26, "source": "InBody 570 · synced", "by": "Yasmin Adel"}'::jsonb, 'First visit'),
('PH5-IB1', 'PH5', sd('2026-09-01'), 141, '{"fat": 45, "muscle": 28, "source": "InBody 570 · synced", "by": "Yasmin Adel"}'::jsonb, 'Pre-op'),
('PH5-IB2', 'PH5', sd('2026-10-02'), 130.1, '{"fat": 43.6, "muscle": 27.8, "source": "InBody 570 · synced", "by": "Yasmin Adel"}'::jsonb, null),
('PH5-IB3', 'PH5', sd('2026-11-01'), 122.8, '{"fat": 42.2, "muscle": 27.6, "source": "InBody 570 · synced", "by": "Yasmin Adel"}'::jsonb, null),
('PH6-IB0', 'PH6', sd('2026-09-06'), 153, '{"fat": 41, "muscle": 33, "source": "InBody 570 · synced", "by": "Yasmin Adel"}'::jsonb, 'First visit'),
('PH6-IB1', 'PH6', sd('2026-09-23'), 151, '{"fat": 43, "muscle": 28, "source": "InBody 570 · synced", "by": "Yasmin Adel"}'::jsonb, 'Pre-op'),
('PH6-IB2', 'PH6', sd('2026-10-24'), 139.1, '{"fat": 41.6, "muscle": 27.8, "source": "InBody 570 · synced", "by": "Yasmin Adel"}'::jsonb, null),
('PH6-IB3', 'PH6', sd('2026-11-23'), 130.8, '{"fat": 40.2, "muscle": 27.6, "source": "InBody 570 · synced", "by": "Yasmin Adel"}'::jsonb, null),
('PH7-IB0', 'PH7', sd('2026-09-12'), 131, '{"fat": 40, "muscle": 30, "source": "InBody 570 · synced", "by": "Yasmin Adel"}'::jsonb, 'First visit'),
('PH7-IB1', 'PH7', sd('2026-09-18'), 131, '{"fat": 44, "muscle": 28, "source": "InBody 570 · synced", "by": "Yasmin Adel"}'::jsonb, 'Pre-op'),
('PH7-IB2', 'PH7', sd('2026-10-19'), 118.4, '{"fat": 42.6, "muscle": 27.8, "source": "InBody 570 · synced", "by": "Yasmin Adel"}'::jsonb, null),
('PH7-IB3', 'PH7', sd('2026-11-18'), 109, '{"fat": 41.2, "muscle": 27.6, "source": "InBody 570 · synced", "by": "Yasmin Adel"}'::jsonb, null),
('PH8-IB0', 'PH8', sd('2026-11-22'), 138, '{"fat": 43, "muscle": 33, "source": "InBody 570 · synced", "by": "Yasmin Adel"}'::jsonb, 'First visit'),
('PH8-IB1', 'PH8', sd('2026-11-28'), 137.6, '{"fat": 40, "muscle": 37.2, "source": "InBody 570 · synced"}'::jsonb, 'Diet follow-up'),
('PH9-IB0', 'PH9', sd('2026-10-28'), 145, '{"fat": 48, "muscle": 33, "source": "InBody 570 · synced", "by": "Yasmin Adel"}'::jsonb, 'First visit'),
('PH9-IB1', 'PH9', sd('2026-11-14'), 145, '{"fat": 41, "muscle": 28, "source": "InBody 570 · synced", "by": "Yasmin Adel"}'::jsonb, 'Pre-op'),
('PH10-IB0', 'PH10', sd('2026-09-02'), 128, '{"fat": 47, "muscle": 32, "source": "InBody 570 · synced", "by": "Yasmin Adel"}'::jsonb, 'First visit'),
('PH10-IB1', 'PH10', sd('2026-09-19'), 125, '{"fat": 44, "muscle": 28, "source": "InBody 570 · synced", "by": "Yasmin Adel"}'::jsonb, 'Pre-op'),
('PH10-IB2', 'PH10', sd('2026-10-20'), 115.3, '{"fat": 42.6, "muscle": 27.8, "source": "InBody 570 · synced", "by": "Yasmin Adel"}'::jsonb, null),
('PH10-IB3', 'PH10', sd('2026-11-19'), 109.5, '{"fat": 41.2, "muscle": 27.6, "source": "InBody 570 · synced", "by": "Yasmin Adel"}'::jsonb, null),
('PH11-IB0', 'PH11', sd('2026-10-16'), 142, '{"fat": 38, "muscle": 33, "source": "InBody 570 · synced", "by": "Yasmin Adel"}'::jsonb, 'First visit'),
('PH11-IB1', 'PH11', sd('2026-10-30'), 140.9, '{"fat": 46.1, "muscle": 27.2, "source": "InBody 570 · synced"}'::jsonb, 'Diet follow-up'),
('PH11-IB2', 'PH11', sd('2026-11-13'), 140.8, '{"fat": 45.4, "muscle": 27.4, "source": "InBody 570 · synced"}'::jsonb, 'Diet follow-up'),
('PH11-IB3', 'PH11', sd('2026-11-27'), 139.3, '{"fat": 46.1, "muscle": 27.1, "source": "InBody 570 · synced"}'::jsonb, 'Diet follow-up'),
('PH12-IB0', 'PH12', sd('2026-11-04'), 103, '{"fat": 49, "muscle": 32, "source": "InBody 570 · synced", "by": "Yasmin Adel"}'::jsonb, 'First visit'),
('PH12-IB1', 'PH12', sd('2026-11-12'), 102.7, '{"fat": 39.1, "muscle": 37, "source": "InBody 570 · synced"}'::jsonb, 'Diet follow-up'),
('PH12-IB2', 'PH12', sd('2026-11-20'), 101.7, '{"fat": 39.4, "muscle": 37.3, "source": "InBody 570 · synced"}'::jsonb, 'Diet follow-up'),
('PH12-IB3', 'PH12', sd('2026-11-28'), 101.3, '{"fat": 39.2, "muscle": 37.2, "source": "InBody 570 · synced"}'::jsonb, 'Diet follow-up'),
('PH13-IB0', 'PH13', sd('2026-10-03'), 109, '{"fat": 41, "muscle": 27, "source": "InBody 570 · synced", "by": "Yasmin Adel"}'::jsonb, 'First visit'),
('PH13-IB1', 'PH13', sd('2026-10-08'), 106, '{"fat": 45, "muscle": 28, "source": "InBody 570 · synced", "by": "Yasmin Adel"}'::jsonb, 'Pre-op'),
('PH13-IB2', 'PH13', sd('2026-11-08'), 95.7, '{"fat": 43.6, "muscle": 27.8, "source": "InBody 570 · synced", "by": "Yasmin Adel"}'::jsonb, null),
('PH14-IB0', 'PH14', sd('2026-08-14'), 140, '{"fat": 38, "muscle": 33, "source": "InBody 570 · synced", "by": "Yasmin Adel"}'::jsonb, 'First visit'),
('PH14-IB1', 'PH14', sd('2026-09-11'), 137.7, '{"fat": 46.2, "muscle": 27.1, "source": "InBody 570 · synced"}'::jsonb, 'Diet follow-up'),
('PH14-IB2', 'PH14', sd('2026-10-09'), 137.7, '{"fat": 45.3, "muscle": 27, "source": "InBody 570 · synced"}'::jsonb, 'Diet follow-up'),
('PH14-IB3', 'PH14', sd('2026-11-06'), 132.8, '{"fat": 45.5, "muscle": 27, "source": "InBody 570 · synced"}'::jsonb, 'Diet follow-up'),
('PH15-IB0', 'PH15', sd('2026-08-20'), 102, '{"fat": 42, "muscle": 32, "source": "InBody 570 · synced", "by": "Yasmin Adel"}'::jsonb, 'First visit'),
('PH15-IB1', 'PH15', sd('2026-09-17'), 100.7, '{"fat": 39.2, "muscle": 36.9, "source": "InBody 570 · synced"}'::jsonb, 'Diet follow-up'),
('PH15-IB2', 'PH15', sd('2026-10-15'), 97.6, '{"fat": 39.3, "muscle": 36.7, "source": "InBody 570 · synced"}'::jsonb, 'Diet follow-up'),
('PH15-IB3', 'PH15', sd('2026-11-12'), 99, '{"fat": 40.1, "muscle": 36.8, "source": "InBody 570 · synced"}'::jsonb, 'Diet follow-up'),
('PH16-IB0', 'PH16', sd('2026-11-12'), 140, '{"fat": 47, "muscle": 33, "source": "InBody 570 · synced", "by": "Yasmin Adel"}'::jsonb, 'First visit'),
('PH16-IB1', 'PH16', sd('2026-11-18'), 139.6, '{"fat": 46.5, "muscle": 27.4, "source": "InBody 570 · synced"}'::jsonb, 'Diet follow-up'),
('PH16-IB2', 'PH16', sd('2026-11-24'), 139.3, '{"fat": 45.3, "muscle": 27.5, "source": "InBody 570 · synced"}'::jsonb, 'Diet follow-up'),
('PH17-IB0', 'PH17', sd('2026-09-21'), 129, '{"fat": 41, "muscle": 28, "source": "InBody 570 · synced", "by": "Yasmin Adel"}'::jsonb, 'First visit'),
('PH17-IB1', 'PH17', sd('2026-10-13'), 127.1, '{"fat": 45.5, "muscle": 27.1, "source": "InBody 570 · synced"}'::jsonb, 'Diet follow-up'),
('PH17-IB2', 'PH17', sd('2026-11-04'), 127.2, '{"fat": 45.3, "muscle": 27.3, "source": "InBody 570 · synced"}'::jsonb, 'Diet follow-up'),
('PH17-IB3', 'PH17', sd('2026-11-26'), 125.7, '{"fat": 45, "muscle": 27, "source": "InBody 570 · synced"}'::jsonb, 'Diet follow-up'),
('PH18-IB0', 'PH18', sd('2026-09-02'), 145, '{"fat": 47, "muscle": 33, "source": "InBody 570 · synced", "by": "Yasmin Adel"}'::jsonb, 'First visit'),
('PH18-IB1', 'PH18', sd('2026-09-30'), 143.6, '{"fat": 45.3, "muscle": 26.9, "source": "InBody 570 · synced"}'::jsonb, 'Diet follow-up'),
('PH18-IB2', 'PH18', sd('2026-10-28'), 140.6, '{"fat": 45.3, "muscle": 27, "source": "InBody 570 · synced"}'::jsonb, 'Diet follow-up'),
('PH18-IB3', 'PH18', sd('2026-11-25'), 140.2, '{"fat": 45.6, "muscle": 26.9, "source": "InBody 570 · synced"}'::jsonb, 'Diet follow-up');
insert into measurements (id, patient_id, date, by_name, v) values
('MS1', 'P1', sd('2026-09-29'), 'Hossam Ali', '{"waist": "128", "hips": "134", "chest": "121", "upperAbs": "126", "lowerAbs": "131", "leftArm": "41", "rightArm": "42", "leftThigh": "72", "rightThigh": "73", "neck": "42"}'::jsonb),
('MS2', 'P1', sd('2026-11-21'), 'Hossam Ali', '{"waist": "112", "hips": "121", "chest": "110", "upperAbs": "111", "lowerAbs": "117", "leftArm": "37", "rightArm": "37.5", "leftThigh": "66", "rightThigh": "66", "neck": "39"}'::jsonb),
('MSXP20', 'P2', sd('2026-11-25'), 'Hossam Ali', '{"neck": "46", "chest": "141", "upperAbs": "145", "waist": "143", "lowerAbs": "150", "hips": "145", "leftArm": "45", "rightArm": "46", "leftThigh": "81", "rightThigh": "82"}'::jsonb),
('MSXP30', 'P3', sd('2026-09-14'), 'Hossam Ali', '{"neck": "38", "chest": "133", "upperAbs": "138", "waist": "127", "lowerAbs": "142", "hips": "149", "leftArm": "43", "rightArm": "44", "leftThigh": "77", "rightThigh": "77"}'::jsonb),
('MSXP31', 'P3', sd('2026-11-03'), 'Hossam Ali', '{"neck": "38", "chest": "130", "upperAbs": "135", "waist": "124", "lowerAbs": "139", "hips": "146", "leftArm": "42", "rightArm": "43", "leftThigh": "75", "rightThigh": "76"}'::jsonb),
('MSXP32', 'P3', sd('2026-11-28'), 'Hossam Ali', '{"neck": "37", "chest": "127", "upperAbs": "131", "waist": "120", "lowerAbs": "135", "hips": "142", "leftArm": "41", "rightArm": "41", "leftThigh": "73", "rightThigh": "74"}'::jsonb),
('MSXP40', 'P4', sd('2026-07-01'), 'Hossam Ali', '{"neck": "48", "chest": "152", "upperAbs": "157", "waist": "155", "lowerAbs": "163", "hips": "157", "leftArm": "49", "rightArm": "50", "leftThigh": "88", "rightThigh": "88"}'::jsonb),
('MSXP41', 'P4', sd('2026-09-29'), 'Hossam Ali', '{"neck": "42", "chest": "120", "upperAbs": "124", "waist": "122", "lowerAbs": "128", "hips": "124", "leftArm": "39", "rightArm": "39", "leftThigh": "69", "rightThigh": "70"}'::jsonb),
('MSXP42', 'P4', sd('2026-11-28'), 'Hossam Ali', '{"neck": "42", "chest": "119", "upperAbs": "123", "waist": "121", "lowerAbs": "127", "hips": "123", "leftArm": "38", "rightArm": "39", "leftThigh": "68", "rightThigh": "69"}'::jsonb),
('MSXP50', 'P5', sd('2026-09-14'), 'Hossam Ali', '{"neck": "38", "chest": "129", "upperAbs": "133", "waist": "122", "lowerAbs": "137", "hips": "144", "leftArm": "41", "rightArm": "42", "leftThigh": "74", "rightThigh": "75"}'::jsonb),
('MSXP51', 'P5', sd('2026-11-03'), 'Hossam Ali', '{"neck": "37", "chest": "124", "upperAbs": "128", "waist": "117", "lowerAbs": "132", "hips": "138", "leftArm": "40", "rightArm": "40", "leftThigh": "71", "rightThigh": "72"}'::jsonb),
('MSXP52', 'P5', sd('2026-11-28'), 'Hossam Ali', '{"neck": "37", "chest": "123", "upperAbs": "127", "waist": "116", "lowerAbs": "131", "hips": "137", "leftArm": "39", "rightArm": "40", "leftThigh": "71", "rightThigh": "71"}'::jsonb),
('MSXP60', 'P6', sd('2026-11-14'), 'Hossam Ali', '{"neck": "35", "chest": "114", "upperAbs": "118", "waist": "109", "lowerAbs": "122", "hips": "128", "leftArm": "37", "rightArm": "37", "leftThigh": "66", "rightThigh": "66"}'::jsonb),
('MSXP62', 'P6', sd('2026-11-26'), 'Hossam Ali', '{"neck": "35", "chest": "114", "upperAbs": "117", "waist": "108", "lowerAbs": "121", "hips": "127", "leftArm": "37", "rightArm": "37", "leftThigh": "65", "rightThigh": "66"}'::jsonb),
('MSXPH00', 'PH0', sd('2026-09-26'), 'Hossam Ali', '{"neck": "42", "chest": "119", "upperAbs": "123", "waist": "121", "lowerAbs": "127", "hips": "123", "leftArm": "38", "rightArm": "39", "leftThigh": "69", "rightThigh": "69"}'::jsonb),
('MSXPH01', 'PH0', sd('2026-11-07'), 'Hossam Ali', '{"neck": "42", "chest": "115", "upperAbs": "119", "waist": "117", "lowerAbs": "123", "hips": "119", "leftArm": "37", "rightArm": "38", "leftThigh": "67", "rightThigh": "67"}'::jsonb),
('MSXPH02', 'PH0', sd('2026-11-28'), 'Hossam Ali', '{"neck": "42", "chest": "116", "upperAbs": "120", "waist": "118", "lowerAbs": "124", "hips": "120", "leftArm": "37", "rightArm": "38", "leftThigh": "67", "rightThigh": "67"}'::jsonb),
('MSXPH10', 'PH1', sd('2026-09-03'), 'Hossam Ali', '{"neck": "49", "chest": "158", "upperAbs": "163", "waist": "160", "lowerAbs": "168", "hips": "163", "leftArm": "51", "rightArm": "51", "leftThigh": "91", "rightThigh": "92"}'::jsonb),
('MSXPH11', 'PH1', sd('2026-10-15'), 'Hossam Ali', '{"neck": "46", "chest": "143", "upperAbs": "148", "waist": "145", "lowerAbs": "153", "hips": "148", "leftArm": "46", "rightArm": "47", "leftThigh": "82", "rightThigh": "83"}'::jsonb),
('MSXPH12', 'PH1', sd('2026-11-14'), 'Hossam Ali', '{"neck": "44", "chest": "132", "upperAbs": "136", "waist": "134", "lowerAbs": "140", "hips": "136", "leftArm": "42", "rightArm": "43", "leftThigh": "76", "rightThigh": "76"}'::jsonb),
('MSXPH20', 'PH2', sd('2026-10-16'), 'Hossam Ali', '{"neck": "45", "chest": "136", "upperAbs": "141", "waist": "139", "lowerAbs": "145", "hips": "141", "leftArm": "44", "rightArm": "44", "leftThigh": "79", "rightThigh": "79"}'::jsonb),
('MSXPH21', 'PH2', sd('2026-11-01'), 'Hossam Ali', '{"neck": "45", "chest": "133", "upperAbs": "138", "waist": "135", "lowerAbs": "142", "hips": "138", "leftArm": "43", "rightArm": "43", "leftThigh": "77", "rightThigh": "77"}'::jsonb),
('MSXPH30', 'PH3', sd('2026-10-05'), 'Hossam Ali', '{"neck": "46", "chest": "143", "upperAbs": "148", "waist": "145", "lowerAbs": "152", "hips": "148", "leftArm": "46", "rightArm": "47", "leftThigh": "82", "rightThigh": "83"}'::jsonb),
('MSXPH31', 'PH3', sd('2026-11-10'), 'Hossam Ali', '{"neck": "46", "chest": "140", "upperAbs": "144", "waist": "142", "lowerAbs": "149", "hips": "144", "leftArm": "45", "rightArm": "46", "leftThigh": "80", "rightThigh": "81"}'::jsonb),
('MSXPH32', 'PH3', sd('2026-11-28'), 'Hossam Ali', '{"neck": "46", "chest": "139", "upperAbs": "144", "waist": "141", "lowerAbs": "148", "hips": "144", "leftArm": "45", "rightArm": "45", "leftThigh": "80", "rightThigh": "81"}'::jsonb),
('MSXPH40', 'PH4', sd('2026-09-25'), 'Hossam Ali', '{"neck": "41", "chest": "152", "upperAbs": "157", "waist": "144", "lowerAbs": "163", "hips": "170", "leftArm": "49", "rightArm": "50", "leftThigh": "88", "rightThigh": "88"}'::jsonb),
('MSXPH42', 'PH4', sd('2026-11-02'), 'Hossam Ali', '{"neck": "39", "chest": "138", "upperAbs": "143", "waist": "131", "lowerAbs": "148", "hips": "155", "leftArm": "44", "rightArm": "45", "leftThigh": "80", "rightThigh": "80"}'::jsonb),
('MSXPH50', 'PH5', sd('2026-08-18'), 'Hossam Ali', '{"neck": "43", "chest": "170", "upperAbs": "176", "waist": "161", "lowerAbs": "181", "hips": "190", "leftArm": "55", "rightArm": "55", "leftThigh": "98", "rightThigh": "99"}'::jsonb),
('MSXPH51', 'PH5', sd('2026-10-02'), 'Hossam Ali', '{"neck": "41", "chest": "154", "upperAbs": "159", "waist": "146", "lowerAbs": "164", "hips": "172", "leftArm": "49", "rightArm": "50", "leftThigh": "88", "rightThigh": "89"}'::jsonb),
('MSXPH52', 'PH5', sd('2026-11-01'), 'Hossam Ali', '{"neck": "40", "chest": "145", "upperAbs": "150", "waist": "138", "lowerAbs": "155", "hips": "162", "leftArm": "47", "rightArm": "47", "leftThigh": "84", "rightThigh": "84"}'::jsonb),
('MSXPH60', 'PH6', sd('2026-09-06'), 'Hossam Ali', '{"neck": "50", "chest": "164", "upperAbs": "170", "waist": "167", "lowerAbs": "175", "hips": "170", "leftArm": "53", "rightArm": "54", "leftThigh": "95", "rightThigh": "95"}'::jsonb),
('MSXPH61', 'PH6', sd('2026-10-24'), 'Hossam Ali', '{"neck": "47", "chest": "149", "upperAbs": "154", "waist": "152", "lowerAbs": "159", "hips": "154", "leftArm": "48", "rightArm": "49", "leftThigh": "86", "rightThigh": "87"}'::jsonb),
('MSXPH62', 'PH6', sd('2026-11-23'), 'Hossam Ali', '{"neck": "46", "chest": "140", "upperAbs": "145", "waist": "143", "lowerAbs": "150", "hips": "145", "leftArm": "45", "rightArm": "46", "leftThigh": "81", "rightThigh": "81"}'::jsonb),
('MSXPH70', 'PH7', sd('2026-09-12'), 'Hossam Ali', '{"neck": "41", "chest": "155", "upperAbs": "160", "waist": "147", "lowerAbs": "165", "hips": "173", "leftArm": "50", "rightArm": "50", "leftThigh": "89", "rightThigh": "90"}'::jsonb),
('MSXPH71', 'PH7', sd('2026-10-19'), 'Hossam Ali', '{"neck": "39", "chest": "140", "upperAbs": "144", "waist": "133", "lowerAbs": "149", "hips": "156", "leftArm": "45", "rightArm": "46", "leftThigh": "81", "rightThigh": "81"}'::jsonb),
('MSXPH72', 'PH7', sd('2026-11-18'), 'Hossam Ali', '{"neck": "38", "chest": "129", "upperAbs": "133", "waist": "122", "lowerAbs": "137", "hips": "144", "leftArm": "41", "rightArm": "42", "leftThigh": "74", "rightThigh": "75"}'::jsonb),
('MSXPH80', 'PH8', sd('2026-11-22'), 'Hossam Ali', '{"neck": "47", "chest": "148", "upperAbs": "153", "waist": "151", "lowerAbs": "158", "hips": "153", "leftArm": "48", "rightArm": "48", "leftThigh": "85", "rightThigh": "86"}'::jsonb),
('MSXPH90', 'PH9', sd('2026-10-28'), 'Hossam Ali', '{"neck": "43", "chest": "171", "upperAbs": "177", "waist": "162", "lowerAbs": "183", "hips": "191", "leftArm": "55", "rightArm": "56", "leftThigh": "99", "rightThigh": "99"}'::jsonb),
('MSXPH91', 'PH9', sd('2026-11-14'), 'Hossam Ali', '{"neck": "43", "chest": "171", "upperAbs": "177", "waist": "162", "lowerAbs": "183", "hips": "191", "leftArm": "55", "rightArm": "56", "leftThigh": "99", "rightThigh": "99"}'::jsonb),
('MSXPH100', 'PH10', sd('2026-09-02'), 'Hossam Ali', '{"neck": "45", "chest": "137", "upperAbs": "142", "waist": "140", "lowerAbs": "147", "hips": "142", "leftArm": "44", "rightArm": "45", "leftThigh": "79", "rightThigh": "80"}'::jsonb),
('MSXPH101', 'PH10', sd('2026-10-20'), 'Hossam Ali', '{"neck": "43", "chest": "124", "upperAbs": "128", "waist": "126", "lowerAbs": "132", "hips": "128", "leftArm": "40", "rightArm": "40", "leftThigh": "71", "rightThigh": "72"}'::jsonb),
('MSXPH102', 'PH10', sd('2026-11-19'), 'Hossam Ali', '{"neck": "42", "chest": "117", "upperAbs": "121", "waist": "119", "lowerAbs": "125", "hips": "121", "leftArm": "38", "rightArm": "38", "leftThigh": "68", "rightThigh": "68"}'::jsonb),
('MSXPH110', 'PH11', sd('2026-10-16'), 'Hossam Ali', '{"neck": "43", "chest": "168", "upperAbs": "173", "waist": "159", "lowerAbs": "179", "hips": "187", "leftArm": "54", "rightArm": "55", "leftThigh": "97", "rightThigh": "97"}'::jsonb),
('MSXPH111', 'PH11', sd('2026-11-13'), 'Hossam Ali', '{"neck": "43", "chest": "166", "upperAbs": "172", "waist": "158", "lowerAbs": "177", "hips": "186", "leftArm": "54", "rightArm": "54", "leftThigh": "96", "rightThigh": "96"}'::jsonb),
('MSXPH112', 'PH11', sd('2026-11-27'), 'Hossam Ali', '{"neck": "42", "chest": "164", "upperAbs": "170", "waist": "156", "lowerAbs": "176", "hips": "184", "leftArm": "53", "rightArm": "54", "leftThigh": "95", "rightThigh": "95"}'::jsonb),
('MSXPH120', 'PH12', sd('2026-11-04'), 'Hossam Ali', '{"neck": "41", "chest": "110", "upperAbs": "114", "waist": "112", "lowerAbs": "118", "hips": "114", "leftArm": "36", "rightArm": "36", "leftThigh": "64", "rightThigh": "64"}'::jsonb),
('MSXPH121', 'PH12', sd('2026-11-20'), 'Hossam Ali', '{"neck": "40", "chest": "109", "upperAbs": "113", "waist": "111", "lowerAbs": "116", "hips": "113", "leftArm": "35", "rightArm": "36", "leftThigh": "63", "rightThigh": "63"}'::jsonb),
('MSXPH130', 'PH13', sd('2026-10-03'), 'Hossam Ali', '{"neck": "42", "chest": "117", "upperAbs": "121", "waist": "119", "lowerAbs": "125", "hips": "121", "leftArm": "38", "rightArm": "38", "leftThigh": "67", "rightThigh": "68"}'::jsonb),
('MSXPH132', 'PH13', sd('2026-11-08'), 'Hossam Ali', '{"neck": "39", "chest": "103", "upperAbs": "106", "waist": "104", "lowerAbs": "110", "hips": "106", "leftArm": "33", "rightArm": "33", "leftThigh": "59", "rightThigh": "60"}'::jsonb),
('MSXPH140', 'PH14', sd('2026-08-14'), 'Hossam Ali', '{"neck": "43", "chest": "165", "upperAbs": "171", "waist": "157", "lowerAbs": "176", "hips": "185", "leftArm": "53", "rightArm": "54", "leftThigh": "95", "rightThigh": "96"}'::jsonb),
('MSXPH141', 'PH14', sd('2026-10-09'), 'Hossam Ali', '{"neck": "42", "chest": "162", "upperAbs": "168", "waist": "154", "lowerAbs": "174", "hips": "182", "leftArm": "52", "rightArm": "53", "leftThigh": "94", "rightThigh": "94"}'::jsonb),
('MSXPH142', 'PH14', sd('2026-11-06'), 'Hossam Ali', '{"neck": "41", "chest": "157", "upperAbs": "162", "waist": "149", "lowerAbs": "167", "hips": "175", "leftArm": "50", "rightArm": "51", "leftThigh": "90", "rightThigh": "91"}'::jsonb),
('MSXPH150', 'PH15', sd('2026-08-20'), 'Hossam Ali', '{"neck": "40", "chest": "109", "upperAbs": "113", "waist": "111", "lowerAbs": "117", "hips": "113", "leftArm": "35", "rightArm": "36", "leftThigh": "63", "rightThigh": "64"}'::jsonb),
('MSXPH151', 'PH15', sd('2026-10-15'), 'Hossam Ali', '{"neck": "40", "chest": "105", "upperAbs": "108", "waist": "106", "lowerAbs": "112", "hips": "108", "leftArm": "34", "rightArm": "34", "leftThigh": "60", "rightThigh": "61"}'::jsonb),
('MSXPH152', 'PH15', sd('2026-11-12'), 'Hossam Ali', '{"neck": "40", "chest": "106", "upperAbs": "110", "waist": "108", "lowerAbs": "113", "hips": "110", "leftArm": "34", "rightArm": "35", "leftThigh": "61", "rightThigh": "62"}'::jsonb),
('MSXPH160', 'PH16', sd('2026-11-12'), 'Hossam Ali', '{"neck": "43", "chest": "165", "upperAbs": "171", "waist": "157", "lowerAbs": "176", "hips": "185", "leftArm": "53", "rightArm": "54", "leftThigh": "95", "rightThigh": "96"}'::jsonb),
('MSXPH162', 'PH16', sd('2026-11-24'), 'Hossam Ali', '{"neck": "42", "chest": "164", "upperAbs": "170", "waist": "156", "lowerAbs": "176", "hips": "184", "leftArm": "53", "rightArm": "54", "leftThigh": "95", "rightThigh": "95"}'::jsonb),
('MSXPH170', 'PH17', sd('2026-09-21'), 'Hossam Ali', '{"neck": "41", "chest": "152", "upperAbs": "157", "waist": "144", "lowerAbs": "163", "hips": "170", "leftArm": "49", "rightArm": "50", "leftThigh": "88", "rightThigh": "88"}'::jsonb),
('MSXPH171', 'PH17', sd('2026-11-04'), 'Hossam Ali', '{"neck": "41", "chest": "150", "upperAbs": "155", "waist": "142", "lowerAbs": "160", "hips": "168", "leftArm": "48", "rightArm": "49", "leftThigh": "86", "rightThigh": "87"}'::jsonb),
('MSXPH172', 'PH17', sd('2026-11-26'), 'Hossam Ali', '{"neck": "40", "chest": "148", "upperAbs": "153", "waist": "141", "lowerAbs": "158", "hips": "166", "leftArm": "48", "rightArm": "48", "leftThigh": "85", "rightThigh": "86"}'::jsonb),
('MSXPH180', 'PH18', sd('2026-09-02'), 'Hossam Ali', '{"neck": "43", "chest": "171", "upperAbs": "177", "waist": "162", "lowerAbs": "183", "hips": "191", "leftArm": "55", "rightArm": "56", "leftThigh": "99", "rightThigh": "99"}'::jsonb),
('MSXPH181', 'PH18', sd('2026-10-28'), 'Hossam Ali', '{"neck": "43", "chest": "166", "upperAbs": "172", "waist": "157", "lowerAbs": "177", "hips": "186", "leftArm": "53", "rightArm": "54", "leftThigh": "96", "rightThigh": "96"}'::jsonb),
('MSXPH182', 'PH18', sd('2026-11-25'), 'Hossam Ali', '{"neck": "43", "chest": "165", "upperAbs": "171", "waist": "157", "lowerAbs": "177", "hips": "185", "leftArm": "53", "rightArm": "54", "leftThigh": "95", "rightThigh": "96"}'::jsonb);
insert into lab_results (id, patient_id, date, timepoint, lab, file_url, by_name, values, comment) values
('LRP1pre', 'P1', sd('2026-10-02'), 'Pre-op', 'Alfa Lab', 'alfa-lab-preop.pdf', 'Dr. Ahmed El Masry', '{"hgb": "12.1", "iron": "58", "transferrin": "340", "ferritin": "34", "ca": "9.1", "ica": "1.2", "pth": "72", "vitd": "14", "mg": "1.9", "zinc": "74", "b12": "310", "alb": "4.1", "alt": "48", "ast": "36", "creat": "0.8", "urea": "28", "hba1c": "7.8", "tsh": "2.3"}'::jsonb, null),
('LRP1b', 'P1', sd('2026-11-13'), '1 month', 'Al Borg Lab', 'alborg-1m.pdf', 'Dr. Ahmed El Masry', '{"hgb": "11.6", "iron": "135", "transferrin": "319", "ferritin": "22", "ca": "9.0", "ica": "1.3", "pth": "29", "vitd": "24", "mg": "2", "zinc": "83", "b12": "285", "alb": "3.7", "alt": "31", "ast": "27", "creat": "0.7", "urea": "34", "hba1c": "6.4", "tsh": "2.9"}'::jsonb, 'Good response. Recheck at 3 months.'),
('LRXP2Preop', 'P2', sd('2026-11-28'), 'Pre-op', 'Al Borg Lab', null, 'Dr. Karim Adel', '{"hgb": "15", "iron": "142", "transferrin": "311", "ferritin": "286", "ca": "9.4", "ica": "1.2", "pth": "41", "vitd": "21", "mg": "2", "zinc": "81", "b12": "600", "alb": "4", "alt": "67", "ast": "26", "creat": "0.8", "urea": "37", "hba1c": "4.5", "tsh": "1.9"}'::jsonb, null),
('LRXP3Preop', 'P3', sd('2026-09-17'), 'Pre-op', 'Al Mokhtabar', null, 'Dr. Ahmed El Masry', '{"hgb": "14", "iron": "141", "transferrin": "285", "ferritin": "8.9", "ca": "9", "ica": "1.2", "pth": "33", "vitd": "19", "mg": "1.8", "zinc": "78", "b12": "655", "alb": "4.2", "alt": "32", "ast": "30", "creat": "0.8", "urea": "27", "hba1c": "7.3", "tsh": "2.3"}'::jsonb, null),
('LRP4pre', 'P4', sd('2026-06-23'), 'Pre-op', 'Alfa Lab', null, 'Dr. Ahmed El Masry', '{"hgb": "13.4", "iron": "92", "transferrin": "250", "ferritin": "255", "ca": "9.4", "ica": "1.2", "pth": "44", "vitd": "24", "mg": "2.1", "zinc": "98", "b12": "502", "alb": "4.4", "alt": "62", "ast": "20", "creat": "1", "urea": "35", "hba1c": "5.6", "tsh": "2.8"}'::jsonb, null),
('LRVP41', 'P4', sd('2026-07-31'), '1 month', 'Al Mokhtabar', null, 'Nurse Salma', '{"hgb": "13.5", "iron": "82", "transferrin": "281", "ferritin": "75", "ca": "9.1", "ica": "1.2", "pth": "57", "vitd": "23", "mg": "2.1", "zinc": "76", "b12": "347", "alb": "4.3", "alt": "38", "ast": "33", "creat": "0.9", "urea": "24", "hba1c": "5.7", "tsh": "1.8"}'::jsonb, null),
('LRVP42', 'P4', sd('2026-09-29'), '3 months', 'Al Borg', null, 'Nurse Salma', '{"hgb": "13.1", "iron": "75", "transferrin": "245", "ferritin": "64", "ca": "9.3", "ica": "1.2", "pth": "58", "vitd": "29", "mg": "1.9", "zinc": "66", "b12": "356", "alb": "4.1", "alt": "32", "ast": "25", "creat": "0.8", "urea": "25", "hba1c": "5.5", "tsh": "1.8"}'::jsonb, null),
('LRXP5Preop', 'P5', sd('2026-09-17'), 'Pre-op', 'Al Borg Lab', null, 'Dr. Mona Farouk', '{"hgb": "14", "iron": "120", "transferrin": "296", "ferritin": "88", "ca": "9.4", "ica": "1.2", "pth": "31", "vitd": "27", "mg": "1.8", "zinc": "90", "b12": "583", "alb": "3.9", "alt": "26", "ast": "21", "creat": "0.8", "urea": "23", "hba1c": "5.1", "tsh": "2.3"}'::jsonb, null),
('LRXP6Preop', 'P6', sd('2026-11-17'), 'Pre-op', 'Al Mokhtabar', null, 'Dr. Karim Adel', '{"hgb": "14", "iron": "100", "transferrin": "302", "ferritin": "9.5", "ca": "9.7", "ica": "1.2", "pth": "46", "vitd": "20", "mg": "2", "zinc": "77", "b12": "393", "alb": "4.2", "alt": "37", "ast": "32", "creat": "1", "urea": "26", "hba1c": "4.7", "tsh": "2.6"}'::jsonb, null),
('LRS0', 'PH0', sd('2026-11-24'), 'Pre-op', 'Alfa Lab', null, 'Nurse Salma', '{"hgb": "13.1", "iron": "113", "transferrin": "276", "ferritin": "199", "ca": "9", "ica": "1.2", "pth": "33", "vitd": "19", "mg": "2", "zinc": "87", "b12": "665", "alb": "4.6", "alt": "26", "ast": "28", "creat": "1", "urea": "24", "hba1c": "5.6", "tsh": "2.1"}'::jsonb, null),
('LRVPH10', 'PH1', sd('2026-09-08'), 'Pre-op', 'Al Borg', null, 'Nurse Salma', '{"hgb": "13.4", "iron": "82", "transferrin": "245", "ferritin": "105", "ca": "9.5", "ica": "1.2", "pth": "44", "vitd": "23", "mg": "2.1", "zinc": "77", "b12": "413", "alb": "4.2", "alt": "41", "ast": "30", "creat": "0.9", "urea": "33", "hba1c": "6", "tsh": "2.1"}'::jsonb, null),
('LRVPH11', 'PH1', sd('2026-10-15'), '1 month', 'Al Mokhtabar', null, 'Nurse Salma', '{"hgb": "13", "iron": "85", "transferrin": "241", "ferritin": "70", "ca": "9.2", "ica": "1.2", "pth": "51", "vitd": "27", "mg": "2", "zinc": "74", "b12": "364", "alb": "4.2", "alt": "36", "ast": "27", "creat": "0.9", "urea": "23", "hba1c": "6", "tsh": "2.2"}'::jsonb, null),
('LRVPH20', 'PH2', sd('2026-10-26'), 'Pre-op', 'Al Mokhtabar', null, 'Nurse Salma', '{"hgb": "13.3", "iron": "95", "transferrin": "256", "ferritin": "101", "ca": "9.5", "ica": "1.3", "pth": "54", "vitd": "20", "mg": "2", "zinc": "83", "b12": "426", "alb": "4.3", "alt": "40", "ast": "36", "creat": "0.8", "urea": "35", "hba1c": "6", "tsh": "2.1"}'::jsonb, null),
('LRXPH3Preop', 'PH3', sd('2026-10-08'), 'Pre-op', 'Alfa Lab', null, 'Dr. Karim Adel', '{"hgb": "15", "iron": "132", "transferrin": "255", "ferritin": "199", "ca": "9.6", "ica": "1.3", "pth": "44", "vitd": "67", "mg": "2", "zinc": "95", "b12": "524", "alb": "4.5", "alt": "30", "ast": "29", "creat": "0.8", "urea": "26", "hba1c": "7.4", "tsh": "2.2"}'::jsonb, null),
('LRVPH40', 'PH4', sd('2026-09-26'), 'Pre-op', 'Al Borg', null, 'Nurse Salma', '{"hgb": "12.3", "iron": "88", "transferrin": "279", "ferritin": "68", "ca": "9.6", "ica": "1.2", "pth": "44", "vitd": "22", "mg": "2", "zinc": "83", "b12": "434", "alb": "4.1", "alt": "45", "ast": "36", "creat": "0.8", "urea": "37", "hba1c": "6.1", "tsh": "1.9"}'::jsonb, null),
('LRVPH41', 'PH4', sd('2026-11-02'), '1 month', 'Al Borg', null, 'Nurse Salma', '{"hgb": "11.7", "iron": "91", "transferrin": "261", "ferritin": "53", "ca": "9.5", "ica": "1.2", "pth": "49", "vitd": "22", "mg": "1.9", "zinc": "71", "b12": "364", "alb": "4.3", "alt": "41", "ast": "32", "creat": "0.9", "urea": "31", "hba1c": "6", "tsh": "2.1"}'::jsonb, null),
('LRVPH50', 'PH5', sd('2026-08-26'), 'Pre-op', 'Al Borg', null, 'Nurse Salma', '{"hgb": "12.9", "iron": "91", "transferrin": "291", "ferritin": "68", "ca": "9.5", "ica": "1.2", "pth": "50", "vitd": "18", "mg": "2.1", "zinc": "86", "b12": "406", "alb": "4.3", "alt": "42", "ast": "37", "creat": "0.9", "urea": "36", "hba1c": "6.1", "tsh": "2.1"}'::jsonb, null),
('LRVPH51', 'PH5', sd('2026-10-02'), '1 month', 'Alfa Lab', null, 'Nurse Salma', '{"hgb": "11.7", "iron": "85", "transferrin": "245", "ferritin": "55", "ca": "9.3", "ica": "1.2", "pth": "54", "vitd": "27", "mg": "1.9", "zinc": "78", "b12": "352", "alb": "4.4", "alt": "34", "ast": "28", "creat": "0.9", "urea": "32", "hba1c": "5.8", "tsh": "2.5"}'::jsonb, null),
('LRVPH60', 'PH6', sd('2026-09-17'), 'Pre-op', 'Al Borg', null, 'Nurse Salma', '{"hgb": "12.7", "iron": "89", "transferrin": "302", "ferritin": "84", "ca": "9.6", "ica": "1.3", "pth": "47", "vitd": "16", "mg": "2", "zinc": "85", "b12": "430", "alb": "4.3", "alt": "44", "ast": "31", "creat": "0.8", "urea": "33", "hba1c": "6.2", "tsh": "2.1"}'::jsonb, null),
('LRVPH61', 'PH6', sd('2026-10-24'), '1 month', 'Alfa Lab', null, 'Nurse Salma', '{"hgb": "13", "iron": "75", "transferrin": "303", "ferritin": "91", "ca": "9.4", "ica": "1.2", "pth": "49", "vitd": "28", "mg": "2", "zinc": "74", "b12": "407", "alb": "4.2", "alt": "42", "ast": "28", "creat": "0.8", "urea": "32", "hba1c": "5.8", "tsh": "2.4"}'::jsonb, null),
('LRVPH70', 'PH7', sd('2026-09-12'), 'Pre-op', 'Al Mokhtabar', null, 'Nurse Salma', '{"hgb": "12.8", "iron": "87", "transferrin": "314", "ferritin": "72", "ca": "9.4", "ica": "1.2", "pth": "44", "vitd": "18", "mg": "2", "zinc": "76", "b12": "454", "alb": "4.3", "alt": "45", "ast": "31", "creat": "0.9", "urea": "32", "hba1c": "6", "tsh": "1.8"}'::jsonb, null),
('LRVPH71', 'PH7', sd('2026-10-19'), '1 month', 'Alfa Lab', null, 'Nurse Salma', '{"hgb": "12.4", "iron": "78", "transferrin": "276", "ferritin": "63", "ca": "9.2", "ica": "1.2", "pth": "58", "vitd": "25", "mg": "2", "zinc": "80", "b12": "415", "alb": "4.2", "alt": "37", "ast": "29", "creat": "0.8", "urea": "27", "hba1c": "5.9", "tsh": "2.5"}'::jsonb, null),
('LRXPH8Preop', 'PH8', sd('2026-11-25'), 'Pre-op', 'Al Mokhtabar', null, 'Dr. Ahmed El Masry', '{"hgb": "15", "iron": "91", "transferrin": "256", "ferritin": "184", "ca": "9.1", "ica": "1.2", "pth": "34", "vitd": "16", "mg": "1.9", "zinc": "97", "b12": "553", "alb": "4", "alt": "36", "ast": "30", "creat": "1", "urea": "37", "hba1c": "7.9", "tsh": "1.9"}'::jsonb, null),
('LRVPH90', 'PH9', sd('2026-11-08'), 'Pre-op', 'Al Borg', null, 'Nurse Salma', '{"hgb": "12.7", "iron": "87", "transferrin": "257", "ferritin": "65", "ca": "9.2", "ica": "1.2", "pth": "50", "vitd": "17", "mg": "2", "zinc": "78", "b12": "425", "alb": "4.5", "alt": "49", "ast": "31", "creat": "0.9", "urea": "27", "hba1c": "6.2", "tsh": "2.5"}'::jsonb, null),
('LRVPH100', 'PH10', sd('2026-09-13'), 'Pre-op', 'Al Mokhtabar', null, 'Nurse Salma', '{"hgb": "13.4", "iron": "97", "transferrin": "268", "ferritin": "88", "ca": "9.6", "ica": "1.3", "pth": "52", "vitd": "18", "mg": "2.1", "zinc": "87", "b12": "456", "alb": "4.2", "alt": "49", "ast": "35", "creat": "0.9", "urea": "24", "hba1c": "6", "tsh": "2.3"}'::jsonb, null),
('LRVPH101', 'PH10', sd('2026-10-20'), '1 month', 'Al Mokhtabar', null, 'Nurse Salma', '{"hgb": "13.5", "iron": "82", "transferrin": "267", "ferritin": "86", "ca": "9.5", "ica": "1.2", "pth": "56", "vitd": "28", "mg": "2", "zinc": "78", "b12": "410", "alb": "4.1", "alt": "37", "ast": "34", "creat": "0.9", "urea": "31", "hba1c": "5.9", "tsh": "2.3"}'::jsonb, null),
('LRXPH11Preop', 'PH11', sd('2026-10-19'), 'Pre-op', 'Al Mokhtabar', null, 'Dr. Karim Adel', '{"hgb": "13", "iron": "109", "transferrin": "252", "ferritin": "10", "ca": "9.1", "ica": "1.2", "pth": "35", "vitd": "51", "mg": "1.9", "zinc": "94", "b12": "668", "alb": "4.2", "alt": "32", "ast": "20", "creat": "0.8", "urea": "29", "hba1c": "5.2", "tsh": "1.4"}'::jsonb, null),
('LRXPH12Preop', 'PH12', sd('2026-11-07'), 'Pre-op', 'Alfa Lab', null, 'Dr. Karim Adel', '{"hgb": "15", "iron": "134", "transferrin": "272", "ferritin": "199", "ca": "9.7", "ica": "1.2", "pth": "51", "vitd": "26", "mg": "2", "zinc": "91", "b12": "722", "alb": "3.9", "alt": "41", "ast": "30", "creat": "1", "urea": "37", "hba1c": "4.5", "tsh": "2"}'::jsonb, null),
('LRVPH130', 'PH13', sd('2026-10-02'), 'Pre-op', 'Al Mokhtabar', null, 'Nurse Salma', '{"hgb": "13.1", "iron": "91", "transferrin": "303", "ferritin": "95", "ca": "9.6", "ica": "1.2", "pth": "43", "vitd": "17", "mg": "2.1", "zinc": "79", "b12": "421", "alb": "4.3", "alt": "41", "ast": "33", "creat": "0.8", "urea": "32", "hba1c": "6.2", "tsh": "2.2"}'::jsonb, null),
('LRVPH131', 'PH13', sd('2026-11-08'), '1 month', 'Al Mokhtabar', null, 'Nurse Salma', '{"hgb": "12.8", "iron": "78", "transferrin": "276", "ferritin": "79", "ca": "9.6", "ica": "1.2", "pth": "52", "vitd": "27", "mg": "2", "zinc": "79", "b12": "416", "alb": "4.2", "alt": "42", "ast": "33", "creat": "0.8", "urea": "23", "hba1c": "6", "tsh": "1.9"}'::jsonb, null),
('LRXPH14Preop', 'PH14', sd('2026-08-17'), 'Pre-op', 'Al Mokhtabar', null, 'Dr. Ahmed El Masry', '{"hgb": "14", "iron": "128", "transferrin": "311", "ferritin": "99", "ca": "9.4", "ica": "1.2", "pth": "48", "vitd": "25", "mg": "1.9", "zinc": "96", "b12": "501", "alb": "4.3", "alt": "29", "ast": "23", "creat": "0.9", "urea": "28", "hba1c": "4.6", "tsh": "1.6"}'::jsonb, null),
('LRXPH15Preop', 'PH15', sd('2026-08-23'), 'Pre-op', 'Alfa Lab', null, 'Dr. Ahmed El Masry', '{"hgb": "16", "iron": "98", "transferrin": "251", "ferritin": "199", "ca": "9.4", "ica": "1.2", "pth": "37", "vitd": "61", "mg": "1.9", "zinc": "91", "b12": "567", "alb": "3.9", "alt": "72", "ast": "22", "creat": "0.8", "urea": "25", "hba1c": "4.4", "tsh": "2.6"}'::jsonb, null),
('LRXPH16Preop', 'PH16', sd('2026-11-15'), 'Pre-op', 'Al Borg Lab', null, 'Dr. Ahmed El Masry', '{"hgb": "13", "iron": "89", "transferrin": "317", "ferritin": "12", "ca": "9.4", "ica": "1.2", "pth": "28", "vitd": "27", "mg": "1.9", "zinc": "78", "b12": "436", "alb": "4.5", "alt": "29", "ast": "23", "creat": "0.9", "urea": "25", "hba1c": "5.1", "tsh": "2.9"}'::jsonb, null),
('LRXPH17Preop', 'PH17', sd('2026-09-24'), 'Pre-op', 'Al Mokhtabar', null, 'Dr. Karim Adel', '{"hgb": "14", "iron": "92", "transferrin": "290", "ferritin": "99", "ca": "9.5", "ica": "1.3", "pth": "41", "vitd": "56", "mg": "2", "zinc": "82", "b12": "630", "alb": "4.5", "alt": "62", "ast": "26", "creat": "0.9", "urea": "27", "hba1c": "4.9", "tsh": "1.8"}'::jsonb, null),
('LRXPH18Preop', 'PH18', sd('2026-09-05'), 'Pre-op', 'Alfa Lab', null, 'Dr. Karim Adel', '{"hgb": "14", "iron": "117", "transferrin": "310", "ferritin": "12", "ca": "9.7", "ica": "1.2", "pth": "29", "vitd": "22", "mg": "1.8", "zinc": "77", "b12": "431", "alb": "4.1", "alt": "72", "ast": "32", "creat": "0.8", "urea": "37", "hba1c": "4.4", "tsh": "1.4"}'::jsonb, null);
insert into prescriptions (id, patient_id, date, by_name, status, lines) values
('RX1', 'P1', sd('2026-10-13'), 'Dr. Ahmed El Masry', 'Active', '[{"name": "Omeprazole 40 mg", "dose": "1 capsule", "freq": "Once daily before breakfast", "dur": "3 months", "note": ""}, {"name": "Bariatric multivitamin", "dose": "1 tablet", "freq": "Once daily", "dur": "Lifelong", "note": "Chewable for first month"}, {"name": "Calcium citrate + Vitamin D3", "dose": "500 mg", "freq": "Twice daily", "dur": "Lifelong", "note": "2 hours apart from iron"}]'::jsonb),
('RX2', 'P1', sd('2026-10-13'), 'Dr. Ahmed El Masry', 'Stopped', '[{"name": "Enoxaparin (Clexane) 40 mg", "dose": "40 mg SC", "freq": "Once daily", "dur": "2 weeks", "note": ""}]'::jsonb),
('RXXP2', 'P2', sd('2026-11-30'), 'Dr. Karim Adel', 'Active', '[{"name": "Vitamin D3 50,000 IU", "dose": "1 capsule", "freq": "Once weekly", "dur": "8 weeks", "note": "Low vitamin D on labs"}, {"name": "Omeprazole 20 mg", "dose": "1 capsule", "freq": "Once daily before breakfast", "dur": "2 weeks before surgery", "note": ""}, {"name": "Low-calorie liver-shrinking diet", "dose": "—", "freq": "Daily", "dur": "2 weeks before surgery", "note": "Nutritionist plan attached"}]'::jsonb),
('RXXP3', 'P3', sd('2026-09-19'), 'Dr. Ahmed El Masry', 'Active', '[{"name": "Vitamin D3 50,000 IU", "dose": "1 capsule", "freq": "Once weekly", "dur": "8 weeks", "note": "Low vitamin D on labs"}, {"name": "Omeprazole 20 mg", "dose": "1 capsule", "freq": "Once daily before breakfast", "dur": "2 weeks before surgery", "note": ""}, {"name": "Low-calorie liver-shrinking diet", "dose": "—", "freq": "Daily", "dur": "2 weeks before surgery", "note": "Nutritionist plan attached"}]'::jsonb),
('RXXP4', 'P4', sd('2026-07-02'), 'Dr. Ahmed El Masry', 'Active', '[{"name": "Omeprazole 40 mg", "dose": "1 capsule", "freq": "Once daily before breakfast", "dur": "3 months", "note": ""}, {"name": "Bariatric multivitamin", "dose": "1 tablet", "freq": "Once daily", "dur": "Lifelong", "note": "Chewable for the first month"}, {"name": "Calcium citrate + Vitamin D3", "dose": "500 mg", "freq": "Twice daily", "dur": "Lifelong", "note": "2 hours apart from iron"}, {"name": "Enoxaparin 40 mg", "dose": "1 injection", "freq": "Once daily", "dur": "10 days", "note": "Start the evening after surgery"}]'::jsonb),
('RXYP4', 'P4', sd('2026-08-30'), 'Dr. Ahmed El Masry', 'Active', '[{"name": "Ferrous fumarate 200 mg", "dose": "1 tablet", "freq": "Once daily", "dur": "3 months", "note": "Take with orange juice"}, {"name": "Vitamin B12 1000 mcg", "dose": "1 injection", "freq": "Monthly", "dur": "Lifelong", "note": ""}]'::jsonb),
('RXXP5', 'P5', sd('2026-09-19'), 'Dr. Mona Farouk', 'Active', '[{"name": "Vitamin D3 50,000 IU", "dose": "1 capsule", "freq": "Once weekly", "dur": "8 weeks", "note": "Low vitamin D on labs"}, {"name": "Omeprazole 20 mg", "dose": "1 capsule", "freq": "Once daily before breakfast", "dur": "2 weeks before surgery", "note": ""}, {"name": "Low-calorie liver-shrinking diet", "dose": "—", "freq": "Daily", "dur": "2 weeks before surgery", "note": "Nutritionist plan attached"}]'::jsonb),
('RXXP6', 'P6', sd('2026-11-19'), 'Dr. Karim Adel', 'Active', '[{"name": "Vitamin D3 50,000 IU", "dose": "1 capsule", "freq": "Once weekly", "dur": "8 weeks", "note": "Low vitamin D on labs"}, {"name": "Omeprazole 20 mg", "dose": "1 capsule", "freq": "Once daily before breakfast", "dur": "2 weeks before surgery", "note": ""}, {"name": "Low-calorie liver-shrinking diet", "dose": "—", "freq": "Daily", "dur": "2 weeks before surgery", "note": "Nutritionist plan attached"}]'::jsonb),
('RXXPH0', 'PH0', sd('2026-11-26'), 'Dr. Karim Adel', 'Active', '[{"name": "Vitamin D3 50,000 IU", "dose": "1 capsule", "freq": "Once weekly", "dur": "8 weeks", "note": "Low vitamin D on labs"}, {"name": "Omeprazole 20 mg", "dose": "1 capsule", "freq": "Once daily before breakfast", "dur": "2 weeks before surgery", "note": ""}, {"name": "Low-calorie liver-shrinking diet", "dose": "—", "freq": "Daily", "dur": "2 weeks before surgery", "note": "Nutritionist plan attached"}]'::jsonb),
('RXXPH1', 'PH1', sd('2026-09-16'), 'Dr. Karim Adel', 'Active', '[{"name": "Omeprazole 40 mg", "dose": "1 capsule", "freq": "Once daily before breakfast", "dur": "3 months", "note": ""}, {"name": "Bariatric multivitamin", "dose": "1 tablet", "freq": "Once daily", "dur": "Lifelong", "note": "Chewable for the first month"}, {"name": "Calcium citrate + Vitamin D3", "dose": "500 mg", "freq": "Twice daily", "dur": "Lifelong", "note": "2 hours apart from iron"}, {"name": "Enoxaparin 40 mg", "dose": "1 injection", "freq": "Once daily", "dur": "10 days", "note": "Start the evening after surgery"}]'::jsonb),
('RXYPH1', 'PH1', sd('2026-11-14'), 'Dr. Karim Adel', 'Active', '[{"name": "Ferrous fumarate 200 mg", "dose": "1 tablet", "freq": "Once daily", "dur": "3 months", "note": "Take with orange juice"}, {"name": "Vitamin B12 1000 mcg", "dose": "1 injection", "freq": "Monthly", "dur": "Lifelong", "note": ""}]'::jsonb),
('RXXPH2', 'PH2', sd('2026-11-03'), 'Dr. Ahmed El Masry', 'Active', '[{"name": "Omeprazole 40 mg", "dose": "1 capsule", "freq": "Once daily before breakfast", "dur": "3 months", "note": ""}, {"name": "Bariatric multivitamin", "dose": "1 tablet", "freq": "Once daily", "dur": "Lifelong", "note": "Chewable for the first month"}, {"name": "Calcium citrate + Vitamin D3", "dose": "500 mg", "freq": "Twice daily", "dur": "Lifelong", "note": "2 hours apart from iron"}, {"name": "Enoxaparin 40 mg", "dose": "1 injection", "freq": "Once daily", "dur": "10 days", "note": "Start the evening after surgery"}]'::jsonb),
('RXXPH3', 'PH3', sd('2026-10-10'), 'Dr. Karim Adel', 'Active', '[{"name": "Vitamin D3 50,000 IU", "dose": "1 capsule", "freq": "Once weekly", "dur": "8 weeks", "note": "Low vitamin D on labs"}, {"name": "Omeprazole 20 mg", "dose": "1 capsule", "freq": "Once daily before breakfast", "dur": "2 weeks before surgery", "note": ""}, {"name": "Low-calorie liver-shrinking diet", "dose": "—", "freq": "Daily", "dur": "2 weeks before surgery", "note": "Nutritionist plan attached"}]'::jsonb),
('RXXPH4', 'PH4', sd('2026-10-04'), 'Dr. Ahmed El Masry', 'Active', '[{"name": "Omeprazole 40 mg", "dose": "1 capsule", "freq": "Once daily before breakfast", "dur": "3 months", "note": ""}, {"name": "Bariatric multivitamin", "dose": "1 tablet", "freq": "Once daily", "dur": "Lifelong", "note": "Chewable for the first month"}, {"name": "Calcium citrate + Vitamin D3", "dose": "500 mg", "freq": "Twice daily", "dur": "Lifelong", "note": "2 hours apart from iron"}, {"name": "Enoxaparin 40 mg", "dose": "1 injection", "freq": "Once daily", "dur": "10 days", "note": "Start the evening after surgery"}]'::jsonb),
('RXXPH5', 'PH5', sd('2026-09-03'), 'Dr. Ahmed El Masry', 'Active', '[{"name": "Omeprazole 40 mg", "dose": "1 capsule", "freq": "Once daily before breakfast", "dur": "3 months", "note": ""}, {"name": "Bariatric multivitamin", "dose": "1 tablet", "freq": "Once daily", "dur": "Lifelong", "note": "Chewable for the first month"}, {"name": "Calcium citrate + Vitamin D3", "dose": "500 mg", "freq": "Twice daily", "dur": "Lifelong", "note": "2 hours apart from iron"}, {"name": "Enoxaparin 40 mg", "dose": "1 injection", "freq": "Once daily", "dur": "10 days", "note": "Start the evening after surgery"}]'::jsonb),
('RXYPH5', 'PH5', sd('2026-11-01'), 'Dr. Ahmed El Masry', 'Active', '[{"name": "Ferrous fumarate 200 mg", "dose": "1 tablet", "freq": "Once daily", "dur": "3 months", "note": "Take with orange juice"}, {"name": "Vitamin B12 1000 mcg", "dose": "1 injection", "freq": "Monthly", "dur": "Lifelong", "note": ""}]'::jsonb),
('RXXPH6', 'PH6', sd('2026-09-25'), 'Dr. Ahmed El Masry', 'Active', '[{"name": "Omeprazole 40 mg", "dose": "1 capsule", "freq": "Once daily before breakfast", "dur": "3 months", "note": ""}, {"name": "Bariatric multivitamin", "dose": "1 tablet", "freq": "Once daily", "dur": "Lifelong", "note": "Chewable for the first month"}, {"name": "Calcium citrate + Vitamin D3", "dose": "500 mg", "freq": "Twice daily", "dur": "Lifelong", "note": "2 hours apart from iron"}, {"name": "Enoxaparin 40 mg", "dose": "1 injection", "freq": "Once daily", "dur": "10 days", "note": "Start the evening after surgery"}]'::jsonb),
('RXYPH6', 'PH6', sd('2026-11-23'), 'Dr. Ahmed El Masry', 'Active', '[{"name": "Ferrous fumarate 200 mg", "dose": "1 tablet", "freq": "Once daily", "dur": "3 months", "note": "Take with orange juice"}, {"name": "Vitamin B12 1000 mcg", "dose": "1 injection", "freq": "Monthly", "dur": "Lifelong", "note": ""}]'::jsonb),
('RXXPH7', 'PH7', sd('2026-09-20'), 'Dr. Ahmed El Masry', 'Active', '[{"name": "Omeprazole 40 mg", "dose": "1 capsule", "freq": "Once daily before breakfast", "dur": "3 months", "note": ""}, {"name": "Bariatric multivitamin", "dose": "1 tablet", "freq": "Once daily", "dur": "Lifelong", "note": "Chewable for the first month"}, {"name": "Calcium citrate + Vitamin D3", "dose": "500 mg", "freq": "Twice daily", "dur": "Lifelong", "note": "2 hours apart from iron"}, {"name": "Enoxaparin 40 mg", "dose": "1 injection", "freq": "Once daily", "dur": "10 days", "note": "Start the evening after surgery"}]'::jsonb),
('RXYPH7', 'PH7', sd('2026-11-18'), 'Dr. Ahmed El Masry', 'Active', '[{"name": "Ferrous fumarate 200 mg", "dose": "1 tablet", "freq": "Once daily", "dur": "3 months", "note": "Take with orange juice"}, {"name": "Vitamin B12 1000 mcg", "dose": "1 injection", "freq": "Monthly", "dur": "Lifelong", "note": ""}]'::jsonb),
('RXXPH8', 'PH8', sd('2026-11-27'), 'Dr. Ahmed El Masry', 'Active', '[{"name": "Vitamin D3 50,000 IU", "dose": "1 capsule", "freq": "Once weekly", "dur": "8 weeks", "note": "Low vitamin D on labs"}, {"name": "Omeprazole 20 mg", "dose": "1 capsule", "freq": "Once daily before breakfast", "dur": "2 weeks before surgery", "note": ""}, {"name": "Low-calorie liver-shrinking diet", "dose": "—", "freq": "Daily", "dur": "2 weeks before surgery", "note": "Nutritionist plan attached"}]'::jsonb),
('RXXPH9', 'PH9', sd('2026-11-16'), 'Dr. Karim Adel', 'Active', '[{"name": "Omeprazole 40 mg", "dose": "1 capsule", "freq": "Once daily before breakfast", "dur": "3 months", "note": ""}, {"name": "Bariatric multivitamin", "dose": "1 tablet", "freq": "Once daily", "dur": "Lifelong", "note": "Chewable for the first month"}, {"name": "Calcium citrate + Vitamin D3", "dose": "500 mg", "freq": "Twice daily", "dur": "Lifelong", "note": "2 hours apart from iron"}, {"name": "Enoxaparin 40 mg", "dose": "1 injection", "freq": "Once daily", "dur": "10 days", "note": "Start the evening after surgery"}]'::jsonb),
('RXXPH10', 'PH10', sd('2026-09-21'), 'Dr. Ahmed El Masry', 'Active', '[{"name": "Omeprazole 40 mg", "dose": "1 capsule", "freq": "Once daily before breakfast", "dur": "3 months", "note": ""}, {"name": "Bariatric multivitamin", "dose": "1 tablet", "freq": "Once daily", "dur": "Lifelong", "note": "Chewable for the first month"}, {"name": "Calcium citrate + Vitamin D3", "dose": "500 mg", "freq": "Twice daily", "dur": "Lifelong", "note": "2 hours apart from iron"}, {"name": "Enoxaparin 40 mg", "dose": "1 injection", "freq": "Once daily", "dur": "10 days", "note": "Start the evening after surgery"}]'::jsonb),
('RXYPH10', 'PH10', sd('2026-11-19'), 'Dr. Ahmed El Masry', 'Active', '[{"name": "Ferrous fumarate 200 mg", "dose": "1 tablet", "freq": "Once daily", "dur": "3 months", "note": "Take with orange juice"}, {"name": "Vitamin B12 1000 mcg", "dose": "1 injection", "freq": "Monthly", "dur": "Lifelong", "note": ""}]'::jsonb),
('RXXPH11', 'PH11', sd('2026-10-21'), 'Dr. Karim Adel', 'Active', '[{"name": "Vitamin D3 50,000 IU", "dose": "1 capsule", "freq": "Once weekly", "dur": "8 weeks", "note": "Low vitamin D on labs"}, {"name": "Omeprazole 20 mg", "dose": "1 capsule", "freq": "Once daily before breakfast", "dur": "2 weeks before surgery", "note": ""}, {"name": "Low-calorie liver-shrinking diet", "dose": "—", "freq": "Daily", "dur": "2 weeks before surgery", "note": "Nutritionist plan attached"}]'::jsonb),
('RXXPH12', 'PH12', sd('2026-11-09'), 'Dr. Karim Adel', 'Active', '[{"name": "Vitamin D3 50,000 IU", "dose": "1 capsule", "freq": "Once weekly", "dur": "8 weeks", "note": "Low vitamin D on labs"}, {"name": "Omeprazole 20 mg", "dose": "1 capsule", "freq": "Once daily before breakfast", "dur": "2 weeks before surgery", "note": ""}, {"name": "Low-calorie liver-shrinking diet", "dose": "—", "freq": "Daily", "dur": "2 weeks before surgery", "note": "Nutritionist plan attached"}]'::jsonb),
('RXXPH13', 'PH13', sd('2026-10-10'), 'Dr. Karim Adel', 'Active', '[{"name": "Omeprazole 40 mg", "dose": "1 capsule", "freq": "Once daily before breakfast", "dur": "3 months", "note": ""}, {"name": "Bariatric multivitamin", "dose": "1 tablet", "freq": "Once daily", "dur": "Lifelong", "note": "Chewable for the first month"}, {"name": "Calcium citrate + Vitamin D3", "dose": "500 mg", "freq": "Twice daily", "dur": "Lifelong", "note": "2 hours apart from iron"}, {"name": "Enoxaparin 40 mg", "dose": "1 injection", "freq": "Once daily", "dur": "10 days", "note": "Start the evening after surgery"}]'::jsonb),
('RXXPH14', 'PH14', sd('2026-08-19'), 'Dr. Ahmed El Masry', 'Active', '[{"name": "Vitamin D3 50,000 IU", "dose": "1 capsule", "freq": "Once weekly", "dur": "8 weeks", "note": "Low vitamin D on labs"}, {"name": "Omeprazole 20 mg", "dose": "1 capsule", "freq": "Once daily before breakfast", "dur": "2 weeks before surgery", "note": ""}, {"name": "Low-calorie liver-shrinking diet", "dose": "—", "freq": "Daily", "dur": "2 weeks before surgery", "note": "Nutritionist plan attached"}]'::jsonb),
('RXXPH15', 'PH15', sd('2026-08-25'), 'Dr. Ahmed El Masry', 'Active', '[{"name": "Vitamin D3 50,000 IU", "dose": "1 capsule", "freq": "Once weekly", "dur": "8 weeks", "note": "Low vitamin D on labs"}, {"name": "Omeprazole 20 mg", "dose": "1 capsule", "freq": "Once daily before breakfast", "dur": "2 weeks before surgery", "note": ""}, {"name": "Low-calorie liver-shrinking diet", "dose": "—", "freq": "Daily", "dur": "2 weeks before surgery", "note": "Nutritionist plan attached"}]'::jsonb),
('RXXPH16', 'PH16', sd('2026-11-17'), 'Dr. Ahmed El Masry', 'Active', '[{"name": "Vitamin D3 50,000 IU", "dose": "1 capsule", "freq": "Once weekly", "dur": "8 weeks", "note": "Low vitamin D on labs"}, {"name": "Omeprazole 20 mg", "dose": "1 capsule", "freq": "Once daily before breakfast", "dur": "2 weeks before surgery", "note": ""}, {"name": "Low-calorie liver-shrinking diet", "dose": "—", "freq": "Daily", "dur": "2 weeks before surgery", "note": "Nutritionist plan attached"}]'::jsonb),
('RXXPH17', 'PH17', sd('2026-09-26'), 'Dr. Karim Adel', 'Active', '[{"name": "Vitamin D3 50,000 IU", "dose": "1 capsule", "freq": "Once weekly", "dur": "8 weeks", "note": "Low vitamin D on labs"}, {"name": "Omeprazole 20 mg", "dose": "1 capsule", "freq": "Once daily before breakfast", "dur": "2 weeks before surgery", "note": ""}, {"name": "Low-calorie liver-shrinking diet", "dose": "—", "freq": "Daily", "dur": "2 weeks before surgery", "note": "Nutritionist plan attached"}]'::jsonb),
('RXXPH18', 'PH18', sd('2026-09-07'), 'Dr. Karim Adel', 'Active', '[{"name": "Vitamin D3 50,000 IU", "dose": "1 capsule", "freq": "Once weekly", "dur": "8 weeks", "note": "Low vitamin D on labs"}, {"name": "Omeprazole 20 mg", "dose": "1 capsule", "freq": "Once daily before breakfast", "dur": "2 weeks before surgery", "note": ""}, {"name": "Low-calorie liver-shrinking diet", "dose": "—", "freq": "Daily", "dur": "2 weeks before surgery", "note": "Nutritionist plan attached"}]'::jsonb);
insert into preop_assessments (id, patient_id, date, by_name, signed_by, signed_at, data) values
('PQP1', 'P1', sd('2026-10-04'), 'Dr. Ahmed El Masry', 'Dr. Ahmed El Masry', sts('2026-10-04T12:30'), '{"done": true, "signedBy": "Dr. Ahmed El Masry", "signedAt": "2026-10-04T12:30", "marital": "Married", "children": "2", "occupation": "Teacher", "habits": [], "weight": "118", "height": "165", "obeseSince": "Adolescence", "knowOthers": "Yes", "othersOk": "Yes", "prevSurg": "No", "balloon": "No", "attempts": "Yes", "attemptAge": "25, 31", "program": "Keto, gym", "supervised": "No", "maxLoss": "12", "activity": "No", "sweet": "Yes", "meals": "Frequent", "fastfood": "Yes", "soda": "Yes", "hypertension": "No", "sleep_apnea": "Yes", "gerd_heartburn": "Yes", "knee_pain": "Yes", "dm": "Yes", "dmYear": "2019", "dmType": "Type 2", "oral": "Yes", "oralDur": "5 years", "oralDose": "Metformin 1000 mg twice daily", "insulin": "No", "thyroid": "No", "allergy": "No", "functional": "Can climb 1 floor without resting", "surgHist": [["C-section", "2015", "Spinal", "None"]], "meds": [["Metformin", "1000 mg", "Twice daily", "Diabetes"]], "interest": ["Sleeve gastrectomy"], "reason": "Recommended by a friend", "expectLoss": "40", "minLoss": "20", "goalW": "75", "media": "No", "conclusion": "BMI 43.3 with T2DM, OSA and GERD symptoms. Fit for surgery after endoscopy.", "candidate": "Sleeve gastrectomy"}'::jsonb),
('PQP4', 'P4', sd('2026-06-21'), 'Dr. Ahmed El Masry', 'Dr. Ahmed El Masry', sts('2026-06-21T11:00'), '{"done": true, "signedBy": "Dr. Ahmed El Masry", "signedAt": "2026-06-21T11:00", "weight": "142", "height": "172", "prevSurg": "No", "balloon": "Yes", "balloonDate": "2021-03-01", "balloonRemoval": "2021-09-01", "balloonBefore": "130", "balloonAfter": "118", "interest": ["Gastric bypass"], "conclusion": "Weight regain after balloon. Candidate for bypass.", "candidate": "Gastric bypass (RYGB)"}'::jsonb),
('PQXP5', 'P5', sd('2026-09-19'), 'Dr. Mona Farouk', 'Dr. Mona Farouk', sts('2026-09-19T12:00'), '{"candidate": "Sleeve gastrectomy", "conclusion": "Fit for surgery after 2-week liver diet."}'::jsonb),
('PQS0', 'PH0', sd('2026-11-25'), 'Dr. Karim Adel', 'Dr. Karim Adel', sts('2026-11-25T12:00'), '{"candidate": "Sleeve gastrectomy", "conclusion": "Fit for surgery."}'::jsonb),
('PQH2', 'PH1', sd('2026-09-09'), 'Dr. Karim Adel', 'Dr. Karim Adel', sts('2026-09-09T12:00'), '{"candidate": "Sleeve gastrectomy", "conclusion": "Fit for surgery."}'::jsonb),
('PQH3', 'PH2', sd('2026-10-27'), 'Dr. Ahmed El Masry', 'Dr. Ahmed El Masry', sts('2026-10-27T12:00'), '{"candidate": "Sleeve gastrectomy", "conclusion": "Fit for surgery."}'::jsonb),
('PQH5', 'PH4', sd('2026-09-27'), 'Dr. Ahmed El Masry', 'Dr. Ahmed El Masry', sts('2026-09-27T12:00'), '{"candidate": "Sleeve gastrectomy", "conclusion": "Fit for surgery."}'::jsonb),
('PQH6', 'PH5', sd('2026-08-27'), 'Dr. Ahmed El Masry', 'Dr. Ahmed El Masry', sts('2026-08-27T12:00'), '{"candidate": "Sleeve gastrectomy", "conclusion": "Fit for surgery."}'::jsonb),
('PQH7', 'PH6', sd('2026-09-18'), 'Dr. Ahmed El Masry', 'Dr. Ahmed El Masry', sts('2026-09-18T12:00'), '{"candidate": "Sleeve gastrectomy", "conclusion": "Fit for surgery."}'::jsonb),
('PQH8', 'PH7', sd('2026-09-13'), 'Dr. Ahmed El Masry', 'Dr. Ahmed El Masry', sts('2026-09-13T12:00'), '{"candidate": "Sleeve gastrectomy", "conclusion": "Fit for surgery."}'::jsonb),
('PQXPH8', 'PH8', sd('2026-11-27'), 'Dr. Ahmed El Masry', 'Dr. Ahmed El Masry', sts('2026-11-27T12:00'), '{"candidate": "Sleeve gastrectomy", "conclusion": "Fit for surgery after 2-week liver diet."}'::jsonb),
('PQH10', 'PH9', sd('2026-11-09'), 'Dr. Karim Adel', 'Dr. Karim Adel', sts('2026-11-09T12:00'), '{"candidate": "Sleeve gastrectomy", "conclusion": "Fit for surgery."}'::jsonb),
('PQH11', 'PH10', sd('2026-09-14'), 'Dr. Ahmed El Masry', 'Dr. Ahmed El Masry', sts('2026-09-14T12:00'), '{"candidate": "Sleeve gastrectomy", "conclusion": "Fit for surgery."}'::jsonb),
('PQXPH12', 'PH12', sd('2026-11-09'), 'Dr. Karim Adel', 'Dr. Karim Adel', sts('2026-11-09T12:00'), '{"candidate": "Sleeve gastrectomy", "conclusion": "Fit for surgery after 2-week liver diet."}'::jsonb),
('PQH14', 'PH13', sd('2026-10-03'), 'Dr. Karim Adel', 'Dr. Karim Adel', sts('2026-10-03T12:00'), '{"candidate": "Sleeve gastrectomy", "conclusion": "Fit for surgery."}'::jsonb),
('PQXPH14', 'PH14', sd('2026-08-19'), 'Dr. Ahmed El Masry', 'Dr. Ahmed El Masry', sts('2026-08-19T12:00'), '{"candidate": "Sleeve gastrectomy", "conclusion": "Fit for surgery after 2-week liver diet."}'::jsonb),
('PQXPH16', 'PH16', sd('2026-11-17'), 'Dr. Ahmed El Masry', 'Dr. Ahmed El Masry', sts('2026-11-17T12:00'), '{"candidate": "Sleeve gastrectomy", "conclusion": "Fit for surgery after 2-week liver diet."}'::jsonb),
('PQXPH18', 'PH18', sd('2026-09-07'), 'Dr. Karim Adel', 'Dr. Karim Adel', sts('2026-09-07T12:00'), '{"candidate": "Sleeve gastrectomy", "conclusion": "Fit for surgery after 2-week liver diet."}'::jsonb);
insert into postop_visits (id, patient_id, date, kind, by_name, data) values
('PO1', 'P1', sd('2026-10-29'), 'Surgeon', 'Dr. Ahmed El Masry', '{"date": "2026-10-29", "visitNo": "1", "weight": "109", "opType": "Sleeve gastrectomy", "nausea": "Behavioral", "reflux": "Few episodes, accepted", "hair": "None", "water": "1.5", "urine": "Clear urine", "diet": "Good", "exercise": "Walking", "whey": "1 scoop", "vitamins": [["Multivitamin", "Yes"], ["Calcium + D3", "Yes"]], "prevProb": ["DM"], "satisfied": "Yes", "patientIs": "Doing well, tolerating pureed diet.", "except": [["Mild reflux at night"]], "nb": "Continue PPI for 3 months."}'::jsonb),
('PO2', 'P1', sd('2026-11-12'), 'Nutrition', 'Dr. Mona Farouk', '{"date": "2026-11-12", "lossKg": "9", "lossWeeks": "4", "complaint": "Constipation", "git": "Bloating after meals", "intolerance": "Milk", "water": "1.2 L", "prefs": "Prefers chicken and yogurt", "protein": "55", "cNut": "Good", "cVit": "Good", "cAct": "Fair", "deficiency": "None suspected", "hormonal": "No", "depression": "No", "plan": "Soft diet stage 3, increase water to 2 L, add fiber supplement", "attention": "Protein intake below 60 g", "comment": "", "surgical": ""}'::jsonb),
('POXP40', 'P4', sd('2026-07-15'), 'Surgeon', 'Dr. Ahmed El Masry', '{"date": "2026-07-15", "visitNo": "1", "weight": "142", "opType": "Gastric bypass (RYGB)", "nausea": "Behavioral", "reflux": "Few episodes, accepted", "hair": "None", "water": "1.5", "urine": "Clear urine", "diet": "Fair", "exercise": "Walking", "whey": "1 scoop", "vitamins": [["Multivitamin", "Yes"], ["Calcium + D3", "Yes"]], "prevProb": [], "satisfied": "Yes", "patientIs": "Doing well, tolerating liquids.", "except": [], "nb": "Continue current plan."}'::jsonb),
('POXP41', 'P4', sd('2026-08-15'), 'Nutrition', 'Dr. Mona Farouk', '{"date": "2026-08-15", "visitNo": "2", "weight": "128", "opType": "Gastric bypass (RYGB)", "nausea": "None", "reflux": "None", "hair": "None", "water": "2", "urine": "Clear urine", "diet": "Good", "exercise": "Walking daily", "whey": "1 scoop", "vitamins": [["Multivitamin", "Yes"], ["Calcium + D3", "Yes"]], "prevProb": [], "satisfied": "Yes", "patientIs": "Tolerating soft diet, good protein intake.", "except": [], "nb": "Continue current plan."}'::jsonb),
('POXP42', 'P4', sd('2026-09-29'), 'Surgeon', 'Dr. Ahmed El Masry', '{"date": "2026-09-29", "visitNo": "3", "weight": "112", "opType": "Gastric bypass (RYGB)", "nausea": "None", "reflux": "None", "hair": "Mild hair loss", "water": "2.5", "urine": "Clear urine", "diet": "Good", "exercise": "Walking daily", "whey": "1 scoop", "vitamins": [["Multivitamin", "Yes"], ["Calcium + D3", "Sometimes"]], "prevProb": [], "satisfied": "Yes", "patientIs": "Very satisfied with the weight loss.", "except": [], "nb": "Check iron and B12 at the 3-month labs."}'::jsonb),
('POXPH10', 'PH1', sd('2026-09-29'), 'Surgeon', 'Dr. Karim Adel', '{"date": "2026-09-29", "visitNo": "1", "weight": "145", "opType": "Sleeve gastrectomy", "nausea": "Behavioral", "reflux": "Few episodes, accepted", "hair": "None", "water": "1.5", "urine": "Clear urine", "diet": "Fair", "exercise": "Walking", "whey": "1 scoop", "vitamins": [["Multivitamin", "Yes"], ["Calcium + D3", "Yes"]], "prevProb": [], "satisfied": "Yes", "patientIs": "Doing well, tolerating liquids.", "except": [], "nb": "Continue current plan."}'::jsonb),
('POXPH11', 'PH1', sd('2026-10-30'), 'Nutrition', 'Dr. Mona Farouk', '{"date": "2026-10-30", "visitNo": "2", "weight": "133", "opType": "Sleeve gastrectomy", "nausea": "None", "reflux": "None", "hair": "None", "water": "2", "urine": "Clear urine", "diet": "Good", "exercise": "Walking daily", "whey": "1 scoop", "vitamins": [["Multivitamin", "Yes"], ["Calcium + D3", "Yes"]], "prevProb": [], "satisfied": "Yes", "patientIs": "Tolerating soft diet, good protein intake.", "except": [], "nb": "Continue current plan."}'::jsonb),
('POXPH20', 'PH2', sd('2026-11-16'), 'Surgeon', 'Dr. Ahmed El Masry', '{"date": "2026-11-16", "visitNo": "1", "weight": "124", "opType": "Sleeve gastrectomy", "nausea": "Behavioral", "reflux": "Few episodes, accepted", "hair": "None", "water": "1.5", "urine": "Clear urine", "diet": "Fair", "exercise": "Walking", "whey": "1 scoop", "vitamins": [["Multivitamin", "Yes"], ["Calcium + D3", "Yes"]], "prevProb": [], "satisfied": "Yes", "patientIs": "Doing well, tolerating liquids.", "except": [], "nb": "Continue current plan."}'::jsonb),
('POXPH40', 'PH4', sd('2026-10-17'), 'Surgeon', 'Dr. Ahmed El Masry', '{"date": "2026-10-17", "visitNo": "1", "weight": "129", "opType": "Sleeve gastrectomy", "nausea": "Behavioral", "reflux": "Few episodes, accepted", "hair": "None", "water": "1.5", "urine": "Clear urine", "diet": "Fair", "exercise": "Walking", "whey": "1 scoop", "vitamins": [["Multivitamin", "Yes"], ["Calcium + D3", "Yes"]], "prevProb": [], "satisfied": "Yes", "patientIs": "Doing well, tolerating liquids.", "except": [], "nb": "Continue current plan."}'::jsonb),
('POXPH41', 'PH4', sd('2026-11-17'), 'Nutrition', 'Dr. Mona Farouk', '{"date": "2026-11-17", "visitNo": "2", "weight": "117", "opType": "Sleeve gastrectomy", "nausea": "None", "reflux": "None", "hair": "None", "water": "2", "urine": "Clear urine", "diet": "Good", "exercise": "Walking daily", "whey": "1 scoop", "vitamins": [["Multivitamin", "Yes"], ["Calcium + D3", "Yes"]], "prevProb": [], "satisfied": "Yes", "patientIs": "Tolerating soft diet, good protein intake.", "except": [], "nb": "Continue current plan."}'::jsonb),
('POXPH50', 'PH5', sd('2026-09-16'), 'Surgeon', 'Dr. Ahmed El Masry', '{"date": "2026-09-16", "visitNo": "1", "weight": "141", "opType": "Sleeve gastrectomy", "nausea": "Behavioral", "reflux": "Few episodes, accepted", "hair": "None", "water": "1.5", "urine": "Clear urine", "diet": "Fair", "exercise": "Walking", "whey": "1 scoop", "vitamins": [["Multivitamin", "Yes"], ["Calcium + D3", "Yes"]], "prevProb": [], "satisfied": "Yes", "patientIs": "Doing well, tolerating liquids.", "except": [], "nb": "Continue current plan."}'::jsonb),
('POXPH51', 'PH5', sd('2026-10-17'), 'Nutrition', 'Dr. Mona Farouk', '{"date": "2026-10-17", "visitNo": "2", "weight": "130", "opType": "Sleeve gastrectomy", "nausea": "None", "reflux": "None", "hair": "None", "water": "2", "urine": "Clear urine", "diet": "Good", "exercise": "Walking daily", "whey": "1 scoop", "vitamins": [["Multivitamin", "Yes"], ["Calcium + D3", "Yes"]], "prevProb": [], "satisfied": "Yes", "patientIs": "Tolerating soft diet, good protein intake.", "except": [], "nb": "Continue current plan."}'::jsonb),
('POXPH60', 'PH6', sd('2026-10-08'), 'Surgeon', 'Dr. Ahmed El Masry', '{"date": "2026-10-08", "visitNo": "1", "weight": "151", "opType": "Sleeve gastrectomy", "nausea": "Behavioral", "reflux": "Few episodes, accepted", "hair": "None", "water": "1.5", "urine": "Clear urine", "diet": "Fair", "exercise": "Walking", "whey": "1 scoop", "vitamins": [["Multivitamin", "Yes"], ["Calcium + D3", "Yes"]], "prevProb": [], "satisfied": "Yes", "patientIs": "Doing well, tolerating liquids.", "except": [], "nb": "Continue current plan."}'::jsonb),
('POXPH61', 'PH6', sd('2026-11-08'), 'Nutrition', 'Dr. Mona Farouk', '{"date": "2026-11-08", "visitNo": "2", "weight": "139", "opType": "Sleeve gastrectomy", "nausea": "None", "reflux": "None", "hair": "None", "water": "2", "urine": "Clear urine", "diet": "Good", "exercise": "Walking daily", "whey": "1 scoop", "vitamins": [["Multivitamin", "Yes"], ["Calcium + D3", "Yes"]], "prevProb": [], "satisfied": "Yes", "patientIs": "Tolerating soft diet, good protein intake.", "except": [], "nb": "Continue current plan."}'::jsonb),
('POXPH70', 'PH7', sd('2026-10-03'), 'Surgeon', 'Dr. Ahmed El Masry', '{"date": "2026-10-03", "visitNo": "1", "weight": "131", "opType": "Sleeve gastrectomy", "nausea": "Behavioral", "reflux": "Few episodes, accepted", "hair": "None", "water": "1.5", "urine": "Clear urine", "diet": "Fair", "exercise": "Walking", "whey": "1 scoop", "vitamins": [["Multivitamin", "Yes"], ["Calcium + D3", "Yes"]], "prevProb": [], "satisfied": "Yes", "patientIs": "Doing well, tolerating liquids.", "except": [], "nb": "Continue current plan."}'::jsonb),
('POXPH71', 'PH7', sd('2026-11-03'), 'Nutrition', 'Dr. Mona Farouk', '{"date": "2026-11-03", "visitNo": "2", "weight": "118", "opType": "Sleeve gastrectomy", "nausea": "None", "reflux": "None", "hair": "None", "water": "2", "urine": "Clear urine", "diet": "Good", "exercise": "Walking daily", "whey": "1 scoop", "vitamins": [["Multivitamin", "Yes"], ["Calcium + D3", "Yes"]], "prevProb": [], "satisfied": "Yes", "patientIs": "Tolerating soft diet, good protein intake.", "except": [], "nb": "Continue current plan."}'::jsonb),
('POXPH100', 'PH10', sd('2026-10-04'), 'Surgeon', 'Dr. Ahmed El Masry', '{"date": "2026-10-04", "visitNo": "1", "weight": "125", "opType": "Sleeve gastrectomy", "nausea": "Behavioral", "reflux": "Few episodes, accepted", "hair": "None", "water": "1.5", "urine": "Clear urine", "diet": "Fair", "exercise": "Walking", "whey": "1 scoop", "vitamins": [["Multivitamin", "Yes"], ["Calcium + D3", "Yes"]], "prevProb": [], "satisfied": "Yes", "patientIs": "Doing well, tolerating liquids.", "except": [], "nb": "Continue current plan."}'::jsonb),
('POXPH101', 'PH10', sd('2026-11-04'), 'Nutrition', 'Dr. Mona Farouk', '{"date": "2026-11-04", "visitNo": "2", "weight": "115", "opType": "Sleeve gastrectomy", "nausea": "None", "reflux": "None", "hair": "None", "water": "2", "urine": "Clear urine", "diet": "Good", "exercise": "Walking daily", "whey": "1 scoop", "vitamins": [["Multivitamin", "Yes"], ["Calcium + D3", "Yes"]], "prevProb": [], "satisfied": "Yes", "patientIs": "Tolerating soft diet, good protein intake.", "except": [], "nb": "Continue current plan."}'::jsonb),
('POXPH130', 'PH13', sd('2026-10-23'), 'Surgeon', 'Dr. Karim Adel', '{"date": "2026-10-23", "visitNo": "1", "weight": "106", "opType": "Sleeve gastrectomy", "nausea": "Behavioral", "reflux": "Few episodes, accepted", "hair": "None", "water": "1.5", "urine": "Clear urine", "diet": "Fair", "exercise": "Walking", "whey": "1 scoop", "vitamins": [["Multivitamin", "Yes"], ["Calcium + D3", "Yes"]], "prevProb": [], "satisfied": "Yes", "patientIs": "Doing well, tolerating liquids.", "except": [], "nb": "Continue current plan."}'::jsonb),
('POXPH131', 'PH13', sd('2026-11-23'), 'Nutrition', 'Dr. Mona Farouk', '{"date": "2026-11-23", "visitNo": "2", "weight": "96", "opType": "Sleeve gastrectomy", "nausea": "None", "reflux": "None", "hair": "None", "water": "2", "urine": "Clear urine", "diet": "Good", "exercise": "Walking daily", "whey": "1 scoop", "vitamins": [["Multivitamin", "Yes"], ["Calcium + D3", "Yes"]], "prevProb": [], "satisfied": "Yes", "patientIs": "Tolerating soft diet, good protein intake.", "except": [], "nb": "Continue current plan."}'::jsonb);
insert into doctor_notes (id, patient_id, t, by_name, context, ref_kind, ref_key, text) values
('P1-N0', 'P1', sts('2026-11-12T09:00'), 'Dr. Mona Farouk', 'Note', null, null, 'Moved to soft diet. Protein 60–80 g a day. Walking 30 minutes.'),
('P1-N1', 'P1', sts('2026-10-14T09:00'), 'Dr. Ahmed El Masry', 'Note', null, null, 'Sleeve done. Smooth recovery. Liquid diet 2 weeks.'),
('P1-N2', 'P1', sts('2026-10-13T09:00'), 'Dr. Ahmed El Masry', 'Note', null, null, 'Sleeve gastrectomy done. No complications. Liquid diet 2 weeks.'),
('P1-N3', 'P1', sts('2026-09-29T09:00'), 'Dr. Ahmed El Masry', 'Note', null, null, 'First visit. BMI 43.3. Candidate for sleeve gastrectomy.'),
('RNXP1', 'P1', sts('2026-11-13T14:20'), 'Dr. Ahmed El Masry', 'Results', 'labs', 'hgb', 'Low hemoglobin. Start iron, consider IV iron if no response.'),
('RNYP1', 'P1', sts('2026-11-21T12:10'), 'Dr. Mona Farouk', 'Results', 'body', null, 'Weight loss on track. Keep protein at 60–80 g a day.'),
('P2-N0', 'P2', sts('2026-11-25T09:00'), 'Dr. Karim Adel', 'Note', null, null, 'First visit. BMI 41.3. Starting diet program, review for surgery.'),
('P2-N1', 'P2', sts('2026-11-25T09:00'), 'Dr. Mona Farouk', 'Note', null, null, 'Lost 0.0 kg on the diet program. Keep going.'),
('RNXP2', 'P2', sts('2026-11-28T14:20'), 'Dr. Karim Adel', 'Results', 'labs', 'vitd', 'Start vitamin D 50,000 IU weekly for 8 weeks, then recheck.'),
('RNYP2', 'P2', sts('2026-11-25T12:10'), 'Dr. Mona Farouk', 'Results', 'body', null, 'Good progress on the diet. Plan surgery date.'),
('P3-N0', 'P3', sts('2026-11-28T09:00'), 'Dr. Mona Farouk', 'Note', null, null, 'Lost 5.6 kg on the diet program. Keep going.'),
('P3-N1', 'P3', sts('2026-09-14T09:00'), 'Dr. Ahmed El Masry', 'Note', null, null, 'First visit. BMI 39.6. Starting diet program, review for surgery.'),
('RNXP3', 'P3', sts('2026-09-17T14:20'), 'Dr. Ahmed El Masry', 'Results', 'labs', 'ferritin', 'Start oral iron. Recheck ferritin in 6 weeks.'),
('RNYP3', 'P3', sts('2026-11-28T12:10'), 'Dr. Mona Farouk', 'Results', 'body', null, 'Good progress on the diet. Plan surgery date.'),
('P4-N0', 'P4', sts('2026-07-31T09:00'), 'Dr. Mona Farouk', 'Note', null, null, 'Moved to soft diet. Protein 60–80 g a day. Walking 30 minutes.'),
('P4-N1', 'P4', sts('2026-07-01T09:00'), 'Dr. Ahmed El Masry', 'Note', null, null, 'Gastric bypass done.'),
('P4-N2', 'P4', sts('2026-07-01T09:00'), 'Dr. Ahmed El Masry', 'Note', null, null, 'First visit. BMI 48.0. Candidate for gastric bypass (rygb).'),
('P4-N3', 'P4', sts('2026-07-01T09:00'), 'Dr. Ahmed El Masry', 'Note', null, null, 'Gastric bypass (RYGB) done. No complications. Liquid diet 2 weeks.'),
('RNXP4', 'P4', sts('2026-09-29T14:20'), 'Dr. Ahmed El Masry', 'Results', 'labs', 'hgb', 'Low hemoglobin. Start iron, consider IV iron if no response.'),
('RNYP4', 'P4', sts('2026-11-28T12:10'), 'Dr. Mona Farouk', 'Results', 'body', null, 'Weight loss on track. Keep protein at 60–80 g a day.'),
('P5-N0', 'P5', sts('2026-11-28T09:00'), 'Dr. Mona Farouk', 'Note', null, null, 'Lost 5.1 kg on the diet program. Keep going.'),
('P5-N1', 'P5', sts('2026-09-14T09:00'), 'Dr. Mona Farouk', 'Note', null, null, 'First visit. BMI 38.2. Starting diet program, review for surgery.'),
('RNXP5', 'P5', sts('2026-09-17T14:20'), 'Dr. Mona Farouk', 'Results', 'labs', 'vitd', 'Start vitamin D 50,000 IU weekly for 8 weeks, then recheck.'),
('RNYP5', 'P5', sts('2026-11-28T12:10'), 'Dr. Mona Farouk', 'Results', 'body', null, 'Good progress on the diet. Plan surgery date.'),
('P6-N0', 'P6', sts('2026-11-26T09:00'), 'Dr. Mona Farouk', 'Note', null, null, 'Lost 0.8 kg on the diet program. Keep going.'),
('P6-N1', 'P6', sts('2026-11-14T09:00'), 'Dr. Karim Adel', 'Note', null, null, 'First visit. BMI 33.6. Starting diet program, review for surgery.'),
('RNXP6', 'P6', sts('2026-11-17T14:20'), 'Dr. Karim Adel', 'Results', 'labs', 'ferritin', 'Start oral iron. Recheck ferritin in 6 weeks.'),
('RNYP6', 'P6', sts('2026-11-26T12:10'), 'Dr. Mona Farouk', 'Results', 'body', null, 'Good progress on the diet. Plan surgery date.'),
('PH0-N0', 'PH0', sts('2026-11-28T09:00'), 'Dr. Mona Farouk', 'Note', null, null, 'Lost 2.7 kg on the diet program. Keep going.'),
('PH0-N1', 'PH0', sts('2026-09-26T09:00'), 'Dr. Karim Adel', 'Note', null, null, 'First visit. BMI 37.5. Starting diet program, review for surgery.'),
('RNXPH0', 'PH0', sts('2026-11-24T14:20'), 'Dr. Karim Adel', 'Results', 'labs', 'hgb', 'Low hemoglobin. Start iron, consider IV iron if no response.'),
('RNYPH0', 'PH0', sts('2026-11-28T12:10'), 'Dr. Mona Farouk', 'Results', 'body', null, 'Good progress on the diet. Plan surgery date.'),
('PH1-N0', 'PH1', sts('2026-10-15T09:00'), 'Dr. Mona Farouk', 'Note', null, null, 'Moved to soft diet. Protein 60–80 g a day. Walking 30 minutes.'),
('PH1-N1', 'PH1', sts('2026-09-15T09:00'), 'Dr. Karim Adel', 'Note', null, null, 'Sleeve gastrectomy done. No complications. Liquid diet 2 weeks.'),
('PH1-N2', 'PH1', sts('2026-09-03T09:00'), 'Dr. Karim Adel', 'Note', null, null, 'First visit. BMI 45.4. Candidate for sleeve gastrectomy.'),
('RNXPH1', 'PH1', sts('2026-10-15T14:20'), 'Dr. Karim Adel', 'Results', 'labs', 'hgb', 'Low hemoglobin. Start iron, consider IV iron if no response.'),
('RNYPH1', 'PH1', sts('2026-11-14T12:10'), 'Dr. Mona Farouk', 'Results', 'body', null, 'Weight loss on track. Keep protein at 60–80 g a day.'),
('PH2-N0', 'PH2', sts('2026-11-02T09:00'), 'Dr. Ahmed El Masry', 'Note', null, null, 'Sleeve gastrectomy done. No complications. Liquid diet 2 weeks.'),
('PH2-N1', 'PH2', sts('2026-10-16T09:00'), 'Dr. Ahmed El Masry', 'Note', null, null, 'First visit. BMI 42.4. Candidate for sleeve gastrectomy.'),
('RNXPH2', 'PH2', sts('2026-10-26T14:20'), 'Dr. Ahmed El Masry', 'Results', 'labs', 'hgb', 'Low hemoglobin. Start iron, consider IV iron if no response.'),
('RNYPH2', 'PH2', sts('2026-11-01T12:10'), 'Dr. Mona Farouk', 'Results', 'body', null, 'Weight loss on track. Keep protein at 60–80 g a day.'),
('PH3-N0', 'PH3', sts('2026-11-28T09:00'), 'Dr. Mona Farouk', 'Note', null, null, 'Lost 3.5 kg on the diet program. Keep going.'),
('PH3-N1', 'PH3', sts('2026-10-05T09:00'), 'Dr. Karim Adel', 'Note', null, null, 'First visit. BMI 47.1. Starting diet program, review for surgery.'),
('RNXPH3', 'PH3', sts('2026-10-08T14:20'), 'Dr. Karim Adel', 'Results', 'labs', 'hba1c', 'Refer to endocrinology to adjust diabetes medicine.'),
('RNYPH3', 'PH3', sts('2026-11-28T12:10'), 'Dr. Mona Farouk', 'Results', 'body', null, 'Good progress on the diet. Plan surgery date.'),
('PH4-N0', 'PH4', sts('2026-11-02T09:00'), 'Dr. Mona Farouk', 'Note', null, null, 'Moved to soft diet. Protein 60–80 g a day. Walking 30 minutes.'),
('PH4-N1', 'PH4', sts('2026-10-03T09:00'), 'Dr. Ahmed El Masry', 'Note', null, null, 'Sleeve gastrectomy done. No complications. Liquid diet 2 weeks.'),
('PH4-N2', 'PH4', sts('2026-09-25T09:00'), 'Dr. Ahmed El Masry', 'Note', null, null, 'First visit. BMI 48.6. Candidate for sleeve gastrectomy.'),
('RNXPH4', 'PH4', sts('2026-11-02T14:20'), 'Dr. Ahmed El Masry', 'Results', 'labs', 'hgb', 'Low hemoglobin. Start iron, consider IV iron if no response.'),
('RNYPH4', 'PH4', sts('2026-11-02T12:10'), 'Dr. Mona Farouk', 'Results', 'body', null, 'Weight loss on track. Keep protein at 60–80 g a day.'),
('PH5-N0', 'PH5', sts('2026-10-02T09:00'), 'Dr. Mona Farouk', 'Note', null, null, 'Moved to soft diet. Protein 60–80 g a day. Walking 30 minutes.'),
('PH5-N1', 'PH5', sts('2026-09-02T09:00'), 'Dr. Ahmed El Masry', 'Note', null, null, 'Sleeve gastrectomy done. No complications. Liquid diet 2 weeks.'),
('PH5-N2', 'PH5', sts('2026-08-18T09:00'), 'Dr. Ahmed El Masry', 'Note', null, null, 'First visit. BMI 58.4. Candidate for sleeve gastrectomy.'),
('RNXPH5', 'PH5', sts('2026-10-02T14:20'), 'Dr. Ahmed El Masry', 'Results', 'labs', 'hgb', 'Low hemoglobin. Start iron, consider IV iron if no response.'),
('RNYPH5', 'PH5', sts('2026-11-01T12:10'), 'Dr. Mona Farouk', 'Results', 'body', null, 'Weight loss on track. Keep protein at 60–80 g a day.'),
('PH6-N0', 'PH6', sts('2026-10-24T09:00'), 'Dr. Mona Farouk', 'Note', null, null, 'Moved to soft diet. Protein 60–80 g a day. Walking 30 minutes.'),
('PH6-N1', 'PH6', sts('2026-09-24T09:00'), 'Dr. Ahmed El Masry', 'Note', null, null, 'Sleeve gastrectomy done. No complications. Liquid diet 2 weeks.'),
('PH6-N2', 'PH6', sts('2026-09-06T09:00'), 'Dr. Ahmed El Masry', 'Note', null, null, 'First visit. BMI 48.8. Candidate for sleeve gastrectomy.'),
('RNXPH6', 'PH6', sts('2026-10-24T14:20'), 'Dr. Ahmed El Masry', 'Results', 'labs', 'hgb', 'Low hemoglobin. Start iron, consider IV iron if no response.'),
('RNYPH6', 'PH6', sts('2026-11-23T12:10'), 'Dr. Mona Farouk', 'Results', 'body', null, 'Weight loss on track. Keep protein at 60–80 g a day.'),
('PH7-N0', 'PH7', sts('2026-10-19T09:00'), 'Dr. Mona Farouk', 'Note', null, null, 'Moved to soft diet. Protein 60–80 g a day. Walking 30 minutes.'),
('PH7-N1', 'PH7', sts('2026-09-19T09:00'), 'Dr. Ahmed El Masry', 'Note', null, null, 'Sleeve gastrectomy done. No complications. Liquid diet 2 weeks.'),
('PH7-N2', 'PH7', sts('2026-09-12T09:00'), 'Dr. Ahmed El Masry', 'Note', null, null, 'First visit. BMI 51.8. Candidate for sleeve gastrectomy.'),
('RNXPH7', 'PH7', sts('2026-10-19T14:20'), 'Dr. Ahmed El Masry', 'Results', 'labs', 'vitd', 'Start vitamin D 50,000 IU weekly for 8 weeks, then recheck.'),
('RNYPH7', 'PH7', sts('2026-11-18T12:10'), 'Dr. Mona Farouk', 'Results', 'body', null, 'Weight loss on track. Keep protein at 60–80 g a day.'),
('PH8-N0', 'PH8', sts('2026-11-28T09:00'), 'Dr. Mona Farouk', 'Note', null, null, 'Lost 0.4 kg on the diet program. Keep going.'),
('PH8-N1', 'PH8', sts('2026-11-22T09:00'), 'Dr. Ahmed El Masry', 'Note', null, null, 'First visit. BMI 45.6. Starting diet program, review for surgery.'),
('RNXPH8', 'PH8', sts('2026-11-25T14:20'), 'Dr. Ahmed El Masry', 'Results', 'labs', 'vitd', 'Start vitamin D 50,000 IU weekly for 8 weeks, then recheck.'),
('RNYPH8', 'PH8', sts('2026-11-28T12:10'), 'Dr. Mona Farouk', 'Results', 'body', null, 'Good progress on the diet. Plan surgery date.'),
('PH9-N0', 'PH9', sts('2026-11-15T09:00'), 'Dr. Karim Adel', 'Note', null, null, 'Sleeve gastrectomy done. No complications. Liquid diet 2 weeks.'),
('PH9-N1', 'PH9', sts('2026-10-28T09:00'), 'Dr. Karim Adel', 'Note', null, null, 'First visit. BMI 52.6. Candidate for sleeve gastrectomy.'),
('RNXPH9', 'PH9', sts('2026-11-08T14:20'), 'Dr. Karim Adel', 'Results', 'labs', 'vitd', 'Start vitamin D 50,000 IU weekly for 8 weeks, then recheck.'),
('RNYPH9', 'PH9', sts('2026-11-14T12:10'), 'Dr. Mona Farouk', 'Results', 'body', null, 'Weight loss on track. Keep protein at 60–80 g a day.'),
('PH10-N0', 'PH10', sts('2026-10-20T09:00'), 'Dr. Mona Farouk', 'Note', null, null, 'Moved to soft diet. Protein 60–80 g a day. Walking 30 minutes.'),
('PH10-N1', 'PH10', sts('2026-09-20T09:00'), 'Dr. Ahmed El Masry', 'Note', null, null, 'Sleeve gastrectomy done. No complications. Liquid diet 2 weeks.'),
('PH10-N2', 'PH10', sts('2026-09-02T09:00'), 'Dr. Ahmed El Masry', 'Note', null, null, 'First visit. BMI 40.9. Candidate for sleeve gastrectomy.'),
('RNXPH10', 'PH10', sts('2026-10-20T14:20'), 'Dr. Ahmed El Masry', 'Results', 'labs', 'vitd', 'Start vitamin D 50,000 IU weekly for 8 weeks, then recheck.'),
('RNYPH10', 'PH10', sts('2026-11-19T12:10'), 'Dr. Mona Farouk', 'Results', 'body', null, 'Weight loss on track. Keep protein at 60–80 g a day.'),
('PH11-N0', 'PH11', sts('2026-11-27T09:00'), 'Dr. Mona Farouk', 'Note', null, null, 'Lost 2.7 kg on the diet program. Keep going.'),
('PH11-N1', 'PH11', sts('2026-10-16T09:00'), 'Dr. Karim Adel', 'Note', null, null, 'First visit. BMI 52.2. Starting diet program, review for surgery.'),
('RNXPH11', 'PH11', sts('2026-10-19T14:20'), 'Dr. Karim Adel', 'Results', 'labs', 'ferritin', 'Start oral iron. Recheck ferritin in 6 weeks.'),
('RNYPH11', 'PH11', sts('2026-11-27T12:10'), 'Dr. Mona Farouk', 'Results', 'body', null, 'Good progress on the diet. Plan surgery date.'),
('PH12-N0', 'PH12', sts('2026-11-28T09:00'), 'Dr. Mona Farouk', 'Note', null, null, 'Lost 1.7 kg on the diet program. Keep going.'),
('PH12-N1', 'PH12', sts('2026-11-04T09:00'), 'Dr. Karim Adel', 'Note', null, null, 'First visit. BMI 32.5. Starting diet program, review for surgery.'),
('RNXPH12', 'PH12', sts('2026-11-07T14:20'), 'Dr. Karim Adel', 'Results', 'labs', 'vitd', 'Start vitamin D 50,000 IU weekly for 8 weeks, then recheck.'),
('RNYPH12', 'PH12', sts('2026-11-28T12:10'), 'Dr. Mona Farouk', 'Results', 'body', null, 'Good progress on the diet. Plan surgery date.'),
('PH13-N0', 'PH13', sts('2026-11-08T09:00'), 'Dr. Mona Farouk', 'Note', null, null, 'Moved to soft diet. Protein 60–80 g a day. Walking 30 minutes.'),
('PH13-N1', 'PH13', sts('2026-10-09T09:00'), 'Dr. Karim Adel', 'Note', null, null, 'Sleeve gastrectomy done. No complications. Liquid diet 2 weeks.'),
('PH13-N2', 'PH13', sts('2026-10-03T09:00'), 'Dr. Karim Adel', 'Note', null, null, 'First visit. BMI 36.8. Candidate for sleeve gastrectomy.'),
('RNXPH13', 'PH13', sts('2026-11-08T14:20'), 'Dr. Karim Adel', 'Results', 'labs', 'hgb', 'Low hemoglobin. Start iron, consider IV iron if no response.'),
('RNYPH13', 'PH13', sts('2026-11-08T12:10'), 'Dr. Mona Farouk', 'Results', 'body', null, 'Weight loss on track. Keep protein at 60–80 g a day.'),
('PH14-N0', 'PH14', sts('2026-11-06T09:00'), 'Dr. Mona Farouk', 'Note', null, null, 'Lost 7.2 kg on the diet program. Keep going.'),
('PH14-N1', 'PH14', sts('2026-08-14T09:00'), 'Dr. Ahmed El Masry', 'Note', null, null, 'First visit. BMI 51.4. Starting diet program, review for surgery.'),
('RNXPH14', 'PH14', sts('2026-08-17T14:20'), 'Dr. Ahmed El Masry', 'Results', 'labs', 'vitd', 'Start vitamin D 50,000 IU weekly for 8 weeks, then recheck.'),
('RNYPH14', 'PH14', sts('2026-11-06T12:10'), 'Dr. Mona Farouk', 'Results', 'body', null, 'Good progress on the diet. Plan surgery date.'),
('PH15-N0', 'PH15', sts('2026-11-12T09:00'), 'Dr. Mona Farouk', 'Note', null, null, 'Lost 3.0 kg on the diet program. Keep going.'),
('PH15-N1', 'PH15', sts('2026-08-20T09:00'), 'Dr. Ahmed El Masry', 'Note', null, null, 'First visit. BMI 31.1. Starting diet program, review for surgery.'),
('RNXPH15', 'PH15', sts('2026-08-23T14:20'), 'Dr. Ahmed El Masry', 'Results', 'labs', 'alt', 'Fatty liver likely. Liver-shrinking diet before surgery.'),
('RNYPH15', 'PH15', sts('2026-11-12T12:10'), 'Dr. Mona Farouk', 'Results', 'body', null, 'Good progress on the diet. Plan surgery date.'),
('PH16-N0', 'PH16', sts('2026-11-24T09:00'), 'Dr. Mona Farouk', 'Note', null, null, 'Lost 0.7 kg on the diet program. Keep going.'),
('PH16-N1', 'PH16', sts('2026-11-12T09:00'), 'Dr. Ahmed El Masry', 'Note', null, null, 'First visit. BMI 54.0. Starting diet program, review for surgery.'),
('RNXPH16', 'PH16', sts('2026-11-15T14:20'), 'Dr. Ahmed El Masry', 'Results', 'labs', 'ferritin', 'Start oral iron. Recheck ferritin in 6 weeks.'),
('RNYPH16', 'PH16', sts('2026-11-24T12:10'), 'Dr. Mona Farouk', 'Results', 'body', null, 'Good progress on the diet. Plan surgery date.'),
('PH17-N0', 'PH17', sts('2026-11-26T09:00'), 'Dr. Mona Farouk', 'Note', null, null, 'Lost 3.3 kg on the diet program. Keep going.'),
('PH17-N1', 'PH17', sts('2026-09-21T09:00'), 'Dr. Karim Adel', 'Note', null, null, 'First visit. BMI 52.3. Starting diet program, review for surgery.'),
('RNXPH17', 'PH17', sts('2026-09-24T14:20'), 'Dr. Karim Adel', 'Results', 'labs', 'alt', 'Fatty liver likely. Liver-shrinking diet before surgery.'),
('RNYPH17', 'PH17', sts('2026-11-26T12:10'), 'Dr. Mona Farouk', 'Results', 'body', null, 'Good progress on the diet. Plan surgery date.'),
('PH18-N0', 'PH18', sts('2026-11-25T09:00'), 'Dr. Mona Farouk', 'Note', null, null, 'Lost 4.8 kg on the diet program. Keep going.'),
('PH18-N1', 'PH18', sts('2026-09-02T09:00'), 'Dr. Karim Adel', 'Note', null, null, 'First visit. BMI 53.9. Starting diet program, review for surgery.'),
('RNXPH18', 'PH18', sts('2026-09-05T14:20'), 'Dr. Karim Adel', 'Results', 'labs', 'ferritin', 'Start oral iron. Recheck ferritin in 6 weeks.'),
('RNYPH18', 'PH18', sts('2026-11-25T12:10'), 'Dr. Mona Farouk', 'Results', 'body', null, 'Good progress on the diet. Plan surgery date.');
insert into attachments (id, patient_id, name, kind, storage_path, size_label, date) values
('P1-AT0', 'P1', 'Blood tests.pdf', 'Lab result', null, '412 KB', sd('2026-10-01')),
('P1-AT1', 'P1', 'Abdominal ultrasound.jpg', 'Scan', null, '1.8 MB', sd('2026-10-02')),
('P1-AT2', 'P1', 'National ID - Mariam.jpg', 'ID copy', null, '412 KB', sd('2026-11-28')),
('P1-AT3', 'P1', 'InBody report 2026-09-29.pdf', 'Report', null, '286 KB', sd('2026-09-29')),
('P1-AT4', 'P1', 'Lab results Pre-op.pdf', 'Lab result', null, '1.2 MB', sd('2026-10-02')),
('P1-AT5', 'P1', 'Before photo - front.jpg', 'Before/after photo', null, '2.4 MB', sd('2026-09-29')),
('P1-AT6', 'P1', 'Abdominal ultrasound.pdf', 'Scan', null, '860 KB', sd('2026-10-03')),
('P1-AT7', 'P1', 'Operative report.pdf', 'Report', null, '340 KB', sd('2026-10-13')),
('P2-AT0', 'P2', 'National ID - Ahmed.jpg', 'ID copy', null, '412 KB', sd('2026-11-28')),
('P2-AT1', 'P2', 'InBody report 2026-11-25.pdf', 'Report', null, '286 KB', sd('2026-11-25')),
('P2-AT2', 'P2', 'Lab results Pre-op.pdf', 'Lab result', null, '1.2 MB', sd('2026-11-28')),
('P2-AT3', 'P2', 'Before photo - front.jpg', 'Before/after photo', null, '2.4 MB', sd('2026-11-25')),
('P3-AT0', 'P3', 'National ID - Nada.jpg', 'ID copy', null, '412 KB', sd('2026-11-27')),
('P3-AT1', 'P3', 'InBody report 2026-09-14.pdf', 'Report', null, '286 KB', sd('2026-09-14')),
('P3-AT2', 'P3', 'Lab results Pre-op.pdf', 'Lab result', null, '1.2 MB', sd('2026-09-17')),
('P3-AT3', 'P3', 'Before photo - front.jpg', 'Before/after photo', null, '2.4 MB', sd('2026-09-14')),
('P4-AT0', 'P4', 'National ID - Hany.jpg', 'ID copy', null, '412 KB', sd('2026-11-20')),
('P4-AT1', 'P4', 'InBody report 2026-07-01.pdf', 'Report', null, '286 KB', sd('2026-07-01')),
('P4-AT2', 'P4', 'Lab results Pre-op.pdf', 'Lab result', null, '1.2 MB', sd('2026-06-23')),
('P4-AT3', 'P4', 'Before photo - front.jpg', 'Before/after photo', null, '2.4 MB', sd('2026-07-01')),
('P4-AT4', 'P4', 'Abdominal ultrasound.pdf', 'Scan', null, '860 KB', sd('2026-06-21')),
('P4-AT5', 'P4', 'Operative report.pdf', 'Report', null, '340 KB', sd('2026-07-01')),
('P4-AT6', 'P4', 'After photo - 3 months.jpg', 'Before/after photo', null, '2.6 MB', sd('2026-09-29')),
('P5-AT0', 'P5', 'National ID - Aya.jpg', 'ID copy', null, '412 KB', sd('2026-11-19')),
('P5-AT1', 'P5', 'InBody report 2026-09-14.pdf', 'Report', null, '286 KB', sd('2026-09-14')),
('P5-AT2', 'P5', 'Lab results Pre-op.pdf', 'Lab result', null, '1.2 MB', sd('2026-09-17')),
('P5-AT3', 'P5', 'Before photo - front.jpg', 'Before/after photo', null, '2.4 MB', sd('2026-09-14')),
('P6-AT0', 'P6', 'National ID - Laila.jpg', 'ID copy', null, '412 KB', sd('2026-11-18')),
('P6-AT1', 'P6', 'InBody report 2026-11-14.pdf', 'Report', null, '286 KB', sd('2026-11-14')),
('P6-AT2', 'P6', 'Lab results Pre-op.pdf', 'Lab result', null, '1.2 MB', sd('2026-11-17')),
('P6-AT3', 'P6', 'Before photo - front.jpg', 'Before/after photo', null, '2.4 MB', sd('2026-11-14')),
('PH0-AT0', 'PH0', 'National ID - Mohamed.jpg', 'ID copy', null, '412 KB', sd('2026-09-26')),
('PH0-AT1', 'PH0', 'InBody report 2026-09-26.pdf', 'Report', null, '286 KB', sd('2026-09-26')),
('PH0-AT2', 'PH0', 'Lab results Pre-op.pdf', 'Lab result', null, '1.2 MB', sd('2026-11-24')),
('PH0-AT3', 'PH0', 'Before photo - front.jpg', 'Before/after photo', null, '2.4 MB', sd('2026-09-26')),
('PH1-AT0', 'PH1', 'National ID - Tamer.jpg', 'ID copy', null, '412 KB', sd('2026-09-03')),
('PH1-AT1', 'PH1', 'InBody report 2026-09-03.pdf', 'Report', null, '286 KB', sd('2026-09-03')),
('PH1-AT2', 'PH1', 'Lab results Pre-op.pdf', 'Lab result', null, '1.2 MB', sd('2026-09-08')),
('PH1-AT3', 'PH1', 'Before photo - front.jpg', 'Before/after photo', null, '2.4 MB', sd('2026-09-03')),
('PH1-AT4', 'PH1', 'Abdominal ultrasound.pdf', 'Scan', null, '860 KB', sd('2026-09-05')),
('PH1-AT5', 'PH1', 'Operative report.pdf', 'Report', null, '340 KB', sd('2026-09-15')),
('PH2-AT0', 'PH2', 'National ID - Tamer.jpg', 'ID copy', null, '412 KB', sd('2026-10-16')),
('PH2-AT1', 'PH2', 'InBody report 2026-10-16.pdf', 'Report', null, '286 KB', sd('2026-10-16')),
('PH2-AT2', 'PH2', 'Lab results Pre-op.pdf', 'Lab result', null, '1.2 MB', sd('2026-10-26')),
('PH2-AT3', 'PH2', 'Before photo - front.jpg', 'Before/after photo', null, '2.4 MB', sd('2026-10-16')),
('PH2-AT4', 'PH2', 'Abdominal ultrasound.pdf', 'Scan', null, '860 KB', sd('2026-10-23')),
('PH2-AT5', 'PH2', 'Operative report.pdf', 'Report', null, '340 KB', sd('2026-11-02')),
('PH3-AT0', 'PH3', 'National ID - Ahmed.jpg', 'ID copy', null, '412 KB', sd('2026-10-05')),
('PH3-AT1', 'PH3', 'InBody report 2026-10-05.pdf', 'Report', null, '286 KB', sd('2026-10-05')),
('PH3-AT2', 'PH3', 'Lab results Pre-op.pdf', 'Lab result', null, '1.2 MB', sd('2026-10-08')),
('PH3-AT3', 'PH3', 'Before photo - front.jpg', 'Before/after photo', null, '2.4 MB', sd('2026-10-05')),
('PH4-AT0', 'PH4', 'National ID - Rana.jpg', 'ID copy', null, '412 KB', sd('2026-09-25')),
('PH4-AT1', 'PH4', 'InBody report 2026-09-25.pdf', 'Report', null, '286 KB', sd('2026-09-25')),
('PH4-AT2', 'PH4', 'Lab results Pre-op.pdf', 'Lab result', null, '1.2 MB', sd('2026-09-26')),
('PH4-AT3', 'PH4', 'Before photo - front.jpg', 'Before/after photo', null, '2.4 MB', sd('2026-09-25')),
('PH4-AT4', 'PH4', 'Abdominal ultrasound.pdf', 'Scan', null, '860 KB', sd('2026-09-23')),
('PH4-AT5', 'PH4', 'Operative report.pdf', 'Report', null, '340 KB', sd('2026-10-03')),
('PH5-AT0', 'PH5', 'National ID - Hala.jpg', 'ID copy', null, '412 KB', sd('2026-08-18')),
('PH5-AT1', 'PH5', 'InBody report 2026-08-18.pdf', 'Report', null, '286 KB', sd('2026-08-18')),
('PH5-AT2', 'PH5', 'Lab results Pre-op.pdf', 'Lab result', null, '1.2 MB', sd('2026-08-26')),
('PH5-AT3', 'PH5', 'Before photo - front.jpg', 'Before/after photo', null, '2.4 MB', sd('2026-08-18')),
('PH5-AT4', 'PH5', 'Abdominal ultrasound.pdf', 'Scan', null, '860 KB', sd('2026-08-23')),
('PH5-AT5', 'PH5', 'Operative report.pdf', 'Report', null, '340 KB', sd('2026-09-02')),
('PH6-AT0', 'PH6', 'National ID - Amr.jpg', 'ID copy', null, '412 KB', sd('2026-09-06')),
('PH6-AT1', 'PH6', 'InBody report 2026-09-06.pdf', 'Report', null, '286 KB', sd('2026-09-06')),
('PH6-AT2', 'PH6', 'Lab results Pre-op.pdf', 'Lab result', null, '1.2 MB', sd('2026-09-17')),
('PH6-AT3', 'PH6', 'Before photo - front.jpg', 'Before/after photo', null, '2.4 MB', sd('2026-09-06')),
('PH6-AT4', 'PH6', 'Abdominal ultrasound.pdf', 'Scan', null, '860 KB', sd('2026-09-14')),
('PH6-AT5', 'PH6', 'Operative report.pdf', 'Report', null, '340 KB', sd('2026-09-24')),
('PH7-AT0', 'PH7', 'National ID - Rana.jpg', 'ID copy', null, '412 KB', sd('2026-09-12')),
('PH7-AT1', 'PH7', 'InBody report 2026-09-12.pdf', 'Report', null, '286 KB', sd('2026-09-12')),
('PH7-AT2', 'PH7', 'Lab results Pre-op.pdf', 'Lab result', null, '1.2 MB', sd('2026-09-12')),
('PH7-AT3', 'PH7', 'Before photo - front.jpg', 'Before/after photo', null, '2.4 MB', sd('2026-09-12')),
('PH7-AT4', 'PH7', 'Abdominal ultrasound.pdf', 'Scan', null, '860 KB', sd('2026-09-09')),
('PH7-AT5', 'PH7', 'Operative report.pdf', 'Report', null, '340 KB', sd('2026-09-19')),
('PH8-AT0', 'PH8', 'National ID - Mahmoud.jpg', 'ID copy', null, '412 KB', sd('2026-11-22')),
('PH8-AT1', 'PH8', 'InBody report 2026-11-22.pdf', 'Report', null, '286 KB', sd('2026-11-22')),
('PH8-AT2', 'PH8', 'Lab results Pre-op.pdf', 'Lab result', null, '1.2 MB', sd('2026-11-25')),
('PH8-AT3', 'PH8', 'Before photo - front.jpg', 'Before/after photo', null, '2.4 MB', sd('2026-11-22')),
('PH9-AT0', 'PH9', 'National ID - Nour.jpg', 'ID copy', null, '412 KB', sd('2026-10-28')),
('PH9-AT1', 'PH9', 'InBody report 2026-10-28.pdf', 'Report', null, '286 KB', sd('2026-10-28')),
('PH9-AT2', 'PH9', 'Lab results Pre-op.pdf', 'Lab result', null, '1.2 MB', sd('2026-11-08')),
('PH9-AT3', 'PH9', 'Before photo - front.jpg', 'Before/after photo', null, '2.4 MB', sd('2026-10-28')),
('PH9-AT4', 'PH9', 'Abdominal ultrasound.pdf', 'Scan', null, '860 KB', sd('2026-11-05')),
('PH9-AT5', 'PH9', 'Operative report.pdf', 'Report', null, '340 KB', sd('2026-11-15')),
('PH10-AT0', 'PH10', 'National ID - Wael.jpg', 'ID copy', null, '412 KB', sd('2026-09-02')),
('PH10-AT1', 'PH10', 'InBody report 2026-09-02.pdf', 'Report', null, '286 KB', sd('2026-09-02')),
('PH10-AT2', 'PH10', 'Lab results Pre-op.pdf', 'Lab result', null, '1.2 MB', sd('2026-09-13')),
('PH10-AT3', 'PH10', 'Before photo - front.jpg', 'Before/after photo', null, '2.4 MB', sd('2026-09-02')),
('PH10-AT4', 'PH10', 'Abdominal ultrasound.pdf', 'Scan', null, '860 KB', sd('2026-09-10')),
('PH10-AT5', 'PH10', 'Operative report.pdf', 'Report', null, '340 KB', sd('2026-09-20')),
('PH11-AT0', 'PH11', 'National ID - Mona.jpg', 'ID copy', null, '412 KB', sd('2026-10-16')),
('PH11-AT1', 'PH11', 'InBody report 2026-10-16.pdf', 'Report', null, '286 KB', sd('2026-10-16')),
('PH11-AT2', 'PH11', 'Lab results Pre-op.pdf', 'Lab result', null, '1.2 MB', sd('2026-10-19')),
('PH11-AT3', 'PH11', 'Before photo - front.jpg', 'Before/after photo', null, '2.4 MB', sd('2026-10-16')),
('PH12-AT0', 'PH12', 'National ID - Mahmoud.jpg', 'ID copy', null, '412 KB', sd('2026-11-04')),
('PH12-AT1', 'PH12', 'InBody report 2026-11-04.pdf', 'Report', null, '286 KB', sd('2026-11-04')),
('PH12-AT2', 'PH12', 'Lab results Pre-op.pdf', 'Lab result', null, '1.2 MB', sd('2026-11-07')),
('PH12-AT3', 'PH12', 'Before photo - front.jpg', 'Before/after photo', null, '2.4 MB', sd('2026-11-04')),
('PH13-AT0', 'PH13', 'National ID - Ahmed.jpg', 'ID copy', null, '412 KB', sd('2026-10-03')),
('PH13-AT1', 'PH13', 'InBody report 2026-10-03.pdf', 'Report', null, '286 KB', sd('2026-10-03')),
('PH13-AT2', 'PH13', 'Lab results Pre-op.pdf', 'Lab result', null, '1.2 MB', sd('2026-10-02')),
('PH13-AT3', 'PH13', 'Before photo - front.jpg', 'Before/after photo', null, '2.4 MB', sd('2026-10-03')),
('PH13-AT4', 'PH13', 'Abdominal ultrasound.pdf', 'Scan', null, '860 KB', sd('2026-09-29')),
('PH13-AT5', 'PH13', 'Operative report.pdf', 'Report', null, '340 KB', sd('2026-10-09')),
('PH14-AT0', 'PH14', 'National ID - Sara.jpg', 'ID copy', null, '412 KB', sd('2026-08-14')),
('PH14-AT1', 'PH14', 'InBody report 2026-08-14.pdf', 'Report', null, '286 KB', sd('2026-08-14')),
('PH14-AT2', 'PH14', 'Lab results Pre-op.pdf', 'Lab result', null, '1.2 MB', sd('2026-08-17')),
('PH14-AT3', 'PH14', 'Before photo - front.jpg', 'Before/after photo', null, '2.4 MB', sd('2026-08-14')),
('PH15-AT0', 'PH15', 'National ID - Mahmoud.jpg', 'ID copy', null, '412 KB', sd('2026-08-20')),
('PH15-AT1', 'PH15', 'InBody report 2026-08-20.pdf', 'Report', null, '286 KB', sd('2026-08-20')),
('PH15-AT2', 'PH15', 'Lab results Pre-op.pdf', 'Lab result', null, '1.2 MB', sd('2026-08-23')),
('PH15-AT3', 'PH15', 'Before photo - front.jpg', 'Before/after photo', null, '2.4 MB', sd('2026-08-20')),
('PH16-AT0', 'PH16', 'National ID - Yara.jpg', 'ID copy', null, '412 KB', sd('2026-11-12')),
('PH16-AT1', 'PH16', 'InBody report 2026-11-12.pdf', 'Report', null, '286 KB', sd('2026-11-12')),
('PH16-AT2', 'PH16', 'Lab results Pre-op.pdf', 'Lab result', null, '1.2 MB', sd('2026-11-15')),
('PH16-AT3', 'PH16', 'Before photo - front.jpg', 'Before/after photo', null, '2.4 MB', sd('2026-11-12')),
('PH17-AT0', 'PH17', 'National ID - Sara.jpg', 'ID copy', null, '412 KB', sd('2026-09-21')),
('PH17-AT1', 'PH17', 'InBody report 2026-09-21.pdf', 'Report', null, '286 KB', sd('2026-09-21')),
('PH17-AT2', 'PH17', 'Lab results Pre-op.pdf', 'Lab result', null, '1.2 MB', sd('2026-09-24')),
('PH17-AT3', 'PH17', 'Before photo - front.jpg', 'Before/after photo', null, '2.4 MB', sd('2026-09-21')),
('PH18-AT0', 'PH18', 'National ID - Asmaa.jpg', 'ID copy', null, '412 KB', sd('2026-09-02')),
('PH18-AT1', 'PH18', 'InBody report 2026-09-02.pdf', 'Report', null, '286 KB', sd('2026-09-02')),
('PH18-AT2', 'PH18', 'Lab results Pre-op.pdf', 'Lab result', null, '1.2 MB', sd('2026-09-05')),
('PH18-AT3', 'PH18', 'Before photo - front.jpg', 'Before/after photo', null, '2.4 MB', sd('2026-09-02'));
insert into invoices (id, patient_id, item, doctor_id, price, discount, discount_status, date) values
('INV-1001', 'P1', 'Sleeve gastrectomy', 'd1', 120000, 5000, 'Approved', sd('2026-10-13')),
('INV-1002', 'P1', 'Follow-up visit', 'd1', 400, 0, 'None', sd('2026-11-28')),
('INV-1003', 'P2', 'Consultation', 'd3', 800, 0, 'None', sd('2026-11-25')),
('INV-1004', 'P2', 'Sleeve gastrectomy', 'd3', 120000, 10000, 'Pending', sd('2026-11-27')),
('INV-1005', 'P4', 'Gastric bypass (RYGB)', 'd1', 140000, 0, 'None', sd('2026-07-01')),
('INV-1006', 'P5', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-28')),
('INV-1007', 'P3', 'Consultation', 'd1', 800, 0, 'None', sd('2026-11-28')),
('INV-1008', 'P1', 'Nutrition program (6 sessions)', 'd2', 2700, 0, 'None', sd('2026-10-28')),
('INV-901', 'P2', 'Consultation', 'd1', 800, 0, 'None', sd('2026-10-30')),
('INV-902', 'P3', 'Consultation', 'd1', 800, 0, 'None', sd('2026-10-31')),
('INV-903', 'P4', 'Consultation', 'd1', 800, 0, 'None', sd('2026-10-31')),
('INV-904', 'P5', 'Consultation', 'd1', 800, 0, 'None', sd('2026-10-31')),
('INV-905', 'P6', 'Consultation', 'd1', 800, 0, 'None', sd('2026-10-31')),
('INV-906', 'P1', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-01')),
('INV-907', 'P2', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-11-01')),
('INV-908', 'P3', 'Follow-up visit', 'd1', 400, 0, 'None', sd('2026-11-01')),
('INV-909', 'P4', 'Follow-up visit', 'd1', 400, 0, 'None', sd('2026-11-02')),
('INV-910', 'P5', 'Consultation', 'd1', 800, 0, 'None', sd('2026-11-02')),
('INV-911', 'P6', 'Consultation', 'd1', 800, 0, 'None', sd('2026-11-03')),
('INV-912', 'P1', 'Consultation', 'd1', 800, 0, 'None', sd('2026-11-04')),
('INV-913', 'P2', 'Follow-up visit', 'd3', 400, 0, 'None', sd('2026-11-04')),
('INV-914', 'P3', 'Consultation', 'd3', 800, 0, 'None', sd('2026-11-04')),
('INV-915', 'P4', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-04')),
('INV-916', 'P5', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-05')),
('INV-917', 'P6', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-11-05')),
('INV-918', 'P1', 'Follow-up visit', 'd1', 400, 0, 'None', sd('2026-11-05')),
('INV-919', 'P2', 'Follow-up visit', 'd1', 400, 0, 'None', sd('2026-11-06')),
('INV-920', 'P3', 'Consultation', 'd1', 800, 0, 'None', sd('2026-11-06')),
('INV-921', 'P4', 'Consultation', 'd1', 800, 0, 'None', sd('2026-11-07')),
('INV-922', 'P5', 'Consultation', 'd1', 800, 0, 'None', sd('2026-11-08')),
('INV-923', 'P6', 'Follow-up visit', 'd3', 400, 0, 'None', sd('2026-11-08')),
('INV-924', 'P1', 'Consultation', 'd3', 800, 0, 'None', sd('2026-11-08')),
('INV-925', 'P2', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-08')),
('INV-926', 'P3', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-09')),
('INV-927', 'P4', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-11-09')),
('INV-928', 'P5', 'Follow-up visit', 'd1', 400, 0, 'None', sd('2026-11-09')),
('INV-929', 'P6', 'Follow-up visit', 'd1', 400, 0, 'None', sd('2026-11-10')),
('INV-930', 'P1', 'Consultation', 'd1', 800, 0, 'None', sd('2026-11-10')),
('INV-931', 'P2', 'Consultation', 'd1', 800, 0, 'None', sd('2026-11-11')),
('INV-932', 'P3', 'Consultation', 'd1', 800, 0, 'None', sd('2026-11-12')),
('INV-933', 'P4', 'Follow-up visit', 'd3', 400, 0, 'None', sd('2026-11-12')),
('INV-934', 'P5', 'Consultation', 'd3', 800, 0, 'None', sd('2026-11-12')),
('INV-935', 'P6', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-12')),
('INV-936', 'P1', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-13')),
('INV-937', 'P2', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-11-13')),
('INV-938', 'P3', 'Follow-up visit', 'd1', 400, 0, 'None', sd('2026-11-13')),
('INV-939', 'P4', 'Follow-up visit', 'd1', 400, 0, 'None', sd('2026-11-14')),
('INV-940', 'P5', 'Consultation', 'd1', 800, 0, 'None', sd('2026-11-14')),
('INV-941', 'P6', 'Consultation', 'd1', 800, 0, 'None', sd('2026-11-15')),
('INV-942', 'P1', 'Consultation', 'd1', 800, 0, 'None', sd('2026-11-16')),
('INV-943', 'P2', 'Follow-up visit', 'd3', 400, 0, 'None', sd('2026-11-16')),
('INV-944', 'P3', 'Consultation', 'd3', 800, 0, 'None', sd('2026-11-16')),
('INV-945', 'P4', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-16')),
('INV-946', 'P5', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-17')),
('INV-947', 'P6', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-11-17')),
('INV-948', 'P1', 'Follow-up visit', 'd1', 400, 0, 'None', sd('2026-11-17')),
('INV-949', 'P2', 'Follow-up visit', 'd1', 400, 0, 'None', sd('2026-11-18')),
('INV-950', 'P3', 'Consultation', 'd1', 800, 0, 'None', sd('2026-11-18')),
('INV-951', 'P4', 'Consultation', 'd1', 800, 0, 'None', sd('2026-11-19')),
('INV-952', 'P5', 'Consultation', 'd1', 800, 0, 'None', sd('2026-11-20')),
('INV-953', 'P6', 'Follow-up visit', 'd3', 400, 0, 'None', sd('2026-11-20')),
('INV-954', 'P1', 'Consultation', 'd3', 800, 0, 'None', sd('2026-11-20')),
('INV-955', 'P2', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-20')),
('INV-956', 'P3', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-21')),
('INV-957', 'P4', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-11-21')),
('INV-958', 'P5', 'Follow-up visit', 'd1', 400, 0, 'None', sd('2026-11-21')),
('INV-959', 'P6', 'Follow-up visit', 'd1', 400, 0, 'None', sd('2026-11-22')),
('INV-960', 'P1', 'Consultation', 'd1', 800, 0, 'None', sd('2026-11-22')),
('INV-961', 'P2', 'Consultation', 'd1', 800, 0, 'None', sd('2026-11-23')),
('INV-962', 'P3', 'Consultation', 'd1', 800, 0, 'None', sd('2026-11-24')),
('INV-963', 'P4', 'Follow-up visit', 'd3', 400, 0, 'None', sd('2026-11-24')),
('INV-964', 'P5', 'Consultation', 'd3', 800, 0, 'None', sd('2026-11-24')),
('INV-965', 'P6', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-24')),
('INV-966', 'P1', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-25')),
('INV-967', 'P2', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-11-25')),
('INV-968', 'P3', 'Follow-up visit', 'd1', 400, 0, 'None', sd('2026-11-25')),
('INV-969', 'P4', 'Follow-up visit', 'd1', 400, 0, 'None', sd('2026-11-26')),
('INV-970', 'P5', 'Consultation', 'd1', 800, 0, 'None', sd('2026-11-26')),
('INV-971', 'P6', 'Consultation', 'd1', 800, 0, 'None', sd('2026-11-27')),
('INV-H0', 'PH0', 'Consultation', 'd3', 800, 0, 'None', sd('2026-09-26')),
('INV-H1', 'PH1', 'Consultation', 'd3', 800, 0, 'None', sd('2026-09-03')),
('INV-H2', 'PH1', 'Sleeve gastrectomy', 'd3', 120000, 5000, 'Approved', sd('2026-09-15')),
('INV-H3', 'PH2', 'Consultation', 'd1', 800, 0, 'None', sd('2026-10-16')),
('INV-H4', 'PH2', 'Sleeve gastrectomy', 'd1', 120000, 10000, 'Approved', sd('2026-11-02')),
('INV-H5', 'PH3', 'Consultation', 'd3', 800, 0, 'None', sd('2026-10-05')),
('INV-H6', 'PH4', 'Consultation', 'd1', 800, 0, 'None', sd('2026-09-25')),
('INV-H7', 'PH4', 'Sleeve gastrectomy', 'd1', 120000, 0, 'None', sd('2026-10-03')),
('INV-H8', 'PH5', 'Consultation', 'd1', 800, 0, 'None', sd('2026-08-18')),
('INV-H9', 'PH5', 'Sleeve gastrectomy', 'd1', 120000, 5000, 'Approved', sd('2026-09-02')),
('INV-H10', 'PH6', 'Consultation', 'd1', 800, 0, 'None', sd('2026-09-06')),
('INV-H11', 'PH6', 'Sleeve gastrectomy', 'd1', 120000, 15000, 'Approved', sd('2026-09-24')),
('INV-H12', 'PH7', 'Consultation', 'd1', 800, 0, 'None', sd('2026-09-12')),
('INV-H13', 'PH7', 'Sleeve gastrectomy', 'd1', 120000, 0, 'None', sd('2026-09-19')),
('INV-H14', 'PH8', 'Consultation', 'd1', 800, 0, 'None', sd('2026-11-22')),
('INV-H15', 'PH9', 'Consultation', 'd3', 800, 0, 'None', sd('2026-10-28')),
('INV-H16', 'PH9', 'Sleeve gastrectomy', 'd3', 120000, 15000, 'Approved', sd('2026-11-15')),
('INV-H17', 'PH10', 'Consultation', 'd1', 800, 0, 'None', sd('2026-09-02')),
('INV-H18', 'PH10', 'Sleeve gastrectomy', 'd1', 120000, 10000, 'Approved', sd('2026-09-20')),
('INV-H19', 'PH11', 'Consultation', 'd3', 800, 0, 'None', sd('2026-10-16')),
('INV-H20', 'PH12', 'Consultation', 'd3', 800, 0, 'None', sd('2026-11-04')),
('INV-H21', 'PH13', 'Consultation', 'd3', 800, 0, 'None', sd('2026-10-03')),
('INV-H22', 'PH13', 'Sleeve gastrectomy', 'd3', 120000, 0, 'None', sd('2026-10-09')),
('INV-H23', 'PH14', 'Consultation', 'd1', 800, 0, 'None', sd('2026-08-14')),
('INV-H24', 'PH15', 'Consultation', 'd1', 800, 0, 'None', sd('2026-08-20')),
('INV-H25', 'PH16', 'Consultation', 'd1', 800, 0, 'None', sd('2026-11-12')),
('INV-H26', 'PH17', 'Consultation', 'd3', 800, 0, 'None', sd('2026-09-21')),
('INV-H27', 'PH18', 'Consultation', 'd3', 800, 0, 'None', sd('2026-09-02')),
('INV-V28', 'PH1', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-09-29')),
('INV-V29', 'PH14', 'Follow-up visit', 'd1', 400, 0, 'None', sd('2026-09-29')),
('INV-V30', 'PH10', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-09-29')),
('INV-V31', 'PH6', 'Follow-up visit', 'd1', 400, 0, 'None', sd('2026-09-29')),
('INV-V32', 'PH6', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-09-29')),
('INV-V33', 'PH6', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-09-29')),
('INV-V34', 'PH4', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-09-30')),
('INV-V35', 'PH10', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-09-30')),
('INV-V36', 'PH7', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-09-30')),
('INV-V37', 'PH5', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-10-01')),
('INV-V38', 'PH5', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-10-01')),
('INV-V39', 'PH10', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-10-01')),
('INV-V40', 'PH14', 'Follow-up visit', 'd1', 400, 0, 'None', sd('2026-10-01')),
('INV-V41', 'PH14', 'Follow-up visit', 'd1', 400, 0, 'None', sd('2026-10-01')),
('INV-V42', 'PH13', 'Follow-up visit', 'd3', 400, 0, 'None', sd('2026-10-03')),
('INV-V43', 'PH17', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-10-04')),
('INV-V44', 'PH15', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-10-04')),
('INV-V45', 'PH13', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-10-05')),
('INV-V46', 'PH13', 'Follow-up visit', 'd3', 400, 0, 'None', sd('2026-10-06')),
('INV-V47', 'PH1', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-10-06')),
('INV-V48', 'PH10', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-10-06')),
('INV-V49', 'PH13', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-10-06')),
('INV-V50', 'PH0', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-10-07')),
('INV-V51', 'PH4', 'Follow-up visit', 'd1', 400, 0, 'None', sd('2026-10-07')),
('INV-V52', 'PH6', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-10-08')),
('INV-V53', 'PH18', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-10-10')),
('INV-V54', 'PH0', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-10-10')),
('INV-V55', 'PH17', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-10-11')),
('INV-V56', 'PH0', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-10-11')),
('INV-V57', 'PH6', 'Follow-up visit', 'd1', 400, 0, 'None', sd('2026-10-12')),
('INV-V58', 'PH13', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-10-12')),
('INV-V59', 'PH18', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-10-12')),
('INV-V60', 'PH15', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-10-12')),
('INV-V61', 'PH0', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-10-13')),
('INV-V62', 'PH17', 'Follow-up visit', 'd3', 400, 0, 'None', sd('2026-10-13')),
('INV-V63', 'PH13', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-10-14')),
('INV-V64', 'PH1', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-10-14')),
('INV-V65', 'PH5', 'Follow-up visit', 'd1', 400, 0, 'None', sd('2026-10-15')),
('INV-V66', 'PH18', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-10-15')),
('INV-V67', 'PH3', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-10-15')),
('INV-V68', 'PH14', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-10-17')),
('INV-V69', 'PH18', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-10-18')),
('INV-V70', 'PH17', 'Follow-up visit', 'd3', 400, 0, 'None', sd('2026-10-18')),
('INV-V71', 'PH11', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-10-18')),
('INV-V72', 'PH6', 'Follow-up visit', 'd1', 400, 0, 'None', sd('2026-10-18')),
('INV-V73', 'PH13', 'Follow-up visit', 'd3', 400, 0, 'None', sd('2026-10-19')),
('INV-V74', 'PH18', 'Follow-up visit', 'd3', 400, 0, 'None', sd('2026-10-19')),
('INV-V75', 'PH3', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-10-19')),
('INV-V76', 'PH11', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-10-19')),
('INV-V77', 'PH6', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-10-19')),
('INV-V78', 'PH1', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-10-19')),
('INV-V79', 'PH5', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-10-20')),
('INV-V80', 'PH1', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-10-21')),
('INV-V81', 'PH0', 'Follow-up visit', 'd3', 400, 0, 'None', sd('2026-10-21')),
('INV-V82', 'PH13', 'Follow-up visit', 'd3', 400, 0, 'None', sd('2026-10-22')),
('INV-V83', 'PH17', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-10-22')),
('INV-V84', 'PH13', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-10-22')),
('INV-V85', 'PH18', 'Follow-up visit', 'd3', 400, 0, 'None', sd('2026-10-22')),
('INV-V86', 'PH2', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-10-22')),
('INV-V87', 'PH0', 'Follow-up visit', 'd3', 400, 0, 'None', sd('2026-10-24')),
('INV-V88', 'PH0', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-10-24')),
('INV-V89', 'PH18', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-10-24')),
('INV-V90', 'PH14', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-10-24')),
('INV-V91', 'PH6', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-10-25')),
('INV-V92', 'PH5', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-10-25')),
('INV-V93', 'PH3', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-10-25')),
('INV-V94', 'PH10', 'Follow-up visit', 'd1', 400, 0, 'None', sd('2026-10-25')),
('INV-V95', 'PH0', 'Follow-up visit', 'd3', 400, 0, 'None', sd('2026-10-26')),
('INV-V96', 'PH11', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-10-26')),
('INV-V97', 'PH14', 'Follow-up visit', 'd1', 400, 0, 'None', sd('2026-10-26')),
('INV-V98', 'PH17', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-10-27')),
('INV-V99', 'PH6', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-10-27')),
('INV-V100', 'PH13', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-10-27')),
('INV-V101', 'PH2', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-10-27')),
('INV-V102', 'PH1', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-10-27')),
('INV-V103', 'PH2', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-10-28')),
('INV-V104', 'PH6', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-10-28')),
('INV-V105', 'PH5', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-10-28')),
('INV-V106', 'PH4', 'Follow-up visit', 'd1', 400, 0, 'None', sd('2026-10-29')),
('INV-V107', 'PH10', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-10-29')),
('INV-V108', 'PH15', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-10-31')),
('INV-V109', 'PH2', 'Follow-up visit', 'd1', 400, 0, 'None', sd('2026-10-31')),
('INV-V110', 'PH9', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-11-01')),
('INV-V111', 'PH5', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-11-01')),
('INV-V112', 'PH11', 'Follow-up visit', 'd3', 400, 0, 'None', sd('2026-11-01')),
('INV-V113', 'PH10', 'Follow-up visit', 'd1', 400, 0, 'None', sd('2026-11-01')),
('INV-V114', 'PH6', 'Follow-up visit', 'd1', 400, 0, 'None', sd('2026-11-02')),
('INV-V115', 'PH7', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-02')),
('INV-V116', 'PH14', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-11-02')),
('INV-V117', 'PH1', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-02')),
('INV-V118', 'PH10', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-02')),
('INV-V119', 'PH2', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-03')),
('INV-V120', 'PH18', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-11-03'));
insert into invoices (id, patient_id, item, doctor_id, price, discount, discount_status, date) values
('INV-V121', 'PH3', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-03')),
('INV-V122', 'PH0', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-11-04')),
('INV-V123', 'PH0', 'Follow-up visit', 'd3', 400, 0, 'None', sd('2026-11-04')),
('INV-V124', 'PH2', 'Follow-up visit', 'd1', 400, 0, 'None', sd('2026-11-04')),
('INV-V125', 'PH17', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-11-04')),
('INV-V126', 'PH14', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-11-04')),
('INV-V127', 'PH3', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-11-04')),
('INV-V128', 'PH14', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-11-05')),
('INV-V129', 'PH0', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-11-05')),
('INV-V130', 'PH0', 'Follow-up visit', 'd3', 400, 0, 'None', sd('2026-11-05')),
('INV-V131', 'PH11', 'Follow-up visit', 'd3', 400, 0, 'None', sd('2026-11-05')),
('INV-V132', 'PH0', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-05')),
('INV-V133', 'PH15', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-11-07')),
('INV-V134', 'PH0', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-07')),
('INV-V135', 'PH3', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-11-07')),
('INV-V136', 'PH14', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-07')),
('INV-V137', 'PH11', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-11-08')),
('INV-V138', 'PH14', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-08')),
('INV-V139', 'PH12', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-11-08')),
('INV-V140', 'PH11', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-11-09')),
('INV-V141', 'PH14', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-10')),
('INV-V142', 'PH7', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-10')),
('INV-V143', 'PH7', 'Follow-up visit', 'd1', 400, 0, 'None', sd('2026-11-10')),
('INV-V144', 'PH12', 'Follow-up visit', 'd3', 400, 0, 'None', sd('2026-11-10')),
('INV-V145', 'PH3', 'Follow-up visit', 'd3', 400, 0, 'None', sd('2026-11-11')),
('INV-V146', 'PH14', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-11')),
('INV-V147', 'PH15', 'Follow-up visit', 'd1', 400, 0, 'None', sd('2026-11-12')),
('INV-V148', 'PH14', 'Follow-up visit', 'd1', 400, 0, 'None', sd('2026-11-12')),
('INV-V149', 'PH17', 'Follow-up visit', 'd3', 400, 0, 'None', sd('2026-11-12')),
('INV-V150', 'PH4', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-12')),
('INV-V151', 'PH16', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-11-14')),
('INV-V152', 'PH17', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-11-14')),
('INV-V153', 'PH18', 'Follow-up visit', 'd3', 400, 0, 'None', sd('2026-11-15')),
('INV-V154', 'PH6', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-15')),
('INV-V155', 'PH3', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-15')),
('INV-V156', 'PH1', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-15')),
('INV-V157', 'PH15', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-15')),
('INV-V158', 'PH2', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-15')),
('INV-V159', 'PH11', 'Follow-up visit', 'd3', 400, 0, 'None', sd('2026-11-15')),
('INV-V160', 'PH18', 'Follow-up visit', 'd3', 400, 0, 'None', sd('2026-11-16')),
('INV-V161', 'PH17', 'Follow-up visit', 'd3', 400, 0, 'None', sd('2026-11-16')),
('INV-V162', 'PH13', 'Follow-up visit', 'd3', 400, 0, 'None', sd('2026-11-16')),
('INV-V163', 'PH7', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-17')),
('INV-V164', 'PH12', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-11-17')),
('INV-V165', 'PH16', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-11-17')),
('INV-V166', 'PH12', 'Follow-up visit', 'd3', 400, 0, 'None', sd('2026-11-17')),
('INV-V167', 'PH0', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-11-18')),
('INV-V168', 'PH12', 'Follow-up visit', 'd3', 400, 0, 'None', sd('2026-11-18')),
('INV-V169', 'PH18', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-11-18')),
('INV-V170', 'PH11', 'Follow-up visit', 'd3', 400, 0, 'None', sd('2026-11-19')),
('INV-V171', 'PH0', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-19')),
('INV-V172', 'PH2', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-19')),
('INV-V173', 'PH6', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-11-19')),
('INV-V174', 'PH9', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-19')),
('INV-V175', 'PH14', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-19')),
('INV-V176', 'PH9', 'Follow-up visit', 'd3', 400, 0, 'None', sd('2026-11-21')),
('INV-V177', 'PH14', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-21')),
('INV-V178', 'PH12', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-21')),
('INV-V179', 'PH3', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-11-21')),
('INV-V180', 'PH7', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-21')),
('INV-V181', 'PH6', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-22')),
('INV-V182', 'PH5', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-22')),
('INV-V183', 'PH7', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-11-22')),
('INV-V184', 'PH2', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-11-23')),
('INV-V185', 'PH17', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-11-23')),
('INV-V186', 'PH3', 'Follow-up visit', 'd3', 400, 0, 'None', sd('2026-11-23')),
('INV-V187', 'PH15', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-23')),
('INV-V188', 'PH14', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-11-24')),
('INV-V189', 'PH17', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-24')),
('INV-V190', 'PH8', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-24')),
('INV-V191', 'PH14', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-11-24')),
('INV-V192', 'PH11', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-24')),
('INV-V193', 'PH10', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-11-24')),
('INV-V194', 'PH18', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-24')),
('INV-V195', 'PH14', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-25')),
('INV-V196', 'PH15', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-11-25')),
('INV-V197', 'PH9', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-11-25')),
('INV-V198', 'PH3', 'Follow-up visit', 'd3', 400, 0, 'None', sd('2026-11-25')),
('INV-V199', 'PH16', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-25')),
('INV-V200', 'PH11', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-25')),
('INV-V201', 'PH0', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-11-26')),
('INV-V202', 'PH0', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-26')),
('INV-V203', 'PH6', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-11-26')),
('INV-V204', 'PH14', 'InBody scan', 'd2', 300, 0, 'None', sd('2026-11-26')),
('INV-V205', 'PH6', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-26')),
('INV-V206', 'PH18', 'Nutrition session', 'd2', 500, 0, 'None', sd('2026-11-26')),
('INV-S0', 'PH0', 'Sleeve gastrectomy', 'd3', 120000, 0, 'None', sd('2026-11-24')),
('INV-S1', 'PH3', 'Gastric bypass (RYGB)', 'd3', 140000, 0, 'None', sd('2026-11-23')),
('INV-S2', 'PH8', 'Intragastric balloon insertion', 'd1', 45000, 0, 'None', sd('2026-11-22')),
('INV-P4N', 'P4', 'Nutrition follow-up package (6 sessions)', 'd2', 3000, 600, 'Approved', sd('2026-10-19')),
('INV-P4I', 'P4', 'InBody scans (4-pack)', 'd1', 1200, 0, 'None', sd('2026-11-16')),
('INV-XP2', 'P2', 'Nutrition program (6 sessions)', 'd2', 2700, 0, 'None', sd('2026-11-26')),
('INV-XP3', 'P3', 'InBody package (4 scans)', 'd1', 1000, 0, 'None', sd('2026-09-15')),
('INV-XP5', 'P5', 'InBody package (4 scans)', 'd2', 1000, 0, 'None', sd('2026-09-15')),
('INV-XP6', 'P6', 'Nutrition program (6 sessions)', 'd2', 2700, 0, 'None', sd('2026-11-15')),
('INV-XPH0', 'PH0', 'InBody package (4 scans)', 'd3', 1000, 100, 'Approved', sd('2026-09-27')),
('INV-XPH1', 'PH1', 'Nutrition program (6 sessions)', 'd2', 2700, 0, 'None', sd('2026-09-04')),
('INV-XPH2', 'PH2', 'InBody package (4 scans)', 'd1', 1000, 0, 'None', sd('2026-10-17')),
('INV-XPH3', 'PH3', 'Nutrition program (6 sessions)', 'd2', 2700, 270, 'Approved', sd('2026-10-06')),
('INV-XPH4', 'PH4', 'InBody package (4 scans)', 'd1', 1000, 0, 'None', sd('2026-09-26')),
('INV-XPH5', 'PH5', 'Nutrition program (6 sessions)', 'd2', 2700, 0, 'None', sd('2026-08-19')),
('INV-XPH6', 'PH6', 'InBody package (4 scans)', 'd1', 1000, 100, 'Approved', sd('2026-09-07')),
('INV-XPH7', 'PH7', 'Nutrition program (6 sessions)', 'd2', 2700, 0, 'None', sd('2026-09-13')),
('INV-XPH8', 'PH8', 'InBody package (4 scans)', 'd1', 1000, 0, 'None', sd('2026-11-23')),
('INV-XPH9', 'PH9', 'Nutrition program (6 sessions)', 'd2', 2700, 270, 'Approved', sd('2026-10-29')),
('INV-XPH10', 'PH10', 'InBody package (4 scans)', 'd1', 1000, 0, 'None', sd('2026-09-03')),
('INV-XPH11', 'PH11', 'Nutrition program (6 sessions)', 'd2', 2700, 0, 'None', sd('2026-10-17')),
('INV-XPH12', 'PH12', 'InBody package (4 scans)', 'd3', 1000, 100, 'Approved', sd('2026-11-05')),
('INV-XPH13', 'PH13', 'Nutrition program (6 sessions)', 'd2', 2700, 0, 'None', sd('2026-10-04')),
('INV-XPH14', 'PH14', 'InBody package (4 scans)', 'd1', 1000, 0, 'None', sd('2026-08-15')),
('INV-XPH15', 'PH15', 'Nutrition program (6 sessions)', 'd2', 2700, 270, 'Approved', sd('2026-08-21')),
('INV-XPH16', 'PH16', 'InBody package (4 scans)', 'd1', 1000, 0, 'None', sd('2026-11-13')),
('INV-XPH17', 'PH17', 'Nutrition program (6 sessions)', 'd2', 2700, 0, 'None', sd('2026-09-22')),
('INV-XPH18', 'PH18', 'InBody package (4 scans)', 'd3', 1000, 100, 'Approved', sd('2026-09-03'));
insert into installments (invoice_id, k, due, amount, paid_part, paid_on) values
('INV-1001', 0, sd('2026-11-13'), 20000, 20000, sd('2026-11-13')),
('INV-1001', 1, sd('2026-11-25'), 17500, 0, null),
('INV-1001', 2, sd('2026-12-25'), 17500, 0, null),
('INV-1004', 0, sd('2026-12-27'), 30000, 0, null),
('INV-1004', 1, sd('2027-01-26'), 30000, 0, null),
('INV-1004', 2, sd('2027-02-25'), 30000, 0, null),
('INV-H2', 0, sd('2026-10-15'), 19167, 0, null),
('INV-H2', 1, sd('2026-11-14'), 19167, 0, null),
('INV-H2', 2, sd('2026-12-14'), 19166, 0, null),
('INV-H4', 0, sd('2026-12-02'), 7333, 0, null),
('INV-H4', 1, sd('2027-01-01'), 7333, 0, null),
('INV-H4', 2, sd('2027-01-31'), 7334, 0, null);
insert into payments (id, invoice_id, date, amount, method, bank, ref, by_name) values
('INV-1001-PM1', 'INV-1001', sd('2026-10-13'), 60000, 'Bank transfer', null, 'RC-27048', 'Yasmin Adel'),
('INV-1001-PM2', 'INV-1001', sd('2026-11-13'), 20000, 'Installments (clinic)', null, 'RC-23065', 'Yasmin Adel'),
('INV-1002-PM3', 'INV-1002', sd('2026-11-28'), 400, 'Cash', null, 'RC-21448', 'Yasmin Adel'),
('INV-1003-PM4', 'INV-1003', sd('2026-11-25'), 800, 'Card', null, 'RC-21848', 'Yasmin Adel'),
('INV-1004-PM5', 'INV-1004', sd('2026-11-27'), 30000, 'InstaPay', null, 'RC-24048', 'Yasmin Adel'),
('INV-1005-PM6', 'INV-1005', sd('2026-07-01'), 140000, 'Bank transfer', null, 'RC-26048', 'Yasmin Adel'),
('INV-1007-PM7', 'INV-1007', sd('2026-11-28'), 800, 'InstaPay', null, 'RC-21848', 'Yasmin Adel'),
('INV-1008-PM8', 'INV-1008', sd('2026-10-28'), 2700, 'Valu', null, 'RC-23748', 'Yasmin Adel'),
('INV-901-PMh1', 'INV-901', sd('2026-10-30'), 800, 'Card', null, 'RC-21717', 'Yasmin Adel'),
('INV-902-PMh2', 'INV-902', sd('2026-10-31'), 800, 'InstaPay', null, 'RC-21717', 'Yasmin Adel'),
('INV-903-PMh3', 'INV-903', sd('2026-10-31'), 800, 'Cash', null, 'RC-21717', 'Yasmin Adel'),
('INV-904-PMh4', 'INV-904', sd('2026-10-31'), 800, 'Card', null, 'RC-21717', 'Yasmin Adel'),
('INV-905-PMh5', 'INV-905', sd('2026-10-31'), 800, 'Valu', null, 'RC-21717', 'Yasmin Adel'),
('INV-906-PMh6', 'INV-906', sd('2026-11-01'), 500, 'Cash', null, 'RC-21417', 'Yasmin Adel'),
('INV-907-PMh7', 'INV-907', sd('2026-11-01'), 300, 'Cash', null, 'RC-21217', 'Yasmin Adel'),
('INV-908-PMh8', 'INV-908', sd('2026-11-01'), 400, 'Card', null, 'RC-21317', 'Yasmin Adel'),
('INV-909-PMh9', 'INV-909', sd('2026-11-02'), 400, 'InstaPay', null, 'RC-21317', 'Yasmin Adel'),
('INV-910-PMh10', 'INV-910', sd('2026-11-02'), 800, 'Cash', null, 'RC-21717', 'Yasmin Adel'),
('INV-911-PMh11', 'INV-911', sd('2026-11-03'), 800, 'Card', null, 'RC-21717', 'Yasmin Adel'),
('INV-912-PMh12', 'INV-912', sd('2026-11-04'), 800, 'Valu', null, 'RC-21717', 'Yasmin Adel'),
('INV-913-PMh13', 'INV-913', sd('2026-11-04'), 400, 'Cash', null, 'RC-21317', 'Yasmin Adel'),
('INV-914-PMh14', 'INV-914', sd('2026-11-04'), 800, 'Cash', null, 'RC-21717', 'Yasmin Adel'),
('INV-915-PMh15', 'INV-915', sd('2026-11-04'), 500, 'Card', null, 'RC-21417', 'Yasmin Adel'),
('INV-916-PMh16', 'INV-916', sd('2026-11-05'), 500, 'InstaPay', null, 'RC-21417', 'Yasmin Adel'),
('INV-917-PMh17', 'INV-917', sd('2026-11-05'), 300, 'Cash', null, 'RC-21217', 'Yasmin Adel'),
('INV-918-PMh18', 'INV-918', sd('2026-11-05'), 400, 'Card', null, 'RC-21317', 'Yasmin Adel'),
('INV-919-PMh19', 'INV-919', sd('2026-11-06'), 400, 'Valu', null, 'RC-21317', 'Yasmin Adel'),
('INV-920-PMh20', 'INV-920', sd('2026-11-06'), 800, 'Cash', null, 'RC-21717', 'Yasmin Adel'),
('INV-921-PMh21', 'INV-921', sd('2026-11-07'), 800, 'Cash', null, 'RC-21717', 'Yasmin Adel'),
('INV-922-PMh22', 'INV-922', sd('2026-11-08'), 800, 'Card', null, 'RC-21717', 'Yasmin Adel'),
('INV-923-PMh23', 'INV-923', sd('2026-11-08'), 400, 'InstaPay', null, 'RC-21317', 'Yasmin Adel'),
('INV-924-PMh24', 'INV-924', sd('2026-11-08'), 800, 'Cash', null, 'RC-21717', 'Yasmin Adel'),
('INV-925-PMh25', 'INV-925', sd('2026-11-08'), 500, 'Card', null, 'RC-21417', 'Yasmin Adel'),
('INV-926-PMh26', 'INV-926', sd('2026-11-09'), 500, 'Valu', null, 'RC-21417', 'Yasmin Adel'),
('INV-927-PMh27', 'INV-927', sd('2026-11-09'), 300, 'Cash', null, 'RC-21217', 'Yasmin Adel'),
('INV-928-PMh28', 'INV-928', sd('2026-11-09'), 400, 'Cash', null, 'RC-21317', 'Yasmin Adel'),
('INV-929-PMh29', 'INV-929', sd('2026-11-10'), 400, 'Card', null, 'RC-21317', 'Yasmin Adel'),
('INV-930-PMh30', 'INV-930', sd('2026-11-10'), 800, 'InstaPay', null, 'RC-21717', 'Yasmin Adel'),
('INV-931-PMh31', 'INV-931', sd('2026-11-11'), 800, 'Cash', null, 'RC-21717', 'Yasmin Adel'),
('INV-932-PMh32', 'INV-932', sd('2026-11-12'), 800, 'Card', null, 'RC-21717', 'Yasmin Adel'),
('INV-933-PMh33', 'INV-933', sd('2026-11-12'), 400, 'Valu', null, 'RC-21317', 'Yasmin Adel'),
('INV-934-PMh34', 'INV-934', sd('2026-11-12'), 800, 'Cash', null, 'RC-21717', 'Yasmin Adel'),
('INV-935-PMh35', 'INV-935', sd('2026-11-12'), 500, 'Cash', null, 'RC-21417', 'Yasmin Adel'),
('INV-936-PMh36', 'INV-936', sd('2026-11-13'), 500, 'Card', null, 'RC-21417', 'Yasmin Adel'),
('INV-937-PMh37', 'INV-937', sd('2026-11-13'), 300, 'InstaPay', null, 'RC-21217', 'Yasmin Adel'),
('INV-938-PMh38', 'INV-938', sd('2026-11-13'), 400, 'Cash', null, 'RC-21317', 'Yasmin Adel'),
('INV-939-PMh39', 'INV-939', sd('2026-11-14'), 400, 'Card', null, 'RC-21317', 'Yasmin Adel'),
('INV-940-PMh40', 'INV-940', sd('2026-11-14'), 800, 'Valu', null, 'RC-21717', 'Yasmin Adel'),
('INV-941-PMh41', 'INV-941', sd('2026-11-15'), 800, 'Cash', null, 'RC-21717', 'Yasmin Adel'),
('INV-942-PMh42', 'INV-942', sd('2026-11-16'), 800, 'Cash', null, 'RC-21717', 'Yasmin Adel'),
('INV-943-PMh43', 'INV-943', sd('2026-11-16'), 400, 'Card', null, 'RC-21317', 'Yasmin Adel'),
('INV-944-PMh44', 'INV-944', sd('2026-11-16'), 800, 'InstaPay', null, 'RC-21717', 'Yasmin Adel'),
('INV-945-PMh45', 'INV-945', sd('2026-11-16'), 500, 'Cash', null, 'RC-21417', 'Yasmin Adel'),
('INV-946-PMh46', 'INV-946', sd('2026-11-17'), 500, 'Card', null, 'RC-21417', 'Yasmin Adel'),
('INV-947-PMh47', 'INV-947', sd('2026-11-17'), 300, 'Valu', null, 'RC-21217', 'Yasmin Adel'),
('INV-948-PMh48', 'INV-948', sd('2026-11-17'), 400, 'Cash', null, 'RC-21317', 'Yasmin Adel'),
('INV-949-PMh49', 'INV-949', sd('2026-11-18'), 400, 'Cash', null, 'RC-21317', 'Yasmin Adel'),
('INV-950-PMh50', 'INV-950', sd('2026-11-18'), 800, 'Card', null, 'RC-21717', 'Yasmin Adel'),
('INV-951-PMh51', 'INV-951', sd('2026-11-19'), 800, 'InstaPay', null, 'RC-21717', 'Yasmin Adel'),
('INV-952-PMh52', 'INV-952', sd('2026-11-20'), 800, 'Cash', null, 'RC-21717', 'Yasmin Adel'),
('INV-953-PMh53', 'INV-953', sd('2026-11-20'), 400, 'Card', null, 'RC-21317', 'Yasmin Adel'),
('INV-954-PMh54', 'INV-954', sd('2026-11-20'), 800, 'Valu', null, 'RC-21717', 'Yasmin Adel'),
('INV-955-PMh55', 'INV-955', sd('2026-11-20'), 500, 'Cash', null, 'RC-21417', 'Yasmin Adel'),
('INV-956-PMh56', 'INV-956', sd('2026-11-21'), 500, 'Cash', null, 'RC-21417', 'Yasmin Adel'),
('INV-957-PMh57', 'INV-957', sd('2026-11-21'), 300, 'Card', null, 'RC-21217', 'Yasmin Adel'),
('INV-958-PMh58', 'INV-958', sd('2026-11-21'), 400, 'InstaPay', null, 'RC-21317', 'Yasmin Adel'),
('INV-959-PMh59', 'INV-959', sd('2026-11-22'), 400, 'Cash', null, 'RC-21317', 'Yasmin Adel'),
('INV-960-PMh60', 'INV-960', sd('2026-11-22'), 800, 'Card', null, 'RC-21717', 'Yasmin Adel'),
('INV-961-PMh61', 'INV-961', sd('2026-11-23'), 800, 'Valu', null, 'RC-21717', 'Yasmin Adel'),
('INV-962-PMh62', 'INV-962', sd('2026-11-24'), 800, 'Cash', null, 'RC-21717', 'Yasmin Adel'),
('INV-963-PMh63', 'INV-963', sd('2026-11-24'), 400, 'Cash', null, 'RC-21317', 'Yasmin Adel'),
('INV-964-PMh64', 'INV-964', sd('2026-11-24'), 800, 'Card', null, 'RC-21717', 'Yasmin Adel'),
('INV-965-PMh65', 'INV-965', sd('2026-11-24'), 500, 'InstaPay', null, 'RC-21417', 'Yasmin Adel'),
('INV-966-PMh66', 'INV-966', sd('2026-11-25'), 500, 'Cash', null, 'RC-21417', 'Yasmin Adel'),
('INV-967-PMh67', 'INV-967', sd('2026-11-25'), 300, 'Card', null, 'RC-21217', 'Yasmin Adel'),
('INV-968-PMh68', 'INV-968', sd('2026-11-25'), 400, 'Valu', null, 'RC-21317', 'Yasmin Adel'),
('INV-969-PMh69', 'INV-969', sd('2026-11-26'), 400, 'Cash', null, 'RC-21317', 'Yasmin Adel'),
('INV-970-PMh70', 'INV-970', sd('2026-11-26'), 800, 'Cash', null, 'RC-21717', 'Yasmin Adel'),
('INV-971-PMh71', 'INV-971', sd('2026-11-27'), 800, 'Card', null, 'RC-21717', 'Yasmin Adel'),
('INV-H0-PMH1', 'INV-H0', sd('2026-09-26'), 800, 'Cash', null, 'RC-21586', 'Yasmin Adel'),
('INV-H1-PMH2', 'INV-H1', sd('2026-09-03'), 800, 'Cash', null, 'RC-21586', 'Clinic Admin'),
('INV-H2-PMH3a', 'INV-H2', sd('2026-09-12'), 57500, 'Card', null, 'RC-24286', 'Yasmin Adel'),
('INV-H3-PMH4', 'INV-H3', sd('2026-10-16'), 800, 'Cash', null, 'RC-21586', 'Clinic Admin'),
('INV-H4-PMH5a', 'INV-H4', sd('2026-10-30'), 55000, 'Bank transfer', null, 'RC-21786', 'Yasmin Adel'),
('INV-H4-PMH5b', 'INV-H4', sd('2026-11-20'), 33000, 'Installments (clinic)', null, 'RC-26803', 'Yasmin Adel'),
('INV-H5-PMH6', 'INV-H5', sd('2026-10-05'), 800, 'Cash', null, 'RC-21586', 'Yasmin Adel'),
('INV-H6-PMH7', 'INV-H6', sd('2026-09-25'), 800, 'Bank transfer', null, 'RC-21586', 'Yasmin Adel'),
('INV-H7-PMH8a', 'INV-H7', sd('2026-09-30'), 60000, 'Cash', null, 'RC-26786', 'Yasmin Adel'),
('INV-H7-PMH8b', 'INV-H7', sd('2026-10-21'), 60000, 'Valu', null, 'RC-26803', 'Yasmin Adel'),
('INV-H8-PMH9', 'INV-H8', sd('2026-08-18'), 800, 'Cash', null, 'RC-21586', 'Clinic Admin'),
('INV-H9-PMH10a', 'INV-H9', sd('2026-08-30'), 57500, 'Cash', null, 'RC-24286', 'Yasmin Adel'),
('INV-H9-PMH10b', 'INV-H9', sd('2026-09-20'), 11500, 'Cash', null, 'RC-23303', 'Yasmin Adel'),
('INV-H10-PMH11', 'INV-H10', sd('2026-09-06'), 800, 'Cash', null, 'RC-21717', 'Yasmin Adel'),
('INV-H11-PMH12a', 'INV-H11', sd('2026-09-21'), 52500, 'Cash', null, 'RC-28417', 'Yasmin Adel'),
('INV-H11-PMH12b', 'INV-H11', sd('2026-10-12'), 52500, 'Installments (clinic)', null, 'RC-28434', 'Yasmin Adel'),
('INV-H12-PMH13', 'INV-H12', sd('2026-09-12'), 800, 'Cash', null, 'RC-21717', 'Yasmin Adel'),
('INV-H13-PMH14a', 'INV-H13', sd('2026-09-16'), 60000, 'Cash', null, 'RC-26917', 'Yasmin Adel'),
('INV-H13-PMH14b', 'INV-H13', sd('2026-10-07'), 60000, 'Bank transfer', null, 'RC-26934', 'Yasmin Adel'),
('INV-H14-PMH15', 'INV-H14', sd('2026-11-22'), 800, 'Cash', null, 'RC-21717', 'Clinic Admin'),
('INV-H15-PMH16', 'INV-H15', sd('2026-10-28'), 800, 'Bank transfer', null, 'RC-21717', 'Clinic Admin'),
('INV-H16-PMH17a', 'INV-H16', sd('2026-11-12'), 52500, 'Bank transfer', null, 'RC-28417', 'Yasmin Adel'),
('INV-H16-PMH17b', 'INV-H16', sd('2026-11-27'), 31500, 'Cash', null, 'RC-25434', 'Yasmin Adel'),
('INV-H17-PMH18', 'INV-H17', sd('2026-09-02'), 800, 'Bank transfer', null, 'RC-21717', 'Yasmin Adel'),
('INV-H18-PMH19a', 'INV-H18', sd('2026-09-17'), 55000, 'Cash', null, 'RC-21917', 'Yasmin Adel'),
('INV-H18-PMH19b', 'INV-H18', sd('2026-10-08'), 11000, 'Cash', null, 'RC-22934', 'Yasmin Adel'),
('INV-H19-PMH20', 'INV-H19', sd('2026-10-16'), 800, 'Card', null, 'RC-21717', 'Yasmin Adel'),
('INV-H20-PMH21', 'INV-H20', sd('2026-11-04'), 800, 'Card', null, 'RC-21717', 'Yasmin Adel'),
('INV-H21-PMH22', 'INV-H21', sd('2026-10-03'), 800, 'Valu', null, 'RC-21717', 'Yasmin Adel'),
('INV-H22-PMH23a', 'INV-H22', sd('2026-10-06'), 60000, 'Cash', null, 'RC-26917', 'Yasmin Adel'),
('INV-H23-PMH24', 'INV-H23', sd('2026-08-14'), 800, 'Cash', null, 'RC-21717', 'Yasmin Adel'),
('INV-H24-PMH25', 'INV-H24', sd('2026-08-20'), 800, 'Cash', null, 'RC-21717', 'Clinic Admin'),
('INV-H25-PMH26', 'INV-H25', sd('2026-11-12'), 800, 'InstaPay', null, 'RC-21717', 'Yasmin Adel'),
('INV-H26-PMH27', 'INV-H26', sd('2026-09-21'), 800, 'Cash', null, 'RC-21717', 'Yasmin Adel'),
('INV-H27-PMH28', 'INV-H27', sd('2026-09-02'), 800, 'InstaPay', null, 'RC-21717', 'Clinic Admin'),
('INV-V28-PMV29', 'INV-V28', sd('2026-09-29'), 500, 'Cash', null, 'RC-21417', 'Clinic Admin'),
('INV-V29-PMV30', 'INV-V29', sd('2026-09-29'), 400, 'Valu', null, 'RC-21317', 'Yasmin Adel'),
('INV-V30-PMV31', 'INV-V30', sd('2026-09-29'), 300, 'Cash', null, 'RC-21217', 'Clinic Admin'),
('INV-V31-PMV32', 'INV-V31', sd('2026-09-29'), 400, 'Valu', null, 'RC-21317', 'Clinic Admin'),
('INV-V32-PMV33', 'INV-V32', sd('2026-09-29'), 500, 'Bank transfer', null, 'RC-21417', 'Clinic Admin'),
('INV-V33-PMV34', 'INV-V33', sd('2026-09-29'), 500, 'Cash', null, 'RC-21417', 'Yasmin Adel'),
('INV-V34-PMV35', 'INV-V34', sd('2026-09-30'), 500, 'Card', null, 'RC-21417', 'Clinic Admin'),
('INV-V35-PMV36', 'INV-V35', sd('2026-09-30'), 300, 'InstaPay', null, 'RC-21217', 'Clinic Admin'),
('INV-V36-PMV37', 'INV-V36', sd('2026-09-30'), 500, 'Valu', null, 'RC-21417', 'Yasmin Adel'),
('INV-V37-PMV38', 'INV-V37', sd('2026-10-01'), 300, 'Valu', null, 'RC-21217', 'Yasmin Adel'),
('INV-V38-PMV39', 'INV-V38', sd('2026-10-01'), 300, 'Installments (clinic)', null, 'RC-21217', 'Yasmin Adel'),
('INV-V39-PMV40', 'INV-V39', sd('2026-10-01'), 500, 'InstaPay', null, 'RC-21417', 'Yasmin Adel'),
('INV-V40-PMV41', 'INV-V40', sd('2026-10-01'), 400, 'Valu', null, 'RC-21317', 'Clinic Admin'),
('INV-V41-PMV42', 'INV-V41', sd('2026-10-01'), 400, 'Installments (clinic)', null, 'RC-21317', 'Yasmin Adel'),
('INV-V42-PMV43', 'INV-V42', sd('2026-10-03'), 400, 'Card', null, 'RC-21317', 'Clinic Admin'),
('INV-V43-PMV44', 'INV-V43', sd('2026-10-04'), 500, 'Cash', null, 'RC-21417', 'Yasmin Adel'),
('INV-V44-PMV45', 'INV-V44', sd('2026-10-04'), 300, 'Cash', null, 'RC-21217', 'Yasmin Adel'),
('INV-V45-PMV46', 'INV-V45', sd('2026-10-05'), 300, 'Card', null, 'RC-21217', 'Clinic Admin'),
('INV-V46-PMV47', 'INV-V46', sd('2026-10-06'), 400, 'Cash', null, 'RC-21317', 'Clinic Admin'),
('INV-V47-PMV48', 'INV-V47', sd('2026-10-06'), 300, 'Card', null, 'RC-21217', 'Yasmin Adel'),
('INV-V48-PMV49', 'INV-V48', sd('2026-10-06'), 500, 'Cash', null, 'RC-21417', 'Clinic Admin'),
('INV-V49-PMV50', 'INV-V49', sd('2026-10-06'), 500, 'Installments (clinic)', null, 'RC-21417', 'Clinic Admin'),
('INV-V50-PMV51', 'INV-V50', sd('2026-10-07'), 300, 'InstaPay', null, 'RC-21217', 'Yasmin Adel'),
('INV-V51-PMV52', 'INV-V51', sd('2026-10-07'), 400, 'Cash', null, 'RC-21317', 'Clinic Admin'),
('INV-V52-PMV53', 'INV-V52', sd('2026-10-08'), 500, 'Card', null, 'RC-21417', 'Clinic Admin'),
('INV-V53-PMV54', 'INV-V53', sd('2026-10-10'), 300, 'Card', null, 'RC-21217', 'Clinic Admin'),
('INV-V54-PMV55', 'INV-V54', sd('2026-10-10'), 500, 'Cash', null, 'RC-21417', 'Clinic Admin'),
('INV-V55-PMV56', 'INV-V55', sd('2026-10-11'), 500, 'Cash', null, 'RC-21417', 'Yasmin Adel'),
('INV-V56-PMV57', 'INV-V56', sd('2026-10-11'), 300, 'Cash', null, 'RC-21217', 'Clinic Admin'),
('INV-V57-PMV58', 'INV-V57', sd('2026-10-12'), 400, 'Cash', null, 'RC-21317', 'Clinic Admin'),
('INV-V58-PMV59', 'INV-V58', sd('2026-10-12'), 300, 'Cash', null, 'RC-21217', 'Yasmin Adel'),
('INV-V59-PMV60', 'INV-V59', sd('2026-10-12'), 300, 'Card', null, 'RC-21217', 'Clinic Admin'),
('INV-V60-PMV61', 'INV-V60', sd('2026-10-12'), 500, 'InstaPay', null, 'RC-21417', 'Clinic Admin'),
('INV-V61-PMV62', 'INV-V61', sd('2026-10-13'), 300, 'Card', null, 'RC-21217', 'Clinic Admin'),
('INV-V62-PMV63', 'INV-V62', sd('2026-10-13'), 400, 'Bank transfer', null, 'RC-21317', 'Yasmin Adel'),
('INV-V63-PMV64', 'INV-V63', sd('2026-10-14'), 500, 'Card', null, 'RC-21417', 'Yasmin Adel'),
('INV-V64-PMV65', 'INV-V64', sd('2026-10-14'), 500, 'InstaPay', null, 'RC-21417', 'Yasmin Adel'),
('INV-V65-PMV66', 'INV-V65', sd('2026-10-15'), 400, 'Cash', null, 'RC-21317', 'Clinic Admin'),
('INV-V66-PMV67', 'INV-V66', sd('2026-10-15'), 300, 'Cash', null, 'RC-21217', 'Yasmin Adel'),
('INV-V67-PMV68', 'INV-V67', sd('2026-10-15'), 500, 'Valu', null, 'RC-21417', 'Clinic Admin'),
('INV-V68-PMV69', 'INV-V68', sd('2026-10-17'), 500, 'Card', null, 'RC-21417', 'Clinic Admin'),
('INV-V69-PMV70', 'INV-V69', sd('2026-10-18'), 300, 'Card', null, 'RC-21217', 'Yasmin Adel'),
('INV-V70-PMV71', 'INV-V70', sd('2026-10-18'), 400, 'Bank transfer', null, 'RC-21317', 'Yasmin Adel'),
('INV-V71-PMV72', 'INV-V71', sd('2026-10-18'), 500, 'Card', null, 'RC-21417', 'Clinic Admin'),
('INV-V72-PMV73', 'INV-V72', sd('2026-10-18'), 400, 'Bank transfer', null, 'RC-21317', 'Clinic Admin'),
('INV-V73-PMV74', 'INV-V73', sd('2026-10-19'), 400, 'Card', null, 'RC-21317', 'Yasmin Adel'),
('INV-V74-PMV75', 'INV-V74', sd('2026-10-19'), 400, 'Cash', null, 'RC-21317', 'Yasmin Adel'),
('INV-V75-PMV76', 'INV-V75', sd('2026-10-19'), 500, 'Cash', null, 'RC-21417', 'Clinic Admin'),
('INV-V76-PMV77', 'INV-V76', sd('2026-10-19'), 300, 'Cash', null, 'RC-21217', 'Yasmin Adel'),
('INV-V77-PMV78', 'INV-V77', sd('2026-10-19'), 500, 'InstaPay', null, 'RC-21417', 'Yasmin Adel'),
('INV-V78-PMV79', 'INV-V78', sd('2026-10-19'), 300, 'Cash', null, 'RC-21217', 'Yasmin Adel'),
('INV-V79-PMV80', 'INV-V79', sd('2026-10-20'), 300, 'Card', null, 'RC-21217', 'Yasmin Adel'),
('INV-V80-PMV81', 'INV-V80', sd('2026-10-21'), 300, 'Card', null, 'RC-21217', 'Yasmin Adel'),
('INV-V81-PMV82', 'INV-V81', sd('2026-10-21'), 400, 'Card', null, 'RC-21317', 'Clinic Admin'),
('INV-V82-PMV83', 'INV-V82', sd('2026-10-22'), 400, 'InstaPay', null, 'RC-21317', 'Yasmin Adel'),
('INV-V83-PMV84', 'INV-V83', sd('2026-10-22'), 300, 'Installments (clinic)', null, 'RC-21217', 'Yasmin Adel'),
('INV-V84-PMV85', 'INV-V84', sd('2026-10-22'), 300, 'Cash', null, 'RC-21217', 'Yasmin Adel'),
('INV-V85-PMV86', 'INV-V85', sd('2026-10-22'), 400, 'Cash', null, 'RC-21317', 'Clinic Admin'),
('INV-V86-PMV87', 'INV-V86', sd('2026-10-22'), 500, 'Cash', null, 'RC-21417', 'Clinic Admin'),
('INV-V87-PMV88', 'INV-V87', sd('2026-10-24'), 400, 'InstaPay', null, 'RC-21317', 'Clinic Admin'),
('INV-V88-PMV89', 'INV-V88', sd('2026-10-24'), 500, 'Cash', null, 'RC-21417', 'Clinic Admin'),
('INV-V89-PMV90', 'INV-V89', sd('2026-10-24'), 300, 'Bank transfer', null, 'RC-21217', 'Clinic Admin'),
('INV-V90-PMV91', 'INV-V90', sd('2026-10-24'), 300, 'Cash', null, 'RC-21217', 'Yasmin Adel'),
('INV-V91-PMV92', 'INV-V91', sd('2026-10-25'), 300, 'Installments (clinic)', null, 'RC-21217', 'Yasmin Adel'),
('INV-V92-PMV93', 'INV-V92', sd('2026-10-25'), 300, 'Card', null, 'RC-21217', 'Yasmin Adel'),
('INV-V93-PMV94', 'INV-V93', sd('2026-10-25'), 500, 'Bank transfer', null, 'RC-21417', 'Clinic Admin'),
('INV-V94-PMV95', 'INV-V94', sd('2026-10-25'), 400, 'InstaPay', null, 'RC-21317', 'Yasmin Adel'),
('INV-V95-PMV96', 'INV-V95', sd('2026-10-26'), 400, 'Valu', null, 'RC-21317', 'Clinic Admin'),
('INV-V96-PMV97', 'INV-V96', sd('2026-10-26'), 300, 'Valu', null, 'RC-21217', 'Yasmin Adel'),
('INV-V97-PMV98', 'INV-V97', sd('2026-10-26'), 400, 'Cash', null, 'RC-21317', 'Yasmin Adel'),
('INV-V98-PMV99', 'INV-V98', sd('2026-10-27'), 300, 'Bank transfer', null, 'RC-21217', 'Yasmin Adel'),
('INV-V99-PMV100', 'INV-V99', sd('2026-10-27'), 500, 'Cash', null, 'RC-21417', 'Clinic Admin'),
('INV-V100-PMV101', 'INV-V100', sd('2026-10-27'), 300, 'Card', null, 'RC-21348', 'Clinic Admin'),
('INV-V101-PMV102', 'INV-V101', sd('2026-10-27'), 500, 'Bank transfer', null, 'RC-21548', 'Yasmin Adel'),
('INV-V102-PMV103', 'INV-V102', sd('2026-10-27'), 500, 'Bank transfer', null, 'RC-21548', 'Clinic Admin'),
('INV-V103-PMV104', 'INV-V103', sd('2026-10-28'), 500, 'Installments (clinic)', null, 'RC-21548', 'Yasmin Adel'),
('INV-V104-PMV105', 'INV-V104', sd('2026-10-28'), 500, 'Cash', null, 'RC-21548', 'Clinic Admin'),
('INV-V105-PMV106', 'INV-V105', sd('2026-10-28'), 500, 'Bank transfer', null, 'RC-21548', 'Clinic Admin'),
('INV-V106-PMV107', 'INV-V106', sd('2026-10-29'), 400, 'Cash', null, 'RC-21448', 'Yasmin Adel'),
('INV-V107-PMV108', 'INV-V107', sd('2026-10-29'), 500, 'Card', null, 'RC-21548', 'Clinic Admin'),
('INV-V108-PMV109', 'INV-V108', sd('2026-10-31'), 300, 'Cash', null, 'RC-21348', 'Clinic Admin'),
('INV-V109-PMV110', 'INV-V109', sd('2026-10-31'), 400, 'Cash', null, 'RC-21448', 'Clinic Admin'),
('INV-V110-PMV111', 'INV-V110', sd('2026-11-01'), 300, 'InstaPay', null, 'RC-21348', 'Clinic Admin'),
('INV-V111-PMV112', 'INV-V111', sd('2026-11-01'), 300, 'Card', null, 'RC-21348', 'Clinic Admin'),
('INV-V112-PMV113', 'INV-V112', sd('2026-11-01'), 400, 'InstaPay', null, 'RC-21448', 'Yasmin Adel'),
('INV-V113-PMV114', 'INV-V113', sd('2026-11-01'), 400, 'Cash', null, 'RC-21448', 'Clinic Admin');
insert into payments (id, invoice_id, date, amount, method, bank, ref, by_name) values
('INV-V114-PMV115', 'INV-V114', sd('2026-11-02'), 400, 'InstaPay', null, 'RC-21448', 'Yasmin Adel'),
('INV-V115-PMV116', 'INV-V115', sd('2026-11-02'), 500, 'Card', null, 'RC-21548', 'Clinic Admin'),
('INV-V116-PMV117', 'INV-V116', sd('2026-11-02'), 300, 'Valu', null, 'RC-21348', 'Yasmin Adel'),
('INV-V117-PMV118', 'INV-V117', sd('2026-11-02'), 500, 'Bank transfer', null, 'RC-21548', 'Yasmin Adel'),
('INV-V118-PMV119', 'INV-V118', sd('2026-11-02'), 500, 'Bank transfer', null, 'RC-21548', 'Clinic Admin'),
('INV-V119-PMV120', 'INV-V119', sd('2026-11-03'), 500, 'InstaPay', null, 'RC-21548', 'Yasmin Adel'),
('INV-V120-PMV121', 'INV-V120', sd('2026-11-03'), 300, 'Bank transfer', null, 'RC-21348', 'Yasmin Adel'),
('INV-V121-PMV122', 'INV-V121', sd('2026-11-03'), 500, 'Installments (clinic)', null, 'RC-21548', 'Clinic Admin'),
('INV-V122-PMV123', 'INV-V122', sd('2026-11-04'), 300, 'Cash', null, 'RC-21348', 'Clinic Admin'),
('INV-V123-PMV124', 'INV-V123', sd('2026-11-04'), 400, 'Cash', null, 'RC-21448', 'Clinic Admin'),
('INV-V124-PMV125', 'INV-V124', sd('2026-11-04'), 400, 'Card', null, 'RC-21448', 'Clinic Admin'),
('INV-V125-PMV126', 'INV-V125', sd('2026-11-04'), 300, 'Cash', null, 'RC-21348', 'Yasmin Adel'),
('INV-V126-PMV127', 'INV-V126', sd('2026-11-04'), 300, 'Card', null, 'RC-21348', 'Yasmin Adel'),
('INV-V127-PMV128', 'INV-V127', sd('2026-11-04'), 300, 'InstaPay', null, 'RC-21348', 'Clinic Admin'),
('INV-V128-PMV129', 'INV-V128', sd('2026-11-05'), 300, 'Cash', null, 'RC-21348', 'Clinic Admin'),
('INV-V129-PMV130', 'INV-V129', sd('2026-11-05'), 300, 'Cash', null, 'RC-21348', 'Yasmin Adel'),
('INV-V130-PMV131', 'INV-V130', sd('2026-11-05'), 400, 'Card', null, 'RC-21448', 'Clinic Admin'),
('INV-V131-PMV132', 'INV-V131', sd('2026-11-05'), 400, 'Cash', null, 'RC-21448', 'Clinic Admin'),
('INV-V132-PMV133', 'INV-V132', sd('2026-11-05'), 500, 'Cash', null, 'RC-21548', 'Yasmin Adel'),
('INV-V133-PMV134', 'INV-V133', sd('2026-11-07'), 300, 'Bank transfer', null, 'RC-21348', 'Clinic Admin'),
('INV-V134-PMV135', 'INV-V134', sd('2026-11-07'), 500, 'InstaPay', null, 'RC-21548', 'Clinic Admin'),
('INV-V135-PMV136', 'INV-V135', sd('2026-11-07'), 300, 'Cash', null, 'RC-21348', 'Clinic Admin'),
('INV-V136-PMV137', 'INV-V136', sd('2026-11-07'), 500, 'Valu', null, 'RC-21548', 'Yasmin Adel'),
('INV-V137-PMV138', 'INV-V137', sd('2026-11-08'), 300, 'Cash', null, 'RC-21348', 'Clinic Admin'),
('INV-V138-PMV139', 'INV-V138', sd('2026-11-08'), 500, 'Cash', null, 'RC-21548', 'Yasmin Adel'),
('INV-V139-PMV140', 'INV-V139', sd('2026-11-08'), 300, 'Cash', null, 'RC-21348', 'Yasmin Adel'),
('INV-V140-PMV141', 'INV-V140', sd('2026-11-09'), 300, 'Cash', null, 'RC-21348', 'Clinic Admin'),
('INV-V141-PMV142', 'INV-V141', sd('2026-11-10'), 500, 'Bank transfer', null, 'RC-21548', 'Yasmin Adel'),
('INV-V142-PMV143', 'INV-V142', sd('2026-11-10'), 500, 'Card', null, 'RC-21548', 'Clinic Admin'),
('INV-V143-PMV144', 'INV-V143', sd('2026-11-10'), 400, 'Card', null, 'RC-21448', 'Clinic Admin'),
('INV-V144-PMV145', 'INV-V144', sd('2026-11-10'), 400, 'InstaPay', null, 'RC-21448', 'Clinic Admin'),
('INV-V145-PMV146', 'INV-V145', sd('2026-11-11'), 400, 'Cash', null, 'RC-21448', 'Yasmin Adel'),
('INV-V146-PMV147', 'INV-V146', sd('2026-11-11'), 500, 'Cash', null, 'RC-21548', 'Yasmin Adel'),
('INV-V147-PMV148', 'INV-V147', sd('2026-11-12'), 400, 'InstaPay', null, 'RC-21448', 'Yasmin Adel'),
('INV-V148-PMV149', 'INV-V148', sd('2026-11-12'), 400, 'Cash', null, 'RC-21448', 'Yasmin Adel'),
('INV-V149-PMV150', 'INV-V149', sd('2026-11-12'), 400, 'Valu', null, 'RC-21448', 'Yasmin Adel'),
('INV-V150-PMV151', 'INV-V150', sd('2026-11-12'), 500, 'Cash', null, 'RC-21548', 'Clinic Admin'),
('INV-V151-PMV152', 'INV-V151', sd('2026-11-14'), 300, 'Installments (clinic)', null, 'RC-21348', 'Yasmin Adel'),
('INV-V152-PMV153', 'INV-V152', sd('2026-11-14'), 300, 'Cash', null, 'RC-21348', 'Clinic Admin'),
('INV-V153-PMV154', 'INV-V153', sd('2026-11-15'), 400, 'Card', null, 'RC-21448', 'Yasmin Adel'),
('INV-V154-PMV155', 'INV-V154', sd('2026-11-15'), 500, 'Installments (clinic)', null, 'RC-21548', 'Clinic Admin'),
('INV-V155-PMV156', 'INV-V155', sd('2026-11-15'), 500, 'Cash', null, 'RC-21548', 'Clinic Admin'),
('INV-V156-PMV157', 'INV-V156', sd('2026-11-15'), 500, 'Card', null, 'RC-21548', 'Yasmin Adel'),
('INV-V157-PMV158', 'INV-V157', sd('2026-11-15'), 500, 'Cash', null, 'RC-21548', 'Yasmin Adel'),
('INV-V158-PMV159', 'INV-V158', sd('2026-11-15'), 500, 'Cash', null, 'RC-21548', 'Yasmin Adel'),
('INV-V159-PMV160', 'INV-V159', sd('2026-11-15'), 400, 'Card', null, 'RC-21448', 'Yasmin Adel'),
('INV-V160-PMV161', 'INV-V160', sd('2026-11-16'), 400, 'Card', null, 'RC-21448', 'Yasmin Adel'),
('INV-V161-PMV162', 'INV-V161', sd('2026-11-16'), 400, 'Bank transfer', null, 'RC-21448', 'Yasmin Adel'),
('INV-V162-PMV163', 'INV-V162', sd('2026-11-16'), 400, 'Valu', null, 'RC-21448', 'Yasmin Adel'),
('INV-V163-PMV164', 'INV-V163', sd('2026-11-17'), 500, 'Cash', null, 'RC-21548', 'Yasmin Adel'),
('INV-V164-PMV165', 'INV-V164', sd('2026-11-17'), 300, 'Cash', null, 'RC-21348', 'Yasmin Adel'),
('INV-V165-PMV166', 'INV-V165', sd('2026-11-17'), 300, 'Cash', null, 'RC-21348', 'Yasmin Adel'),
('INV-V166-PMV167', 'INV-V166', sd('2026-11-17'), 400, 'Installments (clinic)', null, 'RC-21448', 'Yasmin Adel'),
('INV-V167-PMV168', 'INV-V167', sd('2026-11-18'), 300, 'InstaPay', null, 'RC-21348', 'Clinic Admin'),
('INV-V168-PMV169', 'INV-V168', sd('2026-11-18'), 400, 'InstaPay', null, 'RC-21448', 'Clinic Admin'),
('INV-V169-PMV170', 'INV-V169', sd('2026-11-18'), 300, 'Cash', null, 'RC-21348', 'Yasmin Adel'),
('INV-V170-PMV171', 'INV-V170', sd('2026-11-19'), 400, 'Cash', null, 'RC-21448', 'Yasmin Adel'),
('INV-V171-PMV172', 'INV-V171', sd('2026-11-19'), 500, 'Bank transfer', null, 'RC-21548', 'Yasmin Adel'),
('INV-V172-PMV173', 'INV-V172', sd('2026-11-19'), 500, 'Bank transfer', null, 'RC-21548', 'Clinic Admin'),
('INV-V173-PMV174', 'INV-V173', sd('2026-11-19'), 300, 'Bank transfer', null, 'RC-21348', 'Yasmin Adel'),
('INV-V174-PMV175', 'INV-V174', sd('2026-11-19'), 500, 'Cash', null, 'RC-21548', 'Clinic Admin'),
('INV-V175-PMV176', 'INV-V175', sd('2026-11-19'), 500, 'Cash', null, 'RC-21548', 'Yasmin Adel'),
('INV-V176-PMV177', 'INV-V176', sd('2026-11-21'), 400, 'Installments (clinic)', null, 'RC-21448', 'Clinic Admin'),
('INV-V177-PMV178', 'INV-V177', sd('2026-11-21'), 500, 'Cash', null, 'RC-21548', 'Clinic Admin'),
('INV-V178-PMV179', 'INV-V178', sd('2026-11-21'), 500, 'Bank transfer', null, 'RC-21548', 'Clinic Admin'),
('INV-V179-PMV180', 'INV-V179', sd('2026-11-21'), 300, 'Bank transfer', null, 'RC-21348', 'Clinic Admin'),
('INV-V180-PMV181', 'INV-V180', sd('2026-11-21'), 500, 'InstaPay', null, 'RC-21548', 'Yasmin Adel'),
('INV-V181-PMV182', 'INV-V181', sd('2026-11-22'), 500, 'InstaPay', null, 'RC-21548', 'Yasmin Adel'),
('INV-V182-PMV183', 'INV-V182', sd('2026-11-22'), 500, 'InstaPay', null, 'RC-21548', 'Clinic Admin'),
('INV-V183-PMV184', 'INV-V183', sd('2026-11-22'), 300, 'Cash', null, 'RC-21348', 'Yasmin Adel'),
('INV-V184-PMV185', 'INV-V184', sd('2026-11-23'), 300, 'Cash', null, 'RC-21348', 'Clinic Admin'),
('INV-V185-PMV186', 'INV-V185', sd('2026-11-23'), 300, 'Card', null, 'RC-21348', 'Clinic Admin'),
('INV-V186-PMV187', 'INV-V186', sd('2026-11-23'), 400, 'InstaPay', null, 'RC-21448', 'Clinic Admin'),
('INV-V187-PMV188', 'INV-V187', sd('2026-11-23'), 500, 'Bank transfer', null, 'RC-21548', 'Yasmin Adel'),
('INV-V188-PMV189', 'INV-V188', sd('2026-11-24'), 300, 'Cash', null, 'RC-21348', 'Clinic Admin'),
('INV-V189-PMV190', 'INV-V189', sd('2026-11-24'), 500, 'InstaPay', null, 'RC-21548', 'Clinic Admin'),
('INV-V190-PMV191', 'INV-V190', sd('2026-11-24'), 500, 'InstaPay', null, 'RC-21548', 'Clinic Admin'),
('INV-V191-PMV192', 'INV-V191', sd('2026-11-24'), 300, 'Cash', null, 'RC-21348', 'Clinic Admin'),
('INV-V192-PMV193', 'INV-V192', sd('2026-11-24'), 500, 'InstaPay', null, 'RC-21548', 'Yasmin Adel'),
('INV-V193-PMV194', 'INV-V193', sd('2026-11-24'), 300, 'Card', null, 'RC-21348', 'Clinic Admin'),
('INV-V194-PMV195', 'INV-V194', sd('2026-11-24'), 500, 'Cash', null, 'RC-21548', 'Yasmin Adel'),
('INV-V195-PMV196', 'INV-V195', sd('2026-11-25'), 500, 'Cash', null, 'RC-21548', 'Clinic Admin'),
('INV-V196-PMV197', 'INV-V196', sd('2026-11-25'), 300, 'Card', null, 'RC-21348', 'Clinic Admin'),
('INV-V197-PMV198', 'INV-V197', sd('2026-11-25'), 300, 'Card', null, 'RC-21348', 'Clinic Admin'),
('INV-V198-PMV199', 'INV-V198', sd('2026-11-25'), 400, 'Card', null, 'RC-21448', 'Clinic Admin'),
('INV-V199-PMV200', 'INV-V199', sd('2026-11-25'), 500, 'InstaPay', null, 'RC-21548', 'Clinic Admin'),
('INV-V200-PMV201', 'INV-V200', sd('2026-11-25'), 500, 'Cash', null, 'RC-21548', 'Clinic Admin'),
('INV-V201-PMV202', 'INV-V201', sd('2026-11-26'), 300, 'Cash', null, 'RC-21348', 'Clinic Admin'),
('INV-V202-PMV203', 'INV-V202', sd('2026-11-26'), 500, 'Cash', null, 'RC-21548', 'Clinic Admin'),
('INV-V203-PMV204', 'INV-V203', sd('2026-11-26'), 300, 'InstaPay', null, 'RC-21348', 'Yasmin Adel'),
('INV-V204-PMV205', 'INV-V204', sd('2026-11-26'), 300, 'InstaPay', null, 'RC-21348', 'Yasmin Adel'),
('INV-V205-PMV206', 'INV-V205', sd('2026-11-26'), 500, 'Card', null, 'RC-21548', 'Yasmin Adel'),
('INV-V206-PMV207', 'INV-V206', sd('2026-11-26'), 500, 'Cash', null, 'RC-21548', 'Yasmin Adel'),
('INV-S0-PMS0', 'INV-S0', sd('2026-11-24'), 60000, 'Bank transfer', null, 'RC-26786', 'Yasmin Adel'),
('INV-S1-PMS1', 'INV-S1', sd('2026-11-23'), 42000, 'Bank transfer', null, 'RC-26786', 'Yasmin Adel'),
('INV-P4N-PMP4a', 'INV-P4N', sd('2026-10-19'), 1200, 'Cash', null, 'RC-20411', 'Yasmin Adel'),
('INV-P4I-PMP4b', 'INV-P4I', sd('2026-11-16'), 1200, 'InstaPay', null, 'IP-7781', 'Yasmin Adel'),
('INV-XP2-PMXP2', 'INV-XP2', sd('2026-11-26'), 1400, 'InstaPay', null, 'RC-26007', 'Yasmin Adel'),
('INV-XP5-PMXP5', 'INV-XP5', sd('2026-09-15'), 1000, 'Cash', null, 'RC-26028', 'Yasmin Adel'),
('INV-XP6-PMXP6', 'INV-XP6', sd('2026-11-15'), 1400, 'InstaPay', null, 'RC-26035', 'Yasmin Adel'),
('INV-XPH1-PMXPH1', 'INV-XPH1', sd('2026-09-04'), 1900, 'Valu', null, 'RC-26049', 'Yasmin Adel'),
('INV-XPH2-PMXPH2', 'INV-XPH2', sd('2026-10-17'), 1000, 'Cash', null, 'RC-26056', 'Yasmin Adel'),
('INV-XPH3-PMXPH3', 'INV-XPH3', sd('2026-10-06'), 1200, 'InstaPay', null, 'RC-26063', 'Yasmin Adel'),
('INV-XPH5-PMXPH5', 'INV-XPH5', sd('2026-08-19'), 1900, 'Valu', null, 'RC-26077', 'Yasmin Adel'),
('INV-XPH6-PMXPH6', 'INV-XPH6', sd('2026-09-07'), 900, 'Cash', null, 'RC-26084', 'Yasmin Adel'),
('INV-XPH7-PMXPH7', 'INV-XPH7', sd('2026-09-13'), 1400, 'InstaPay', null, 'RC-26091', 'Yasmin Adel'),
('INV-XPH9-PMXPH9', 'INV-XPH9', sd('2026-10-29'), 1700, 'Valu', null, 'RC-26105', 'Yasmin Adel'),
('INV-XPH10-PMXPH10', 'INV-XPH10', sd('2026-09-03'), 1000, 'Cash', null, 'RC-26112', 'Yasmin Adel'),
('INV-XPH11-PMXPH11', 'INV-XPH11', sd('2026-10-17'), 1400, 'InstaPay', null, 'RC-26119', 'Yasmin Adel'),
('INV-XPH13-PMXPH13', 'INV-XPH13', sd('2026-10-04'), 1900, 'Valu', null, 'RC-26133', 'Yasmin Adel'),
('INV-XPH14-PMXPH14', 'INV-XPH14', sd('2026-08-15'), 1000, 'Cash', null, 'RC-26140', 'Yasmin Adel'),
('INV-XPH15-PMXPH15', 'INV-XPH15', sd('2026-08-21'), 1200, 'InstaPay', null, 'RC-26147', 'Yasmin Adel'),
('INV-XPH17-PMXPH17', 'INV-XPH17', sd('2026-09-22'), 1900, 'Valu', null, 'RC-26161', 'Yasmin Adel'),
('INV-XPH18-PMXPH18', 'INV-XPH18', sd('2026-09-03'), 900, 'Cash', null, 'RC-26168', 'Yasmin Adel');
insert into refunds (id, date, patient_id, invoice_id, method, amount, reason, by_name) values
('RFH0', sd('2026-10-07'), 'PH3', 'INV-H5', 'Cash', 400, 'Cancelled follow-up package', 'Tamer Nabil'),
('RFH1', sd('2026-09-27'), 'PH4', 'INV-H6', 'Cash', 400, 'Cancelled follow-up package', 'Tamer Nabil'),
('RFH2', sd('2026-08-20'), 'PH5', 'INV-H8', 'Cash', 400, 'Cancelled follow-up package', 'Tamer Nabil');
insert into packages (id, patient_id, service_id, type, spec, doctor_id, session_count, price, invoice_id, created, status, approval, checks) values
('PS1', 'P1', 'pr2', 'Surgery', 'bar', 'd1', 1, 120000, 'INV-1001', sd('2026-10-09'), 'Active', 'Approved', '{"consent": true, "anesth": true, "hospital": true, "fasting": true}'::jsonb),
('PS2', 'P4', 'pr3', 'Surgery', 'bar', 'd1', 1, 140000, 'INV-1005', sd('2026-06-29'), 'Active', 'Approved', '{"consent": true, "anesth": true, "hospital": true, "fasting": true}'::jsonb),
('PS3', 'P1', 'pr13', 'Session', 'nut', 'd2', 6, 2700, 'INV-1008', sd('2026-10-28'), 'Active', 'Waiting', '{}'::jsonb),
('PS4', 'P2', 'pr2', 'Surgery', 'bar', 'd3', 1, 120000, 'INV-1004', sd('2026-11-27'), 'Active', 'Approved', '{"consent": true, "anesth": true, "hospital": true, "fasting": true}'::jsonb),
('PS5', 'P5', 'pr4', 'Session', 'nut', 'd2', 1, 500, 'INV-1006', sd('2026-11-28'), 'Active', 'Hold', '{}'::jsonb),
('PSH2', 'PH1', 'pr2', 'Surgery', 'bar', 'd3', 1, 120000, 'INV-H2', sd('2026-09-10'), 'Active', 'Approved', '{"consent": true, "anesth": true, "hospital": true, "fasting": true}'::jsonb),
('PSH3', 'PH2', 'pr2', 'Surgery', 'bar', 'd1', 1, 120000, 'INV-H4', sd('2026-10-28'), 'Active', 'Approved', '{"consent": true, "anesth": true, "hospital": true, "fasting": true}'::jsonb),
('PSH5', 'PH4', 'pr2', 'Surgery', 'bar', 'd1', 1, 120000, 'INV-H7', sd('2026-09-28'), 'Active', 'Approved', '{"consent": true, "anesth": true, "hospital": true, "fasting": true}'::jsonb),
('PSH6', 'PH5', 'pr2', 'Surgery', 'bar', 'd1', 1, 120000, 'INV-H9', sd('2026-08-28'), 'Active', 'Approved', '{"consent": true, "anesth": true, "hospital": true, "fasting": true}'::jsonb),
('PSH7', 'PH6', 'pr2', 'Surgery', 'bar', 'd1', 1, 120000, 'INV-H11', sd('2026-09-19'), 'Active', 'Approved', '{"consent": true, "anesth": true, "hospital": true, "fasting": true}'::jsonb),
('PSH8', 'PH7', 'pr2', 'Surgery', 'bar', 'd1', 1, 120000, 'INV-H13', sd('2026-09-14'), 'Active', 'Approved', '{"consent": true, "anesth": true, "hospital": true, "fasting": true}'::jsonb),
('PSH10', 'PH9', 'pr2', 'Surgery', 'bar', 'd3', 1, 120000, 'INV-H16', sd('2026-11-10'), 'Active', 'Approved', '{"consent": true, "anesth": true, "hospital": true, "fasting": true}'::jsonb),
('PSH11', 'PH10', 'pr2', 'Surgery', 'bar', 'd1', 1, 120000, 'INV-H18', sd('2026-09-15'), 'Active', 'Approved', '{"consent": true, "anesth": true, "hospital": true, "fasting": true}'::jsonb),
('PSH14', 'PH13', 'pr2', 'Surgery', 'bar', 'd3', 1, 120000, 'INV-H22', sd('2026-10-04'), 'Active', 'Approved', '{"consent": true, "anesth": true, "hospital": true, "fasting": true}'::jsonb),
('PSU0', 'PH0', 'pr2', 'Surgery', 'bar', 'd3', 1, 120000, 'INV-S0', sd('2026-11-23'), 'Active', 'Approved', '{"consent": true, "anesth": true, "hospital": true, "fasting": false}'::jsonb),
('PSU1', 'PH3', 'pr3', 'Surgery', 'bar', 'd3', 1, 140000, 'INV-S1', sd('2026-11-22'), 'Active', 'Approved', '{"consent": true, "anesth": false, "hospital": true, "fasting": false}'::jsonb),
('PSU2', 'PH8', 'pr10', 'Surgery', 'endo', 'd1', 1, 45000, 'INV-S2', sd('2026-11-21'), 'Active', 'Approved', '{"consent": false, "anesth": false, "hospital": false, "fasting": false}'::jsonb),
('PSP4N', 'P4', 'pr7', 'Session', 'nut', 'd2', 6, 3000, 'INV-P4N', sd('2026-10-19'), 'Active', 'Approved', '{}'::jsonb),
('PSP4I', 'P4', 'pr5', 'Session', 'inb', 'd1', 4, 1200, 'INV-P4I', sd('2026-11-16'), 'Active', 'Approved', '{}'::jsonb),
('PSXP2', 'P2', 'pr13', 'Session', 'nut', 'd2', 6, 2700, 'INV-XP2', sd('2026-11-26'), 'Active', 'Approved', '{}'::jsonb),
('PSXP3', 'P3', 'pr14', 'Session', 'inb', 'd1', 4, 1000, 'INV-XP3', sd('2026-09-15'), 'Active', 'Approved', '{}'::jsonb),
('PSXP5', 'P5', 'pr14', 'Session', 'inb', 'd2', 4, 1000, 'INV-XP5', sd('2026-09-15'), 'Active', 'Approved', '{}'::jsonb),
('PSXP6', 'P6', 'pr13', 'Session', 'nut', 'd2', 6, 2700, 'INV-XP6', sd('2026-11-15'), 'Active', 'Approved', '{}'::jsonb),
('PSXPH0', 'PH0', 'pr14', 'Session', 'inb', 'd3', 4, 1000, 'INV-XPH0', sd('2026-09-27'), 'Active', 'Approved', '{}'::jsonb),
('PSXPH1', 'PH1', 'pr13', 'Session', 'nut', 'd2', 6, 2700, 'INV-XPH1', sd('2026-09-04'), 'Active', 'Approved', '{}'::jsonb),
('PSXPH2', 'PH2', 'pr14', 'Session', 'inb', 'd1', 4, 1000, 'INV-XPH2', sd('2026-10-17'), 'Active', 'Approved', '{}'::jsonb),
('PSXPH3', 'PH3', 'pr13', 'Session', 'nut', 'd2', 6, 2700, 'INV-XPH3', sd('2026-10-06'), 'Active', 'Approved', '{}'::jsonb),
('PSXPH4', 'PH4', 'pr14', 'Session', 'inb', 'd1', 4, 1000, 'INV-XPH4', sd('2026-09-26'), 'Active', 'Approved', '{}'::jsonb),
('PSXPH5', 'PH5', 'pr13', 'Session', 'nut', 'd2', 6, 2700, 'INV-XPH5', sd('2026-08-19'), 'Active', 'Approved', '{}'::jsonb),
('PSXPH6', 'PH6', 'pr14', 'Session', 'inb', 'd1', 4, 1000, 'INV-XPH6', sd('2026-09-07'), 'Active', 'Approved', '{}'::jsonb),
('PSXPH7', 'PH7', 'pr13', 'Session', 'nut', 'd2', 6, 2700, 'INV-XPH7', sd('2026-09-13'), 'Active', 'Approved', '{}'::jsonb),
('PSXPH8', 'PH8', 'pr14', 'Session', 'inb', 'd1', 4, 1000, 'INV-XPH8', sd('2026-11-23'), 'Active', 'Approved', '{}'::jsonb),
('PSXPH9', 'PH9', 'pr13', 'Session', 'nut', 'd2', 6, 2700, 'INV-XPH9', sd('2026-10-29'), 'Active', 'Approved', '{}'::jsonb),
('PSXPH10', 'PH10', 'pr14', 'Session', 'inb', 'd1', 4, 1000, 'INV-XPH10', sd('2026-09-03'), 'Active', 'Approved', '{}'::jsonb),
('PSXPH11', 'PH11', 'pr13', 'Session', 'nut', 'd2', 6, 2700, 'INV-XPH11', sd('2026-10-17'), 'Active', 'Approved', '{}'::jsonb),
('PSXPH12', 'PH12', 'pr14', 'Session', 'inb', 'd3', 4, 1000, 'INV-XPH12', sd('2026-11-05'), 'Active', 'Approved', '{}'::jsonb),
('PSXPH13', 'PH13', 'pr13', 'Session', 'nut', 'd2', 6, 2700, 'INV-XPH13', sd('2026-10-04'), 'Active', 'Approved', '{}'::jsonb),
('PSXPH14', 'PH14', 'pr14', 'Session', 'inb', 'd1', 4, 1000, 'INV-XPH14', sd('2026-08-15'), 'Active', 'Approved', '{}'::jsonb),
('PSXPH15', 'PH15', 'pr13', 'Session', 'nut', 'd2', 6, 2700, 'INV-XPH15', sd('2026-08-21'), 'Active', 'Approved', '{}'::jsonb),
('PSXPH16', 'PH16', 'pr14', 'Session', 'inb', 'd1', 4, 1000, 'INV-XPH16', sd('2026-11-13'), 'Active', 'Approved', '{}'::jsonb),
('PSXPH17', 'PH17', 'pr13', 'Session', 'nut', 'd2', 6, 2700, 'INV-XPH17', sd('2026-09-22'), 'Active', 'Approved', '{}'::jsonb),
('PSXPH18', 'PH18', 'pr14', 'Session', 'inb', 'd3', 4, 1000, 'INV-XPH18', sd('2026-09-03'), 'Active', 'Approved', '{}'::jsonb);
insert into appointments (id, date, time, doctor_id, spec, patient_id, lead_id, name, phone, status, type, room_id, package_id) values
('A101', sd('2026-11-28'), '10:00'::time, 'd1', 'fu', 'P1', 'L1', 'Mariam Adel', '01023456781', 'Done', 'Follow-up', 'R1', null),
('A102', sd('2026-11-28'), '11:00'::time, 'd1', 'bar', 'P3', 'L3', 'Nada Hossam', '01223472619', 'With doctor', 'Consultation', 'R1', null),
('A103', sd('2026-11-28'), '11:30'::time, 'd3', 'bar', null, 'L4', 'Mostafa Kamal', '01523480538', 'Confirmed', 'Consultation', null, null),
('A104', sd('2026-11-28'), '12:30'::time, 'd1', 'bar', null, 'L16', 'Sherif Magdy', '01523575566', 'Confirmed', 'Consultation', null, null),
('A105', sd('2026-11-28'), '13:00'::time, 'd2', 'nut', 'P5', 'L11', 'Aya Mohamed', '01223535971', 'Arrived', 'Session', null, 'PS5'),
('A106', sd('2026-11-28'), '14:00'::time, 'd3', 'fu', 'P6', 'L13', 'Laila Nasser', '01023551809', 'Booked', 'Follow-up', null, null),
('A107', sd('2026-11-28'), '15:00'::time, 'd1', 'fu', 'P4', 'L10', 'Hany Saad', '01123528052', 'Confirmed', 'Follow-up', null, null),
('A108', sd('2026-11-28'), '16:00'::time, 'd2', 'inb', 'P2', 'L2', 'Ahmed Samy', '01123464700', 'Booked', 'InBody', null, null),
('A109', sd('2026-11-28'), '17:00'::time, 'd1', 'bar', 'P2', 'L2', 'Ahmed Samy', '01123464700', 'Booked', 'Session', null, null),
('A110', sd('2026-11-29'), '10:30'::time, 'd1', 'bar', null, 'L7', 'Reem Ashraf', '01223504295', 'Booked', 'Consultation', null, null),
('A111', sd('2026-11-29'), '12:00'::time, 'd3', 'bar', 'P2', 'L2', 'Ahmed Samy', '01123464700', 'Booked', 'Surgery', null, 'PS4'),
('A112', sd('2026-11-30'), '13:00'::time, 'd2', 'nut', 'P1', 'L1', 'Mariam Adel', '01023456781', 'Booked', 'Session', null, 'PS3'),
('A113', sd('2026-11-27'), '12:00'::time, 'd1', 'bar', 'P3', 'L3', 'Nada Hossam', '01223472619', 'No-show', 'Consultation', null, null),
('A114', sd('2026-10-13'), '09:00'::time, 'd1', 'bar', 'P1', 'L1', 'Mariam Adel', '01023456781', 'Done', 'Surgery', null, 'PS1'),
('A115', sd('2026-07-01'), '09:00'::time, 'd1', 'bar', 'P4', 'L10', 'Hany Saad', '01123528052', 'Done', 'Surgery', null, 'PS2'),
('A116', sd('2026-10-29'), '13:00'::time, 'd2', 'nut', 'P1', 'L1', 'Mariam Adel', '01023456781', 'Done', 'Session', null, 'PS3'),
('A117', sd('2026-11-12'), '13:00'::time, 'd2', 'nut', 'P1', 'L1', 'Mariam Adel', '01023456781', 'Done', 'Session', null, 'PS3'),
('AH0', sd('2026-09-26'), '15:00'::time, 'd3', 'bar', 'PH0', 'LH1', 'Mohamed Soliman', '01150302460', 'Done', 'Consultation', null, null),
('AH1', sd('2026-09-25'), '13:30'::time, 'd1', 'bar', null, 'LH3', 'Hossam Farouk', '01544993019', 'Done', 'Consultation', null, null),
('AH2', sd('2026-08-16'), '17:00'::time, 'd3', 'bar', null, 'LH4', 'Amira Helmy', '01048491430', 'No-show', 'Consultation', null, null),
('AH3', sd('2026-08-20'), '11:00'::time, 'd3', 'bar', null, 'LH12', 'Sameh Helmy', '01059944978', 'Done', 'Consultation', null, null),
('AH4', sd('2026-09-03'), '10:00'::time, 'd3', 'bar', 'PH1', 'LH14', 'Tamer Saeed', '01288798561', 'Done', 'Consultation', null, null),
('AH5', sd('2026-09-15'), '09:00'::time, 'd3', 'bar', 'PH1', 'LH14', 'Tamer Saeed', '01288798561', 'Done', 'Surgery', null, 'PSH2'),
('AH6', sd('2026-10-15'), '14:00'::time, 'd3', 'fu', 'PH1', 'LH14', 'Tamer Saeed', '01288798561', 'Done', 'Follow-up', null, null),
('AH7', sd('2026-11-14'), '13:00'::time, 'd3', 'fu', 'PH1', 'LH14', 'Tamer Saeed', '01288798561', 'Done', 'Follow-up', null, null),
('AH8', sd('2026-11-04'), '10:30'::time, 'd3', 'bar', null, 'LH15', 'Sara Ragab', '01529905190', 'Done', 'Consultation', null, null),
('AH9', sd('2026-10-16'), '10:30'::time, 'd1', 'bar', 'PH2', 'LH17', 'Tamer Saeed', '01129352225', 'Done', 'Consultation', null, null),
('AH10', sd('2026-11-02'), '09:00'::time, 'd1', 'bar', 'PH2', 'LH17', 'Tamer Saeed', '01129352225', 'Done', 'Surgery', null, 'PSH3'),
('AH11', sd('2026-10-05'), '14:00'::time, 'd3', 'bar', 'PH3', 'LH20', 'Ahmed Mansour', '01090121328', 'Done', 'Consultation', null, null),
('AH12', sd('2026-08-21'), '11:00'::time, 'd1', 'bar', null, 'LH27', 'Rana Mansour', '01551170472', 'No-show', 'Consultation', null, null),
('AH13', sd('2026-09-25'), '12:30'::time, 'd1', 'bar', 'PH4', 'LH28', 'Rana Ragab', '01090884828', 'Done', 'Consultation', null, null),
('AH14', sd('2026-10-03'), '09:00'::time, 'd1', 'bar', 'PH4', 'LH28', 'Rana Ragab', '01090884828', 'Done', 'Surgery', null, 'PSH5'),
('AH15', sd('2026-11-02'), '16:00'::time, 'd1', 'fu', 'PH4', 'LH28', 'Rana Ragab', '01090884828', 'No-show', 'Follow-up', null, null),
('AH16', sd('2026-10-07'), '13:00'::time, 'd1', 'bar', null, 'LH29', 'Mostafa Ragab', '01154325740', 'No-show', 'Consultation', null, null),
('AH17', sd('2026-10-27'), '14:00'::time, 'd1', 'bar', null, 'LH36', 'Noha Zaki', '01064910627', 'Done', 'Consultation', null, null),
('AH18', sd('2026-11-08'), '17:30'::time, 'd1', 'bar', null, 'LH44', 'Dalia Helmy', '01028517913', 'Done', 'Consultation', null, null),
('AH19', sd('2026-11-01'), '15:30'::time, 'd3', 'bar', null, 'LH48', 'Mostafa Hassan', '01040578300', 'No-show', 'Consultation', null, null),
('AH20', sd('2026-08-18'), '10:00'::time, 'd1', 'bar', 'PH5', 'LH51', 'Hala Salem', '01535598979', 'Done', 'Consultation', null, null),
('AH21', sd('2026-09-02'), '09:00'::time, 'd1', 'bar', 'PH5', 'LH51', 'Hala Salem', '01535598979', 'Done', 'Surgery', null, 'PSH6'),
('AH22', sd('2026-10-02'), '12:00'::time, 'd1', 'fu', 'PH5', 'LH51', 'Hala Salem', '01535598979', 'Done', 'Follow-up', null, null),
('AH23', sd('2026-09-15'), '10:30'::time, 'd1', 'bar', null, 'LH56', 'Ahmed Saeed', '01034355009', 'Cancelled', 'Consultation', null, null),
('AH24', sd('2026-08-25'), '17:30'::time, 'd3', 'bar', null, 'LH62', 'Reham Mansour', '01222534507', 'No-show', 'Consultation', null, null),
('AH25', sd('2026-10-07'), '15:30'::time, 'd3', 'bar', null, 'LH64', 'Hesham Saeed', '01081643609', 'Cancelled', 'Consultation', null, null),
('AH26', sd('2026-08-13'), '16:00'::time, 'd3', 'bar', null, 'LH73', 'Mostafa Salem', '01142197012', 'Done', 'Consultation', null, null),
('AH27', sd('2026-09-06'), '11:00'::time, 'd1', 'bar', 'PH6', 'LH74', 'Amr Fouad', '01234818635', 'Done', 'Consultation', null, null),
('AH28', sd('2026-09-24'), '09:00'::time, 'd1', 'bar', 'PH6', 'LH74', 'Amr Fouad', '01234818635', 'Done', 'Surgery', null, 'PSH7'),
('AH29', sd('2026-10-24'), '16:00'::time, 'd1', 'fu', 'PH6', 'LH74', 'Amr Fouad', '01234818635', 'Done', 'Follow-up', null, null),
('AH30', sd('2026-11-23'), '16:00'::time, 'd1', 'fu', 'PH6', 'LH74', 'Amr Fouad', '01234818635', 'Done', 'Follow-up', null, null),
('AH31', sd('2026-09-22'), '15:00'::time, 'd1', 'bar', null, 'LH78', 'Mona Badawy', '01255457126', 'Done', 'Consultation', null, null),
('AH32', sd('2026-09-12'), '15:30'::time, 'd1', 'bar', 'PH7', 'LH83', 'Rana Farouk', '01569388682', 'Done', 'Consultation', null, null),
('AH33', sd('2026-09-19'), '09:00'::time, 'd1', 'bar', 'PH7', 'LH83', 'Rana Farouk', '01569388682', 'Done', 'Surgery', null, 'PSH8'),
('AH34', sd('2026-10-19'), '15:00'::time, 'd1', 'fu', 'PH7', 'LH83', 'Rana Farouk', '01569388682', 'Done', 'Follow-up', null, null),
('AH35', sd('2026-11-18'), '15:00'::time, 'd1', 'fu', 'PH7', 'LH83', 'Rana Farouk', '01569388682', 'Done', 'Follow-up', null, null),
('AH36', sd('2026-11-22'), '12:30'::time, 'd1', 'bar', 'PH8', 'LH89', 'Mahmoud Ragab', '01113176947', 'Done', 'Consultation', null, null),
('AH37', sd('2026-10-28'), '10:30'::time, 'd3', 'bar', 'PH9', 'LH90', 'Nour Soliman', '01263507759', 'Done', 'Consultation', null, null),
('AH38', sd('2026-11-15'), '09:00'::time, 'd3', 'bar', 'PH9', 'LH90', 'Nour Soliman', '01263507759', 'Done', 'Surgery', null, 'PSH10'),
('AH39', sd('2026-10-18'), '14:00'::time, 'd1', 'bar', null, 'LH103', 'Noha Fouad', '01585158555', 'Done', 'Consultation', null, null),
('AH40', sd('2026-08-20'), '15:30'::time, 'd1', 'bar', null, 'LH109', 'Rasha Zaki', '01182319076', 'Done', 'Consultation', null, null),
('AH41', sd('2026-11-27'), '15:00'::time, 'd3', 'bar', null, 'LH114', 'Noha Soliman', '01231798789', 'Done', 'Consultation', null, null),
('AH42', sd('2026-09-02'), '13:00'::time, 'd1', 'bar', 'PH10', 'LH124', 'Wael Zaki', '01045902357', 'Done', 'Consultation', null, null),
('AH43', sd('2026-09-20'), '09:00'::time, 'd1', 'bar', 'PH10', 'LH124', 'Wael Zaki', '01045902357', 'Done', 'Surgery', null, 'PSH11'),
('AH44', sd('2026-10-20'), '13:00'::time, 'd1', 'fu', 'PH10', 'LH124', 'Wael Zaki', '01045902357', 'Done', 'Follow-up', null, null),
('AH45', sd('2026-08-15'), '16:00'::time, 'd1', 'bar', null, 'LH125', 'Rana Nabil', '01165809560', 'No-show', 'Consultation', null, null),
('AH46', sd('2026-09-08'), '16:00'::time, 'd1', 'bar', null, 'LH129', 'Shaimaa Ezzat', '01197611531', 'No-show', 'Consultation', null, null),
('AH47', sd('2026-11-24'), '13:30'::time, 'd3', 'bar', null, 'LH130', 'Sameh Zaki', '01295283098', 'Cancelled', 'Consultation', null, null),
('AH48', sd('2026-10-16'), '10:00'::time, 'd3', 'bar', 'PH11', 'LH134', 'Mona Gamal', '01237763111', 'Done', 'Consultation', null, null),
('AH49', sd('2026-08-10'), '10:30'::time, 'd3', 'bar', null, 'LH136', 'Mahmoud Helmy', '01019554010', 'No-show', 'Consultation', null, null),
('AH50', sd('2026-09-27'), '15:30'::time, 'd3', 'bar', null, 'LH139', 'Rana Shawky', '01535090852', 'Done', 'Consultation', null, null),
('AH51', sd('2026-11-04'), '17:00'::time, 'd3', 'bar', 'PH12', 'LH142', 'Mahmoud Ragab', '01261980125', 'Done', 'Consultation', null, null),
('AH52', sd('2026-11-14'), '11:30'::time, 'd3', 'bar', null, 'LH143', 'Hesham Shawky', '01512301776', 'Cancelled', 'Consultation', null, null),
('AH53', sd('2026-10-03'), '10:00'::time, 'd3', 'bar', 'PH13', 'LH145', 'Ahmed Ezzat', '01181345549', 'Done', 'Consultation', null, null),
('AH54', sd('2026-10-09'), '09:00'::time, 'd3', 'bar', 'PH13', 'LH145', 'Ahmed Ezzat', '01181345549', 'Done', 'Surgery', null, 'PSH14'),
('AH55', sd('2026-11-08'), '11:00'::time, 'd3', 'fu', 'PH13', 'LH145', 'Ahmed Ezzat', '01181345549', 'No-show', 'Follow-up', null, null),
('AH56', sd('2026-08-14'), '14:30'::time, 'd1', 'bar', 'PH14', 'LH149', 'Sara Salem', '01185448917', 'Done', 'Consultation', null, null),
('AH57', sd('2026-08-20'), '17:00'::time, 'd1', 'bar', 'PH15', 'LH151', 'Mahmoud Farouk', '01539539246', 'Done', 'Consultation', null, null),
('AH58', sd('2026-11-12'), '11:30'::time, 'd1', 'bar', 'PH16', 'LH152', 'Yara Gamal', '01012788133', 'Done', 'Consultation', null, null),
('AH59', sd('2026-10-29'), '12:30'::time, 'd1', 'bar', null, 'LH154', 'Yara Helmy', '01274162709', 'Done', 'Consultation', null, null),
('AH60', sd('2026-09-04'), '11:30'::time, 'd1', 'bar', null, 'LH156', 'Rana Soliman', '01018549072', 'Done', 'Consultation', null, null),
('AH61', sd('2026-09-21'), '15:00'::time, 'd3', 'bar', 'PH17', 'LH158', 'Sara Salem', '01217461833', 'Done', 'Consultation', null, null),
('AH62', sd('2026-09-02'), '13:30'::time, 'd3', 'bar', 'PH18', 'LH160', 'Asmaa Salem', '01078048897', 'Done', 'Consultation', null, null),
('AV63', sd('2026-09-29'), '17:40'::time, 'd2', 'nut', 'PH1', 'LH14', 'Tamer Saeed', '01288798561', 'Done', 'Session', null, null),
('AV64', sd('2026-09-29'), '16:20'::time, 'd1', 'fu', 'PH14', 'LH149', 'Sara Salem', '01185448917', 'Done', 'Follow-up', null, null),
('AV65', sd('2026-09-29'), '17:00'::time, 'd2', 'inb', 'PH10', 'LH124', 'Wael Zaki', '01045902357', 'Done', 'InBody', null, null),
('AV66', sd('2026-09-29'), '17:20'::time, 'd1', 'fu', 'PH6', 'LH74', 'Amr Fouad', '01234818635', 'Done', 'Follow-up', null, null),
('AV67', sd('2026-09-29'), '14:40'::time, 'd2', 'nut', 'PH6', 'LH74', 'Amr Fouad', '01234818635', 'Done', 'Session', null, null),
('AV68', sd('2026-09-29'), '13:40'::time, 'd2', 'nut', 'PH6', 'LH74', 'Amr Fouad', '01234818635', 'Done', 'Session', null, null),
('AV69', sd('2026-09-30'), '13:00'::time, 'd2', 'nut', 'PH4', 'LH28', 'Rana Ragab', '01090884828', 'Done', 'Session', null, null),
('AV70', sd('2026-09-30'), '12:20'::time, 'd2', 'inb', 'PH10', 'LH124', 'Wael Zaki', '01045902357', 'Done', 'InBody', null, null),
('AV71', sd('2026-09-30'), '12:00'::time, 'd2', 'nut', 'PH7', 'LH83', 'Rana Farouk', '01569388682', 'Done', 'Session', null, null),
('AV72', sd('2026-10-01'), '16:00'::time, 'd2', 'inb', 'PH5', 'LH51', 'Hala Salem', '01535598979', 'Done', 'InBody', null, null),
('AV73', sd('2026-10-01'), '12:00'::time, 'd2', 'inb', 'PH5', 'LH51', 'Hala Salem', '01535598979', 'Done', 'InBody', null, null),
('AV74', sd('2026-10-01'), '14:20'::time, 'd2', 'nut', 'PH10', 'LH124', 'Wael Zaki', '01045902357', 'Done', 'Session', null, null),
('AV75', sd('2026-10-01'), '13:20'::time, 'd3', 'fu', 'PH18', 'LH160', 'Asmaa Salem', '01078048897', 'Cancelled', 'Follow-up', null, null),
('AV76', sd('2026-10-01'), '12:40'::time, 'd1', 'fu', 'PH14', 'LH149', 'Sara Salem', '01185448917', 'Done', 'Follow-up', null, null),
('AV77', sd('2026-10-01'), '15:00'::time, 'd1', 'fu', 'PH14', 'LH149', 'Sara Salem', '01185448917', 'Done', 'Follow-up', null, null),
('AV78', sd('2026-10-03'), '12:20'::time, 'd3', 'fu', 'PH13', 'LH145', 'Ahmed Ezzat', '01181345549', 'Done', 'Follow-up', null, null),
('AV79', sd('2026-10-03'), '12:40'::time, 'd2', 'inb', 'PH10', 'LH124', 'Wael Zaki', '01045902357', 'No-show', 'InBody', null, null),
('AV80', sd('2026-10-04'), '11:20'::time, 'd2', 'inb', 'PH18', 'LH160', 'Asmaa Salem', '01078048897', 'No-show', 'InBody', null, null),
('AV81', sd('2026-10-04'), '17:00'::time, 'd2', 'nut', 'PH17', 'LH158', 'Sara Salem', '01217461833', 'Done', 'Session', null, null),
('AV82', sd('2026-10-04'), '16:00'::time, 'd2', 'inb', 'PH15', 'LH151', 'Mahmoud Farouk', '01539539246', 'Done', 'InBody', null, null),
('AV83', sd('2026-10-05'), '12:00'::time, 'd2', 'inb', 'PH13', 'LH145', 'Ahmed Ezzat', '01181345549', 'Done', 'InBody', null, null),
('AV84', sd('2026-10-06'), '15:40'::time, 'd3', 'fu', 'PH13', 'LH145', 'Ahmed Ezzat', '01181345549', 'Done', 'Follow-up', null, null),
('AV85', sd('2026-10-06'), '14:00'::time, 'd2', 'nut', 'PH1', 'LH14', 'Tamer Saeed', '01288798561', 'Cancelled', 'Session', null, null),
('AV86', sd('2026-10-06'), '17:40'::time, 'd2', 'inb', 'PH1', 'LH14', 'Tamer Saeed', '01288798561', 'Done', 'InBody', null, null),
('AV87', sd('2026-10-06'), '16:40'::time, 'd2', 'nut', 'PH10', 'LH124', 'Wael Zaki', '01045902357', 'Done', 'Session', null, null),
('AV88', sd('2026-10-06'), '14:00'::time, 'd2', 'nut', 'PH13', 'LH145', 'Ahmed Ezzat', '01181345549', 'Done', 'Session', null, null),
('AV89', sd('2026-10-07'), '14:20'::time, 'd2', 'inb', 'PH0', 'LH1', 'Mohamed Soliman', '01150302460', 'Done', 'InBody', null, null),
('AV90', sd('2026-10-07'), '15:00'::time, 'd1', 'fu', 'PH4', 'LH28', 'Rana Ragab', '01090884828', 'Done', 'Follow-up', null, null),
('AV91', sd('2026-10-08'), '12:00'::time, 'd2', 'inb', 'PH14', 'LH149', 'Sara Salem', '01185448917', 'Cancelled', 'InBody', null, null),
('AV92', sd('2026-10-08'), '11:00'::time, 'd2', 'nut', 'PH6', 'LH74', 'Amr Fouad', '01234818635', 'Done', 'Session', null, null),
('AV93', sd('2026-10-08'), '14:20'::time, 'd2', 'nut', 'PH6', 'LH74', 'Amr Fouad', '01234818635', 'No-show', 'Session', null, null),
('AV94', sd('2026-10-10'), '12:20'::time, 'd2', 'inb', 'PH18', 'LH160', 'Asmaa Salem', '01078048897', 'Done', 'InBody', null, null),
('AV95', sd('2026-10-10'), '16:00'::time, 'd2', 'nut', 'PH0', 'LH1', 'Mohamed Soliman', '01150302460', 'Done', 'Session', null, null),
('AV96', sd('2026-10-10'), '17:40'::time, 'd2', 'nut', 'PH13', 'LH145', 'Ahmed Ezzat', '01181345549', 'No-show', 'Session', null, null),
('AV97', sd('2026-10-11'), '15:00'::time, 'd1', 'fu', 'PH15', 'LH151', 'Mahmoud Farouk', '01539539246', 'No-show', 'Follow-up', null, null),
('AV98', sd('2026-10-11'), '12:40'::time, 'd2', 'nut', 'PH17', 'LH158', 'Sara Salem', '01217461833', 'Done', 'Session', null, null),
('AV99', sd('2026-10-11'), '11:20'::time, 'd2', 'inb', 'PH0', 'LH1', 'Mohamed Soliman', '01150302460', 'Done', 'InBody', null, null),
('AV100', sd('2026-10-12'), '15:40'::time, 'd1', 'fu', 'PH6', 'LH74', 'Amr Fouad', '01234818635', 'Done', 'Follow-up', null, null),
('AV101', sd('2026-10-12'), '12:00'::time, 'd2', 'inb', 'PH13', 'LH145', 'Ahmed Ezzat', '01181345549', 'Done', 'InBody', null, null),
('AV102', sd('2026-10-12'), '16:00'::time, 'd2', 'inb', 'PH18', 'LH160', 'Asmaa Salem', '01078048897', 'Done', 'InBody', null, null),
('AV103', sd('2026-10-12'), '15:40'::time, 'd2', 'nut', 'PH15', 'LH151', 'Mahmoud Farouk', '01539539246', 'Done', 'Session', null, null),
('AV104', sd('2026-10-13'), '11:00'::time, 'd2', 'inb', 'PH4', 'LH28', 'Rana Ragab', '01090884828', 'No-show', 'InBody', null, null),
('AV105', sd('2026-10-13'), '11:00'::time, 'd2', 'inb', 'PH0', 'LH1', 'Mohamed Soliman', '01150302460', 'Done', 'InBody', null, null),
('AV106', sd('2026-10-13'), '12:40'::time, 'd3', 'fu', 'PH17', 'LH158', 'Sara Salem', '01217461833', 'Done', 'Follow-up', null, null),
('AV107', sd('2026-10-14'), '11:20'::time, 'd2', 'nut', 'PH13', 'LH145', 'Ahmed Ezzat', '01181345549', 'Done', 'Session', null, null),
('AV108', sd('2026-10-14'), '11:20'::time, 'd2', 'nut', 'PH1', 'LH14', 'Tamer Saeed', '01288798561', 'Done', 'Session', null, null),
('AV109', sd('2026-10-15'), '14:40'::time, 'd1', 'fu', 'PH5', 'LH51', 'Hala Salem', '01535598979', 'Done', 'Follow-up', null, null),
('AV110', sd('2026-10-15'), '16:20'::time, 'd2', 'inb', 'PH18', 'LH160', 'Asmaa Salem', '01078048897', 'Done', 'InBody', null, null),
('AV111', sd('2026-10-15'), '13:40'::time, 'd2', 'nut', 'PH3', 'LH20', 'Ahmed Mansour', '01090121328', 'Done', 'Session', null, null),
('AV112', sd('2026-10-17'), '14:00'::time, 'd2', 'nut', 'PH14', 'LH149', 'Sara Salem', '01185448917', 'Done', 'Session', null, null),
('AV113', sd('2026-10-18'), '16:20'::time, 'd2', 'inb', 'PH18', 'LH160', 'Asmaa Salem', '01078048897', 'Done', 'InBody', null, null),
('AV114', sd('2026-10-18'), '15:00'::time, 'd3', 'fu', 'PH17', 'LH158', 'Sara Salem', '01217461833', 'Done', 'Follow-up', null, null),
('AV115', sd('2026-10-18'), '12:00'::time, 'd2', 'nut', 'PH11', 'LH134', 'Mona Gamal', '01237763111', 'Done', 'Session', null, null),
('AV116', sd('2026-10-18'), '14:40'::time, 'd1', 'fu', 'PH6', 'LH74', 'Amr Fouad', '01234818635', 'Done', 'Follow-up', null, null),
('AV117', sd('2026-10-19'), '11:00'::time, 'd3', 'fu', 'PH13', 'LH145', 'Ahmed Ezzat', '01181345549', 'Done', 'Follow-up', null, null),
('AV118', sd('2026-10-19'), '11:00'::time, 'd3', 'fu', 'PH18', 'LH160', 'Asmaa Salem', '01078048897', 'Done', 'Follow-up', null, null),
('AV119', sd('2026-10-19'), '14:00'::time, 'd2', 'nut', 'PH3', 'LH20', 'Ahmed Mansour', '01090121328', 'Done', 'Session', null, null),
('AV120', sd('2026-10-19'), '17:40'::time, 'd2', 'inb', 'PH11', 'LH134', 'Mona Gamal', '01237763111', 'Done', 'InBody', null, null),
('AV121', sd('2026-10-19'), '15:20'::time, 'd2', 'nut', 'PH6', 'LH74', 'Amr Fouad', '01234818635', 'Done', 'Session', null, null),
('AV122', sd('2026-10-19'), '17:20'::time, 'd2', 'inb', 'PH1', 'LH14', 'Tamer Saeed', '01288798561', 'Done', 'InBody', null, null),
('AV123', sd('2026-10-20'), '12:00'::time, 'd2', 'inb', 'PH5', 'LH51', 'Hala Salem', '01535598979', 'Done', 'InBody', null, null),
('AV124', sd('2026-10-20'), '11:20'::time, 'd2', 'inb', 'PH2', 'LH17', 'Tamer Saeed', '01129352225', 'No-show', 'InBody', null, null),
('AV125', sd('2026-10-20'), '13:00'::time, 'd3', 'fu', 'PH13', 'LH145', 'Ahmed Ezzat', '01181345549', 'No-show', 'Follow-up', null, null),
('AV126', sd('2026-10-21'), '14:40'::time, 'd2', 'inb', 'PH1', 'LH14', 'Tamer Saeed', '01288798561', 'Done', 'InBody', null, null),
('AV127', sd('2026-10-21'), '14:00'::time, 'd3', 'fu', 'PH0', 'LH1', 'Mohamed Soliman', '01150302460', 'Done', 'Follow-up', null, null),
('AV128', sd('2026-10-21'), '15:00'::time, 'd2', 'inb', 'PH5', 'LH51', 'Hala Salem', '01535598979', 'No-show', 'InBody', null, null),
('AV129', sd('2026-10-22'), '15:00'::time, 'd3', 'fu', 'PH13', 'LH145', 'Ahmed Ezzat', '01181345549', 'Done', 'Follow-up', null, null),
('AV130', sd('2026-10-22'), '17:20'::time, 'd2', 'inb', 'PH17', 'LH158', 'Sara Salem', '01217461833', 'Done', 'InBody', null, null),
('AV131', sd('2026-10-22'), '15:00'::time, 'd2', 'inb', 'PH13', 'LH145', 'Ahmed Ezzat', '01181345549', 'Done', 'InBody', null, null),
('AV132', sd('2026-10-22'), '13:40'::time, 'd3', 'fu', 'PH18', 'LH160', 'Asmaa Salem', '01078048897', 'Done', 'Follow-up', null, null),
('AV133', sd('2026-10-22'), '15:00'::time, 'd2', 'nut', 'PH2', 'LH17', 'Tamer Saeed', '01129352225', 'Done', 'Session', null, null),
('AV134', sd('2026-10-24'), '13:00'::time, 'd3', 'fu', 'PH0', 'LH1', 'Mohamed Soliman', '01150302460', 'Done', 'Follow-up', null, null),
('AV135', sd('2026-10-24'), '16:40'::time, 'd2', 'nut', 'PH0', 'LH1', 'Mohamed Soliman', '01150302460', 'Done', 'Session', null, null),
('AV136', sd('2026-10-24'), '12:40'::time, 'd2', 'inb', 'PH18', 'LH160', 'Asmaa Salem', '01078048897', 'Done', 'InBody', null, null),
('AV137', sd('2026-10-24'), '12:20'::time, 'd2', 'inb', 'PH14', 'LH149', 'Sara Salem', '01185448917', 'Done', 'InBody', null, null),
('AV138', sd('2026-10-25'), '14:20'::time, 'd2', 'inb', 'PH6', 'LH74', 'Amr Fouad', '01234818635', 'Done', 'InBody', null, null),
('AV139', sd('2026-10-25'), '14:00'::time, 'd2', 'inb', 'PH5', 'LH51', 'Hala Salem', '01535598979', 'Done', 'InBody', null, null),
('AV140', sd('2026-10-25'), '17:20'::time, 'd2', 'nut', 'PH3', 'LH20', 'Ahmed Mansour', '01090121328', 'Done', 'Session', null, null),
('AV141', sd('2026-10-25'), '11:00'::time, 'd2', 'nut', 'PH5', 'LH51', 'Hala Salem', '01535598979', 'Cancelled', 'Session', null, null),
('AV142', sd('2026-10-25'), '16:40'::time, 'd1', 'fu', 'PH10', 'LH124', 'Wael Zaki', '01045902357', 'Done', 'Follow-up', null, null),
('AV143', sd('2026-10-25'), '11:20'::time, 'd2', 'inb', 'PH0', 'LH1', 'Mohamed Soliman', '01150302460', 'No-show', 'InBody', null, null),
('AV144', sd('2026-10-26'), '12:20'::time, 'd3', 'fu', 'PH0', 'LH1', 'Mohamed Soliman', '01150302460', 'Done', 'Follow-up', null, null),
('AV145', sd('2026-10-26'), '12:00'::time, 'd2', 'inb', 'PH11', 'LH134', 'Mona Gamal', '01237763111', 'Done', 'InBody', null, null),
('AV146', sd('2026-10-26'), '17:00'::time, 'd1', 'fu', 'PH14', 'LH149', 'Sara Salem', '01185448917', 'Done', 'Follow-up', null, null),
('AV147', sd('2026-10-27'), '11:40'::time, 'd2', 'inb', 'PH17', 'LH158', 'Sara Salem', '01217461833', 'Done', 'InBody', null, null),
('AV148', sd('2026-10-27'), '14:40'::time, 'd2', 'nut', 'PH6', 'LH74', 'Amr Fouad', '01234818635', 'Done', 'Session', null, null),
('AV149', sd('2026-10-27'), '13:40'::time, 'd2', 'inb', 'PH13', 'LH145', 'Ahmed Ezzat', '01181345549', 'Done', 'InBody', null, null),
('AV150', sd('2026-10-27'), '17:20'::time, 'd2', 'nut', 'PH2', 'LH17', 'Tamer Saeed', '01129352225', 'Done', 'Session', null, null),
('AV151', sd('2026-10-27'), '14:40'::time, 'd2', 'nut', 'PH1', 'LH14', 'Tamer Saeed', '01288798561', 'Done', 'Session', null, null),
('AV152', sd('2026-10-28'), '16:40'::time, 'd2', 'nut', 'PH2', 'LH17', 'Tamer Saeed', '01129352225', 'Done', 'Session', null, null),
('AV153', sd('2026-10-28'), '11:00'::time, 'd2', 'nut', 'PH6', 'LH74', 'Amr Fouad', '01234818635', 'Done', 'Session', null, null),
('AV154', sd('2026-10-28'), '12:20'::time, 'd2', 'nut', 'PH5', 'LH51', 'Hala Salem', '01535598979', 'Done', 'Session', null, null),
('AV155', sd('2026-10-29'), '11:00'::time, 'd3', 'fu', 'PH1', 'LH14', 'Tamer Saeed', '01288798561', 'No-show', 'Follow-up', null, null),
('AV156', sd('2026-10-29'), '14:40'::time, 'd1', 'fu', 'PH4', 'LH28', 'Rana Ragab', '01090884828', 'Done', 'Follow-up', null, null),
('AV157', sd('2026-10-29'), '12:20'::time, 'd2', 'nut', 'PH10', 'LH124', 'Wael Zaki', '01045902357', 'Done', 'Session', null, null),
('AV158', sd('2026-10-31'), '15:00'::time, 'd1', 'fu', 'PH6', 'LH74', 'Amr Fouad', '01234818635', 'Cancelled', 'Follow-up', null, null),
('AV159', sd('2026-10-31'), '13:40'::time, 'd2', 'inb', 'PH15', 'LH151', 'Mahmoud Farouk', '01539539246', 'Done', 'InBody', null, null),
('AV160', sd('2026-10-31'), '11:40'::time, 'd1', 'fu', 'PH2', 'LH17', 'Tamer Saeed', '01129352225', 'Done', 'Follow-up', null, null),
('AV161', sd('2026-11-01'), '11:20'::time, 'd2', 'inb', 'PH9', 'LH90', 'Nour Soliman', '01263507759', 'Done', 'InBody', null, null),
('AV162', sd('2026-11-01'), '11:20'::time, 'd2', 'inb', 'PH5', 'LH51', 'Hala Salem', '01535598979', 'Done', 'InBody', null, null),
('AV163', sd('2026-11-01'), '17:20'::time, 'd3', 'fu', 'PH11', 'LH134', 'Mona Gamal', '01237763111', 'Done', 'Follow-up', null, null),
('AV164', sd('2026-11-01'), '13:00'::time, 'd1', 'fu', 'PH10', 'LH124', 'Wael Zaki', '01045902357', 'Done', 'Follow-up', null, null),
('AV165', sd('2026-11-02'), '17:20'::time, 'd1', 'fu', 'PH6', 'LH74', 'Amr Fouad', '01234818635', 'Done', 'Follow-up', null, null),
('AV166', sd('2026-11-02'), '12:40'::time, 'd2', 'nut', 'PH7', 'LH83', 'Rana Farouk', '01569388682', 'Done', 'Session', null, null),
('AV167', sd('2026-11-02'), '17:00'::time, 'd2', 'inb', 'PH14', 'LH149', 'Sara Salem', '01185448917', 'Done', 'InBody', null, null),
('AV168', sd('2026-11-02'), '12:40'::time, 'd2', 'nut', 'PH1', 'LH14', 'Tamer Saeed', '01288798561', 'Done', 'Session', null, null),
('AV169', sd('2026-11-02'), '17:40'::time, 'd2', 'nut', 'PH10', 'LH124', 'Wael Zaki', '01045902357', 'Done', 'Session', null, null),
('AV170', sd('2026-11-03'), '16:40'::time, 'd2', 'nut', 'PH2', 'LH17', 'Tamer Saeed', '01129352225', 'Done', 'Session', null, null),
('AV171', sd('2026-11-03'), '14:00'::time, 'd2', 'inb', 'PH18', 'LH160', 'Asmaa Salem', '01078048897', 'Done', 'InBody', null, null),
('AV172', sd('2026-11-03'), '13:40'::time, 'd2', 'nut', 'PH3', 'LH20', 'Ahmed Mansour', '01090121328', 'Done', 'Session', null, null),
('AV173', sd('2026-11-03'), '16:20'::time, 'd2', 'inb', 'PH17', 'LH158', 'Sara Salem', '01217461833', 'No-show', 'InBody', null, null),
('AV174', sd('2026-11-04'), '14:20'::time, 'd2', 'inb', 'PH0', 'LH1', 'Mohamed Soliman', '01150302460', 'Done', 'InBody', null, null),
('AV175', sd('2026-11-04'), '13:20'::time, 'd3', 'fu', 'PH0', 'LH1', 'Mohamed Soliman', '01150302460', 'Done', 'Follow-up', null, null),
('AV176', sd('2026-11-04'), '17:40'::time, 'd1', 'fu', 'PH2', 'LH17', 'Tamer Saeed', '01129352225', 'Done', 'Follow-up', null, null),
('AV177', sd('2026-11-04'), '17:20'::time, 'd2', 'inb', 'PH17', 'LH158', 'Sara Salem', '01217461833', 'Done', 'InBody', null, null),
('AV178', sd('2026-11-04'), '13:40'::time, 'd2', 'inb', 'PH14', 'LH149', 'Sara Salem', '01185448917', 'Done', 'InBody', null, null),
('AV179', sd('2026-11-04'), '13:00'::time, 'd2', 'inb', 'PH3', 'LH20', 'Ahmed Mansour', '01090121328', 'Done', 'InBody', null, null),
('AV180', sd('2026-11-05'), '11:00'::time, 'd2', 'inb', 'PH14', 'LH149', 'Sara Salem', '01185448917', 'Done', 'InBody', null, null),
('AV181', sd('2026-11-05'), '14:20'::time, 'd2', 'inb', 'PH0', 'LH1', 'Mohamed Soliman', '01150302460', 'No-show', 'InBody', null, null),
('AV182', sd('2026-11-05'), '16:20'::time, 'd2', 'inb', 'PH0', 'LH1', 'Mohamed Soliman', '01150302460', 'Done', 'InBody', null, null);
insert into appointments (id, date, time, doctor_id, spec, patient_id, lead_id, name, phone, status, type, room_id, package_id) values
('AV183', sd('2026-11-05'), '15:40'::time, 'd3', 'fu', 'PH0', 'LH1', 'Mohamed Soliman', '01150302460', 'Done', 'Follow-up', null, null),
('AV184', sd('2026-11-05'), '14:00'::time, 'd3', 'fu', 'PH11', 'LH134', 'Mona Gamal', '01237763111', 'Done', 'Follow-up', null, null),
('AV185', sd('2026-11-05'), '11:40'::time, 'd2', 'nut', 'PH0', 'LH1', 'Mohamed Soliman', '01150302460', 'Done', 'Session', null, null),
('AV186', sd('2026-11-05'), '17:00'::time, 'd2', 'nut', 'PH5', 'LH51', 'Hala Salem', '01535598979', 'No-show', 'Session', null, null),
('AV187', sd('2026-11-07'), '11:20'::time, 'd2', 'inb', 'PH15', 'LH151', 'Mahmoud Farouk', '01539539246', 'Done', 'InBody', null, null),
('AV188', sd('2026-11-07'), '16:40'::time, 'd2', 'nut', 'PH0', 'LH1', 'Mohamed Soliman', '01150302460', 'Done', 'Session', null, null),
('AV189', sd('2026-11-07'), '14:20'::time, 'd3', 'fu', 'PH13', 'LH145', 'Ahmed Ezzat', '01181345549', 'Cancelled', 'Follow-up', null, null),
('AV190', sd('2026-11-07'), '14:40'::time, 'd3', 'fu', 'PH13', 'LH145', 'Ahmed Ezzat', '01181345549', 'Cancelled', 'Follow-up', null, null),
('AV191', sd('2026-11-07'), '14:20'::time, 'd2', 'inb', 'PH3', 'LH20', 'Ahmed Mansour', '01090121328', 'Done', 'InBody', null, null),
('AV192', sd('2026-11-07'), '11:20'::time, 'd2', 'nut', 'PH14', 'LH149', 'Sara Salem', '01185448917', 'Done', 'Session', null, null),
('AV193', sd('2026-11-08'), '14:20'::time, 'd2', 'inb', 'PH11', 'LH134', 'Mona Gamal', '01237763111', 'Done', 'InBody', null, null),
('AV194', sd('2026-11-08'), '13:00'::time, 'd2', 'nut', 'PH14', 'LH149', 'Sara Salem', '01185448917', 'Done', 'Session', null, null),
('AV195', sd('2026-11-08'), '15:20'::time, 'd2', 'inb', 'PH12', 'LH142', 'Mahmoud Ragab', '01261980125', 'Done', 'InBody', null, null),
('AV196', sd('2026-11-09'), '14:40'::time, 'd2', 'inb', 'PH11', 'LH134', 'Mona Gamal', '01237763111', 'Done', 'InBody', null, null),
('AV197', sd('2026-11-09'), '14:40'::time, 'd1', 'fu', 'PH7', 'LH83', 'Rana Farouk', '01569388682', 'No-show', 'Follow-up', null, null),
('AV198', sd('2026-11-09'), '11:40'::time, 'd2', 'inb', 'PH0', 'LH1', 'Mohamed Soliman', '01150302460', 'No-show', 'InBody', null, null),
('AV199', sd('2026-11-10'), '11:20'::time, 'd2', 'nut', 'PH14', 'LH149', 'Sara Salem', '01185448917', 'Done', 'Session', null, null),
('AV200', sd('2026-11-10'), '17:40'::time, 'd2', 'nut', 'PH7', 'LH83', 'Rana Farouk', '01569388682', 'Done', 'Session', null, null),
('AV201', sd('2026-11-10'), '14:20'::time, 'd1', 'fu', 'PH7', 'LH83', 'Rana Farouk', '01569388682', 'Done', 'Follow-up', null, null),
('AV202', sd('2026-11-10'), '15:00'::time, 'd3', 'fu', 'PH12', 'LH142', 'Mahmoud Ragab', '01261980125', 'Done', 'Follow-up', null, null),
('AV203', sd('2026-11-11'), '16:00'::time, 'd3', 'fu', 'PH3', 'LH20', 'Ahmed Mansour', '01090121328', 'Done', 'Follow-up', null, null),
('AV204', sd('2026-11-11'), '17:40'::time, 'd2', 'inb', 'PH5', 'LH51', 'Hala Salem', '01535598979', 'No-show', 'InBody', null, null),
('AV205', sd('2026-11-11'), '13:00'::time, 'd2', 'nut', 'PH14', 'LH149', 'Sara Salem', '01185448917', 'Done', 'Session', null, null),
('AV206', sd('2026-11-12'), '17:00'::time, 'd1', 'fu', 'PH14', 'LH149', 'Sara Salem', '01185448917', 'No-show', 'Follow-up', null, null),
('AV207', sd('2026-11-12'), '11:20'::time, 'd1', 'fu', 'PH15', 'LH151', 'Mahmoud Farouk', '01539539246', 'Done', 'Follow-up', null, null),
('AV208', sd('2026-11-12'), '12:00'::time, 'd1', 'fu', 'PH14', 'LH149', 'Sara Salem', '01185448917', 'Done', 'Follow-up', null, null),
('AV209', sd('2026-11-12'), '16:00'::time, 'd3', 'fu', 'PH17', 'LH158', 'Sara Salem', '01217461833', 'Done', 'Follow-up', null, null),
('AV210', sd('2026-11-12'), '16:20'::time, 'd2', 'nut', 'PH4', 'LH28', 'Rana Ragab', '01090884828', 'Done', 'Session', null, null),
('AV211', sd('2026-11-12'), '12:00'::time, 'd3', 'fu', 'PH1', 'LH14', 'Tamer Saeed', '01288798561', 'Cancelled', 'Follow-up', null, null),
('AV212', sd('2026-11-14'), '11:20'::time, 'd2', 'inb', 'PH16', 'LH152', 'Yara Gamal', '01012788133', 'Done', 'InBody', null, null),
('AV213', sd('2026-11-14'), '12:00'::time, 'd2', 'inb', 'PH17', 'LH158', 'Sara Salem', '01217461833', 'Done', 'InBody', null, null),
('AV214', sd('2026-11-14'), '13:20'::time, 'd3', 'fu', 'PH17', 'LH158', 'Sara Salem', '01217461833', 'No-show', 'Follow-up', null, null),
('AV215', sd('2026-11-15'), '11:20'::time, 'd3', 'fu', 'PH18', 'LH160', 'Asmaa Salem', '01078048897', 'Done', 'Follow-up', null, null),
('AV216', sd('2026-11-15'), '13:00'::time, 'd2', 'nut', 'PH6', 'LH74', 'Amr Fouad', '01234818635', 'Done', 'Session', null, null),
('AV217', sd('2026-11-15'), '11:00'::time, 'd2', 'nut', 'PH3', 'LH20', 'Ahmed Mansour', '01090121328', 'Done', 'Session', null, null),
('AV218', sd('2026-11-15'), '13:20'::time, 'd2', 'nut', 'PH1', 'LH14', 'Tamer Saeed', '01288798561', 'Done', 'Session', null, null),
('AV219', sd('2026-11-15'), '15:40'::time, 'd2', 'nut', 'PH15', 'LH151', 'Mahmoud Farouk', '01539539246', 'Done', 'Session', null, null),
('AV220', sd('2026-11-15'), '12:00'::time, 'd2', 'nut', 'PH2', 'LH17', 'Tamer Saeed', '01129352225', 'Done', 'Session', null, null),
('AV221', sd('2026-11-15'), '16:00'::time, 'd3', 'fu', 'PH11', 'LH134', 'Mona Gamal', '01237763111', 'Done', 'Follow-up', null, null),
('AV222', sd('2026-11-16'), '17:20'::time, 'd3', 'fu', 'PH18', 'LH160', 'Asmaa Salem', '01078048897', 'Done', 'Follow-up', null, null),
('AV223', sd('2026-11-16'), '13:00'::time, 'd1', 'fu', 'PH4', 'LH28', 'Rana Ragab', '01090884828', 'Cancelled', 'Follow-up', null, null),
('AV224', sd('2026-11-16'), '16:00'::time, 'd3', 'fu', 'PH17', 'LH158', 'Sara Salem', '01217461833', 'Done', 'Follow-up', null, null),
('AV225', sd('2026-11-16'), '12:00'::time, 'd3', 'fu', 'PH13', 'LH145', 'Ahmed Ezzat', '01181345549', 'Done', 'Follow-up', null, null),
('AV226', sd('2026-11-17'), '11:20'::time, 'd2', 'nut', 'PH7', 'LH83', 'Rana Farouk', '01569388682', 'Done', 'Session', null, null),
('AV227', sd('2026-11-17'), '12:00'::time, 'd2', 'inb', 'PH12', 'LH142', 'Mahmoud Ragab', '01261980125', 'Done', 'InBody', null, null),
('AV228', sd('2026-11-17'), '12:40'::time, 'd2', 'inb', 'PH16', 'LH152', 'Yara Gamal', '01012788133', 'Done', 'InBody', null, null),
('AV229', sd('2026-11-17'), '11:40'::time, 'd3', 'fu', 'PH12', 'LH142', 'Mahmoud Ragab', '01261980125', 'Done', 'Follow-up', null, null),
('AV230', sd('2026-11-18'), '14:20'::time, 'd2', 'inb', 'PH0', 'LH1', 'Mohamed Soliman', '01150302460', 'Done', 'InBody', null, null),
('AV231', sd('2026-11-18'), '14:00'::time, 'd3', 'fu', 'PH12', 'LH142', 'Mahmoud Ragab', '01261980125', 'Done', 'Follow-up', null, null),
('AV232', sd('2026-11-18'), '17:00'::time, 'd2', 'inb', 'PH18', 'LH160', 'Asmaa Salem', '01078048897', 'Done', 'InBody', null, null),
('AV233', sd('2026-11-19'), '15:20'::time, 'd3', 'fu', 'PH11', 'LH134', 'Mona Gamal', '01237763111', 'Done', 'Follow-up', null, null),
('AV234', sd('2026-11-19'), '11:00'::time, 'd2', 'nut', 'PH14', 'LH149', 'Sara Salem', '01185448917', 'No-show', 'Session', null, null),
('AV235', sd('2026-11-19'), '14:20'::time, 'd2', 'nut', 'PH0', 'LH1', 'Mohamed Soliman', '01150302460', 'Done', 'Session', null, null),
('AV236', sd('2026-11-19'), '11:00'::time, 'd2', 'nut', 'PH2', 'LH17', 'Tamer Saeed', '01129352225', 'Done', 'Session', null, null),
('AV237', sd('2026-11-19'), '13:20'::time, 'd2', 'inb', 'PH6', 'LH74', 'Amr Fouad', '01234818635', 'Done', 'InBody', null, null),
('AV238', sd('2026-11-19'), '11:40'::time, 'd2', 'nut', 'PH9', 'LH90', 'Nour Soliman', '01263507759', 'Done', 'Session', null, null),
('AV239', sd('2026-11-19'), '16:40'::time, 'd2', 'nut', 'PH14', 'LH149', 'Sara Salem', '01185448917', 'Done', 'Session', null, null),
('AV240', sd('2026-11-21'), '11:00'::time, 'd1', 'fu', 'PH10', 'LH124', 'Wael Zaki', '01045902357', 'No-show', 'Follow-up', null, null),
('AV241', sd('2026-11-21'), '17:40'::time, 'd3', 'fu', 'PH9', 'LH90', 'Nour Soliman', '01263507759', 'Done', 'Follow-up', null, null),
('AV242', sd('2026-11-21'), '13:20'::time, 'd2', 'nut', 'PH14', 'LH149', 'Sara Salem', '01185448917', 'Done', 'Session', null, null),
('AV243', sd('2026-11-21'), '17:00'::time, 'd2', 'nut', 'PH12', 'LH142', 'Mahmoud Ragab', '01261980125', 'Done', 'Session', null, null),
('AV244', sd('2026-11-21'), '15:20'::time, 'd2', 'inb', 'PH3', 'LH20', 'Ahmed Mansour', '01090121328', 'Done', 'InBody', null, null),
('AV245', sd('2026-11-21'), '13:20'::time, 'd2', 'nut', 'PH7', 'LH83', 'Rana Farouk', '01569388682', 'Done', 'Session', null, null),
('AV246', sd('2026-11-22'), '11:40'::time, 'd2', 'nut', 'PH6', 'LH74', 'Amr Fouad', '01234818635', 'Done', 'Session', null, null),
('AV247', sd('2026-11-22'), '15:00'::time, 'd2', 'nut', 'PH5', 'LH51', 'Hala Salem', '01535598979', 'Done', 'Session', null, null),
('AV248', sd('2026-11-22'), '16:20'::time, 'd2', 'inb', 'PH7', 'LH83', 'Rana Farouk', '01569388682', 'Done', 'InBody', null, null),
('AV249', sd('2026-11-22'), '14:00'::time, 'd1', 'fu', 'PH10', 'LH124', 'Wael Zaki', '01045902357', 'No-show', 'Follow-up', null, null),
('AV250', sd('2026-11-23'), '14:20'::time, 'd2', 'inb', 'PH2', 'LH17', 'Tamer Saeed', '01129352225', 'Done', 'InBody', null, null),
('AV251', sd('2026-11-23'), '17:00'::time, 'd2', 'inb', 'PH15', 'LH151', 'Mahmoud Farouk', '01539539246', 'No-show', 'InBody', null, null),
('AV252', sd('2026-11-23'), '16:00'::time, 'd2', 'inb', 'PH17', 'LH158', 'Sara Salem', '01217461833', 'Done', 'InBody', null, null),
('AV253', sd('2026-11-23'), '17:20'::time, 'd3', 'fu', 'PH3', 'LH20', 'Ahmed Mansour', '01090121328', 'Done', 'Follow-up', null, null),
('AV254', sd('2026-11-23'), '15:20'::time, 'd2', 'nut', 'PH15', 'LH151', 'Mahmoud Farouk', '01539539246', 'Done', 'Session', null, null),
('AV255', sd('2026-11-23'), '11:40'::time, 'd2', 'nut', 'PH8', 'LH89', 'Mahmoud Ragab', '01113176947', 'No-show', 'Session', null, null),
('AV256', sd('2026-11-24'), '13:00'::time, 'd2', 'inb', 'PH14', 'LH149', 'Sara Salem', '01185448917', 'Done', 'InBody', null, null),
('AV257', sd('2026-11-24'), '11:40'::time, 'd2', 'nut', 'PH17', 'LH158', 'Sara Salem', '01217461833', 'Done', 'Session', null, null),
('AV258', sd('2026-11-24'), '13:40'::time, 'd2', 'nut', 'PH8', 'LH89', 'Mahmoud Ragab', '01113176947', 'Done', 'Session', null, null),
('AV259', sd('2026-11-24'), '16:00'::time, 'd2', 'inb', 'PH14', 'LH149', 'Sara Salem', '01185448917', 'Done', 'InBody', null, null),
('AV260', sd('2026-11-24'), '15:20'::time, 'd2', 'nut', 'PH11', 'LH134', 'Mona Gamal', '01237763111', 'Done', 'Session', null, null),
('AV261', sd('2026-11-24'), '14:00'::time, 'd2', 'inb', 'PH10', 'LH124', 'Wael Zaki', '01045902357', 'Done', 'InBody', null, null),
('AV262', sd('2026-11-24'), '14:00'::time, 'd2', 'nut', 'PH18', 'LH160', 'Asmaa Salem', '01078048897', 'Done', 'Session', null, null),
('AV263', sd('2026-11-25'), '12:20'::time, 'd2', 'nut', 'PH14', 'LH149', 'Sara Salem', '01185448917', 'Done', 'Session', null, null),
('AV264', sd('2026-11-25'), '15:40'::time, 'd2', 'inb', 'PH15', 'LH151', 'Mahmoud Farouk', '01539539246', 'Done', 'InBody', null, null),
('AV265', sd('2026-11-25'), '12:00'::time, 'd2', 'inb', 'PH9', 'LH90', 'Nour Soliman', '01263507759', 'Done', 'InBody', null, null),
('AV266', sd('2026-11-25'), '12:40'::time, 'd3', 'fu', 'PH3', 'LH20', 'Ahmed Mansour', '01090121328', 'Done', 'Follow-up', null, null),
('AV267', sd('2026-11-25'), '16:00'::time, 'd2', 'nut', 'PH16', 'LH152', 'Yara Gamal', '01012788133', 'Done', 'Session', null, null),
('AV268', sd('2026-11-25'), '11:20'::time, 'd2', 'nut', 'PH11', 'LH134', 'Mona Gamal', '01237763111', 'Done', 'Session', null, null),
('AV269', sd('2026-11-26'), '12:00'::time, 'd2', 'inb', 'PH0', 'LH1', 'Mohamed Soliman', '01150302460', 'Done', 'InBody', null, null),
('AV270', sd('2026-11-26'), '16:00'::time, 'd2', 'nut', 'PH0', 'LH1', 'Mohamed Soliman', '01150302460', 'Done', 'Session', null, null),
('AV271', sd('2026-11-26'), '11:40'::time, 'd2', 'inb', 'PH6', 'LH74', 'Amr Fouad', '01234818635', 'Done', 'InBody', null, null),
('AV272', sd('2026-11-26'), '17:00'::time, 'd2', 'inb', 'PH14', 'LH149', 'Sara Salem', '01185448917', 'Done', 'InBody', null, null),
('AV273', sd('2026-11-26'), '17:00'::time, 'd2', 'nut', 'PH6', 'LH74', 'Amr Fouad', '01234818635', 'Done', 'Session', null, null),
('AV274', sd('2026-11-26'), '12:00'::time, 'd2', 'nut', 'PH18', 'LH160', 'Asmaa Salem', '01078048897', 'Done', 'Session', null, null),
('AU1-0', sd('2026-11-29'), '12:30'::time, 'd3', 'fu', 'PH17', 'LH158', 'Sara Salem', '01217461833', 'Confirmed', 'Follow-up', null, null),
('AU1-1', sd('2026-11-29'), '12:30'::time, 'd2', 'nut', 'PH6', 'LH74', 'Amr Fouad', '01234818635', 'Confirmed', 'Session', null, null),
('AU2-0', sd('2026-11-30'), '11:00'::time, 'd1', 'bar', null, 'LH60', 'Nesma Nabil', '01030202829', 'Booked', 'Consultation', null, null),
('AU2-1', sd('2026-11-30'), '13:30'::time, 'd1', 'fu', 'PH15', 'LH151', 'Mahmoud Farouk', '01539539246', 'Confirmed', 'Follow-up', null, null),
('AU2-2', sd('2026-11-30'), '12:30'::time, 'd1', 'fu', 'PH15', 'LH151', 'Mahmoud Farouk', '01539539246', 'Booked', 'Follow-up', null, null),
('AU2-3', sd('2026-11-30'), '17:00'::time, 'd3', 'fu', 'PH3', 'LH20', 'Ahmed Mansour', '01090121328', 'Booked', 'Follow-up', null, null),
('AU3-0', sd('2026-12-01'), '17:00'::time, 'd3', 'fu', 'PH13', 'LH145', 'Ahmed Ezzat', '01181345549', 'Booked', 'Follow-up', null, null),
('AU3-1', sd('2026-12-01'), '16:00'::time, 'd1', 'fu', 'PH7', 'LH83', 'Rana Farouk', '01569388682', 'Confirmed', 'Follow-up', null, null),
('AU4-0', sd('2026-12-02'), '16:00'::time, 'd2', 'inb', 'PH12', 'LH142', 'Mahmoud Ragab', '01261980125', 'Booked', 'InBody', null, null),
('AU4-1', sd('2026-12-02'), '11:30'::time, 'd1', 'bar', null, 'LH75', 'Doaa Nabil', '01553067548', 'Booked', 'Consultation', null, null),
('AU4-2', sd('2026-12-02'), '18:30'::time, 'd3', 'fu', 'PH11', 'LH134', 'Mona Gamal', '01237763111', 'Booked', 'Follow-up', null, null),
('AU5-0', sd('2026-12-03'), '12:30'::time, 'd1', 'fu', 'PH15', 'LH151', 'Mahmoud Farouk', '01539539246', 'Booked', 'Follow-up', null, null),
('AU5-1', sd('2026-12-03'), '12:00'::time, 'd2', 'inb', 'PH15', 'LH151', 'Mahmoud Farouk', '01539539246', 'Booked', 'InBody', null, null),
('AU7-0', sd('2026-12-05'), '15:30'::time, 'd2', 'inb', 'PH8', 'LH89', 'Mahmoud Ragab', '01113176947', 'Booked', 'InBody', null, null),
('AU7-1', sd('2026-12-05'), '13:30'::time, 'd2', 'inb', 'PH8', 'LH89', 'Mahmoud Ragab', '01113176947', 'Booked', 'InBody', null, null),
('AU7-2', sd('2026-12-05'), '12:30'::time, 'd1', 'bar', null, 'LH93', 'Marwa Helmy', '01140888899', 'Booked', 'Consultation', null, null),
('AU7-3', sd('2026-12-05'), '16:00'::time, 'd1', 'bar', null, 'LH33', 'Doaa Zaki', '01126292352', 'Booked', 'Consultation', null, null),
('AU8-0', sd('2026-12-06'), '16:30'::time, 'd1', 'bar', null, 'LH116', 'Reham Ezzat', '01030288360', 'Booked', 'Consultation', null, null),
('AU8-1', sd('2026-12-06'), '12:00'::time, 'd1', 'fu', 'PH2', 'LH17', 'Tamer Saeed', '01129352225', 'Confirmed', 'Follow-up', null, null),
('AU8-2', sd('2026-12-06'), '11:30'::time, 'd2', 'inb', 'PH6', 'LH74', 'Amr Fouad', '01234818635', 'Booked', 'InBody', null, null),
('AU8-3', sd('2026-12-06'), '14:00'::time, 'd3', 'bar', null, 'LH58', 'Khaled Mansour', '01297472289', 'Booked', 'Consultation', null, null),
('AU9-0', sd('2026-12-07'), '12:00'::time, 'd3', 'fu', 'PH0', 'LH1', 'Mohamed Soliman', '01150302460', 'Booked', 'Follow-up', null, null),
('AU9-1', sd('2026-12-07'), '14:30'::time, 'd2', 'inb', 'PH18', 'LH160', 'Asmaa Salem', '01078048897', 'Booked', 'InBody', null, null),
('AU9-2', sd('2026-12-07'), '13:30'::time, 'd1', 'bar', null, 'LH92', 'Sara Farouk', '01094418026', 'Booked', 'Consultation', null, null),
('AU9-3', sd('2026-12-07'), '16:30'::time, 'd1', 'bar', null, 'LH140', 'Rasha Saeed', '01063988816', 'Booked', 'Consultation', null, null),
('AU10-0', sd('2026-12-08'), '14:00'::time, 'd1', 'fu', 'PH14', 'LH149', 'Sara Salem', '01185448917', 'Booked', 'Follow-up', null, null),
('AU10-1', sd('2026-12-08'), '11:00'::time, 'd1', 'fu', 'PH5', 'LH51', 'Hala Salem', '01535598979', 'Booked', 'Follow-up', null, null),
('AU10-3', sd('2026-12-08'), '12:00'::time, 'd1', 'fu', 'PH4', 'LH28', 'Rana Ragab', '01090884828', 'Booked', 'Follow-up', null, null),
('AS0', sd('2026-12-01'), '08:00'::time, 'd3', 'bar', 'PH0', 'LH1', 'Mohamed Soliman', '01150302460', 'Booked', 'Surgery', 'R6', 'PSU0'),
('AS1', sd('2026-12-04'), '08:00'::time, 'd3', 'bar', 'PH3', 'LH20', 'Ahmed Mansour', '01090121328', 'Booked', 'Surgery', 'R6', 'PSU1'),
('AS2', sd('2026-12-09'), '10:00'::time, 'd1', 'endo', 'PH8', 'LH89', 'Mahmoud Ragab', '01113176947', 'Booked', 'Surgery', 'R5', 'PSU2'),
('AP4N0', sd('2026-10-26'), '12:30'::time, 'd2', 'nut', 'P4', 'L10', 'Hany Saad', '01123528052', 'Done', 'Session', null, 'PSP4N'),
('AP4N1', sd('2026-11-03'), '12:30'::time, 'd2', 'nut', 'P4', 'L10', 'Hany Saad', '01123528052', 'Done', 'Session', null, 'PSP4N'),
('AP4N2', sd('2026-11-10'), '12:30'::time, 'd2', 'nut', 'P4', 'L10', 'Hany Saad', '01123528052', 'Done', 'Session', null, 'PSP4N'),
('AP4N3', sd('2026-11-19'), '12:30'::time, 'd2', 'nut', 'P4', 'L10', 'Hany Saad', '01123528052', 'Done', 'Session', null, 'PSP4N'),
('AP4N9', sd('2026-12-04'), '12:30'::time, 'd2', 'nut', 'P4', 'L10', 'Hany Saad', '01123528052', 'Confirmed', 'Session', null, 'PSP4N'),
('AP4I0', sd('2026-11-16'), '11:00'::time, 'd1', 'bar', 'P4', 'L10', 'Hany Saad', '01123528052', 'Done', 'Session', null, 'PSP4I'),
('AXP2n', sd('2026-12-01'), '11:30'::time, 'd2', 'nut', 'P2', 'L2', 'Ahmed Samy', '01123464700', 'Confirmed', 'Session', 'R1', 'PSXP2'),
('AXP30', sd('2026-09-22'), '10:00'::time, 'd1', 'inb', 'P3', 'L3', 'Nada Hossam', '01223472619', 'Done', 'Session', 'R1', 'PSXP3'),
('AXP3n', sd('2026-12-02'), '13:00'::time, 'd1', 'inb', 'P3', 'L3', 'Nada Hossam', '01223472619', 'Confirmed', 'Session', 'R1', 'PSXP3'),
('AXP50', sd('2026-09-22'), '10:00'::time, 'd2', 'inb', 'P5', 'L11', 'Aya Mohamed', '01223535971', 'Done', 'Session', 'R1', 'PSXP5'),
('AXP51', sd('2026-10-04'), '11:30'::time, 'd2', 'inb', 'P5', 'L11', 'Aya Mohamed', '01223535971', 'Done', 'Session', 'R1', 'PSXP5'),
('AXP5n', sd('2026-12-04'), '10:00'::time, 'd2', 'inb', 'P5', 'L11', 'Aya Mohamed', '01223535971', 'Confirmed', 'Session', 'R1', 'PSXP5'),
('AXP60', sd('2026-11-22'), '10:00'::time, 'd2', 'nut', 'P6', 'L13', 'Laila Nasser', '01023551809', 'Done', 'Session', 'R1', 'PSXP6'),
('AXP6n', sd('2026-12-05'), '11:30'::time, 'd2', 'nut', 'P6', 'L13', 'Laila Nasser', '01023551809', 'Confirmed', 'Session', 'R1', 'PSXP6'),
('AXPH00', sd('2026-10-04'), '10:00'::time, 'd3', 'inb', 'PH0', 'LH1', 'Mohamed Soliman', '01150302460', 'Done', 'Session', 'R1', 'PSXPH0'),
('AXPH0n', sd('2026-12-06'), '13:00'::time, 'd3', 'inb', 'PH0', 'LH1', 'Mohamed Soliman', '01150302460', 'Confirmed', 'Session', 'R1', 'PSXPH0'),
('AXPH10', sd('2026-09-11'), '10:00'::time, 'd2', 'nut', 'PH1', 'LH14', 'Tamer Saeed', '01288798561', 'Done', 'Session', 'R1', 'PSXPH1'),
('AXPH11', sd('2026-09-23'), '11:30'::time, 'd2', 'nut', 'PH1', 'LH14', 'Tamer Saeed', '01288798561', 'Done', 'Session', 'R1', 'PSXPH1'),
('AXPH12', sd('2026-10-05'), '13:00'::time, 'd2', 'nut', 'PH1', 'LH14', 'Tamer Saeed', '01288798561', 'Done', 'Session', 'R1', 'PSXPH1'),
('AXPH13', sd('2026-10-17'), '16:30'::time, 'd2', 'nut', 'PH1', 'LH14', 'Tamer Saeed', '01288798561', 'Done', 'Session', 'R1', 'PSXPH1'),
('AXPH1n', sd('2026-12-07'), '16:30'::time, 'd2', 'nut', 'PH1', 'LH14', 'Tamer Saeed', '01288798561', 'Confirmed', 'Session', 'R1', 'PSXPH1'),
('AXPH20', sd('2026-10-24'), '10:00'::time, 'd1', 'inb', 'PH2', 'LH17', 'Tamer Saeed', '01129352225', 'Done', 'Session', 'R1', 'PSXPH2'),
('AXPH21', sd('2026-11-05'), '11:30'::time, 'd1', 'inb', 'PH2', 'LH17', 'Tamer Saeed', '01129352225', 'Done', 'Session', 'R1', 'PSXPH2'),
('AXPH2n', sd('2026-12-08'), '10:00'::time, 'd1', 'inb', 'PH2', 'LH17', 'Tamer Saeed', '01129352225', 'Confirmed', 'Session', 'R1', 'PSXPH2'),
('AXPH30', sd('2026-10-13'), '10:00'::time, 'd2', 'nut', 'PH3', 'LH20', 'Ahmed Mansour', '01090121328', 'Done', 'Session', 'R1', 'PSXPH3'),
('AXPH31', sd('2026-10-25'), '11:30'::time, 'd2', 'nut', 'PH3', 'LH20', 'Ahmed Mansour', '01090121328', 'Done', 'Session', 'R1', 'PSXPH3'),
('AXPH32', sd('2026-11-06'), '13:00'::time, 'd2', 'nut', 'PH3', 'LH20', 'Ahmed Mansour', '01090121328', 'Done', 'Session', 'R1', 'PSXPH3'),
('AXPH3n', sd('2026-11-30'), '11:30'::time, 'd2', 'nut', 'PH3', 'LH20', 'Ahmed Mansour', '01090121328', 'Confirmed', 'Session', 'R1', 'PSXPH3'),
('AXPH40', sd('2026-10-03'), '10:00'::time, 'd1', 'inb', 'PH4', 'LH28', 'Rana Ragab', '01090884828', 'Done', 'Session', 'R1', 'PSXPH4'),
('AXPH4n', sd('2026-12-01'), '13:00'::time, 'd1', 'inb', 'PH4', 'LH28', 'Rana Ragab', '01090884828', 'Confirmed', 'Session', 'R1', 'PSXPH4'),
('AXPH50', sd('2026-08-26'), '10:00'::time, 'd2', 'nut', 'PH5', 'LH51', 'Hala Salem', '01535598979', 'Done', 'Session', 'R1', 'PSXPH5'),
('AXPH51', sd('2026-09-07'), '11:30'::time, 'd2', 'nut', 'PH5', 'LH51', 'Hala Salem', '01535598979', 'Done', 'Session', 'R1', 'PSXPH5'),
('AXPH52', sd('2026-09-19'), '13:00'::time, 'd2', 'nut', 'PH5', 'LH51', 'Hala Salem', '01535598979', 'Done', 'Session', 'R1', 'PSXPH5'),
('AXPH5n', sd('2026-12-02'), '16:30'::time, 'd2', 'nut', 'PH5', 'LH51', 'Hala Salem', '01535598979', 'Confirmed', 'Session', 'R1', 'PSXPH5'),
('AXPH60', sd('2026-09-14'), '10:00'::time, 'd1', 'inb', 'PH6', 'LH74', 'Amr Fouad', '01234818635', 'Done', 'Session', 'R1', 'PSXPH6'),
('AXPH61', sd('2026-09-26'), '11:30'::time, 'd1', 'inb', 'PH6', 'LH74', 'Amr Fouad', '01234818635', 'Done', 'Session', 'R1', 'PSXPH6'),
('AXPH6n', sd('2026-12-03'), '10:00'::time, 'd1', 'inb', 'PH6', 'LH74', 'Amr Fouad', '01234818635', 'Confirmed', 'Session', 'R1', 'PSXPH6'),
('AXPH70', sd('2026-09-20'), '10:00'::time, 'd2', 'nut', 'PH7', 'LH83', 'Rana Farouk', '01569388682', 'Done', 'Session', 'R1', 'PSXPH7'),
('AXPH71', sd('2026-10-02'), '11:30'::time, 'd2', 'nut', 'PH7', 'LH83', 'Rana Farouk', '01569388682', 'Done', 'Session', 'R1', 'PSXPH7'),
('AXPH7n', sd('2026-12-04'), '11:30'::time, 'd2', 'nut', 'PH7', 'LH83', 'Rana Farouk', '01569388682', 'Confirmed', 'Session', 'R1', 'PSXPH7'),
('AXPH8n', sd('2026-12-05'), '13:00'::time, 'd1', 'inb', 'PH8', 'LH89', 'Mahmoud Ragab', '01113176947', 'Confirmed', 'Session', 'R1', 'PSXPH8'),
('AXPH90', sd('2026-11-05'), '10:00'::time, 'd2', 'nut', 'PH9', 'LH90', 'Nour Soliman', '01263507759', 'Done', 'Session', 'R1', 'PSXPH9'),
('AXPH9n', sd('2026-12-06'), '16:30'::time, 'd2', 'nut', 'PH9', 'LH90', 'Nour Soliman', '01263507759', 'Confirmed', 'Session', 'R1', 'PSXPH9'),
('AXPH100', sd('2026-09-10'), '10:00'::time, 'd1', 'inb', 'PH10', 'LH124', 'Wael Zaki', '01045902357', 'Done', 'Session', 'R1', 'PSXPH10'),
('AXPH10n', sd('2026-12-07'), '10:00'::time, 'd1', 'inb', 'PH10', 'LH124', 'Wael Zaki', '01045902357', 'Confirmed', 'Session', 'R1', 'PSXPH10'),
('AXPH110', sd('2026-10-24'), '10:00'::time, 'd2', 'nut', 'PH11', 'LH134', 'Mona Gamal', '01237763111', 'Done', 'Session', 'R1', 'PSXPH11'),
('AXPH11n', sd('2026-12-08'), '11:30'::time, 'd2', 'nut', 'PH11', 'LH134', 'Mona Gamal', '01237763111', 'Confirmed', 'Session', 'R1', 'PSXPH11'),
('AXPH120', sd('2026-11-12'), '10:00'::time, 'd3', 'inb', 'PH12', 'LH142', 'Mahmoud Ragab', '01261980125', 'Done', 'Session', 'R1', 'PSXPH12'),
('AXPH121', sd('2026-11-24'), '11:30'::time, 'd3', 'inb', 'PH12', 'LH142', 'Mahmoud Ragab', '01261980125', 'Done', 'Session', 'R1', 'PSXPH12'),
('AXPH12n', sd('2026-11-30'), '13:00'::time, 'd3', 'inb', 'PH12', 'LH142', 'Mahmoud Ragab', '01261980125', 'Confirmed', 'Session', 'R1', 'PSXPH12'),
('AXPH130', sd('2026-10-11'), '10:00'::time, 'd2', 'nut', 'PH13', 'LH145', 'Ahmed Ezzat', '01181345549', 'Done', 'Session', 'R1', 'PSXPH13'),
('AXPH131', sd('2026-10-23'), '11:30'::time, 'd2', 'nut', 'PH13', 'LH145', 'Ahmed Ezzat', '01181345549', 'Done', 'Session', 'R1', 'PSXPH13'),
('AXPH13n', sd('2026-12-01'), '16:30'::time, 'd2', 'nut', 'PH13', 'LH145', 'Ahmed Ezzat', '01181345549', 'Confirmed', 'Session', 'R1', 'PSXPH13'),
('AXPH140', sd('2026-08-22'), '10:00'::time, 'd1', 'inb', 'PH14', 'LH149', 'Sara Salem', '01185448917', 'Done', 'Session', 'R1', 'PSXPH14'),
('AXPH141', sd('2026-09-03'), '11:30'::time, 'd1', 'inb', 'PH14', 'LH149', 'Sara Salem', '01185448917', 'Done', 'Session', 'R1', 'PSXPH14'),
('AXPH14n', sd('2026-12-02'), '10:00'::time, 'd1', 'inb', 'PH14', 'LH149', 'Sara Salem', '01185448917', 'Confirmed', 'Session', 'R1', 'PSXPH14'),
('AXPH150', sd('2026-08-28'), '10:00'::time, 'd2', 'nut', 'PH15', 'LH151', 'Mahmoud Farouk', '01539539246', 'Done', 'Session', 'R1', 'PSXPH15'),
('AXPH151', sd('2026-09-09'), '11:30'::time, 'd2', 'nut', 'PH15', 'LH151', 'Mahmoud Farouk', '01539539246', 'Done', 'Session', 'R1', 'PSXPH15'),
('AXPH152', sd('2026-09-21'), '13:00'::time, 'd2', 'nut', 'PH15', 'LH151', 'Mahmoud Farouk', '01539539246', 'Done', 'Session', 'R1', 'PSXPH15'),
('AXPH153', sd('2026-10-03'), '16:30'::time, 'd2', 'nut', 'PH15', 'LH151', 'Mahmoud Farouk', '01539539246', 'Done', 'Session', 'R1', 'PSXPH15'),
('AXPH154', sd('2026-10-15'), '10:00'::time, 'd2', 'nut', 'PH15', 'LH151', 'Mahmoud Farouk', '01539539246', 'Done', 'Session', 'R1', 'PSXPH15'),
('AXPH15n', sd('2026-12-03'), '11:30'::time, 'd2', 'nut', 'PH15', 'LH151', 'Mahmoud Farouk', '01539539246', 'Confirmed', 'Session', 'R1', 'PSXPH15'),
('AXPH160', sd('2026-11-20'), '10:00'::time, 'd1', 'inb', 'PH16', 'LH152', 'Yara Gamal', '01012788133', 'Done', 'Session', 'R1', 'PSXPH16'),
('AXPH16n', sd('2026-12-04'), '13:00'::time, 'd1', 'inb', 'PH16', 'LH152', 'Yara Gamal', '01012788133', 'Confirmed', 'Session', 'R1', 'PSXPH16'),
('AXPH170', sd('2026-09-29'), '10:00'::time, 'd2', 'nut', 'PH17', 'LH158', 'Sara Salem', '01217461833', 'Done', 'Session', 'R1', 'PSXPH17'),
('AXPH171', sd('2026-10-11'), '11:30'::time, 'd2', 'nut', 'PH17', 'LH158', 'Sara Salem', '01217461833', 'Done', 'Session', 'R1', 'PSXPH17'),
('AXPH172', sd('2026-10-23'), '13:00'::time, 'd2', 'nut', 'PH17', 'LH158', 'Sara Salem', '01217461833', 'Done', 'Session', 'R1', 'PSXPH17'),
('AXPH173', sd('2026-11-04'), '16:30'::time, 'd2', 'nut', 'PH17', 'LH158', 'Sara Salem', '01217461833', 'Done', 'Session', 'R1', 'PSXPH17'),
('AXPH174', sd('2026-11-16'), '10:00'::time, 'd2', 'nut', 'PH17', 'LH158', 'Sara Salem', '01217461833', 'Done', 'Session', 'R1', 'PSXPH17'),
('AXPH17n', sd('2026-12-05'), '16:30'::time, 'd2', 'nut', 'PH17', 'LH158', 'Sara Salem', '01217461833', 'Confirmed', 'Session', 'R1', 'PSXPH17'),
('AXPH180', sd('2026-09-10'), '10:00'::time, 'd3', 'inb', 'PH18', 'LH160', 'Asmaa Salem', '01078048897', 'Done', 'Session', 'R1', 'PSXPH18'),
('AXPH18n', sd('2026-12-06'), '10:00'::time, 'd3', 'inb', 'PH18', 'LH160', 'Asmaa Salem', '01078048897', 'Confirmed', 'Session', 'R1', 'PSXPH18');
insert into appointment_events (appointment_id, t, text, by_name) values
('A101', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('A101', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('A101', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('A101', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('A102', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('A102', sts('2026-11-28T13:02'), 'Checked in', 'Yasmin Adel'),
('A102', sts('2026-11-28T13:26'), 'Sent in to doctor', 'Yasmin Adel'),
('A103', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('A103', sts('2026-11-27T19:00'), 'Confirmed by WhatsApp reminder', 'System'),
('A104', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('A104', sts('2026-11-27T19:00'), 'Confirmed by WhatsApp reminder', 'System'),
('A105', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('A105', sts('2026-11-28T13:17'), 'Checked in', 'Yasmin Adel'),
('A106', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('A107', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('A107', sts('2026-11-27T19:00'), 'Confirmed by WhatsApp reminder', 'System'),
('A108', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('A109', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('A110', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('A111', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('A112', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('A113', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('A114', sts('2026-10-13T09:00'), 'Done', 'Dr. Ahmed El Masry'),
('A115', sts('2026-07-01T09:00'), 'Done', 'Dr. Ahmed El Masry'),
('A116', sts('2026-10-29T13:00'), 'Done', 'Dr. Ahmed El Masry'),
('A117', sts('2026-11-12T13:00'), 'Done', 'Dr. Ahmed El Masry'),
('AH0', sts('2026-09-21T16:54'), 'Booked', 'Omar Hassan'),
('AH1', sts('2026-09-19T16:54'), 'Booked', 'Sara Ali'),
('AH2', sts('2026-08-11T20:47'), 'Booked', 'Omar Hassan'),
('AH3', sts('2026-08-18T14:54'), 'Booked', 'Sara Ali'),
('AH4', sts('2026-08-30T18:25'), 'Booked', 'Nour Khaled'),
('AH8', sts('2026-10-29T12:18'), 'Booked', 'Sara Ali'),
('AH9', sts('2026-10-10T16:36'), 'Booked', 'Nour Khaled'),
('AH11', sts('2026-09-29T16:02'), 'Booked', 'Nour Khaled'),
('AH12', sts('2026-08-16T21:54'), 'Booked', 'Sara Ali'),
('AH13', sts('2026-09-21T15:33'), 'Booked', 'Omar Hassan'),
('AH16', sts('2026-10-05T16:32'), 'Booked', 'Nour Khaled'),
('AH17', sts('2026-10-21T18:34'), 'Booked', 'Sara Ali'),
('AH18', sts('2026-11-06T12:23'), 'Booked', 'Nour Khaled'),
('AH19', sts('2026-10-29T11:26'), 'Booked', 'Sara Ali'),
('AH20', sts('2026-08-14T19:55'), 'Booked', 'Sara Ali'),
('AH23', sts('2026-09-14T17:08'), 'Booked', 'Nour Khaled'),
('AH24', sts('2026-08-20T09:13'), 'Booked', 'Nour Khaled'),
('AH25', sts('2026-10-01T14:51'), 'Booked', 'Omar Hassan'),
('AH26', sts('2026-08-10T17:34'), 'Booked', 'Omar Hassan'),
('AH27', sts('2026-09-04T19:37'), 'Booked', 'Nour Khaled'),
('AH31', sts('2026-09-20T17:09'), 'Booked', 'Sara Ali'),
('AH32', sts('2026-09-07T21:01'), 'Booked', 'Nour Khaled'),
('AH36', sts('2026-11-19T15:37'), 'Booked', 'Nour Khaled'),
('AH37', sts('2026-10-24T20:27'), 'Booked', 'Sara Ali'),
('AH39', sts('2026-10-16T10:33'), 'Booked', 'Omar Hassan'),
('AH40', sts('2026-08-18T15:19'), 'Booked', 'Omar Hassan'),
('AH41', sts('2026-11-22T12:02'), 'Booked', 'Sara Ali'),
('AH42', sts('2026-08-27T21:42'), 'Booked', 'Omar Hassan'),
('AH45', sts('2026-08-13T12:31'), 'Booked', 'Nour Khaled'),
('AH46', sts('2026-09-05T18:44'), 'Booked', 'Sara Ali'),
('AH47', sts('2026-11-23T00:53'), 'Booked', 'Omar Hassan'),
('AH48', sts('2026-10-10T15:40'), 'Booked', 'Nour Khaled'),
('AH49', sts('2026-08-06T15:43'), 'Booked', 'Omar Hassan'),
('AH50', sts('2026-09-25T09:25'), 'Booked', 'Omar Hassan'),
('AH51', sts('2026-10-31T10:09'), 'Booked', 'Omar Hassan'),
('AH52', sts('2026-11-08T16:39'), 'Booked', 'Nour Khaled'),
('AH53', sts('2026-09-27T15:07'), 'Booked', 'Omar Hassan'),
('AH56', sts('2026-08-11T13:21'), 'Booked', 'Nour Khaled'),
('AH57', sts('2026-08-18T12:41'), 'Booked', 'Omar Hassan'),
('AH58', sts('2026-11-10T19:03'), 'Booked', 'Nour Khaled'),
('AH59', sts('2026-10-24T14:38'), 'Booked', 'Omar Hassan'),
('AH60', sts('2026-08-30T12:22'), 'Booked', 'Sara Ali'),
('AH61', sts('2026-09-18T21:35'), 'Booked', 'Nour Khaled'),
('AH62', sts('2026-08-30T21:37'), 'Booked', 'Omar Hassan'),
('AU1-0', sts('2026-11-27T13:00'), 'Booked', 'Omar Khaled'),
('AU1-0', sts('2026-11-28T19:00'), 'Confirmed by WhatsApp reminder', 'System'),
('AU1-1', sts('2026-11-27T13:00'), 'Booked', 'Yasmin Adel'),
('AU1-1', sts('2026-11-28T19:00'), 'Confirmed by WhatsApp reminder', 'System'),
('AU2-0', sts('2026-11-27T13:00'), 'Booked', 'Omar Khaled'),
('AU2-1', sts('2026-11-27T13:00'), 'Booked', 'Omar Khaled'),
('AU2-1', sts('2026-11-29T19:00'), 'Confirmed by WhatsApp reminder', 'System'),
('AU2-2', sts('2026-11-27T13:00'), 'Booked', 'Omar Khaled'),
('AU2-3', sts('2026-11-27T13:00'), 'Booked', 'Sara Ali'),
('AU3-0', sts('2026-11-27T13:00'), 'Booked', 'Sara Ali'),
('AU3-1', sts('2026-11-27T13:00'), 'Booked', 'Sara Ali'),
('AU3-1', sts('2026-11-30T19:00'), 'Confirmed by WhatsApp reminder', 'System'),
('AU4-0', sts('2026-11-27T13:00'), 'Booked', 'Yasmin Adel'),
('AU4-1', sts('2026-11-27T13:00'), 'Booked', 'Sara Ali'),
('AU4-2', sts('2026-11-27T13:00'), 'Booked', 'Yasmin Adel'),
('AU5-0', sts('2026-11-27T13:00'), 'Booked', 'Sara Ali'),
('AU5-1', sts('2026-11-27T13:00'), 'Booked', 'Yasmin Adel'),
('AU7-0', sts('2026-11-27T13:00'), 'Booked', 'Yasmin Adel'),
('AU7-1', sts('2026-11-27T13:00'), 'Booked', 'Yasmin Adel'),
('AU7-2', sts('2026-11-27T13:00'), 'Booked', 'Omar Khaled'),
('AU7-3', sts('2026-11-27T13:00'), 'Booked', 'Yasmin Adel'),
('AU8-0', sts('2026-11-27T13:00'), 'Booked', 'Sara Ali'),
('AU8-1', sts('2026-11-27T13:00'), 'Booked', 'Yasmin Adel'),
('AU8-1', sts('2026-12-05T19:00'), 'Confirmed by WhatsApp reminder', 'System'),
('AU8-2', sts('2026-11-27T13:00'), 'Booked', 'Sara Ali'),
('AU8-3', sts('2026-11-27T13:00'), 'Booked', 'Omar Khaled'),
('AU9-0', sts('2026-11-27T13:00'), 'Booked', 'Omar Khaled'),
('AU9-1', sts('2026-11-27T13:00'), 'Booked', 'Sara Ali'),
('AU9-2', sts('2026-11-27T13:00'), 'Booked', 'Yasmin Adel'),
('AU9-3', sts('2026-11-27T13:00'), 'Booked', 'Yasmin Adel'),
('AU10-0', sts('2026-11-27T13:00'), 'Booked', 'Sara Ali'),
('AU10-1', sts('2026-11-27T13:00'), 'Booked', 'Yasmin Adel'),
('AU10-3', sts('2026-11-27T13:00'), 'Booked', 'Omar Khaled'),
('AS0', sts('2026-11-23T12:00'), 'Booked', 'Yasmin Adel'),
('AS1', sts('2026-11-22T12:00'), 'Booked', 'Yasmin Adel'),
('AS2', sts('2026-11-21T12:00'), 'Booked', 'Yasmin Adel'),
('AP4N0', sts('2026-07-01T09:00'), 'Done', 'Dr. Ahmed El Masry'),
('AP4N1', sts('2026-07-01T09:00'), 'Done', 'Dr. Ahmed El Masry'),
('AP4N2', sts('2026-07-01T09:00'), 'Done', 'Dr. Ahmed El Masry'),
('AP4N3', sts('2026-07-01T09:00'), 'Done', 'Dr. Ahmed El Masry'),
('AP4N9', sts('2026-07-01T09:00'), 'Done', 'Dr. Ahmed El Masry'),
('AP4I0', sts('2026-07-01T09:00'), 'Done', 'Dr. Ahmed El Masry'),
('AXP2n', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXP2n', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXP2n', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXP2n', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXP30', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXP30', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXP30', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXP30', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXP3n', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXP3n', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXP3n', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXP3n', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXP50', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXP50', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXP50', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXP50', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXP51', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXP51', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXP51', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXP51', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXP5n', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXP5n', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXP5n', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXP5n', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXP60', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXP60', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXP60', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXP60', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXP6n', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXP6n', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXP6n', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXP6n', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH00', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH00', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH00', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH00', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH0n', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH0n', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH0n', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH0n', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH10', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH10', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH10', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH10', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH11', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH11', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH11', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH11', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH12', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH12', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH12', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH12', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH13', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH13', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH13', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH13', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH1n', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH1n', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH1n', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH1n', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH20', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH20', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH20', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH20', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH21', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH21', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH21', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH21', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH2n', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH2n', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH2n', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH2n', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH30', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH30', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH30', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH30', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH31', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH31', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH31', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH31', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH32', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH32', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH32', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH32', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH3n', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH3n', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH3n', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH3n', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry');
insert into appointment_events (appointment_id, t, text, by_name) values
('AXPH40', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH40', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH40', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH40', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH4n', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH4n', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH4n', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH4n', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH50', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH50', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH50', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH50', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH51', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH51', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH51', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH51', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH52', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH52', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH52', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH52', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH5n', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH5n', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH5n', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH5n', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH60', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH60', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH60', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH60', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH61', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH61', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH61', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH61', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH6n', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH6n', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH6n', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH6n', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH70', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH70', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH70', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH70', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH71', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH71', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH71', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH71', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH7n', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH7n', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH7n', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH7n', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH8n', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH8n', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH8n', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH8n', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH90', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH90', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH90', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH90', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH9n', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH9n', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH9n', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH9n', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH100', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH100', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH100', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH100', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH10n', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH10n', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH10n', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH10n', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH110', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH110', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH110', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH110', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH11n', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH11n', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH11n', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH11n', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH120', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH120', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH120', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH120', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH121', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH121', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH121', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH121', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH12n', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH12n', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH12n', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH12n', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH130', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH130', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH130', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH130', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH131', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH131', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH131', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH131', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH13n', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH13n', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH13n', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH13n', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH140', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH140', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH140', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH140', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH141', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH141', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH141', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH141', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH14n', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH14n', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH14n', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH14n', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH150', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH150', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH150', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH150', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH151', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH151', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH151', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH151', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH152', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH152', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH152', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH152', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH153', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH153', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH153', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH153', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH154', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH154', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH154', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH154', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH15n', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH15n', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH15n', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH15n', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH160', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH160', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH160', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH160', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH16n', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH16n', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH16n', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH16n', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH170', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH170', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH170', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH170', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH171', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH171', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH171', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH171', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH172', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH172', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH172', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH172', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH173', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH173', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH173', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH173', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH174', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH174', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH174', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH174', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH17n', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH17n', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH17n', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH17n', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH180', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH180', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH180', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH180', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry'),
('AXPH18n', sts('2026-11-27T12:00'), 'Booked', 'Sara Ali'),
('AXPH18n', sts('2026-11-28T11:10'), 'Checked in', 'Yasmin Adel'),
('AXPH18n', sts('2026-11-28T11:28'), 'Sent in to doctor', 'Yasmin Adel'),
('AXPH18n', sts('2026-11-28T11:50'), 'Visit finished', 'Dr. Ahmed El Masry');
insert into material_use (id, appointment_id, date, material_id, qty) values
('MU0a', 'AH10', sd('2026-11-02'), 'M1', 5),
('MU0b', 'AH10', sd('2026-11-02'), 'M2', 4),
('MU0c', 'AH10', sd('2026-11-02'), 'M6', 2),
('MU1a', 'AH38', sd('2026-11-15'), 'M1', 5),
('MU1b', 'AH38', sd('2026-11-15'), 'M2', 4),
('MU1c', 'AH38', sd('2026-11-15'), 'M6', 2);
insert into waitlist (id, patient_id, doctor_id, spec, type, pref, from_date, priority, note, status, name, phone, created_at) values
('W1', 'PH2', 'd1', 'fu', 'Follow-up', 'Mornings', sd('2026-11-28'), 'High', 'Post-op · wants an earlier visit with Dr. Ahmed', 'Waiting', 'Tamer Saeed', '01129352225', sts('2026-11-26T11:20')),
('W2', null, null, 'bar', 'Consultation', 'After 4 pm', sd('2026-11-29'), 'Normal', 'Works until 3 pm', 'Waiting', 'Nour Soliman', '01281698363', sts('2026-11-27T16:05')),
('W3', 'PH4', 'd2', 'nut', 'Session', 'Any time', sd('2026-11-28'), 'Normal', 'Asked for Saturday if possible', 'Waiting', 'Rana Ragab', '01090884828', sts('2026-11-25T10:40')),
('W4', 'PH6', 'd1', 'endo', 'Session', 'Mornings', sd('2026-11-30'), 'High', 'Balloon check', 'Waiting', 'Amr Fouad', '01234818635', sts('2026-11-28T08:50'));
insert into tasks (id, patient_id, type, due, status, owner_id, note, done_at, outcome) values
('T1', 'P1', 'WhatsApp check-in', sd('2026-11-26'), 'open', 'a1', '6-week post-op check', null, null),
('T2', 'P4', 'Call', sd('2026-11-28'), 'open', 'a2', '5-month follow-up, book InBody', null, null),
('T3', 'P1', 'Installment reminder', sd('2026-11-28'), 'open', 'a1', 'Next installment 20,000 EGP', null, null),
('T4', 'P6', 'WhatsApp check-in', sd('2026-12-01'), 'open', 'a3', '2-week check-in', null, null),
('T5', 'P4', 'Visit', sd('2026-12-28'), 'open', 'a2', '6-month follow-up visit', null, null),
('T6', 'P1', 'WhatsApp check-in', sd('2026-10-28'), 'done', 'a1', '2-week post-op check', null, null),
('TH2-7', 'PH1', 'Call', sd('2026-09-22'), 'done', 'r1', 'Post-op follow-up · 7 days', sts('2026-09-22T09:00'), null),
('TH2-30', 'PH1', 'Visit', sd('2026-10-15'), 'done', 'r1', 'Post-op follow-up · 1 months', sts('2026-10-15T09:00'), null),
('TH3-7', 'PH2', 'Call', sd('2026-11-09'), 'done', 'r1', 'Post-op follow-up · 7 days', sts('2026-11-09T09:00'), null),
('TH5-7', 'PH4', 'Call', sd('2026-10-10'), 'done', 'a1', 'Post-op follow-up · 7 days', sts('2026-10-10T09:00'), null),
('TH5-30', 'PH4', 'Visit', sd('2026-11-02'), 'done', 'a1', 'Post-op follow-up · 1 months', sts('2026-11-02T09:00'), null),
('TH6-7', 'PH5', 'Call', sd('2026-09-09'), 'done', 'r1', 'Post-op follow-up · 7 days', sts('2026-09-09T09:00'), null),
('TH6-30', 'PH5', 'Visit', sd('2026-10-02'), 'done', 'r1', 'Post-op follow-up · 1 months', sts('2026-10-02T09:00'), null),
('TH7-7', 'PH6', 'Call', sd('2026-10-01'), 'done', 'a1', 'Post-op follow-up · 7 days', sts('2026-10-01T09:00'), null),
('TH7-30', 'PH6', 'Visit', sd('2026-10-24'), 'done', 'a1', 'Post-op follow-up · 1 months', sts('2026-10-24T09:00'), null),
('TH8-7', 'PH7', 'Call', sd('2026-09-26'), 'done', 'a1', 'Post-op follow-up · 7 days', sts('2026-09-26T09:00'), null),
('TH8-30', 'PH7', 'Visit', sd('2026-10-19'), 'done', 'a1', 'Post-op follow-up · 1 months', sts('2026-10-19T09:00'), null),
('TH10-7', 'PH9', 'Call', sd('2026-11-22'), 'done', 'a1', 'Post-op follow-up · 7 days', sts('2026-11-22T09:00'), null),
('TH11-7', 'PH10', 'Call', sd('2026-09-27'), 'done', 'a1', 'Post-op follow-up · 7 days', sts('2026-10-03T09:00'), null),
('TH11-30', 'PH10', 'Visit', sd('2026-10-20'), 'done', 'r1', 'Post-op follow-up · 1 months', sts('2026-10-20T09:00'), null),
('TH14-7', 'PH13', 'Call', sd('2026-10-16'), 'done', 'r1', 'Post-op follow-up · 7 days', sts('2026-10-16T09:00'), null),
('TH14-30', 'PH13', 'Visit', sd('2026-11-08'), 'done', 'a1', 'Post-op follow-up · 1 months', sts('2026-11-08T09:00'), null),
('TXP2a', 'P2', 'Follow-up call', sd('2026-11-22'), 'done', 'a2', 'Diet check: following the plan', sts('2026-11-22T09:00'), 'Reached · doing well'),
('TXP2b', 'P2', 'Follow-up call', sd('2026-11-30'), 'open', 'a2', 'Book next diet session and InBody', null, null),
('TXP3a', 'P3', 'Follow-up call', sd('2026-11-21'), 'done', 'a3', 'Diet check: following the plan', sts('2026-11-21T09:00'), 'Reached · doing well'),
('TXP3b', 'P3', 'Follow-up call', sd('2026-12-01'), 'open', 'a3', 'Book next diet session and InBody', null, null),
('TXP5a', 'P5', 'Follow-up call', sd('2026-11-19'), 'done', 'a2', 'Diet check: following the plan', sts('2026-11-19T09:00'), 'Reached · doing well'),
('TXP5b', 'P5', 'Follow-up call', sd('2026-12-03'), 'open', 'a2', 'Book next diet session and InBody', null, null),
('TXP6a', 'P6', 'Follow-up call', sd('2026-11-18'), 'done', 'a3', 'Diet check: following the plan', sts('2026-11-18T09:00'), 'Reached · doing well'),
('TXP6b', 'P6', 'Follow-up call', sd('2026-12-04'), 'open', 'a3', 'Book next diet session and InBody', null, null),
('TXPH0a', 'PH0', 'Follow-up call', sd('2026-11-17'), 'done', 'a1', 'Diet check: following the plan', sts('2026-11-17T09:00'), 'Reached · doing well'),
('TXPH0b', 'PH0', 'Follow-up call', sd('2026-12-05'), 'open', 'a1', 'Book next diet session and InBody', null, null),
('TXPH2a', 'PH2', 'Follow-up call', sd('2026-11-15'), 'done', 'a3', 'Post-op check: tolerating diet, no pain', sts('2026-11-15T09:00'), 'Reached · doing well'),
('TXPH2b', 'PH2', 'WhatsApp check-in', sd('2026-12-07'), 'open', 'a3', 'Remind about vitamins and next labs', null, null),
('TXPH3a', 'PH3', 'Follow-up call', sd('2026-11-14'), 'done', 'a1', 'Diet check: following the plan', sts('2026-11-14T09:00'), 'Reached · doing well'),
('TXPH3b', 'PH3', 'Follow-up call', sd('2026-12-08'), 'open', 'a1', 'Book next diet session and InBody', null, null),
('TXPH8a', 'PH8', 'Follow-up call', sd('2026-11-19'), 'done', 'a3', 'Diet check: following the plan', sts('2026-11-19T09:00'), 'Reached · doing well'),
('TXPH8b', 'PH8', 'Follow-up call', sd('2026-12-01'), 'open', 'a3', 'Book next diet session and InBody', null, null),
('TXPH9a', 'PH9', 'Follow-up call', sd('2026-11-18'), 'done', 'a1', 'Post-op check: tolerating diet, no pain', sts('2026-11-18T09:00'), 'Reached · doing well'),
('TXPH9b', 'PH9', 'WhatsApp check-in', sd('2026-12-02'), 'open', 'a1', 'Remind about vitamins and next labs', null, null),
('TXPH11a', 'PH11', 'Follow-up call', sd('2026-11-16'), 'done', 'a3', 'Diet check: following the plan', sts('2026-11-16T09:00'), 'Reached · doing well'),
('TXPH11b', 'PH11', 'Follow-up call', sd('2026-12-04'), 'open', 'a3', 'Book next diet session and InBody', null, null),
('TXPH12a', 'PH12', 'Follow-up call', sd('2026-11-15'), 'done', 'a1', 'Diet check: following the plan', sts('2026-11-15T09:00'), 'Reached · doing well'),
('TXPH12b', 'PH12', 'Follow-up call', sd('2026-12-05'), 'open', 'a1', 'Book next diet session and InBody', null, null),
('TXPH14a', 'PH14', 'Follow-up call', sd('2026-11-23'), 'done', 'a3', 'Diet check: following the plan', sts('2026-11-23T09:00'), 'Reached · doing well'),
('TXPH14b', 'PH14', 'Follow-up call', sd('2026-12-07'), 'open', 'a3', 'Book next diet session and InBody', null, null),
('TXPH15a', 'PH15', 'Follow-up call', sd('2026-11-22'), 'done', 'a1', 'Diet check: following the plan', sts('2026-11-22T09:00'), 'Reached · doing well'),
('TXPH15b', 'PH15', 'Follow-up call', sd('2026-12-08'), 'open', 'a1', 'Book next diet session and InBody', null, null),
('TXPH16a', 'PH16', 'Follow-up call', sd('2026-11-21'), 'done', 'a2', 'Diet check: following the plan', sts('2026-11-21T09:00'), 'Reached · doing well'),
('TXPH16b', 'PH16', 'Follow-up call', sd('2026-12-09'), 'open', 'a2', 'Book next diet session and InBody', null, null),
('TXPH17a', 'PH17', 'Follow-up call', sd('2026-11-20'), 'done', 'a3', 'Diet check: following the plan', sts('2026-11-20T09:00'), 'Reached · doing well'),
('TXPH17b', 'PH17', 'Follow-up call', sd('2026-12-10'), 'open', 'a3', 'Book next diet session and InBody', null, null),
('TXPH18a', 'PH18', 'Follow-up call', sd('2026-11-19'), 'done', 'a1', 'Diet check: following the plan', sts('2026-11-19T09:00'), 'Reached · doing well'),
('TXPH18b', 'PH18', 'Follow-up call', sd('2026-11-29'), 'open', 'a1', 'Book next diet session and InBody', null, null);
insert into expenses (id, date, type, amount, description, receipt, by_name) values
('E1', sd('2026-11-08'), 'Rent', 45000, 'Clinic rent', 'rent-receipt.jpg', 'Tamer Nabil'),
('E2', sd('2026-11-23'), 'Medical supplies', 18500, 'Staplers and trocars', 'invoice-5521.pdf', 'Tamer Nabil'),
('E3', sd('2026-11-26'), 'Utilities', 3200, 'Electricity bill', null, 'Tamer Nabil'),
('E4', sd('2026-11-28'), 'Other', 450, 'Cleaning supplies', null, 'Yasmin Adel'),
('EH1-0', sd('2026-11-01'), 'Rent', 45000, 'Rent', 'rent.jpg', 'Tamer Nabil'),
('EH1-1', sd('2026-11-02'), 'Salaries', 120000, 'Salaries', 'salaries.jpg', 'Tamer Nabil'),
('EH1-2', sd('2026-11-03'), 'Utilities', 8162, 'Utilities', 'utilities.jpg', 'Tamer Nabil'),
('EH1-3', sd('2026-11-04'), 'Medical supplies', 24475, 'Medical supplies', 'medical supplies.jpg', 'Tamer Nabil'),
('EH1-4', sd('2026-11-05'), 'Marketing', 10162, 'Marketing', 'marketing.jpg', 'Tamer Nabil'),
('EH1-5', sd('2026-11-06'), 'Maintenance', 3610, 'Maintenance', 'maintenance.jpg', 'Tamer Nabil'),
('EH2-0', sd('2026-10-02'), 'Rent', 45000, 'Rent', 'rent.jpg', 'Tamer Nabil'),
('EH2-1', sd('2026-10-03'), 'Salaries', 120000, 'Salaries', 'salaries.jpg', 'Tamer Nabil'),
('EH2-2', sd('2026-10-04'), 'Utilities', 8441, 'Utilities', 'utilities.jpg', 'Tamer Nabil'),
('EH2-3', sd('2026-10-05'), 'Medical supplies', 24461, 'Medical supplies', 'medical supplies.jpg', 'Tamer Nabil'),
('EH2-4', sd('2026-10-06'), 'Marketing', 10416, 'Marketing', 'marketing.jpg', 'Tamer Nabil'),
('EH2-5', sd('2026-10-07'), 'Maintenance', 3473, 'Maintenance', 'maintenance.jpg', 'Tamer Nabil'),
('EH3-0', sd('2026-09-02'), 'Rent', 45000, 'Rent', 'rent.jpg', 'Tamer Nabil'),
('EH3-1', sd('2026-09-03'), 'Salaries', 120000, 'Salaries', 'salaries.jpg', 'Tamer Nabil'),
('EH3-2', sd('2026-09-04'), 'Utilities', 8445, 'Utilities', 'utilities.jpg', 'Tamer Nabil'),
('EH3-3', sd('2026-09-05'), 'Medical supplies', 23504, 'Medical supplies', 'medical supplies.jpg', 'Tamer Nabil'),
('EH3-4', sd('2026-09-06'), 'Marketing', 10764, 'Marketing', 'marketing.jpg', 'Tamer Nabil'),
('EH3-5', sd('2026-09-07'), 'Maintenance', 3644, 'Maintenance', 'maintenance.jpg', 'Tamer Nabil'),
('EH4-0', sd('2026-08-03'), 'Rent', 45000, 'Rent', 'rent.jpg', 'Tamer Nabil'),
('EH4-1', sd('2026-08-04'), 'Salaries', 120000, 'Salaries', 'salaries.jpg', 'Tamer Nabil'),
('EH4-2', sd('2026-08-05'), 'Utilities', 7046, 'Utilities', 'utilities.jpg', 'Tamer Nabil'),
('EH4-3', sd('2026-08-06'), 'Medical supplies', 22141, 'Medical supplies', 'medical supplies.jpg', 'Tamer Nabil'),
('EH4-4', sd('2026-08-07'), 'Marketing', 10574, 'Marketing', 'marketing.jpg', 'Tamer Nabil'),
('EH4-5', sd('2026-08-08'), 'Maintenance', 3645, 'Maintenance', 'maintenance.jpg', 'Tamer Nabil');
insert into deposits (id, date, amount, bank, ref, by_name) values
('D1', sd('2026-11-21'), 50000, 'CIB · clinic account', 'DEP-88231', 'Tamer Nabil');
drop function sd(text); drop function sts(text);

-- ---------------- test_logins.sql ----------------
-- ============ TEST LOGINS (for trying the system only) ============
-- Creates a login for every staff member in the test data, all with the password below.
-- Delete these users (Authentication → Users) before the clinic starts using the system for real.
do $$
declare s record; uid uuid; pw text := 'Clinic@2026';
begin
  for s in select id, email from public.staff where email is not null and auth_user_id is null loop
    select id into uid from auth.users where lower(email) = lower(s.email);
    if uid is null then
      uid := gen_random_uuid();
      insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token)
      values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', s.email, crypt(pw, gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '');
      insert into auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
      values (gen_random_uuid(), uid, jsonb_build_object('sub', uid::text, 'email', s.email, 'email_verified', true), 'email', uid::text, now(), now(), now());
    end if;
    update public.staff set auth_user_id = uid where id = s.id;
  end loop;
end $$;


-- ============ 0005 DOCTOR SCHEDULES ============
-- 0005: separate weekly schedule per doctor for appointments, sessions and surgeries.
-- Safe to run more than once. Run it in the Supabase SQL editor after full_setup.sql.
alter table doctors add column if not exists schedule jsonb not null default '{}'::jsonb;
comment on column doctors.schedule is
  '{"appt":{"slot":30,"days":{"0":[10,18],"5":null}},"session":{...},"surgery":{...}} — day 0 = Sunday, hours as decimals (10.5 = 10:30)';

-- Test schedules for the three demo doctors (only if they have none yet)
update doctors set schedule = '{
  "appt":    {"slot":30,  "days":{"6":[10,18],"0":[10,18],"1":null,"2":[10,18],"3":null,"4":[10,14],"5":null}},
  "session": {"slot":30,  "days":{"6":null,"0":[12,16],"1":null,"2":[12,16],"3":null,"4":null,"5":null}},
  "surgery": {"slot":120, "days":{"6":null,"0":null,"1":[9,17],"2":null,"3":[9,17],"4":null,"5":null}}
}'::jsonb where id = 'd1' and schedule = '{}'::jsonb;
update doctors set schedule = '{
  "appt":    {"slot":30,  "days":{"6":[11,19],"0":[11,19],"1":[11,19],"2":null,"3":[11,19],"4":[11,19],"5":null}},
  "session": {"slot":30,  "days":{"6":[11,19],"0":[11,19],"1":[11,19],"2":null,"3":[11,19],"4":[11,19],"5":null}},
  "surgery": {"slot":120, "days":{}}
}'::jsonb where id = 'd2' and schedule = '{}'::jsonb;
update doctors set schedule = '{
  "appt":    {"slot":30,  "days":{"6":[12,20],"0":[12,20],"1":null,"2":[12,20],"3":[12,20],"4":null,"5":null}},
  "session": {"slot":30,  "days":{"6":null,"0":[12,16],"1":null,"2":null,"3":null,"4":null,"5":null}},
  "surgery": {"slot":120, "days":{"6":null,"0":null,"1":[10,18],"2":null,"3":null,"4":[10,16],"5":null}}
}'::jsonb where id = 'd3' and schedule = '{}'::jsonb;
-- keep the old "week" column in step with the appointment schedule
update doctors set week = schedule->'appt'->'days' where schedule ? 'appt';


-- ============ 0006 ACTION CENTER STATE ============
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


-- ============ 0007 STAFF DEPARTMENTS + DOCTOR DELAYS ============
-- 0007: departments (specialties) each staff member works in. Empty = all departments.
-- Safe to run more than once.
alter table staff add column if not exists departments text[] not null default '{}';
update staff set departments = d.specs from doctors d where staff.doctor_id = d.id and staff.departments = '{}';

-- "Running late" from the doctor queue: shared with reception and the patients' WhatsApp reminders.
create table if not exists doctor_delays (
  doctor_id text references doctors(id) on delete cascade, date date not null default current_date,
  minutes int not null default 0, set_by text, set_at timestamptz default now(),
  primary key (doctor_id, date)
);
alter table doctor_delays enable row level security;
drop policy if exists "staff read" on doctor_delays; drop policy if exists "staff write" on doctor_delays; drop policy if exists "staff update" on doctor_delays;
create policy "staff read" on doctor_delays for select to authenticated using (app_role() is not null);
create policy "staff write" on doctor_delays for insert to authenticated with check (app_role() in ('admin','subadmin','doctor','drassist','nurse','reception'));
create policy "staff update" on doctor_delays for update to authenticated using (app_role() in ('admin','subadmin','doctor','drassist','nurse','reception'));
grant all on doctor_delays to authenticated;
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
-- 0009: branches, hospitals, which services each room can do
-- Appointments and sessions are booked at a branch, in a room that can do that service.
-- Surgeries are booked at a hospital (no branch, no room).

create table if not exists branches (
  id text primary key default 'BR_'||substr(gen_random_uuid()::text,1,8),
  name text not null, address text, phone text, active boolean not null default true, sort int default 0
);
create table if not exists hospitals (
  id text primary key default 'H_'||substr(gen_random_uuid()::text,1,8),
  name text not null, address text, active boolean not null default true
);

alter table rooms add column if not exists branch_id text references branches(id) on delete set null;
alter table rooms add column if not exists services text[] not null default '{}';   -- service ids this room can do
alter table doctors add column if not exists branches text[] not null default '{}'; -- branch ids the doctor works at (empty = all)
alter table appointments add column if not exists branch_id text references branches(id) on delete set null;
alter table appointments add column if not exists service_id text references services(id) on delete set null;
alter table appointments add column if not exists hospital_id text references hospitals(id) on delete set null;
create index if not exists appointments_room_date on appointments(room_id, date);

-- RLS: same as the other clinic setup lists (every active staff member reads, admin edits)
alter table branches enable row level security;
alter table hospitals enable row level security;
drop policy if exists "staff read" on branches;  create policy "staff read" on branches for select to authenticated using (app_role() is not null);
drop policy if exists "staff read" on hospitals; create policy "staff read" on hospitals for select to authenticated using (app_role() is not null);
drop policy if exists "admin write" on branches;  create policy "admin write" on branches for all to authenticated using (app_role() in ('admin','subadmin')) with check (app_role() in ('admin','subadmin'));
drop policy if exists "admin write" on hospitals; create policy "admin write" on hospitals for all to authenticated using (app_role() in ('admin','subadmin')) with check (app_role() in ('admin','subadmin'));
grant select, insert, update, delete on branches, hospitals to authenticated;

-- starter data: rename them in Settings once the real branch / hospital names are known
insert into branches (id, name, sort) values ('BR1', 'Branch 1', 1), ('BR2', 'Branch 2', 2), ('BR3', 'Branch 3', 3) on conflict do nothing;
insert into hospitals (id, name) values ('H1', 'Hospital 1'), ('H2', 'Hospital 2') on conflict do nothing;

-- put existing rooms in Branch 1 and give each room the services that match its type
update rooms set branch_id = 'BR1' where branch_id is null and type <> 'Surgery';
update rooms r set services = coalesce((
  select array_agg(s.id) from services s where s.active and s.type <> 'Surgery' and (
    (r.type = 'Consultation' and s.type = 'Visit') or
    (r.type <> 'Consultation' and s.type <> 'Visit' and s.spec in (select sp.id from specialties sp where sp.name ilike '%'||r.type||'%'))
  )), '{}')
where services = '{}';
-- a second branch with its own rooms so booking by branch can be tried with the test data
insert into rooms (id, name, type, doctor_id, branch_id, services)
select 'R7', 'Branch 2 · Clinic room', 'Consultation', null, 'BR2', coalesce(array_agg(id), '{}') from services where type = 'Visit' and active
on conflict do nothing;
insert into rooms (id, name, type, doctor_id, branch_id, services)
select 'R8', 'Branch 2 · Sessions room', 'Nutrition', null, 'BR2', coalesce(array_agg(id), '{}') from services where type = 'Session' and active
on conflict do nothing;
-- existing appointments and sessions were all at the first branch
update appointments set branch_id = 'BR1' where branch_id is null and type <> 'Surgery';
-- 0010: the patient's stage is chosen by reception when the file is created (and can be changed later)
alter table patients add column if not exists stage text;
-- 0011: one account per patient, like a bank statement
--  debit  = a charge (invoices: surgery / sessions when created, consultation / follow-up when the patient attends)
--  credit = a payment (any amount, not tied to a service) or an approved discount
--  refund = money given back to the patient (debit)
--  balance = charges - payments - approved discounts + refunds   (> 0 the patient owes, < 0 in credit)

-- payments belong to the patient, not to one invoice
alter table payments add column if not exists patient_id text references patients(id) on delete cascade;
update payments p set patient_id = i.patient_id from invoices i where p.invoice_id = i.id and p.patient_id is null;
create index if not exists payments_patient on payments(patient_id);

-- a visit is charged once, when the patient attends
alter table invoices add column if not exists appointment_id text references appointments(id) on delete set null;
create unique index if not exists invoices_appointment on invoices(appointment_id) where appointment_id is not null;

-- discounts are their own credit lines and count only after approval
create table if not exists discounts (
  id text primary key default 'DS_'||substr(gen_random_uuid()::text,1,8),
  patient_id text not null references patients(id) on delete cascade,
  date date not null default current_date,
  amount numeric(12,2) not null check (amount > 0),
  reason text,
  status text not null default 'Pending' check (status in ('Pending','Approved','Rejected')),
  by_name text, decided_by text, decided_at timestamptz,
  created_at timestamptz default now()
);
create index if not exists discounts_patient on discounts(patient_id);
alter table discounts enable row level security;
grant select, insert, update, delete on discounts to authenticated;
drop policy if exists "money read" on discounts;
create policy "money read" on discounts for select to authenticated using (app_role() in ('admin','subadmin','reception','accountant','supervisor'));
-- reception / accountant can ask for a discount; it always starts as Pending
drop policy if exists "ask discount" on discounts;
create policy "ask discount" on discounts for insert to authenticated with check (
  app_role() in ('admin','subadmin','reception','accountant') and (status = 'Pending' or app_role() in ('admin','subadmin')));
-- only admin / sub-admin approve, reject or delete
drop policy if exists "decide discount" on discounts;
create policy "decide discount" on discounts for update to authenticated using (app_role() in ('admin','subadmin')) with check (app_role() in ('admin','subadmin'));
drop policy if exists "delete discount" on discounts;
create policy "delete discount" on discounts for delete to authenticated using (app_role() in ('admin','subadmin'));

-- move discounts that were written on invoices into the new discount lines
insert into discounts (patient_id, date, amount, reason, status, by_name)
select patient_id, date, discount, 'Discount on ' || item, case discount_status when 'Approved' then 'Approved' when 'Rejected' then 'Rejected' else 'Pending' end, 'Moved from invoice'
from invoices where discount > 0 and patient_id is not null;
update invoices set discount = 0, discount_status = 'None' where discount > 0;

-- one row per patient with the totals of the account
create or replace view patient_accounts with (security_invoker = true) as
select p.id as patient_id,
  coalesce(c.total, 0) as charges,
  coalesce(pm.total, 0) as paid,
  coalesce(d.total, 0) as discounts,
  coalesce(dp.total, 0) as pending_discounts,
  coalesce(r.total, 0) as refunded,
  coalesce(c.total, 0) - coalesce(pm.total, 0) - coalesce(d.total, 0) + coalesce(r.total, 0) as balance
from patients p
left join (select patient_id, sum(price) total from invoices group by 1) c on c.patient_id = p.id
left join (select patient_id, sum(amount) total from payments group by 1) pm on pm.patient_id = p.id
left join (select patient_id, sum(amount) total from discounts where status = 'Approved' group by 1) d on d.patient_id = p.id
left join (select patient_id, sum(amount) total from discounts where status = 'Pending' group by 1) dp on dp.patient_id = p.id
left join (select patient_id, sum(amount) total from refunds group by 1) r on r.patient_id = p.id;
grant select on patient_accounts to authenticated;

-- discounts can be written by the same roles as payments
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
    when tbl in ('invoices','installments','payments','refunds','discounts','expenses','deposits','day_closings') then app_role() in ('reception','accountant')
    when tbl in ('settings') then app_role() in ('supervisor')
    when tbl in ('audit_log','notifications') then true
    else false end
$$;
-- 0012: a patient can wait for one exact time that is already booked (in case it frees up)
alter table waitlist add column if not exists want_time text;
alter table waitlist add column if not exists branch_id text references branches(id) on delete set null;
-- 0013: each doctor has their own rooms and their own services
--  rooms.doctors    = doctors who use the room (empty = any doctor)
--  doctors.services = services the doctor does (empty = every service of the doctor's departments)
alter table rooms add column if not exists doctors text[] not null default '{}';
alter table doctors add column if not exists services text[] not null default '{}';
-- start from each room's usual doctor
update rooms set doctors = array[doctor_id] where doctor_id is not null and doctors = '{}' and type <> 'Surgery';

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

-- 0015: surgery team (anaesthesia, lab doctor, assistants), pre-surgery checklist upload,
--       surgery follow-up history, surgery finance breakdown, before/after photos, session limits.

-- ---------- people who join a surgery (anaesthesia doctors, lab doctors, assistants, nurses) ----------
create table if not exists team_members (
  id text primary key default 'TM_'||substr(gen_random_uuid()::text,1,8),
  name text not null,
  role text not null check (role in ('Anaesthesia','Lab doctor','Assistant','Nurse')),
  phone text, fee numeric(12,2), active boolean not null default true,
  created_at timestamptz default now()
);
alter table team_members enable row level security;
grant select, insert, update, delete on team_members to authenticated;
drop policy if exists "staff read" on team_members;
create policy "staff read" on team_members for select to authenticated using (app_role() is not null and app_role() not in ('forms'));
drop policy if exists "admin write" on team_members;
create policy "admin write" on team_members for all to authenticated using (app_role() in ('admin','subadmin')) with check (app_role() in ('admin','subadmin'));

-- ---------- the team and checklist on each surgery ----------
alter table packages add column if not exists hospital_id text references hospitals(id);
alter table packages add column if not exists anaesthesia_id text references team_members(id) on delete set null;
alter table packages add column if not exists lab_id text references team_members(id) on delete set null;
alter table packages add column if not exists assistant_ids text[] not null default '{}';
alter table packages add column if not exists checklist_path text;
alter table packages add column if not exists checklist_name text;
alter table packages add column if not exists checklist_by text;
alter table packages add column if not exists checklist_at timestamptz;

-- ---------- how many sessions of one service can be created at once ----------
alter table services add column if not exists max_sessions int;

-- ---------- surgery follow-up history (the doctor adds a row on every follow-up) ----------
create table if not exists surgery_followups (
  id text primary key default 'SF_'||substr(gen_random_uuid()::text,1,8),
  package_id text not null references packages(id) on delete cascade,
  patient_id text references patients(id) on delete cascade,
  date date not null default current_date,
  stage text,             -- e.g. Day 1, Week 1, Month 1, Month 3
  weight numeric,
  status text,            -- e.g. Good, Needs attention
  note text,
  next_date date,
  by_name text,
  created_at timestamptz default now()
);
create index if not exists surgery_followups_pkg on surgery_followups(package_id, date);
alter table surgery_followups enable row level security;
grant select, insert, update, delete on surgery_followups to authenticated;
drop policy if exists "staff read" on surgery_followups;
create policy "staff read" on surgery_followups for select to authenticated using (app_role() is not null and app_role() not in ('forms','agent','marketing'));
drop policy if exists "clinic write" on surgery_followups;
create policy "clinic write" on surgery_followups for all to authenticated
  using (app_role() in ('admin','subadmin','doctor','drassist','nurse'))
  with check (app_role() in ('admin','subadmin','doctor','drassist','nurse'));

-- ---------- surgery finance breakdown: who gets what from the surgery price ----------
create table if not exists surgery_costs (
  id text primary key default 'SC_'||substr(gen_random_uuid()::text,1,8),
  package_id text not null references packages(id) on delete cascade,
  party text not null,     -- Surgeon, Anaesthesia, Hospital, Lab, Assistant, Materials, Other
  item text,
  amount numeric(12,2) not null default 0,
  paid boolean not null default false,
  paid_at date,
  note text,
  by_name text,
  created_at timestamptz default now()
);
create index if not exists surgery_costs_pkg on surgery_costs(package_id);
alter table surgery_costs enable row level security;
grant select, insert, update, delete on surgery_costs to authenticated;
drop policy if exists "money read" on surgery_costs;
create policy "money read" on surgery_costs for select to authenticated using (app_role() in ('admin','subadmin','accountant','reception'));
drop policy if exists "money write" on surgery_costs;
create policy "money write" on surgery_costs for all to authenticated using (app_role() in ('admin','subadmin','accountant')) with check (app_role() in ('admin','subadmin','accountant'));

-- ---------- before / after / progress photos ----------
create table if not exists patient_photos (
  id text primary key default 'PH_'||substr(gen_random_uuid()::text,1,8),
  patient_id text not null references patients(id) on delete cascade,
  kind text not null default 'Before' check (kind in ('Before','After','Progress')),
  view text,               -- Front, Side, Back
  date date not null default current_date,
  weight numeric,
  path text not null,
  note text,
  by_name text,
  created_at timestamptz default now()
);
create index if not exists patient_photos_patient on patient_photos(patient_id, date);
alter table patient_photos enable row level security;
grant select, insert, update, delete on patient_photos to authenticated;
drop policy if exists "clinic read" on patient_photos;
create policy "clinic read" on patient_photos for select to authenticated using (app_role() in ('admin','subadmin','doctor','drassist','nurse','nurseassist','reception','lab'));
drop policy if exists "clinic write" on patient_photos;
create policy "clinic write" on patient_photos for all to authenticated
  using (app_role() in ('admin','subadmin','doctor','drassist','nurse','nurseassist','reception'))
  with check (app_role() in ('admin','subadmin','doctor','drassist','nurse','nurseassist','reception'));

-- ---------- sample team so the dropdowns are not empty (rename them in Settings) ----------
insert into team_members (id, name, role) values
  ('TM_AN1', 'Dr. Anaesthesia 1', 'Anaesthesia'), ('TM_AN2', 'Dr. Anaesthesia 2', 'Anaesthesia'),
  ('TM_LB1', 'Dr. Lab 1', 'Lab doctor'),
  ('TM_AS1', 'Assistant 1', 'Assistant'), ('TM_AS2', 'Assistant 2', 'Assistant'), ('TM_AS3', 'Assistant 3', 'Assistant')
on conflict (id) do nothing;
update packages p set hospital_id = a.hospital_id from appointments a where a.package_id = p.id and p.hospital_id is null and a.hospital_id is not null;

-- 0016: Diet module — ready templates the doctor can edit, a diet plan per patient
--       (copied from a template and changed for that patient), and diet check-ins.

create table if not exists diet_templates (
  id text primary key default 'DT_'||substr(gen_random_uuid()::text,1,8),
  name text not null,
  kind text not null default 'Weight loss',   -- Post-op, Pre-op, Weight loss, Low carb, Keto, Diabetic, High protein, Maintenance, Other
  phase text,                                  -- e.g. Stage 1 · Clear liquids
  description text,
  duration_days int,
  calories int, protein_g int, carbs_g int, fat_g int, water_l numeric(4,1),
  meals jsonb not null default '[]'::jsonb,     -- [{slot, time, items:[{food, qty, note}]}]
  rules text[] not null default '{}',           -- do's
  avoid text[] not null default '{}',           -- don'ts
  supplements text[] not null default '{}',
  active boolean not null default true,
  sort int default 100,
  created_by text, updated_by text,
  created_at timestamptz default now(), updated_at timestamptz default now()
);

create table if not exists patient_diets (
  id text primary key default 'PD_'||substr(gen_random_uuid()::text,1,8),
  patient_id text not null references patients(id) on delete cascade,
  template_id text references diet_templates(id) on delete set null,
  name text not null,
  kind text, phase text,
  start_date date not null default current_date,
  end_date date,
  status text not null default 'Active' check (status in ('Active','Done','Stopped')),
  plan jsonb not null default '{}'::jsonb,      -- the patient's own copy: calories, macros, water, meals, rules, avoid, supplements, description
  notes text,
  stop_reason text,
  by_name text,
  created_at timestamptz default now(), updated_at timestamptz default now()
);
create index if not exists patient_diets_patient on patient_diets(patient_id, start_date desc);

create table if not exists diet_checkins (
  id text primary key default 'DC_'||substr(gen_random_uuid()::text,1,8),
  patient_diet_id text not null references patient_diets(id) on delete cascade,
  patient_id text references patients(id) on delete cascade,
  date date not null default current_date,
  weight numeric(6,1),
  adherence int check (adherence between 1 and 5),
  note text,
  by_name text,
  created_at timestamptz default now()
);
create index if not exists diet_checkins_plan on diet_checkins(patient_diet_id, date);

do $$ declare t text; begin
  foreach t in array array['diet_templates','patient_diets','diet_checkins'] loop
    execute format('alter table %I enable row level security', t);
    execute format('grant select, insert, update, delete on %I to authenticated', t);
    execute format('drop policy if exists "clinic read" on %I', t);
    execute format($p$create policy "clinic read" on %I for select to authenticated using (app_role() in ('admin','subadmin','doctor','drassist','nurse','nurseassist','reception','lab'))$p$, t);
    execute format('drop policy if exists "clinic write" on %I', t);
    execute format($p$create policy "clinic write" on %I for all to authenticated using (app_role() in ('admin','subadmin','doctor','drassist','nurse')) with check (app_role() in ('admin','subadmin','doctor','drassist','nurse'))$p$, t);
  end loop;
end $$;

-- ---------- ready templates (the doctor edits them from the Diet plans page) ----------
insert into diet_templates (id, name, kind, phase, description, duration_days, calories, protein_g, carbs_g, fat_g, water_l, meals, rules, avoid, supplements, sort) values
('DT_S1', 'After surgery · Stage 1 · Clear liquids', 'Post-op', 'Stage 1 · Clear liquids', 'First days after sleeve or bypass. Small sips only to stay hydrated and let the stomach heal.', 3, 300, 20, 40, 0, 1.5,
 '[{"slot":"All day","time":"Every 15 min","items":[{"food":"Water","qty":"30 ml sips","note":"Use a medicine cup"},{"food":"Clear chicken or meat broth (fat removed)","qty":"60 ml","note":""},{"food":"Sugar-free jelly","qty":"1/2 cup","note":""},{"food":"Diluted apple juice (no sugar)","qty":"60 ml","note":"1 part juice : 3 parts water"},{"food":"Chamomile or anise tea, no sugar","qty":"1 cup","note":"Warm, not hot"}]}]',
 '{"Sip slowly: 30 ml every 15 minutes","Aim for at least 1.5 L a day","Stop drinking when you feel full"}',
 '{"Straws","Fizzy drinks","Sugar and honey","Caffeine","Solid food of any kind"}', '{}', 10),
('DT_S2', 'After surgery · Stage 2 · Full liquids', 'Post-op', 'Stage 2 · Full liquids', 'Weeks 1–2 after surgery. Protein first, smooth liquids only.', 11, 600, 60, 60, 15, 2.0,
 '[{"slot":"Breakfast","time":"08:00","items":[{"food":"Protein shake with skimmed milk","qty":"200 ml","note":"Sip over 30 min"}]},{"slot":"Snack","time":"10:30","items":[{"food":"Light yoghurt, plain","qty":"1 small cup","note":""}]},{"slot":"Lunch","time":"13:00","items":[{"food":"Blended lentil soup (strained)","qty":"150 ml","note":""}]},{"slot":"Snack","time":"16:00","items":[{"food":"Skimmed milk","qty":"200 ml","note":""}]},{"slot":"Dinner","time":"19:00","items":[{"food":"Protein shake","qty":"200 ml","note":""}]},{"slot":"Before bed","time":"21:30","items":[{"food":"Light rayeb or laban","qty":"150 ml","note":""}]}]',
 '{"60 g protein every day","Drinks between meals, not with them","Take 30 minutes for each meal"}',
 '{"Sugar, juices and sweets","Fizzy drinks","Lumps or bits in soup","Full-fat dairy"}', '{"Chewable multivitamin","Calcium citrate 500 mg ×2","Vitamin B12"}', 20),
('DT_S3', 'After surgery · Stage 3 · Pureed', 'Post-op', 'Stage 3 · Pureed', 'Weeks 3–4. Soft, mashed food with the texture of baby food.', 14, 800, 70, 70, 25, 2.0,
 '[{"slot":"Breakfast","time":"08:00","items":[{"food":"Scrambled egg, soft","qty":"1 egg","note":""},{"food":"Light labneh","qty":"1 tbsp","note":""}]},{"slot":"Snack","time":"10:30","items":[{"food":"Protein shake","qty":"200 ml","note":""}]},{"slot":"Lunch","time":"13:00","items":[{"food":"Minced chicken, blended with broth","qty":"3 tbsp","note":""},{"food":"Mashed zucchini or carrot","qty":"2 tbsp","note":""}]},{"slot":"Snack","time":"16:00","items":[{"food":"Light cottage cheese","qty":"3 tbsp","note":""}]},{"slot":"Dinner","time":"19:00","items":[{"food":"Mashed foul, no oil","qty":"3 tbsp","note":""},{"food":"Light yoghurt","qty":"1/2 cup","note":""}]}]',
 '{"Eat protein first","Chew or mash everything well","Stop at the first sign of fullness","No drinks 30 minutes before and after meals"}',
 '{"Bread, rice and pasta","Raw vegetables","Fried food","Sugar"}', '{"Chewable multivitamin","Calcium citrate","Vitamin B12","Iron (if prescribed)"}', 30),
('DT_S4', 'After surgery · Stage 4 · Soft food', 'Post-op', 'Stage 4 · Soft', 'Weeks 5–6. Soft, moist foods that are easy to chew.', 14, 1000, 80, 90, 30, 2.0,
 '[{"slot":"Breakfast","time":"08:00","items":[{"food":"Boiled egg","qty":"1","note":""},{"food":"White cheese, light","qty":"30 g","note":""},{"food":"Cucumber, peeled","qty":"few slices","note":""}]},{"slot":"Snack","time":"10:30","items":[{"food":"Light yoghurt","qty":"1 cup","note":""}]},{"slot":"Lunch","time":"13:00","items":[{"food":"Grilled fish or soft chicken","qty":"60 g","note":""},{"food":"Cooked vegetables","qty":"3 tbsp","note":""}]},{"slot":"Snack","time":"16:00","items":[{"food":"Soft fruit (banana / papaya)","qty":"1/2","note":""}]},{"slot":"Dinner","time":"19:00","items":[{"food":"Tuna in water","qty":"1/2 can","note":""},{"food":"Light labneh","qty":"1 tbsp","note":""}]}]',
 '{"20–30 chews per bite","Protein first, then vegetables","3 meals and 2 snacks"}',
 '{"Tough meat and steak","Bread and rice","Nuts and seeds","Fizzy drinks"}', '{"Multivitamin","Calcium citrate","Vitamin B12","Vitamin D"}', 40),
('DT_S5', 'After surgery · Stage 5 · Healthy for life', 'Post-op', 'Stage 5 · Regular', 'From week 7. A balanced, high-protein diet to keep for life.', null, 1200, 90, 110, 40, 2.5,
 '[{"slot":"Breakfast","time":"08:00","items":[{"food":"Foul medames, little oil","qty":"4 tbsp","note":""},{"food":"Boiled egg","qty":"1","note":""},{"food":"Baladi bread","qty":"1/4 loaf","note":""}]},{"slot":"Snack","time":"11:00","items":[{"food":"Fruit","qty":"1 small","note":""}]},{"slot":"Lunch","time":"14:00","items":[{"food":"Grilled chicken or fish","qty":"100 g","note":""},{"food":"Salad","qty":"1 small plate","note":""},{"food":"Rice or pasta","qty":"2 tbsp","note":"optional"}]},{"slot":"Snack","time":"17:00","items":[{"food":"Light yoghurt","qty":"1 cup","note":""}]},{"slot":"Dinner","time":"20:00","items":[{"food":"White cheese","qty":"50 g","note":""},{"food":"Vegetables","qty":"as liked","note":""}]}]',
 '{"Protein at every meal","Walk 30 minutes a day","Weigh once a week, same day and time"}',
 '{"Sugary drinks and sweets","Fried food","Eating and drinking at the same time","Grazing all day"}', '{"Multivitamin for life","Calcium + Vitamin D","Vitamin B12 every 3 months"}', 50),
('DT_PRE', 'Before surgery · Liver-shrinking diet', 'Pre-op', '2 weeks before surgery', 'Low-calorie, low-carb diet to shrink the liver and make surgery safer.', 14, 900, 80, 60, 30, 2.5,
 '[{"slot":"Breakfast","time":"08:00","items":[{"food":"Protein shake","qty":"250 ml","note":""}]},{"slot":"Lunch","time":"13:00","items":[{"food":"Grilled chicken breast","qty":"120 g","note":""},{"food":"Green salad, no oil","qty":"1 plate","note":""}]},{"slot":"Snack","time":"16:00","items":[{"food":"Light yoghurt","qty":"1 cup","note":""}]},{"slot":"Dinner","time":"19:30","items":[{"food":"Protein shake","qty":"250 ml","note":""},{"food":"Cooked vegetables","qty":"1 cup","note":""}]}]',
 '{"Follow it strictly for 14 days","2.5 L water a day","Tell the doctor about any dizziness"}',
 '{"Bread, rice, pasta and potatoes","Sugar and fruit juice","Fried food","Fizzy drinks"}', '{"Multivitamin"}', 60),
('DT_1200', 'Weight loss · 1200 kcal', 'Weight loss', null, 'Balanced calorie-controlled plan for steady weight loss without surgery.', 30, 1200, 80, 130, 40, 2.5,
 '[{"slot":"Breakfast","time":"08:00","items":[{"food":"Oats with skimmed milk","qty":"4 tbsp + 200 ml","note":""},{"food":"Boiled egg","qty":"1","note":""}]},{"slot":"Snack","time":"11:00","items":[{"food":"Apple","qty":"1","note":""}]},{"slot":"Lunch","time":"14:00","items":[{"food":"Grilled chicken","qty":"120 g","note":""},{"food":"Brown rice","qty":"4 tbsp","note":""},{"food":"Salad","qty":"1 plate","note":""}]},{"slot":"Snack","time":"17:00","items":[{"food":"Light yoghurt","qty":"1 cup","note":""}]},{"slot":"Dinner","time":"20:00","items":[{"food":"Tuna in water","qty":"1/2 can","note":""},{"food":"Baladi bread","qty":"1/4 loaf","note":""},{"food":"Vegetables","qty":"as liked","note":""}]}]',
 '{"Eat every 3–4 hours","Half the plate vegetables","10,000 steps a day"}',
 '{"Sugary drinks","Fried food","Late-night snacks"}', '{}', 70),
('DT_LC', 'Low carb', 'Low carb', null, 'Fewer carbohydrates, more protein and vegetables. Good for insulin resistance.', 30, 1300, 100, 60, 70, 2.5,
 '[{"slot":"Breakfast","time":"08:00","items":[{"food":"Omelette, 2 eggs with vegetables","qty":"1","note":""},{"food":"White cheese","qty":"30 g","note":""}]},{"slot":"Lunch","time":"14:00","items":[{"food":"Grilled meat or chicken","qty":"150 g","note":""},{"food":"Large salad with olive oil","qty":"1 plate","note":""}]},{"slot":"Snack","time":"17:00","items":[{"food":"Nuts","qty":"10 pieces","note":""}]},{"slot":"Dinner","time":"20:00","items":[{"food":"Greek yoghurt","qty":"1 cup","note":""},{"food":"Cucumber","qty":"1","note":""}]}]',
 '{"Carbs under 60 g a day","Plenty of water","Vegetables at every meal"}',
 '{"Bread, rice and pasta","Sugar and sweets","Juices"}', '{}', 80),
('DT_KETO', 'Keto', 'Keto', null, 'Very low carb, high fat. Only under the doctor''s follow-up.', 21, 1400, 90, 25, 100, 3.0,
 '[{"slot":"Breakfast","time":"09:00","items":[{"food":"Eggs fried in butter","qty":"2","note":""},{"food":"Avocado","qty":"1/2","note":""}]},{"slot":"Lunch","time":"14:00","items":[{"food":"Salmon or chicken thighs","qty":"150 g","note":""},{"food":"Green salad with olive oil","qty":"1 plate","note":""}]},{"slot":"Dinner","time":"20:00","items":[{"food":"Minced meat with zucchini","qty":"1 plate","note":""},{"food":"Full-fat cheese","qty":"30 g","note":""}]}]',
 '{"Carbs under 25 g a day","3 L water and some salt","Check-in with the doctor every week"}',
 '{"All sugar and fruit (except berries)","Bread, rice, potatoes","Beans and lentils"}', '{"Magnesium","Electrolytes"}', 90),
('DT_DM', 'Diabetic friendly', 'Diabetic', null, 'Steady carbohydrates spread over the day to keep blood sugar stable.', 30, 1500, 90, 160, 45, 2.5,
 '[{"slot":"Breakfast","time":"08:00","items":[{"food":"Foul with olive oil","qty":"4 tbsp","note":""},{"food":"Brown bread","qty":"1/2 loaf","note":""}]},{"slot":"Snack","time":"11:00","items":[{"food":"Guava or orange","qty":"1","note":""}]},{"slot":"Lunch","time":"14:00","items":[{"food":"Grilled fish","qty":"150 g","note":""},{"food":"Brown rice","qty":"4 tbsp","note":""},{"food":"Cooked vegetables","qty":"1 cup","note":""}]},{"slot":"Snack","time":"17:00","items":[{"food":"Light yoghurt","qty":"1 cup","note":""}]},{"slot":"Dinner","time":"20:00","items":[{"food":"White cheese","qty":"50 g","note":""},{"food":"Brown bread","qty":"1/4 loaf","note":""},{"food":"Salad","qty":"1 plate","note":""}]}]',
 '{"Same meal times every day","Check sugar before meals","Never skip breakfast"}',
 '{"Sugar, honey and molasses","White bread","Juices and fizzy drinks"}', '{}', 100),
('DT_HP', 'High protein', 'High protein', null, 'For muscle keeping during weight loss and after surgery.', 30, 1400, 120, 110, 45, 2.5,
 '[{"slot":"Breakfast","time":"08:00","items":[{"food":"Egg whites omelette","qty":"4 whites","note":""},{"food":"Cottage cheese","qty":"100 g","note":""}]},{"slot":"Snack","time":"11:00","items":[{"food":"Protein shake","qty":"1 scoop","note":""}]},{"slot":"Lunch","time":"14:00","items":[{"food":"Chicken breast","qty":"150 g","note":""},{"food":"Quinoa or rice","qty":"4 tbsp","note":""},{"food":"Vegetables","qty":"1 cup","note":""}]},{"slot":"Snack","time":"17:00","items":[{"food":"Greek yoghurt","qty":"1 cup","note":""}]},{"slot":"Dinner","time":"20:00","items":[{"food":"Tuna or grilled fish","qty":"120 g","note":""},{"food":"Salad","qty":"1 plate","note":""}]}]',
 '{"Protein at every meal","Strength exercise 3 times a week"}',
 '{"Fried food","Sugary snacks"}', '{}', 110)
on conflict (id) do nothing;

-- 0017: reception works the whole leads section (leads, lead operations, WhatsApp templates).
-- Leads were already writable by reception; this adds editing WhatsApp templates.

create or replace function can_write(tbl text) returns boolean language sql stable as $$
  select case
    when app_role() in ('admin','subadmin') then true
    when tbl in ('form_submissions') then app_role() in ('agent','supervisor','reception','marketing','forms')
    when tbl in ('leads','lead_events','lead_calls','booking_requests') then app_role() in ('agent','supervisor','reception','marketing')
    when tbl in ('wa_templates') then app_role() in ('supervisor','marketing','reception')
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


-- ======================= 0018_easy_booking_sheets.sql =======================
-- 0018: easy booking and the clinic's paper sheets.
--  * Clinic days: which day each branch works, the hours, and how many patients per hour.
--  * Visit kind on every booking (new, pre-op, post-op, post-op + labs, nutrition only, coach) and the arrival time,
--    so patients who come late go in after the ones already waiting.
--  * Two new stations on the patient's route: the doctor's assistant (questionnaire) and nutrition.
--  * A "Nutritionist" login role.
--  * The clinic's paper sheets as forms: intake, bariatric questionnaire, nutrition follow-up, lab follow-up.
--  * The clinic team (assistants, nutrition, coach) with their days.

-- ---------- nutritionist role ----------
alter table staff drop constraint if exists staff_role_check;
alter table staff add constraint staff_role_check check (role in
  ('admin','subadmin','doctor','drassist','nurse','nurseassist','reception','agent','supervisor','accountant','marketing','forms','lab','nutrition'));

-- every rule that lets the doctor's assistant work on clinical records now lets the nutritionist too
do $$ declare p record; q text; w text; begin
  for p in select * from pg_policies where schemaname = 'public' and (coalesce(qual, '') || coalesce(with_check, '')) like '%''drassist''::text%'
    and (coalesce(qual, '') || coalesce(with_check, '')) not like '%''nutrition''::text%' loop
    q := replace(p.qual, '''drassist''::text', '''drassist''::text, ''nutrition''::text');
    w := replace(p.with_check, '''drassist''::text', '''drassist''::text, ''nutrition''::text');
    execute format('drop policy %I on %I.%I', p.policyname, p.schemaname, p.tablename);
    execute format('create policy %I on %I.%I as %s for %s to %s%s%s', p.policyname, p.schemaname, p.tablename, p.permissive, p.cmd,
      array_to_string(p.roles, ', '), case when q is not null then ' using (' || q || ')' else '' end, case when w is not null then ' with check (' || w || ')' else '' end);
  end loop;
end $$;

create or replace function can_write(tbl text) returns boolean language sql stable as $$
  select case
    when app_role() in ('admin','subadmin') then true
    when tbl in ('form_submissions') then app_role() in ('agent','supervisor','reception','marketing','forms')
    when tbl in ('leads','lead_events','lead_calls','booking_requests') then app_role() in ('agent','supervisor','reception','marketing')
    when tbl in ('wa_templates') then app_role() in ('supervisor','marketing','reception')
    when tbl in ('appointments','appointment_events','waitlist','tasks','patients','attachments','packages','material_use','wa_log') then app_role() in ('reception','doctor','drassist','nurse','nurseassist','agent','supervisor','lab','nutrition')
    when tbl in ('materials') then app_role() in ('reception','nurse','accountant')
    when tbl in ('inbody','measurements') then app_role() in ('reception','doctor','drassist','nurse','nurseassist','lab','nutrition')
    when tbl in ('lab_results') then app_role() in ('doctor','drassist','nurse','lab')
    when tbl in ('prescriptions','preop_assessments','postop_visits','doctor_notes') then app_role() in ('doctor','drassist','nurse','nutrition')
    when tbl in ('clinic_forms') then app_role() in ('reception','doctor','drassist','nurse','lab','nutrition')
    when tbl in ('invoices','installments','payments','refunds','discounts','expenses','deposits','day_closings') then app_role() in ('reception','accountant')
    when tbl in ('settings') then app_role() in ('supervisor')
    when tbl in ('audit_log','notifications') then true
    else false end
$$;

-- ---------- route stations: doctor's assistant and nutrition ----------
alter table visit_steps drop constraint if exists visit_steps_station_check;
alter table visit_steps add constraint visit_steps_station_check check (station in ('lab','inbody','assistant','nutrition','nurse','doctor'));

-- ---------- bookings: visit kind and arrival time ----------
alter table appointments add column if not exists visit_kind text;
alter table appointments add column if not exists arrived_at timestamptz;

-- ---------- branches (added only if the clinic has none with these names yet) ----------
insert into branches (id, name, active, sort)
select 'BR_MOH', 'Mohandessin', true, 1 where not exists (select 1 from branches where name ilike '%mohand%' or name like '%مهندس%');
insert into branches (id, name, active, sort)
select 'BR_HEL', 'Masr El Gedida', true, 2 where not exists (select 1 from branches where name ilike '%gedida%' or name ilike '%heliopolis%' or name like '%الجديد%');

-- ---------- clinic days ----------
create table if not exists clinic_days (
  id text primary key,
  kind text not null check (kind in ('clinic','nutrition','coach','surgery')),
  branch_id text references branches(id) on delete cascade,
  weekday int not null check (weekday between 0 and 6),   -- 0 Sunday … 6 Saturday
  t_from time not null default '13:00',
  t_to time not null default '18:00',
  per_hour int not null default 8 check (per_hour between 1 and 30),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table clinic_days enable row level security;
drop policy if exists "staff read" on clinic_days;
create policy "staff read" on clinic_days for select to authenticated using (app_role() is not null);
drop policy if exists "admin write" on clinic_days;
create policy "admin write" on clinic_days for all to authenticated using (app_role() in ('admin','subadmin')) with check (app_role() in ('admin','subadmin'));
grant all on clinic_days to authenticated;

-- Dr. Ahmed (with the assistants and nutrition): Saturday Mohandessin, Sunday & Tuesday Masr El Gedida, 1–6 pm.
-- Nutrition only (after the follow-up year): Saturday Mohandessin, Wednesday & Thursday Masr El Gedida.
-- Coach: Sunday 11–3. Surgeries: Monday & Wednesday.
do $$ declare moh text; hel text; begin
  select id into moh from branches where name ilike '%mohand%' or name like '%مهندس%' order by id limit 1;
  select id into hel from branches where name ilike '%gedida%' or name ilike '%heliopolis%' or name like '%الجديد%' order by id limit 1;
  if not exists (select 1 from clinic_days) then
    insert into clinic_days (id, kind, branch_id, weekday, t_from, t_to, per_hour) values
      ('CD_C1', 'clinic', moh, 6, '13:00', '18:00', 8),
      ('CD_C2', 'clinic', hel, 0, '13:00', '18:00', 8),
      ('CD_C3', 'clinic', hel, 2, '13:00', '18:00', 8),
      ('CD_N1', 'nutrition', moh, 6, '13:00', '18:00', 8),
      ('CD_N2', 'nutrition', hel, 3, '13:00', '18:00', 8),
      ('CD_N3', 'nutrition', hel, 4, '13:00', '18:00', 8),
      ('CD_K1', 'coach', hel, 0, '11:00', '15:00', 6),
      ('CD_S1', 'surgery', null, 1, '08:00', '18:00', 4),
      ('CD_S2', 'surgery', null, 3, '08:00', '18:00', 4);
  end if;
end $$;

-- ---------- the clinic team: assistants, nutrition, coach ----------
alter table team_members drop constraint if exists team_members_role_check;
alter table team_members add constraint team_members_role_check check (role in ('Anaesthesia','Lab doctor','Assistant','Nurse','Nutrition','Coach'));
alter table team_members add column if not exists days text;
alter table team_members add column if not exists staff_id text references staff(id) on delete set null;
insert into team_members (id, name, role, fee, days) values
  ('TM_A_MS', 'Dr. Mahmoud Saeed', 'Assistant', 0, 'Same days as Dr. Ahmed'),
  ('TM_A_AQ', 'Dr. Amr Qenawy', 'Assistant', 0, 'Same days as Dr. Ahmed'),
  ('TM_A_MA', 'Dr. Mohamed Abdel Gawad', 'Assistant', 0, 'Same days as Dr. Ahmed'),
  ('TM_A_IG', 'Dr. Islam El Gendy', 'Assistant', 0, 'Same days as Dr. Ahmed'),
  ('TM_N_AS', 'Dr. Amira Samy', 'Nutrition', 0, 'Same days as Dr. Ahmed + nutrition days'),
  ('TM_N_MI', 'Dr. Mirna', 'Nutrition', 0, 'Same days as Dr. Ahmed + nutrition days'),
  ('TM_N_NA', 'Dr. Nagwa', 'Nutrition', 0, 'Same days as Dr. Ahmed + nutrition days'),
  ('TM_N_FA', 'Dr. Fatma', 'Nutrition', 0, 'Same days as Dr. Ahmed + nutrition days'),
  ('TM_K_AA', 'Captain Ahmed Atef', 'Coach', 0, 'Sunday 11:00–15:00')
on conflict (id) do nothing;

-- ---------- the clinic's sheets ----------
create table if not exists clinic_forms (
  id text primary key,
  patient_id text not null references patients(id) on delete cascade,
  appointment_id text references appointments(id) on delete set null,
  kind text not null check (kind in ('intake','questionnaire','nutrition','labs')),
  date date not null default current_date,
  timepoint text,               -- labs: first / 6m / 1y / after1y
  data jsonb not null default '{}',
  by_name text, staff_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists clinic_forms_patient on clinic_forms(patient_id, kind);
alter table clinic_forms enable row level security;
drop policy if exists "clinic read" on clinic_forms;
create policy "clinic read" on clinic_forms for select to authenticated using (app_role() is not null and app_role() <> 'forms');
drop policy if exists "clinic write" on clinic_forms;
create policy "clinic write" on clinic_forms for insert to authenticated with check (can_write('clinic_forms'));
drop policy if exists "clinic update" on clinic_forms;
create policy "clinic update" on clinic_forms for update to authenticated using (can_write('clinic_forms')) with check (can_write('clinic_forms'));
drop policy if exists "admin delete" on clinic_forms;
create policy "admin delete" on clinic_forms for delete to authenticated using (app_role() in ('admin','subadmin','doctor'));
grant all on clinic_forms to authenticated;


-- ======================= 0019_doctor_notes_to_team.sql =======================
-- 0019: comments addressed to part of the team (reception, assistant, nutrition, lab, doctor),
-- and who read them. Each part of the team presses "Got it" on its own; the writer sees who read it.
alter table patient_posts add column if not exists to_roles text[] not null default '{}';
alter table patient_posts add column if not exists seen_roles text[] not null default '{}';
alter table patient_posts add column if not exists seen_by text;
alter table patient_posts add column if not exists seen_at timestamptz;
create index if not exists patient_posts_to on patient_posts using gin (to_roles);
drop policy if exists "addressee marks seen" on patient_posts;
create policy "addressee marks seen" on patient_posts for update to authenticated
  using (app_role() = any(to_roles) or app_role() in ('admin','subadmin'))
  with check (app_role() = any(to_roles) or app_role() in ('admin','subadmin'));
-- doctor requests can say who should do them
alter table doctor_requests add column if not exists for_role text;


-- ===== 0020_desks_capsule_decision.sql =====
-- 0020 · Reception teams, the capsule, the patient's decision, surgery payment plans
-- Run after 0019 in Supabase › SQL Editor.

-- 1) Reception is split into teams (desks). A reception login with a desk sees only its own part:
--    consult  = consultations (new patients, pre-op, patients still deciding)
--    followup = follow-ups after surgery (books the next follow-up)
--    capsule  = the swallowable balloon capsule
--    no desk  = sees everything (head of reception)
alter table staff add column if not exists desk text;
alter table staff drop constraint if exists staff_desk_check;
alter table staff add constraint staff_desk_check check (desk is null or desk in ('consult','followup','capsule'));

-- 2) The patient's track (surgery or capsule) and their decision after the consultation.
--    A patient who came for a consultation and did not book a surgery has 3 months to decide.
alter table patients add column if not exists track text not null default 'surgery';
alter table patients drop constraint if exists patients_track_check;
alter table patients add constraint patients_track_check check (track in ('surgery','capsule'));
alter table patients add column if not exists decision text;          -- thinking | undecided | surgery | capsule | declined
alter table patients drop constraint if exists patients_decision_check;
alter table patients add constraint patients_decision_check check (decision is null or decision in ('thinking','undecided','surgery','capsule','declined'));
alter table patients add column if not exists decision_note text;
alter table patients add column if not exists decision_at timestamptz;
alter table patients add column if not exists decision_by text;

-- 3) The capsule as a service (change the price in Clinic settings › Prices).
insert into services (id, name, spec, price, type, session_count)
select 'pr_cap', 'Capsule (swallowable gastric balloon)', (select id from specialties where id = 'endo'), 35000, 'Visit', 1
where not exists (select 1 from services where id = 'pr_cap');

-- 4) Surgery payments: the deposit (default 5,000 EGP) and the plan, kept on the surgery.
alter table packages add column if not exists pay_plan text;          -- full | deposit_rest | deposit_half_rest
alter table packages add column if not exists deposit numeric(12,2);
insert into settings (key, value) values ('surgery_deposit', '5000'::jsonb) on conflict (key) do nothing;
-- the InBody scan is charged on arrival, like the consultation
alter table invoices add column if not exists fee_of text;             -- e.g. 'inbody:<appointment id>' so it is charged once
create unique index if not exists invoices_fee_of on invoices(fee_of) where fee_of is not null;
