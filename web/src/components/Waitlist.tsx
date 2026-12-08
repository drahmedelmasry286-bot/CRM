// Waiting list: patients who want a time that isn't free yet.
// Appointments page shows consultation / follow-up requests; Sessions page shows session requests.
import { useState } from 'react';
import { useApp } from '../lib/app';
import { insert, update, useInvalidate, useRows } from '../lib/db';
import { fdate, today } from '../lib/format';
import { passed, slotFree, wantsExact } from '../lib/waitlist';
import { Field, Icon, Modal } from './ui';
import { does } from './booking';
import { PLink } from './clinic2';
import { BookModal, NewPatientModal, PersonPicker, type Person } from './modals';

type Kind = 'appt' | 'session';
const isKind = (k: Kind) => (w: any) => k === 'session' ? w.type === 'Session' : w.type !== 'Session' && w.type !== 'Surgery';
export const useWaitCount = (kind: Kind) => { const { data = [] } = useRows<any>('waitlist', { filters: [['status', 'eq', 'Waiting']] }); return data.filter(isKind(kind)).length; };
const PREFS = ['Any time', 'Mornings', 'Afternoons', 'After 4 pm', 'Evenings', 'Weekends only'];

export function WaitlistPanel({ kind }: { kind: Kind }) {
  const { doc, toast, log, can } = useApp(); const inv = useInvalidate();
  const { data = [] } = useRows<any>('waitlist', { filters: [['status', 'eq', 'Waiting']], order: [['created_at']] });
  const dates = [...new Set(data.filter(wantsExact).map((w: any) => w.from_date))];
  const { data: wa = [] } = useRows<any>('appointments', { select: 'id,doctor_id,date,time,status', filters: [['date', 'in', dates.length ? dates : ['1900-01-01']]] }, dates.length > 0);
  const score = (w: any) => slotFree(w, wa) ? 0 : passed(w) ? 3 : w.priority === 'High' ? 1 : 2;
  const rows = data.filter(isKind(kind)).sort((a, b) => score(a) - score(b));
  const [book, setBook] = useState<any>(null); const [add, setAdd] = useState(false);
  const write = can('appointments') || can('sessions');
  async function remove(w: any) { try { await update('waitlist', w.id, { status: 'Removed' }); log('Removed from waiting list', w.name); inv('waitlist'); toast(`${w.name} removed from the waiting list`); } catch (e: any) { toast(e.message, 'err'); } }
  return <div className="card flush">
    <div className="wl-head"><div><b>{rows.length} waiting</b><span>{kind === 'session' ? 'Patients waiting for a session time' : 'Patients waiting for a consultation or follow-up time'}</span></div>
      {write && <button className="btn pri" onClick={() => setAdd(true)}><Icon n="plus" />Add to waiting list</button>}</div>
    <div className="tablewrap"><table className="tbl-clean"><thead><tr><th>Patient</th><th>Wants</th><th>Doctor</th><th>Priority</th><th>Note</th><th /></tr></thead><tbody>
      {rows.map(w => <tr key={w.id}><td><b><PLink id={w.patient_id} name={w.name} /></b><div className="small muted">{w.phone}</div></td><td>{wantsExact(w) ? <><b>{w.type} · {fdate(w.from_date)} at {w.want_time}</b><div>{slotFree(w, wa) ? <span className="pill p-good">Slot is free now</span> : passed(w) ? <span className="pill">Date passed</span> : <span className="small muted">still booked by another patient</span>}</div></> : <>{w.type}{w.pref ? ' · ' + w.pref : ''}<div className="small muted">from {fdate(w.from_date)}</div></>}</td><td className="small">{w.doctor_id ? doc(w.doctor_id).name : 'Any doctor'}</td><td><span className={'pill ' + (w.priority === 'High' ? 'p-bad' : '')}>{w.priority || 'Normal'}</span></td><td className="small muted">{w.note || '—'}</td>
        <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{write && <><button className="btn sm pri" onClick={() => setBook(w)}>Book</button> <button className="btn sm" onClick={() => remove(w)}>Remove</button></>}</td></tr>)}
      {!rows.length && <tr><td colSpan={6}><div className="empty">Nobody is waiting. When a patient wants a time that isn't free, add them here and book them when a slot opens.</div></td></tr>}</tbody></table></div>
    {book && <BookModal o={{ patientId: book.patient_id || undefined, docId: book.doctor_id || undefined, type: book.type, ...(slotFree(book, wa) ? { date: book.from_date, time: book.want_time } : {}) }} onBooked={async () => { await update('waitlist', book.id, { status: 'Booked' }); log('Booked from waiting list', book.name); inv('waitlist'); }} onClose={() => setBook(null)} />}
    {add && <AddWaitModal kind={kind} onClose={() => setAdd(false)} />}
  </div>;
}

function AddWaitModal({ kind, onClose }: { kind: Kind; onClose: () => void }) {
  const { ref, toast, log } = useApp(); const inv = useInvalidate();
  const [person, setPerson] = useState<Person | null>(null); const [showNew, setShowNew] = useState<string | null>(null);
  const svcs = ref.services.filter(s => s.active && (kind === 'session' ? s.type !== 'Surgery' && s.type !== 'Visit' : s.type === 'Visit'));
  const [sid, setSid] = useState(svcs[0]?.id || ''); const s = ref.services.find(x => x.id === sid);
  const [docId, setDocId] = useState(''); const [pref, setPref] = useState('Any time'); const [from, setFrom] = useState(today());
  const [prio, setPrio] = useState('Normal'); const [note, setNote] = useState(''); const [busy, setBusy] = useState(false);
  const docs = ref.doctors.filter(d => d.active && does(d, s));
  async function save() {
    if (!person) return toast('Choose the patient', 'err'); if (!s) return toast('Choose what they want', 'err');
    setBusy(true);
    try {
      const type = kind === 'session' ? 'Session' : /follow/i.test(s.name) ? 'Follow-up' : 'Consultation';
      await insert('waitlist', { patient_id: person.kind === 'patient' ? person.id : null, doctor_id: docId || null, spec: s.spec, type, pref, from_date: from, priority: prio, note: [kind === 'session' ? s.name : '', note.trim()].filter(Boolean).join(' · ') || null, status: 'Waiting', name: person.name, phone: person.phone });
      log('Added to waiting list', `${person.name} · ${s.name}`); inv('waitlist'); toast(`${person.name} added to the waiting list`); onClose();
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  }
  if (showNew !== null) return <NewPatientModal initial={showNew} onClose={() => setShowNew(null)} onCreated={p => { setPerson({ kind: 'patient', id: p.id, name: p.name, phone: p.phone, sub: `File ${p.file_no}` }); setShowNew(null); }} />;
  return <Modal title="Add to waiting list" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" disabled={busy} onClick={save}>Add to waiting list</button></>}>
    <Field label="Patient"><PersonPicker value={person} onChange={setPerson} allowLeads={false} onNew={q => setShowNew(q)} /></Field>
    <div className="grid2">
      <Field label={kind === 'session' ? 'Session' : 'Wants'}><select value={sid} onChange={e => setSid(e.target.value)}>{svcs.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
      <Field label="Doctor"><select value={docId} onChange={e => setDocId(e.target.value)}><option value="">Any doctor</option>{docs.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></Field>
      <Field label="Preferred time"><select value={pref} onChange={e => setPref(e.target.value)}>{PREFS.map(p => <option key={p}>{p}</option>)}</select></Field>
      <Field label="From date"><input type="date" value={from} min={today()} onChange={e => setFrom(e.target.value)} /></Field>
      <Field label="Priority"><select value={prio} onChange={e => setPrio(e.target.value)}><option>Normal</option><option>High</option></select></Field>
    </div>
    <Field label="Note"><input value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. Asked for Saturday if possible" /></Field>
  </Modal>;
}
