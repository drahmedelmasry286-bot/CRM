import { addDays, daysBetween, today } from './format';
import { qKind } from './clinic';
import type { Appointment } from './types';

export const PERIODS2: [string, string][] = [['today', 'Today'], ['7d', '7 days'], ['30d', '30 days'], ['90d', '90 days'], ['mtd', 'This month'], ['qtd', 'This quarter'], ['ytd', 'This year'], ['custom', 'Custom']];
export interface Range { from: string; to: string; days: number; prev: { from: string; to: string; days: number } }
export function perRange2(p: string, from?: string, to?: string): Range {
  const T = today(); let f = T, t = T;
  if (p === 'today') f = T; else if (p === '7d') f = addDays(T, -6); else if (p === '30d') f = addDays(T, -29); else if (p === '90d') f = addDays(T, -89);
  else if (p === 'mtd') f = T.slice(0, 8) + '01';
  else if (p === 'qtd') { const m = +T.slice(5, 7), q = Math.floor((m - 1) / 3) * 3 + 1; f = T.slice(0, 5) + String(q).padStart(2, '0') + '-01'; }
  else if (p === 'ytd') f = T.slice(0, 4) + '-01-01';
  else { f = from || addDays(T, -29); t = to || T; if (f > t) [f, t] = [t, f]; }
  const days = daysBetween(f, t) + 1;
  return { from: f, to: t, days, prev: { from: addDays(f, -days), to: addDays(f, -1), days } };
}
export const inR = (d: string | null | undefined, r: { from: string; to: string }) => !!d && d.slice(0, 10) >= r.from && d.slice(0, 10) <= r.to;
export const pctOf = (a: number, b: number) => b ? Math.round(a / b * 100) : 0;
export const sumBy = <T,>(a: T[], f: (x: T) => number) => a.reduce((s, x) => s + (+f(x) || 0), 0);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export interface Bucket { l: string; from: string; to: string }
export function buckets(r: { from: string; to: string; days: number }): Bucket[] {
  const out: Bucket[] = [];
  if (r.days <= 35) { for (let i = 0; i < r.days; i++) { const d = addDays(r.from, i); out.push({ l: r.days <= 8 ? DOW[new Date(d + 'T00:00').getDay()] + ' ' + d.slice(8) : d.slice(8) + '/' + d.slice(5, 7), from: d, to: d }); } }
  else if (r.days <= 130) { let d = r.from; while (d <= r.to) { const e = addDays(d, 6) > r.to ? r.to : addDays(d, 6); out.push({ l: d.slice(8) + '/' + d.slice(5, 7), from: d, to: e }); d = addDays(e, 1); } }
  else { let d = r.from; while (d <= r.to) { const y = +d.slice(0, 4), m = +d.slice(5, 7); const last = new Date(y, m, 0).getDate(); const e0 = d.slice(0, 8) + String(last).padStart(2, '0'); const e = e0 > r.to ? r.to : e0; out.push({ l: MON[m - 1] + ' ' + String(y).slice(2), from: d, to: e }); d = addDays(e, 1); } }
  return out;
}
export const fmtMin = (m: number | null) => m == null ? '—' : m < 60 ? Math.round(m) + ' min' : m < 1440 ? (m / 60).toFixed(1).replace(/\.0$/, '') + ' h' : Math.round(m / 1440) + ' d';
export const kfmt2 = (v: number) => Math.abs(v) >= 1e6 ? (v / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : Math.abs(v) >= 1e3 ? (v / 1e3).toFixed(v >= 1e4 ? 0 : 1).replace(/\.0$/, '') + 'k' : String(Math.round(v));

export interface DashData {
  leads: any[]; calls: any[]; appts: Appointment[]; patients: any[]; packages: any[]; invoices: any[]; payments: any[]; refunds: any[]; expenses: any[]; balances: any[]; inbody: any[]; tasks: any[];
}
const CONTACTED = ['Contacted', 'Interested', 'Thinking', 'Booked', 'Not interested', 'Converted'];
export const isSurg = (a: Appointment) => qKind(a) === 'surgery';
export function firstResp(l: any, calls: any[]) {
  const c = calls.filter(x => x.lead_id === l.id).map(x => x.t).sort()[0]; if (!c) return null;
  const m = (Date.parse(c) - Date.parse(l.created_at)) / 6e4; return m >= 0 ? m : null;
}
export function metrics(D: DashData, r: { from: string; to: string }, doc: string) {
  const dOk = (x: any) => !doc || x.doctor_id === doc;
  const invOf = (id: string) => D.invoices.find(i => i.id === id);
  const leads = D.leads.filter(l => inR(l.created_at, r));
  const contacted = leads.filter(l => D.calls.some(c => c.lead_id === l.id && c.outcome === 'Answered') || CONTACTED.includes(l.status) || l.patient_id);
  const bookedL = leads.filter(l => l.status === 'Booked' || l.patient_id || D.appts.some(a => a.lead_id === l.id));
  const appts = D.appts.filter(a => inR(a.date, r) && a.date <= today() && dOk(a));
  const attended = appts.filter(a => a.status === 'Done'), noshow = appts.filter(a => a.status === 'No-show'), cancelled = appts.filter(a => a.status === 'Cancelled');
  const newPts = D.patients.filter(p => inR(p.created_at, r) && dOk(p));
  const surg = D.appts.filter(a => inR(a.date, r) && a.status === 'Done' && isSurg(a) && dOk(a));
  const pays = D.payments.map(p => ({ ...p, inv: invOf(p.invoice_id) || {} })).filter(p => inR(p.date, r) && dOk(p.inv));
  const refunds = D.refunds.filter(x => inR(x.date, r));
  const invs = D.invoices.filter(i => inR(i.date, r) && dOk(i));
  const exps = D.expenses.filter(e => inR(e.date, r));
  const frts = leads.map(l => firstResp(l, D.calls)).filter((x): x is number => x != null).sort((a, b) => a - b);
  const collected = sumBy(pays, p => +p.amount), refundT = sumBy(refunds, x => +x.amount), expT = sumBy(exps, e => +e.amount);
  return {
    leads, contacted, bookedL, appts, attended, noshow, cancelled, newPts, surg, pays, refunds, invs, exps,
    collected, refundT, expT, invoiced: sumBy(invs, i => +i.price - (i.discount_status === 'Approved' ? +i.discount : 0)),
    discounts: sumBy(invs.filter(i => i.discount_status === 'Approved'), i => +i.discount),
    frt: frts.length ? frts[Math.floor(frts.length / 2)] : null,
    showRate: pctOf(attended.length, attended.length + noshow.length), bookRate: pctOf(bookedL.length, leads.length), contactRate: pctOf(contacted.length, leads.length),
    net: collected - refundT - expT,
  };
}
export type Metrics = ReturnType<typeof metrics>;
