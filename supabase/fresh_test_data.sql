-- ================= FRESH TEST DATA =================
-- 1) Deletes ALL patients, leads, bookings, money and logs (the clinic setup stays:
--    doctors, services & prices, rooms, branches, hospitals, lab tests, medicines, payment methods, settings, templates).
-- 2) Leaves 3 staff logins active: Admin, Reception, Dr. Ahmed El Masry. Every other test login is switched off (not deleted).
-- 3) Adds test cases for every doctor today, tomorrow and the day after, each in a different situation.
--    Dates are relative to the day you run it (Cairo time). Test doctors work every day except Friday.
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

-- ---------- 2. staff: 3 active test logins ----------
insert into staff (id, name, role, email, phone, doctor_id, active, shift_from, shift_to)
select 'lb1', 'Dr. Lab', 'lab', 'lab@clinic.example', '01030014521', null, true, '09:00'::time, '17:00'::time
where exists (select 1 from pg_constraint where conname = 'staff_role_check' and pg_get_constraintdef(oid) like '%lab%')
on conflict (id) do nothing;
insert into staff (id, name, role, email, phone, doctor_id, active, shift_from, shift_to)
select 'nu1', 'Dr. Amira Samy', 'nutrition', 'nutrition@clinic.example', '01030014522', 'd1', true, '13:00'::time, '18:00'::time
where exists (select 1 from pg_constraint where conname = 'staff_role_check' and pg_get_constraintdef(oid) like '%nutrition%')
on conflict (id) do nothing;
update staff set active = (id in ('u1', 'r1', 'du1', 'da1', 'lb1', 'nu1'));
update staff set name = 'InBody Assistant', role = 'drassist', doctor_id = 'd1' where id = 'da1';
update staff set name = 'Clinic Admin', role = 'admin' where id = 'u1';
update staff set name = 'Reception', role = 'reception' where id = 'r1';
update staff set name = 'Dr. Ahmed El Masry', role = 'doctor', doctor_id = 'd1' where id = 'du1';

-- ---------- 3. test schedules (every day except Friday, so every test day has cases) ----------
update doctors set active = true, branches = '{}', schedule = '{"appt":{"days":{"0":[10,15],"1":[10,15],"2":[10,15],"3":[10,15],"4":[10,15],"5":null,"6":[10,15]},"slot":30},"session":{"days":{"0":[15,18],"1":[15,18],"2":[15,18],"3":[15,18],"4":[15,18],"5":null,"6":[15,18]},"slot":30},"surgery":{"days":{"0":[8,10],"1":[8,10],"2":[8,10],"3":[8,10],"4":[8,10],"5":null,"6":[8,10]},"slot":120}}' where id = 'd1';
update doctors set active = true, branches = '{}', schedule = '{"appt":{"days":{},"slot":30},"session":{"days":{"0":[11,19],"1":[11,19],"2":[11,19],"3":[11,19],"4":[11,19],"5":null,"6":[11,19]},"slot":30},"surgery":{"days":{},"slot":120}}' where id = 'd2';
update doctors set active = true, branches = '{}', schedule = '{"appt":{"days":{"0":[12,17],"1":[12,17],"2":[12,17],"3":[12,17],"4":[12,17],"5":null,"6":[12,17]},"slot":30},"session":{"days":{"0":[17,20],"1":[17,20],"2":[17,20],"3":[17,20],"4":[17,20],"5":null,"6":[17,20]},"slot":30},"surgery":{"days":{"0":[8,10],"1":[8,10],"2":[8,10],"3":[8,10],"4":[8,10],"5":null,"6":[8,10]},"slot":120}}' where id = 'd3';

-- ---------- 4. leads (call center) ----------
insert into leads (id, name, phone, source, campaign, form, status, agent_id, created_at) values
('TL1', 'Hoda Mahmoud',  '01011110001', 'Meta form', 'Sleeve – Cairo',  '{"goal":"Lose 30 kg","weight":"112 kg"}', 'Booked',         null, now() - interval '9 days'),
('TL2', 'Nermeen Ali',   '01011110002', 'Meta form', 'Sleeve – Cairo',  '{"goal":"Lose 20 kg","weight":"96 kg"}',  'New',            null, now() - interval '20 minutes'),
('TL3', 'Youssef Kamal', '01011110003', 'Google',    'Search – Bypass', '{}',                                       'Contacted',      null, now() - interval '2 days'),
('TL4', 'Dina Fawzy',    '01011110004', 'Instagram', 'Balloon – Reels', '{"goal":"Balloon"}',                       'Booked',         null, now() - interval '1 day'),
('TL5', 'Mostafa Samy',  '01011110005', 'Call',      null,              '{}',                                       'Not interested', null, now() - interval '6 days'),
('TL6', 'Ahmed Samy',    '01011110020', 'Walk-in',   null,              '{}',                                       'Booked',         null, now() - interval '3 hours'),
('TL7', 'Mariam Saad',   '01011110021', 'Meta form', 'MGB – Giza',      '{"goal":"Bypass"}',                        'Booked',         null, now() - interval '2 days'),
('TL8', 'Karim Lotfy',   '01011110022', 'Google',    'Search – Sleeve', '{}',                                       'Booked',         null, now() - interval '1 day'),
('TL9', 'Sara Mounir',   '01011110023', 'TikTok',    'Before & after',  '{}',                                       'New',            null, now() - interval '3 hours');
insert into lead_events (lead_id, t, type, text, by_name) values
('TL1', now() - interval '9 days', 'lead', 'Lead came from Meta form', 'System'), ('TL1', now() - interval '8 days', 'booking', 'Consultation booked', 'Reception'),
('TL2', now() - interval '20 minutes', 'lead', 'Lead came from Meta form', 'System'),
('TL3', now() - interval '2 days', 'call', 'Answered · asked about the price of bypass', 'Reception'),
('TL4', now() - interval '1 day', 'booking', 'Consultation booked for tomorrow', 'Reception'),
('TL5', now() - interval '6 days', 'call', 'Not interested · too expensive', 'Reception'),
('TL6', now() - interval '3 hours', 'booking', 'Walk-in · consultation booked for today', 'Reception'),
('TL7', now() - interval '2 days', 'booking', 'Consultation booked at Branch 2', 'Reception'),
('TL8', now() - interval '1 day', 'booking', 'Consultation booked for the day after tomorrow', 'Reception'),
('TL9', now() - interval '3 hours', 'lead', 'Lead came from TikTok', 'System');
insert into lead_calls (id, lead_id, t, outcome, duration_sec, comment, by_name) values
('TC1', 'TL3', now() - interval '2 days', 'Answered', 140, 'Wants bypass price, call back', 'Reception'),
('TC2', 'TL5', now() - interval '6 days', 'Not interested', 60, 'Too expensive', 'Reception'),
('TC3', 'TL9', now() - interval '2 hours', 'No answer', 0, null, 'Reception');
insert into lead_callbacks (id, lead_id, agent_id, t, note, done) values
('TCB1', 'TL3', 'r1', (pg_temp.td() + time '13:00') at time zone 'Africa/Cairo', 'Call back with bypass price', false),
('TCB2', 'TL9', 'r1', (pg_temp.td() + time '17:00') at time zone 'Africa/Cairo', 'Try again in the evening', false);

-- ---------- 5. patients ----------
insert into patients (id, file_no, name, phone, national_id, dob, gender, address, source, lead_id, doctor_id, stage, medical, created_at) values
('T1',  'T-001', 'Hoda Mahmoud',  '01011110001', '29001010100011', '1990-01-01', 'Female', 'Nasr City',    'Meta form', 'TL1', 'd1', 'Consultation', '{"height":"162","blood":"A+","allergies":"None","chronic":"None"}', pg_temp.td() - 1),
('T2',  'T-002', 'Karim Fathy',   '01011110006', '28805050100022', '1988-05-05', 'Male',   'Heliopolis',   'Friend',    null,  'd1', 'Follow-up',    '{"height":"178","blood":"O+","allergies":"None","chronic":"Hypertension"}', pg_temp.td() - 60),
('T3',  'T-003', 'Salma Youssef', '01011110007', '29507070100033', '1995-07-07', 'Female', 'Maadi',        'Instagram', null,  'd2', 'Sessions',     '{"height":"160","blood":"B+","allergies":"None","chronic":"None"}', pg_temp.td() - 25),
('T4',  'T-004', 'Mohamed Adel',  '01011110008', '28703030100044', '1987-03-03', 'Male',   'Giza',         'Google',    null,  'd1', 'Pre-op',       '{"height":"175","blood":"A-","allergies":"Penicillin","chronic":"Type 2 diabetes"}', pg_temp.td() - 15),
('T5',  'T-005', 'Rania Samir',   '01011110009', '29209090100055', '1992-09-09', 'Female', 'Sheikh Zayed', 'Meta form', null,  'd1', 'Pre-op',       '{"height":"165","blood":"O-","allergies":"None","chronic":"None"}', pg_temp.td() - 20),
('T6',  'T-006', 'Ahmed Nabil',   '01011110010', '28511110100066', '1985-11-11', 'Male',   'New Cairo',    'Friend',    null,  'd1', 'Post-op',      '{"height":"180","blood":"AB+","allergies":"None","chronic":"Sleep apnea"}', pg_temp.td() - 90),
('T7',  'T-007', 'Laila Hassan',  '01011110011', '29802020100077', '1998-02-02', 'Female', 'Mohandessin',  'TikTok',    null,  'd2', 'Sessions',     '{"height":"158","blood":"A+","allergies":"None","chronic":"None"}', pg_temp.td() - 10),
('T8',  'T-008', 'Omar Tarek',    '01011110012', '29004040100088', '1990-04-04', 'Male',   'Dokki',        'Call',      null,  'd1', 'Consultation', '{"height":"172","blood":"B-","allergies":"None","chronic":"None"}', pg_temp.td() - 55),
('T9',  'T-009', 'Nadia Fouad',   '01011110013', '29106060100099', '1991-06-06', 'Female', 'Zamalek',      'Instagram', null,  'd1', 'Consultation', '{"height":"167","blood":"A+","allergies":"None","chronic":"None"}', pg_temp.td() - 5),
('T10', 'T-010', 'Sherif Gamal',  '01011110014', '28408080100100', '1984-08-08', 'Male',   'October',      'Friend',    null,  'd1', 'Post-op',      '{"height":"176","blood":"O+","allergies":"None","chronic":"None"}', pg_temp.td() - 200),
('T11', 'T-011', 'Mai Ezzat',     '01011110015', '29610100100111', '1996-10-10', 'Female', 'Shoubra',      'Meta form', null,  'd1', 'Follow-up',    '{"height":"161","blood":"B+","allergies":"None","chronic":"None"}', pg_temp.td() - 40),
('T12', 'T-012', 'Hany Mostafa',  '01011110016', '28912120100122', '1989-12-12', 'Male',   'Abbasia',      'Google',    null,  'd2', 'Sessions',     '{"height":"174","blood":"A-","allergies":"None","chronic":"None"}', pg_temp.td() - 8),
('T13', 'T-013', 'Yara Adel',     '01011110017', '29303030100133', '1993-03-03', 'Female', 'Rehab',        'Meta form', null,  'd3', 'Post-op',      '{"height":"163","blood":"O+","allergies":"None","chronic":"None"}', pg_temp.td() - 30),
('T14', 'T-014', 'Tamer Saeed',   '01011110018', '28707070100144', '1987-07-07', 'Male',   'Ain Shams',    'Call',      null,  'd3', 'Consultation', '{"height":"181","blood":"B+","allergies":"None","chronic":"Hypertension"}', pg_temp.td() - 3),
('T15', 'T-015', 'Rasha Kamel',   '01011110019', '29409090100155', '1994-09-09', 'Female', 'Haram',        'Instagram', null,  'd3', 'Consultation', '{"height":"159","blood":"A+","allergies":"Shellfish","chronic":"None"}', pg_temp.td() - 1),
('T16', 'T-016', 'Waleed Samir',  '01011110024', '28601010100166', '1986-01-01', 'Male',   'Giza',         'Friend',    null,  'd3', 'Consultation', '{"height":"179","blood":"O-","allergies":"None","chronic":"None"}', pg_temp.td() - 2),
('T17', 'T-017', 'Noha Ibrahim',  '01011110025', '29502020100177', '1995-02-02', 'Female', 'Maadi',        'TikTok',    null,  'd3', 'Post-op',      '{"height":"164","blood":"AB-","allergies":"None","chronic":"None"}', pg_temp.td() - 70),
('T18', 'T-018', 'Ola Hassan',    '01011110026', '29705050100188', '1997-05-05', 'Female', 'Nasr City',    'Instagram', null,  'd2', 'Sessions',     '{"height":"157","blood":"B-","allergies":"None","chronic":"None"}', pg_temp.td() - 6);
update leads set patient_id = 'T1' where id = 'TL1';

-- ---------- 6. created sessions & surgeries (each one charged when created) ----------
insert into invoices (id, patient_id, item, doctor_id, price, date) values
('TI2',  'T3',  'Nutrition program (6 sessions)', 'd2', 2700, pg_temp.td() - 20),
('TI3',  'T4',  'Sleeve gastrectomy', 'd1', 120000, pg_temp.td() - 12),
('TI4',  'T5',  'Mini gastric bypass (MGB / OAGB)', 'd1', 130000, pg_temp.td() - 18),
('TI5',  'T6',  'Sleeve gastrectomy', 'd1', 120000, pg_temp.td() - 50),
('TI6',  'T7',  'InBody package (4 scans)', 'd2', 1000, pg_temp.td() - 9),
('TI9',  'T4',  'Upper GI endoscopy', 'd1', 6000, pg_temp.td() - 5),
('TI10', 'T10', 'Balloon removal', 'd1', 12000, pg_temp.td() - 3),
('TI11', 'T12', 'Nutrition session · 2 sessions', 'd2', 1000, pg_temp.td() - 8),
('TI12', 'T13', 'Sleeve gastrectomy', 'd3', 120000, pg_temp.td() - 30),
('TI13', 'T17', 'Post-op follow-up session · 3 sessions', 'd3', 1200, pg_temp.td() - 60),
('TI14', 'T18', 'Nutrition session', 'd2', 500, pg_temp.td() - 6),
('TI15', 'T18', 'InBody scan', 'd2', 300, pg_temp.td() - 6),
('TI16', 'T6',  'InBody scan', 'd2', 300, pg_temp.td() - 2),
('TI17', 'T9',  'Upper GI endoscopy', 'd1', 6000, pg_temp.td() - 1);
insert into packages (id, patient_id, service_id, type, spec, doctor_id, session_count, price, invoice_id, created, status, approval, checks) values
('TK1',  'T3',  'pr13', 'Session', 'nut',  'd2', 6, 2700,   'TI2',  pg_temp.td() - 20, 'Active', 'Not needed', '{}'),
('TK2',  'T4',  'pr2',  'Surgery', 'bar',  'd1', 1, 120000, 'TI3',  pg_temp.td() - 12, 'Active', 'Pending',  '{"consent": false, "anesth": false, "hospital": false, "fasting": false}'),
('TK3',  'T5',  'pr7',  'Surgery', 'bar',  'd1', 1, 130000, 'TI4',  pg_temp.td() - 18, 'Active', 'Approved', '{"consent": true, "anesth": true, "hospital": true, "fasting": false}'),
('TK4',  'T6',  'pr2',  'Surgery', 'bar',  'd1', 1, 120000, 'TI5',  pg_temp.td() - 50, 'Done',   'Approved', '{"consent": true, "anesth": true, "hospital": true, "fasting": true}'),
('TK5',  'T7',  'pr14', 'Session', 'inb',  'd2', 4, 1000,   'TI6',  pg_temp.td() - 9,  'Active', 'Not needed', '{}'),
('TK6',  'T4',  'pr12', 'Session', 'endo', 'd1', 1, 6000,   'TI9',  pg_temp.td() - 5,  'Active', 'Not needed', '{}'),
('TK7',  'T10', 'pr11', 'Session', 'endo', 'd1', 1, 12000,  'TI10', pg_temp.td() - 3,  'Active', 'Not needed', '{}'),
('TK8',  'T12', 'pr4',  'Session', 'nut',  'd2', 2, 1000,   'TI11', pg_temp.td() - 8,  'Active', 'Not needed', '{}'),
('TK9',  'T13', 'pr2',  'Surgery', 'bar',  'd3', 1, 120000, 'TI12', pg_temp.td() - 30, 'Active', 'Approved', '{"consent": true, "anesth": true, "hospital": true, "fasting": true}'),
('TK10', 'T17', 'pr15', 'Session', 'fu',   'd3', 3, 1200,   'TI13', pg_temp.td() - 60, 'Active', 'Not needed', '{}'),
('TK11', 'T18', 'pr4',  'Session', 'nut',  'd2', 1, 500,    'TI14', pg_temp.td() - 6,  'Active', 'Not needed', '{}'),
('TK12', 'T18', 'pr5',  'Session', 'inb',  'd2', 1, 300,    'TI15', pg_temp.td() - 6,  'Active', 'Not needed', '{}'),
('TK13', 'T6',  'pr5',  'Session', 'inb',  'd2', 1, 300,    'TI16', pg_temp.td() - 2,  'Active', 'Not needed', '{}'),
('TK14', 'T9',  'pr12', 'Session', 'endo', 'd1', 1, 6000,   'TI17', pg_temp.td() - 1,  'Active', 'Not needed', '{}');

-- ---------- 7. bookings: every doctor, today (D0), tomorrow (D1), day after (D2), all different ----------
insert into appointments (id, date, time, doctor_id, spec, patient_id, lead_id, name, phone, status, type, room_id, package_id, branch_id, service_id, hospital_id) values
-- Dr. Ahmed El Masry · today
('A1D0a', pg_temp.td(), '10:00', 'd1', 'bar', 'T1',  'TL1', 'Hoda Mahmoud',  '01011110001', 'Done',        'Consultation', 'R1', null,   'BR1', 'pr1',  null),
('A1D0b', pg_temp.td(), '10:30', 'd1', 'fu',  'T11', null,  'Mai Ezzat',     '01011110015', 'With doctor', 'Follow-up',    'R1', null,   'BR1', 'pr6',  null),
('A1D0c', pg_temp.td(), '11:00', 'd1', 'fu',  'T2',  null,  'Karim Fathy',   '01011110006', 'Arrived',     'Follow-up',    'R1', null,   'BR1', 'pr6',  null),
('A1D0d', pg_temp.td(), '11:30', 'd1', 'bar', 'T8',  null,  'Omar Tarek',    '01011110012', 'Confirmed',   'Consultation', 'R1', null,   'BR1', 'pr1',  null),
('A1D0e', pg_temp.td(), '12:00', 'd1', 'bar', null,  'TL6', 'Ahmed Samy',    '01011110020', 'Booked',      'Consultation', 'R1', null,   'BR1', 'pr1',  null),
('A1D0f', pg_temp.td(), '12:30', 'd1', 'bar', 'T9',  null,  'Nadia Fouad',   '01011110013', 'Cancelled',   'Consultation', 'R1', null,   'BR1', 'pr1',  null),
('A1D0g', pg_temp.td(), '13:00', 'd1', 'fu',  'T6',  null,  'Ahmed Nabil',   '01011110010', 'No-show',     'Follow-up',    'R1', null,   'BR1', 'pr6',  null),
('A1D0h', pg_temp.td(), '15:00', 'd1', 'endo','T4',  null,  'Mohamed Adel',  '01011110008', 'Booked',      'Session',      'R5', 'TK6',  'BR1', 'pr12', null),
-- Dr. Ahmed El Masry · tomorrow
('A1D1a', pg_temp.td() + 1, '10:00', 'd1', 'bar', null,  'TL4', 'Dina Fawzy',    '01011110004', 'Booked',    'Consultation', 'R1', null,   'BR1', 'pr1',  null),
('A1D1b', pg_temp.td() + 1, '10:30', 'd1', 'fu',  'T6',  null,  'Ahmed Nabil',   '01011110010', 'Confirmed', 'Follow-up',    'R1', null,   'BR1', 'pr6',  null),
('A1D1c', pg_temp.td() + 1, '11:00', 'd1', 'bar', 'T9',  null,  'Nadia Fouad',   '01011110013', 'Booked',    'Consultation', 'R1', null,   'BR1', 'pr1',  null),
('A1D1d', pg_temp.td() + 1, '15:00', 'd1', 'endo','T10', null,  'Sherif Gamal',  '01011110014', 'Booked',    'Session',      'R5', 'TK7',  'BR1', 'pr11', null),
-- Dr. Ahmed El Masry · day after: a surgery at Hospital 1, then clinic
('A1D2a', pg_temp.td() + 2, '08:00', 'd1', 'bar', 'T5',  null,  'Rania Samir',   '01011110009', 'Booked',    'Surgery',      null, 'TK3',  null,  'pr7',  'H1'),
('A1D2b', pg_temp.td() + 2, '10:00', 'd1', 'bar', null,  'TL8', 'Karim Lotfy',   '01011110022', 'Booked',    'Consultation', 'R1', null,   'BR1', 'pr1',  null),
('A1D2c', pg_temp.td() + 2, '11:00', 'd1', 'fu',  'T2',  null,  'Karim Fathy',   '01011110006', 'Booked',    'Follow-up',    'R1', null,   'BR1', 'pr6',  null),
('A1D2d', pg_temp.td() + 2, '16:00', 'd1', 'endo','T9',  null,  'Nadia Fouad',   '01011110013', 'Booked',    'Session',      'R5', 'TK14', 'BR1', 'pr12', null),
-- Dr. Mona Farouk (sessions) · today
('A2D0a', pg_temp.td(), '11:00', 'd2', 'nut', 'T3',  null,  'Salma Youssef', '01011110007', 'Done',      'Session', 'R3', 'TK1',  'BR1', 'pr13', null),
('A2D0b', pg_temp.td(), '12:00', 'd2', 'inb', 'T7',  null,  'Laila Hassan',  '01011110011', 'Arrived',   'Session', 'R4', 'TK5',  'BR1', 'pr14', null),
('A2D0c', pg_temp.td(), '13:00', 'd2', 'nut', 'T12', null,  'Hany Mostafa',  '01011110016', 'Booked',    'Session', 'R3', 'TK8',  'BR1', 'pr4',  null),
('A2D0d', pg_temp.td(), '15:00', 'd2', 'nut', 'T18', null,  'Ola Hassan',    '01011110026', 'No-show',   'Session', 'R3', 'TK11', 'BR1', 'pr4',  null),
('A2D0e', pg_temp.td(), '16:00', 'd2', 'inb', 'T18', null,  'Ola Hassan',    '01011110026', 'Confirmed', 'Session', 'R4', 'TK12', 'BR1', 'pr5',  null),
-- Dr. Mona Farouk · tomorrow
('A2D1a', pg_temp.td() + 1, '11:00', 'd2', 'nut', 'T3',  null,  'Salma Youssef', '01011110007', 'Booked',    'Session', 'R3', 'TK1',  'BR1', 'pr13', null),
('A2D1b', pg_temp.td() + 1, '12:00', 'd2', 'inb', 'T7',  null,  'Laila Hassan',  '01011110011', 'Confirmed', 'Session', 'R4', 'TK5',  'BR1', 'pr14', null),
('A2D1c', pg_temp.td() + 1, '17:00', 'd2', 'inb', 'T6',  null,  'Ahmed Nabil',   '01011110010', 'Booked',    'Session', 'R4', 'TK13', 'BR1', 'pr5',  null),
-- Dr. Mona Farouk · day after (one at Branch 2)
('A2D2a', pg_temp.td() + 2, '11:00', 'd2', 'nut', 'T12', null,  'Hany Mostafa',  '01011110016', 'Booked',    'Session', 'R8', 'TK8',  'BR2', 'pr4',  null),
('A2D2b', pg_temp.td() + 2, '12:30', 'd2', 'nut', 'T3',  null,  'Salma Youssef', '01011110007', 'Rescheduled','Session','R3', 'TK1',  'BR1', 'pr13', null),
('A2D2c', pg_temp.td() + 2, '14:00', 'd2', 'inb', 'T7',  null,  'Laila Hassan',  '01011110011', 'Booked',    'Session', 'R4', 'TK5',  'BR1', 'pr14', null),
-- Dr. Karim Adel · today: an early surgery at Hospital 2, then clinic (both branches)
('A3D0a', pg_temp.td(), '08:00', 'd3', 'bar', 'T13', null,  'Yara Adel',     '01011110017', 'Done',      'Surgery',      null, 'TK9',  null,  'pr2',  'H2'),
('A3D0b', pg_temp.td(), '12:00', 'd3', 'bar', 'T14', null,  'Tamer Saeed',   '01011110018', 'Done',      'Consultation', 'R2', null,   'BR1', 'pr1',  null),
('A3D0c', pg_temp.td(), '12:30', 'd3', 'bar', 'T15', null,  'Rasha Kamel',   '01011110019', 'Arrived',   'Consultation', 'R2', null,   'BR1', 'pr1',  null),
('A3D0d', pg_temp.td(), '13:00', 'd3', 'bar', 'T16', null,  'Waleed Samir',  '01011110024', 'Booked',    'Consultation', 'R7', null,   'BR2', 'pr1',  null),
('A3D0e', pg_temp.td(), '14:00', 'd3', 'fu',  'T17', null,  'Noha Ibrahim',  '01011110025', 'Cancelled', 'Follow-up',    'R2', null,   'BR1', 'pr6',  null),
('A3D0f', pg_temp.td(), '17:00', 'd3', 'fu',  'T17', null,  'Noha Ibrahim',  '01011110025', 'Booked',    'Session',      'R2', 'TK10', 'BR1', 'pr15', null),
-- Dr. Karim Adel · tomorrow
('A3D1a', pg_temp.td() + 1, '12:00', 'd3', 'bar', null,  'TL7', 'Mariam Saad',   '01011110021', 'Booked',    'Consultation', 'R7', null,   'BR2', 'pr1',  null),
('A3D1b', pg_temp.td() + 1, '13:00', 'd3', 'fu',  'T15', null,  'Rasha Kamel',   '01011110019', 'Booked',    'Follow-up',    'R2', null,   'BR1', 'pr6',  null),
('A3D1c', pg_temp.td() + 1, '17:30', 'd3', 'fu',  'T17', null,  'Noha Ibrahim',  '01011110025', 'Confirmed', 'Session',      'R2', 'TK10', 'BR1', 'pr15', null),
-- Dr. Karim Adel · day after
('A3D2a', pg_temp.td() + 2, '12:00', 'd3', 'bar', 'T16', null,  'Waleed Samir',  '01011110024', 'Booked',    'Follow-up',    'R7', null,   'BR2', 'pr6',  null),
('A3D2b', pg_temp.td() + 2, '12:30', 'd3', 'fu',  'T14', null,  'Tamer Saeed',   '01011110018', 'Booked',    'Follow-up',    'R2', null,   'BR1', 'pr6',  null),
('A3D2c', pg_temp.td() + 2, '13:00', 'd3', 'fu',  'T13', null,  'Yara Adel',     '01011110017', 'Booked',    'Follow-up',    'R2', null,   'BR1', 'pr6',  null),
-- history: done sessions, a missed one, the surgery 40 days ago, an old consultation
('AH1', pg_temp.td() - 14, '11:00', 'd2', 'nut', 'T3',  null, 'Salma Youssef', '01011110007', 'Done',    'Session',      'R3', 'TK1', 'BR1', 'pr13', null),
('AH2', pg_temp.td() - 7,  '11:00', 'd2', 'nut', 'T3',  null, 'Salma Youssef', '01011110007', 'Done',    'Session',      'R3', 'TK1', 'BR1', 'pr13', null),
('AH3', pg_temp.td() - 1,  '15:00', 'd2', 'inb', 'T7',  null, 'Laila Hassan',  '01011110011', 'No-show', 'Session',      'R4', 'TK5', 'BR1', 'pr14', null),
('AH4', pg_temp.td() - 40, '08:00', 'd1', 'bar', 'T6',  null, 'Ahmed Nabil',   '01011110010', 'Done',    'Surgery',      null, 'TK4', null,  'pr2',  'H1'),
('AH5', pg_temp.td() - 50, '12:00', 'd1', 'bar', 'T8',  null, 'Omar Tarek',    '01011110012', 'Done',    'Consultation', 'R1', null,  'BR1', 'pr1',  null),
('AH6', pg_temp.td() - 30, '12:00', 'd3', 'fu',  'T17', null, 'Noha Ibrahim',  '01011110025', 'Done',    'Session',      'R2', 'TK10','BR1', 'pr15', null),
('AH7', pg_temp.td() - 20, '12:00', 'd1', 'fu',  'T11', null, 'Mai Ezzat',     '01011110015', 'Done',    'Follow-up',    'R1', null,  'BR1', 'pr6',  null);
update packages set status = 'Done' where id = 'TK9';
do $$ begin
  if exists (select 1 from information_schema.columns where table_name = 'appointments' and column_name = 'cancel_reason') then
    update appointments set cancel_reason = 'Patient asked to move to tomorrow', cancelled_by = 'Reception' where id = 'A1D0f';
    update appointments set cancel_reason = 'Patient travelling', cancelled_by = 'Reception' where id = 'A3D0e';
  end if;
end $$;

-- consultations / follow-ups are charged once the patient attends
insert into invoices (id, patient_id, item, doctor_id, price, date, appointment_id)
select 'TV' || a.id, a.patient_id, s.name || ' · ' || to_char(a.date, 'DD Mon'), a.doctor_id, s.price, a.date, a.id
from appointments a join services s on s.id = a.service_id
where a.type in ('Consultation', 'Follow-up') and a.status in ('Arrived', 'With doctor', 'Done') and a.patient_id is not null;

insert into appointment_events (appointment_id, t, text, by_name) select id, now() - interval '3 days', 'Booked', 'Reception' from appointments;
insert into appointment_events (appointment_id, t, text, by_name) values
('A1D0a', now() - interval '3 hours', 'Checked in', 'Reception'), ('A1D0a', now() - interval '170 minutes', 'Sent in to doctor', 'Reception'), ('A1D0a', now() - interval '150 minutes', 'Visit finished', 'Dr. Ahmed El Masry'),
('A1D0b', now() - interval '40 minutes', 'Checked in', 'Reception'), ('A1D0b', now() - interval '10 minutes', 'Sent in to doctor', 'Reception'),
('A1D0c', now() - interval '25 minutes', 'Checked in', 'Reception'),
('A1D0f', now() - interval '1 day', 'Cancelled · patient asked to move to tomorrow', 'Reception'),
('A2D0a', now() - interval '2 hours', 'Checked in', 'Reception'), ('A2D0a', now() - interval '100 minutes', 'Visit finished', 'Dr. Mona Farouk'),
('A2D0b', now() - interval '15 minutes', 'Checked in', 'Reception'),
('A3D0b', now() - interval '90 minutes', 'Checked in', 'Reception'), ('A3D0b', now() - interval '60 minutes', 'Visit finished', 'Dr. Karim Adel'),
('A3D0c', now() - interval '5 minutes', 'Checked in', 'Reception'),
('A3D0e', now() - interval '5 hours', 'Cancelled · patient travelling', 'Reception');

-- doctors' busy blocks and today's delay
insert into doctor_blocks (id, doctor_id, date, time_from, time_to, reason) values
('TB1', 'd1', pg_temp.td(), '13:30', '14:30', 'Meeting'),
('TB2', 'd2', pg_temp.td() + 1, '14:00', '15:00', 'Lunch'),
('TB3', 'd3', pg_temp.td() + 2, '15:00', '16:00', 'Lecture');
do $$ begin if to_regclass('public.doctor_delays') is not null then
  insert into doctor_delays (doctor_id, date, minutes, set_by) values ('d1', (now() at time zone 'Africa/Cairo')::date, 20, 'Reception');
end if; end $$;

-- ---------- 8. money: payments (credit), discounts ----------
insert into payments (id, patient_id, invoice_id, date, amount, method, ref, by_name) values
('TP1',  'T3',  null, pg_temp.td() - 20, 1500,   'Cash',     'RC-10001', 'Reception'),
('TP2',  'T4',  null, pg_temp.td() - 12, 40000,  'InstaPay', 'RC-10002', 'Reception'),
('TP3',  'T5',  null, pg_temp.td() - 18, 130000, 'Card',     'RC-10003', 'Reception'),
('TP4',  'T6',  null, pg_temp.td() - 50, 100000, 'Card',     'RC-10004', 'Reception'),
('TP5',  'T6',  null, pg_temp.td() - 30, 21000,  'Cash',     'RC-10005', 'Reception'),
('TP6',  'T7',  null, pg_temp.td() - 9,  1500,   'Cash',     'RC-10006', 'Reception'),
('TP7',  'T8',  null, pg_temp.td() - 50, 300,    'Cash',     'RC-10007', 'Reception'),
('TP8',  'T1',  null, pg_temp.td(),      800,    'Cash',     'RC-10008', 'Reception'),
('TP9',  'T10', null, pg_temp.td() - 3,  12000,  'Card',     'RC-10009', 'Reception'),
('TP10', 'T12', null, pg_temp.td() - 8,  500,    'Cash',     'RC-10010', 'Reception'),
('TP11', 'T13', null, pg_temp.td() - 30, 120000, 'InstaPay', 'RC-10011', 'Reception'),
('TP12', 'T14', null, pg_temp.td(),      800,    'Card',     'RC-10012', 'Reception'),
('TP13', 'T17', null, pg_temp.td() - 60, 1200,   'Cash',     'RC-10013', 'Reception'),
('TP14', 'T11', null, pg_temp.td() - 20, 400,    'Cash',     'RC-10014', 'Reception'),
('TP15', 'T9',  null, pg_temp.td() - 1,  3000,   'InstaPay', 'RC-10015', 'Reception');
insert into discounts (id, patient_id, date, amount, reason, status, by_name, decided_by, decided_at) values
('TD1', 'T8',  pg_temp.td() - 50, 200,  'Returning patient', 'Approved', 'Reception', 'Clinic Admin', now() - interval '50 days'),
('TD2', 'T4',  pg_temp.td() - 2,  5000, 'Package offer',     'Pending',  'Reception', null, null),
('TD3', 'T18', pg_temp.td() - 6,  100,  'First visit offer', 'Pending',  'Reception', null, null),
('TD4', 'T13', pg_temp.td() - 30, 2000, 'Staff relative',    'Rejected', 'Reception', 'Clinic Admin', now() - interval '29 days');

-- ---------- 9. waiting list: general, exact booked times, sessions ----------
insert into waitlist (id, patient_id, doctor_id, spec, type, pref, from_date, priority, note, status, name, phone, want_time, branch_id) values
('TW1', 'T8',  'd1', 'fu',  'Follow-up',    'Mornings',    pg_temp.td(),     'Normal', 'Works after 3 pm', 'Waiting', 'Omar Tarek', '01011110012', null, null),
('TW2', null,  'd1', 'bar', 'Consultation', 'Wants 10:00', pg_temp.td() + 1, 'High',   'Can only come at 10', 'Waiting', 'Nermeen Ali', '01011110002', '10:00', 'BR1'),
('TW3', 'T3',  'd2', 'nut', 'Session',      'Any time',    pg_temp.td(),     'Normal', 'Nutrition program · wants an earlier session', 'Waiting', 'Salma Youssef', '01011110007', null, null),
('TW4', 'T18', 'd2', 'nut', 'Session',      'Wants 13:00', pg_temp.td(),     'High',   'Missed her 15:00, wants 13:00 if Hany cancels', 'Waiting', 'Ola Hassan', '01011110026', '13:00', 'BR1'),
('TW5', 'T16', 'd3', 'bar', 'Follow-up',    'Wants 12:30', pg_temp.td() + 2, 'Normal', null, 'Waiting', 'Waleed Samir', '01011110024', '12:30', 'BR1');

-- ---------- 10. results, treatment, notes ----------
insert into inbody (id, patient_id, date, weight, data, note) values
('TIB1', 'T6', pg_temp.td() - 45, 132, '{"fat": 44, "muscle": 38}', 'Pre-op baseline'),
('TIB2', 'T6', pg_temp.td() - 20, 121, '{"fat": 41, "muscle": 37}', '3 weeks after surgery'),
('TIB3', 'T6', pg_temp.td() - 2,  114, '{"fat": 38, "muscle": 36.5}', 'Follow-up'),
('TIB4', 'T3', pg_temp.td() - 20, 92,  '{"fat": 39, "muscle": 26}', 'Start of program'),
('TIB5', 'T3', pg_temp.td() - 7,  89,  '{"fat": 37, "muscle": 26.2}', null),
('TIB6', 'T7', pg_temp.td() - 9,  84,  '{"fat": 36, "muscle": 25}', 'Package scan 1'),
('TIB7', 'T13', pg_temp.td() - 32, 118, '{"fat": 45, "muscle": 30}', 'Pre-op baseline');
insert into measurements (id, patient_id, date, by_name, v) values
('TMS1', 'T6', pg_temp.td() - 45, 'Reception', '{"waist":"128","hips":"126","neck":"45"}'),
('TMS2', 'T6', pg_temp.td() - 2,  'Reception', '{"waist":"116","hips":"119","neck":"42"}');
insert into lab_results (id, patient_id, date, timepoint, lab, by_name, values) values
('TLR1', 'T6',  pg_temp.td() - 44, 'Pre-op',  'Alfa Lab', 'Dr. Ahmed El Masry', '{"hgb":"14.1","ferritin":"80","vitd":"14","b12":"300","alb":"4.2","alt":"52","hba1c":"6.1"}'),
('TLR2', 'T6',  pg_temp.td() - 10, '1 month', 'Alfa Lab', 'Dr. Ahmed El Masry', '{"hgb":"13.2","ferritin":"62","vitd":"22","b12":"280","alb":"3.9","alt":"38","hba1c":"5.6"}'),
('TLR3', 'T4',  pg_temp.td() - 10, 'Pre-op',  'Al Borg',  'Dr. Ahmed El Masry', '{"hgb":"12.9","ferritin":"40","vitd":"11","hba1c":"7.9","alt":"60"}'),
('TLR4', 'T13', pg_temp.td() - 32, 'Pre-op',  'Al Mokhtabar', 'Dr. Karim Adel', '{"hgb":"13.8","ferritin":"70","vitd":"25","hba1c":"5.4"}');
insert into prescriptions (id, patient_id, date, by_name, status, lines) values
('TRX1', 'T6', pg_temp.td() - 40, 'Dr. Ahmed El Masry', 'Active', '[{"name":"Omeprazole 40 mg","dose":"1 capsule","freq":"Once daily before breakfast","dur":"3 months","note":""},{"name":"Bariatric multivitamin","dose":"1 tablet","freq":"Once daily","dur":"Lifelong","note":""}]'),
('TRX2', 'T13', pg_temp.td(), 'Dr. Karim Adel', 'Active', '[{"name":"Clexane 40 mg","dose":"1 injection","freq":"Once daily","dur":"10 days","note":"Start tomorrow"},{"name":"Paracetamol 1 g","dose":"1 tablet","freq":"Every 8 hours if needed","dur":"5 days","note":""}]');
insert into doctor_notes (id, patient_id, t, by_name, context, text) values
('TN1', 'T6',  now() - interval '20 days', 'Dr. Ahmed El Masry', 'Note', 'Healing well. Move to soft diet, walk 30 minutes a day.'),
('TN2', 'T4',  now() - interval '10 days', 'Dr. Ahmed El Masry', 'Note', 'HbA1c 7.9: needs diabetes control before surgery.'),
('TN3', 'T13', now() - interval '3 hours', 'Dr. Karim Adel', 'Note', 'Sleeve done, no complications. Clear fluids tonight.');

-- ---------- 11. follow-up tasks ----------
insert into tasks (id, patient_id, type, due, status, owner_id, note) values
('TT1', 'T6',  'WhatsApp check-in',       pg_temp.td() - 2, 'open', 'r1', '6-week post-op check'),
('TT2', 'T4',  'Call about surgery date', pg_temp.td(),     'open', 'r1', 'Hospital to confirm the date'),
('TT3', 'T3',  'Diet follow-up call',     pg_temp.td() + 2, 'open', 'r1', null),
('TT4', 'T13', 'Post-op day 1 call',      pg_temp.td() + 1, 'open', 'r1', 'Check pain and fluids'),
('TT5', 'T18', 'Rebook missed session',   pg_temp.td(),     'open', 'r1', 'No-show at 15:00');

-- ---------- 12. intake forms filled by patients from the link ----------
insert into form_submissions (id, at, channel, status, lang, data) values
('TF1', now() - interval '40 minutes', 'Patient form link (WhatsApp)', 'new', 'ar', '{"name":"Nermeen Ali","phone":"01011110002","gender":"Female","dob":"1993-06-12","address":"Nasr City","height":"163","weight":"96","blood":"A+","allergies":"None","prevOps":"No","ops":[],"chronicYN":"No","chronic":"","heard":["Facebook"]}'),
('TF2', now() - interval '1 day', 'Patient form link', 'new', 'en', '{"name":"Youssef Kamal","phone":"01011110003","gender":"Male","dob":"1984-02-20","address":"Giza","height":"176","weight":"128","blood":"","allergies":"Aspirin","prevOps":"Yes","ops":[["Appendectomy","2010"]],"chronicYN":"Yes","chronic":"Hypertension · Concor 5 mg","heard":["Google search"]}'),
('TF3', now() - interval '2 days', 'Patient form link', 'used', 'ar', '{"name":"Hoda Mahmoud","phone":"01011110001","gender":"Female","dob":"1990-01-01","height":"162","weight":"112","prevOps":"No","chronicYN":"No","heard":["Facebook"]}'),
('TF4', now() - interval '3 hours', 'Patient form link (Instagram)', 'reviewed', 'ar', '{"name":"Ahmed Samy","phone":"01011110020","gender":"Male","dob":"1990-08-15","address":"Helwan","height":"170","weight":"119","blood":"O+","allergies":"None","prevOps":"No","ops":[],"chronicYN":"No","chronic":"","heard":["Instagram"]}');
update form_submissions set patient_id = 'T1' where id = 'TF3';
update form_submissions set reviewed_by = 'r1', reviewed_at = now() - interval '2 hours' where id = 'TF4';

-- ---------- 13b. where each patient is in the clinic today, doctor requests, comments feed ----------
do $$ begin
  if to_regclass('public.visit_steps') is not null then
    insert into visit_steps (id, appointment_id, patient_id, date, station, seq, status, note, by_name, started_at, done_at) values
    -- Hoda: InBody then doctor, all done
    ('TVS1', 'A1D0a', 'T1',  pg_temp.td(), 'inbody', 1, 'Done', 'Weight 111.4 kg, fat 44%', 'InBody Assistant', now() - interval '178 minutes', now() - interval '172 minutes'),
    ('TVS2', 'A1D0a', 'T1',  pg_temp.td(), 'doctor', 2, 'Done', null, 'Dr. Ahmed El Masry', now() - interval '170 minutes', now() - interval '150 minutes'),
    -- Mai: InBody done, now with the doctor
    ('TVS3', 'A1D0b', 'T11', pg_temp.td(), 'inbody', 1, 'Done', null, 'InBody Assistant', now() - interval '35 minutes', now() - interval '28 minutes'),
    ('TVS4', 'A1D0b', 'T11', pg_temp.td(), 'doctor', 2, 'In', null, 'Reception', now() - interval '10 minutes', null),
    -- Karim: inside the lab now, then InBody, then doctor
    ('TVS5', 'A1D0c', 'T2',  pg_temp.td(), 'lab',    1, 'In', 'Fasting sample', 'Dr. Lab', now() - interval '12 minutes', null),
    ('TVS6', 'A1D0c', 'T2',  pg_temp.td(), 'inbody', 2, 'Waiting', null, 'Reception', null, null),
    ('TVS7', 'A1D0c', 'T2',  pg_temp.td(), 'doctor', 3, 'Waiting', null, 'Reception', null, null),
    -- Laila (session): waiting for the doctor only
    ('TVS8', 'A2D0b', 'T7',  pg_temp.td(), 'doctor', 1, 'Waiting', null, 'Reception', null, null),
    -- Rasha: just checked in, waiting for InBody
    ('TVS9', 'A3D0c', 'T15', pg_temp.td(), 'inbody', 1, 'Waiting', null, 'Reception', null, null),
    ('TVS10','A3D0c', 'T15', pg_temp.td(), 'doctor', 2, 'Waiting', null, 'Reception', null, null);
  end if;
  if to_regclass('public.doctor_requests') is not null then
    insert into doctor_requests (id, patient_id, appointment_id, doctor_id, items, other, note, status, by_name, created_at) values
    ('TDR1', 'T1', 'A1D0a', 'd1', '{Labs,Surgery}', null, 'Pre-op labs this week, book sleeve within 2 weeks', 'Open', 'Dr. Ahmed El Masry', now() - interval '150 minutes'),
    ('TDR2', 'T15', null, 'd3', '{InBody}', 'Cardiology consult', null, 'Open', 'Dr. Karim Adel', now() - interval '2 days'),
    ('TDR3', 'T6', null, 'd1', '{Labs}', null, '3-month labs', 'Done', 'Dr. Ahmed El Masry', now() - interval '20 days');
  end if;
  if to_regclass('public.patient_posts') is not null then
    insert into patient_posts (id, patient_id, text, context, by_name, by_role, staff_id, created_at) values
    ('TPP1', 'T1', 'Patient is motivated, wants surgery before Ramadan. Explained sleeve vs bypass.', 'Comment', 'Dr. Ahmed El Masry', 'doctor', 'du1', now() - interval '140 minutes'),
    ('TPP2', 'T1', 'Paid the consultation in cash. Asked about instalments for the surgery.', 'Comment', 'Reception', 'reception', 'r1', now() - interval '130 minutes'),
    ('TPP3', 'T2', 'Fasting sample taken, results tomorrow at 2 pm.', 'Labs station', 'Dr. Lab', 'lab', null, now() - interval '10 minutes'),
    ('TPP4', 'T6', 'Lost 18 kg since surgery. Doing great.', 'Comment', 'InBody Assistant', 'drassist', 'da1', now() - interval '20 days');
    update patient_posts set staff_id = 'lb1' where id = 'TPP3' and exists (select 1 from staff where id = 'lb1');
  end if;
end $$;

-- ---------- 13c. surgery team, checklists, follow-ups and finance breakdown ----------
do $$ begin
  if to_regclass('public.team_members') is not null then
    insert into team_members (id, name, role, fee) values
      ('TM_AN1', 'Dr. Anaesthesia 1', 'Anaesthesia', 8000), ('TM_AN2', 'Dr. Anaesthesia 2', 'Anaesthesia', 7000), ('TM_LB1', 'Dr. Lab 1', 'Lab doctor', 1500),
      ('TM_AS1', 'Assistant 1', 'Assistant', 2000), ('TM_AS2', 'Assistant 2', 'Assistant', 2000), ('TM_AS3', 'Assistant 3', 'Assistant', 1500)
    on conflict (id) do update set fee = excluded.fee;
    -- Rania (TK3, surgery in 2 days): full team, checklist missing  ·  Yara (TK9, done today) and Ahmed (TK4, done) have everything
    update packages set hospital_id = 'H1', anaesthesia_id = 'TM_AN1', lab_id = 'TM_LB1', assistant_ids = '{TM_AS1,TM_AS2}' where id = 'TK3';
    update packages set hospital_id = 'H2', anaesthesia_id = 'TM_AN2', lab_id = 'TM_LB1', assistant_ids = '{TM_AS3}', checklist_path = 'T13/checklists/sample.pdf', checklist_name = 'Pre-op checklist.pdf', checklist_by = 'Reception', checklist_at = now() - interval '2 days' where id = 'TK9';
    update packages set hospital_id = 'H1', anaesthesia_id = 'TM_AN1', assistant_ids = '{TM_AS1}', checklist_path = 'T6/checklists/sample.pdf', checklist_name = 'Pre-op checklist.pdf', checklist_by = 'Reception', checklist_at = now() - interval '42 days' where id = 'TK4';
    update packages set hospital_id = 'H1' where id = 'TK2';
    insert into surgery_followups (id, package_id, patient_id, date, stage, weight, status, note, next_date, by_name) values
      ('TSF1', 'TK4', 'T6', pg_temp.td() - 39, 'Day 1',   118, 'Good', 'Stable, walking, clear fluids started.', pg_temp.td() - 33, 'Dr. Ahmed El Masry'),
      ('TSF2', 'TK4', 'T6', pg_temp.td() - 33, 'Week 1',  113, 'Good', 'Wound clean. Move to pureed diet.', pg_temp.td() - 10, 'Dr. Ahmed El Masry'),
      ('TSF3', 'TK4', 'T6', pg_temp.td() - 10, 'Month 1', 104, 'Needs attention', 'Mild nausea after meals. Smaller portions, review labs.', pg_temp.td() + 50, 'Dr. Ahmed El Masry');
    insert into surgery_costs (id, package_id, party, item, amount, paid, paid_at, by_name) values
      ('TSC1', 'TK4', 'Surgeon', 'Dr. Ahmed El Masry', 50000, true, pg_temp.td() - 35, 'Accountant'),
      ('TSC2', 'TK4', 'Hospital', 'Hospital 1', 30000, true, pg_temp.td() - 38, 'Accountant'),
      ('TSC3', 'TK4', 'Anaesthesia', 'Dr. Anaesthesia 1', 8000, true, pg_temp.td() - 38, 'Accountant'),
      ('TSC4', 'TK4', 'Assistant', 'Assistant 1', 2000, false, null, 'Accountant'),
      ('TSC5', 'TK4', 'Materials', 'Staplers & trocars', 9500, true, pg_temp.td() - 40, 'Accountant');
  end if;
end $$;

-- ---------- 13d. diet plans ----------
do $$ begin
  if to_regclass('public.patient_diets') is not null then
    insert into patient_diets (id, patient_id, template_id, name, kind, phase, start_date, end_date, status, plan, notes, by_name)
    select v.id, v.pid, t.id, t.name, t.kind, t.phase, v.st, case when t.duration_days is null then null else v.st + t.duration_days - 1 end, v.status,
      jsonb_build_object('description', t.description, 'duration_days', t.duration_days, 'calories', t.calories, 'protein_g', t.protein_g, 'carbs_g', t.carbs_g, 'fat_g', t.fat_g, 'water_l', t.water_l, 'meals', t.meals, 'rules', to_jsonb(t.rules), 'avoid', to_jsonb(t.avoid), 'supplements', to_jsonb(t.supplements)),
      v.note, v.by_name
    from (values
      ('TPD1', 'T6',  'DT_S3',  pg_temp.td() - 26, 'Done',   null, 'Dr. Mona Farouk'),
      ('TPD2', 'T6',  'DT_S4',  pg_temp.td() - 12, 'Active', 'Lactose intolerant: use lactose-free milk', 'Dr. Mona Farouk'),
      ('TPD3', 'T1',  'DT_PRE', pg_temp.td() - 3,  'Active', null, 'Dr. Ahmed El Masry'),
      ('TPD4', 'T3',  'DT_1200', pg_temp.td() - 40, 'Active', null, 'Dr. Mona Farouk')
    ) as v(id, pid, tid, st, status, note, by_name) join diet_templates t on t.id = v.tid;
    insert into diet_checkins (id, patient_diet_id, patient_id, date, weight, adherence, note, by_name) values
      ('TDC1', 'TPD2', 'T6', pg_temp.td() - 12, 106.5, 4, 'Started soft food, tolerating well', 'Dr. Mona Farouk'),
      ('TDC2', 'TPD2', 'T6', pg_temp.td() - 5,  104.0, 5, 'No vomiting, protein target reached', 'Dr. Mona Farouk'),
      ('TDC3', 'TPD4', 'T3', pg_temp.td() - 40, 92.0, 4, null, 'Dr. Mona Farouk'),
      ('TDC4', 'TPD4', 'T3', pg_temp.td() - 20, 89.0, 3, 'Weekend eating out', 'Dr. Mona Farouk');
  end if;
end $$;


-- ---------- 13e. easy booking & clinic sheets (needs migration 0018) ----------
do $$ begin
  if to_regclass('public.clinic_forms') is not null then
    -- every booking gets its visit kind; patients already in the clinic get their arrival time (one came late)
    update appointments a set visit_kind = case
        when a.type = 'Consultation' then 'new'
        when a.type ilike 'follow%' and exists (select 1 from patients p where p.id = a.patient_id and p.stage = 'Post-op') then 'postop'
        when a.type ilike 'follow%' then 'preop' else null end
      where a.type in ('Consultation', 'Follow-up');
    update appointments set arrived_at = ((date + time) - interval '10 minutes') at time zone 'Africa/Cairo' where status in ('Arrived', 'With doctor', 'Done') and type <> 'Surgery';
    update appointments set arrived_at = ((date + time) + interval '35 minutes') at time zone 'Africa/Cairo'
      where id = (select id from appointments where status = 'Arrived' and date = pg_temp.td() and type <> 'Surgery' order by time limit 1);
    -- surgeries done long ago, so the follow-ups list has cases: 6-month labs coming up, 1-year labs overdue, follow-up year over
    insert into appointments (id, date, time, doctor_id, spec, patient_id, name, phone, status, type, service_id, hospital_id, visit_kind) values
      ('TSG1', pg_temp.td() - 176, '08:00', 'd1', 'bar', 'T10', 'Sherif Gamal', '01011110014', 'Done', 'Surgery', 'pr2', 'H1', null),
      ('TSG2', pg_temp.td() - 380, '08:00', 'd1', 'bar', 'T17', 'Noha Ibrahim', '01011110025', 'Done', 'Surgery', 'pr3', 'H1', null),
      ('TSG3', pg_temp.td() - 470, '08:00', 'd1', 'bar', 'T2',  'Karim Fathy',  '01011110006', 'Done', 'Surgery', 'pr2', 'H1', null),
      ('TSG4', pg_temp.td() - 185, '08:00', 'd1', 'bar', 'T11', 'Mai Ezzat',    '01011110015', 'Done', 'Surgery', 'pr7', 'H1', null);
    insert into clinic_forms (id, patient_id, kind, date, timepoint, data, by_name) values
      ('TCF1', 'T2', 'labs', pg_temp.td() - 290, '6m', '{"v":{"hgb":"13.1","ferritin":"22","vitd":"24","b12":"310","albumin":"4.1"},"comment":"Vit D low: 50,000 IU weekly"}', 'Dr. Lab'),
      ('TCF2', 'T2', 'labs', pg_temp.td() - 105, '1y', '{"v":{"hgb":"13.8","ferritin":"45","vitd":"34","b12":"420","albumin":"4.3","hba1c":"5.2"},"comment":"All good"}', 'Dr. Lab'),
      ('TCF3', 'T6', 'labs', pg_temp.td() - 60, 'first', '{"v":{"hgb":"11.2","iron":"48","ferritin":"12","ca":"9.1","vitd":"18","hba1c":"6.4","tsh":"2.1","chol":"235","ldl":"150"},"comment":"Iron and Vit D replacement before surgery"}', 'Dr. Lab'),
      ('TCF4', 'T4', 'questionnaire', pg_temp.td() - 20, null, '{"marital":"Married","children":"2","occupation":"Accountant","habits":["Smoking"],"smokeIndex":"15/day × 12 years","weight":"128","height":"175","obeseSince":"Adolescence","knowsOthers":"Yes","othersOk":"Yes","prevSurgery":"No","balloon":"Yes","balloonDate":"2023-03-01","balloonOut":"2023-09-01","balloonBefore":"120","balloonAfter":"104","attempts":"Yes","program":["Diet alone","Nutritionist program"],"maxLoss":"16","active":"No","sweets":"Yes","fastFood":"Yes","soda":"Yes","meals":"Frequent (grazing)","quantity":"Large","htn":"Yes","apnea":"Yes","gerd":"Yes","knee":"Yes","functional":"Climbs 1 floor without resting","diabetes":"No","thyroid":"No","allergy":"Yes","allergyWhat":"Penicillin","interest":["Sleeve gastrectomy"],"expectLoss":"45","goal":"85","media":"No","candidate":"Gastric bypass","interestLevel":"Very interested, wants to book","conclusion":"BMI 41.8, GERD and sleep apnoea. Bypass better than sleeve because of the reflux.","forDoctor":"Please discuss bypass vs sleeve: he came asking for sleeve."}', 'InBody Assistant'),
      ('TCF5', 'T6', 'nutrition', pg_temp.td() - 5, null, '{"weight":"104","lost":"14","weeks":"6","git":["Constipation"],"intolerance":["Milk"],"water":"1 – 1.5 L","protein":"55","whey":"Sometimes","cNutrition":"Good","cVitamins":"Fair","cActivity":"Poor","deficiency":["None"],"badHabits":["Drinking with meals"],"planGiven":"Soft","attention":"Separate water from meals by 30 minutes","comment":"Walk 30 minutes a day"}', 'Dr. Amira Samy');
  end if;
end $$;

-- ---------- 13f. no sessions: the clinic books only consultations, follow-ups and surgeries ----------
update appointments a set type = 'Follow-up', package_id = null, room_id = null,
  visit_kind = case when exists (select 1 from patients p where p.id = a.patient_id and p.stage = 'Post-op') then 'postop' else 'preop' end
  where a.type in ('Session', 'InBody');
delete from packages where type is distinct from 'Surgery';

-- ---------- 13. expenses ----------
insert into expenses (id, date, type, amount, description, by_name) values
('TE1', pg_temp.td(),     'Supplies',  1200, 'Gloves and gauze', 'Reception'),
('TE2', pg_temp.td() - 3, 'Utilities', 3500, 'Electricity',      'Clinic Admin');

commit;
