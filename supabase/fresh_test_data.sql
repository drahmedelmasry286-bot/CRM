-- ================= FRESH TEST DATA =================
-- 1) Deletes ALL patients, leads, bookings, money and logs (the clinic setup stays:
--    doctors, services & prices, rooms, branches, hospitals, lab tests, medicines, payment methods, settings, templates).
-- 2) Keeps only Dr. Ahmed El Masry as a doctor and 8 test logins: Admin, 3 reception teams (consultations,
--    follow-ups, capsule), Dr. Ahmed, the assistant, the lab and nutrition.
-- 3) Adds 4 complete test patients (TP1–TP4, everything filled in) and 36 more (GP01–GP37) at every stage:
--    in the clinic today at each room, still deciding (thinking / not decided / 3 months passed), surgery booked
--    with and without the deposit, regular and irregular follow-ups, and the capsule from the first visit to its follow-ups.
--    Dates are relative to the day you run it (Cairo time).
--    Needs migrations up to 0020.
-- Run it in Supabase › SQL Editor. Run it again any time to start the test data over.

begin;
-- the clinic's today (Cairo time), so the test cases land on the right day
create or replace function pg_temp.td() returns date language sql stable as $$ select (now() at time zone 'Africa/Cairo')::date $$;

-- ---------- 1. wipe ----------
do $$ declare t text; begin
  -- empty every data table that exists (some only exist after later migrations)
  foreach t in array array['appointment_events','material_use','appointments','waitlist','tasks','payments','refunds','discounts','installments','packages','invoices',
    'inbody','measurements','lab_results','prescriptions','preop_assessments','postop_visits','doctor_notes','attachments','form_submissions','booking_requests',
    'lead_events','lead_calls','lead_callbacks','expenses','deposits','day_closings','wa_log','audit_log','notifications','action_state','doctor_delays','doctor_blocks','visit_steps','doctor_requests','patient_posts','surgery_followups','surgery_costs','patient_photos','diet_checkins','patient_diets'] loop
    if to_regclass('public.' || t) is not null then execute format('truncate table %I restart identity cascade', t); end if;
  end loop;
end $$;
update leads set patient_id = null;
delete from patients;
delete from leads;

update leads set patient_id = null;
delete from patients;
delete from leads;
create or replace function pg_temp.at(d date, t text) returns timestamptz language sql stable as $$ select (d + t::time) at time zone 'Africa/Cairo' $$;

-- ---------- 2. staff: 8 test logins ----------
insert into staff (id, name, role, email, phone, doctor_id, active, shift_from, shift_to)
select 'lb1', 'Dr. Lab', 'lab', 'lab@clinic.example', '01030014521', null, true, '09:00'::time, '17:00'::time
where exists (select 1 from pg_constraint where conname = 'staff_role_check' and pg_get_constraintdef(oid) like '%lab%')
on conflict (id) do nothing;
insert into staff (id, name, role, email, phone, doctor_id, active, shift_from, shift_to)
select 'nu1', 'Dr. Amira Samy', 'nutrition', 'nutrition@clinic.example', '01030014522', 'd1', true, '13:00'::time, '18:00'::time
where exists (select 1 from pg_constraint where conname = 'staff_role_check' and pg_get_constraintdef(oid) like '%nutrition%')
on conflict (id) do nothing;
insert into staff (id, name, role, email, phone, doctor_id, active, shift_from, shift_to) values
('r2', 'Follow-up desk', 'reception', 'followup@clinic.example', '01030014531', null, true, '12:00'::time, '19:00'::time),
('r3', 'Capsule desk', 'reception', 'capsule@clinic.example', '01030014532', null, true, '12:00'::time, '19:00'::time)
on conflict (id) do nothing;
update staff set active = (id in ('u1', 'r1', 'r2', 'r3', 'du1', 'da1', 'lb1', 'nu1'));
update staff set desk = 'consult', name = 'Consultations desk' where id = 'r1';
update staff set desk = 'followup', name = 'Follow-up desk', role = 'reception' where id = 'r2';
update staff set desk = 'capsule', name = 'Capsule desk', role = 'reception' where id = 'r3';
update staff set name = 'Dr. Mahmoud Saeed (assistant)', role = 'drassist', doctor_id = 'd1' where id = 'da1';
update staff set name = 'Clinic Admin', role = 'admin' where id = 'u1';
update staff set role = 'reception' where id = 'r1';
update staff set name = 'Dr. Ahmed El Masry', role = 'doctor', doctor_id = 'd1' where id = 'du1';

-- ---------- 3. only Dr. Ahmed El Masry ----------
update staff set doctor_id = null where doctor_id is distinct from 'd1' and doctor_id is not null;
update rooms set doctor_id = null where doctor_id is distinct from 'd1';
update rooms set doctors = '{}' where doctors is not null and doctors <> '{}';
do $$ begin
  delete from doctors where id <> 'd1';
exception when others then
  update doctors set active = false where id <> 'd1';
end $$;
update doctors set active = true, branches = '{}', schedule = '{"appt":{"days":{"0":[13,18],"1":[13,18],"2":[13,18],"3":[13,18],"4":[13,18],"5":null,"6":[13,18]},"slot":15},"surgery":{"days":{"1":[8,16],"3":[8,16]},"slot":120}}' where id = 'd1';
-- the placeholder branches are hidden once the real ones exist
update branches set active = false where id in ('BR1', 'BR2', 'BR3') and exists (select 1 from branches where id in ('BR_MOH', 'BR_HEL'));

-- ---------- 4. the 4 test patients ----------
-- TP1 Mohamed Adel · sleeve in 5 days      TP2 Rania Samir · bypass in 12 days
-- TP3 Ahmed Nabil · sleeve 40 days ago     TP4 Sherif Gamal · sleeve 176 days ago (6-month labs due)
insert into patients (id, file_no, name, phone, national_id, dob, gender, address, source, doctor_id, stage, medical, intake, questionnaire, created_at) values
('TP1', 'T-001', 'Mohamed Adel', '01011110008', '28703030100044', '1987-03-03', 'Male', 'Giza', 'Google search', 'd1', 'Pre-op',
  '{"height":"175","blood":"A-","allergies":"Penicillin","chronic":"Hypertension, on Concor 5 mg","pastSurgeries":"Appendectomy 2010"}',
  '{"age":"39","job":"Accountant","email":"mohamed.adel@example.com","height":"175","weight":"128","prevOps":"Yes","ops":[["Appendectomy","2010"]],"chronicYN":"Yes","chronic":"Hypertension, on Concor 5 mg","heard":["Google search"]}', '{}', pg_temp.td() - 32),
('TP2', 'T-002', 'Rania Samir', '01011110009', '29209090100055', '1992-09-09', 'Female', 'Sheikh Zayed', 'Instagram', 'd1', 'Pre-op',
  '{"height":"165","blood":"O-","allergies":"None","chronic":"Type 2 diabetes on Metformin","pastSurgeries":"C-section 2019"}',
  '{"age":"34","job":"Teacher","email":"rania.samir@example.com","height":"165","weight":"118","prevOps":"Yes","ops":[["C-section","2019"]],"chronicYN":"Yes","chronic":"Type 2 diabetes on Metformin 1000 mg twice daily","heard":["Instagram"]}', '{}', pg_temp.td() - 26),
('TP3', 'T-003', 'Ahmed Nabil', '01011110010', '28511110100066', '1985-11-11', 'Male', 'New Cairo', 'Friend', 'd1', 'Post-op',
  '{"height":"180","blood":"AB+","allergies":"None","chronic":"Sleep apnoea","pastSurgeries":"None"}',
  '{"age":"41","job":"Engineer","email":"ahmed.nabil@example.com","height":"180","weight":"134","prevOps":"No","chronicYN":"Yes","chronic":"Sleep apnoea, uses CPAP","heard":["Friend"]}', '{}', pg_temp.td() - 75),
('TP4', 'T-004', 'Sherif Gamal', '01011110014', '28408080100100', '1984-08-08', 'Male', 'October', 'Facebook', 'd1', 'Post-op',
  '{"height":"176","blood":"O+","allergies":"None","chronic":"None","pastSurgeries":"Gastric balloon 2022"}',
  '{"age":"42","job":"Sales manager","email":"sherif.gamal@example.com","height":"176","weight":"141","prevOps":"Yes","ops":[["Gastric balloon","2022"]],"chronicYN":"No","heard":["Facebook"]}', '{}', pg_temp.td() - 210);

-- ---------- 5. surgery team ----------
insert into team_members (id, name, role, fee) values
  ('TM_AN1', 'Dr. Hesham Fathy', 'Anaesthesia', 8000), ('TM_LB1', 'Dr. Lab', 'Lab doctor', 1500)
on conflict (id) do nothing;

-- ---------- 6. money: invoices, payments, the surgeries ----------
insert into invoices (id, patient_id, item, doctor_id, price, discount, discount_status, date) values
('TI1', 'TP1', 'Consultation', 'd1', 800, 0, 'None', pg_temp.td() - 30),
('TI2', 'TP1', 'Follow-up visit', 'd1', 400, 0, 'None', pg_temp.td() - 10),
('TI3', 'TP1', 'Sleeve gastrectomy', 'd1', 120000, 0, 'None', pg_temp.td() - 10),
('TI4', 'TP2', 'Consultation', 'd1', 800, 0, 'None', pg_temp.td() - 24),
('TI5', 'TP2', 'Gastric bypass (RYGB)', 'd1', 140000, 10000, 'Approved', pg_temp.td() - 8),
('TI6', 'TP3', 'Consultation', 'd1', 800, 0, 'None', pg_temp.td() - 72),
('TI7', 'TP3', 'Sleeve gastrectomy', 'd1', 120000, 0, 'None', pg_temp.td() - 50),
('TI8', 'TP3', 'Follow-up visit', 'd1', 400, 0, 'None', pg_temp.td() - 10),
('TI9', 'TP4', 'Consultation', 'd1', 800, 0, 'None', pg_temp.td() - 205),
('TI10', 'TP4', 'Sleeve gastrectomy', 'd1', 120000, 5000, 'Approved', pg_temp.td() - 190),
('TI11', 'TP4', 'Follow-up visit', 'd1', 400, 0, 'None', pg_temp.td() - 90);
insert into payments (id, patient_id, invoice_id, date, amount, method, ref, by_name) values
('TPY1', 'TP1', 'TI1', pg_temp.td() - 30, 800, 'Cash', 'R-1001', 'Reception'),
('TPY2', 'TP1', 'TI2', pg_temp.td() - 10, 400, 'Cash', 'R-1002', 'Reception'),
('TPY3', 'TP1', 'TI3', pg_temp.td() - 10, 40000, 'Bank transfer', 'TRX-5531', 'Reception'),
('TPY4', 'TP2', 'TI4', pg_temp.td() - 24, 800, 'Card', 'R-1003', 'Reception'),
('TPY5', 'TP2', 'TI5', pg_temp.td() - 8, 130000, 'Bank transfer', 'TRX-5602', 'Reception'),
('TPY6', 'TP3', 'TI6', pg_temp.td() - 72, 800, 'Cash', 'R-0951', 'Reception'),
('TPY7', 'TP3', 'TI7', pg_temp.td() - 50, 120000, 'Bank transfer', 'TRX-5120', 'Reception'),
('TPY8', 'TP3', 'TI8', pg_temp.td() - 10, 400, 'Cash', 'R-1010', 'Reception'),
('TPY9', 'TP4', 'TI9', pg_temp.td() - 205, 800, 'Cash', 'R-0611', 'Reception'),
('TPY10', 'TP4', 'TI10', pg_temp.td() - 190, 115000, 'Bank transfer', 'TRX-4410', 'Reception'),
('TPY11', 'TP4', 'TI11', pg_temp.td() - 90, 400, 'Card', 'R-0870', 'Reception');
insert into installments (invoice_id, k, due, amount, paid_part, paid_on) values
('TI3', 1, pg_temp.td() + 4, 40000, 0, null), ('TI3', 2, pg_temp.td() + 34, 40000, 0, null);
insert into discounts (id, patient_id, date, amount, reason, status, by_name, decided_by, decided_at) values
('TDS1', 'TP2', pg_temp.td() - 8, 10000, 'Teacher discount', 'Approved', 'Reception', 'Clinic Admin', now() - interval '8 days'),
('TDS2', 'TP4', pg_temp.td() - 190, 5000, 'Referred by a patient', 'Approved', 'Reception', 'Clinic Admin', now() - interval '190 days');
insert into packages (id, patient_id, service_id, type, spec, doctor_id, session_count, price, invoice_id, created, status, approval, checks, hospital_id, anaesthesia_id, lab_id, assistant_ids) values
('TK1', 'TP1', 'pr2', 'Surgery', 'bar', 'd1', 1, 120000, 'TI3', pg_temp.td() - 10, 'Active', 'Approved', '{"consent": true, "anesth": true, "hospital": true, "fasting": false}', 'H1', 'TM_AN1', 'TM_LB1', '{TM_A_MS,TM_A_AQ}'),
('TK2', 'TP2', 'pr3', 'Surgery', 'bar', 'd1', 1, 140000, 'TI5', pg_temp.td() - 8, 'Active', 'Approved', '{"consent": true, "anesth": false, "hospital": true, "fasting": false}', 'H2', 'TM_AN1', 'TM_LB1', '{TM_A_MA}'),
('TK3', 'TP3', 'pr2', 'Surgery', 'bar', 'd1', 1, 120000, 'TI7', pg_temp.td() - 50, 'Done', 'Approved', '{"consent": true, "anesth": true, "hospital": true, "fasting": true}', 'H1', 'TM_AN1', 'TM_LB1', '{TM_A_MS,TM_A_IG}'),
('TK4', 'TP4', 'pr2', 'Surgery', 'bar', 'd1', 1, 120000, 'TI10', pg_temp.td() - 190, 'Done', 'Approved', '{"consent": true, "anesth": true, "hospital": true, "fasting": true}', 'H1', 'TM_AN1', 'TM_LB1', '{TM_A_AQ}');
update packages set checklist_name = 'Pre-surgery checklist.pdf', checklist_by = 'Reception', checklist_at = now() - interval '40 days' where id in ('TK3', 'TK4');
insert into surgery_costs (id, package_id, party, item, amount, paid, paid_at, by_name) values
('TSC1', 'TK1', 'Hospital', 'Hospital 1', 30000, false, null, 'Accountant'),
('TSC2', 'TK1', 'Anaesthesia', 'Dr. Hesham Fathy', 8000, false, null, 'Accountant'),
('TSC3', 'TK3', 'Hospital', 'Hospital 1', 30000, true, pg_temp.td() - 38, 'Accountant'),
('TSC4', 'TK3', 'Anaesthesia', 'Dr. Hesham Fathy', 8000, true, pg_temp.td() - 38, 'Accountant'),
('TSC5', 'TK3', 'Lab doctor', 'Dr. Lab', 1500, true, pg_temp.td() - 38, 'Accountant'),
('TSC6', 'TK4', 'Hospital', 'Hospital 1', 28000, true, pg_temp.td() - 170, 'Accountant'),
('TSC7', 'TK4', 'Anaesthesia', 'Dr. Hesham Fathy', 8000, true, pg_temp.td() - 170, 'Accountant');

-- ---------- 7. bookings: past visits, surgeries, and today ----------
insert into appointments (id, date, time, doctor_id, spec, patient_id, name, phone, status, type, branch_id, service_id, hospital_id, package_id, visit_kind, arrived_at) values
-- TP1 Mohamed Adel
('TA1', pg_temp.td() - 30, '13:00', 'd1', 'bar', 'TP1', 'Mohamed Adel', '01011110008', 'Done', 'Consultation', 'BR_MOH', 'pr1', null, null, 'new', pg_temp.at(pg_temp.td() - 30, '12:50')),
('TA2', pg_temp.td() - 10, '14:00', 'd1', 'bar', 'TP1', 'Mohamed Adel', '01011110008', 'Done', 'Follow-up', 'BR_MOH', 'pr6', null, null, 'preop', pg_temp.at(pg_temp.td() - 10, '13:55')),
('TA3', pg_temp.td(), '13:15', 'd1', 'bar', 'TP1', 'Mohamed Adel', '01011110008', 'Arrived', 'Follow-up', 'BR_MOH', 'pr6', null, null, 'preop', pg_temp.at(pg_temp.td(), '13:05')),
('TA4', pg_temp.td() + 5, '09:00', 'd1', 'bar', 'TP1', 'Mohamed Adel', '01011110008', 'Booked', 'Surgery', null, 'pr2', 'H1', 'TK1', null, null),
-- TP2 Rania Samir
('TA5', pg_temp.td() - 24, '15:00', 'd1', 'bar', 'TP2', 'Rania Samir', '01011110009', 'Done', 'Consultation', 'BR_HEL', 'pr1', null, null, 'new', pg_temp.at(pg_temp.td() - 24, '14:40')),
('TA6', pg_temp.td(), '13:00', 'd1', 'bar', 'TP2', 'Rania Samir', '01011110009', 'Arrived', 'Follow-up', 'BR_MOH', 'pr6', null, null, 'preop', pg_temp.at(pg_temp.td(), '12:55')),
('TA7', pg_temp.td() + 12, '10:00', 'd1', 'bar', 'TP2', 'Rania Samir', '01011110009', 'Booked', 'Surgery', null, 'pr3', 'H2', 'TK2', null, null),
-- TP3 Ahmed Nabil
('TA8', pg_temp.td() - 72, '13:30', 'd1', 'bar', 'TP3', 'Ahmed Nabil', '01011110010', 'Done', 'Consultation', 'BR_HEL', 'pr1', null, null, 'new', pg_temp.at(pg_temp.td() - 72, '13:20')),
('TA9', pg_temp.td() - 50, '14:00', 'd1', 'bar', 'TP3', 'Ahmed Nabil', '01011110010', 'Done', 'Follow-up', 'BR_HEL', 'pr6', null, null, 'preop', pg_temp.at(pg_temp.td() - 50, '13:50')),
('TA10', pg_temp.td() - 40, '09:00', 'd1', 'bar', 'TP3', 'Ahmed Nabil', '01011110010', 'Done', 'Surgery', null, 'pr2', 'H1', 'TK3', null, null),
('TA11', pg_temp.td() - 10, '15:00', 'd1', 'bar', 'TP3', 'Ahmed Nabil', '01011110010', 'Done', 'Follow-up', 'BR_HEL', 'pr6', null, null, 'postop', pg_temp.at(pg_temp.td() - 10, '14:55')),
('TA12', pg_temp.td(), '14:00', 'd1', 'bar', 'TP3', 'Ahmed Nabil', '01011110010', 'Booked', 'Follow-up', 'BR_MOH', 'pr6', null, null, 'postop', null),
-- TP4 Sherif Gamal
('TA13', pg_temp.td() - 205, '13:00', 'd1', 'bar', 'TP4', 'Sherif Gamal', '01011110014', 'Done', 'Consultation', 'BR_MOH', 'pr1', null, null, 'new', pg_temp.at(pg_temp.td() - 205, '12:45')),
('TA14', pg_temp.td() - 176, '09:00', 'd1', 'bar', 'TP4', 'Sherif Gamal', '01011110014', 'Done', 'Surgery', null, 'pr2', 'H1', 'TK4', null, null),
('TA15', pg_temp.td() - 146, '14:00', 'd1', 'bar', 'TP4', 'Sherif Gamal', '01011110014', 'Done', 'Follow-up', 'BR_MOH', 'pr6', null, null, 'postop', pg_temp.at(pg_temp.td() - 146, '13:50')),
('TA16', pg_temp.td() - 90, '14:00', 'd1', 'bar', 'TP4', 'Sherif Gamal', '01011110014', 'Done', 'Follow-up', 'BR_MOH', 'pr6', null, null, 'postop', pg_temp.at(pg_temp.td() - 90, '14:10')),
('TA17', pg_temp.td(), '14:30', 'd1', 'bar', 'TP4', 'Sherif Gamal', '01011110014', 'Booked', 'Follow-up', 'BR_MOH', 'pr6', null, null, 'postop_labs', null);
update invoices set appointment_id = 'TA1' where id = 'TI1';
update invoices set appointment_id = 'TA2' where id = 'TI2';
update invoices set appointment_id = 'TA5' where id = 'TI4';
update invoices set appointment_id = 'TA8' where id = 'TI6';
update invoices set appointment_id = 'TA11' where id = 'TI8';
update invoices set appointment_id = 'TA13' where id = 'TI9';
update invoices set appointment_id = 'TA16' where id = 'TI11';
insert into appointment_events (appointment_id, t, text, by_name) select id, coalesce(arrived_at, pg_temp.at(date, '10:00')) - interval '7 days', 'Booked', 'Reception' from appointments;
insert into appointment_events (appointment_id, t, text, by_name) select id, arrived_at, 'Checked in', 'Reception' from appointments where arrived_at is not null;
insert into appointment_events (appointment_id, t, text, by_name) select id, arrived_at + interval '75 minutes', 'Visit finished', 'Dr. Ahmed El Masry' from appointments where status = 'Done' and arrived_at is not null;

-- today: Rania is in InBody now; Mohamed finished InBody and is back at reception to be sent on
insert into visit_steps (id, appointment_id, patient_id, date, station, seq, status, note, by_name, started_at, done_at) values
('TVS1', 'TA6', 'TP2', pg_temp.td(), 'inbody', 1, 'In', null, 'Dr. Mahmoud Saeed (assistant)', now() - interval '6 minutes', null),
('TVS2', 'TA3', 'TP1', pg_temp.td(), 'inbody', 1, 'Done', 'Weight 123.4 kg, fat 39%. Down 1.6 kg since last visit on the liver-shrinking diet.', 'Dr. Mahmoud Saeed (assistant)', now() - interval '25 minutes', now() - interval '12 minutes');
update appointment_events set text = 'Checked in · sent to InBody' where text = 'Checked in' and appointment_id in ('TA3', 'TA6');
insert into appointment_events (appointment_id, t, text, by_name) values ('TA3', now() - interval '12 minutes', 'InBody: done · Weight 123.4 kg', 'Dr. Mahmoud Saeed (assistant)');

-- ---------- 8. InBody, measurements ----------
insert into inbody (id, patient_id, date, weight, data, note) values
('TIB1', 'TP1', pg_temp.td() - 30, 128, '{"fat": 41, "muscle": 39}', 'First visit'),
('TIB2', 'TP1', pg_temp.td() - 10, 125, '{"fat": 40, "muscle": 39}', 'Pre-op diet week 1'),
('TIB3', 'TP1', pg_temp.td(), 123.4, '{"fat": 39, "muscle": 39}', 'Today'),
('TIB4', 'TP2', pg_temp.td() - 24, 118, '{"fat": 46, "muscle": 30}', 'First visit'),
('TIB5', 'TP3', pg_temp.td() - 72, 134, '{"fat": 44, "muscle": 40}', 'First visit'),
('TIB6', 'TP3', pg_temp.td() - 50, 132, '{"fat": 43, "muscle": 40}', 'Before surgery'),
('TIB7', 'TP3', pg_temp.td() - 25, 121, '{"fat": 41, "muscle": 38}', '2 weeks after surgery'),
('TIB8', 'TP3', pg_temp.td() - 10, 116, '{"fat": 40, "muscle": 37}', '1 month after surgery'),
('TIB9', 'TP4', pg_temp.td() - 205, 141, '{"fat": 45, "muscle": 41}', 'First visit'),
('TIB10', 'TP4', pg_temp.td() - 146, 124, '{"fat": 41, "muscle": 39}', '1 month after surgery'),
('TIB11', 'TP4', pg_temp.td() - 90, 112, '{"fat": 37, "muscle": 38}', '3 months after surgery'),
('TIB12', 'TP4', pg_temp.td() - 30, 104, '{"fat": 33, "muscle": 37}', '5 months after surgery');
insert into measurements (id, patient_id, date, by_name, v) values
('TMS1', 'TP3', pg_temp.td() - 50, 'Dr. Mahmoud Saeed (assistant)', '{"waist":"130","hips":"127","neck":"46"}'),
('TMS2', 'TP3', pg_temp.td() - 10, 'Dr. Mahmoud Saeed (assistant)', '{"waist":"118","hips":"119","neck":"43"}'),
('TMS3', 'TP4', pg_temp.td() - 205, 'Dr. Mahmoud Saeed (assistant)', '{"waist":"136","hips":"130","neck":"47"}'),
('TMS4', 'TP4', pg_temp.td() - 30, 'Dr. Mahmoud Saeed (assistant)', '{"waist":"104","hips":"108","neck":"40"}');

-- ---------- 9. the clinic sheets: intake, questionnaire, labs, nutrition ----------
insert into clinic_forms (id, patient_id, appointment_id, kind, date, timepoint, data, by_name, staff_id) select 'TCF_I' || substr(id, 3), id, null, 'intake', created_at, null, intake, 'Reception', 'r1' from patients;
insert into clinic_forms (id, patient_id, appointment_id, kind, date, timepoint, data, by_name, staff_id) values
('TCF_Q1', 'TP1', 'TA1', 'questionnaire', pg_temp.td() - 30, null, '{"marital":"Married","children":"2","occupation":"Accountant","habits":["Smoking"],"smokeIndex":"15/day × 12 years","weight":"128","height":"175","obeseSince":"Adolescence","knowsOthers":"Yes","othersOk":"Yes","prevSurgery":"No","balloon":"No","attempts":"Yes","attemptAge":"25","program":["Diet alone","Nutritionist program"],"supervised":"No","maxLoss":"16","active":"No","sweets":"Yes","fastFood":"Yes","soda":"Yes","meals":"Frequent (grazing)","quantity":"Large","breakfast":"Foul and bread","lunch":"Rice and meat","dinner":"Fast food","angina":"No","mi":"No","cardSurg":"No","htn":"Yes","arrhythmia":"No","chf":"No","cough":"No","asthma":"No","sob":"Yes","nightSob":"No","apnea":"Yes","gerd":"Yes","ulcer":"No","hpylori":"No","ibs":"No","bowel":"No","endoscopy":"No","hepatitis":"No","hiatus":"No","gallstones":"No","knee":"Yes","back":"Yes","functional":"Climbs 1 floor without resting","diabetes":"No","thyroid":"No","allergy":"Yes","allergyWhat":"Penicillin","surgeries":[["Appendectomy","2010","General","None"]],"meds":[["Concor","5 mg","Once daily","Hypertension"]],"interest":["Sleeve gastrectomy"],"why":"A friend did it and lost 40 kg","expectLoss":"45","minLoss":"25","goal":"85","media":"No","candidate":"Sleeve gastrectomy","interestLevel":"Very interested, wants to book","conclusion":"BMI 41.8 with hypertension, sleep apnoea and GERD. Fit for sleeve after endoscopy for the reflux.","forDoctor":"Please check the reflux: he may be better with a bypass. Wants surgery within 2 weeks."}', 'Dr. Mahmoud Saeed (assistant)', 'da1'),
('TCF_Q2', 'TP2', 'TA5', 'questionnaire', pg_temp.td() - 24, null, '{"marital":"Married","children":"1","occupation":"Teacher","habits":["None"],"weight":"118","height":"165","obeseSince":"Childhood","knowsOthers":"Yes","othersOk":"Yes","prevSurgery":"No","balloon":"No","attempts":"Yes","attemptAge":"20","program":["Diet + exercise","Medication / injections"],"supervised":"Yes","maxLoss":"12","active":"Yes","activity":"Walking 2 times a week","sweets":"Yes","fastFood":"No","soda":"No","meals":"3","quantity":"Medium","angina":"No","mi":"No","cardSurg":"No","htn":"No","arrhythmia":"No","chf":"No","cough":"No","asthma":"No","sob":"No","nightSob":"No","apnea":"No","gerd":"Yes","ulcer":"No","hpylori":"Yes","ibs":"No","bowel":"No","endoscopy":"Yes","hepatitis":"No","hiatus":"Yes","gallstones":"No","joints":"No","back":"No","knee":"Yes","functional":"Climbs 3 floors without resting","diabetes":"Yes","dmType":"Type 2","dmYear":"2021","oral":"Yes","oralDose":"Metformin 1000 mg twice daily","insulin":"No","thyroid":"No","allergy":"No","surgeries":[["C-section","2019","Spinal","None"]],"meds":[["Metformin","1000 mg","Twice daily","Diabetes"]],"interest":["Gastric bypass"],"why":"Diabetes and reflux","expectLoss":"40","minLoss":"25","goal":"70","media":"Yes","candidate":"Gastric bypass","interestLevel":"Very interested, wants to book","conclusion":"BMI 43.3, type 2 diabetes, GERD with hiatus hernia. Bypass is the better choice for the diabetes and reflux.","forDoctor":"H. pylori positive on the last endoscopy: treated?"}', 'Dr. Mahmoud Saeed (assistant)', 'da1'),
('TCF_Q3', 'TP3', 'TA8', 'questionnaire', pg_temp.td() - 72, null, '{"marital":"Married","children":"3","occupation":"Engineer","habits":["None"],"weight":"134","height":"180","obeseSince":"Adulthood","knowsOthers":"No","prevSurgery":"No","balloon":"No","attempts":"Yes","program":["Diet alone"],"supervised":"No","maxLoss":"10","active":"No","sweets":"No","fastFood":"Yes","soda":"Yes","meals":"2","quantity":"Large","htn":"No","apnea":"Yes","sob":"Yes","gerd":"No","knee":"Yes","functional":"Climbs 1 floor without resting","diabetes":"No","thyroid":"No","allergy":"No","interest":["Sleeve gastrectomy"],"expectLoss":"50","goal":"85","media":"Yes","candidate":"Sleeve gastrectomy","interestLevel":"Very interested, wants to book","conclusion":"BMI 41.4 with sleep apnoea on CPAP. Good candidate for sleeve.","forDoctor":"Needs anaesthesia review for the apnoea."}', 'Dr. Mahmoud Saeed (assistant)', 'da1'),
('TCF_Q4', 'TP4', 'TA13', 'questionnaire', pg_temp.td() - 205, null, '{"marital":"Married","children":"2","occupation":"Sales manager","habits":["Smoking"],"smokeIndex":"10/day × 15 years","weight":"141","height":"176","obeseSince":"Adolescence","knowsOthers":"Yes","othersOk":"Yes","prevSurgery":"No","balloon":"Yes","balloonDate":"2022-02-01","balloonOut":"2022-08-01","balloonBefore":"138","balloonAfter":"122","balloonComp":"None","attempts":"Yes","program":["Nutritionist program"],"maxLoss":"16","active":"No","sweets":"Yes","fastFood":"Yes","soda":"Yes","meals":"Frequent (grazing)","quantity":"Large","htn":"No","apnea":"No","gerd":"No","back":"Yes","functional":"Climbs 1 floor without resting","diabetes":"No","thyroid":"No","allergy":"No","interest":["Sleeve gastrectomy"],"expectLoss":"55","goal":"86","media":"No","candidate":"Sleeve gastrectomy","interestLevel":"Very interested, wants to book","conclusion":"BMI 45.5, regained after the balloon. Sleeve recommended; must stop smoking 4 weeks before.","forDoctor":"Smoker: explained the risk, he agreed to stop."}', 'Dr. Mahmoud Saeed (assistant)', 'da1');
insert into clinic_forms (id, patient_id, appointment_id, kind, date, timepoint, data, by_name, staff_id) values
('TCF_L1', 'TP1', 'TA1', 'labs', pg_temp.td() - 30, 'first', '{"v":{"hgb":"14.2","iron":"70","ferritin":"90","ca":"9.3","vitd":"17","b12":"320","albumin":"4.3","alt":"61","ast":"44","creat":"1.0","urea":"30","hba1c":"6.2","tsh":"2.4","chol":"228","ldl":"148"},"comment":"Fatty liver (ALT high): liver-shrinking diet 2 weeks. Vit D 50,000 IU weekly."}', 'Dr. Lab', 'lb1'),
('TCF_L2', 'TP2', 'TA5', 'labs', pg_temp.td() - 24, 'first', '{"v":{"hgb":"11.4","iron":"45","ferritin":"14","ca":"9.0","vitd":"21","b12":"260","albumin":"4.0","alt":"35","ast":"28","creat":"0.8","urea":"26","hba1c":"7.6","tsh":"3.1","chol":"210","ldl":"130"},"comment":"Iron deficiency: iron infusion before surgery. HbA1c 7.6: diabetes control needed."}', 'Dr. Lab', 'lb1'),
('TCF_L3', 'TP3', 'TA8', 'labs', pg_temp.td() - 72, 'first', '{"v":{"hgb":"15.1","iron":"90","ferritin":"150","ca":"9.6","vitd":"24","b12":"410","albumin":"4.5","alt":"48","ast":"36","creat":"1.1","urea":"34","hba1c":"5.8","tsh":"1.8","chol":"240","ldl":"160"},"comment":"Vit D low: replacement. Cholesterol high: recheck after surgery."}', 'Dr. Lab', 'lb1'),
('TCF_L4', 'TP4', 'TA13', 'labs', pg_temp.td() - 205, 'first', '{"v":{"hgb":"14.8","iron":"85","ferritin":"120","ca":"9.4","pth":"55","vitd":"19","mg":"2.0","zinc":"80","b12":"350","albumin":"4.4","alt":"40","ast":"30","creat":"1.0","urea":"31","hba1c":"5.9","tsh":"2.2","chol":"215","ldl":"135"},"comment":"Vit D low: 50,000 IU weekly for 8 weeks."}', 'Dr. Lab', 'lb1');
insert into clinic_forms (id, patient_id, appointment_id, kind, date, timepoint, data, by_name, staff_id) values
('TCF_N1', 'TP3', null, 'nutrition', pg_temp.td() - 25, null, '{"weight":"121","lost":"11","weeks":"2","complaint":"Feels full quickly","git":["Nausea"],"intolerance":["Milk"],"water":"1 – 1.5 L","protein":"45","whey":"Daily","cNutrition":"Good","cVitamins":"Good","cActivity":"Fair","deficiency":["None"],"hormonal":"No","depression":"No","badHabits":["Drinking with meals"],"planGiven":"Pureed","attention":"Separate water from meals by 30 minutes","comment":"Lactose-free milk for the shakes"}', 'Dr. Amira Samy', 'nu1'),
('TCF_N2', 'TP3', 'TA11', 'nutrition', pg_temp.td() - 10, null, '{"weight":"116","lost":"16","weeks":"4","complaint":"Constipation","git":["Constipation"],"intolerance":["Milk"],"water":"1.5 – 2 L","protein":"60","whey":"Daily","cNutrition":"Good","cVitamins":"Fair","cActivity":"Fair","deficiency":["None"],"hormonal":"No","depression":"No","badHabits":["Skipping meals"],"planGiven":"Soft","attention":"Do not skip lunch. Walk 30 minutes daily","comment":"Move to soft food stage"}', 'Dr. Amira Samy', 'nu1'),
('TCF_N3', 'TP4', 'TA15', 'nutrition', pg_temp.td() - 146, null, '{"weight":"124","lost":"17","weeks":"4","git":["Nausea","Constipation"],"water":"1 – 1.5 L","protein":"50","whey":"Daily","cNutrition":"Good","cVitamins":"Good","cActivity":"Poor","deficiency":["None"],"badHabits":["Drinking with meals"],"planGiven":"Soft","comment":"Start walking 20 minutes a day"}', 'Dr. Amira Samy', 'nu1'),
('TCF_N4', 'TP4', 'TA16', 'nutrition', pg_temp.td() - 90, null, '{"weight":"112","lost":"12","weeks":"8","complaint":"Hair loss","git":["None"],"water":"1.5 – 2 L","protein":"55","whey":"Sometimes","cNutrition":"Fair","cVitamins":"Poor","cActivity":"Fair","deficiency":["Protein","Zinc"],"defSymptoms":"Hair loss","hormonal":"No","depression":"No","badHabits":["Grazing","Sweets"],"planGiven":"Regular (post-op)","meds":"Zinc 50 mg daily for 3 months","attention":"Protein first in every meal, whey daily","comment":"Hair loss from low protein: back on daily whey"}', 'Dr. Amira Samy', 'nu1'),
('TCF_N5', 'TP4', null, 'nutrition', pg_temp.td() - 30, null, '{"weight":"104","lost":"8","weeks":"8","git":["None"],"water":"More than 2 L","protein":"75","whey":"Daily","cNutrition":"Good","cVitamins":"Good","cActivity":"Good","deficiency":["None"],"hormonal":"No","depression":"No","badHabits":["None"],"planGiven":"Weight-loss plan","comment":"Hair loss stopped. Going to the gym 3 times a week"}', 'Dr. Amira Samy', 'nu1');

-- ---------- 10. surgery follow-ups ----------
insert into surgery_followups (id, package_id, patient_id, date, stage, weight, status, note, next_date, by_name) values
('TSF1', 'TK3', 'TP3', pg_temp.td() - 39, 'Day 1', 129, 'Good', 'Stable, walking, clear fluids started.', pg_temp.td() - 33, 'Dr. Ahmed El Masry'),
('TSF2', 'TK3', 'TP3', pg_temp.td() - 33, 'Week 1', 125, 'Good', 'Wound clean. Full liquids.', pg_temp.td() - 10, 'Dr. Ahmed El Masry'),
('TSF3', 'TK3', 'TP3', pg_temp.td() - 10, 'Month 1', 116, 'Good', 'Lost 16 kg. Soft food from today.', pg_temp.td() + 50, 'Dr. Ahmed El Masry'),
('TSF4', 'TK4', 'TP4', pg_temp.td() - 175, 'Day 1', 138, 'Good', 'Stable.', pg_temp.td() - 169, 'Dr. Ahmed El Masry'),
('TSF5', 'TK4', 'TP4', pg_temp.td() - 146, 'Month 1', 124, 'Good', 'Lost 17 kg.', pg_temp.td() - 90, 'Dr. Ahmed El Masry'),
('TSF6', 'TK4', 'TP4', pg_temp.td() - 90, 'Month 3', 112, 'Watch', 'Hair loss: protein and zinc.', pg_temp.td() - 30, 'Dr. Ahmed El Masry'),
('TSF7', 'TK4', 'TP4', pg_temp.td() - 30, 'Month 5', 104, 'Good', 'Doing very well. 6-month labs next visit.', pg_temp.td(), 'Dr. Ahmed El Masry');

-- ---------- 11. treatment: prescriptions, doctor notes, pre-op, post-op ----------
insert into prescriptions (id, patient_id, date, by_name, status, lines) values
('TRX1', 'TP1', pg_temp.td() - 30, 'Dr. Ahmed El Masry', 'Active', '[{"name":"Omeprazole 40 mg","dose":"1 capsule","freq":"Once daily before breakfast","dur":"1 month","note":""},{"name":"Vitamin D 50,000 IU","dose":"1 capsule","freq":"Once a week","dur":"8 weeks","note":""}]'),
('TRX2', 'TP2', pg_temp.td() - 24, 'Dr. Ahmed El Masry', 'Active', '[{"name":"Iron sucrose infusion","dose":"200 mg","freq":"Twice a week","dur":"2 weeks","note":"In the clinic"},{"name":"Metformin 1000 mg","dose":"1 tablet","freq":"Twice daily","dur":"Ongoing","note":"Stop the day of surgery"}]'),
('TRX3', 'TP3', pg_temp.td() - 40, 'Dr. Ahmed El Masry', 'Active', '[{"name":"Omeprazole 40 mg","dose":"1 capsule","freq":"Once daily before breakfast","dur":"3 months","note":""},{"name":"Bariatric multivitamin","dose":"1 tablet","freq":"Once daily","dur":"Lifelong","note":""},{"name":"Calcium citrate + D3","dose":"1 tablet","freq":"Twice daily","dur":"Lifelong","note":""}]'),
('TRX4', 'TP4', pg_temp.td() - 90, 'Dr. Ahmed El Masry', 'Active', '[{"name":"Bariatric multivitamin","dose":"1 tablet","freq":"Once daily","dur":"Lifelong","note":""},{"name":"Zinc 50 mg","dose":"1 tablet","freq":"Once daily","dur":"3 months","note":"For the hair loss"}]');
insert into doctor_notes (id, patient_id, t, by_name, context, text) values
('TN1', 'TP1', now() - interval '30 days', 'Dr. Ahmed El Masry', 'Note', 'Sleeve agreed. Endoscopy first for the reflux; liver-shrinking diet 2 weeks.'),
('TN2', 'TP2', now() - interval '24 days', 'Dr. Ahmed El Masry', 'Note', 'Bypass for diabetes and reflux. Iron infusion and HbA1c below 7.5 before surgery.'),
('TN3', 'TP3', now() - interval '10 days', 'Dr. Ahmed El Masry', 'Note', 'Healing well. Soft diet, walk 30 minutes a day.'),
('TN4', 'TP4', now() - interval '30 days', 'Dr. Ahmed El Masry', 'Note', 'Excellent progress. 6-month labs next visit.');
insert into preop_assessments (id, patient_id, date, by_name, signed_by, signed_at, data) values
('TPQ1', 'TP1', pg_temp.td() - 10, 'Dr. Ahmed El Masry', 'Dr. Ahmed El Masry', now() - interval '10 days', '{"weight":"125","height":"175","interest":"Sleeve gastrectomy","prevSurg":"No","balloon":"No","diabetes":"No","hypertension":"Yes","sleepApnea":"Yes","reflux":"Yes","smoker":"Yes","psych":"Done · fit","candidate":"Yes","conclusion":"Fit for sleeve after endoscopy","done":true}'),
('TPQ2', 'TP2', pg_temp.td() - 8, 'Dr. Ahmed El Masry', null, null, '{"weight":"118","height":"165","interest":"Gastric bypass (RYGB)","diabetes":"Type 2","reflux":"Yes","smoker":"No","psych":"Needed","candidate":"Not yet","conclusion":"Bypass once HbA1c is under control","done":true}');
insert into postop_visits (id, patient_id, date, kind, by_name, data) values
('TPO1', 'TP3', pg_temp.td() - 10, 'Surgeon', 'Dr. Ahmed El Masry', '{"visitNo":"2","weight":"116","nausea":"None","reflux":"None","hair":"None","water":"1.5","diet":"Soft","exercise":"Walking","whey":"Daily","vitamins":"Regular","satisfied":"Yes","patientIs":"Doing well, tolerating soft diet"}'),
('TPO2', 'TP4', pg_temp.td() - 90, 'Surgeon', 'Dr. Ahmed El Masry', '{"visitNo":"3","weight":"112","nausea":"None","reflux":"Few episodes, accepted","hair":"Marked","water":"1.5","diet":"Regular","exercise":"Walking","whey":"Sometimes","vitamins":"Irregular","satisfied":"Yes","patientIs":"Hair loss, low protein"}');

-- ---------- 12. diet plans ----------
insert into patient_diets (id, patient_id, template_id, name, kind, phase, start_date, end_date, status, plan, notes, by_name)
select v.id, v.pid, t.id, t.name, t.kind, t.phase, v.st, case when t.duration_days is null then null else v.st + t.duration_days - 1 end, v.status,
  jsonb_build_object('description', t.description, 'duration_days', t.duration_days, 'calories', t.calories, 'protein_g', t.protein_g, 'carbs_g', t.carbs_g, 'fat_g', t.fat_g, 'water_l', t.water_l, 'meals', t.meals, 'rules', to_jsonb(t.rules), 'avoid', to_jsonb(t.avoid), 'supplements', to_jsonb(t.supplements)),
  v.note, v.by_name
from (values
  ('TPD1', 'TP1', 'DT_PRE', pg_temp.td() - 10, 'Active', 'Two weeks before the surgery', 'Dr. Amira Samy'),
  ('TPD2', 'TP2', 'DT_DM', pg_temp.td() - 24, 'Active', 'Until HbA1c is under 7.5', 'Dr. Amira Samy'),
  ('TPD3', 'TP3', 'DT_S3', pg_temp.td() - 25, 'Done', null, 'Dr. Amira Samy'),
  ('TPD4', 'TP3', 'DT_S4', pg_temp.td() - 10, 'Active', 'Lactose intolerant: lactose-free milk', 'Dr. Amira Samy'),
  ('TPD5', 'TP4', 'DT_S5', pg_temp.td() - 90, 'Done', null, 'Dr. Amira Samy'),
  ('TPD6', 'TP4', 'DT_HP', pg_temp.td() - 30, 'Active', 'Gym 3 times a week', 'Dr. Amira Samy')
) as v(id, pid, tid, st, status, note, by_name) join diet_templates t on t.id = v.tid;
insert into diet_checkins (id, patient_diet_id, patient_id, date, weight, adherence, note, by_name) values
('TDC1', 'TPD1', 'TP1', pg_temp.td(), 123.4, 4, 'Lost 1.6 kg on the liver diet', 'Dr. Amira Samy'),
('TDC2', 'TPD4', 'TP3', pg_temp.td() - 10, 116, 4, 'Tolerating soft food', 'Dr. Amira Samy'),
('TDC3', 'TPD6', 'TP4', pg_temp.td() - 30, 104, 5, 'Very committed', 'Dr. Amira Samy');

-- ---------- 13. requests, comments, tasks ----------
insert into doctor_requests (id, patient_id, appointment_id, doctor_id, items, other, note, status, by_name, created_at, for_role) values
('TDR1', 'TP1', 'TA2', 'd1', '{Endoscopy}', null, 'Before the surgery, for the reflux', 'Open', 'Dr. Ahmed El Masry', now() - interval '10 days', 'reception'),
('TDR2', 'TP2', 'TA5', 'd1', '{Labs}', null, 'Repeat HbA1c and iron in 3 weeks', 'Open', 'Dr. Ahmed El Masry', now() - interval '24 days', 'lab'),
('TDR3', 'TP4', 'TA16', 'd1', '{Labs}', null, '6-month labs at the next visit', 'Open', 'Dr. Ahmed El Masry', now() - interval '90 days', 'lab');
insert into patient_posts (id, patient_id, text, context, by_name, by_role, staff_id, created_at, to_roles, seen_roles) values
('TPP1', 'TP1', 'Motivated, wants the surgery before Ramadan. Asked about paying in instalments.', 'Comment', 'Reception', 'reception', 'r1', now() - interval '30 days', '{}', '{}'),
('TPP2', 'TP1', 'Endoscopy done outside: mild oesophagitis, no hiatus hernia. Sleeve is fine.', 'Comment', 'Dr. Ahmed El Masry', 'doctor', 'du1', now() - interval '4 days', '{}', '{}'),
('TPP3', 'TP1', 'Asked for: Follow-up visit' || chr(10) || 'Book the pre-op anaesthesia review before Friday', 'Note to Reception', 'Dr. Ahmed El Masry', 'doctor', 'du1', now() - interval '2 hours', '{reception}', '{}'),
('TPP4', 'TP2', 'Iron infusion 1 of 4 given today. No reaction.', 'InBody station', 'Dr. Mahmoud Saeed (assistant)', 'drassist', 'da1', now() - interval '20 days', '{}', '{}'),
('TPP5', 'TP2', 'Please make her a diabetic diet she can follow at school.', 'Note to Nutrition', 'Dr. Ahmed El Masry', 'doctor', 'du1', now() - interval '24 days', '{nutrition}', '{nutrition}'),
('TPP6', 'TP3', 'Lost 18 kg since surgery. Very happy.', 'Comment', 'Dr. Amira Samy', 'nutrition', 'nu1', now() - interval '10 days', '{}', '{}'),
('TPP7', 'TP4', '6-month labs today: fasting from midnight. Remind him the day before.', 'Note to Reception, Lab', 'Dr. Ahmed El Masry', 'doctor', 'du1', now() - interval '1 day', '{reception,lab}', '{}');
insert into tasks (id, patient_id, type, due, status, owner_id, note) values
('TT1', 'TP1', 'Confirm the surgery with the hospital', pg_temp.td(), 'open', 'r1', 'Hospital 1, 9:00'),
('TT2', 'TP2', 'Call about the iron infusion', pg_temp.td() + 1, 'open', 'r1', 'Session 3 of 4'),
('TT3', 'TP3', 'WhatsApp check-in', pg_temp.td() - 1, 'open', 'r1', '6-week post-op check'),
('TT4', 'TP4', 'Remind about fasting labs', pg_temp.td() - 1, 'done', 'r1', 'Sent on WhatsApp');

-- ---------- 14. expenses ----------
insert into expenses (id, date, type, amount, description, by_name) values
('TE1', pg_temp.td(), 'Supplies', 1200, 'Gloves and gauze', 'Reception');

-- ---------- 15. many more test patients: every stage of all three teams ----------
-- Consultations: GP01–GP20 · Follow-ups after surgery: GP21–GP29 · Capsule: GP31–GP37
insert into patients (id, file_no, name, phone, national_id, dob, gender, address, source, doctor_id, stage, medical, intake, questionnaire, created_at, track, decision, decision_note) values
('GP01', 'G-01', 'Nour El Sayed', '01022220001', null, '1997-05-05', 'Female', 'Cairo', 'Instagram', 'd1', 'Consultation', '{"height": "168", "allergies": "None", "chronic": "None"}', '{"age": "29", "heard": ["Instagram"], "weight": "112"}', '{}', pg_temp.td() - 1, 'surgery', null, null),
('GP02', 'G-02', 'Hany Mostafa', '01022220002', null, '1982-05-05', 'Male', 'Cairo', 'Google search', 'd1', 'Consultation', '{"height": "168", "allergies": "None", "chronic": "None"}', '{"age": "44", "heard": ["Google search"], "weight": "138"}', '{}', pg_temp.td() - 2, 'surgery', null, null),
('GP03', 'G-03', 'Salma Farouk', '01022220003', null, '1993-05-05', 'Female', 'Cairo', 'Friend', 'd1', 'Consultation', '{"height": "168", "allergies": "None", "chronic": "None"}', '{"age": "33", "heard": ["Friend"], "weight": "105"}', '{}', pg_temp.td() - 3, 'surgery', null, null),
('GP04', 'G-04', 'Karim Lotfy', '01022220004', null, '1988-05-05', 'Male', 'Cairo', 'Facebook', 'd1', 'Consultation', '{"height": "168", "allergies": "None", "chronic": "Diabetes on Metformin"}', '{"age": "38", "heard": ["Facebook"], "weight": "131"}', '{}', pg_temp.td() - 4, 'surgery', null, null),
('GP05', 'G-05', 'Dina Ashraf', '01022220005', null, '1985-05-05', 'Female', 'Cairo', 'TikTok', 'd1', 'Consultation', '{"height": "168", "allergies": "None", "chronic": "None"}', '{"age": "41", "heard": ["TikTok"], "weight": "99"}', '{}', pg_temp.td() - 6, 'surgery', null, null),
('GP06', 'G-06', 'Tamer Hosny Ali', '01022220006', null, '1990-05-05', 'Male', 'Cairo', 'Call', 'd1', 'Consultation', '{"height": "168", "allergies": "None", "chronic": "None"}', '{"age": "36", "heard": ["Call"], "weight": "127"}', '{}', pg_temp.td() - 5, 'surgery', null, null),
('GP07', 'G-07', 'Marwa Gamal', '01022220007', null, '1995-05-05', 'Female', 'Cairo', 'Instagram', 'd1', 'Consultation', '{"height": "168", "allergies": "None", "chronic": "None"}', '{"age": "31", "heard": ["Instagram"], "weight": "108"}', '{}', pg_temp.td() - 7, 'surgery', null, null),
('GP08', 'G-08', 'Omar Shawky', '01022220008', null, '1979-05-05', 'Male', 'Cairo', 'Other doctor', 'd1', 'Consultation', '{"height": "168", "allergies": "None", "chronic": "None"}', '{"age": "47", "heard": ["Other doctor"], "weight": "144"}', '{}', pg_temp.td() - 8, 'surgery', null, null),
('GP09', 'G-09', 'Heba Ragab', '01022220009', null, '1991-05-05', 'Female', 'Cairo', 'Facebook', 'd1', 'Consultation', '{"height": "168", "allergies": "None", "chronic": "None"}', '{"age": "35", "heard": ["Facebook"], "weight": "103"}', '{}', pg_temp.td() - 9, 'surgery', null, null),
('GP10', 'G-10', 'Ali Hamdy', '01022220010', null, '1987-05-05', 'Male', 'Cairo', 'Google search', 'd1', 'Consultation', '{"height": "168", "allergies": "None", "chronic": "None"}', '{"age": "39", "heard": ["Google search"], "weight": "129"}', '{}', pg_temp.td() - 12, 'surgery', 'thinking', 'Will decide after talking to his wife. Call next week.'),
('GP11', 'G-11', 'Yasmin Adel', '01022220011', null, '1999-05-05', 'Female', 'Cairo', 'TikTok', 'd1', 'Consultation', '{"height": "168", "allergies": "None", "chronic": "None"}', '{"age": "27", "heard": ["TikTok"], "weight": "97"}', '{}', pg_temp.td() - 42, 'surgery', 'undecided', null),
('GP12', 'G-12', 'Mahmoud Fathy', '01022220012', null, '1974-05-05', 'Male', 'Cairo', 'Friend', 'd1', 'Consultation', '{"height": "168", "allergies": "None", "chronic": "Hypertension"}', '{"age": "52", "heard": ["Friend"], "weight": "150"}', '{}', pg_temp.td() - 87, 'surgery', 'thinking', 'Waiting for his bonus in the new year.'),
('GP13', 'G-13', 'Rasha Kamal', '01022220013', null, '1981-05-05', 'Female', 'Cairo', 'Facebook', 'd1', 'Consultation', '{"height": "168", "allergies": "None", "chronic": "None"}', '{"age": "45", "heard": ["Facebook"], "weight": "110"}', '{}', pg_temp.td() - 102, 'surgery', 'undecided', null),
('GP14', 'G-14', 'Sameh Nagy', '01022220014', null, '1992-05-05', 'Male', 'Cairo', 'Instagram', 'd1', 'Consultation', '{"height": "168", "allergies": "None", "chronic": "None"}', '{"age": "34", "heard": ["Instagram"], "weight": "118"}', '{}', pg_temp.td() - 62, 'surgery', 'declined', 'Prefers to try diet with the nutritionist first.'),
('GP15', 'G-15', 'Mona Abdallah', '01022220015', null, '1989-05-05', 'Female', 'Cairo', 'Google search', 'd1', 'Consultation', '{"height": "168", "allergies": "None", "chronic": "None"}', '{"age": "37", "heard": ["Google search"], "weight": "114"}', '{}', pg_temp.td() - 22, 'surgery', null, null),
('GP16', 'G-16', 'Islam Reda', '01022220016', null, '1984-05-05', 'Male', 'Cairo', 'Friend', 'd1', 'Consultation', '{"height": "168", "allergies": "None", "chronic": "Diabetes on insulin"}', '{"age": "42", "heard": ["Friend"], "weight": "136"}', '{}', pg_temp.td() - 32, 'surgery', null, null),
('GP17', 'G-17', 'Ghada Selim', '01022220017', null, '1986-05-05', 'Female', 'Cairo', 'Instagram', 'd1', 'Consultation', '{"height": "168", "allergies": "None", "chronic": "None"}', '{"age": "40", "heard": ["Instagram"], "weight": "101"}', '{}', pg_temp.td() - 27, 'surgery', null, null),
('GP18', 'G-18', 'Waleed Saad', '01022220018', null, '1996-05-05', 'Male', 'Cairo', 'Call', 'd1', 'Consultation', '{"height": "168", "allergies": "None", "chronic": "None"}', '{"age": "30", "heard": ["Call"], "weight": "124"}', '{}', pg_temp.td() - 16, 'surgery', 'undecided', null),
('GP19', 'G-19', 'Aya Hassan', '01022220019', null, '2000-05-05', 'Female', 'Cairo', 'Instagram', 'd1', 'Consultation', '{"height": "168", "allergies": "None", "chronic": "None"}', '{"age": "26", "heard": ["Instagram"], "weight": "95"}', '{}', pg_temp.td() - 1, 'surgery', null, null),
('GP20', 'G-20', 'Khaled Mansour', '01022220020', null, '1977-05-05', 'Male', 'Cairo', 'Google search', 'd1', 'Consultation', '{"height": "168", "allergies": "None", "chronic": "None"}', '{"age": "49", "heard": ["Google search"], "weight": "141"}', '{}', pg_temp.td() - 2, 'surgery', null, null),
('GP21', 'G-21', 'Eman Fouad', '01022220021', null, '1988-05-05', 'Female', 'Cairo', 'Facebook', 'd1', 'Consultation', '{"height": "168", "allergies": "None", "chronic": "None"}', '{"age": "38", "heard": ["Facebook"], "weight": "118"}', '{}', pg_temp.td() - 40, 'surgery', null, null),
('GP22', 'G-22', 'Ahmed Samir', '01022220022', null, '1985-05-05', 'Male', 'Cairo', 'Facebook', 'd1', 'Consultation', '{"height": "168", "allergies": "None", "chronic": "None"}', '{"age": "41", "heard": ["Facebook"], "weight": "133"}', '{}', pg_temp.td() - 70, 'surgery', null, null),
('GP23', 'G-23', 'Nadia Helmy', '01022220023', null, '1980-05-05', 'Female', 'Cairo', 'Facebook', 'd1', 'Consultation', '{"height": "168", "allergies": "None", "chronic": "None"}', '{"age": "46", "heard": ["Facebook"], "weight": "112"}', '{}', pg_temp.td() - 130, 'surgery', null, null),
('GP24', 'G-24', 'Tarek Zaki', '01022220024', null, '1989-05-05', 'Male', 'Cairo', 'Facebook', 'd1', 'Consultation', '{"height": "168", "allergies": "None", "chronic": "None"}', '{"age": "37", "heard": ["Facebook"], "weight": "139"}', '{}', pg_temp.td() - 220, 'surgery', null, null),
('GP25', 'G-25', 'Samar Lotfi', '01022220025', null, '1983-05-05', 'Female', 'Cairo', 'Facebook', 'd1', 'Consultation', '{"height": "168", "allergies": "None", "chronic": "None"}', '{"age": "43", "heard": ["Facebook"], "weight": "121"}', '{}', pg_temp.td() - 330, 'surgery', null, null),
('GP26', 'G-26', 'Hossam Wagdy', '01022220026', null, '1976-05-05', 'Male', 'Cairo', 'Facebook', 'd1', 'Consultation', '{"height": "168", "allergies": "None", "chronic": "Hypertension"}', '{"age": "50", "heard": ["Facebook"], "weight": "147"}', '{}', pg_temp.td() - 400, 'surgery', null, null),
('GP27', 'G-27', 'Lamia Ezzat', '01022220027', null, '1987-05-05', 'Female', 'Cairo', 'Facebook', 'd1', 'Consultation', '{"height": "168", "allergies": "None", "chronic": "None"}', '{"age": "39", "heard": ["Facebook"], "weight": "116"}', '{}', pg_temp.td() - 760, 'surgery', null, null),
('GP28', 'G-28', 'Fady Botros', '01022220028', null, '1991-05-05', 'Male', 'Cairo', 'Facebook', 'd1', 'Consultation', '{"height": "168", "allergies": "None", "chronic": "None"}', '{"age": "35", "heard": ["Facebook"], "weight": "128"}', '{}', pg_temp.td() - 100, 'surgery', null, null),
('GP29', 'G-29', 'Reem Nabil', '01022220029', null, '1994-05-05', 'Female', 'Cairo', 'Facebook', 'd1', 'Consultation', '{"height": "168", "allergies": "None", "chronic": "None"}', '{"age": "32", "heard": ["Facebook"], "weight": "109"}', '{}', pg_temp.td() - 50, 'surgery', null, null),
('GP31', 'G-31', 'Sara Mounir', '01022220031', null, '1998-05-05', 'Female', 'Cairo', 'Instagram', 'd1', 'Consultation', '{"height": "168", "allergies": "None", "chronic": "None"}', '{"age": "28", "heard": ["Instagram"], "weight": "92"}', '{}', pg_temp.td() - 2, 'capsule', null, null),
('GP32', 'G-32', 'Mai Hegazy', '01022220032', null, '1995-05-05', 'Female', 'Cairo', 'TikTok', 'd1', 'Consultation', '{"height": "168", "allergies": "None", "chronic": "None"}', '{"age": "31", "heard": ["TikTok"], "weight": "88"}', '{}', pg_temp.td() - 7, 'capsule', null, null),
('GP33', 'G-33', 'Hadeer Samy', '01022220033', null, '2001-05-05', 'Female', 'Cairo', 'Facebook', 'd1', 'Consultation', '{"height": "168", "allergies": "None", "chronic": "None"}', '{"age": "25", "heard": ["Facebook"], "weight": "90"}', '{}', pg_temp.td() - 12, 'capsule', null, null),
('GP34', 'G-34', 'Amr Galal', '01022220034', null, '1993-05-05', 'Male', 'Cairo', 'Google search', 'd1', 'Consultation', '{"height": "168", "allergies": "None", "chronic": "None"}', '{"age": "33", "heard": ["Google search"], "weight": "104"}', '{}', pg_temp.td() - 15, 'capsule', null, null),
('GP35', 'G-35', 'Noha Ibrahim', '01022220035', null, '1990-05-05', 'Female', 'Cairo', 'Friend', 'd1', 'Consultation', '{"height": "168", "allergies": "None", "chronic": "None"}', '{"age": "36", "heard": ["Friend"], "weight": "96"}', '{}', pg_temp.td() - 40, 'capsule', null, null),
('GP36', 'G-36', 'Bassem Wael', '01022220036', null, '1986-05-05', 'Male', 'Cairo', 'Call', 'd1', 'Consultation', '{"height": "168", "allergies": "None", "chronic": "None"}', '{"age": "40", "heard": ["Call"], "weight": "110"}', '{}', pg_temp.td() - 95, 'capsule', null, null),
('GP37', 'G-37', 'Rana Tawfik', '01022220037', null, '1997-05-05', 'Female', 'Cairo', 'Instagram', 'd1', 'Consultation', '{"height": "168", "allergies": "None", "chronic": "None"}', '{"age": "29", "heard": ["Instagram"], "weight": "86"}', '{}', pg_temp.td() - 1, 'capsule', null, null);
update patients set stage = 'Post-op' where id in ('GP21','GP22','GP23','GP24','GP25','GP26','GP27','GP28','GP29');
update patients set decision_at = now() - interval '3 days', decision_by = 'Reception' where id like 'GP%' and decision is not null;
insert into invoices (id, patient_id, item, doctor_id, price, discount, discount_status, date, appointment_id, fee_of) values
('GI13', 'GP09', 'Sleeve gastrectomy', 'd1', 120000, 0, 'None', pg_temp.td() - 10, null, null),
('GI28', 'GP15', 'Sleeve gastrectomy', 'd1', 120000, 0, 'None', pg_temp.td() - 10, null, null),
('GI33', 'GP16', 'Gastric bypass (RYGB)', 'd1', 140000, 0, 'None', pg_temp.td() - 10, null, null),
('GI36', 'GP17', 'Mini gastric bypass (MGB / OAGB)', 'd1', 130000, 0, 'None', pg_temp.td() - 10, null, null),
('GI41', 'GP21', 'Sleeve gastrectomy', 'd1', 120000, 0, 'None', pg_temp.td() - 23, null, null),
('GI46', 'GP22', 'Sleeve gastrectomy', 'd1', 120000, 0, 'None', pg_temp.td() - 50, null, null),
('GI53', 'GP23', 'Gastric bypass (RYGB)', 'd1', 140000, 0, 'None', pg_temp.td() - 115, null, null),
('GI60', 'GP24', 'Sleeve gastrectomy', 'd1', 120000, 0, 'None', pg_temp.td() - 205, null, null),
('GI69', 'GP25', 'Mini gastric bypass (MGB / OAGB)', 'd1', 130000, 0, 'None', pg_temp.td() - 315, null, null),
('GI78', 'GP26', 'Sleeve gastrectomy', 'd1', 120000, 0, 'None', pg_temp.td() - 385, null, null),
('GI93', 'GP27', 'Sleeve gastrectomy', 'd1', 120000, 0, 'None', pg_temp.td() - 745, null, null),
('GI110', 'GP28', 'Sleeve gastrectomy', 'd1', 120000, 0, 'None', pg_temp.td() - 77, null, null),
('GI119', 'GP29', 'Sleeve gastrectomy', 'd1', 120000, 0, 'None', pg_temp.td() - 36, null, null);
insert into packages (id, patient_id, service_id, type, spec, doctor_id, session_count, price, invoice_id, created, status, approval, checks, hospital_id, pay_plan, deposit) values
('GK1', 'GP09', 'pr2', 'Surgery', 'bar', 'd1', 1, 120000, 'GI13', pg_temp.td() - 10, 'Active', 'Approved', '{}', 'H1', 'deposit_rest', 5000),
('GK2', 'GP15', 'pr2', 'Surgery', 'bar', 'd1', 1, 120000, 'GI28', pg_temp.td() - 10, 'Active', 'Approved', '{}', 'H1', 'deposit_rest', 5000),
('GK3', 'GP16', 'pr3', 'Surgery', 'bar', 'd1', 1, 140000, 'GI33', pg_temp.td() - 10, 'Active', 'Approved', '{}', 'H1', 'deposit_half_rest', 5000),
('GK4', 'GP17', 'pr7', 'Surgery', 'bar', 'd1', 1, 130000, 'GI36', pg_temp.td() - 10, 'Active', 'Approved', '{}', 'H1', 'deposit_rest', 5000),
('GK5', 'GP21', 'pr2', 'Surgery', 'bar', 'd1', 1, 120000, 'GI41', pg_temp.td() - 23, 'Done', 'Approved', '{}', 'H1', 'deposit_rest', 5000),
('GK6', 'GP22', 'pr2', 'Surgery', 'bar', 'd1', 1, 120000, 'GI46', pg_temp.td() - 50, 'Done', 'Approved', '{}', 'H1', 'deposit_rest', 5000),
('GK7', 'GP23', 'pr3', 'Surgery', 'bar', 'd1', 1, 140000, 'GI53', pg_temp.td() - 115, 'Done', 'Approved', '{}', 'H1', 'deposit_rest', 5000),
('GK8', 'GP24', 'pr2', 'Surgery', 'bar', 'd1', 1, 120000, 'GI60', pg_temp.td() - 205, 'Done', 'Approved', '{}', 'H1', 'deposit_rest', 5000),
('GK9', 'GP25', 'pr7', 'Surgery', 'bar', 'd1', 1, 130000, 'GI69', pg_temp.td() - 315, 'Done', 'Approved', '{}', 'H1', 'deposit_rest', 5000),
('GK10', 'GP26', 'pr2', 'Surgery', 'bar', 'd1', 1, 120000, 'GI78', pg_temp.td() - 385, 'Done', 'Approved', '{}', 'H1', 'deposit_rest', 5000),
('GK11', 'GP27', 'pr2', 'Surgery', 'bar', 'd1', 1, 120000, 'GI93', pg_temp.td() - 745, 'Done', 'Approved', '{}', 'H1', 'deposit_rest', 5000),
('GK12', 'GP28', 'pr2', 'Surgery', 'bar', 'd1', 1, 120000, 'GI110', pg_temp.td() - 77, 'Done', 'Approved', '{}', 'H1', 'deposit_half_rest', 5000),
('GK13', 'GP29', 'pr2', 'Surgery', 'bar', 'd1', 1, 120000, 'GI119', pg_temp.td() - 36, 'Done', 'Approved', '{}', 'H1', 'deposit_rest', 5000);
insert into installments (invoice_id, k, due, amount, paid_part, paid_on) values
('GI13', 1, pg_temp.td() - 10, 5000, 0, null),
('GI13', 2, pg_temp.td() + 13, 115000, 0, null),
('GI28', 1, pg_temp.td() - 10, 5000, 0, null),
('GI28', 2, pg_temp.td() + 19, 115000, 0, null),
('GI33', 1, pg_temp.td() - 10, 5000, 0, null),
('GI33', 2, pg_temp.td() + 1, 65000, 0, null),
('GI33', 3, pg_temp.td() + 8, 70000, 0, null),
('GI36', 1, pg_temp.td() - 10, 5000, 0, null),
('GI36', 2, pg_temp.td() + 14, 125000, 0, null),
('GI41', 1, pg_temp.td() - 23, 5000, 0, null),
('GI41', 2, pg_temp.td() - 9, 115000, 0, null),
('GI46', 1, pg_temp.td() - 50, 5000, 0, null),
('GI46', 2, pg_temp.td() - 36, 115000, 0, null),
('GI53', 1, pg_temp.td() - 115, 5000, 0, null),
('GI53', 2, pg_temp.td() - 101, 135000, 0, null),
('GI60', 1, pg_temp.td() - 205, 5000, 0, null),
('GI60', 2, pg_temp.td() - 191, 115000, 0, null),
('GI69', 1, pg_temp.td() - 315, 5000, 0, null),
('GI69', 2, pg_temp.td() - 301, 125000, 0, null),
('GI78', 1, pg_temp.td() - 385, 5000, 0, null),
('GI78', 2, pg_temp.td() - 371, 115000, 0, null),
('GI93', 1, pg_temp.td() - 745, 5000, 0, null),
('GI93', 2, pg_temp.td() - 731, 115000, 0, null),
('GI110', 1, pg_temp.td() - 77, 5000, 0, null),
('GI110', 2, pg_temp.td() - 69, 55000, 0, null),
('GI110', 3, pg_temp.td() - 62, 60000, 0, null),
('GI119', 1, pg_temp.td() - 36, 5000, 0, null),
('GI119', 2, pg_temp.td() - 22, 115000, 0, null);
insert into appointments (id, date, time, doctor_id, spec, patient_id, name, phone, status, type, branch_id, service_id, hospital_id, package_id, visit_kind, arrived_at) values
('GA1', pg_temp.td() + 0, (now() at time zone 'Africa/Cairo' - interval '-90 minutes')::time(0), 'd1', 'bar', 'GP01', 'Nour El Sayed', '01022220001', 'Booked', 'Consultation', 'BR_MOH', 'pr1', null, null, 'new', null),
('GA2', pg_temp.td() + 0, (now() at time zone 'Africa/Cairo' - interval '50 minutes')::time(0), 'd1', 'bar', 'GP02', 'Hany Mostafa', '01022220002', 'Booked', 'Consultation', 'BR_MOH', 'pr1', null, null, 'new', null),
('GA3', pg_temp.td() + 0, (now() at time zone 'Africa/Cairo' - interval '30 minutes')::time(0), 'd1', 'bar', 'GP03', 'Salma Farouk', '01022220003', 'Arrived', 'Consultation', 'BR_MOH', 'pr1', null, null, 'new', now() - interval '25 minutes'),
('GA4', pg_temp.td() + 0, (now() at time zone 'Africa/Cairo' - interval '45 minutes')::time(0), 'd1', 'bar', 'GP04', 'Karim Lotfy', '01022220004', 'Arrived', 'Consultation', 'BR_MOH', 'pr1', null, null, 'new', now() - interval '48 minutes'),
('GA5', pg_temp.td() + 0, (now() at time zone 'Africa/Cairo' - interval '70 minutes')::time(0), 'd1', 'bar', 'GP05', 'Dina Ashraf', '01022220005', 'Arrived', 'Consultation', 'BR_MOH', 'pr1', null, null, 'new', now() - interval '72 minutes'),
('GA6', pg_temp.td() + 0, (now() at time zone 'Africa/Cairo' - interval '95 minutes')::time(0), 'd1', 'bar', 'GP06', 'Tamer Hosny Ali', '01022220006', 'Arrived', 'Consultation', 'BR_MOH', 'pr1', null, null, 'new', now() - interval '100 minutes'),
('GA7', pg_temp.td() + 0, (now() at time zone 'Africa/Cairo' - interval '120 minutes')::time(0), 'd1', 'bar', 'GP07', 'Marwa Gamal', '01022220007', 'With doctor', 'Consultation', 'BR_MOH', 'pr1', null, null, 'new', now() - interval '125 minutes'),
('GA8', pg_temp.td() + 0, (now() at time zone 'Africa/Cairo' - interval '180 minutes')::time(0), 'd1', 'bar', 'GP08', 'Omar Shawky', '01022220008', 'Done', 'Consultation', 'BR_MOH', 'pr1', null, null, 'new', now() - interval '185 minutes'),
('GA9', pg_temp.td() + 0, (now() at time zone 'Africa/Cairo' - interval '20 minutes')::time(0), 'd1', 'bar', 'GP09', 'Heba Ragab', '01022220009', 'Booked', 'Follow-up', 'BR_MOH', 'pr6', null, null, 'preop', null),
('GA10', pg_temp.td() + 14, '09:00', 'd1', 'bar', 'GP09', 'Heba Ragab', '01022220009', 'Booked', 'Surgery', null, 'pr2', 'H1', 'GK1', null, null),
('GA11', pg_temp.td() - 12, '14:00', 'd1', 'bar', 'GP09', 'Heba Ragab', '01022220009', 'Done', 'Consultation', 'BR_MOH', 'pr1', null, null, 'new', pg_temp.at(pg_temp.td() - 12, '14:00')),
('GA12', pg_temp.td() - 10, '14:00', 'd1', 'bar', 'GP10', 'Ali Hamdy', '01022220010', 'Done', 'Consultation', 'BR_MOH', 'pr1', null, null, 'new', pg_temp.at(pg_temp.td() - 10, '14:00')),
('GA13', pg_temp.td() - 40, '14:00', 'd1', 'bar', 'GP11', 'Yasmin Adel', '01022220011', 'Done', 'Consultation', 'BR_MOH', 'pr1', null, null, 'new', pg_temp.at(pg_temp.td() - 40, '14:00')),
('GA14', pg_temp.td() - 85, '14:00', 'd1', 'bar', 'GP12', 'Mahmoud Fathy', '01022220012', 'Done', 'Consultation', 'BR_MOH', 'pr1', null, null, 'new', pg_temp.at(pg_temp.td() - 85, '14:00')),
('GA15', pg_temp.td() - 100, '14:00', 'd1', 'bar', 'GP13', 'Rasha Kamal', '01022220013', 'Done', 'Consultation', 'BR_MOH', 'pr1', null, null, 'new', pg_temp.at(pg_temp.td() - 100, '14:00')),
('GA16', pg_temp.td() - 60, '14:00', 'd1', 'bar', 'GP14', 'Sameh Nagy', '01022220014', 'Done', 'Consultation', 'BR_MOH', 'pr1', null, null, 'new', pg_temp.at(pg_temp.td() - 60, '14:00')),
('GA17', pg_temp.td() - 20, '14:00', 'd1', 'bar', 'GP15', 'Mona Abdallah', '01022220015', 'Done', 'Consultation', 'BR_MOH', 'pr1', null, null, 'new', pg_temp.at(pg_temp.td() - 20, '14:00')),
('GA18', pg_temp.td() + 20, '09:00', 'd1', 'bar', 'GP15', 'Mona Abdallah', '01022220015', 'Booked', 'Surgery', null, 'pr2', 'H1', 'GK2', null, null),
('GA19', pg_temp.td() - 30, '14:00', 'd1', 'bar', 'GP16', 'Islam Reda', '01022220016', 'Done', 'Consultation', 'BR_MOH', 'pr1', null, null, 'new', pg_temp.at(pg_temp.td() - 30, '14:00')),
('GA20', pg_temp.td() - 9, '14:00', 'd1', 'bar', 'GP16', 'Islam Reda', '01022220016', 'Done', 'Follow-up', 'BR_MOH', 'pr6', null, null, 'preop', pg_temp.at(pg_temp.td() - 9, '14:00')),
('GA21', pg_temp.td() + 8, '09:00', 'd1', 'bar', 'GP16', 'Islam Reda', '01022220016', 'Booked', 'Surgery', null, 'pr3', 'H1', 'GK3', null, null),
('GA22', pg_temp.td() - 25, '14:00', 'd1', 'bar', 'GP17', 'Ghada Selim', '01022220017', 'Done', 'Consultation', 'BR_MOH', 'pr1', null, null, 'new', pg_temp.at(pg_temp.td() - 25, '14:00')),
('GA23', pg_temp.td() + 15, '09:00', 'd1', 'bar', 'GP17', 'Ghada Selim', '01022220017', 'Booked', 'Surgery', null, 'pr7', 'H1', 'GK4', null, null),
('GA24', pg_temp.td() - 15, '14:00', 'd1', 'bar', 'GP18', 'Waleed Saad', '01022220018', 'Done', 'Consultation', 'BR_MOH', 'pr1', null, null, 'new', pg_temp.at(pg_temp.td() - 15, '14:00')),
('GA25', pg_temp.td() + 1, '15:00', 'd1', 'bar', 'GP19', 'Aya Hassan', '01022220019', 'Booked', 'Consultation', 'BR_MOH', 'pr1', null, null, 'new', null),
('GA26', pg_temp.td() + 3, '13:30', 'd1', 'bar', 'GP20', 'Khaled Mansour', '01022220020', 'Booked', 'Consultation', 'BR_HEL', 'pr1', null, null, 'new', null),
('GA27', pg_temp.td() - 35, '14:00', 'd1', 'bar', 'GP21', 'Eman Fouad', '01022220021', 'Done', 'Consultation', 'BR_MOH', 'pr1', null, null, 'new', pg_temp.at(pg_temp.td() - 35, '14:00')),
('GA28', pg_temp.td() - 8, '09:00', 'd1', 'bar', 'GP21', 'Eman Fouad', '01022220021', 'Done', 'Surgery', null, 'pr2', 'H1', 'GK5', null, null),
('GA29', pg_temp.td() + 0, (now() at time zone 'Africa/Cairo' - interval '25 minutes')::time(0), 'd1', 'bar', 'GP21', 'Eman Fouad', '01022220021', 'Arrived', 'Follow-up', 'BR_MOH', 'pr6', null, null, 'postop', now() - interval '20 minutes'),
('GA30', pg_temp.td() - 65, '14:00', 'd1', 'bar', 'GP22', 'Ahmed Samir', '01022220022', 'Done', 'Consultation', 'BR_MOH', 'pr1', null, null, 'new', pg_temp.at(pg_temp.td() - 65, '14:00')),
('GA31', pg_temp.td() - 35, '09:00', 'd1', 'bar', 'GP22', 'Ahmed Samir', '01022220022', 'Done', 'Surgery', null, 'pr2', 'H1', 'GK6', null, null),
('GA32', pg_temp.td() - 28, '14:00', 'd1', 'bar', 'GP22', 'Ahmed Samir', '01022220022', 'Done', 'Follow-up', 'BR_MOH', 'pr6', null, null, 'postop', pg_temp.at(pg_temp.td() - 28, '14:00')),
('GA33', pg_temp.td() - 5, '14:00', 'd1', 'bar', 'GP22', 'Ahmed Samir', '01022220022', 'Done', 'Follow-up', 'BR_MOH', 'pr6', null, null, 'postop', pg_temp.at(pg_temp.td() - 5, '14:00')),
('GA34', pg_temp.td() + 55, '14:00', 'd1', 'bar', 'GP22', 'Ahmed Samir', '01022220022', 'Booked', 'Follow-up', 'BR_MOH', 'pr6', null, null, 'postop', null),
('GA35', pg_temp.td() - 125, '14:00', 'd1', 'bar', 'GP23', 'Nadia Helmy', '01022220023', 'Done', 'Consultation', 'BR_MOH', 'pr1', null, null, 'new', pg_temp.at(pg_temp.td() - 125, '14:00')),
('GA36', pg_temp.td() - 100, '09:00', 'd1', 'bar', 'GP23', 'Nadia Helmy', '01022220023', 'Done', 'Surgery', null, 'pr3', 'H1', 'GK7', null, null),
('GA37', pg_temp.td() - 93, '14:00', 'd1', 'bar', 'GP23', 'Nadia Helmy', '01022220023', 'Done', 'Follow-up', 'BR_MOH', 'pr6', null, null, 'postop', pg_temp.at(pg_temp.td() - 93, '14:00')),
('GA38', pg_temp.td() - 8, '14:00', 'd1', 'bar', 'GP23', 'Nadia Helmy', '01022220023', 'Done', 'Follow-up', 'BR_MOH', 'pr6', null, null, 'postop', pg_temp.at(pg_temp.td() - 8, '14:00')),
('GA39', pg_temp.td() - 215, '14:00', 'd1', 'bar', 'GP24', 'Tarek Zaki', '01022220024', 'Done', 'Consultation', 'BR_MOH', 'pr1', null, null, 'new', pg_temp.at(pg_temp.td() - 215, '14:00')),
('GA40', pg_temp.td() - 190, '09:00', 'd1', 'bar', 'GP24', 'Tarek Zaki', '01022220024', 'Done', 'Surgery', null, 'pr2', 'H1', 'GK8', null, null),
('GA41', pg_temp.td() - 183, '14:00', 'd1', 'bar', 'GP24', 'Tarek Zaki', '01022220024', 'Done', 'Follow-up', 'BR_MOH', 'pr6', null, null, 'postop', pg_temp.at(pg_temp.td() - 183, '14:00')),
('GA42', pg_temp.td() - 160, '14:00', 'd1', 'bar', 'GP24', 'Tarek Zaki', '01022220024', 'Done', 'Follow-up', 'BR_MOH', 'pr6', null, null, 'postop', pg_temp.at(pg_temp.td() - 160, '14:00')),
('GA43', pg_temp.td() - 100, '14:00', 'd1', 'bar', 'GP24', 'Tarek Zaki', '01022220024', 'Done', 'Follow-up', 'BR_MOH', 'pr6', null, null, 'postop', pg_temp.at(pg_temp.td() - 100, '14:00')),
('GA44', pg_temp.td() - 325, '14:00', 'd1', 'bar', 'GP25', 'Samar Lotfi', '01022220025', 'Done', 'Consultation', 'BR_MOH', 'pr1', null, null, 'new', pg_temp.at(pg_temp.td() - 325, '14:00')),
('GA45', pg_temp.td() - 300, '09:00', 'd1', 'bar', 'GP25', 'Samar Lotfi', '01022220025', 'Done', 'Surgery', null, 'pr7', 'H1', 'GK9', null, null),
('GA46', pg_temp.td() - 293, '14:00', 'd1', 'bar', 'GP25', 'Samar Lotfi', '01022220025', 'Done', 'Follow-up', 'BR_MOH', 'pr6', null, null, 'postop', pg_temp.at(pg_temp.td() - 293, '14:00')),
('GA47', pg_temp.td() - 270, '14:00', 'd1', 'bar', 'GP25', 'Samar Lotfi', '01022220025', 'Done', 'Follow-up', 'BR_MOH', 'pr6', null, null, 'postop', pg_temp.at(pg_temp.td() - 270, '14:00')),
('GA48', pg_temp.td() - 210, '14:00', 'd1', 'bar', 'GP25', 'Samar Lotfi', '01022220025', 'Done', 'Follow-up', 'BR_MOH', 'pr6', null, null, 'postop', pg_temp.at(pg_temp.td() - 210, '14:00')),
('GA49', pg_temp.td() - 395, '14:00', 'd1', 'bar', 'GP26', 'Hossam Wagdy', '01022220026', 'Done', 'Consultation', 'BR_MOH', 'pr1', null, null, 'new', pg_temp.at(pg_temp.td() - 395, '14:00')),
('GA50', pg_temp.td() - 370, '09:00', 'd1', 'bar', 'GP26', 'Hossam Wagdy', '01022220026', 'Done', 'Surgery', null, 'pr2', 'H1', 'GK10', null, null),
('GA51', pg_temp.td() - 363, '14:00', 'd1', 'bar', 'GP26', 'Hossam Wagdy', '01022220026', 'Done', 'Follow-up', 'BR_MOH', 'pr6', null, null, 'postop', pg_temp.at(pg_temp.td() - 363, '14:00')),
('GA52', pg_temp.td() - 340, '14:00', 'd1', 'bar', 'GP26', 'Hossam Wagdy', '01022220026', 'Done', 'Follow-up', 'BR_MOH', 'pr6', null, null, 'postop', pg_temp.at(pg_temp.td() - 340, '14:00')),
('GA53', pg_temp.td() - 280, '14:00', 'd1', 'bar', 'GP26', 'Hossam Wagdy', '01022220026', 'Done', 'Follow-up', 'BR_MOH', 'pr6', null, null, 'postop', pg_temp.at(pg_temp.td() - 280, '14:00')),
('GA54', pg_temp.td() - 188, '14:00', 'd1', 'bar', 'GP26', 'Hossam Wagdy', '01022220026', 'Done', 'Follow-up', 'BR_MOH', 'pr6', null, null, 'postop_labs', pg_temp.at(pg_temp.td() - 188, '14:00')),
('GA55', pg_temp.td() - 97, '14:00', 'd1', 'bar', 'GP26', 'Hossam Wagdy', '01022220026', 'Done', 'Follow-up', 'BR_MOH', 'pr6', null, null, 'postop', pg_temp.at(pg_temp.td() - 97, '14:00')),
('GA56', pg_temp.td() + 0, (now() at time zone 'Africa/Cairo' - interval '15 minutes')::time(0), 'd1', 'bar', 'GP26', 'Hossam Wagdy', '01022220026', 'Arrived', 'Follow-up', 'BR_MOH', 'pr6', null, null, 'postop_labs', now() - interval '18 minutes'),
('GA57', pg_temp.td() - 755, '14:00', 'd1', 'bar', 'GP27', 'Lamia Ezzat', '01022220027', 'Done', 'Consultation', 'BR_MOH', 'pr1', null, null, 'new', pg_temp.at(pg_temp.td() - 755, '14:00')),
('GA58', pg_temp.td() - 730, '09:00', 'd1', 'bar', 'GP27', 'Lamia Ezzat', '01022220027', 'Done', 'Surgery', null, 'pr2', 'H1', 'GK11', null, null),
('GA59', pg_temp.td() - 723, '14:00', 'd1', 'bar', 'GP27', 'Lamia Ezzat', '01022220027', 'Done', 'Follow-up', 'BR_MOH', 'pr6', null, null, 'postop', pg_temp.at(pg_temp.td() - 723, '14:00')),
('GA60', pg_temp.td() - 700, '14:00', 'd1', 'bar', 'GP27', 'Lamia Ezzat', '01022220027', 'Done', 'Follow-up', 'BR_MOH', 'pr6', null, null, 'postop', pg_temp.at(pg_temp.td() - 700, '14:00')),
('GA61', pg_temp.td() - 640, '14:00', 'd1', 'bar', 'GP27', 'Lamia Ezzat', '01022220027', 'Done', 'Follow-up', 'BR_MOH', 'pr6', null, null, 'postop', pg_temp.at(pg_temp.td() - 640, '14:00')),
('GA62', pg_temp.td() - 548, '14:00', 'd1', 'bar', 'GP27', 'Lamia Ezzat', '01022220027', 'Done', 'Follow-up', 'BR_MOH', 'pr6', null, null, 'postop_labs', pg_temp.at(pg_temp.td() - 548, '14:00')),
('GA63', pg_temp.td() - 458, '14:00', 'd1', 'bar', 'GP27', 'Lamia Ezzat', '01022220027', 'Done', 'Follow-up', 'BR_MOH', 'pr6', null, null, 'postop', pg_temp.at(pg_temp.td() - 458, '14:00')),
('GA64', pg_temp.td() - 365, '14:00', 'd1', 'bar', 'GP27', 'Lamia Ezzat', '01022220027', 'Done', 'Follow-up', 'BR_MOH', 'pr6', null, null, 'postop_labs', pg_temp.at(pg_temp.td() - 365, '14:00')),
('GA65', pg_temp.td() + 0, (now() at time zone 'Africa/Cairo' - interval '150 minutes')::time(0), 'd1', 'bar', 'GP27', 'Lamia Ezzat', '01022220027', 'Done', 'Follow-up', 'BR_MOH', 'pr6', null, null, 'nutrition', now() - interval '150 minutes'),
('GA66', pg_temp.td() - 95, '14:00', 'd1', 'bar', 'GP28', 'Fady Botros', '01022220028', 'Done', 'Consultation', 'BR_MOH', 'pr1', null, null, 'new', pg_temp.at(pg_temp.td() - 95, '14:00')),
('GA67', pg_temp.td() - 62, '09:00', 'd1', 'bar', 'GP28', 'Fady Botros', '01022220028', 'Done', 'Surgery', null, 'pr2', 'H1', 'GK12', null, null),
('GA68', pg_temp.td() - 55, '14:00', 'd1', 'bar', 'GP28', 'Fady Botros', '01022220028', 'Done', 'Follow-up', 'BR_MOH', 'pr6', null, null, 'postop', pg_temp.at(pg_temp.td() - 55, '14:00')),
('GA69', pg_temp.td() - 32, '14:00', 'd1', 'bar', 'GP28', 'Fady Botros', '01022220028', 'Done', 'Follow-up', 'BR_MOH', 'pr6', null, null, 'postop', pg_temp.at(pg_temp.td() - 32, '14:00')),
('GA70', pg_temp.td() + 0, (now() at time zone 'Africa/Cairo' - interval '100 minutes')::time(0), 'd1', 'bar', 'GP28', 'Fady Botros', '01022220028', 'Done', 'Follow-up', 'BR_MOH', 'pr6', null, null, 'postop', now() - interval '105 minutes'),
('GA71', pg_temp.td() - 45, '14:00', 'd1', 'bar', 'GP29', 'Reem Nabil', '01022220029', 'Done', 'Consultation', 'BR_MOH', 'pr1', null, null, 'new', pg_temp.at(pg_temp.td() - 45, '14:00')),
('GA72', pg_temp.td() - 21, '09:00', 'd1', 'bar', 'GP29', 'Reem Nabil', '01022220029', 'Done', 'Surgery', null, 'pr2', 'H1', 'GK13', null, null),
('GA73', pg_temp.td() - 14, '14:00', 'd1', 'bar', 'GP29', 'Reem Nabil', '01022220029', 'Done', 'Follow-up', 'BR_MOH', 'pr6', null, null, 'postop', pg_temp.at(pg_temp.td() - 14, '14:00')),
('GA74', pg_temp.td() + 0, (now() at time zone 'Africa/Cairo' - interval '55 minutes')::time(0), 'd1', 'bar', 'GP29', 'Reem Nabil', '01022220029', 'Arrived', 'Follow-up', 'BR_MOH', 'pr6', null, null, 'postop', now() - interval '50 minutes'),
('GA75', pg_temp.td() + 0, (now() at time zone 'Africa/Cairo' - interval '35 minutes')::time(0), 'd1', 'bar', 'GP31', 'Sara Mounir', '01022220031', 'Arrived', 'Consultation', 'BR_MOH', 'pr1', null, null, 'cap_new', now() - interval '30 minutes'),
('GA76', pg_temp.td() - 5, '14:00', 'd1', 'bar', 'GP32', 'Mai Hegazy', '01022220032', 'Done', 'Consultation', 'BR_MOH', 'pr1', null, null, 'cap_new', pg_temp.at(pg_temp.td() - 5, '14:00')),
('GA77', pg_temp.td() - 10, '14:00', 'd1', 'bar', 'GP33', 'Hadeer Samy', '01022220033', 'Done', 'Consultation', 'BR_MOH', 'pr1', null, null, 'cap_new', pg_temp.at(pg_temp.td() - 10, '14:00')),
('GA78', pg_temp.td() + 2, '13:00', 'd1', 'bar', 'GP33', 'Hadeer Samy', '01022220033', 'Booked', 'Capsule', 'BR_MOH', 'pr_cap', null, null, 'cap_take', null),
('GA79', pg_temp.td() - 12, '14:00', 'd1', 'bar', 'GP34', 'Amr Galal', '01022220034', 'Done', 'Consultation', 'BR_MOH', 'pr1', null, null, 'cap_new', pg_temp.at(pg_temp.td() - 12, '14:00')),
('GA80', pg_temp.td() + 0, (now() at time zone 'Africa/Cairo' - interval '40 minutes')::time(0), 'd1', 'bar', 'GP34', 'Amr Galal', '01022220034', 'With doctor', 'Capsule', 'BR_MOH', 'pr_cap', null, null, 'cap_take', now() - interval '45 minutes'),
('GA81', pg_temp.td() - 35, '14:00', 'd1', 'bar', 'GP35', 'Noha Ibrahim', '01022220035', 'Done', 'Consultation', 'BR_MOH', 'pr1', null, null, 'cap_new', pg_temp.at(pg_temp.td() - 35, '14:00')),
('GA82', pg_temp.td() - 20, '14:00', 'd1', 'bar', 'GP35', 'Noha Ibrahim', '01022220035', 'Done', 'Capsule', 'BR_MOH', 'pr_cap', null, null, 'cap_take', pg_temp.at(pg_temp.td() - 20, '14:00')),
('GA83', pg_temp.td() - 6, '14:00', 'd1', 'bar', 'GP35', 'Noha Ibrahim', '01022220035', 'Done', 'Follow-up', 'BR_MOH', 'pr6', null, null, 'cap_fu', pg_temp.at(pg_temp.td() - 6, '14:00')),
('GA84', pg_temp.td() + 10, '14:30', 'd1', 'bar', 'GP35', 'Noha Ibrahim', '01022220035', 'Booked', 'Follow-up', 'BR_MOH', 'pr6', null, null, 'cap_fu', null),
('GA85', pg_temp.td() - 90, '14:00', 'd1', 'bar', 'GP36', 'Bassem Wael', '01022220036', 'Done', 'Consultation', 'BR_MOH', 'pr1', null, null, 'cap_new', pg_temp.at(pg_temp.td() - 90, '14:00')),
('GA86', pg_temp.td() - 70, '14:00', 'd1', 'bar', 'GP36', 'Bassem Wael', '01022220036', 'Done', 'Capsule', 'BR_MOH', 'pr_cap', null, null, 'cap_take', pg_temp.at(pg_temp.td() - 70, '14:00')),
('GA87', pg_temp.td() - 56, '14:00', 'd1', 'bar', 'GP36', 'Bassem Wael', '01022220036', 'Done', 'Follow-up', 'BR_MOH', 'pr6', null, null, 'cap_fu', pg_temp.at(pg_temp.td() - 56, '14:00')),
('GA88', pg_temp.td() + 1, '16:00', 'd1', 'bar', 'GP37', 'Rana Tawfik', '01022220037', 'Booked', 'Consultation', 'BR_MOH', 'pr1', null, null, 'cap_new', null);
insert into invoices (id, patient_id, item, doctor_id, price, discount, discount_status, date, appointment_id, fee_of) values
('GI1', 'GP03', 'Consultation · visit', 'd1', 800, 0, 'None', pg_temp.td() + 0, 'GA3', null),
('GI2', 'GP03', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() + 0, null, 'inbody:GA3'),
('GI3', 'GP04', 'Consultation · visit', 'd1', 800, 0, 'None', pg_temp.td() + 0, 'GA4', null),
('GI4', 'GP04', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() + 0, null, 'inbody:GA4'),
('GI5', 'GP05', 'Consultation · visit', 'd1', 800, 0, 'None', pg_temp.td() + 0, 'GA5', null),
('GI6', 'GP05', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() + 0, null, 'inbody:GA5'),
('GI7', 'GP06', 'Consultation · visit', 'd1', 800, 0, 'None', pg_temp.td() + 0, 'GA6', null),
('GI8', 'GP06', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() + 0, null, 'inbody:GA6'),
('GI9', 'GP07', 'Consultation · visit', 'd1', 800, 0, 'None', pg_temp.td() + 0, 'GA7', null),
('GI10', 'GP07', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() + 0, null, 'inbody:GA7'),
('GI11', 'GP08', 'Consultation · visit', 'd1', 800, 0, 'None', pg_temp.td() + 0, 'GA8', null),
('GI12', 'GP08', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() + 0, null, 'inbody:GA8'),
('GI14', 'GP09', 'Consultation · visit', 'd1', 800, 0, 'None', pg_temp.td() - 12, 'GA11', null),
('GI15', 'GP09', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 12, null, 'inbody:GA11'),
('GI16', 'GP10', 'Consultation · visit', 'd1', 800, 0, 'None', pg_temp.td() - 10, 'GA12', null),
('GI17', 'GP10', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 10, null, 'inbody:GA12'),
('GI18', 'GP11', 'Consultation · visit', 'd1', 800, 0, 'None', pg_temp.td() - 40, 'GA13', null),
('GI19', 'GP11', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 40, null, 'inbody:GA13'),
('GI20', 'GP12', 'Consultation · visit', 'd1', 800, 0, 'None', pg_temp.td() - 85, 'GA14', null),
('GI21', 'GP12', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 85, null, 'inbody:GA14'),
('GI22', 'GP13', 'Consultation · visit', 'd1', 800, 0, 'None', pg_temp.td() - 100, 'GA15', null),
('GI23', 'GP13', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 100, null, 'inbody:GA15'),
('GI24', 'GP14', 'Consultation · visit', 'd1', 800, 0, 'None', pg_temp.td() - 60, 'GA16', null),
('GI25', 'GP14', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 60, null, 'inbody:GA16'),
('GI26', 'GP15', 'Consultation · visit', 'd1', 800, 0, 'None', pg_temp.td() - 20, 'GA17', null),
('GI27', 'GP15', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 20, null, 'inbody:GA17'),
('GI29', 'GP16', 'Consultation · visit', 'd1', 800, 0, 'None', pg_temp.td() - 30, 'GA19', null),
('GI30', 'GP16', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 30, null, 'inbody:GA19'),
('GI31', 'GP16', 'Follow-up visit · visit', 'd1', 400, 0, 'None', pg_temp.td() - 9, 'GA20', null),
('GI32', 'GP16', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 9, null, 'inbody:GA20'),
('GI34', 'GP17', 'Consultation · visit', 'd1', 800, 0, 'None', pg_temp.td() - 25, 'GA22', null),
('GI35', 'GP17', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 25, null, 'inbody:GA22'),
('GI37', 'GP18', 'Consultation · visit', 'd1', 800, 0, 'None', pg_temp.td() - 15, 'GA24', null),
('GI38', 'GP18', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 15, null, 'inbody:GA24'),
('GI39', 'GP21', 'Consultation · visit', 'd1', 800, 0, 'None', pg_temp.td() - 35, 'GA27', null),
('GI40', 'GP21', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 35, null, 'inbody:GA27'),
('GI42', 'GP21', 'Follow-up visit · visit', 'd1', 400, 0, 'None', pg_temp.td() + 0, 'GA29', null),
('GI43', 'GP21', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() + 0, null, 'inbody:GA29'),
('GI44', 'GP22', 'Consultation · visit', 'd1', 800, 0, 'None', pg_temp.td() - 65, 'GA30', null),
('GI45', 'GP22', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 65, null, 'inbody:GA30'),
('GI47', 'GP22', 'Follow-up visit · visit', 'd1', 400, 0, 'None', pg_temp.td() - 28, 'GA32', null),
('GI48', 'GP22', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 28, null, 'inbody:GA32'),
('GI49', 'GP22', 'Follow-up visit · visit', 'd1', 400, 0, 'None', pg_temp.td() - 5, 'GA33', null),
('GI50', 'GP22', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 5, null, 'inbody:GA33'),
('GI51', 'GP23', 'Consultation · visit', 'd1', 800, 0, 'None', pg_temp.td() - 125, 'GA35', null),
('GI52', 'GP23', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 125, null, 'inbody:GA35'),
('GI54', 'GP23', 'Follow-up visit · visit', 'd1', 400, 0, 'None', pg_temp.td() - 93, 'GA37', null),
('GI55', 'GP23', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 93, null, 'inbody:GA37'),
('GI56', 'GP23', 'Follow-up visit · visit', 'd1', 400, 0, 'None', pg_temp.td() - 8, 'GA38', null),
('GI57', 'GP23', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 8, null, 'inbody:GA38'),
('GI58', 'GP24', 'Consultation · visit', 'd1', 800, 0, 'None', pg_temp.td() - 215, 'GA39', null),
('GI59', 'GP24', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 215, null, 'inbody:GA39'),
('GI61', 'GP24', 'Follow-up visit · visit', 'd1', 400, 0, 'None', pg_temp.td() - 183, 'GA41', null),
('GI62', 'GP24', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 183, null, 'inbody:GA41'),
('GI63', 'GP24', 'Follow-up visit · visit', 'd1', 400, 0, 'None', pg_temp.td() - 160, 'GA42', null),
('GI64', 'GP24', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 160, null, 'inbody:GA42'),
('GI65', 'GP24', 'Follow-up visit · visit', 'd1', 400, 0, 'None', pg_temp.td() - 100, 'GA43', null),
('GI66', 'GP24', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 100, null, 'inbody:GA43'),
('GI67', 'GP25', 'Consultation · visit', 'd1', 800, 0, 'None', pg_temp.td() - 325, 'GA44', null),
('GI68', 'GP25', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 325, null, 'inbody:GA44'),
('GI70', 'GP25', 'Follow-up visit · visit', 'd1', 400, 0, 'None', pg_temp.td() - 293, 'GA46', null),
('GI71', 'GP25', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 293, null, 'inbody:GA46'),
('GI72', 'GP25', 'Follow-up visit · visit', 'd1', 400, 0, 'None', pg_temp.td() - 270, 'GA47', null),
('GI73', 'GP25', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 270, null, 'inbody:GA47'),
('GI74', 'GP25', 'Follow-up visit · visit', 'd1', 400, 0, 'None', pg_temp.td() - 210, 'GA48', null),
('GI75', 'GP25', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 210, null, 'inbody:GA48'),
('GI76', 'GP26', 'Consultation · visit', 'd1', 800, 0, 'None', pg_temp.td() - 395, 'GA49', null),
('GI77', 'GP26', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 395, null, 'inbody:GA49'),
('GI79', 'GP26', 'Follow-up visit · visit', 'd1', 400, 0, 'None', pg_temp.td() - 363, 'GA51', null),
('GI80', 'GP26', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 363, null, 'inbody:GA51'),
('GI81', 'GP26', 'Follow-up visit · visit', 'd1', 400, 0, 'None', pg_temp.td() - 340, 'GA52', null),
('GI82', 'GP26', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 340, null, 'inbody:GA52'),
('GI83', 'GP26', 'Follow-up visit · visit', 'd1', 400, 0, 'None', pg_temp.td() - 280, 'GA53', null),
('GI84', 'GP26', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 280, null, 'inbody:GA53'),
('GI85', 'GP26', 'Follow-up visit · visit', 'd1', 400, 0, 'None', pg_temp.td() - 188, 'GA54', null),
('GI86', 'GP26', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 188, null, 'inbody:GA54'),
('GI87', 'GP26', 'Follow-up visit · visit', 'd1', 400, 0, 'None', pg_temp.td() - 97, 'GA55', null),
('GI88', 'GP26', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 97, null, 'inbody:GA55'),
('GI89', 'GP26', 'Follow-up visit · visit', 'd1', 400, 0, 'None', pg_temp.td() + 0, 'GA56', null),
('GI90', 'GP26', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() + 0, null, 'inbody:GA56'),
('GI91', 'GP27', 'Consultation · visit', 'd1', 800, 0, 'None', pg_temp.td() - 755, 'GA57', null),
('GI92', 'GP27', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 755, null, 'inbody:GA57'),
('GI94', 'GP27', 'Follow-up visit · visit', 'd1', 400, 0, 'None', pg_temp.td() - 723, 'GA59', null),
('GI95', 'GP27', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 723, null, 'inbody:GA59'),
('GI96', 'GP27', 'Follow-up visit · visit', 'd1', 400, 0, 'None', pg_temp.td() - 700, 'GA60', null),
('GI97', 'GP27', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 700, null, 'inbody:GA60'),
('GI98', 'GP27', 'Follow-up visit · visit', 'd1', 400, 0, 'None', pg_temp.td() - 640, 'GA61', null),
('GI99', 'GP27', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 640, null, 'inbody:GA61'),
('GI100', 'GP27', 'Follow-up visit · visit', 'd1', 400, 0, 'None', pg_temp.td() - 548, 'GA62', null),
('GI101', 'GP27', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 548, null, 'inbody:GA62'),
('GI102', 'GP27', 'Follow-up visit · visit', 'd1', 400, 0, 'None', pg_temp.td() - 458, 'GA63', null),
('GI103', 'GP27', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 458, null, 'inbody:GA63'),
('GI104', 'GP27', 'Follow-up visit · visit', 'd1', 400, 0, 'None', pg_temp.td() - 365, 'GA64', null),
('GI105', 'GP27', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 365, null, 'inbody:GA64'),
('GI106', 'GP27', 'Follow-up visit · visit', 'd1', 400, 0, 'None', pg_temp.td() + 0, 'GA65', null),
('GI107', 'GP27', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() + 0, null, 'inbody:GA65'),
('GI108', 'GP28', 'Consultation · visit', 'd1', 800, 0, 'None', pg_temp.td() - 95, 'GA66', null),
('GI109', 'GP28', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 95, null, 'inbody:GA66'),
('GI111', 'GP28', 'Follow-up visit · visit', 'd1', 400, 0, 'None', pg_temp.td() - 55, 'GA68', null),
('GI112', 'GP28', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 55, null, 'inbody:GA68'),
('GI113', 'GP28', 'Follow-up visit · visit', 'd1', 400, 0, 'None', pg_temp.td() - 32, 'GA69', null),
('GI114', 'GP28', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 32, null, 'inbody:GA69'),
('GI115', 'GP28', 'Follow-up visit · visit', 'd1', 400, 0, 'None', pg_temp.td() + 0, 'GA70', null),
('GI116', 'GP28', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() + 0, null, 'inbody:GA70'),
('GI117', 'GP29', 'Consultation · visit', 'd1', 800, 0, 'None', pg_temp.td() - 45, 'GA71', null),
('GI118', 'GP29', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 45, null, 'inbody:GA71'),
('GI120', 'GP29', 'Follow-up visit · visit', 'd1', 400, 0, 'None', pg_temp.td() - 14, 'GA73', null),
('GI121', 'GP29', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 14, null, 'inbody:GA73'),
('GI122', 'GP29', 'Follow-up visit · visit', 'd1', 400, 0, 'None', pg_temp.td() + 0, 'GA74', null),
('GI123', 'GP29', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() + 0, null, 'inbody:GA74'),
('GI124', 'GP31', 'Consultation · visit', 'd1', 800, 0, 'None', pg_temp.td() + 0, 'GA75', null),
('GI125', 'GP31', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() + 0, null, 'inbody:GA75'),
('GI126', 'GP32', 'Consultation · visit', 'd1', 800, 0, 'None', pg_temp.td() - 5, 'GA76', null),
('GI127', 'GP32', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 5, null, 'inbody:GA76'),
('GI128', 'GP33', 'Consultation · visit', 'd1', 800, 0, 'None', pg_temp.td() - 10, 'GA77', null),
('GI129', 'GP33', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 10, null, 'inbody:GA77'),
('GI130', 'GP34', 'Consultation · visit', 'd1', 800, 0, 'None', pg_temp.td() - 12, 'GA79', null),
('GI131', 'GP34', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 12, null, 'inbody:GA79'),
('GI132', 'GP34', 'Capsule (swallowable gastric balloon) · visit', 'd1', 35000, 0, 'None', pg_temp.td() + 0, 'GA80', null),
('GI133', 'GP34', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() + 0, null, 'inbody:GA80'),
('GI134', 'GP35', 'Consultation · visit', 'd1', 800, 0, 'None', pg_temp.td() - 35, 'GA81', null),
('GI135', 'GP35', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 35, null, 'inbody:GA81'),
('GI136', 'GP35', 'Capsule (swallowable gastric balloon) · visit', 'd1', 35000, 0, 'None', pg_temp.td() - 20, 'GA82', null),
('GI137', 'GP35', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 20, null, 'inbody:GA82'),
('GI138', 'GP35', 'Follow-up visit · visit', 'd1', 400, 0, 'None', pg_temp.td() - 6, 'GA83', null),
('GI139', 'GP35', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 6, null, 'inbody:GA83'),
('GI140', 'GP36', 'Consultation · visit', 'd1', 800, 0, 'None', pg_temp.td() - 90, 'GA85', null),
('GI141', 'GP36', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 90, null, 'inbody:GA85'),
('GI142', 'GP36', 'Capsule (swallowable gastric balloon) · visit', 'd1', 35000, 0, 'None', pg_temp.td() - 70, 'GA86', null),
('GI143', 'GP36', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 70, null, 'inbody:GA86'),
('GI144', 'GP36', 'Follow-up visit · visit', 'd1', 400, 0, 'None', pg_temp.td() - 56, 'GA87', null),
('GI145', 'GP36', 'InBody scan · visit', 'd1', 300, 0, 'None', pg_temp.td() - 56, null, 'inbody:GA87');
insert into payments (id, patient_id, invoice_id, date, amount, method, ref, by_name) values
('GPY1', 'GP03', null, pg_temp.td() + 0, 1100, 'Cash', 'RC-70001', 'Reception'),
('GPY2', 'GP04', null, pg_temp.td() + 0, 1100, 'Cash', 'RC-70002', 'Reception'),
('GPY3', 'GP05', null, pg_temp.td() + 0, 1100, 'Card', 'RC-70003', 'Reception'),
('GPY4', 'GP06', null, pg_temp.td() + 0, 1100, 'Cash', 'RC-70004', 'Reception'),
('GPY5', 'GP07', null, pg_temp.td() + 0, 1100, 'Cash', 'RC-70005', 'Reception'),
('GPY6', 'GP08', null, pg_temp.td() + 0, 1100, 'Card', 'RC-70006', 'Reception'),
('GPY7', 'GP09', 'GI13', pg_temp.td() - 10, 5000, 'Bank transfer', 'TRX-8007', 'Reception'),
('GPY8', 'GP09', null, pg_temp.td() - 12, 1100, 'Cash', 'RC-70008', 'Reception'),
('GPY9', 'GP10', null, pg_temp.td() - 10, 1100, 'Card', 'RC-70009', 'Reception'),
('GPY10', 'GP11', null, pg_temp.td() - 40, 1100, 'Cash', 'RC-70010', 'Reception'),
('GPY11', 'GP12', null, pg_temp.td() - 85, 1100, 'Cash', 'RC-70011', 'Reception'),
('GPY12', 'GP13', null, pg_temp.td() - 100, 1100, 'Card', 'RC-70012', 'Reception'),
('GPY13', 'GP14', null, pg_temp.td() - 60, 1100, 'Cash', 'RC-70013', 'Reception'),
('GPY14', 'GP15', null, pg_temp.td() - 20, 1100, 'Cash', 'RC-70014', 'Reception'),
('GPY15', 'GP15', 'GI28', pg_temp.td() - 10, 5000, 'Bank transfer', 'TRX-8015', 'Reception'),
('GPY16', 'GP16', null, pg_temp.td() - 30, 1100, 'Cash', 'RC-70016', 'Reception'),
('GPY17', 'GP16', null, pg_temp.td() - 9, 700, 'Cash', 'RC-70017', 'Reception'),
('GPY18', 'GP16', 'GI33', pg_temp.td() - 10, 70000, 'Bank transfer', 'TRX-8018', 'Reception'),
('GPY19', 'GP17', null, pg_temp.td() - 25, 1100, 'Cash', 'RC-70019', 'Reception'),
('GPY20', 'GP18', null, pg_temp.td() - 15, 1100, 'Cash', 'RC-70020', 'Reception'),
('GPY21', 'GP21', null, pg_temp.td() - 35, 1100, 'Card', 'RC-70021', 'Reception'),
('GPY22', 'GP21', 'GI41', pg_temp.td() - 23, 120000, 'Bank transfer', 'TRX-8022', 'Reception'),
('GPY23', 'GP21', null, pg_temp.td() + 0, 700, 'Cash', 'RC-70023', 'Reception'),
('GPY24', 'GP22', null, pg_temp.td() - 65, 1100, 'Card', 'RC-70024', 'Reception'),
('GPY25', 'GP22', 'GI46', pg_temp.td() - 50, 120000, 'Bank transfer', 'TRX-8025', 'Reception'),
('GPY26', 'GP22', null, pg_temp.td() - 28, 700, 'Cash', 'RC-70026', 'Reception'),
('GPY27', 'GP22', null, pg_temp.td() - 5, 700, 'Card', 'RC-70027', 'Reception'),
('GPY28', 'GP23', null, pg_temp.td() - 125, 1100, 'Cash', 'RC-70028', 'Reception'),
('GPY29', 'GP23', 'GI53', pg_temp.td() - 115, 140000, 'Bank transfer', 'TRX-8029', 'Reception'),
('GPY30', 'GP23', null, pg_temp.td() - 93, 700, 'Card', 'RC-70030', 'Reception'),
('GPY31', 'GP23', null, pg_temp.td() - 8, 700, 'Cash', 'RC-70031', 'Reception'),
('GPY32', 'GP24', null, pg_temp.td() - 215, 1100, 'Cash', 'RC-70032', 'Reception'),
('GPY33', 'GP24', 'GI60', pg_temp.td() - 205, 120000, 'Bank transfer', 'TRX-8033', 'Reception'),
('GPY34', 'GP24', null, pg_temp.td() - 183, 700, 'Cash', 'RC-70034', 'Reception'),
('GPY35', 'GP24', null, pg_temp.td() - 160, 700, 'Cash', 'RC-70035', 'Reception'),
('GPY36', 'GP24', null, pg_temp.td() - 100, 700, 'Card', 'RC-70036', 'Reception'),
('GPY37', 'GP25', null, pg_temp.td() - 325, 1100, 'Cash', 'RC-70037', 'Reception'),
('GPY38', 'GP25', 'GI69', pg_temp.td() - 315, 130000, 'Bank transfer', 'TRX-8038', 'Reception'),
('GPY39', 'GP25', null, pg_temp.td() - 293, 700, 'Card', 'RC-70039', 'Reception'),
('GPY40', 'GP25', null, pg_temp.td() - 270, 700, 'Cash', 'RC-70040', 'Reception'),
('GPY41', 'GP25', null, pg_temp.td() - 210, 700, 'Cash', 'RC-70041', 'Reception'),
('GPY42', 'GP26', null, pg_temp.td() - 395, 1100, 'Card', 'RC-70042', 'Reception'),
('GPY43', 'GP26', 'GI78', pg_temp.td() - 385, 120000, 'Bank transfer', 'TRX-8043', 'Reception'),
('GPY44', 'GP26', null, pg_temp.td() - 363, 700, 'Cash', 'RC-70044', 'Reception'),
('GPY45', 'GP26', null, pg_temp.td() - 340, 700, 'Card', 'RC-70045', 'Reception'),
('GPY46', 'GP26', null, pg_temp.td() - 280, 700, 'Cash', 'RC-70046', 'Reception'),
('GPY47', 'GP26', null, pg_temp.td() - 188, 700, 'Cash', 'RC-70047', 'Reception'),
('GPY48', 'GP26', null, pg_temp.td() - 97, 700, 'Card', 'RC-70048', 'Reception'),
('GPY49', 'GP26', null, pg_temp.td() + 0, 700, 'Cash', 'RC-70049', 'Reception'),
('GPY50', 'GP27', null, pg_temp.td() - 755, 1100, 'Cash', 'RC-70050', 'Reception'),
('GPY51', 'GP27', 'GI93', pg_temp.td() - 745, 120000, 'Bank transfer', 'TRX-8051', 'Reception'),
('GPY52', 'GP27', null, pg_temp.td() - 723, 700, 'Cash', 'RC-70052', 'Reception'),
('GPY53', 'GP27', null, pg_temp.td() - 700, 700, 'Cash', 'RC-70053', 'Reception'),
('GPY54', 'GP27', null, pg_temp.td() - 640, 700, 'Card', 'RC-70054', 'Reception'),
('GPY55', 'GP27', null, pg_temp.td() - 548, 700, 'Cash', 'RC-70055', 'Reception'),
('GPY56', 'GP27', null, pg_temp.td() - 458, 700, 'Cash', 'RC-70056', 'Reception'),
('GPY57', 'GP27', null, pg_temp.td() - 365, 700, 'Card', 'RC-70057', 'Reception'),
('GPY58', 'GP27', null, pg_temp.td() + 0, 700, 'Cash', 'RC-70058', 'Reception'),
('GPY59', 'GP28', null, pg_temp.td() - 95, 1100, 'Cash', 'RC-70059', 'Reception'),
('GPY60', 'GP28', 'GI110', pg_temp.td() - 77, 100000, 'Bank transfer', 'TRX-8060', 'Reception'),
('GPY61', 'GP28', null, pg_temp.td() - 55, 700, 'Cash', 'RC-70061', 'Reception'),
('GPY62', 'GP28', null, pg_temp.td() - 32, 700, 'Cash', 'RC-70062', 'Reception'),
('GPY63', 'GP29', null, pg_temp.td() - 45, 1100, 'Card', 'RC-70063', 'Reception'),
('GPY64', 'GP29', 'GI119', pg_temp.td() - 36, 120000, 'Bank transfer', 'TRX-8064', 'Reception'),
('GPY65', 'GP29', null, pg_temp.td() - 14, 700, 'Cash', 'RC-70065', 'Reception'),
('GPY66', 'GP29', null, pg_temp.td() + 0, 700, 'Card', 'RC-70066', 'Reception'),
('GPY67', 'GP31', null, pg_temp.td() + 0, 1100, 'Cash', 'RC-70067', 'Reception'),
('GPY68', 'GP32', null, pg_temp.td() - 5, 1100, 'Cash', 'RC-70068', 'Reception'),
('GPY69', 'GP33', null, pg_temp.td() - 10, 1100, 'Card', 'RC-70069', 'Reception'),
('GPY70', 'GP34', null, pg_temp.td() - 12, 1100, 'Cash', 'RC-70070', 'Reception'),
('GPY71', 'GP34', null, pg_temp.td() + 0, 35300, 'Cash', 'RC-70071', 'Reception'),
('GPY72', 'GP35', null, pg_temp.td() - 35, 1100, 'Card', 'RC-70072', 'Reception'),
('GPY73', 'GP35', null, pg_temp.td() - 20, 35300, 'Cash', 'RC-70073', 'Reception'),
('GPY74', 'GP35', null, pg_temp.td() - 6, 700, 'Cash', 'RC-70074', 'Reception'),
('GPY75', 'GP36', null, pg_temp.td() - 90, 1100, 'Card', 'RC-70075', 'Reception'),
('GPY76', 'GP36', null, pg_temp.td() - 70, 35300, 'Cash', 'RC-70076', 'Reception'),
('GPY77', 'GP36', null, pg_temp.td() - 56, 700, 'Cash', 'RC-70077', 'Reception');
insert into inbody (id, patient_id, date, weight, data, note) values
('GIB1', 'GP08', pg_temp.td() + 0, 144, '{}', null),
('GIB2', 'GP09', pg_temp.td() - 12, 103, '{}', null),
('GIB3', 'GP10', pg_temp.td() - 10, 129, '{}', null),
('GIB4', 'GP11', pg_temp.td() - 40, 97, '{}', null),
('GIB5', 'GP12', pg_temp.td() - 85, 150, '{}', null),
('GIB6', 'GP13', pg_temp.td() - 100, 110, '{}', null),
('GIB7', 'GP14', pg_temp.td() - 60, 118, '{}', null),
('GIB8', 'GP15', pg_temp.td() - 20, 114, '{}', null),
('GIB9', 'GP16', pg_temp.td() - 30, 136, '{}', null),
('GIB10', 'GP16', pg_temp.td() - 9, 132.5, '{}', null),
('GIB11', 'GP17', pg_temp.td() - 25, 101, '{}', null),
('GIB12', 'GP18', pg_temp.td() - 15, 124, '{}', null),
('GIB13', 'GP21', pg_temp.td() - 35, 118, '{}', null),
('GIB14', 'GP22', pg_temp.td() - 65, 133, '{}', null),
('GIB15', 'GP22', pg_temp.td() - 28, 129.5, '{}', null),
('GIB16', 'GP22', pg_temp.td() - 5, 126.0, '{}', null),
('GIB17', 'GP23', pg_temp.td() - 125, 112, '{}', null),
('GIB18', 'GP23', pg_temp.td() - 93, 108.5, '{}', null),
('GIB19', 'GP23', pg_temp.td() - 8, 105.0, '{}', null),
('GIB20', 'GP24', pg_temp.td() - 215, 139, '{}', null),
('GIB21', 'GP24', pg_temp.td() - 183, 135.5, '{}', null),
('GIB22', 'GP24', pg_temp.td() - 160, 132.0, '{}', null),
('GIB23', 'GP24', pg_temp.td() - 100, 128.5, '{}', null),
('GIB24', 'GP25', pg_temp.td() - 325, 121, '{}', null),
('GIB25', 'GP25', pg_temp.td() - 293, 117.5, '{}', null),
('GIB26', 'GP25', pg_temp.td() - 270, 114.0, '{}', null),
('GIB27', 'GP25', pg_temp.td() - 210, 110.5, '{}', null),
('GIB28', 'GP26', pg_temp.td() - 395, 147, '{}', null),
('GIB29', 'GP26', pg_temp.td() - 363, 143.5, '{}', null),
('GIB30', 'GP26', pg_temp.td() - 340, 140.0, '{}', null),
('GIB31', 'GP26', pg_temp.td() - 280, 136.5, '{}', null),
('GIB32', 'GP26', pg_temp.td() - 188, 133.0, '{}', null),
('GIB33', 'GP26', pg_temp.td() - 97, 129.5, '{}', null),
('GIB34', 'GP27', pg_temp.td() - 755, 116, '{}', null),
('GIB35', 'GP27', pg_temp.td() - 723, 112.5, '{}', null),
('GIB36', 'GP27', pg_temp.td() - 700, 109.0, '{}', null),
('GIB37', 'GP27', pg_temp.td() - 640, 105.5, '{}', null),
('GIB38', 'GP27', pg_temp.td() - 548, 102.0, '{}', null),
('GIB39', 'GP27', pg_temp.td() - 458, 98.5, '{}', null),
('GIB40', 'GP27', pg_temp.td() - 365, 95.0, '{}', null),
('GIB41', 'GP27', pg_temp.td() + 0, 91.5, '{}', null),
('GIB42', 'GP28', pg_temp.td() - 95, 128, '{}', null),
('GIB43', 'GP28', pg_temp.td() - 55, 124.5, '{}', null),
('GIB44', 'GP28', pg_temp.td() - 32, 121.0, '{}', null),
('GIB45', 'GP28', pg_temp.td() + 0, 117.5, '{}', null),
('GIB46', 'GP29', pg_temp.td() - 45, 109, '{}', null),
('GIB47', 'GP29', pg_temp.td() - 14, 105.5, '{}', null),
('GIB48', 'GP32', pg_temp.td() - 5, 88, '{}', null),
('GIB49', 'GP33', pg_temp.td() - 10, 90, '{}', null),
('GIB50', 'GP34', pg_temp.td() - 12, 104, '{}', null),
('GIB51', 'GP35', pg_temp.td() - 35, 96, '{}', null),
('GIB52', 'GP35', pg_temp.td() - 20, 92.5, '{}', null),
('GIB53', 'GP35', pg_temp.td() - 6, 89.0, '{}', null),
('GIB54', 'GP36', pg_temp.td() - 90, 110, '{}', null),
('GIB55', 'GP36', pg_temp.td() - 70, 106.5, '{}', null),
('GIB56', 'GP36', pg_temp.td() - 56, 103.0, '{}', null);
insert into clinic_forms (id, patient_id, appointment_id, kind, date, timepoint, data, by_name, staff_id) select 'GCF_I' || substr(id, 3), id, null, 'intake', created_at, null, intake, 'Reception', 'r1' from patients where id like 'GP%';
insert into clinic_forms (id, patient_id, appointment_id, kind, date, timepoint, data, by_name, staff_id) values
('GCF1', 'GP08', 'GA8', 'labs', pg_temp.td() + 0, 'first', '{"v":{"hgb":"13.1","iron":"60","ferritin":"55","ca":"9.2","vitd":"18","b12":"300","albumin":"4.2","alt":"42","ast":"33","creat":"0.9","urea":"28","hba1c":"5.9","tsh":"2.1","chol":"205","ldl":"128"},"comment":"Vit D low: 50,000 IU weekly."}', 'Dr. Lab', 'lb1'),
('GCF2', 'GP08', 'GA8', 'questionnaire', pg_temp.td() + 0, null, '{"candidate": "Sleeve gastrectomy", "interestLevel": "Interested", "conclusion": "BMI over 40, good candidate.", "forDoctor": "Please explain the sleeve vs bypass."}', 'Dr. Mahmoud Saeed (assistant)', 'da1'),
('GCF3', 'GP09', 'GA11', 'labs', pg_temp.td() - 12, 'first', '{"v":{"hgb":"13.1","iron":"60","ferritin":"55","ca":"9.2","vitd":"18","b12":"300","albumin":"4.2","alt":"42","ast":"33","creat":"0.9","urea":"28","hba1c":"5.9","tsh":"2.1","chol":"205","ldl":"128"},"comment":"Vit D low: 50,000 IU weekly."}', 'Dr. Lab', 'lb1'),
('GCF4', 'GP09', 'GA11', 'questionnaire', pg_temp.td() - 12, null, '{"candidate": "Sleeve gastrectomy", "interestLevel": "Interested", "conclusion": "BMI over 40, good candidate.", "forDoctor": "Please explain the sleeve vs bypass."}', 'Dr. Mahmoud Saeed (assistant)', 'da1'),
('GCF5', 'GP10', 'GA12', 'labs', pg_temp.td() - 10, 'first', '{"v":{"hgb":"13.1","iron":"60","ferritin":"55","ca":"9.2","vitd":"18","b12":"300","albumin":"4.2","alt":"42","ast":"33","creat":"0.9","urea":"28","hba1c":"5.9","tsh":"2.1","chol":"205","ldl":"128"},"comment":"Vit D low: 50,000 IU weekly."}', 'Dr. Lab', 'lb1'),
('GCF6', 'GP10', 'GA12', 'questionnaire', pg_temp.td() - 10, null, '{"candidate": "Sleeve gastrectomy", "interestLevel": "Interested", "conclusion": "BMI over 40, good candidate.", "forDoctor": "Please explain the sleeve vs bypass."}', 'Dr. Mahmoud Saeed (assistant)', 'da1'),
('GCF7', 'GP11', 'GA13', 'labs', pg_temp.td() - 40, 'first', '{"v":{"hgb":"13.1","iron":"60","ferritin":"55","ca":"9.2","vitd":"18","b12":"300","albumin":"4.2","alt":"42","ast":"33","creat":"0.9","urea":"28","hba1c":"5.9","tsh":"2.1","chol":"205","ldl":"128"},"comment":"Vit D low: 50,000 IU weekly."}', 'Dr. Lab', 'lb1'),
('GCF8', 'GP11', 'GA13', 'questionnaire', pg_temp.td() - 40, null, '{"candidate": "Sleeve gastrectomy", "interestLevel": "Interested", "conclusion": "BMI over 40, good candidate.", "forDoctor": "Please explain the sleeve vs bypass."}', 'Dr. Mahmoud Saeed (assistant)', 'da1'),
('GCF9', 'GP12', 'GA14', 'labs', pg_temp.td() - 85, 'first', '{"v":{"hgb":"13.1","iron":"60","ferritin":"55","ca":"9.2","vitd":"18","b12":"300","albumin":"4.2","alt":"42","ast":"33","creat":"0.9","urea":"28","hba1c":"5.9","tsh":"2.1","chol":"205","ldl":"128"},"comment":"Vit D low: 50,000 IU weekly."}', 'Dr. Lab', 'lb1'),
('GCF10', 'GP12', 'GA14', 'questionnaire', pg_temp.td() - 85, null, '{"candidate": "Sleeve gastrectomy", "interestLevel": "Interested", "conclusion": "BMI over 40, good candidate.", "forDoctor": "Please explain the sleeve vs bypass."}', 'Dr. Mahmoud Saeed (assistant)', 'da1'),
('GCF11', 'GP13', 'GA15', 'labs', pg_temp.td() - 100, 'first', '{"v":{"hgb":"13.1","iron":"60","ferritin":"55","ca":"9.2","vitd":"18","b12":"300","albumin":"4.2","alt":"42","ast":"33","creat":"0.9","urea":"28","hba1c":"5.9","tsh":"2.1","chol":"205","ldl":"128"},"comment":"Vit D low: 50,000 IU weekly."}', 'Dr. Lab', 'lb1'),
('GCF12', 'GP13', 'GA15', 'questionnaire', pg_temp.td() - 100, null, '{"candidate": "Sleeve gastrectomy", "interestLevel": "Interested", "conclusion": "BMI over 40, good candidate.", "forDoctor": "Please explain the sleeve vs bypass."}', 'Dr. Mahmoud Saeed (assistant)', 'da1'),
('GCF13', 'GP14', 'GA16', 'labs', pg_temp.td() - 60, 'first', '{"v":{"hgb":"13.1","iron":"60","ferritin":"55","ca":"9.2","vitd":"18","b12":"300","albumin":"4.2","alt":"42","ast":"33","creat":"0.9","urea":"28","hba1c":"5.9","tsh":"2.1","chol":"205","ldl":"128"},"comment":"Vit D low: 50,000 IU weekly."}', 'Dr. Lab', 'lb1'),
('GCF14', 'GP14', 'GA16', 'questionnaire', pg_temp.td() - 60, null, '{"candidate": "Sleeve gastrectomy", "interestLevel": "Interested", "conclusion": "BMI over 40, good candidate.", "forDoctor": "Please explain the sleeve vs bypass."}', 'Dr. Mahmoud Saeed (assistant)', 'da1'),
('GCF15', 'GP15', 'GA17', 'labs', pg_temp.td() - 20, 'first', '{"v":{"hgb":"13.1","iron":"60","ferritin":"55","ca":"9.2","vitd":"18","b12":"300","albumin":"4.2","alt":"42","ast":"33","creat":"0.9","urea":"28","hba1c":"5.9","tsh":"2.1","chol":"205","ldl":"128"},"comment":"Vit D low: 50,000 IU weekly."}', 'Dr. Lab', 'lb1'),
('GCF16', 'GP15', 'GA17', 'questionnaire', pg_temp.td() - 20, null, '{"candidate": "Sleeve gastrectomy", "interestLevel": "Interested", "conclusion": "BMI over 40, good candidate.", "forDoctor": "Please explain the sleeve vs bypass."}', 'Dr. Mahmoud Saeed (assistant)', 'da1'),
('GCF17', 'GP16', 'GA19', 'labs', pg_temp.td() - 30, 'first', '{"v":{"hgb":"13.1","iron":"60","ferritin":"55","ca":"9.2","vitd":"18","b12":"300","albumin":"4.2","alt":"42","ast":"33","creat":"0.9","urea":"28","hba1c":"5.9","tsh":"2.1","chol":"205","ldl":"128"},"comment":"Vit D low: 50,000 IU weekly."}', 'Dr. Lab', 'lb1'),
('GCF18', 'GP16', 'GA19', 'questionnaire', pg_temp.td() - 30, null, '{"candidate": "Sleeve gastrectomy", "interestLevel": "Interested", "conclusion": "BMI over 40, good candidate.", "forDoctor": "Please explain the sleeve vs bypass."}', 'Dr. Mahmoud Saeed (assistant)', 'da1'),
('GCF19', 'GP17', 'GA22', 'labs', pg_temp.td() - 25, 'first', '{"v":{"hgb":"13.1","iron":"60","ferritin":"55","ca":"9.2","vitd":"18","b12":"300","albumin":"4.2","alt":"42","ast":"33","creat":"0.9","urea":"28","hba1c":"5.9","tsh":"2.1","chol":"205","ldl":"128"},"comment":"Vit D low: 50,000 IU weekly."}', 'Dr. Lab', 'lb1'),
('GCF20', 'GP17', 'GA22', 'questionnaire', pg_temp.td() - 25, null, '{"candidate": "Sleeve gastrectomy", "interestLevel": "Interested", "conclusion": "BMI over 40, good candidate.", "forDoctor": "Please explain the sleeve vs bypass."}', 'Dr. Mahmoud Saeed (assistant)', 'da1'),
('GCF21', 'GP21', 'GA27', 'labs', pg_temp.td() - 35, 'first', '{"v":{"hgb":"13.1","iron":"60","ferritin":"55","ca":"9.2","vitd":"18","b12":"300","albumin":"4.2","alt":"42","ast":"33","creat":"0.9","urea":"28","hba1c":"5.9","tsh":"2.1","chol":"205","ldl":"128"},"comment":"Vit D low: 50,000 IU weekly."}', 'Dr. Lab', 'lb1'),
('GCF22', 'GP21', 'GA27', 'questionnaire', pg_temp.td() - 35, null, '{"candidate": "Sleeve gastrectomy", "interestLevel": "Interested", "conclusion": "BMI over 40, good candidate.", "forDoctor": "Please explain the sleeve vs bypass."}', 'Dr. Mahmoud Saeed (assistant)', 'da1'),
('GCF23', 'GP22', 'GA30', 'labs', pg_temp.td() - 65, 'first', '{"v":{"hgb":"13.1","iron":"60","ferritin":"55","ca":"9.2","vitd":"18","b12":"300","albumin":"4.2","alt":"42","ast":"33","creat":"0.9","urea":"28","hba1c":"5.9","tsh":"2.1","chol":"205","ldl":"128"},"comment":"Vit D low: 50,000 IU weekly."}', 'Dr. Lab', 'lb1'),
('GCF24', 'GP22', 'GA30', 'questionnaire', pg_temp.td() - 65, null, '{"candidate": "Sleeve gastrectomy", "interestLevel": "Interested", "conclusion": "BMI over 40, good candidate.", "forDoctor": "Please explain the sleeve vs bypass."}', 'Dr. Mahmoud Saeed (assistant)', 'da1'),
('GCF25', 'GP22', 'GA32', 'nutrition', pg_temp.td() - 28, null, '{"weight": "129.5", "protein": "60", "water": "1.5 \u2013 2 L", "planGiven": "Soft", "comment": "Doing well"}', 'Dr. Amira Samy', 'nu1'),
('GCF26', 'GP22', 'GA33', 'nutrition', pg_temp.td() - 5, null, '{"weight": "126.0", "protein": "60", "water": "1.5 \u2013 2 L", "planGiven": "Soft", "comment": "Doing well"}', 'Dr. Amira Samy', 'nu1'),
('GCF27', 'GP23', 'GA35', 'labs', pg_temp.td() - 125, 'first', '{"v":{"hgb":"13.1","iron":"60","ferritin":"55","ca":"9.2","vitd":"18","b12":"300","albumin":"4.2","alt":"42","ast":"33","creat":"0.9","urea":"28","hba1c":"5.9","tsh":"2.1","chol":"205","ldl":"128"},"comment":"Vit D low: 50,000 IU weekly."}', 'Dr. Lab', 'lb1'),
('GCF28', 'GP23', 'GA35', 'questionnaire', pg_temp.td() - 125, null, '{"candidate": "Sleeve gastrectomy", "interestLevel": "Interested", "conclusion": "BMI over 40, good candidate.", "forDoctor": "Please explain the sleeve vs bypass."}', 'Dr. Mahmoud Saeed (assistant)', 'da1'),
('GCF29', 'GP23', 'GA37', 'nutrition', pg_temp.td() - 93, null, '{"weight": "108.5", "protein": "60", "water": "1.5 \u2013 2 L", "planGiven": "Soft", "comment": "Doing well"}', 'Dr. Amira Samy', 'nu1'),
('GCF30', 'GP23', 'GA38', 'nutrition', pg_temp.td() - 8, null, '{"weight": "105.0", "protein": "60", "water": "1.5 \u2013 2 L", "planGiven": "Soft", "comment": "Doing well"}', 'Dr. Amira Samy', 'nu1'),
('GCF31', 'GP24', 'GA39', 'labs', pg_temp.td() - 215, 'first', '{"v":{"hgb":"13.1","iron":"60","ferritin":"55","ca":"9.2","vitd":"18","b12":"300","albumin":"4.2","alt":"42","ast":"33","creat":"0.9","urea":"28","hba1c":"5.9","tsh":"2.1","chol":"205","ldl":"128"},"comment":"Vit D low: 50,000 IU weekly."}', 'Dr. Lab', 'lb1'),
('GCF32', 'GP24', 'GA39', 'questionnaire', pg_temp.td() - 215, null, '{"candidate": "Sleeve gastrectomy", "interestLevel": "Interested", "conclusion": "BMI over 40, good candidate.", "forDoctor": "Please explain the sleeve vs bypass."}', 'Dr. Mahmoud Saeed (assistant)', 'da1'),
('GCF33', 'GP24', 'GA42', 'nutrition', pg_temp.td() - 160, null, '{"weight": "132.0", "protein": "60", "water": "1.5 \u2013 2 L", "planGiven": "Soft", "comment": "Doing well"}', 'Dr. Amira Samy', 'nu1'),
('GCF34', 'GP24', 'GA43', 'nutrition', pg_temp.td() - 100, null, '{"weight": "128.5", "protein": "60", "water": "1.5 \u2013 2 L", "planGiven": "Soft", "comment": "Doing well"}', 'Dr. Amira Samy', 'nu1'),
('GCF35', 'GP25', 'GA44', 'labs', pg_temp.td() - 325, 'first', '{"v":{"hgb":"13.1","iron":"60","ferritin":"55","ca":"9.2","vitd":"18","b12":"300","albumin":"4.2","alt":"42","ast":"33","creat":"0.9","urea":"28","hba1c":"5.9","tsh":"2.1","chol":"205","ldl":"128"},"comment":"Vit D low: 50,000 IU weekly."}', 'Dr. Lab', 'lb1'),
('GCF36', 'GP25', 'GA44', 'questionnaire', pg_temp.td() - 325, null, '{"candidate": "Sleeve gastrectomy", "interestLevel": "Interested", "conclusion": "BMI over 40, good candidate.", "forDoctor": "Please explain the sleeve vs bypass."}', 'Dr. Mahmoud Saeed (assistant)', 'da1'),
('GCF37', 'GP25', 'GA47', 'nutrition', pg_temp.td() - 270, null, '{"weight": "114.0", "protein": "60", "water": "1.5 \u2013 2 L", "planGiven": "Soft", "comment": "Doing well"}', 'Dr. Amira Samy', 'nu1'),
('GCF38', 'GP25', 'GA48', 'nutrition', pg_temp.td() - 210, null, '{"weight": "110.5", "protein": "60", "water": "1.5 \u2013 2 L", "planGiven": "Soft", "comment": "Doing well"}', 'Dr. Amira Samy', 'nu1'),
('GCF39', 'GP26', 'GA49', 'labs', pg_temp.td() - 395, 'first', '{"v":{"hgb":"13.1","iron":"60","ferritin":"55","ca":"9.2","vitd":"18","b12":"300","albumin":"4.2","alt":"42","ast":"33","creat":"0.9","urea":"28","hba1c":"5.9","tsh":"2.1","chol":"205","ldl":"128"},"comment":"Vit D low: 50,000 IU weekly."}', 'Dr. Lab', 'lb1'),
('GCF40', 'GP26', 'GA49', 'questionnaire', pg_temp.td() - 395, null, '{"candidate": "Sleeve gastrectomy", "interestLevel": "Interested", "conclusion": "BMI over 40, good candidate.", "forDoctor": "Please explain the sleeve vs bypass."}', 'Dr. Mahmoud Saeed (assistant)', 'da1'),
('GCF41', 'GP26', 'GA53', 'nutrition', pg_temp.td() - 280, null, '{"weight": "136.5", "protein": "60", "water": "1.5 \u2013 2 L", "planGiven": "Soft", "comment": "Doing well"}', 'Dr. Amira Samy', 'nu1'),
('GCF42', 'GP26', 'GA54', 'labs', pg_temp.td() - 188, '6m', '{"v":{"hgb":"12.4","iron":"52","ferritin":"38","ca":"9.0","vitd":"28","b12":"280","albumin":"4.0","alt":"25","ast":"22","creat":"0.8","urea":"25","hba1c":"5.4","tsh":"2.0","chol":"170","ldl":"98"},"comment":"Good. Keep the vitamins."}', 'Dr. Lab', 'lb1'),
('GCF43', 'GP26', 'GA54', 'nutrition', pg_temp.td() - 188, null, '{"weight": "133.0", "protein": "60", "water": "1.5 \u2013 2 L", "planGiven": "Soft", "comment": "Doing well"}', 'Dr. Amira Samy', 'nu1'),
('GCF44', 'GP26', 'GA55', 'nutrition', pg_temp.td() - 97, null, '{"weight": "129.5", "protein": "60", "water": "1.5 \u2013 2 L", "planGiven": "Soft", "comment": "Doing well"}', 'Dr. Amira Samy', 'nu1'),
('GCF45', 'GP27', 'GA57', 'labs', pg_temp.td() - 755, 'first', '{"v":{"hgb":"13.1","iron":"60","ferritin":"55","ca":"9.2","vitd":"18","b12":"300","albumin":"4.2","alt":"42","ast":"33","creat":"0.9","urea":"28","hba1c":"5.9","tsh":"2.1","chol":"205","ldl":"128"},"comment":"Vit D low: 50,000 IU weekly."}', 'Dr. Lab', 'lb1'),
('GCF46', 'GP27', 'GA57', 'questionnaire', pg_temp.td() - 755, null, '{"candidate": "Sleeve gastrectomy", "interestLevel": "Interested", "conclusion": "BMI over 40, good candidate.", "forDoctor": "Please explain the sleeve vs bypass."}', 'Dr. Mahmoud Saeed (assistant)', 'da1'),
('GCF47', 'GP27', 'GA62', 'labs', pg_temp.td() - 548, '6m', '{"v":{"hgb":"12.4","iron":"52","ferritin":"38","ca":"9.0","vitd":"28","b12":"280","albumin":"4.0","alt":"25","ast":"22","creat":"0.8","urea":"25","hba1c":"5.4","tsh":"2.0","chol":"170","ldl":"98"},"comment":"Good. Keep the vitamins."}', 'Dr. Lab', 'lb1'),
('GCF48', 'GP27', 'GA64', 'labs', pg_temp.td() - 365, '1y', '{"v":{"hgb":"12.4","iron":"52","ferritin":"38","ca":"9.0","vitd":"28","b12":"280","albumin":"4.0","alt":"25","ast":"22","creat":"0.8","urea":"25","hba1c":"5.4","tsh":"2.0","chol":"170","ldl":"98"},"comment":"Good. Keep the vitamins."}', 'Dr. Lab', 'lb1'),
('GCF49', 'GP27', 'GA65', 'nutrition', pg_temp.td() + 0, null, '{"weight": "91.5", "protein": "60", "water": "1.5 \u2013 2 L", "planGiven": "Soft", "comment": "Doing well"}', 'Dr. Amira Samy', 'nu1'),
('GCF50', 'GP28', 'GA66', 'labs', pg_temp.td() - 95, 'first', '{"v":{"hgb":"13.1","iron":"60","ferritin":"55","ca":"9.2","vitd":"18","b12":"300","albumin":"4.2","alt":"42","ast":"33","creat":"0.9","urea":"28","hba1c":"5.9","tsh":"2.1","chol":"205","ldl":"128"},"comment":"Vit D low: 50,000 IU weekly."}', 'Dr. Lab', 'lb1'),
('GCF51', 'GP28', 'GA66', 'questionnaire', pg_temp.td() - 95, null, '{"candidate": "Sleeve gastrectomy", "interestLevel": "Interested", "conclusion": "BMI over 40, good candidate.", "forDoctor": "Please explain the sleeve vs bypass."}', 'Dr. Mahmoud Saeed (assistant)', 'da1'),
('GCF52', 'GP28', 'GA69', 'nutrition', pg_temp.td() - 32, null, '{"weight": "121.0", "protein": "60", "water": "1.5 \u2013 2 L", "planGiven": "Soft", "comment": "Doing well"}', 'Dr. Amira Samy', 'nu1'),
('GCF53', 'GP28', 'GA70', 'nutrition', pg_temp.td() + 0, null, '{"weight": "117.5", "protein": "60", "water": "1.5 \u2013 2 L", "planGiven": "Soft", "comment": "Doing well"}', 'Dr. Amira Samy', 'nu1'),
('GCF54', 'GP29', 'GA71', 'labs', pg_temp.td() - 45, 'first', '{"v":{"hgb":"13.1","iron":"60","ferritin":"55","ca":"9.2","vitd":"18","b12":"300","albumin":"4.2","alt":"42","ast":"33","creat":"0.9","urea":"28","hba1c":"5.9","tsh":"2.1","chol":"205","ldl":"128"},"comment":"Vit D low: 50,000 IU weekly."}', 'Dr. Lab', 'lb1'),
('GCF55', 'GP29', 'GA71', 'questionnaire', pg_temp.td() - 45, null, '{"candidate": "Sleeve gastrectomy", "interestLevel": "Interested", "conclusion": "BMI over 40, good candidate.", "forDoctor": "Please explain the sleeve vs bypass."}', 'Dr. Mahmoud Saeed (assistant)', 'da1'),
('GCF56', 'GP32', 'GA76', 'labs', pg_temp.td() - 5, 'first', '{"v":{"hgb":"13.1","iron":"60","ferritin":"55","ca":"9.2","vitd":"18","b12":"300","albumin":"4.2","alt":"42","ast":"33","creat":"0.9","urea":"28","hba1c":"5.9","tsh":"2.1","chol":"205","ldl":"128"},"comment":"Vit D low: 50,000 IU weekly."}', 'Dr. Lab', 'lb1'),
('GCF57', 'GP33', 'GA77', 'labs', pg_temp.td() - 10, 'first', '{"v":{"hgb":"13.1","iron":"60","ferritin":"55","ca":"9.2","vitd":"18","b12":"300","albumin":"4.2","alt":"42","ast":"33","creat":"0.9","urea":"28","hba1c":"5.9","tsh":"2.1","chol":"205","ldl":"128"},"comment":"Vit D low: 50,000 IU weekly."}', 'Dr. Lab', 'lb1'),
('GCF58', 'GP34', 'GA79', 'labs', pg_temp.td() - 12, 'first', '{"v":{"hgb":"13.1","iron":"60","ferritin":"55","ca":"9.2","vitd":"18","b12":"300","albumin":"4.2","alt":"42","ast":"33","creat":"0.9","urea":"28","hba1c":"5.9","tsh":"2.1","chol":"205","ldl":"128"},"comment":"Vit D low: 50,000 IU weekly."}', 'Dr. Lab', 'lb1'),
('GCF59', 'GP35', 'GA81', 'labs', pg_temp.td() - 35, 'first', '{"v":{"hgb":"13.1","iron":"60","ferritin":"55","ca":"9.2","vitd":"18","b12":"300","albumin":"4.2","alt":"42","ast":"33","creat":"0.9","urea":"28","hba1c":"5.9","tsh":"2.1","chol":"205","ldl":"128"},"comment":"Vit D low: 50,000 IU weekly."}', 'Dr. Lab', 'lb1'),
('GCF60', 'GP35', 'GA83', 'nutrition', pg_temp.td() - 6, null, '{"weight": "89.0", "protein": "60", "water": "1.5 \u2013 2 L", "planGiven": "Soft", "comment": "Doing well"}', 'Dr. Amira Samy', 'nu1'),
('GCF61', 'GP36', 'GA85', 'labs', pg_temp.td() - 90, 'first', '{"v":{"hgb":"13.1","iron":"60","ferritin":"55","ca":"9.2","vitd":"18","b12":"300","albumin":"4.2","alt":"42","ast":"33","creat":"0.9","urea":"28","hba1c":"5.9","tsh":"2.1","chol":"205","ldl":"128"},"comment":"Vit D low: 50,000 IU weekly."}', 'Dr. Lab', 'lb1');
insert into prescriptions (id, patient_id, date, by_name, status, lines) values
('GRX1', 'GP32', pg_temp.td() - 5, 'Dr. Ahmed El Masry', 'Active', '[{"name":"Omeprazole 40 mg","dose":"1 capsule","freq":"Once daily before breakfast","dur":"1 month","note":"Start 1 week before the capsule"},{"name":"Vitamin D 50,000 IU","dose":"1 capsule","freq":"Once a week","dur":"8 weeks","note":""}]'),
('GRX2', 'GP33', pg_temp.td() - 10, 'Dr. Ahmed El Masry', 'Active', '[{"name":"Omeprazole 40 mg","dose":"1 capsule","freq":"Once daily before breakfast","dur":"1 month","note":"Start 1 week before the capsule"},{"name":"Vitamin D 50,000 IU","dose":"1 capsule","freq":"Once a week","dur":"8 weeks","note":""}]'),
('GRX3', 'GP34', pg_temp.td() - 12, 'Dr. Ahmed El Masry', 'Active', '[{"name":"Omeprazole 40 mg","dose":"1 capsule","freq":"Once daily before breakfast","dur":"1 month","note":"Start 1 week before the capsule"},{"name":"Vitamin D 50,000 IU","dose":"1 capsule","freq":"Once a week","dur":"8 weeks","note":""}]'),
('GRX4', 'GP35', pg_temp.td() - 35, 'Dr. Ahmed El Masry', 'Active', '[{"name":"Omeprazole 40 mg","dose":"1 capsule","freq":"Once daily before breakfast","dur":"1 month","note":"Start 1 week before the capsule"},{"name":"Vitamin D 50,000 IU","dose":"1 capsule","freq":"Once a week","dur":"8 weeks","note":""}]'),
('GRX5', 'GP36', pg_temp.td() - 90, 'Dr. Ahmed El Masry', 'Active', '[{"name":"Omeprazole 40 mg","dose":"1 capsule","freq":"Once daily before breakfast","dur":"1 month","note":"Start 1 week before the capsule"},{"name":"Vitamin D 50,000 IU","dose":"1 capsule","freq":"Once a week","dur":"8 weeks","note":""}]');
insert into visit_steps (id, appointment_id, patient_id, date, station, seq, status, note, by_name, started_at, done_at) values
('GVS1', 'GA3', 'GP03', pg_temp.td(), 'lab', 1, 'In', null, 'Dr. Lab', now() - interval '12 minutes', null),
('GVS2', 'GA4', 'GP04', pg_temp.td(), 'lab', 1, 'Done', 'Samples taken', 'Dr. Lab', now() - interval '30 minutes', now() - interval '20 minutes'),
('GVS3', 'GA4', 'GP04', pg_temp.td(), 'inbody', 2, 'Waiting', null, null, null, null),
('GVS4', 'GA5', 'GP05', pg_temp.td(), 'lab', 1, 'Done', null, 'Dr. Lab', now() - interval '65 minutes', now() - interval '55 minutes'),
('GVS5', 'GA5', 'GP05', pg_temp.td(), 'inbody', 2, 'Done', 'Weight 99 kg, fat 44%', 'Dr. Mahmoud Saeed (assistant)', now() - interval '50 minutes', now() - interval '44 minutes'),
('GVS6', 'GA5', 'GP05', pg_temp.td(), 'assistant', 3, 'In', null, 'Dr. Mahmoud Saeed (assistant)', now() - interval '8 minutes', null),
('GVS7', 'GA6', 'GP06', pg_temp.td(), 'lab', 1, 'Done', null, 'Dr. Lab', now() - interval '95 minutes', now() - interval '85 minutes'),
('GVS8', 'GA6', 'GP06', pg_temp.td(), 'inbody', 2, 'Done', null, 'Dr. Mahmoud Saeed (assistant)', now() - interval '80 minutes', now() - interval '74 minutes'),
('GVS9', 'GA6', 'GP06', pg_temp.td(), 'assistant', 3, 'Done', 'Questionnaire done: sleeve candidate', 'Dr. Mahmoud Saeed (assistant)', now() - interval '70 minutes', now() - interval '55 minutes'),
('GVS10', 'GA6', 'GP06', pg_temp.td(), 'doctor', 4, 'Waiting', null, null, null, null),
('GVS11', 'GA7', 'GP07', pg_temp.td(), 'lab', 1, 'Skipped', 'Labs done outside: the patient brought the results', 'Dr. Lab', now() - interval '120 minutes', now() - interval '120 minutes'),
('GVS12', 'GA7', 'GP07', pg_temp.td(), 'inbody', 2, 'Done', null, 'Dr. Mahmoud Saeed (assistant)', now() - interval '115 minutes', now() - interval '108 minutes'),
('GVS13', 'GA7', 'GP07', pg_temp.td(), 'assistant', 3, 'Done', null, 'Dr. Mahmoud Saeed (assistant)', now() - interval '100 minutes', now() - interval '85 minutes'),
('GVS14', 'GA7', 'GP07', pg_temp.td(), 'doctor', 4, 'In', null, 'Dr. Ahmed El Masry', now() - interval '6 minutes', null),
('GVS15', 'GA8', 'GP08', pg_temp.td(), 'lab', 1, 'Done', null, 'Dr. Lab', now() - interval '180 minutes', now() - interval '170 minutes'),
('GVS16', 'GA8', 'GP08', pg_temp.td(), 'inbody', 2, 'Done', null, 'Dr. Mahmoud Saeed (assistant)', now() - interval '165 minutes', now() - interval '160 minutes'),
('GVS17', 'GA8', 'GP08', pg_temp.td(), 'assistant', 3, 'Done', null, 'Dr. Mahmoud Saeed (assistant)', now() - interval '155 minutes', now() - interval '140 minutes'),
('GVS18', 'GA8', 'GP08', pg_temp.td(), 'doctor', 4, 'Done', null, 'Dr. Ahmed El Masry', now() - interval '135 minutes', now() - interval '120 minutes'),
('GVS19', 'GA29', 'GP21', pg_temp.td(), 'inbody', 1, 'In', null, 'Dr. Mahmoud Saeed (assistant)', now() - interval '5 minutes', null),
('GVS20', 'GA56', 'GP26', pg_temp.td(), 'lab', 1, 'In', null, 'Dr. Lab', now() - interval '7 minutes', null),
('GVS21', 'GA65', 'GP27', pg_temp.td(), 'inbody', 1, 'Done', null, 'Dr. Mahmoud Saeed (assistant)', now() - interval '145 minutes', now() - interval '140 minutes'),
('GVS22', 'GA65', 'GP27', pg_temp.td(), 'nutrition', 2, 'Done', 'Stable weight, good habits', 'Dr. Amira Samy', now() - interval '135 minutes', now() - interval '110 minutes'),
('GVS23', 'GA70', 'GP28', pg_temp.td(), 'inbody', 1, 'Done', null, 'Dr. Mahmoud Saeed (assistant)', now() - interval '100 minutes', now() - interval '95 minutes'),
('GVS24', 'GA70', 'GP28', pg_temp.td(), 'assistant', 2, 'Done', null, 'Dr. Mahmoud Saeed (assistant)', now() - interval '90 minutes', now() - interval '80 minutes'),
('GVS25', 'GA70', 'GP28', pg_temp.td(), 'nutrition', 3, 'Done', null, 'Dr. Amira Samy', now() - interval '75 minutes', now() - interval '60 minutes'),
('GVS26', 'GA74', 'GP29', pg_temp.td(), 'inbody', 1, 'Done', null, 'Dr. Mahmoud Saeed (assistant)', now() - interval '45 minutes', now() - interval '40 minutes'),
('GVS27', 'GA74', 'GP29', pg_temp.td(), 'assistant', 2, 'Done', 'Doing well, mild nausea', 'Dr. Mahmoud Saeed (assistant)', now() - interval '35 minutes', now() - interval '22 minutes'),
('GVS28', 'GA75', 'GP31', pg_temp.td(), 'lab', 1, 'In', null, 'Dr. Lab', now() - interval '10 minutes', null),
('GVS29', 'GA80', 'GP34', pg_temp.td(), 'inbody', 1, 'Done', null, 'Dr. Mahmoud Saeed (assistant)', now() - interval '40 minutes', now() - interval '35 minutes'),
('GVS30', 'GA80', 'GP34', pg_temp.td(), 'doctor', 2, 'In', null, 'Dr. Ahmed El Masry', now() - interval '10 minutes', null);
insert into patient_posts (id, patient_id, text, context, by_name, by_role, staff_id, created_at, to_roles, seen_roles) values
('GPP1', 'GP10', 'Liked the sleeve, asked about the price in instalments.', 'Comment', 'Reception', 'reception', null, now() - interval '1 days', '{}', '{}'),
('GPP2', 'GP18', 'Did the labs outside, will send the results on WhatsApp.', 'Comment', 'Reception', 'reception', null, now() - interval '1 days', '{}', '{}');
insert into appointment_events (appointment_id, t, text, by_name) select id, coalesce(arrived_at, pg_temp.at(date, '10:00')) - interval '7 days', 'Booked', 'Reception' from appointments where id like 'GA%';
insert into appointment_events (appointment_id, t, text, by_name) select id, arrived_at, 'Checked in', 'Reception' from appointments where id like 'GA%' and arrived_at is not null;
insert into appointment_events (appointment_id, t, text, by_name) select id, case when date = pg_temp.td() then now() - interval '10 minutes' else arrived_at + interval '75 minutes' end, 'Visit finished', 'Dr. Ahmed El Masry' from appointments where id like 'GA%' and status = 'Done' and arrived_at is not null;
-- the existing test surgeries get a payment plan too
update packages set pay_plan = 'deposit_rest', deposit = 5000 where id in ('TK1','TK3','TK4');
update packages set pay_plan = 'deposit_half_rest', deposit = 5000 where id = 'TK2';

commit;
