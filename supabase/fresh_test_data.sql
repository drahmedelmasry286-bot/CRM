-- ================= FRESH TEST DATA =================
-- 1) Deletes ALL patients, leads, bookings, money and logs (the clinic setup stays:
--    doctors, services & prices, rooms, branches, hospitals, lab tests, medicines, payment methods, settings, templates).
-- 2) Leaves 3 staff logins active: Admin, Reception, Dr. Ahmed El Masry. Every other test login is switched off (not deleted).
-- 3) Adds a small set of test cases, one for each situation in the system. Dates are relative to the day you run it.
-- Run it in Supabase › SQL Editor. Run it again any time to start the test data over.

begin;
-- the clinic's today (Cairo time), so the test cases land on the right day
create or replace function pg_temp.td() returns date language sql stable as $$ select (now() at time zone 'Africa/Cairo')::date $$;

-- ---------- 1. wipe ----------
do $$ declare t text; begin
  -- empty every data table that exists (some only exist after later migrations)
  foreach t in array array['appointment_events','material_use','appointments','waitlist','tasks','payments','refunds','discounts','installments','packages','invoices',
    'inbody','measurements','lab_results','prescriptions','preop_assessments','postop_visits','doctor_notes','attachments','form_submissions','booking_requests',
    'lead_events','lead_calls','lead_callbacks','expenses','deposits','day_closings','wa_log','audit_log','notifications','action_state','doctor_delays','doctor_blocks'] loop
    if to_regclass('public.' || t) is not null then execute format('truncate table %I restart identity cascade', t); end if;
  end loop;
end $$;
update leads set patient_id = null;
delete from patients;
delete from leads;

-- ---------- 2. staff: 3 active test logins ----------
update staff set active = (id in ('u1', 'r1', 'du1'));
update staff set name = 'Clinic Admin', role = 'admin' where id = 'u1';
update staff set name = 'Reception', role = 'reception' where id = 'r1';
update staff set name = 'Dr. Ahmed El Masry', role = 'doctor', doctor_id = 'd1' where id = 'du1';

-- ---------- 3. test cases ----------
-- leads (call center)
insert into leads (id, name, phone, source, campaign, form, status, agent_id, scheduled_at, created_at) values
('TL1', 'Hoda Mahmoud',   '01011110001', 'Meta form', 'Sleeve – Cairo', '{"goal":"Lose 30 kg","weight":"112 kg"}', 'Booked',         null, null, now() - interval '9 days'),
('TL2', 'Nermeen Ali',    '01011110002', 'Meta form', 'Sleeve – Cairo', '{"goal":"Lose 20 kg","weight":"96 kg"}',  'New',            null, null, now() - interval '20 minutes'),
('TL3', 'Youssef Kamal',  '01011110003', 'Google',    'Search – Bypass', '{}',                                     'Contacted',      null, null, now() - interval '2 days'),
('TL4', 'Dina Fawzy',     '01011110004', 'Instagram', 'Balloon – Reels', '{"goal":"Balloon"}',                      'Booked',         null, null, now() - interval '1 day'),
('TL5', 'Mostafa Samy',   '01011110005', 'Call',      null,              '{}',                                     'Not interested', null, null, now() - interval '6 days');
insert into lead_events (lead_id, t, type, text, by_name) values
('TL1', now() - interval '9 days', 'lead', 'Lead came from Meta form', 'System'),
('TL1', now() - interval '8 days', 'booking', 'Consultation booked', 'Reception'),
('TL2', now() - interval '20 minutes', 'lead', 'Lead came from Meta form', 'System'),
('TL3', now() - interval '2 days', 'call', 'Answered · asked about the price of bypass', 'Reception'),
('TL4', now() - interval '1 day', 'booking', 'Consultation booked for tomorrow', 'Reception'),
('TL5', now() - interval '6 days', 'call', 'Not interested · too expensive', 'Reception');
insert into lead_calls (id, lead_id, t, outcome, duration_sec, comment, by_name) values
('TC1', 'TL3', now() - interval '2 days', 'Answered', 140, 'Wants bypass price, call back', 'Reception'),
('TC2', 'TL5', now() - interval '6 days', 'Not interested', 60, 'Too expensive', 'Reception');
insert into lead_callbacks (id, lead_id, agent_id, t, note, done) values
('TCB1', 'TL3', 'r1', (pg_temp.td() + time '13:00') at time zone 'Africa/Cairo', 'Call back with bypass price', false);

-- patients: one for every stage
insert into patients (id, file_no, name, phone, national_id, dob, gender, address, source, lead_id, doctor_id, stage, medical, created_at) values
('T1', 'T-001', 'Hoda Mahmoud',  '01011110001', '29001010100011', '1990-01-01', 'Female', 'Nasr City', 'Meta form', 'TL1', 'd1', 'Consultation', '{"height":"162","blood":"A+","allergies":"None","chronic":"None"}', pg_temp.td() - 1),
('T2', 'T-002', 'Karim Fathy',   '01011110006', '28805050100022', '1988-05-05', 'Male',   'Heliopolis', 'Friend',  null, 'd1', 'Follow-up',   '{"height":"178","blood":"O+","allergies":"None","chronic":"Hypertension"}', pg_temp.td() - 60),
('T3', 'T-003', 'Salma Youssef', '01011110007', '29507070100033', '1995-07-07', 'Female', 'Maadi',      'Instagram', null, 'd2', 'Sessions',   '{"height":"160","blood":"B+","allergies":"None","chronic":"None"}', pg_temp.td() - 25),
('T4', 'T-004', 'Mohamed Adel',  '01011110008', '28703030100044', '1987-03-03', 'Male',   'Giza',       'Google',  null, 'd1', 'Pre-op',      '{"height":"175","blood":"A-","allergies":"Penicillin","chronic":"Type 2 diabetes"}', pg_temp.td() - 15),
('T5', 'T-005', 'Rania Samir',   '01011110009', '29209090100055', '1992-09-09', 'Female', 'Sheikh Zayed', 'Meta form', null, 'd1', 'Pre-op',   '{"height":"165","blood":"O-","allergies":"None","chronic":"None"}', pg_temp.td() - 20),
('T6', 'T-006', 'Ahmed Nabil',   '01011110010', '28511110100066', '1985-11-11', 'Male',   'New Cairo',  'Friend',  null, 'd1', 'Post-op',     '{"height":"180","blood":"AB+","allergies":"None","chronic":"Sleep apnea"}', pg_temp.td() - 90),
('T7', 'T-007', 'Laila Hassan',  '01011110011', '29802020100077', '1998-02-02', 'Female', 'Mohandessin', 'TikTok', null, 'd2', 'Sessions',    '{"height":"158","blood":"A+","allergies":"None","chronic":"None"}', pg_temp.td() - 10),
('T8', 'T-008', 'Omar Tarek',    '01011110012', '29004040100088', '1990-04-04', 'Male',   'Dokki',      'Call',    null, 'd1', 'Consultation','{"height":"172","blood":"B-","allergies":"None","chronic":"None"}', pg_temp.td() - 55);
update leads set patient_id = 'T1' where id = 'TL1';

-- charges (debit) · created when surgery / sessions are created, or when a visit is checked in
insert into invoices (id, patient_id, item, doctor_id, price, date, appointment_id) values
('TI1', 'T2', 'Follow-up visit · today', 'd1', 400, pg_temp.td(), null),
('TI2', 'T3', 'Nutrition program (6 sessions)', 'd2', 2700, pg_temp.td() - 20, null),
('TI3', 'T4', 'Sleeve gastrectomy', 'd1', 120000, pg_temp.td() - 12, null),
('TI4', 'T5', 'Mini gastric bypass (MGB / OAGB)', 'd1', 130000, pg_temp.td() - 18, null),
('TI5', 'T6', 'Sleeve gastrectomy', 'd1', 120000, pg_temp.td() - 50, null),
('TI6', 'T7', 'InBody package (4 scans)', 'd2', 1000, pg_temp.td() - 9, null),
('TI7', 'T8', 'Consultation', 'd1', 800, pg_temp.td() - 50, null),
('TI8', 'T1', 'Consultation', 'd1', 800, pg_temp.td() - 1, null);
-- payments (credit) · any amount, not tied to a service
insert into payments (id, patient_id, invoice_id, date, amount, method, ref, by_name) values
('TP1', 'T3', null, pg_temp.td() - 20, 1500, 'Cash', 'RC-10001', 'Reception'),
('TP2', 'T4', null, pg_temp.td() - 12, 40000, 'InstaPay', 'RC-10002', 'Reception'),
('TP3', 'T5', null, pg_temp.td() - 18, 130000, 'Card', 'RC-10003', 'Reception'),
('TP4', 'T6', null, pg_temp.td() - 50, 100000, 'Card', 'RC-10004', 'Reception'),
('TP5', 'T6', null, pg_temp.td() - 30, 21000, 'Cash', 'RC-10005', 'Reception'),
('TP6', 'T7', null, pg_temp.td() - 9, 1500, 'Cash', 'RC-10006', 'Reception'),
('TP7', 'T8', null, pg_temp.td() - 50, 300, 'Cash', 'RC-10007', 'Reception'),
('TP8', 'T1', null, pg_temp.td() - 1, 800, 'Cash', 'RC-10008', 'Reception');
-- discounts: one approved, one waiting for the admin
insert into discounts (id, patient_id, date, amount, reason, status, by_name, decided_by, decided_at) values
('TD1', 'T8', pg_temp.td() - 50, 200, 'Returning patient', 'Approved', 'Reception', 'Clinic Admin', now() - interval '50 days'),
('TD2', 'T4', pg_temp.td() - 2, 5000, 'Package offer', 'Pending', 'Reception', null, null);

-- created services (packages)
insert into packages (id, patient_id, service_id, type, spec, doctor_id, session_count, price, invoice_id, created, status, approval, checks) values
('TK1', 'T3', 'pr13', 'Session', 'nut', 'd2', 6, 2700, 'TI2', pg_temp.td() - 20, 'Active', 'Not needed', '{}'),
('TK2', 'T4', 'pr2', 'Surgery', 'bar', 'd1', 1, 120000, 'TI3', pg_temp.td() - 12, 'Active', 'Pending', '{"consent": false, "anesth": false, "hospital": false, "fasting": false}'),
('TK3', 'T5', 'pr7', 'Surgery', 'bar', 'd1', 1, 130000, 'TI4', pg_temp.td() - 18, 'Active', 'Approved', '{"consent": true, "anesth": true, "hospital": true, "fasting": false}'),
('TK4', 'T6', 'pr2', 'Surgery', 'bar', 'd1', 1, 120000, 'TI5', pg_temp.td() - 50, 'Done', 'Approved', '{"consent": true, "anesth": true, "hospital": true, "fasting": true}'),
('TK5', 'T7', 'pr14', 'Session', 'inb', 'd2', 4, 1000, 'TI6', pg_temp.td() - 9, 'Active', 'Not needed', '{}');

-- bookings
insert into appointments (id, date, time, doctor_id, spec, patient_id, lead_id, name, phone, status, type, room_id, package_id, branch_id, service_id, hospital_id) values
-- today (Reception / Doctor queue)
('TA1', pg_temp.td(), '12:00', 'd1', 'bar', 'T1', 'TL1', 'Hoda Mahmoud', '01011110001', 'Done', 'Consultation', 'R1', null, 'BR1', 'pr1', null),
('TA2', pg_temp.td(), '12:30', 'd1', 'fu',  'T2', null, 'Karim Fathy', '01011110006', 'Arrived', 'Follow-up', 'R1', null, 'BR1', 'pr6', null),
('TA3', pg_temp.td(), '13:00', 'd1', 'bar', 'T8', null, 'Omar Tarek', '01011110012', 'Confirmed', 'Consultation', 'R1', null, 'BR1', 'pr1', null),
('TA4', pg_temp.td(), '14:00', 'd2', 'inb', 'T7', null, 'Laila Hassan', '01011110011', 'Booked', 'Session', 'R4', 'TK5', 'BR1', 'pr14', null),
-- tomorrow
('TA5', pg_temp.td() + 1, '11:00', 'd1', 'bar', null, 'TL4', 'Dina Fawzy', '01011110004', 'Booked', 'Consultation', 'R1', null, 'BR1', 'pr1', null),
('TA6', pg_temp.td() + 1, '13:00', 'd2', 'nut', 'T3', null, 'Salma Youssef', '01011110007', 'Booked', 'Session', 'R3', 'TK1', 'BR1', 'pr13', null),
-- sessions already done / missed
('TA7', pg_temp.td() - 14, '13:00', 'd2', 'nut', 'T3', null, 'Salma Youssef', '01011110007', 'Done', 'Session', 'R3', 'TK1', 'BR1', 'pr13', null),
('TA8', pg_temp.td() - 7, '13:00', 'd2', 'nut', 'T3', null, 'Salma Youssef', '01011110007', 'Done', 'Session', 'R3', 'TK1', 'BR1', 'pr13', null),
('TA9', pg_temp.td() - 1, '15:00', 'd2', 'inb', 'T7', null, 'Laila Hassan', '01011110011', 'No-show', 'Session', 'R4', 'TK5', 'BR1', 'pr14', null),
-- surgeries: one booked next week at Hospital 1, one done 40 days ago
('TA10', pg_temp.td() + 7, '10:00', 'd1', 'bar', 'T5', null, 'Rania Samir', '01011110009', 'Booked', 'Surgery', null, 'TK3', null, 'pr7', 'H1'),
('TA11', pg_temp.td() - 40, '10:00', 'd1', 'bar', 'T6', null, 'Ahmed Nabil', '01011110010', 'Done', 'Surgery', null, 'TK4', null, 'pr2', 'H1'),
-- post-op follow-up in 3 days, and an old consultation for T8
('TA12', pg_temp.td() + 3, '12:00', 'd1', 'fu', 'T6', null, 'Ahmed Nabil', '01011110010', 'Booked', 'Follow-up', 'R1', null, 'BR1', 'pr6', null),
('TA13', pg_temp.td() - 50, '12:00', 'd1', 'bar', 'T8', null, 'Omar Tarek', '01011110012', 'Done', 'Consultation', 'R1', null, 'BR1', 'pr1', null),
-- Branch 2
('TA14', pg_temp.td() + 2, '12:00', 'd3', 'bar', 'T2', null, 'Karim Fathy', '01011110006', 'Booked', 'Consultation', 'R7', null, 'BR2', 'pr1', null);
update invoices set appointment_id = 'TA2' where id = 'TI1';
update invoices set appointment_id = 'TA1' where id = 'TI8';
update invoices set appointment_id = 'TA13' where id = 'TI7';
insert into appointment_events (appointment_id, t, text, by_name)
select id, created_at, 'Booked', 'Reception' from appointments;
insert into appointment_events (appointment_id, t, text, by_name) values
('TA1', now() - interval '2 hours', 'Checked in', 'Reception'), ('TA1', now() - interval '100 minutes', 'Sent in to doctor', 'Reception'), ('TA1', now() - interval '80 minutes', 'Visit finished', 'Dr. Ahmed El Masry'),
('TA2', now() - interval '10 minutes', 'Checked in', 'Reception');

-- doctor busy block today
insert into doctor_blocks (id, doctor_id, date, time_from, time_to, reason) values ('TB1', 'd1', pg_temp.td(), '16:00', '17:00', 'Meeting');

-- waiting list: one general, one for an exact booked time (tomorrow 11:00 is Dina's)
insert into waitlist (id, patient_id, doctor_id, spec, type, pref, from_date, priority, note, status, name, phone, want_time, branch_id) values
('TW1', 'T8', 'd1', 'fu', 'Follow-up', 'Mornings', pg_temp.td(), 'Normal', 'Works after 3 pm', 'Waiting', 'Omar Tarek', '01011110012', null, null),
('TW2', null, 'd1', 'bar', 'Consultation', 'Wants 11:00', pg_temp.td() + 1, 'High', 'Can only come at 11', 'Waiting', 'Nermeen Ali', '01011110002', '11:00', 'BR1'),
('TW3', 'T3', 'd2', 'nut', 'Session', 'Any time', pg_temp.td(), 'Normal', 'Nutrition program · wants an earlier session', 'Waiting', 'Salma Youssef', '01011110007', null, null);

-- results for the post-op patient (T6)
insert into inbody (id, patient_id, date, weight, data, note) values
('TIB1', 'T6', pg_temp.td() - 45, 132, '{"fat": 44, "muscle": 38}', 'Pre-op baseline'),
('TIB2', 'T6', pg_temp.td() - 20, 121, '{"fat": 41, "muscle": 37}', '3 weeks after surgery'),
('TIB3', 'T6', pg_temp.td() - 2, 114, '{"fat": 38, "muscle": 36.5}', 'Follow-up'),
('TIB4', 'T3', pg_temp.td() - 20, 92, '{"fat": 39, "muscle": 26}', 'Start of program'),
('TIB5', 'T3', pg_temp.td() - 7, 89, '{"fat": 37, "muscle": 26.2}', null);
insert into measurements (id, patient_id, date, by_name, v) values
('TMS1', 'T6', pg_temp.td() - 45, 'Reception', '{"waist":"128","hips":"126","neck":"45"}'),
('TMS2', 'T6', pg_temp.td() - 2, 'Reception', '{"waist":"116","hips":"119","neck":"42"}');
insert into lab_results (id, patient_id, date, timepoint, lab, by_name, values) values
('TLR1', 'T6', pg_temp.td() - 44, 'Pre-op', 'Alfa Lab', 'Dr. Ahmed El Masry', '{"hgb":"14.1","ferritin":"80","vitd":"14","b12":"300","alb":"4.2","alt":"52","hba1c":"6.1"}'),
('TLR2', 'T6', pg_temp.td() - 10, '1 month', 'Alfa Lab', 'Dr. Ahmed El Masry', '{"hgb":"13.2","ferritin":"62","vitd":"22","b12":"280","alb":"3.9","alt":"38","hba1c":"5.6"}'),
('TLR3', 'T4', pg_temp.td() - 10, 'Pre-op', 'Al Borg', 'Dr. Ahmed El Masry', '{"hgb":"12.9","ferritin":"40","vitd":"11","hba1c":"7.9","alt":"60"}');
insert into prescriptions (id, patient_id, date, by_name, status, lines) values
('TRX1', 'T6', pg_temp.td() - 40, 'Dr. Ahmed El Masry', 'Active', '[{"name":"Omeprazole 40 mg","dose":"1 capsule","freq":"Once daily before breakfast","dur":"3 months","note":""},{"name":"Bariatric multivitamin","dose":"1 tablet","freq":"Once daily","dur":"Lifelong","note":""}]');
insert into doctor_notes (id, patient_id, t, by_name, context, text) values
('TN1', 'T6', now() - interval '20 days', 'Dr. Ahmed El Masry', 'Note', 'Healing well. Move to soft diet, walk 30 minutes a day.'),
('TN2', 'T4', now() - interval '10 days', 'Dr. Ahmed El Masry', 'Note', 'HbA1c 7.9: needs diabetes control before surgery.');

-- follow-up tasks
insert into tasks (id, patient_id, type, due, status, owner_id, note) values
('TT1', 'T6', 'WhatsApp check-in', pg_temp.td() - 2, 'open', 'r1', '6-week post-op check'),
('TT2', 'T4', 'Call about surgery date', pg_temp.td(), 'open', 'r1', 'Hospital to confirm the date'),
('TT3', 'T3', 'Diet follow-up call', pg_temp.td() + 2, 'open', 'r1', null);

-- intake forms filled by patients from the link
insert into form_submissions (id, at, channel, status, lang, data) values
('TF1', now() - interval '40 minutes', 'Patient form link (WhatsApp)', 'new', 'ar', '{"name":"Nermeen Ali","phone":"01011110002","gender":"Female","dob":"1993-06-12","address":"Nasr City","height":"163","weight":"96","blood":"A+","allergies":"None","prevOps":"No","ops":[],"chronicYN":"No","chronic":"","heard":["Facebook"]}'),
('TF2', now() - interval '1 day', 'Patient form link', 'new', 'en', '{"name":"Youssef Kamal","phone":"01011110003","gender":"Male","dob":"1984-02-20","address":"Giza","height":"176","weight":"128","blood":"","allergies":"Aspirin","prevOps":"Yes","ops":[["Appendectomy","2010"]],"chronicYN":"Yes","chronic":"Hypertension · Concor 5 mg","heard":["Google search"]}'),
('TF3', now() - interval '2 days', 'Patient form link', 'used', 'ar', '{"name":"Hoda Mahmoud","phone":"01011110001","gender":"Female","dob":"1990-01-01","height":"162","weight":"112","prevOps":"No","chronicYN":"No","heard":["Facebook"]}');
update form_submissions set patient_id = 'T1' where id = 'TF3';

-- expenses
insert into expenses (id, date, type, amount, description, by_name) values
('TE1', pg_temp.td(), 'Supplies', 1200, 'Gloves and gauze', 'Reception'),
('TE2', pg_temp.td() - 3, 'Utilities', 3500, 'Electricity', 'Clinic Admin');

commit;
