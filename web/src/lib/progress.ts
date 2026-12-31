// A patient's progress: every step of their treatment, which are done, which is now, what is missing,
// whether they come to their follow-ups on time, and how much of the surgery they have paid.
import { addDays, daysBetween, today } from './format';
import type { Appointment, Patient } from './types';
import { kindOf, type VisitKind } from './visits';

export type PState = 'done' | 'now' | 'due' | 'late' | 'missing' | 'later' | 'na';
export interface PRow { key: string; label: string; group: string; state: PState; date?: string | null; note?: string }
export interface PCtx {
  appts: Appointment[]; forms: { patient_id: string; kind: string; timepoint: string | null; date: string }[]; inbody: { patient_id: string; date: string }[];
  pkgs: { patient_id: string; type: string | null; price: number; status: string; deposit?: number | null; pay_plan?: string | null; created?: string }[];
  acct?: { patient_id: string; charges: number; paid: number; discounts: number; refunded: number; balance: number } | null;
  rx: { patient_id: string; date: string }[]; depositDefault?: number;
}
export interface Progress { track: 'surgery' | 'capsule'; rows: PRow[]; stage: string; next: PRow | null; missing: PRow[]; lastVisit: Appointment | null; nextVisit: Appointment | null; regular: { label: string; cls: string; came: number; of: number } | null; decision: Decision | null; pay: PayState | null; pct: number }
export interface Decision { state: 'thinking' | 'undecided' | 'surgery' | 'capsule' | 'declined' | 'expired'; label: string; since: string; until: string; daysLeft: number }
export interface PayState { price: number; paid: number; deposit: number; plan: string; label: string; cls: string }

const ACT = ['Booked', 'Confirmed', 'Arrived', 'With doctor'];
const done = (a: Appointment) => a.status === 'Done';
const kinds = (xs: Appointment[], ks: VisitKind[]) => xs.filter(a => { const k = kindOf(a); return !!k && ks.includes(k); });
const first = <T,>(xs: T[], f: (x: T) => string) => [...xs].sort((a, b) => f(a).localeCompare(f(b)))[0];

/** The follow-up plan after surgery (days after the operation) and after the capsule. */
export const FU_SURGERY: [string, number, boolean][] = [['Week 1', 7, false], ['Month 1', 30, false], ['Month 3', 91, false], ['Month 6 + labs', 182, true], ['Month 9', 273, false], ['Year 1 + labs', 365, true]];
export const FU_CAPSULE: [string, number, boolean][] = [['Week 2', 14, false], ['Month 1', 30, false], ['Month 2', 61, false], ['Month 4', 122, false]];
export const DEC_LABEL: Record<string, string> = { thinking: 'Thinking about it', undecided: 'Not decided yet', surgery: 'Chose surgery', capsule: 'Chose the capsule', declined: 'Not doing it', expired: '3 months passed' };

export function decisionOf(p: Patient & { decision?: string | null; decision_at?: string | null }, mine: Appointment[]): Decision | null {
  const consult = first(kinds(mine.filter(done), ['new']), a => a.date);
  const surg = mine.some(a => a.type === 'Surgery' && a.status !== 'Cancelled');
  if (!consult) return null;
  const since = consult.date, until = addDays(since, 90), left = daysBetween(today(), until);
  if (surg || p.decision === 'surgery') return { state: 'surgery', label: DEC_LABEL.surgery, since, until, daysLeft: left };
  const st = (p.decision || 'undecided') as Decision['state'];
  if (st === 'capsule' || st === 'declined') return { state: st, label: DEC_LABEL[st], since, until, daysLeft: left };
  if (left < 0) return { state: 'expired', label: DEC_LABEL.expired + (st === 'thinking' ? ' · was thinking' : ''), since, until, daysLeft: left };
  return { state: st, label: DEC_LABEL[st], since, until, daysLeft: left };
}

/** Follow-ups: each planned one is matched with a visit the patient came to around that date. */
function followups(plan: [string, number, boolean][], from: string, visits: Appointment[], booked: Appointment[], group: string): PRow[] {
  const used = new Set<string>(); const t = today();
  return plan.map(([label, d, labs]) => {
    const target = addDays(from, d), lo = addDays(target, d <= 14 ? -5 : -21), hi = addDays(target, d <= 14 ? 10 : 45);
    const v = visits.filter(a => !used.has(a.id) && a.date >= lo && a.date <= hi).sort((a, b) => Math.abs(daysBetween(a.date, target)) - Math.abs(daysBetween(b.date, target)))[0];
    if (v) { used.add(v.id); return { key: 'fu' + d, label, group, state: 'done' as PState, date: v.date, note: labs ? 'with labs' : undefined }; }
    const b = booked.find(a => a.date >= lo && a.date <= addDays(hi, 30));
    if (b) return { key: 'fu' + d, label, group, state: 'now' as PState, date: b.date, note: 'booked' };
    if (t > hi) return { key: 'fu' + d, label, group, state: 'late' as PState, date: target, note: 'missed' };
    if (t >= lo) return { key: 'fu' + d, label, group, state: 'due' as PState, date: target, note: 'due now · not booked' };
    return { key: 'fu' + d, label, group, state: 'later' as PState, date: target };
  });
}

function payOf(c: PCtx, pid: string, kind: 'Surgery' | 'Capsule'): PayState | null {
  const k = c.pkgs.filter(x => x.patient_id === pid && x.type === 'Surgery' && x.status !== 'Cancelled' && (kind === 'Capsule' ? /cap/i.test(x.pay_plan || '') || false : true)).pop();
  const price = k ? +k.price : 0; if (!k || !price) return null;
  const a = c.acct; const other = a ? Math.max(0, +a.charges - price) : 0;
  const paid = a ? Math.max(0, Math.min(price, +a.paid + +a.discounts - +a.refunded - other)) : 0;
  const dep = +(k.deposit ?? c.depositDefault ?? 5000); const plan = k.pay_plan || 'deposit_rest';
  const label = paid >= price - 0.5 ? 'Fully paid' : paid >= price / 2 && plan === 'deposit_half_rest' ? 'Half paid · rest on surgery day' : paid >= dep ? 'Deposit paid' : paid > 0 ? 'Part of the deposit' : 'Nothing paid yet';
  const cls = paid >= price - 0.5 ? 'good' : paid >= dep ? 'info' : 'bad';
  return { price, paid, deposit: dep, plan, label, cls };
}

export function progressOf(p: Patient & { track?: string | null; decision?: string | null }, c: PCtx): Progress {
  const mine = c.appts.filter(a => a.patient_id === p.id);
  const forms = c.forms.filter(f => f.patient_id === p.id); const ib = c.inbody.filter(x => x.patient_id === p.id); const rx = c.rx.filter(x => x.patient_id === p.id);
  const track: 'surgery' | 'capsule' = p.track === 'capsule' ? 'capsule' : 'surgery';
  const rows: PRow[] = []; const add = (r: PRow) => rows.push(r);
  const bookedOf = (ks: VisitKind[]) => first(kinds(mine.filter(a => ACT.includes(a.status) && a.date >= today()), ks), a => a.date);
  add({ key: 'file', label: 'File opened', group: 'Start', state: 'done', date: p.created_at?.slice(0, 10) });

  const step = (key: string, label: string, group: string, ok: string | null | undefined, wait: Appointment | undefined, missingNote: string) =>
    add(ok ? { key, label, group, state: 'done', date: ok } : wait ? { key, label, group, state: 'now', date: wait.date, note: 'booked' } : { key, label, group, state: 'missing', note: missingNote });

  if (track === 'surgery') {
    const cons = first(kinds(mine.filter(done), ['new']), a => a.date); const cb = bookedOf(['new']);
    const surgAll = mine.filter(a => a.type === 'Surgery' && !['Cancelled', 'Rescheduled'].includes(a.status));
    const op = surgAll.filter(done).sort((a, b) => b.date.localeCompare(a.date))[0]; const opB = surgAll.find(a => ACT.includes(a.status));
    const before = op ? op.date : '9999';
    step('consult', 'Consultation with Dr. Ahmed', 'Consultation', cons?.date, cb, 'not booked');
    step('labs', 'First labs', 'Consultation', first(forms.filter(f => f.kind === 'labs' && (f.timepoint === 'first' || !f.timepoint) && f.date <= before), f => f.date)?.date, cons ? undefined : cb, cons ? 'no lab results in the file' : 'at the consultation');
    step('inbody', 'InBody', 'Consultation', first(ib.filter(x => x.date <= before), x => x.date)?.date, cons ? undefined : cb, cons ? 'no InBody yet' : 'at the consultation');
    step('quest', 'Assistant questionnaire', 'Consultation', first(forms.filter(f => f.kind === 'questionnaire'), f => f.date)?.date, cons ? undefined : cb, cons ? 'not filled' : 'at the consultation');
    const dec = decisionOf(p as any, mine);
    if (cons) add(op || opB || dec?.state === 'surgery' ? { key: 'dec', label: 'Decision', group: 'Decision', state: 'done', date: opB?.date && !op ? undefined : cons.date, note: 'chose surgery' }
      : dec?.state === 'expired' ? { key: 'dec', label: 'Decision', group: 'Decision', state: 'late', date: dec.until, note: dec.label }
      : dec?.state === 'declined' || dec?.state === 'capsule' ? { key: 'dec', label: 'Decision', group: 'Decision', state: 'na', date: dec.since, note: dec.label }
      : { key: 'dec', label: 'Decision', group: 'Decision', state: 'now', date: dec?.until, note: `${dec?.label} · ${dec?.daysLeft} days left` });
    if (cons && !['declined', 'capsule'].includes(dec?.state || '')) {
      const pay = payOf(c, p.id, 'Surgery');
      add(op || opB ? { key: 'sbook', label: 'Surgery booked', group: 'Surgery', state: 'done', date: (opB || op)!.date } : { key: 'sbook', label: 'Surgery booked', group: 'Surgery', state: dec?.state === 'surgery' ? 'missing' : 'later', note: dec?.state === 'surgery' ? 'no surgery date yet' : undefined });
      add(pay && pay.paid >= pay.deposit ? { key: 'dep', label: `Deposit ${pay.deposit.toLocaleString('en-US')} EGP`, group: 'Surgery', state: 'done', note: pay.label } : { key: 'dep', label: `Deposit ${(pay?.deposit ?? c.depositDefault ?? 5000).toLocaleString('en-US')} EGP`, group: 'Surgery', state: op || opB ? 'missing' : 'later', note: pay ? pay.label : 'after booking the surgery' });
      if (pay?.plan === 'deposit_half_rest') add(pay.paid >= pay.price / 2 ? { key: 'half', label: 'Half of the surgery price', group: 'Surgery', state: 'done' } : { key: 'half', label: 'Half of the surgery price', group: 'Surgery', state: 'now', note: 'before the surgery day' });
      add(pay && pay.paid >= pay.price - 0.5 ? { key: 'full', label: 'Surgery fully paid', group: 'Surgery', state: 'done' } : { key: 'full', label: 'Surgery fully paid', group: 'Surgery', state: op ? 'missing' : 'later', note: pay?.plan === 'deposit_half_rest' ? 'the rest on surgery day' : 'before the surgery' });
      step('preop', 'Pre-op visit', 'Surgery', kinds(mine.filter(done), ['preop'])[0]?.date, bookedOf(['preop']), op ? 'no pre-op visit' : 'before the surgery');
      { const r = rows[rows.length - 1]; if (r.state === 'missing') { if (op) { r.state = 'na'; r.note = 'not recorded'; } else if (!opB) r.state = 'later'; } }
      add(op ? { key: 'op', label: 'Surgery', group: 'Surgery', state: 'done', date: op.date } : opB ? { key: 'op', label: 'Surgery', group: 'Surgery', state: 'now', date: opB.date, note: 'booked' } : { key: 'op', label: 'Surgery', group: 'Surgery', state: 'later' });
      if (op) followups(FU_SURGERY, op.date, kinds(mine.filter(done), ['postop', 'postop_labs', 'nutrition']), kinds(mine.filter(a => ACT.includes(a.status)), ['postop', 'postop_labs', 'nutrition']), 'Follow-ups after surgery').forEach(add);
    }
  } else {
    const cons = first(kinds(mine.filter(done), ['cap_new']), a => a.date); const cb = bookedOf(['cap_new']);
    const take = kinds(mine, ['cap_take']); const took = take.filter(done).sort((a, b) => b.date.localeCompare(a.date))[0]; const tb = take.find(a => ACT.includes(a.status));
    step('consult', 'Capsule consultation', 'Capsule', cons?.date, cb, 'not booked');
    step('labs', 'Labs', 'Capsule', first(forms.filter(f => f.kind === 'labs'), f => f.date)?.date, cons ? undefined : cb, cons ? 'no lab results in the file' : 'at the consultation');
    step('rx', 'Medicines written', 'Capsule', cons ? first(rx.filter(r => r.date >= addDays(cons.date, -1)), r => r.date)?.date : undefined, cons ? undefined : cb, cons ? 'no prescription yet' : 'by Dr. Ahmed at the consultation');
    add(took || tb ? { key: 'cbook', label: 'Capsule day booked', group: 'Capsule', state: 'done', date: (tb || took)!.date } : { key: 'cbook', label: 'Capsule day booked', group: 'Capsule', state: cons ? 'missing' : 'later', note: cons ? 'book the day to take the capsule' : undefined });
    add(took ? { key: 'take', label: 'Capsule taken', group: 'Capsule', state: 'done', date: took.date } : tb ? { key: 'take', label: 'Capsule taken', group: 'Capsule', state: 'now', date: tb.date, note: 'booked' } : { key: 'take', label: 'Capsule taken', group: 'Capsule', state: 'later' });
    if (took) followups(FU_CAPSULE, took.date, kinds(mine.filter(done), ['cap_fu', 'nutrition', 'postop']), kinds(mine.filter(a => ACT.includes(a.status)), ['cap_fu', 'nutrition', 'postop']), 'Follow-ups after the capsule').forEach(add);
  }

  const past = mine.filter(a => done(a) && a.type !== 'Surgery').sort((a, b) => b.date.localeCompare(a.date));
  const nextVisit = first(mine.filter(a => ACT.includes(a.status) && a.date >= today()), a => a.date + a.time) || null;
  const fus = rows.filter(r => r.key.startsWith('fu') && ['done', 'late'].includes(r.state));
  let regular: Progress['regular'] = null;
  if (fus.length) {
    const came = fus.filter(r => r.state === 'done').length, of = fus.length; const last2 = fus.slice(-2);
    regular = came === of ? { label: 'Regular · came to every follow-up', cls: 'good', came, of } : last2.length === 2 && last2.every(r => r.state === 'late') ? { label: `Stopped coming · ${of - came} missed`, cls: 'bad', came, of } : { label: `Not regular · missed ${of - came} of ${of}`, cls: 'warn', came, of };
  }
  const real = rows.filter(r => r.state !== 'na');
  const doneN = real.filter(r => r.state === 'done').length;
  const last = [...rows].reverse().find(r => r.state === 'done');
  const next = rows.find(r => ['now', 'due', 'missing', 'late'].includes(r.state) && r.key !== 'file') || rows.find(r => r.state === 'later') || null;
  return { track, rows, stage: last ? last.label : 'File opened', next, missing: rows.filter(r => r.state === 'missing' || r.state === 'late' || r.state === 'due'), lastVisit: past[0] || null, nextVisit, regular, decision: track === 'surgery' ? decisionOf(p as any, mine) : null, pay: payOf(c, p.id, 'Surgery'), pct: real.length ? Math.round(doneN / real.length * 100) : 0 };
}
