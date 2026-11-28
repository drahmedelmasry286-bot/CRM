-- Link a signed-in user to the staff row that has the same email (first sign-in)
create or replace function link_me() returns text language plpgsql security definer set search_path = public as $$
declare em text; sid text;
begin
  select email into em from auth.users where id = auth.uid();
  if em is null then return null; end if;
  update staff set auth_user_id = auth.uid() where lower(email) = lower(em) and auth_user_id is null and active returning id into sid;
  return sid;
end $$;
grant execute on function link_me() to authenticated;
