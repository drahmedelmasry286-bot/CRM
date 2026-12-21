// Check-in with the patient's route, and the small route chips shown on reception.
import { useState } from 'react';
import { useApp } from '../lib/app';
import { insert, update, useInvalidate, useRows } from '../lib/db';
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
  const setOn = (s: Station, on: boolean) => setRoute(r => on ? (r.includes(s) ? r : [...r, s]) : r.filter(x => x !== s));
  const setL = (v: 'in' | 'out' | 'no') => { setLabs(v); setOn('lab', v === 'in'); };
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
    <h4 className="ci-h">Where does the patient go today?</h4>
    <table className="ci-route"><tbody>
      {(['lab', 'inbody', 'assistant', 'nutrition', 'doctor'] as Station[]).map(s => { const on = route.includes(s); const n = R.indexOf(s) + 1;
        return <tr key={s} className={on ? 'on' : 'off'}>
          <td className="ci-n">{on ? n : '–'}</td>
          <td><b>{ST_INFO[s].label}</b><div className="small muted">{ST_INFO[s].who}</div></td>
          <td style={{ textAlign: 'right' }}>{s === 'lab'
            ? <div className="yn">{([['in', 'In the clinic'], ['out', 'Done outside'], ['no', 'Skip']] as const).map(([v, l]) => <button key={v} type="button" className={labs === v ? 'on' : ''} onClick={() => setL(v)}>{l}</button>)}</div>
            : <div className="yn"><button type="button" className={on ? 'on' : ''} onClick={() => setOn(s, true)}>Goes</button><button type="button" className={!on ? 'on' : ''} onClick={() => setOn(s, false)}>Skip</button></div>}</td></tr>; })}
    </tbody></table>
    <div className="jr-line">{R.length ? R.map((s, i) => <span key={s}>{i > 0 && <i>→</i>}{ST_INFO[s].label}</span>) : <span className="muted">No stations: the patient is only checked in</span>}{labs === 'out' && <span className="muted small" style={{ marginInlineStart: 10 }}>· labs done outside</span>}</div>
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
