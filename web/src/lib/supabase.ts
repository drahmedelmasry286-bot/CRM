import { createClient, processLock } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string;
if (!url || !key) console.error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY in .env');

// No request may hang forever: give up after 60 s so the screen never freezes waiting on the network.
const fetchWithTimeout: typeof fetch = (input, init) => {
  if (init?.signal) return fetch(input, init);
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 60_000);
  return fetch(input, { ...init, signal: ctl.signal }).finally(() => clearTimeout(t));
};

export const supabase = createClient(url, key, {
  // processLock: an in-page lock instead of the browser-wide navigator lock, which could get stuck
  // after the print dialog or switching tabs and leave every request waiting (the app "freezes").
  auth: { persistSession: true, autoRefreshToken: true, lock: processLock },
  global: { fetch: fetchWithTimeout },
});
