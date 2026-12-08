// Check-in with the patient's route, and the small route chips shown on reception.
import { useState } from 'react';
import { useApp } from '../lib/app';
import { insert, update, useInvalidate } from '../lib/db';
import { chargeVisit } from '../lib/ledger';
import { defaultRoute, dur, minsBetween, ORDER, startRoute, ST_INFO, type Station, type Step } from '../lib/journey';
import type { Appointment } from '../lib/types';
import { Icon, Modal } from './ui';
import { checklistMissing } from './surgery';

export function CheckInModal({ a, onClose }: { a: Appointment; onClose: () => void }) {
  const { me, ref, toast, log } = useApp(); const inv = useInvalidate();
  const [route, setRoute] = useState<Station[]>(defaultRoute(a.type)); const [busy, setBusy] = useState(false);
  const flip = (s: Station) => setRoute(r => r.includes(s) ? r.filter(x => x !== s) : [...r, s]);
  const R = ORDER.filter(s => route.includes(s));
  const go = async () => {
    if (!R.length) return toast('Choose at least one station', 'err');
    if (await checklistMissing(a)) return toast('Upload the pre-surgery checklist first', 'err');
    setBusy(true);
    try {
      await update('appointments', a.id, { status: 'Arrived' });
      await insert('appointment_events', { appointment_id: a.id, text: 'Checked in · ' + R.map(s => ST_INFO[s].label).join(' → '), by_name: me?.name });
      await startRoute(a, R, me?.name);
      if (await chargeVisit(a, ref)) inv('invoices', 'patient_accounts');
      log('Checked in', a.name); inv('appointments', 'appointment_events', 'visit_steps'); toast(`${a.name} checked in · first stop: ${ST_INFO[R[0]].label}`); onClose();
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  };
  return <Modal title={'Check in · ' + a.name} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" disabled={busy} onClick={go}><Icon n="check" />Check in</button></>}>
    <p className="small muted" style={{ marginTop: 0 }}>Where does the patient go today, in order? Each station marks the patient done, so you always see where they are.</p>
    <div className="jr-pick">{ORDER.map(s => <button key={s} type="button" className={route.includes(s) ? 'on' : ''} onClick={() => flip(s)}><Icon n={ST_INFO[s].icon} s={18} /><b>{ST_INFO[s].label}</b><span>{ST_INFO[s].who}</span>{route.includes(s) && <em>{R.indexOf(s) + 1}</em>}</button>)}</div>
    {R.length > 0 && <div className="jr-line">{R.map((s, i) => <span key={s}>{i > 0 && <i>→</i>}{ST_INFO[s].label}</span>)}</div>}
  </Modal>;
}

/** Labs ✓ → InBody (in) → Doctor */
export function RouteChips({ steps }: { steps: Step[] }) {
  if (!steps.length) return null;
  return <div className="jr-chips">{steps.map((s, i) => <span key={s.id} className={'jr-c s-' + s.status.toLowerCase()} title={`${ST_INFO[s.station].label}: ${s.status}${s.note ? ' · ' + s.note : ''}`}>{i > 0 && <i>›</i>}{s.status === 'Done' && '✓ '}{ST_INFO[s.station].label}{s.status === 'In' && s.started_at ? ` · ${dur(minsBetween(s.started_at))}` : ''}</span>)}</div>;
}
