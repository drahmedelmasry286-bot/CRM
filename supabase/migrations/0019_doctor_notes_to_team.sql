-- 0019: comments addressed to part of the team (reception, assistant, nutrition, lab, doctor),
-- and who read them. Each part of the team presses "Got it" on its own; the writer sees who read it.
alter table patient_posts add column if not exists to_roles text[] not null default '{}';
alter table patient_posts add column if not exists seen_roles text[] not null default '{}';
alter table patient_posts add column if not exists seen_by text;
alter table patient_posts add column if not exists seen_at timestamptz;
create index if not exists patient_posts_to on patient_posts using gin (to_roles);
drop policy if exists "addressee marks seen" on patient_posts;
create policy "addressee marks seen" on patient_posts for update to authenticated
  using (app_role() = any(to_roles) or app_role() in ('admin','subadmin'))
  with check (app_role() = any(to_roles) or app_role() in ('admin','subadmin'));
-- doctor requests can say who should do them
alter table doctor_requests add column if not exists for_role text;
