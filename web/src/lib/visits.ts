// What kind of visit a patient needs, which days the clinic takes it, the route through the clinic,
// the order patients go in (late ones after those already waiting), and who is due for a follow-up.
import { addDays, daysBetween, today } from './format';
import type { Appointment, Patient } from './types';
import type { Station } from './journey';

export type VisitKind = 'new' | 'preop' | 'postop' | 'postop_labs' | 'nutrition' | 'coach' | 'cap_new' | 'cap_take' | 'cap_fu';
export type DayKind = 'clinic' | 'nutrition' | 'coach' | 'surgery';
export interface ClinicDay { id: string; kind: DayKind; branch_id: string | null; weekday: number; t_from: string; t_to: string; per_hour: number; active: boolean }

/** Sessions are hidden for now: the clinic works with surgery patients only. */
export const SHOW_SESSIONS = false;

export const VISITS: Record<VisitKind, { label: string; short: string; type: string; day: DayKind; route: Station[]; tone: string; icon: string; hint: string }> = {
  new: { label: 'New patient · first consultation', short: 'New consultation', type: 'Consultation', day: 'clinic', route: ['lab', 'inbody', 'assistant', 'doctor'], tone: 'violet', icon: 'plus', hint: 'First visit: labs, InBody, the assistant fills the questionnaire, then Dr. Ahmed' },
  preop: { label: 'Pre-op follow-up', short: 'Pre-op follow-up', type: 'Follow-up', day: 'clinic', route: ['inbody', 'assistant', 'doctor'], tone: 'blue', icon: 'calendar', hint: 'Before surgery: InBody, assistant, then Dr. Ahmed' },
  postop: { label: 'Post-op follow-up', short: 'Post-op follow-up', type: 'Follow-up', day: 'clinic', route: ['inbody', 'assistant', 'nutrition'], tone: 'teal', icon: 'activity', hint: 'After surgery: InBody, assistant, nutrition (Dr. Ahmed only if needed)' },
  postop_labs: { label: 'Post-op follow-up + labs', short: 'Follow-up + labs', type: 'Follow-up', day: 'clinic', route: ['lab', 'inbody', 'assistant', 'nutrition'], tone: 'amber', icon: 'drop', hint: '6-month and 1-year check: labs first, then InBody, assistant, nutrition' },
  nutrition: { label: 'Follow-up · nutrition only', short: 'Nutrition follow-up', type: 'Follow-up', day: 'nutrition', route: ['inbody', 'nutrition'], tone: 'green', icon: 'pill', hint: 'After the follow-up year: InBody and nutrition' },
  cap_new: { label: 'Capsule · first visit (labs & medicines)', short: 'Capsule consultation', type: 'Consultation', day: 'clinic', route: ['lab', 'inbody', 'doctor'], tone: 'pink', icon: 'pill', hint: 'Capsule request: labs, InBody, Dr. Ahmed writes the medicines, then book the day to take the capsule' },
  cap_take: { label: 'Capsule · taking the capsule', short: 'Take the capsule', type: 'Capsule', day: 'clinic', route: ['inbody', 'doctor'], tone: 'pink', icon: 'check', hint: 'The patient comes to take the capsule with Dr. Ahmed' },
  cap_fu: { label: 'Capsule follow-up', short: 'Capsule follow-up', type: 'Follow-up', day: 'clinic', route: ['inbody', 'nutrition'], tone: 'pink', icon: 'activity', hint: 'After the capsule: InBody and nutrition' },
  coach: { label: 'Coach session', short: 'Coach', type: 'Coach', day: 'coach', route: [], tone: 'gray', icon: 'users', hint: 'With Captain Ahmed Atef' },
};
export const VISIT_KEYS: VisitKind[] = ['new', 'preop', 'postop', 'postop_labs', 'nutrition', 'cap_new', 'cap_take', 'cap_fu'];
export const CAPSULE_KINDS: VisitKind[] = ['cap_new', 'cap_take', 'cap_fu'];

// ---------- reception teams (desks) ----------
export type Desk = 'consult' | 'followup' | 'capsule';
export const DESKS: Record<Desk, { label: string; ar: string; kinds: VisitKind[]; surgery: boolean; tone: string }> = {
  consult: { label: 'Consultations', ar: 'الكشف', kinds: ['new', 'preop'], surgery: true, tone: 'violet' },
  followup: { label: 'Follow-ups', ar: 'المتابعة', kinds: ['postop', 'postop_labs', 'nutrition'], surgery: false, tone: 'teal' },
  capsule: { label: 'Capsule', ar: 'الكبسولة', kinds: ['cap_new', 'cap_take', 'cap_fu'], surgery: false, tone: 'pink' },
};
export const DESK_KEYS: Desk[] = ['consult', 'followup', 'capsule'];
/** The team a booking belongs to. */
export function deskOfAppt(a: Appointment): Desk {
  const k = kindOf(a);
  if (k && CAPSULE_KINDS.includes(k)) return 'capsule';
  if (a.type === 'Surgery') return 'consult';
  if (k && DESKS.followup.kinds.includes(k)) return 'followup';
  return 'consult';
}
/** The team a patient belongs to now: capsule patients to the capsule team, operated patients to follow-ups, the rest to consultations. */
export function deskOfPatient(p: Patient & { track?: string | null }, appts: Appointment[]): Desk {
  if (p.track === 'capsule') return 'capsule';
  if (appts.some(a => a.patient_id === p.id && a.type === 'Surgery' && a.status === 'Done')) return 'followup';
  return 'consult';
}
/** The desk of the signed-in reception login (null = sees everything). */
export const myDesk = (me: any): Desk | null => me && me.role === 'reception' && me.desk && me.desk in DESKS ? me.desk as Desk : null;
export const DAY_KIND_LABEL: Record<DayKind, string> = { clinic: 'Dr. Ahmed clinic (assistants & nutrition)', nutrition: 'Nutrition only', coach: 'Coach', surgery: 'Surgeries' };

/** The visit kind of a booking, also for older bookings made before visit kinds existed. */
export function kindOf(a: Appointment & { visit_kind?: string | null }): VisitKind | null {
  if (a.visit_kind && a.visit_kind in VISITS) return a.visit_kind as VisitKind;
  if (a.type === 'Capsule') return 'cap_take';
  if (a.type === 'Consultation') return 'new';
  if (a.type === 'Nutrition') return 'nutrition';
  if (a.type === 'Session' || a.type === 'InBody') return 'postop';
  if (a.type === 'Coach') return 'coach';
  if (/follow/i.test(a.type)) return 'postop';
  return null;
}
export const visitLabel = (a: Appointment) => { const k = kindOf(a); return k ? VISITS[k].short : a.type; };

// ---------- where the patient is in their treatment ----------
export interface PatientStatus { key: 'new' | 'pre' | 'post' | 'free'; label: string; months: number | null; opDate: string | null; opName: string | null; suggest: VisitKind; why: string; due: DueItem | null }
const MS = (d: string, n: number) => { const x = new Date(d + 'T00:00:00'); x.setMonth(x.getMonth() + n); return x.toISOString().slice(0, 10); };
export const monthsSince = (d: string, to = today()) => Math.max(0, Math.floor(daysBetween(d, to) / 30.44));

/** The surgery a patient had (latest done), from their bookings. */
export const lastSurgery = (pid: string, appts: Appointment[]) => appts.filter(a => a.patient_id === pid && a.type === 'Surgery' && a.status === 'Done').sort((a, b) => b.date.localeCompare(a.date))[0] || null;

export function patientStatus(p: Patient | null, appts: Appointment[], labs: { patient_id: string; timepoint: string | null; date: string }[] = [], svcName: (id?: string | null) => string = () => 'Surgery'): PatientStatus {
  if (!p) return { key: 'new', label: 'New patient', months: null, opDate: null, opName: null, suggest: 'new', why: 'No file yet: first consultation', due: null };
  const mine = appts.filter(a => a.patient_id === p.id);
  const op = lastSurgery(p.id, appts);
  if (op) {
    const m = monthsSince(op.date); const due = dueFor(p, op, mine, labs);
    const name = svcName(op.service_id);
    if (m >= 12 && !(due && due.tp === '1y')) return { key: 'free', label: `Post-op · ${m} months after ${name}`, months: m, opDate: op.date, opName: name, suggest: 'nutrition', why: 'The follow-up year is over: nutrition only', due };
    if (due && due.state !== 'later') return { key: 'post', label: `Post-op · month ${m} after ${name}`, months: m, opDate: op.date, opName: name, suggest: 'postop_labs', why: `${due.label} labs are ${due.state === 'late' ? 'overdue' : 'due'}`, due };
    return { key: 'post', label: `Post-op · month ${m} after ${name}`, months: m, opDate: op.date, opName: name, suggest: 'postop', why: 'Regular post-op follow-up', due };
  }
  const planned = mine.some(a => a.type === 'Surgery' && ['Booked', 'Confirmed'].includes(a.status));
  const seen = mine.some(a => a.status === 'Done' && a.type !== 'Surgery');
  if (planned || p.stage === 'Pre-op') return { key: 'pre', label: planned ? 'Surgery booked' : 'Pre-op', months: null, opDate: null, opName: null, suggest: 'preop', why: 'Getting ready for surgery', due: null };
  if (seen) return { key: 'pre', label: 'Seen before · no surgery yet', months: null, opDate: null, opName: null, suggest: 'preop', why: 'Had a consultation already', due: null };
  return { key: 'new', label: 'New patient', months: null, opDate: null, opName: null, suggest: 'new', why: 'First visit: consultation', due: null };
}

// ---------- follow-up labs: 6 months and 1 year after surgery ----------
export interface DueItem { tp: '6m' | '1y'; label: string; date: string; state: 'later' | 'soon' | 'due' | 'late'; booked: Appointment | null }
export const LAB_TPS: { k: string; label: string }[] = [{ k: 'first', label: 'First visit / pre-op' }, { k: '6m', label: 'Follow-up 6 months' }, { k: '1y', label: 'Follow-up 1 year' }, { k: 'after1y', label: 'After 1 year' }];
export function dueFor(p: Patient, op: Appointment, mine: Appointment[], labs: { patient_id: string; timepoint: string | null; date: string }[]): DueItem | null {
  const t = today();
  for (const [tp, n, label] of [['6m', 6, '6-month'], ['1y', 12, '1-year']] as const) {
    const date = MS(op.date, n);
    const done = labs.some(l => l.patient_id === p.id && l.timepoint === tp) || mine.some(a => (a as any).visit_kind === 'postop_labs' && a.status === 'Done' && a.date >= addDays(date, -45));
    if (done) continue;
    const booked = mine.filter(a => (a as any).visit_kind === 'postop_labs' && ['Booked', 'Confirmed', 'Arrived', 'With doctor'].includes(a.status) && a.date >= addDays(date, -45)).sort((a, b) => a.date.localeCompare(b.date))[0] || null;
    const d = daysBetween(t, date);
    const state = d > 21 ? 'later' : d > 0 ? 'soon' : d > -30 ? 'due' : 'late';
    if (tp === '6m' && daysBetween(date, t) > 150) continue; // the 6-month check was missed long ago: the 1-year one is what matters now
    return { tp, label, date, state, booked };
  }
  return null;
}

// ---------- clinic days and capacity ----------
export const hours = (d: ClinicDay) => { const a = +d.t_from.slice(0, 2), b = +d.t_to.slice(0, 2) + (+d.t_to.slice(3, 5) > 0 ? 1 : 0); const out: number[] = []; for (let h = a; h < b; h++) out.push(h); return out; };
export const weekday = (date: string) => new Date(date + 'T00:00:00').getDay();
export const daysFor = (all: ClinicDay[], kind: DayKind, branch?: string | null) => all.filter(d => d.active && d.kind === kind && (!branch || d.branch_id === branch));
/** The next dates (from tomorrow or today) that the clinic takes this kind of visit in this branch. */
export function nextDates(all: ClinicDay[], kind: DayKind, branch: string, from = today(), n = 10, span = 120) {
  const ds = daysFor(all, kind, branch); const out: { date: string; d: ClinicDay }[] = [];
  for (let i = 0; i < span && out.length < n; i++) { const date = addDays(from, i); const d = ds.find(x => x.weekday === weekday(date)); if (d) out.push({ date, d }); }
  return out;
}
/** Bookings that share the same hourly capacity. */
export const sameGroup = (a: Appointment, kind: DayKind) => { const k = kindOf(a); return !['Cancelled', 'Rescheduled', 'No-show'].includes(a.status) && a.type !== 'Surgery' && (k ? VISITS[k].day === kind : kind === 'clinic'); };
export const hourOf = (t: string) => +t.slice(0, 2);
export const h12 = (h: number) => `${h % 12 || 12}:00 ${h < 12 ? 'AM' : 'PM'}`;

// ---------- order patients go in: on time by their time, late ones after the ones already waiting ----------
const at = (a: Appointment) => Date.parse(`${a.date}T${a.time.slice(0, 5)}:00`);
export function orderKey(a: Appointment & { arrived_at?: string | null }) {
  const slot = at(a); const arr = a.arrived_at ? Date.parse(a.arrived_at) : null;
  return arr && arr > slot ? arr : slot;
}
export const isLate = (a: Appointment & { arrived_at?: string | null }) => !!a.arrived_at && Date.parse(a.arrived_at) > at(a) + 10 * 6e4;
export const byTurn = <T extends Appointment>(xs: T[]) => [...xs].sort((a, b) => orderKey(a) - orderKey(b) || (a.created_at || '').localeCompare(b.created_at || ''));

export const SOURCES = ['Friend', 'Facebook', 'Instagram', 'Google search', 'Other website', 'Other doctor', 'TikTok', 'Call', 'Walk-in'];
