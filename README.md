# El Masry Clinic CRM

React + Supabase system for Dr. Ahmed El Masry's clinic: leads and calls, patient files, appointments by doctor and room, reception, doctor queue, sessions and surgeries, follow-up, invoices and payments, accounting, users and settings.

## What's inside

| Folder | What it is |
|---|---|
| `web/` | The React app (Vite + TypeScript) |
| `supabase/migrations/` | Database tables, security rules (RLS) and functions — run in order |
| `supabase/seed.sql` | Full test data so every screen can be tried (patients, leads, appointments, payments, labs, prescriptions…). Dates move with the day you load it. |
| `supabase/full_setup.sql` | Everything above in one file — run once |
| `scripts/create-logins.mjs` | Optional: creates logins through the Auth API instead of SQL |

## Set up (once)

1. **Database (one step)** — create a new Supabase project, open *SQL Editor*, paste the whole of `supabase/full_setup.sql` and press **Run**.
   It creates the tables, the security rules, the test data and a login for every test staff member (password `Clinic@2026`).
   (The same content is split into `supabase/migrations/*`, `supabase/seed.sql` and `supabase/test_logins.sql` if you prefer to run it in parts.)
2. **App** — copy `web/.env.example` to `web/.env` and put the project URL and the *anon* key (Project settings → API), then:
   ```
   cd web && npm install && npm run dev
   ```
   Open http://localhost:5173 and sign in with any test account below.

## Test accounts

Password for all: `Clinic@2026` — delete these users before real use.

| Role | Email |
|---|---|
| Admin | admin@clinic.example |
| Sub-admin | nadia@clinic.example |
| Reception | reception@clinic.example |
| Doctor | dr.ahmed@clinic.example, dr.mona@clinic.example, dr.karim@clinic.example |
| Call agent | sara@clinic.example, omar@clinic.example, nour@clinic.example |
| Supervisor | mai@clinic.example |
| Accountant | accounts@clinic.example |
| Marketing | marketing@clinic.example |
| Doctor assistant / Nurse / Nurse assistant | hossam@clinic.example, amal@clinic.example, mona@clinic.example |

## Adding real staff later

Admin → **Users** → Add user (name, email, role). Then in Supabase → Authentication → Users → *Invite user* with the same email. The login links to the profile the first time they sign in.

## Removing the test data before going live

Run `truncate` on the data tables (or create a fresh project and run only the three migration files, without `seed.sql`).

## Deploy

`cd web && npm run build` produces `web/dist`. Host it on Vercel, Netlify or any static host, with the two `VITE_` variables set there. Add a rewrite of all paths to `/index.html`.

## Later phases

WhatsApp messages are recorded in `wa_log` but not sent yet. Sending through the WhatsApp Cloud API (or n8n) is the next phase.
