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
