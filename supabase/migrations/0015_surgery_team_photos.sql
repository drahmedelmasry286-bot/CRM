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
