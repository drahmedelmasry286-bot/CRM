-- 0012: a patient can wait for one exact time that is already booked (in case it frees up)
alter table waitlist add column if not exists want_time text;
alter table waitlist add column if not exists branch_id text references branches(id) on delete set null;
