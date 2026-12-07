-- 0013: each doctor has their own rooms and their own services
--  rooms.doctors    = doctors who use the room (empty = any doctor)
--  doctors.services = services the doctor does (empty = every service of the doctor's departments)
alter table rooms add column if not exists doctors text[] not null default '{}';
alter table doctors add column if not exists services text[] not null default '{}';
-- start from each room's usual doctor
update rooms set doctors = array[doctor_id] where doctor_id is not null and doctors = '{}' and type <> 'Surgery';
