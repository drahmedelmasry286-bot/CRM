-- 0005: separate weekly schedule per doctor for appointments, sessions and surgeries.
-- Safe to run more than once. Run it in the Supabase SQL editor after full_setup.sql.
alter table doctors add column if not exists schedule jsonb not null default '{}'::jsonb;
comment on column doctors.schedule is
  '{"appt":{"slot":30,"days":{"0":[10,18],"5":null}},"session":{...},"surgery":{...}} — day 0 = Sunday, hours as decimals (10.5 = 10:30)';

-- Test schedules for the three demo doctors (only if they have none yet)
update doctors set schedule = '{
  "appt":    {"slot":30,  "days":{"6":[10,18],"0":[10,18],"1":null,"2":[10,18],"3":null,"4":[10,14],"5":null}},
  "session": {"slot":30,  "days":{"6":null,"0":[12,16],"1":null,"2":[12,16],"3":null,"4":null,"5":null}},
  "surgery": {"slot":120, "days":{"6":null,"0":null,"1":[9,17],"2":null,"3":[9,17],"4":null,"5":null}}
}'::jsonb where id = 'd1' and schedule = '{}'::jsonb;
update doctors set schedule = '{
  "appt":    {"slot":30,  "days":{"6":[11,19],"0":[11,19],"1":[11,19],"2":null,"3":[11,19],"4":[11,19],"5":null}},
  "session": {"slot":30,  "days":{"6":[11,19],"0":[11,19],"1":[11,19],"2":null,"3":[11,19],"4":[11,19],"5":null}},
  "surgery": {"slot":120, "days":{}}
}'::jsonb where id = 'd2' and schedule = '{}'::jsonb;
update doctors set schedule = '{
  "appt":    {"slot":30,  "days":{"6":[12,20],"0":[12,20],"1":null,"2":[12,20],"3":[12,20],"4":null,"5":null}},
  "session": {"slot":30,  "days":{"6":null,"0":[12,16],"1":null,"2":null,"3":null,"4":null,"5":null}},
  "surgery": {"slot":120, "days":{"6":null,"0":null,"1":[10,18],"2":null,"3":null,"4":[10,16],"5":null}}
}'::jsonb where id = 'd3' and schedule = '{}'::jsonb;
-- keep the old "week" column in step with the appointment schedule
update doctors set week = schedule->'appt'->'days' where schedule ? 'appt';
