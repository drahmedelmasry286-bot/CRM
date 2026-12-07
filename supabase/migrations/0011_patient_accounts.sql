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
