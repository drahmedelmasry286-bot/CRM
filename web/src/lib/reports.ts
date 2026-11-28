import { addDays, daysBetween, fdate, money, today } from './format';
import { buckets, fmtMin, firstResp, inR, isSurg, pctOf, sumBy, type Range } from './dash';
import { labFlag } from './clinic';
import type { Appointment, Doctor, LabTest, Service, Staff } from './types';

export interface RepData {
  leads: any[]; calls: any[]; appts: Appointment[]; patients: any[]; packages: any[]; invoices: any[]; payments: any[]; refunds: any[]; expenses: any[];
  inbody: any[]; tasks: any[]; labs: any[]; audit: any[]; notes: any[];
}
export interface RepCtx { D: RepData; doctors: Doctor[]; staff: Staff[]; services: Service[]; labTests: LabTest[]; can: (p: string) => boolean; money: boolean; clinical: boolean; role: string | null; me: Staff | null }
export interface Col { k: string; l: string; n?: 1; f?: 'money' | 'pct' | 'date' | 'dt' | 'min' | 'kg' | 'x'; m?: 1; pill?: 1; link?: (x: any) => string }
export type Chart = { t: 'bar'; labels: string[]; series: { n: string; c?: string; vals: number[] }[]; stacked?: 1; money?: 1; title: string; w?: number }
  | { t: 'line'; labels: string[]; series: { n: string; c?: string; vals: (number | null)[] }[]; unit?: string; title: string }
  | { t: 'donut'; parts: { l: string; v: number; c?: string }[]; money?: 1; title: string; center?: string }
  | { t: 'hbar'; rows: { l: string; v: number; c?: string; sub?: string }[]; money?: 1; pct?: 1; c?: string; title: string };
export interface RepOut { kpis: [string, string | number][]; chart: Chart | null; cols: Col[]; rows: any[]; total?: string[] }
export interface Report { id: string; g: string; n: string; d: string; ic: string; need: (c: RepCtx) => boolean; fl: string[]; noPeriod?: 1; run: (f: Record<string, string>, r: Range, c: RepCtx) => RepOut }

export const RFMT: Record<string, (v: any) => string> = {
  money: v => v == null ? '—' : money(v), pct: v => v == null ? '—' : v + '%', date: v => v ? fdate(v) + ' ' + String(v).slice(0, 4) : '—',
  dt: v => v ? new Date(v).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—',
  min: v => fmtMin(v), kg: v => v == null ? '—' : (+v).toFixed(1) + ' kg', x: v => v == null ? '—' : (+v).toFixed(1) + '×',
};
export const PILL: Record<string, string> = { Booked: 'p-info', Confirmed: 'p-good', 'On time': 'p-good', Approved: 'p-good', Active: 'p-good', Answered: 'p-good', 'No-show': 'p-bad', Cancelled: 'p-bad', Overdue: 'p-bad', 'Not interested': 'p-bad', High: 'p-bad', Low: 'p-warn', Late: 'p-warn', Pending: 'p-warn', 'No answer': 'p-warn', New: 'p-info', Thinking: 'p-violet', Interested: 'p-violet', 'Over 90 days': 'p-bad', '61–90 days': 'p-warn', '31–60 days': 'p-warn' };
const CH = ['#5563de', '#a8d88f', '#f6c98a', '#a9cdf5', '#d7c4f3', '#8fd3c4', '#f5b7c0', '#c8d0e8', '#e3e5ee'];
const T0 = () => today();

export function rfOptions(k: string, c: RepCtx): [string, string][] {
  const D = c.D; const uniq = (a: any[]) => [...new Set(a.filter(Boolean))] as string[];
  switch (k) {
    case 'doc': return c.doctors.map(d => [d.id, d.name]);
    case 'src': return uniq(D.leads.map(l => l.source)).map(s => [s, s]);
    case 'agent': return c.staff.filter(u => u.role === 'agent').map(u => [u.id, u.name]);
    case 'lstatus': return uniq(D.leads.map(l => l.status)).map(s => [s, s]);
    case 'astatus': return ['Booked', 'Confirmed', 'Arrived', 'With doctor', 'Done', 'No-show', 'Cancelled'].map(s => [s, s]);
    case 'atype': return uniq(D.appts.map(a => a.type)).map(s => [s, s]);
    case 'method': return uniq(D.payments.map(p => p.method)).map(s => [s, s]);
    case 'svc': return uniq(D.invoices.map(i => i.item)).map(s => [s, s]);
    case 'etype': return uniq(D.expenses.map(e => e.type)).map(s => [s, s]);
    case 'user': return uniq([...D.payments.map(p => p.by_name), ...D.audit.map(a => a.user_name), ...c.staff.map(s => s.name)]).map(s => [s, s]);
  }
  return [];
}
export const RF_LABEL: Record<string, string> = { doc: 'Doctor', src: 'Source', agent: 'Agent', lstatus: 'Lead status', astatus: 'Status', atype: 'Visit type', method: 'Method', svc: 'Service', etype: 'Expense type', user: 'Staff member' };

// ---------- shared helpers ----------
const docName = (c: RepCtx, id?: string | null) => c.doctors.find(d => d.id === id)?.name || '—';
const uName = (c: RepCtx, id?: string | null) => c.staff.find(s => s.id === id)?.name || '—';
const pat = (c: RepCtx, id?: string | null) => c.D.patients.find(p => p.id === id) || { name: '—', phone: '', file_no: '' };
const svcName = (c: RepCtx, id?: string | null) => c.services.find(s => s.id === id)?.name || 'Service';
const inv = (c: RepCtx, id?: string | null) => c.D.invoices.find(i => i.id === id);
const pays = (c: RepCtx) => c.D.payments.map(p => ({ ...p, inv: inv(c, p.invoice_id) || {} }));
const booked = (c: RepCtx, l: any) => l.status === 'Booked' || !!l.patient_id || c.D.appts.some(a => a.lead_id === l.id);
const patOp = (c: RepCtx, pid: string) => { const s = c.D.packages.filter(x => x.patient_id === pid && x.type === 'Surgery').map(x => ({ x, a: c.D.appts.find(a => a.package_id === x.id && a.status === 'Done') })).filter(o => o.a).sort((a, b) => b.a!.date.localeCompare(a.a!.date))[0]; return s ? { name: svcName(c, s.x.service_id), date: s.a!.date } : null; };
const pkgStats = (c: RepCtx, ps: any) => { const ap = c.D.appts.filter(a => a.package_id === ps.id); const done = ap.filter(a => a.status === 'Done').length; const bk = ap.filter(a => ['Booked', 'Confirmed', 'Arrived', 'With doctor'].includes(a.status)).length; return { done, booked: bk, left: ps.status === 'Cancelled' ? 0 : Math.max(0, (ps.session_count || 1) - done - bk) }; };
const patStage = (c: RepCtx, pid: string) => { const op = patOp(c, pid); if (op) return 'Post-op · day ' + daysBetween(op.date, T0()); if (c.D.packages.some(x => x.patient_id === pid && x.type === 'Surgery')) return 'Surgery booked'; return 'Consultation'; };
function ewlAt(c: RepCtx, P: any, months: number) {
  const op = patOp(c, P.id); if (!op) return null; const tgt = addDays(op.date, months * 30); if (tgt > T0()) return null;
  const w = c.D.inbody.filter(x => x.patient_id === P.id && x.weight).sort((a, b) => a.date.localeCompare(b.date)); const pre = w.filter(x => x.date <= op.date).slice(-1)[0] || w[0];
  const near = w.filter(x => Math.abs(daysBetween(x.date, tgt)) <= 20).sort((a, b) => Math.abs(daysBetween(a.date, tgt)) - Math.abs(daysBetween(b.date, tgt)))[0];
  if (!pre || !near) return null; const ideal = 25 * Math.pow((+P.medical?.height || 165) / 100, 2); if (+pre.weight <= ideal) return null;
  return (+pre.weight - +near.weight) / (+pre.weight - ideal) * 100;
}
function docCap(c: RepCtx, dId: string, r: Range) { const d = c.doctors.find(x => x.id === dId); if (!d) return 0; let tot = 0; for (let i = 0; i < r.days; i++) { const x = addDays(r.from, i); if (x > T0()) break; const dow = String(new Date(x + 'T00:00').getDay()); const s = d.schedule?.appt; const hh = s ? s.days[dow] : (d.week || {})[dow]; const h0 = hh === undefined ? [d.start_hour, d.end_hour] : hh; if (h0) tot += Math.max(0, Math.floor((h0[1] - h0[0]) * 60 / (s?.slot || 30))); } return tot; }
const phone = (c: RepCtx, p?: string) => !p ? '—' : c.role === 'accountant' ? '•••• ' + String(p).slice(-3) : p;

export const REPORTS: Report[] = [
  { id: 'lead-sources', g: 'Marketing & leads', n: 'Source & campaign performance', d: 'Leads, bookings, patients and money collected per source and campaign', ic: 'leads', need: c => c.can('leads') || c.can('reports'), fl: ['src', 'agent'], run(f, r, c) {
    const L = c.D.leads.filter(l => inR(l.created_at, r) && (!f.src || l.source === f.src) && (!f.agent || l.agent_id === f.agent));
    const P = pays(c); const keys = [...new Set(L.map(l => (l.source || 'Other') + '|' + (l.campaign || '—')))];
    const rows = keys.map(k => { const [s, cp] = k.split('|'); const ls = L.filter(l => (l.source || 'Other') === s && (l.campaign || '—') === cp); const bk = ls.filter(l => booked(c, l)); const show = ls.filter(l => c.D.appts.some(a => a.lead_id === l.id && a.status === 'Done')); const pts = ls.filter(l => l.patient_id); const rev = sumBy(P.filter(p => pts.some(l => l.patient_id === p.inv.patient_id)), p => +p.amount); return { s, c: cp, n: ls.length, b: bk.length, br: pctOf(bk.length, ls.length), sh: show.length, p: pts.length, rev }; }).sort((a, b) => b.n - a.n);
    const bySrc: Record<string, number> = {}; L.forEach(l => { const s = l.source || 'Other'; bySrc[s] = (bySrc[s] || 0) + 1; });
    return { kpis: [['Leads', L.length], ['Booked', sumBy(rows, x => x.b)], ['Booking rate', pctOf(sumBy(rows, x => x.b), L.length) + '%'], ['Became patients', sumBy(rows, x => x.p)], ...(c.money ? [['Collected from them', money(sumBy(rows, x => x.rev))] as [string, string]] : [])],
      chart: { t: 'hbar', rows: Object.entries(bySrc).sort((a, b) => b[1] - a[1]).map(([l, v]) => ({ l, v })), title: 'Leads by source' },
      cols: [{ k: 's', l: 'Source' }, { k: 'c', l: 'Campaign' }, { k: 'n', l: 'Leads', n: 1 }, { k: 'b', l: 'Booked', n: 1 }, { k: 'br', l: 'Booking %', n: 1, f: 'pct' }, { k: 'sh', l: 'Attended', n: 1 }, { k: 'p', l: 'Patients', n: 1 }, { k: 'rev', l: 'Collected', n: 1, f: 'money', m: 1 }], rows, total: ['n', 'b', 'sh', 'p', 'rev'] };
  } },
  { id: 'leads-list', g: 'Marketing & leads', n: 'Lead list', d: 'Every lead with source, agent, status and response time', ic: 'leads', need: c => c.can('leads'), fl: ['src', 'agent', 'lstatus'], run(f, r, c) {
    const all = ['admin', 'subadmin', 'supervisor', 'marketing'].includes(c.role || '');
    const rows = c.D.leads.filter(l => inR(l.created_at, r) && (!f.src || l.source === f.src) && (!f.agent || l.agent_id === f.agent) && (!f.lstatus || l.status === f.lstatus) && (all || l.agent_id === c.me?.id))
      .map(l => ({ id: l.id, t: l.created_at, name: l.name, phone: phone(c, l.phone), s: l.source, c: l.campaign, a: uName(c, l.agent_id), st: l.status, fr: firstResp(l, c.D.calls), calls: c.D.calls.filter(x => x.lead_id === l.id).length, p: l.patient_id ? 'Yes' : 'No' })).sort((a, b) => b.t.localeCompare(a.t));
    const st: Record<string, number> = {}; rows.forEach(x => { st[x.st] = (st[x.st] || 0) + 1; }); const fr = rows.map(x => x.fr).filter((x): x is number => x != null).sort((a, b) => a - b);
    return { kpis: [['Leads', rows.length], ['Booked', st.Booked || 0], ['Not interested', st['Not interested'] || 0], ['No answer', st['No answer'] || 0], ['Median first response', fmtMin(fr.length ? fr[Math.floor(fr.length / 2)] : null)]],
      chart: { t: 'donut', parts: Object.entries(st).sort((a, b) => b[1] - a[1]).map(([l, v]) => ({ l, v })), title: 'By status', center: 'leads' },
      cols: [{ k: 't', l: 'Created', f: 'dt' }, { k: 'name', l: 'Name', link: x => `/leads/${x.id}` }, { k: 'phone', l: 'Phone' }, { k: 's', l: 'Source' }, { k: 'c', l: 'Campaign' }, { k: 'a', l: 'Agent' }, { k: 'st', l: 'Status', pill: 1 }, { k: 'fr', l: 'First response', n: 1, f: 'min' }, { k: 'calls', l: 'Calls', n: 1 }, { k: 'p', l: 'Patient file' }], rows };
  } },
  { id: 'agents', g: 'Marketing & leads', n: 'Call center performance', d: 'Calls, talk time, response speed and bookings per agent', ic: 'phone', need: c => c.can('leads') && ['admin', 'subadmin', 'supervisor'].includes(c.role || ''), fl: ['src'], run(f, r, c) {
    const L = c.D.leads.filter(l => inR(l.created_at, r) && (!f.src || l.source === f.src));
    const rows = c.staff.filter(u => u.role === 'agent').map(u => { const ls = L.filter(l => l.agent_id === u.id); const calls = c.D.calls.filter(x => ls.some(l => l.id === x.lead_id)); const ans = calls.filter(x => x.outcome === 'Answered'); const fr = ls.map(l => firstResp(l, c.D.calls)).filter((x): x is number => x != null).sort((a, b) => a - b); const bk = ls.filter(l => booked(c, l)); return { a: u.name, n: ls.length, calls: calls.length, ans: ans.length, talk: Math.round(sumBy(ans, x => +x.duration_sec || 0) / 60), fr: fr.length ? fr[Math.floor(fr.length / 2)] : null, sla: pctOf(fr.filter(x => x <= 15).length, fr.length), b: bk.length, br: pctOf(bk.length, ls.length) }; });
    return { kpis: [['Leads handled', sumBy(rows, x => x.n)], ['Calls made', sumBy(rows, x => x.calls)], ['Answered', pctOf(sumBy(rows, x => x.ans), sumBy(rows, x => x.calls)) + '%'], ['Talk time', sumBy(rows, x => x.talk) + ' min'], ['Booked', sumBy(rows, x => x.b)]],
      chart: { t: 'bar', w: 640, labels: rows.map(x => x.a), series: [{ n: 'Leads', vals: rows.map(x => x.n), c: '#c8d0e8' }, { n: 'Booked', vals: rows.map(x => x.b), c: '#5563de' }], title: 'Leads vs bookings' },
      cols: [{ k: 'a', l: 'Agent' }, { k: 'n', l: 'Leads', n: 1 }, { k: 'calls', l: 'Calls', n: 1 }, { k: 'ans', l: 'Answered', n: 1 }, { k: 'talk', l: 'Talk min', n: 1 }, { k: 'fr', l: 'Median first response', n: 1, f: 'min' }, { k: 'sla', l: 'Within 15 min', n: 1, f: 'pct' }, { k: 'b', l: 'Booked', n: 1 }, { k: 'br', l: 'Booking %', n: 1, f: 'pct' }], rows, total: ['n', 'calls', 'ans', 'talk', 'b'] };
  } },
  { id: 'speed', g: 'Marketing & leads', n: 'Speed to lead', d: 'How first-call speed affects bookings', ic: 'clock', need: c => c.can('leads'), fl: ['src', 'agent'], run(f, r, c) {
    const L = c.D.leads.filter(l => inR(l.created_at, r) && (!f.src || l.source === f.src) && (!f.agent || l.agent_id === f.agent));
    const B: [string, number, number][] = [['Under 5 min', 0, 5], ['5–15 min', 5, 15], ['15–60 min', 15, 60], ['1–4 hours', 60, 240], ['4–24 hours', 240, 1440], ['Over 1 day', 1440, 1e9], ['Never called', -1, -1]];
    const rows = B.map(([l, a, b]) => { const ls = L.filter(x => { const v = firstResp(x, c.D.calls); return a < 0 ? v == null : v != null && v >= a && v < b; }); const bk = ls.filter(x => booked(c, x)); return { l, n: ls.length, share: pctOf(ls.length, L.length), b: bk.length, br: pctOf(bk.length, ls.length) }; });
    return { kpis: [['Leads', L.length], ['Called within 15 min', pctOf(sumBy(rows.slice(0, 2), x => x.n), L.length) + '%'], ['Booking rate if under 15 min', pctOf(sumBy(rows.slice(0, 2), x => x.b), sumBy(rows.slice(0, 2), x => x.n)) + '%'], ['Booking rate if over 1 hour', pctOf(sumBy(rows.slice(3, 6), x => x.b), sumBy(rows.slice(3, 6), x => x.n)) + '%']],
      chart: { t: 'hbar', rows: rows.map(x => ({ l: x.l, v: x.br, sub: x.n + ' leads' })), pct: 1, title: 'Booking rate by first-call speed' },
      cols: [{ k: 'l', l: 'First call' }, { k: 'n', l: 'Leads', n: 1 }, { k: 'share', l: 'Share', n: 1, f: 'pct' }, { k: 'b', l: 'Booked', n: 1 }, { k: 'br', l: 'Booking %', n: 1, f: 'pct' }], rows, total: ['n', 'b'] };
  } },
  { id: 'lost', g: 'Marketing & leads', n: 'Lost leads', d: 'Leads that did not book, by reason and source', ic: 'x', need: c => c.can('leads'), fl: ['src', 'agent'], run(f, r, c) {
    const L = c.D.leads.filter(l => inR(l.created_at, r) && (!f.src || l.source === f.src) && (!f.agent || l.agent_id === f.agent) && ['Not interested', 'No answer', 'Wrong number', 'Thinking'].includes(l.status));
    const st: Record<string, number> = {}; L.forEach(l => { st[l.status] = (st[l.status] || 0) + 1; });
    const rows = L.map(l => ({ id: l.id, t: l.created_at, name: l.name, s: l.source, a: uName(c, l.agent_id), st: l.status, calls: c.D.calls.filter(x => x.lead_id === l.id).length, last: (c.D.calls.filter(x => x.lead_id === l.id).map(x => x.t).sort().pop() || '') })).sort((a, b) => b.t.localeCompare(a.t));
    return { kpis: [['Not booked', L.length], ['Not interested', st['Not interested'] || 0], ['Never reached', (st['No answer'] || 0) + (st['Wrong number'] || 0)], ['Still thinking', st.Thinking || 0]],
      chart: { t: 'hbar', rows: Object.entries(st).sort((a, b) => b[1] - a[1]).map(([l, v]) => ({ l, v })), title: 'Why they did not book', c: '#f6c98a' },
      cols: [{ k: 't', l: 'Created', f: 'dt' }, { k: 'name', l: 'Name', link: x => `/leads/${x.id}` }, { k: 's', l: 'Source' }, { k: 'a', l: 'Agent' }, { k: 'st', l: 'Status', pill: 1 }, { k: 'calls', l: 'Calls', n: 1 }, { k: 'last', l: 'Last call', f: 'dt' }], rows };
  } },
  { id: 'appts', g: 'Appointments', n: 'Appointments', d: 'All appointments by date, doctor, type and status', ic: 'calendar', need: c => c.can('calendar') || c.can('reception'), fl: ['doc', 'astatus', 'atype'], run(f, r, c) {
    const A = c.D.appts.filter(a => inR(a.date, r) && (!f.doc || a.doctor_id === f.doc) && (!f.astatus || a.status === f.astatus) && (!f.atype || a.type === f.atype)).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
    const rows = A.map(a => ({ id: a.id, pid: a.patient_id, d: a.date, t: a.time.slice(0, 5), name: a.name, phone: phone(c, a.phone || ''), doc: docName(c, a.doctor_id), type: a.type, st: a.status, src: (a.lead_id && c.D.leads.find(l => l.id === a.lead_id)?.source) || '—' }));
    const st: Record<string, number> = {}; A.forEach(a => { st[a.status] = (st[a.status] || 0) + 1; }); const bk = buckets(r);
    return { kpis: [['Appointments', A.length], ['Attended', st.Done || 0], ['No-show', st['No-show'] || 0], ['Cancelled', st.Cancelled || 0], ['Show rate', pctOf(st.Done || 0, (st.Done || 0) + (st['No-show'] || 0)) + '%']],
      chart: { t: 'bar', labels: bk.map(b => b.l), series: ([['Done', '#a8d88f'], ['No-show', '#f5b7c0'], ['Cancelled', '#e3e5ee'], ['Booked', '#a9cdf5'], ['Confirmed', '#8fd3c4']] as [string, string][]).map(([s, col]) => ({ n: s, c: col, vals: bk.map(b => A.filter(a => a.status === s && inR(a.date, b)).length) })).filter(s => sumBy(s.vals, v => v)), stacked: 1, title: 'By outcome' },
      cols: [{ k: 'd', l: 'Date', f: 'date' }, { k: 't', l: 'Time' }, { k: 'name', l: 'Patient / lead', link: x => x.pid ? `/patients/${x.pid}?tab=appts` : '/appointments' }, { k: 'phone', l: 'Phone' }, { k: 'doc', l: 'Doctor' }, { k: 'type', l: 'Type' }, { k: 'src', l: 'Lead source' }, { k: 'st', l: 'Status', pill: 1 }], rows };
  } },
  { id: 'noshows', g: 'Appointments', n: 'No-shows & cancellations', d: 'Missed appointments by doctor, type and weekday', ic: 'x', need: c => c.can('calendar') || c.can('reception'), fl: ['doc', 'atype'], run(f, r, c) {
    const A = c.D.appts.filter(a => inR(a.date, r) && a.date <= T0() && (!f.doc || a.doctor_id === f.doc) && (!f.atype || a.type === f.atype));
    const miss = A.filter(a => ['No-show', 'Cancelled'].includes(a.status)); const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const byDay = days.map((d, i) => { const x = A.filter(a => new Date(a.date + 'T00:00').getDay() === i); return { l: d, v: pctOf(x.filter(a => a.status === 'No-show').length, x.filter(a => ['Done', 'No-show'].includes(a.status)).length), sub: x.length + ' appointments', n: x.length }; }).filter(x => x.n);
    const rows = miss.map(a => ({ id: a.id, pid: a.patient_id, d: a.date, t: a.time.slice(0, 5), name: a.name, phone: phone(c, a.phone || ''), doc: docName(c, a.doctor_id), type: a.type, st: a.status, rebooked: c.D.appts.some(b => b.id !== a.id && ((b.patient_id && b.patient_id === a.patient_id) || (b.lead_id && b.lead_id === a.lead_id)) && b.date > a.date) ? 'Yes' : 'No' })).sort((a, b) => b.d.localeCompare(a.d));
    const ns = A.filter(a => a.status === 'No-show').length;
    return { kpis: [['Appointments', A.length], ['No-shows', ns], ['Cancelled', A.filter(a => a.status === 'Cancelled').length], ['No-show rate', pctOf(ns, A.filter(a => ['Done', 'No-show'].includes(a.status)).length) + '%'], ['Rebooked', pctOf(rows.filter(x => x.rebooked === 'Yes').length, rows.length) + '%']],
      chart: { t: 'hbar', rows: byDay, pct: 1, title: 'No-show rate by weekday', c: '#f5b7c0' },
      cols: [{ k: 'd', l: 'Date', f: 'date' }, { k: 't', l: 'Time' }, { k: 'name', l: 'Name', link: x => x.pid ? `/patients/${x.pid}?tab=appts` : '/appointments' }, { k: 'phone', l: 'Phone' }, { k: 'doc', l: 'Doctor' }, { k: 'type', l: 'Type' }, { k: 'st', l: 'Status', pill: 1 }, { k: 'rebooked', l: 'Rebooked' }], rows };
  } },
  { id: 'utilization', g: 'Appointments', n: 'Doctor utilization', d: 'Available slots vs booked and attended per doctor', ic: 'queue', need: c => c.can('calendar') || c.can('reports'), fl: ['doc'], run(f, r, c) {
    const rows = c.doctors.filter(d => !f.doc || d.id === f.doc).map(d => { const A = c.D.appts.filter(a => a.doctor_id === d.id && inR(a.date, r) && a.date <= T0()); const cp = docCap(c, d.id, r); const used = A.filter(a => a.status !== 'Cancelled').length; return { d: d.name, cap: cp, booked: used, done: A.filter(a => a.status === 'Done').length, ns: A.filter(a => a.status === 'No-show').length, util: pctOf(used, cp), surg: A.filter(a => a.status === 'Done' && isSurg(a)).length }; });
    return { kpis: [['Available slots', sumBy(rows, x => x.cap)], ['Booked', sumBy(rows, x => x.booked)], ['Attended', sumBy(rows, x => x.done)], ['Utilization', pctOf(sumBy(rows, x => x.booked), sumBy(rows, x => x.cap)) + '%']],
      chart: { t: 'hbar', rows: rows.map(x => ({ l: x.d, v: x.util, sub: `${x.booked} of ${x.cap} slots` })), pct: 1, title: 'Utilization' },
      cols: [{ k: 'd', l: 'Doctor' }, { k: 'cap', l: 'Slots', n: 1 }, { k: 'booked', l: 'Booked', n: 1 }, { k: 'done', l: 'Attended', n: 1 }, { k: 'ns', l: 'No-shows', n: 1 }, { k: 'surg', l: 'Surgeries', n: 1 }, { k: 'util', l: 'Utilization', n: 1, f: 'pct' }], rows, total: ['cap', 'booked', 'done', 'ns', 'surg'] };
  } },
  { id: 'new-patients', g: 'Patients & clinical', n: 'New patient files', d: 'Files opened, with source, doctor and what they paid', ic: 'patients', need: c => c.can('patients'), fl: ['doc', 'src'], run(f, r, c) {
    const P = c.D.patients.filter(p => inR(p.created_at, r) && (!f.doc || p.doctor_id === f.doc) && (!f.src || (p.source || '').startsWith(f.src))); const PP = pays(c);
    const rows = P.map(p => ({ id: p.id, d: p.created_at, file: p.file_no, name: p.name, phone: phone(c, p.phone), src: (p.source || '—').split(' · ')[0], doc: docName(c, p.doctor_id), stage: patStage(c, p.id), paid: sumBy(PP.filter(x => x.inv.patient_id === p.id), x => +x.amount), bal: sumBy(c.D.invoices.filter(i => i.patient_id === p.id), i => Math.max(0, +i.balance || 0)) })).sort((a, b) => b.d.localeCompare(a.d));
    const bs: Record<string, number> = {}; rows.forEach(x => { bs[x.src] = (bs[x.src] || 0) + 1; });
    return { kpis: [['New files', rows.length], ['Went to surgery', rows.filter(x => /Post-op|Surgery/i.test(x.stage)).length], ...(c.money ? [['Collected from them', money(sumBy(rows, x => x.paid))], ['Still owed', money(sumBy(rows, x => x.bal))]] as [string, string][] : [])],
      chart: { t: 'donut', parts: Object.entries(bs).sort((a, b) => b[1] - a[1]).map(([l, v]) => ({ l, v })), title: 'By source', center: 'files' },
      cols: [{ k: 'd', l: 'Opened', f: 'date' }, { k: 'file', l: 'File' }, { k: 'name', l: 'Name', link: x => `/patients/${x.id}` }, { k: 'phone', l: 'Phone' }, { k: 'src', l: 'Source' }, { k: 'doc', l: 'Doctor' }, { k: 'stage', l: 'Stage' }, { k: 'paid', l: 'Paid', n: 1, f: 'money', m: 1 }, { k: 'bal', l: 'Balance', n: 1, f: 'money', m: 1 }], rows, total: ['paid', 'bal'] };
  } },
  { id: 'outcomes', g: 'Patients & clinical', n: 'Weight-loss outcomes', d: 'Weight lost, %TWL and %EWL for every operated patient', ic: 'target', need: c => c.clinical, fl: ['doc', 'svc'], run(f, r, c) {
    const rows = c.D.patients.filter(p => !f.doc || p.doctor_id === f.doc).map(p => { const op = patOp(c, p.id); if (!op || op.date > r.to || (f.svc && op.name !== f.svc)) return null; const w = c.D.inbody.filter(x => x.patient_id === p.id && x.weight).sort((a, b) => a.date.localeCompare(b.date)); const pre = w.filter(x => x.date <= op.date).slice(-1)[0] || w[0], cur = w[w.length - 1]; if (!pre || !cur) return null; const ideal = 25 * Math.pow((+p.medical?.height || 165) / 100, 2); const w0 = +pre.weight, w1 = +cur.weight; return { id: p.id, name: p.name, op: op.name, d: op.date, mo: Math.floor(daysBetween(op.date, T0()) / 30), w0, w1, lost: +(w0 - w1).toFixed(1), twl: +((w0 - w1) / w0 * 100).toFixed(1), ewl: w0 > ideal ? Math.round((w0 - w1) / (w0 - ideal) * 100) : null, doc: docName(c, p.doctor_id) }; }).filter(Boolean).sort((a: any, b: any) => a.d.localeCompare(b.d)) as any[];
    const curve = [1, 2, 3, 4, 5, 6].map(mo => { const v = c.D.patients.filter(p => !f.doc || p.doctor_id === f.doc).map(p => ewlAt(c, p, mo)).filter((x): x is number => x != null); return v.length ? +(sumBy(v, x => x) / v.length).toFixed(1) : null; });
    const avg = (k: string) => { const v = rows.filter(x => x[k] != null); return v.length ? (sumBy(v, x => x[k]) / v.length).toFixed(1) : '—'; };
    return { kpis: [['Operated patients', rows.length], ['Average lost', avg('lost') + ' kg'], ['Average %TWL', avg('twl') + '%'], ['Average %EWL', avg('ewl') + '%'], ['Reached 50% EWL', rows.filter(x => x.ewl >= 50).length]],
      chart: { t: 'line', labels: ['1 m', '2 m', '3 m', '4 m', '5 m', '6 m'], series: [{ n: 'Average %EWL', vals: curve }], unit: '%', title: 'Average %EWL by months after surgery' },
      cols: [{ k: 'name', l: 'Patient', link: x => `/patients/${x.id}?tab=results` }, { k: 'op', l: 'Surgery' }, { k: 'd', l: 'Date', f: 'date' }, { k: 'mo', l: 'Months', n: 1 }, { k: 'w0', l: 'Start', n: 1, f: 'kg' }, { k: 'w1', l: 'Now', n: 1, f: 'kg' }, { k: 'lost', l: 'Lost', n: 1, f: 'kg' }, { k: 'twl', l: '%TWL', n: 1, f: 'pct' }, { k: 'ewl', l: '%EWL', n: 1, f: 'pct' }, { k: 'doc', l: 'Doctor' }], rows };
  } },
  { id: 'followups', g: 'Patients & clinical', n: 'Follow-up compliance', d: 'Follow-ups due, done on time, late or still open', ic: 'followups', need: c => c.can('followups'), fl: ['doc', 'user'], run(f, r, c) {
    const T = c.D.tasks.filter(t => inR(t.due, r) && t.due <= T0() && (!f.doc || pat(c, t.patient_id).doctor_id === f.doc) && (!f.user || uName(c, t.owner_id) === f.user));
    const stt = (t: any) => t.status !== 'done' ? (t.due < T0() ? 'Overdue' : 'Open') : (!t.done_at || t.done_at.slice(0, 10) <= addDays(t.due, 1)) ? 'On time' : 'Late';
    const rows = T.map(t => ({ pid: t.patient_id, due: t.due, name: pat(c, t.patient_id).name, type: t.type, note: t.note, owner: uName(c, t.owner_id), st: stt(t), done: t.done_at ? t.done_at.slice(0, 10) : '' })).sort((a, b) => b.due.localeCompare(a.due));
    const k: Record<string, number> = {}; rows.forEach(x => { k[x.st] = (k[x.st] || 0) + 1; });
    return { kpis: [['Due', rows.length], ['On time', k['On time'] || 0], ['Late', k.Late || 0], ['Overdue', k.Overdue || 0], ['Compliance', pctOf(k['On time'] || 0, rows.length) + '%']],
      chart: { t: 'donut', parts: ([['On time', '#a8d88f'], ['Late', '#f6c98a'], ['Overdue', '#f5b7c0'], ['Open', '#a9cdf5']] as [string, string][]).map(([l, col]) => ({ l, v: k[l] || 0, c: col })), title: 'Status', center: 'due' },
      cols: [{ k: 'due', l: 'Due', f: 'date' }, { k: 'name', l: 'Patient', link: x => `/patients/${x.pid}?tab=appts` }, { k: 'type', l: 'Type' }, { k: 'note', l: 'Note' }, { k: 'owner', l: 'Owner' }, { k: 'st', l: 'Result', pill: 1 }, { k: 'done', l: 'Done on', f: 'date' }], rows };
  } },
  { id: 'labs', g: 'Patients & clinical', n: 'Lab results out of range', d: 'Latest abnormal results per patient and whether a plan was written', ic: 'flag', need: c => c.clinical, fl: ['doc'], run(f, r, c) {
    const rows: any[] = [];
    c.D.patients.filter(p => !f.doc || p.doctor_id === f.doc).forEach(p => { const lr = c.D.labs.filter(x => x.patient_id === p.id).sort((a, b) => b.date.localeCompare(a.date))[0]; if (!lr) return; Object.entries(lr.values || {}).forEach(([k, v]: any) => { const t = c.labTests.find(x => x.id === k); if (!t || v === '' || v == null) return; const fl = labFlag(t, +v, p.gender); if (fl === 'H' || fl === 'L') { const note = c.D.notes.find(n => n.patient_id === p.id && n.ref_key === lr.id + ':' + k); rows.push({ pid: p.id, name: p.name, d: lr.date, tp: lr.timepoint, test: t.name, v: v + ' ' + (t.unit || ''), fl: fl === 'H' ? 'High' : 'Low', plan: note?.text || '—' }); } }); });
    const byT: Record<string, number> = {}; rows.forEach(x => { byT[x.test] = (byT[x.test] || 0) + 1; });
    return { kpis: [['Abnormal results', rows.length], ['Patients affected', new Set(rows.map(x => x.pid)).size], ['Without a plan', rows.filter(x => x.plan === '—').length]],
      chart: { t: 'hbar', rows: Object.entries(byT).sort((a, b) => b[1] - a[1]).map(([l, v]) => ({ l, v })), title: 'Most common', c: '#f5b7c0' },
      cols: [{ k: 'name', l: 'Patient', link: x => `/patients/${x.pid}?tab=results` }, { k: 'd', l: 'Date', f: 'date' }, { k: 'tp', l: 'Timepoint' }, { k: 'test', l: 'Test' }, { k: 'v', l: 'Result' }, { k: 'fl', l: 'Flag', pill: 1 }, { k: 'plan', l: 'Plan written' }], rows };
  } },
  { id: 'surgeries', g: 'Sessions & surgeries', n: 'Surgeries', d: 'Surgeries done by type, doctor and amount', ic: 'sessions', need: c => c.can('sessions') || c.can('reports'), fl: ['doc', 'svc'], run(f, r, c) {
    const A = c.D.appts.filter(a => inR(a.date, r) && a.status === 'Done' && isSurg(a) && (!f.doc || a.doctor_id === f.doc));
    const rows = A.map(a => { const ps = c.D.packages.find(x => x.id === a.package_id); const i = ps && inv(c, ps.invoice_id); return { pid: a.patient_id, d: a.date, name: a.name, op: ps ? svcName(c, ps.service_id) : 'Surgery', doc: docName(c, a.doctor_id), price: i ? +i.net : 0, paid: i ? +i.paid : 0, bal: i ? Math.max(0, +i.balance) : 0 }; }).filter(x => !f.svc || x.op === f.svc).sort((a, b) => b.d.localeCompare(a.d));
    const bt: Record<string, number> = {}; rows.forEach(x => { bt[x.op] = (bt[x.op] || 0) + 1; });
    return { kpis: [['Surgeries', rows.length], ...Object.entries(bt) as [string, number][], ...(c.money ? [['Value', money(sumBy(rows, x => x.price))], ['Still owed', money(sumBy(rows, x => x.bal))]] as [string, string][] : [])],
      chart: { t: 'donut', parts: Object.entries(bt).map(([l, v]) => ({ l, v })), title: 'By type', center: 'surgeries' },
      cols: [{ k: 'd', l: 'Date', f: 'date' }, { k: 'name', l: 'Patient', link: x => `/patients/${x.pid}` }, { k: 'op', l: 'Surgery' }, { k: 'doc', l: 'Doctor' }, { k: 'price', l: 'Invoice', n: 1, f: 'money', m: 1 }, { k: 'paid', l: 'Paid', n: 1, f: 'money', m: 1 }, { k: 'bal', l: 'Balance', n: 1, f: 'money', m: 1 }], rows, total: ['price', 'paid', 'bal'] };
  } },
  { id: 'packages', g: 'Sessions & surgeries', n: 'Sessions & packages sold', d: 'What was sold, how much is used and what is left to book', ic: 'sessions', need: c => c.can('sessions'), fl: ['doc'], run(f, r, c) {
    const rows = c.D.packages.filter(ps => inR(ps.created, r) && (!f.doc || ps.doctor_id === f.doc)).map(ps => { const x = pkgStats(c, ps); return { pid: ps.patient_id, d: ps.created, name: pat(c, ps.patient_id).name, s: svcName(c, ps.service_id), type: ps.type, count: ps.session_count || 1, done: x.done, booked: x.booked, left: x.left, price: +ps.price || 0, doc: docName(c, ps.doctor_id), st: ps.status }; }).sort((a, b) => b.d.localeCompare(a.d));
    return { kpis: [['Packages sold', rows.length], ['Sessions sold', sumBy(rows, x => x.count)], ['Used', sumBy(rows, x => x.done)], ['Booked', sumBy(rows, x => x.booked)], ['Not booked yet', sumBy(rows, x => x.left)]],
      chart: { t: 'donut', parts: [{ l: 'Used', v: sumBy(rows, x => x.done), c: '#a8d88f' }, { l: 'Booked', v: sumBy(rows, x => x.booked), c: '#a9cdf5' }, { l: 'Not booked', v: sumBy(rows, x => x.left), c: '#f6c98a' }], title: 'Session usage', center: 'sessions' },
      cols: [{ k: 'd', l: 'Sold', f: 'date' }, { k: 'name', l: 'Patient', link: x => `/patients/${x.pid}?tab=treatment` }, { k: 's', l: 'Service' }, { k: 'type', l: 'Type' }, { k: 'count', l: 'Count', n: 1 }, { k: 'done', l: 'Used', n: 1 }, { k: 'booked', l: 'Booked', n: 1 }, { k: 'left', l: 'Left', n: 1 }, { k: 'price', l: 'Price', n: 1, f: 'money', m: 1 }, { k: 'doc', l: 'Doctor' }, { k: 'st', l: 'Status', pill: 1 }], rows, total: ['count', 'done', 'booked', 'left', 'price'] };
  } },
  { id: 'daily-ledger', g: 'Finance', n: 'Daily cash book', d: 'Cash, card and online collections per day with refunds, expenses and running balance', ic: 'accounting', need: c => c.money, fl: ['doc'], run(f, r, c) {
    const grp = (m: string) => m === 'Cash' ? 'cash' : m === 'Card' ? 'card' : 'online'; const PP = pays(c);
    let bal = 0; const rows: any[] = [];
    for (let i = 0; i < r.days; i++) { const d = addDays(r.from, i); if (d > T0()) break; const P = PP.filter(x => x.date === d && (!f.doc || x.inv.doctor_id === f.doc)); const o: any = { d, cash: 0, card: 0, online: 0 }; P.forEach(x => { o[grp(x.method)] += +x.amount; }); o.total = o.cash + o.card + o.online; o.ref = sumBy(c.D.refunds.filter(x => x.date === d), x => +x.amount); o.exp = sumBy(c.D.expenses.filter(x => x.date === d), x => +x.amount); o.net = o.total - o.ref - o.exp; bal += o.net; o.bal = bal; rows.push(o); }
    return { kpis: [['Cash', money(sumBy(rows, x => x.cash))], ['Card', money(sumBy(rows, x => x.card))], ['Online & other', money(sumBy(rows, x => x.online))], ['Refunds', money(sumBy(rows, x => x.ref))], ['Expenses', money(sumBy(rows, x => x.exp))], ['Net for period', money(bal)]],
      chart: { t: 'bar', labels: rows.map(x => x.d.slice(8) + '/' + x.d.slice(5, 7)), series: [{ n: 'Cash', c: '#a8d88f', vals: rows.map(x => x.cash) }, { n: 'Card', c: '#a9cdf5', vals: rows.map(x => x.card) }, { n: 'Online & other', c: '#b9bff5', vals: rows.map(x => x.online) }], stacked: 1, money: 1, title: 'Collections per day' },
      cols: [{ k: 'd', l: 'Day', f: 'date' }, { k: 'cash', l: 'Cash', n: 1, f: 'money' }, { k: 'card', l: 'Card', n: 1, f: 'money' }, { k: 'online', l: 'Online & other', n: 1, f: 'money' }, { k: 'total', l: 'Collected', n: 1, f: 'money' }, { k: 'ref', l: 'Refunds', n: 1, f: 'money' }, { k: 'exp', l: 'Expenses', n: 1, f: 'money' }, { k: 'net', l: 'Net', n: 1, f: 'money' }, { k: 'bal', l: 'Running balance', n: 1, f: 'money' }], rows: rows.reverse(), total: ['cash', 'card', 'online', 'total', 'ref', 'exp', 'net'] };
  } },
  { id: 'payments', g: 'Finance', n: 'Payments received', d: 'Every payment with method, item, patient and who took it', ic: 'money', need: c => c.money, fl: ['doc', 'method', 'svc', 'user'], run(f, r, c) {
    const P = pays(c).filter(x => inR(x.date, r) && (!f.doc || x.inv.doctor_id === f.doc) && (!f.method || x.method === f.method) && (!f.svc || x.inv.item === f.svc) && (!f.user || x.by_name === f.user)).sort((a, b) => b.date.localeCompare(a.date));
    const rows = P.map(x => ({ pid: x.inv.patient_id, d: x.date, id: x.id, inv: x.inv.id, name: pat(c, x.inv.patient_id).name, item: x.inv.item, m: x.method, a: +x.amount, by: x.by_name }));
    const bm: Record<string, number> = {}; rows.forEach(x => { const k = x.m || 'Other'; bm[k] = (bm[k] || 0) + x.a; });
    return { kpis: [['Payments', rows.length], ['Total', money(sumBy(rows, x => x.a))], ['Average', rows.length ? money(Math.round(sumBy(rows, x => x.a) / rows.length)) : '—'], ['Largest', rows.length ? money(Math.max(...rows.map(x => x.a))) : '—']],
      chart: { t: 'donut', parts: Object.entries(bm).sort((a, b) => b[1] - a[1]).map(([l, v]) => ({ l, v })), money: 1, title: 'By method', center: 'EGP' },
      cols: [{ k: 'd', l: 'Date', f: 'date' }, { k: 'id', l: 'Receipt' }, { k: 'inv', l: 'Invoice' }, { k: 'name', l: 'Patient', link: x => `/patients/${x.pid}?tab=billing` }, { k: 'item', l: 'Item' }, { k: 'm', l: 'Method' }, { k: 'a', l: 'Amount', n: 1, f: 'money' }, { k: 'by', l: 'Taken by' }], rows, total: ['a'] };
  } },
  { id: 'revenue-service', g: 'Finance', n: 'Revenue by service', d: 'Invoiced, discounts, collected and outstanding per service', ic: 'reports', need: c => c.money, fl: ['doc'], run(f, r, c) {
    const I = c.D.invoices.filter(i => inR(i.date, r) && (!f.doc || i.doctor_id === f.doc));
    const rows = [...new Set(I.map(i => i.item))].map(s => { const x = I.filter(i => i.item === s); return { s, n: x.length, gross: sumBy(x, i => +i.price), disc: sumBy(x.filter(i => i.discount_status === 'Approved'), i => +i.discount), net: sumBy(x, i => +i.net), paid: sumBy(x, i => +i.paid), bal: sumBy(x, i => Math.max(0, +i.balance)) }; }).sort((a, b) => b.net - a.net);
    return { kpis: [['Invoices', sumBy(rows, x => x.n)], ['Gross', money(sumBy(rows, x => x.gross))], ['Discounts', money(sumBy(rows, x => x.disc))], ['Net invoiced', money(sumBy(rows, x => x.net))], ['Collected', money(sumBy(rows, x => x.paid))], ['Outstanding', money(sumBy(rows, x => x.bal))]],
      chart: { t: 'hbar', rows: rows.map(x => ({ l: x.s, v: x.net })), money: 1, title: 'Net invoiced', c: '#a8d88f' },
      cols: [{ k: 's', l: 'Service' }, { k: 'n', l: 'Invoices', n: 1 }, { k: 'gross', l: 'Gross', n: 1, f: 'money' }, { k: 'disc', l: 'Discounts', n: 1, f: 'money' }, { k: 'net', l: 'Net', n: 1, f: 'money' }, { k: 'paid', l: 'Collected', n: 1, f: 'money' }, { k: 'bal', l: 'Outstanding', n: 1, f: 'money' }], rows, total: ['n', 'gross', 'disc', 'net', 'paid', 'bal'] };
  } },
  { id: 'revenue-doctor', g: 'Finance', n: 'Revenue by doctor', d: 'Visits, surgeries and money collected per doctor', ic: 'users', need: c => c.money, fl: [], run(_f, r, c) {
    const PP = pays(c);
    const rows = c.doctors.map(d => { const I = c.D.invoices.filter(i => i.doctor_id === d.id && inR(i.date, r)); const P = PP.filter(x => x.inv.doctor_id === d.id && inR(x.date, r)); const A = c.D.appts.filter(a => a.doctor_id === d.id && inR(a.date, r) && a.status === 'Done'); return { d: d.name, v: A.length, s: A.filter(isSurg).length, inv: sumBy(I, i => +i.net), disc: sumBy(I.filter(i => i.discount_status === 'Approved'), i => +i.discount), col: sumBy(P, x => +x.amount) }; });
    return { kpis: [['Visits', sumBy(rows, x => x.v)], ['Surgeries', sumBy(rows, x => x.s)], ['Invoiced', money(sumBy(rows, x => x.inv))], ['Collected', money(sumBy(rows, x => x.col))]],
      chart: { t: 'bar', labels: rows.map(x => x.d.replace('Dr. ', '')), series: [{ n: 'Invoiced', c: '#c8d0e8', vals: rows.map(x => x.inv) }, { n: 'Collected', c: '#5563de', vals: rows.map(x => x.col) }], money: 1, title: 'Invoiced vs collected' },
      cols: [{ k: 'd', l: 'Doctor' }, { k: 'v', l: 'Visits', n: 1 }, { k: 's', l: 'Surgeries', n: 1 }, { k: 'inv', l: 'Invoiced', n: 1, f: 'money' }, { k: 'disc', l: 'Discounts', n: 1, f: 'money' }, { k: 'col', l: 'Collected', n: 1, f: 'money' }], rows, total: ['v', 's', 'inv', 'disc', 'col'] };
  } },
  { id: 'receivables', g: 'Finance', n: 'Outstanding balances', d: 'Who owes money, how much and for how long', ic: 'payments', need: c => c.money, fl: ['doc', 'svc'], noPeriod: 1, run(f, _r, c) {
    const I = c.D.invoices.filter(i => +i.balance > 0 && (!f.doc || i.doctor_id === f.doc) && (!f.svc || i.item === f.svc));
    const bucket = (d: number) => d <= 30 ? '0–30 days' : d <= 60 ? '31–60 days' : d <= 90 ? '61–90 days' : 'Over 90 days';
    const rows = I.map(i => { const last = c.D.payments.filter(p => p.invoice_id === i.id).map(p => p.date).sort().pop(); const age = daysBetween(i.date, T0()); const P = pat(c, i.patient_id); return { pid: i.patient_id, inv: i.id, d: i.date, name: P.name, phone: phone(c, P.phone), item: i.item, tot: +i.net, paid: +i.paid, bal: +i.balance, last: last || '', age, b: bucket(age) }; }).sort((a, b) => b.bal - a.bal);
    const ab: Record<string, number> = {}; rows.forEach(x => { ab[x.b] = (ab[x.b] || 0) + x.bal; });
    return { kpis: [['Open invoices', rows.length], ['Total owed', money(sumBy(rows, x => x.bal))], ['Over 60 days', money(sumBy(rows.filter(x => x.age > 60), x => x.bal))], ['Patients', new Set(rows.map(x => x.pid)).size]],
      chart: { t: 'hbar', rows: ['0–30 days', '31–60 days', '61–90 days', 'Over 90 days'].map((l, i) => ({ l, v: ab[l] || 0, c: ['#a8d88f', '#f6c98a', '#f5b7c0', '#e5566b'][i] })), money: 1, title: 'By age' },
      cols: [{ k: 'name', l: 'Patient', link: x => `/patients/${x.pid}?tab=billing` }, { k: 'phone', l: 'Phone' }, { k: 'inv', l: 'Invoice' }, { k: 'd', l: 'Date', f: 'date' }, { k: 'item', l: 'Item' }, { k: 'tot', l: 'Total', n: 1, f: 'money' }, { k: 'paid', l: 'Paid', n: 1, f: 'money' }, { k: 'bal', l: 'Balance', n: 1, f: 'money' }, { k: 'last', l: 'Last payment', f: 'date' }, { k: 'b', l: 'Age', pill: 1 }], rows, total: ['tot', 'paid', 'bal'] };
  } },
  { id: 'discounts', g: 'Finance', n: 'Discounts', d: 'Every discount with status, amount and share of the price', ic: 'flag', need: c => c.money, fl: ['doc', 'svc'], run(f, r, c) {
    const I = c.D.invoices.filter(i => +i.discount > 0 && inR(i.date, r) && (!f.doc || i.doctor_id === f.doc) && (!f.svc || i.item === f.svc));
    const rows = I.map(i => ({ pid: i.patient_id, d: i.date, inv: i.id, name: pat(c, i.patient_id).name, item: i.item, price: +i.price, disc: +i.discount, pct: Math.round(+i.discount / +i.price * 100), st: i.discount_status, doc: docName(c, i.doctor_id) })).sort((a, b) => b.d.localeCompare(a.d));
    return { kpis: [['Discounts', rows.length], ['Approved total', money(sumBy(rows.filter(x => x.st === 'Approved'), x => x.disc))], ['Pending', rows.filter(x => x.st === 'Pending').length], ['Average', rows.length ? Math.round(sumBy(rows, x => x.pct) / rows.length) + '% of price' : '—']],
      chart: { t: 'hbar', rows: [...new Set(rows.map(x => x.item))].map(s => ({ l: s, v: sumBy(rows.filter(x => x.item === s && x.st === 'Approved'), x => x.disc) })), money: 1, title: 'Approved by service', c: '#f6c98a' },
      cols: [{ k: 'd', l: 'Date', f: 'date' }, { k: 'inv', l: 'Invoice' }, { k: 'name', l: 'Patient', link: x => `/patients/${x.pid}?tab=billing` }, { k: 'item', l: 'Item' }, { k: 'price', l: 'Price', n: 1, f: 'money' }, { k: 'disc', l: 'Discount', n: 1, f: 'money' }, { k: 'pct', l: '%', n: 1, f: 'pct' }, { k: 'st', l: 'Status', pill: 1 }, { k: 'doc', l: 'Doctor' }], rows, total: ['price', 'disc'] };
  } },
  { id: 'refunds', g: 'Finance', n: 'Refunds', d: 'Refunds with reason, method and who processed them', ic: 'refresh', need: c => c.money, fl: ['method'], run(f, r, c) {
    const rows = c.D.refunds.filter(x => inR(x.date, r) && (!f.method || x.method === f.method)).map(x => ({ pid: x.patient_id, d: x.date, name: pat(c, x.patient_id).name, inv: x.invoice_id, m: x.method, a: +x.amount, reason: x.reason, by: x.by_name })).sort((a, b) => b.d.localeCompare(a.d));
    return { kpis: [['Refunds', rows.length], ['Total', money(sumBy(rows, x => x.a))]], chart: null,
      cols: [{ k: 'd', l: 'Date', f: 'date' }, { k: 'name', l: 'Patient', link: x => `/patients/${x.pid}?tab=billing` }, { k: 'inv', l: 'Invoice' }, { k: 'm', l: 'Method' }, { k: 'a', l: 'Amount', n: 1, f: 'money' }, { k: 'reason', l: 'Reason' }, { k: 'by', l: 'By' }], rows, total: ['a'] };
  } },
  { id: 'expenses', g: 'Finance', n: 'Expenses', d: 'Spending by type with every entry and receipt', ic: 'accounting', need: c => c.money, fl: ['etype'], run(f, r, c) {
    const rows = c.D.expenses.filter(e => inR(e.date, r) && (!f.etype || e.type === f.etype)).map(e => ({ d: e.date, t: e.type, desc: e.description, a: +e.amount, rc: e.receipt ? 'Yes' : 'Missing', by: e.by_name })).sort((a, b) => b.d.localeCompare(a.d));
    const bt: Record<string, number> = {}; rows.forEach(x => { const k = x.t || 'Other'; bt[k] = (bt[k] || 0) + x.a; });
    return { kpis: [['Entries', rows.length], ['Total', money(sumBy(rows, x => x.a))], ['Biggest type', Object.entries(bt).sort((a, b) => b[1] - a[1])[0]?.[0] || '—'], ['Missing receipts', rows.filter(x => x.rc === 'Missing').length]],
      chart: { t: 'donut', parts: Object.entries(bt).sort((a, b) => b[1] - a[1]).map(([l, v]) => ({ l, v })), money: 1, title: 'By type', center: 'EGP' },
      cols: [{ k: 'd', l: 'Date', f: 'date' }, { k: 't', l: 'Type' }, { k: 'desc', l: 'Description' }, { k: 'a', l: 'Amount', n: 1, f: 'money' }, { k: 'rc', l: 'Receipt' }, { k: 'by', l: 'By' }], rows, total: ['a'] };
  } },
  { id: 'pnl', g: 'Finance', n: 'Profit & loss', d: 'Cash collected minus refunds and expenses, per day, week or month', ic: 'activity', need: c => c.money, fl: [], run(_f, r, c) {
    const rows = buckets(r).map(b => { const col = sumBy(c.D.payments.filter(x => inR(x.date, b)), x => +x.amount), ref = sumBy(c.D.refunds.filter(x => inR(x.date, b)), x => +x.amount), exp = sumBy(c.D.expenses.filter(x => inR(x.date, b)), x => +x.amount); const net = col - ref - exp; return { p: b.l, col, ref, exp, net, mg: col ? Math.round(net / col * 100) : null }; });
    const T = (k: string) => sumBy(rows, (x: any) => x[k]);
    return { kpis: [['Collected', money(T('col'))], ['Refunds', money(T('ref'))], ['Expenses', money(T('exp'))], ['Net profit', money(T('net'))], ['Margin', T('col') ? Math.round(T('net') / T('col') * 100) + '%' : '—']],
      chart: { t: 'bar', labels: rows.map(x => x.p), series: [{ n: 'Collected', c: '#a8d88f', vals: rows.map(x => x.col) }, { n: 'Costs', c: '#f6c98a', vals: rows.map(x => x.ref + x.exp) }], money: 1, title: 'Collected vs costs' },
      cols: [{ k: 'p', l: 'Period' }, { k: 'col', l: 'Collected', n: 1, f: 'money' }, { k: 'ref', l: 'Refunds', n: 1, f: 'money' }, { k: 'exp', l: 'Expenses', n: 1, f: 'money' }, { k: 'net', l: 'Net', n: 1, f: 'money' }, { k: 'mg', l: 'Margin', n: 1, f: 'pct' }], rows, total: ['col', 'ref', 'exp', 'net'] };
  } },
  { id: 'staff-collections', g: 'Staff', n: 'Collections by staff', d: 'Payments taken by each staff member, by method', ic: 'users', need: c => c.money, fl: ['method'], run(f, r, c) {
    const P = c.D.payments.filter(x => inR(x.date, r) && (!f.method || x.method === f.method));
    const rows = [...new Set(P.map(x => x.by_name || '—'))].map(u => { const x = P.filter(p => (p.by_name || '—') === u); const a = sumBy(x, p => +p.amount); const cash = sumBy(x.filter(p => p.method === 'Cash'), p => +p.amount); return { u, n: x.length, a, cash, other: a - cash }; }).sort((a, b) => b.a - a.a);
    return { kpis: [['Staff', rows.length], ['Payments', sumBy(rows, x => x.n)], ['Total', money(sumBy(rows, x => x.a))], ['Cash handled', money(sumBy(rows, x => x.cash))]],
      chart: { t: 'hbar', rows: rows.map(x => ({ l: x.u, v: x.a })), money: 1, title: 'Collected' },
      cols: [{ k: 'u', l: 'Staff member' }, { k: 'n', l: 'Payments', n: 1 }, { k: 'cash', l: 'Cash', n: 1, f: 'money' }, { k: 'other', l: 'Other methods', n: 1, f: 'money' }, { k: 'a', l: 'Total', n: 1, f: 'money' }], rows, total: ['n', 'cash', 'other', 'a'] };
  } },
  { id: 'audit', g: 'Staff', n: 'Staff activity log', d: 'Who did what and when, including views of patient files', ic: 'audit', need: c => c.can('audit'), fl: ['user'], run(f, r, c) {
    const rows = c.D.audit.filter(a => inR(a.t, r) && (!f.user || a.user_name === f.user)).map(a => ({ t: a.t, u: a.user_name, a: a.action, x: a.target })).sort((a, b) => String(b.t).localeCompare(String(a.t)));
    const bu: Record<string, number> = {}; rows.forEach(x => { bu[x.u] = (bu[x.u] || 0) + 1; });
    return { kpis: [['Actions', rows.length], ['Staff active', Object.keys(bu).length]], chart: { t: 'hbar', rows: Object.entries(bu).sort((a, b) => b[1] - a[1]).map(([l, v]) => ({ l, v })), title: 'Actions by staff' },
      cols: [{ k: 't', l: 'Time', f: 'dt' }, { k: 'u', l: 'User' }, { k: 'a', l: 'Action' }, { k: 'x', l: 'Details' }], rows };
  } },
];
export { CH };
