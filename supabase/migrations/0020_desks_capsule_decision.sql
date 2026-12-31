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
