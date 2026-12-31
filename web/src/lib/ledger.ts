// Patient account, like a bank statement.
//  debit  = charges (invoices) and refunds (money given back)
//  credit = payments and approved discounts
//  balance > 0: the patient owes the clinic · balance < 0: the patient is in credit
import { insert, newId } from './db';
import { kindOfType } from './clinic';
import { fdate, today } from './format';
import type { Ref } from './app';
import type { Appointment } from './types';
import { kindOf, VISITS } from './visits';

export type EntryKind = 'charge' | 'return' | 'payment' | 'discount' | 'refund';
export interface Entry { id: string; date: string; at: string; kind: EntryKind; text: string; sub?: string; debit: number; credit: number; status?: string; counts: boolean; bal?: number; raw: any }

export function statement(invs: any[], pays: any[], discs: any[], refs: any[]): Entry[] {
  const E: Entry[] = [
    ...invs.map(i => +i.price < 0
      ? ({ id: i.id, date: i.date, at: i.created_at || i.date, kind: 'return' as const, text: i.item, sub: i.id, debit: 0, credit: -i.price, counts: true, raw: i })
      : ({ id: i.id, date: i.date, at: i.created_at || i.date, kind: 'charge' as const, text: i.item, sub: i.id, debit: +i.price, credit: 0, counts: true, raw: i })),
    ...pays.map(p => ({ id: p.id, date: p.date, at: p.created_at || p.date, kind: 'payment' as const, text: 'Payment' + (p.method ? ' · ' + p.method : ''), sub: [p.ref, p.by_name].filter(Boolean).join(' · '), debit: 0, credit: +p.amount, counts: true, raw: p })),
    ...discs.map(d => ({ id: d.id, date: d.date, at: d.created_at || d.date, kind: 'discount' as const, text: 'Discount' + (d.reason ? ' · ' + d.reason : ''), sub: d.by_name || '', debit: 0, credit: +d.amount, status: d.status, counts: d.status === 'Approved', raw: d })),
    ...refs.map(r => ({ id: r.id, date: r.date, at: r.created_at || r.date, kind: 'refund' as const, text: 'Refund' + (r.reason ? ' · ' + r.reason : ''), sub: [r.method, r.by_name].filter(Boolean).join(' · '), debit: +r.amount, credit: 0, counts: true, raw: r })),
  ].sort((a, b) => a.date.localeCompare(b.date) || String(a.at).localeCompare(String(b.at)) || (a.kind === 'charge' ? -1 : 1));
  let bal = 0; E.forEach(e => { if (e.counts) bal += e.debit - e.credit; e.bal = bal; });
  return E;
}
export function totals(E: Entry[]) {
  const c = (k: EntryKind) => E.filter(e => e.kind === k && e.counts).reduce((s, e) => s + e.debit + e.credit, 0);
  const charges = c('charge'), returned = c('return'), paid = c('payment'), disc = c('discount'), refunded = c('refund');
  const pending = E.filter(e => e.kind === 'discount' && e.status === 'Pending').reduce((s, e) => s + e.credit, 0);
  return { charges, returned, paid, disc, refunded, pending, balance: charges - returned - paid - disc + refunded };
}
/** Balance shown as a positive amount with its meaning, like a bank: "1,500 owed" / "1,500 credit". */
export const balTxt = (b: number) => Math.abs(b) <= 0.5 ? '0' : `${Math.round(Math.abs(b)).toLocaleString('en-US')} ${b > 0 ? 'owed' : 'credit'}`;
export const balLabel = (b: number): [string, string] => b > 0.5 ? ['Owes', 'p-bad'] : b < -0.5 ? ['In credit', 'p-good'] : ['Settled', 'p-good'];

/** Consultation / follow-up is charged once, when the patient attends. Surgeries and sessions are charged when created. */
export async function chargeVisit(a: Appointment, ref: Ref): Promise<boolean> {
  if (!a.patient_id || kindOfType(a.type) !== 'appt') return false;
  return (await chargeFees(a, ref, ['visit'])).length > 0;
}

// ---------- fees taken when the patient arrives: the visit (consultation / follow-up / capsule) and the InBody scan ----------
export interface Fee { key: 'visit' | 'inbody'; name: string; price: number; service_id: string }
export function feesFor(a: Appointment, ref: Ref): Fee[] {
  const k = kindOf(a); const out: Fee[] = [];
  if (!a.patient_id || a.type === 'Surgery') return out;
  const act = ref.services.filter(s => s.active);
  const visit = ref.services.find(x => x.id === a.service_id) || (k === 'cap_take' ? act.find(s => /capsule/i.test(s.name)) : act.find(s => s.type === 'Visit' && (k === 'new' || k === 'cap_new' ? /^consult/i.test(s.name) : /follow/i.test(s.name))));
  if (visit && +visit.price > 0) out.push({ key: 'visit', name: visit.name, price: +visit.price, service_id: visit.id });
  const ib = act.find(s => /^inbody scan/i.test(s.name));
  if (k && VISITS[k].route.includes('inbody') && ib && +ib.price > 0) out.push({ key: 'inbody', name: ib.name, price: +ib.price, service_id: ib.id });
  return out;
}
/** Charge the chosen fees once (a fee already charged for this booking is skipped). Returns what was charged now. */
export async function chargeFees(a: Appointment, ref: Ref, keys: Fee['key'][]): Promise<Fee[]> {
  const done: Fee[] = [];
  for (const f of feesFor(a, ref).filter(f => keys.includes(f.key))) {
    try {
      await insert('invoices', { id: newId('INV'), patient_id: a.patient_id, item: `${f.name} · ${fdate(a.date)}`, doctor_id: a.doctor_id, price: f.price, discount: 0, discount_status: 'None', date: today(), ...(f.key === 'visit' ? { appointment_id: a.id } : { fee_of: 'inbody:' + a.id }) });
      done.push(f);
    } catch { /* already charged */ }
  }
  return done;
}
