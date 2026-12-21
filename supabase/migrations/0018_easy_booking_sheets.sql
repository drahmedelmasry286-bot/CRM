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
