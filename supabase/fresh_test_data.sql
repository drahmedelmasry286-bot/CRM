-- ================= FRESH TEST DATA =================
-- 1) Deletes ALL patients, leads, bookings, money and logs (the clinic setup stays:
--    doctors, services & prices, rooms, branches, hospitals, lab tests, medicines, payment methods, settings, templates).
-- 2) Keeps only Dr. Ahmed El Masry as a doctor and 6 test logins: Admin, Reception, Dr. Ahmed, the assistant, the lab and nutrition.
-- 3) Adds 4 complete test patients: 2 with a surgery coming up and 2 after surgery, each with everything filled
--    (intake, questionnaire, labs, InBody, nutrition, diet, prescriptions, comments, money, bookings).
--    New patients you create yourself. Dates are relative to the day you run it (Cairo time).
--    Needs migrations up to 0019.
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

-- ---------- 2. staff: 6 test logins ----------
insert into staff (id, name, role, email, phone, doctor_id, active, shift_from, shift_to)
select 'lb1', 'Dr. Lab', 'lab', 'lab@clinic.example', '01030014521', null, true, '09:00'::time, '17:00'::time
where exists (select 1 from pg_constraint where conname = 'staff_role_check' and pg_get_constraintdef(oid) like '%lab%')
on conflict (id) do nothing;
insert into staff (id, name, role, email, phone, doctor_id, active, shift_from, shift_to)
select 'nu1', 'Dr. Amira Samy', 'nutrition', 'nutrition@clinic.example', '01030014522', 'd1', true, '13:00'::time, '18:00'::time
where exists (select 1 from pg_constraint where conname = 'staff_role_check' and pg_get_constraintdef(oid) like '%nutrition%')
on conflict (id) do nothing;
update staff set active = (id in ('u1', 'r1', 'du1', 'da1', 'lb1', 'nu1'));
update staff set name = 'Dr. Mahmoud Saeed (assistant)', role = 'drassist', doctor_id = 'd1' where id = 'da1';
update staff set name = 'Clinic Admin', role = 'admin' where id = 'u1';
update staff set name = 'Reception', role = 'reception' where id = 'r1';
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

commit;
