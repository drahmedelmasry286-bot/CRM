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
