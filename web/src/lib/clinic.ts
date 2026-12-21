import type { Appointment, Doctor, KindSched, Invoice, LabTest, Patient, Payment, Pkg, Refund, Installment } from './types';
import { addDays, fromMin, nowMin, toMin, today } from './format';

export type Kind = 'appt' | 'session' | 'surgery';
export const qKind = (a: Appointment): Kind => a.type === 'Surgery' ? 'surgery' : (a.package_id || ['Session', 'InBody'].includes(a.type)) ? 'session' : 'appt';
// sessions are not used: visits are consultations, follow-ups or surgeries
export const KINDS: [Kind, string, string][] = [['appt', 'Consultations & follow-ups', 'Consultation'], ['surgery', 'Surgeries', 'Surgery']];
export const ACTIVE = ['Booked', 'Confirmed', 'Arrived', 'With doctor'];
export const kindOfType = (t?: string | null): Kind => t === 'Surgery' ? 'surgery' : (t === 'Session' || t === 'InBody') ? 'session' : 'appt';
export const DEF_SLOT: Record<Kind, number> = { appt: 30, session: 30, surgery: 120 };
/** The doctor's schedule for one kind of visit. Falls back to the general week (appointments/sessions) when not set. */
export function schedFor(d: Doctor, kind: Kind): KindSched {
  const s = d.schedule?.[kind]; if (s && s.days) return { slot: +s.slot || DEF_SLOT[kind], days: s.days };
  if (kind === 'surgery') return { slot: 120, days: {} };
  const days: Record<string, [number, number] | null> = {};
  for (let i = 0; i < 7; i++) { const k = String(i); days[k] = d.week && Object.prototype.hasOwnProperty.call(d.week, k) ? d.week[k] : [d.start_hour, d.end_hour]; }
  return { slot: DEF_SLOT[kind], days };
}
export const docHours = (d: Doctor, date: string, kind: Kind = 'appt'): [number, number] | null => {
  const h = schedFor(d, kind).days[String(new Date(date + 'T00:00:00').getDay())]; return h ? [+h[0], +h[1]] : null;
};
export const apptLen = (d: Doctor, a: Appointment) => schedFor(d, qKind(a)).slot;
export function slotLen(kind: Kind, slot: number) { return kind === 'surgery' ? 120 : slot || 30; }
export interface Slot { t: string; end: string; a?: Appointment; block?: any; free?: boolean }
export function doctorSlots(d: Doctor, kind: Kind, date: string, appts: Appointment[], blocks: any[], slotOf: (spec?: string | null) => number): Slot[] | null {
  const h = docHours(d, date, kind); if (!h) return null; void slotOf;
  const len = schedFor(d, kind).slot;
  const bk = appts.filter(a => a.doctor_id === d.id && a.date === date && !['Cancelled', 'Rescheduled'].includes(a.status))
    .map(a => ({ a, s: toMin(a.time), e: toMin(a.time) + apptLen(d, a) })).sort((x, y) => x.s - y.s);
  const bl = blocks.filter(b => b.doctor_id === d.id && b.date === date).map(b => ({ s: toMin(b.time_from), e: toMin(b.time_to), b }));
  const out: Slot[] = []; const isToday = date === today(); const nm = nowMin();
  let m = Math.round(h[0] * 60); const endM = Math.round(h[1] * 60);
  while (m < endM) {
    const b = bk.find(x => x.s <= m && x.e > m) || bk.find(x => x.s > m && x.s < m + len);
    if (b) { out.push({ t: fromMin(b.s), end: fromMin(b.e), a: b.a }); m = Math.max(m + 5, b.e); bk.splice(bk.indexOf(b), 1); continue; }
    const k = bl.find(x => x.s <= m && x.e > m); if (k) { out.push({ t: fromMin(m), end: fromMin(k.e), block: k.b }); m = k.e; continue; }
    if (m + len <= endM && !(date < today() || (isToday && m < nm))) out.push({ t: fromMin(m), end: fromMin(m + len), free: true });
    m += len;
  }
  bk.forEach(b => out.push({ t: fromMin(b.s), end: fromMin(b.e), a: b.a }));
  return out.sort((x, y) => x.t.localeCompare(y.t));
}
export function freeTimes(d: Doctor, date: string, appts: Appointment[], blocks: any[], kind: Kind, ignoreId?: string) {
  const h = docHours(d, date, kind); if (!h) return [];
  const slot = schedFor(d, kind).slot;
  const taken = appts.filter(a => a.doctor_id === d.id && a.date === date && !['Cancelled', 'Rescheduled', 'No-show'].includes(a.status) && a.id !== ignoreId).map(a => [toMin(a.time), toMin(a.time) + apptLen(d, a)]);
  blocks.filter(b => b.doctor_id === d.id && b.date === date).forEach(b => taken.push([toMin(b.time_from), toMin(b.time_to)]));
  const out: { time: string; free: boolean }[] = []; const nm = nowMin();
  for (let m = Math.round(h[0] * 60); m + slot <= Math.round(h[1] * 60); m += slot) { const busy = taken.some(([a, b]) => m < b && m + slot > a); out.push({ time: fromMin(m), free: !busy && !(date === today() && m < nm) && date >= today() }); }
  return out;
}
// ---------- patients ----------
export function patStage(p: Patient, appts: Appointment[], pkgs: Pkg[]) {
  const surg = appts.filter(a => a.patient_id === p.id && a.type === 'Surgery');
  const done = surg.filter(a => a.status === 'Done').sort((a, b) => b.date.localeCompare(a.date))[0];
  if (done) return { key: 'post', label: 'Post-op', cls: 'p-good', op: done };
  const booked = surg.find(a => ACTIVE.includes(a.status)) || pkgs.find(k => k.patient_id === p.id && k.type === 'Surgery' && k.status === 'Active');
  if (booked) return { key: 'pre', label: 'Surgery booked', cls: 'p-info', op: null as Appointment | null };
  const lb = p.stage || 'Consultation';
  return { key: STAGE_KEY[lb] || 'consult', label: lb, cls: lb === 'Post-op' ? 'p-good' : lb === 'Pre-op' ? 'p-warn' : 'p-info', op: null as Appointment | null };
}
/** Stages reception picks when opening a file. Surgery booked / Post-op are also set automatically from surgeries. */
export const PAT_STAGES = ['Consultation', 'Follow-up', 'Sessions', 'Pre-op', 'Post-op'];
const STAGE_KEY: Record<string, string> = { Consultation: 'consult', 'Follow-up': 'follow', Sessions: 'sessions', 'Pre-op': 'pre', 'Post-op': 'post' };
export const nextVisit = (pid: string, appts: Appointment[]) => appts.filter(a => a.patient_id === pid && a.date >= today() && ACTIVE.includes(a.status)).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))[0];
// ---------- labs ----------
export function labRange(t: LabTest, gender?: string | null) { const f = gender === 'Female'; return { lo: f && t.lo_f != null ? t.lo_f : t.lo, hi: f && t.hi_f != null ? t.hi_f : t.hi }; }
export function labFlag(t: LabTest, v: number | null | undefined, gender?: string | null) { if (v == null || isNaN(v)) return ''; const r = labRange(t, gender); if (r.lo != null && v < r.lo) return 'L'; if (r.hi != null && v > r.hi) return 'H'; return 'N'; }
export function labDist(t: LabTest, v: number, gender?: string | null) { const r = labRange(t, gender); if (r.lo != null && v < r.lo) return r.lo - v; if (r.hi != null && v > r.hi) return v - r.hi; return 0; }
// ---------- money ----------
export const invNet = (i: Invoice) => +i.price - (i.discount_status === 'Approved' ? +i.discount : 0);
export interface AcctItem { i: Invoice; net: number; paid: number; ref: number; used: number; unpaid: number; count: number; done: number; booked: number; pend: number }
export function account(invs: Invoice[], pays: Payment[], refs: Refund[], pkgs: Pkg[], appts: Appointment[], plan: Installment[]) {
  const items: AcctItem[] = invs.map(i => {
    const net = invNet(i), paid = pays.filter(p => p.invoice_id === i.id).reduce((s, p) => s + +p.amount, 0), ref = refs.filter(r => r.invoice_id === i.id).reduce((s, r) => s + +r.amount, 0);
    const k = pkgs.find(p => p.invoice_id === i.id);
    let count = 1, done = 1, booked = 0;
    if (k) { count = k.session_count || 1; const ap = appts.filter(a => a.package_id === k.id); done = ap.filter(a => a.status === 'Done').length; booked = ap.filter(a => ACTIVE.includes(a.status)).length; if (k.type === 'Surgery') { count = 1; done = appts.some(a => a.patient_id === i.patient_id && a.type === 'Surgery' && a.status === 'Done' && a.date >= i.date) ? 1 : 0; } }
    const used = Math.min(net, Math.round(net * done / count));
    return { i, net, paid: paid - ref, ref, used, unpaid: Math.max(0, net - (paid - ref)), count, done, booked, pend: i.discount_status === 'Pending' ? +i.discount : 0 };
  });
  const net = items.reduce((s, x) => s + x.net, 0), paid = items.reduce((s, x) => s + x.paid, 0), used = items.reduce((s, x) => s + x.used, 0);
  const dueNow = Math.max(0, items.reduce((s, x) => s + Math.max(0, x.used - x.paid), 0));
  const unpaid = items.reduce((s, x) => s + x.unpaid, 0);
  const credit = Math.max(0, paid - net);
  const open = plan.filter(p => !p.paid_on);
  return { items, net, paid, used, dueNow, unpaid, future: Math.max(0, unpaid - dueNow), credit, disc: invs.reduce((s, i) => s + (i.discount_status === 'Approved' ? +i.discount : 0), 0), ref: refs.reduce((s, r) => s + +r.amount, 0), overdue: open.filter(p => p.due < today()), nextInst: open.sort((a, b) => a.due.localeCompare(b.due))[0] };
}
export const PERIODS: [string, string][] = [['today', 'Today'], ['7d', 'Last 7 days'], ['30d', 'Last 30 days'], ['90d', 'Last 90 days'], ['month', 'This month'], ['year', 'This year']];
export function perRange(p: string) { const t = today(); if (p === 'today') return { from: t, to: t }; if (p === '7d') return { from: addDays(t, -6), to: t }; if (p === '90d') return { from: addDays(t, -89), to: t }; if (p === 'month') return { from: t.slice(0, 8) + '01', to: t }; if (p === 'year') return { from: t.slice(0, 5) + '01-01', to: t }; return { from: addDays(t, -29), to: t }; }
export const inR = (d: string, r: { from: string; to: string }) => d >= r.from && d <= r.to;
