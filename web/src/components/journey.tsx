// Check-in with the patient's route, and the small route chips shown on reception.
import { useState } from 'react';
import { useApp } from '../lib/app';
import { insert, update, useInvalidate } from '../lib/db';
import { chargeVisit } from '../lib/ledger';
import { defaultRoute, dur, minsBetween, ORDER, startRoute, ST_INFO, type Station, type Step } from '../lib/journey';
import type { Appointment } from '../lib/types';
import { Icon, Modal } from './ui';
import { checklistMissing } from './surgery';
import { kindOf, VISITS } from '../lib/visits';

export function CheckInModal({ a, onClose }: { a: Appointment; onClose: () => void }) {
  const { me, ref, toast, log } = useApp(); const inv = useInvalidate();
  const k = kindOf(a);
  const [route, setRoute] = useState<Station[]>(defaultRoute(a)); const [busy, setBusy] = useState(false);
  const [labs, setLabs] = useState<'in' | 'out' | 'no'>(defaultRoute(a).includes('lab') ? 'in' : 'no');
  const flip = (s: Station) => { setRoute(r => r.includes(s) ? r.filter(x => x !== s) : [...r, s]); if (s === 'lab') setLabs(route.includes('lab') ? 'no' : 'in'); };
  const setL = (v: 'in' | 'out' | 'no') => { setLabs(v); setRoute(r => v === 'in' ? (r.includes('lab') ? r : [...r, 'lab']) : r.filter(x => x !== 'lab')); };
  const R = ORDER.filter(s => route.includes(s));
  const go = async () => {
    if (!R.length && k !== 'coach') return toast('Choose at least one station', 'err');
    if (await checklistMissing(a)) return toast('Upload the pre-surgery checklist first', 'err');
    setBusy(true);
    try {
      const now = new Date().toISOString(); const late = Date.parse(now) > Date.parse(`${a.date}T${a.time.slice(0, 5)}:00`) + 10 * 6e4;
      await update('appointments', a.id, { status: 'Arrived', arrived_at: now });
      await insert('appointment_events', { appointment_id: a.id, text: 'Checked in' + (R.length ? ' · ' + R.map(s => ST_INFO[s].label).join(' → ') : '') + (labs === 'out' ? ' · labs done outside' : '') + (late ? ' · came late' : ''), by_name: me?.name });
      if (R.length) await startRoute(a, R, me?.name);
      if (await chargeVisit(a, ref)) inv('invoices', 'patient_accounts');
      log('Checked in', a.name); inv('appointments', 'appointment_events', 'visit_steps');
      toast(R.length ? `${a.name} checked in · first stop: ${ST_INFO[R[0]].label}${late ? ' · late, goes in after the ones waiting' : ''}` : `${a.name} checked in`); onClose();
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  };
  return <Modal title={'Check in · ' + a.name} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" disabled={busy} onClick={go}><Icon n="check" />Check in</button></>}>
    {k && <div className={'ci-kind tone-' + VISITS[k].tone}><b>{VISITS[k].label}</b><span>{VISITS[k].hint}</span></div>}
    {route.includes('lab') || labs !== 'no' || k === 'new' || k === 'postop_labs' ? <div className="ci-labs"><span>Labs</span><div className="perseg">{([['in', 'In the clinic today'], ['out', 'Done outside (brings results)'], ['no', 'Not today']] as const).map(([v, l]) => <button key={v} className={labs === v ? 'on' : ''} onClick={() => setL(v)}>{l}</button>)}</div></div> : null}
    <p className="small muted" style={{ margin: '10px 0 6px' }}>Route today, in order. Tap a station to add or remove it.</p>
    <div className="jr-pick">{ORDER.filter(s => s !== 'nurse' || route.includes('nurse')).map(s => <button key={s} type="button" className={route.includes(s) ? 'on' : ''} onClick={() => flip(s)}><Icon n={ST_INFO[s].icon} s={18} /><b>{ST_INFO[s].label}</b><span>{ST_INFO[s].who}</span>{route.includes(s) && <em>{R.indexOf(s) + 1}</em>}</button>)}</div>
    {R.length > 0 && <div className="jr-line">{R.map((s, i) => <span key={s}>{i > 0 && <i>→</i>}{ST_INFO[s].label}</span>)}</div>}
  </Modal>;
}

/** Labs ✓ → InBody (in) → Doctor */
export function RouteChips({ steps }: { steps: Step[] }) {
  if (!steps.length) return null;
  return <div className="jr-chips">{steps.map((s, i) => <span key={s.id} className={'jr-c s-' + s.status.toLowerCase()} title={`${ST_INFO[s.station].label}: ${s.status}${s.note ? ' · ' + s.note : ''}`}>{i > 0 && <i>›</i>}{s.status === 'Done' && '✓ '}{ST_INFO[s.station].label}{s.status === 'In' && s.started_at ? ` · ${dur(minsBetween(s.started_at))}` : ''}</span>)}</div>;
}
