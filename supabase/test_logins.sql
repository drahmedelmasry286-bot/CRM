-- ============ TEST LOGINS (for trying the system only) ============
-- Creates a login for every staff member in the test data, all with the password below.
-- Delete these users (Authentication → Users) before the clinic starts using the system for real.
do $$
declare s record; uid uuid; pw text := 'Clinic@2026';
begin
  for s in select id, email from public.staff where email is not null and auth_user_id is null loop
    select id into uid from auth.users where lower(email) = lower(s.email);
    if uid is null then
      uid := gen_random_uuid();
      insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, email_change, email_change_token_new, recovery_token)
      values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', s.email, crypt(pw, gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '');
      insert into auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
      values (gen_random_uuid(), uid, jsonb_build_object('sub', uid::text, 'email', s.email, 'email_verified', true), 'email', uid::text, now(), now(), now());
    end if;
    update public.staff set auth_user_id = uid where id = s.id;
  end loop;
end $$;
