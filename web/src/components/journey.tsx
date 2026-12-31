// Check-in with the patient's route, and the small route chips shown on reception.
import { useState } from 'react';
import { useApp } from '../lib/app';
import { insert, newId, update, useInvalidate, useRows } from '../lib/db';
import { chargeFees, feesFor } from '../lib/ledger';
import { money } from '../lib/format';
import { defaultRoute, dur, minsBetween, sendTo, ST_INFO, type Station, type Step } from '../lib/journey';
import type { Appointment } from '../lib/types';
import { Icon, Modal } from './ui';
import { checklistMissing } from './surgery';
import { kindOf, VISITS } from '../lib/visits';

export function CheckInModal({ a, onClose }: { a: Appointment; onClose: () => void }) {
  const { me, ref, toast, log } = useApp(); const inv = useInvalidate();
  const k = kindOf(a); const route = defaultRoute(a);
  const [outside, setOutside] = useState(false); const [busy, setBusy] = useState(false);
  const first = route.find(s => !(s === 'lab' && outside)) || null;
  const [to, setTo] = useState<Station | '' | null>(null); const dest = to === null ? first : to || null;
  const fees = feesFor(a, ref); const [fk, setFk] = useState<string[]>(fees.map(f => f.key));
  const methods = ref.methods.filter(m => m.enabled).map(m => m.name); const [method, setMethod] = useState(methods[0] || 'Cash'); const [paid, setPaid] = useState(true);
  const total = fees.filter(f => fk.includes(f.key)).reduce((s, f) => s + f.price, 0);
  const { money: moneyOk } = useApp();
  const go = async () => {
    if (await checklistMissing(a)) return toast('Upload the pre-surgery checklist first', 'err');
    setBusy(true);
    try {
      const now = new Date().toISOString(); const late = Date.parse(now) > Date.parse(`${a.date}T${a.time.slice(0, 5)}:00`) + 10 * 6e4;
      await update('appointments', a.id, { status: 'Arrived', arrived_at: now });
      if (outside) await insert('visit_steps', { id: newId('VS'), appointment_id: a.id, patient_id: a.patient_id, date: a.date, station: 'lab', seq: 1, status: 'Skipped', note: 'Labs done outside: the patient brought the results', by_name: me?.name, started_at: now, done_at: now });
      await insert('appointment_events', { appointment_id: a.id, text: 'Checked in' + (dest ? ' · sent to ' + ST_INFO[dest].label : ' · in the waiting area') + (outside ? ' · labs done outside' : '') + (late ? ' · came late' : ''), by_name: me?.name });
      if (dest) await sendTo(a, dest, me?.name);
      const ch = await chargeFees(a, ref, fk as any); const amt = ch.reduce((s, f) => s + f.price, 0);
      if (paid && amt > 0 && moneyOk) { await insert('payments', { id: newId('PM'), patient_id: a.patient_id, invoice_id: null, date: new Date().toISOString().slice(0, 10), amount: amt, method, ref: 'RC-' + Math.floor(10000 + Math.random() * 89999), by_name: me?.name }); await insert('appointment_events', { appointment_id: a.id, text: `Paid on arrival · ${money(amt)} · ${method} (${ch.map(f => f.name).join(' + ')})`, by_name: me?.name }); }
      inv('invoices', 'patient_accounts', 'payments', 'invoice_balances');
      log('Checked in', a.name); inv('appointments', 'appointment_events', 'visit_steps');
      toast(`${a.name} checked in${dest ? ' · sent to ' + ST_INFO[dest].label : ''}${late ? ' · came late' : ''}`); onClose();
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  };
  return <Modal title={'Check in · ' + a.name} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" disabled={busy} onClick={go}><Icon n="check" />{dest ? `Check in & send to ${ST_INFO[dest].label}` : 'Check in'}{moneyOk && paid && total > 0 ? ` · ${money(total)} paid` : ''}</button></>}>
    {k && <div className={'ci-kind tone-' + VISITS[k].tone}><b>{VISITS[k].label}</b><span>Usual order: {route.map(s => ST_INFO[s].label).join(' → ') || 'no stations'}</span></div>}
    {route.includes('lab') && <label className="check" style={{ margin: '4px 0 12px' }}><input type="checkbox" checked={outside} onChange={e => { setOutside(e.target.checked); setTo(null); }} /> The patient did the labs outside and brought the results</label>}
    {moneyOk && fees.length > 0 && <div className="ci-pay"><h4 className="ci-h">Pay on arrival</h4>
      <table className="ci-fees"><tbody>{fees.map(f => <tr key={f.key}><td><label className="check"><input type="checkbox" checked={fk.includes(f.key)} onChange={e => setFk(e.target.checked ? [...fk, f.key] : fk.filter(x => x !== f.key))} /> {f.name}</label></td><td className="num">{money(f.price)}</td></tr>)}
        <tr className="ci-tot"><td><b>Total</b></td><td className="num"><b>{money(total)}</b></td></tr></tbody></table>
      {total > 0 && <div className="row" style={{ gap: 10, alignItems: 'center', flexWrap: 'wrap' }}><label className="check"><input type="checkbox" checked={paid} onChange={e => setPaid(e.target.checked)} /> Paid now</label>{paid && <select value={method} onChange={e => setMethod(e.target.value)} aria-label="Method">{methods.map(m => <option key={m}>{m}</option>)}</select>}{!paid && <span className="small muted">It stays on the patient's account to collect later</span>}</div>}
    </div>}
    <h4 className="ci-h">Send the patient to</h4>
    <div className="ci-to">{(['lab', 'inbody', 'assistant', 'nutrition', 'doctor'] as Station[]).filter(s => !(s === 'lab' && outside)).map(s => <button key={s} type="button" className={dest === s ? 'on' : ''} onClick={() => setTo(s)}>{s === first && <em>Next</em>}<b>{ST_INFO[s].label}</b><span>{ST_INFO[s].who}</span></button>)}
      <button type="button" className={dest === null ? 'on' : ''} onClick={() => setTo('')}><b>Waiting area</b><span>Send later</span></button></div>
    <p className="small muted" style={{ marginBottom: 0 }}>When the station is done, the patient comes back to your list and you send them to the next room.</p>
  </Modal>;
}

/** Labs ✓ → InBody (in) → Doctor */
export function RouteChips({ steps }: { steps: Step[] }) {
  if (!steps.length) return null;
  return <div className="jr-chips">{steps.map((s, i) => <span key={s.id} className={'jr-c s-' + s.status.toLowerCase()} title={`${ST_INFO[s.station].label}: ${s.status}${s.note ? ' · ' + s.note : ''}`}>{i > 0 && <i>›</i>}{s.status === 'Done' && '✓ '}{ST_INFO[s.station].label}{s.status === 'In' && s.started_at ? ` · ${dur(minsBetween(s.started_at))}` : ''}</span>)}</div>;
}

/** The patient's day in the clinic: each station, when they went in and left, who saw them and what they wrote. */
export function JourneyModal({ a, onClose }: { a: Appointment; onClose: () => void }) {
  const { data: steps = [] } = useRows<Step>('visit_steps', { filters: [['appointment_id', 'eq', a.id]], order: [['seq']] });
  const { data: evs = [] } = useRows<any>('appointment_events', { filters: [['appointment_id', 'eq', a.id]], order: [['t']] });
  const t = (x?: string | null) => x ? new Date(x).toTimeString().slice(0, 5) : '—';
  const cin = evs.find((e: any) => /Checked in/.test(e.text)); const fin = [...evs].reverse().find((e: any) => /Visit finished|Completed visit|Marked done/.test(e.text));
  return <Modal wide title={`${a.name} · today in the clinic`} onClose={onClose}>
    <table className="jy"><thead><tr><th>Station</th><th>Went in</th><th>Left</th><th>Time</th><th>By</th><th>Note</th></tr></thead><tbody>
      <tr className="jy-e"><td><b>Arrived</b></td><td>{t(a.arrived_at || cin?.t)}</td><td /><td /><td className="small">{cin?.by_name || ''}</td><td className="small muted">{cin?.text?.replace(/^Checked in · ?/, '') || ''}</td></tr>
      {steps.map(s => <tr key={s.id} className={'jy-s s-' + s.status.toLowerCase()}>
        <td><b>{ST_INFO[s.station].label}</b><div className="small muted">{s.status === 'Done' ? 'Left' : s.status === 'In' ? 'Inside now' : s.status === 'Skipped' ? 'Skipped' : 'Waiting'}</div></td>
        <td>{t(s.started_at)}</td><td>{s.status === 'Done' || s.status === 'Skipped' ? t(s.done_at) : '—'}</td>
        <td className="small">{s.started_at ? dur(minsBetween(s.started_at, s.done_at)) : '—'}</td>
        <td className="small">{s.status === 'Waiting' ? '—' : s.by_name || '—'}</td><td className="jy-note">{s.note || <span className="muted">—</span>}</td></tr>)}
      {fin && <tr className="jy-e"><td><b>Left the clinic</b></td><td /><td>{t(fin.t)}</td><td className="small">{cin ? dur(minsBetween(cin.t, fin.t)) + ' in total' : ''}</td><td className="small">{fin.by_name}</td><td /></tr>}
      {!steps.length && <tr><td colSpan={6}><div className="empty small">No route for this visit.</div></td></tr>}
    </tbody></table>
  </Modal>;
}
