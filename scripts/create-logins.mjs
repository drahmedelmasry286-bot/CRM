// Creates a login for every staff member in the test data and links it to their profile.
// Run once after the database is set up:  node scripts/create-logins.mjs
// Reads SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and TEST_PASSWORD from scripts/.env
import { readFileSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

const env = Object.fromEntries(readFileSync(new URL('./.env', import.meta.url), 'utf8').split('\n').filter(l => l.includes('=') && !l.startsWith('#')).map(l => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]));
const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, TEST_PASSWORD } = env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY || !TEST_PASSWORD) { console.error('Fill scripts/.env first (see scripts/.env.example).'); process.exit(1); }
const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });

const { data: staff, error } = await sb.from('staff').select('id,name,email,auth_user_id').not('email', 'is', null);
if (error) { console.error(error.message); process.exit(1); }
for (const s of staff) {
  if (s.auth_user_id) { console.log('already linked:', s.email); continue; }
  const { data, error: e } = await sb.auth.admin.createUser({ email: s.email, password: TEST_PASSWORD, email_confirm: true, user_metadata: { name: s.name } });
  if (e) { console.log('skip', s.email, '-', e.message); continue; }
  await sb.from('staff').update({ auth_user_id: data.user.id }).eq('id', s.id);
  console.log('created:', s.email);
}
console.log('Done. Everyone can sign in with the temporary password, then change it.');
