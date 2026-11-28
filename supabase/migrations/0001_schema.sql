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
