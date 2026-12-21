// One queue per station: Labs (lab doctor), InBody (doctor's assistant), Nurse, Doctor.
// Each station calls the patient in, marks them done with a note, and can comment on the case.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../lib/app';
import { insert, newId, update, useInvalidate, useRows } from '../lib/db';
import { hm, today, addDays } from '../lib/format';
import { chargeVisit } from '../lib/ledger';
import { dur, isReady, minsBetween, ORDER, roleStation, stepsOf, stepTo, ST_INFO, whereIs, type Station, type Step } from '../lib/journey';
import { Avatar, Field, Icon, Modal } from '../components/ui';
import { DayPick } from '../components/DayPick';
import { JourneyModal, RouteChips } from '../components/journey';
import { PLink } from '../components/clinic2';
import type { Appointment, Patient } from '../lib/types';
import { byTurn, isLate, kindOf, VISITS } from '../lib/visits';
import { LabModal, SheetModal } from '../components/sheets';
import { NotesForMe } from '../components/drview';
import { PostopModal } from '../components/ClinicalForms';
import { InbodyModal } from './PatientFile';

let LAST: Station | null = null;
export default function Stations({ fixed }: { fixed?: Station }) {
  const { me, role, ref, doc, toast, log } = useApp(); const inv = useInvalidate(); const nav = useNavigate();
  const [st0, setSt0] = useState<Station>(['admin', 'subadmin', 'drassist', 'nurse', 'nurseassist'].includes(role || '') ? (LAST && LAST !== 'doctor' ? LAST : roleStation(role) === 'doctor' ? 'lab' : roleStation(role)) : roleStation(role)); const setSt = (x: Station) => { LAST = x; setSt0(x); }; const st = fixed || st0;
  const [day, setDay] = useState(today()); const dc = '';
  const { data: steps = [] } = useRows<Step>('visit_steps', { filters: [['date', 'eq', day]] });
  const { data: appts = [] } = useRows<Appointment>('appointments', { filters: [['date', 'eq', day]], order: [['time']] });
  const { data: evs = [] } = useRows<any>('appointment_events', { filters: [['t', 'gte', addDays(day, -1) + 'T18:00:00'], ['t', 'lte', addDays(day, 1) + 'T06:00:00']] });
  const [m, setM] = useState<any>(null);
  const A = (id: string) => appts.find(a => a.id === id);
  const mine = steps.filter(s => s.station === st && A(s.appointment_id) && (!dc || A(s.appointment_id)!.doctor_id === dc));
  const S = (s: Step) => stepsOf(steps, s.appointment_id);
  const ready = mine.filter(s => s.status === 'Waiting' && isReady(S(s), s)), inn = mine.filter(s => s.status === 'In'), coming = mine.filter(s => s.status === 'Waiting' && !isReady(S(s), s)), done = mine.filter(s => s.status === 'Done' || s.status === 'Skipped');
  const since = (s: Step) => { const prev = S(s).filter(x => x.seq < s.seq && x.done_at).map(x => x.done_at!).sort().pop(); const chk = (evs as any[]).filter(e => e.appointment_id === s.appointment_id && /Checked in/.test(e.text)).map(e => e.t).sort()[0]; return prev || chk || s.created_at; };
  const move = async (s: Step, status: Step['status'], note?: string) => {
    const a = A(s.appointment_id)!;
    try {
      await stepTo(a, s.station, status, me?.name, note);
      if (s.station === 'doctor' && status === 'In') { await update('appointments', a.id, { status: 'With doctor' }); await insert('appointment_events', { appointment_id: a.id, text: 'Sent in to doctor', by_name: me?.name }); chargeVisit(a, ref); }
      if (s.station === 'doctor' && status === 'Done') { await update('appointments', a.id, { status: 'Done' }); await insert('appointment_events', { appointment_id: a.id, text: 'Visit finished', by_name: me?.name }); }
      if (s.station !== 'doctor') await insert('appointment_events', { appointment_id: a.id, text: `${ST_INFO[s.station].label}: ${status === 'In' ? 'called in' : status === 'Done' ? 'done' : 'skipped'}${note ? ' · ' + note : ''}`, by_name: me?.name });
      log(`${ST_INFO[s.station].label} ${status}`, a.name); inv('visit_steps', 'appointments', 'appointment_events'); toast(`${a.name}: ${ST_INFO[s.station].label} ${status === 'In' ? 'called in' : status === 'Done' ? 'done' : 'skipped'}`);
    } catch (e: any) { toast(e.message, 'err'); }
  };
  const { data: pats = [] } = useRows<Patient>('patients', { filters: [['id', 'in', [...new Set(appts.map(x => x.patient_id).filter(Boolean))] as string[]]] }, appts.length > 0);
  const { data: forms = [] } = useRows<any>('clinic_forms', { select: 'id,patient_id,kind,date,appointment_id', filters: [['date', 'eq', day]] });
  const P = (id?: string | null) => pats.find(p => p.id === id) || null;
  const turn = (xs: Step[]) => { const order = byTurn(xs.map(s => A(s.appointment_id)!)).map(a => a.id); return [...xs].sort((x, y) => order.indexOf(x.appointment_id) - order.indexOf(y.appointment_id)); };
  const filled = (a: Appointment, k: string) => (forms as any[]).some(f => f.patient_id === a.patient_id && f.kind === k);
  const toDoctor = async (s: Step) => { const a = A(s.appointment_id)!; try { await stepTo(a, 'doctor', 'Waiting', me?.name); await insert('appointment_events', { appointment_id: a.id, text: `${ST_INFO[s.station].label}: needs Dr. Ahmed`, by_name: me?.name }); inv('visit_steps', 'appointment_events'); toast(`${a.name} added to Dr. Ahmed's queue`); } catch (e: any) { toast(e.message, 'err'); } };
  const tools = (s: Step) => { const a = A(s.appointment_id)!; const p = P(a.patient_id); if (!p) return null; const post = kindOf(a) === 'postop' || kindOf(a) === 'postop_labs';
    return <>
      {s.station === 'lab' && <button className="btn sm" onClick={() => setM({ k: 'lab', s, p })}><Icon n="drop" s={13} />Lab sheet</button>}
      {s.station === 'inbody' && <button className="btn sm" onClick={() => setM({ k: 'ib', s, p })}><Icon n="scale" s={13} />Enter InBody</button>}
      {s.station === 'assistant' && (post ? <button className="btn sm" onClick={() => setM({ k: 'postop', s, p })}><Icon n="note" s={13} />Post-op visit</button> : <button className={'btn sm' + (filled(a, 'questionnaire') ? '' : ' warnb')} onClick={() => setM({ k: 'sheet', kind: 'questionnaire', s, p })}><Icon n="note" s={13} />{filled(a, 'questionnaire') ? 'Questionnaire ✓' : 'Questionnaire'}</button>)}
      {s.station === 'nutrition' && <><button className="btn sm" onClick={() => setM({ k: 'sheet', kind: 'nutrition', s, p })}><Icon n="note" s={13} />{filled(a, 'nutrition') ? 'Nutrition sheet ✓' : 'Nutrition sheet'}</button><button className="btn sm ghost" onClick={() => nav(`/patients/${a.patient_id}?tab=diet`)}>Diet plan</button></>}
      {(s.station === 'assistant' || s.station === 'nutrition') && !S(s).some(x => x.station === 'doctor') && <button className="btn sm ghost" onClick={() => toDoctor(s)}>Needs Dr. Ahmed</button>}
    </>; };
  const row = (s: Step, kind: string, i: number) => { const a = A(s.appointment_id)!; const k = kindOf(a);
    return <tr key={s.id} className={'stq-r k-' + kind}>
      <td className="num stq-no">{kind === 'ready' ? i + 1 : kind === 'in' ? '●' : ''}</td>
      <td><PLink id={a.patient_id} name={a.name} className="rc2-n" />{isLate(a) && <span className="late-t">late</span>}
        <div className="small muted">{k ? VISITS[k].short : a.type} · booked {hm(a.time)}</div>
        <button type="button" className="lnk small" onClick={() => setM({ k: 'jy', a })}>Times & notes ›</button></td>
      <td className="small">{kind === 'ready' && <b className={minsBetween(since(s)) > 20 ? 'bad' : ''}>waiting {dur(minsBetween(since(s)))}</b>}
        {kind === 'in' && <b style={{ color: '#5563de' }}>with you {dur(minsBetween(s.started_at))}</b>}
        {kind === 'coming' && <span className="muted">{whereIs(S(s)).text || 'not here yet'}</span>}
        {kind === 'done' && <span className="muted">{s.status === 'Skipped' ? 'skipped' : `left at ${s.done_at ? new Date(s.done_at).toTimeString().slice(0, 5) : '—'}`}</span>}</td>
      <td><div className="stq-a">
        {kind === 'ready' && <><button className="btn sm pri" onClick={() => move(s, 'In')}><Icon n="arrow" s={13} />Call in</button><button className="btn sm ghost" onClick={() => move(s, 'Skipped')}>Skip</button></>}
        {kind === 'coming' && <button className="btn sm ghost" onClick={() => move(s, 'In')}>Take now</button>}
        {kind === 'in' && <>{tools(s)}<button className="btn sm pri" onClick={() => setM({ k: 'done', s })}><Icon n="check" s={13} />Patient left</button></>}
      </div></td></tr>; };
  const tabs = (fixed ? [fixed] : role === 'admin' || role === 'subadmin' ? ['lab', 'inbody', 'assistant', 'nutrition'] : role === 'drassist' ? ['inbody', 'assistant'] : role === 'nurse' || role === 'nurseassist' ? ['inbody', 'assistant'] : [st]) as Station[];
  const cnt = (x: Station) => steps.filter(s => s.station === x && (s.status === 'Waiting' || s.status === 'In')).length;
  const [more, setMore] = useState(false);
  const R = turn(ready);
  return <div>
    <NotesForMe />
    <div className="pagebar">{tabs.length > 1 ? <div className="perseg">{tabs.map(x => <button key={x} className={st === x ? 'on' : ''} onClick={() => setSt(x)}>{ST_INFO[x].label}{cnt(x) > 0 && <span className="tcount">{cnt(x)}</span>}</button>)}</div> : <span className="small muted">Who is waiting for {ST_INFO[st].label}, in turn. Call them in, and when they leave write your note and press Patient left.</span>}
      <div className="grow" /><DayPick value={day} onChange={setDay} /></div>
    <div className="card flush"><table className="stq-tbl"><tbody>
      {inn.length > 0 && <tr className="stq-g c-in"><td colSpan={4}><b>With you now</b></td></tr>}
      {inn.map((s, i) => row(s, 'in', i))}
      <tr className="stq-g c-ready"><td colSpan={4}><b>Waiting for you, in turn</b> <span>{R.length}</span></td></tr>
      {R.map((s, i) => row(s, 'ready', i))}
      {!R.length && <tr className="stq-e"><td colSpan={4}>No one waiting{coming.length ? ` · ${coming.length} on the way from another station` : ''}</td></tr>}
      {more && coming.length > 0 && <tr className="stq-g c-coming"><td colSpan={4}><b>On the way (still at another station)</b> <span>{coming.length}</span></td></tr>}
      {more && turn(coming).map((s, i) => row(s, 'coming', i))}
      {more && done.length > 0 && <tr className="stq-g c-done"><td colSpan={4}><b>Done today</b> <span>{done.length}</span></td></tr>}
      {more && done.map((s, i) => row(s, 'done', i))}
    </tbody></table></div>
    {(coming.length > 0 || done.length > 0) && <button className="lnk small" style={{ marginTop: 8 }} onClick={() => setMore(!more)}>{more ? 'Hide' : 'Show'} the others · {coming.length} on the way · {done.length} done today</button>}
    {m?.k === 'done' && <DoneModal s={m.s} a={A(m.s.appointment_id)!} onClose={() => setM(null)} onDone={(note) => { move(m.s, 'Done', note); setM(null); }} />}
    {m?.k === 'jy' && <JourneyModal a={m.a} onClose={() => setM(null)} />}
    {m?.k === 'note' && <NoteModal s={m.s} a={A(m.s.appointment_id)!} onClose={() => setM(null)} />}
    {m?.k === 'sheet' && <SheetModal P={m.p} kind={m.kind} apptId={m.s.appointment_id} row={null} onClose={() => setM(null)} />}
    {m?.k === 'lab' && <LabModal P={m.p} tp={kindOf(A(m.s.appointment_id)!) === 'new' ? 'first' : '6m'} apptId={m.s.appointment_id} onClose={() => setM(null)} />}
    {m?.k === 'postop' && <PostopModal P={m.p} onClose={() => setM(null)} />}
    {m?.k === 'ib' && <InbodyModal P={m.p} onClose={() => setM(null)} />}
  </div>;
}

function DoneModal({ s, a, onClose, onDone }: { s: Step; a: Appointment; onClose: () => void; onDone: (note: string) => void }) {
  const { me, role, toast } = useApp(); const inv = useInvalidate(); const [note, setNote] = useState(s.note || ''); const [post, setPost] = useState(false);
  const go = async () => { if (post && note.trim() && a.patient_id) { try { await insert('patient_posts', { id: newId('PP'), patient_id: a.patient_id, text: note.trim(), by_name: me?.name, by_role: role, staff_id: me?.id, context: ST_INFO[s.station].label + ' station' }); inv('patient_posts'); } catch (e: any) { toast(e.message, 'err'); } } onDone(note.trim()); };
  return <Modal title={`${a.name} left ${ST_INFO[s.station].label}`} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" onClick={go}><Icon n="check" />Save · patient left</button></>}>
    <p className="small muted" style={{ marginTop: 0 }}>Write what you did or found. The patient moves to the next station{s.station === 'doctor' ? ' and the visit is finished' : ''}, and reception and Dr. Ahmed see your note.</p>
    <Field label="Note"><textarea rows={3} autoFocus value={note} onChange={e => setNote(e.target.value)} placeholder={s.station === 'lab' ? 'e.g. Fasting sample taken, results tomorrow' : s.station === 'inbody' ? 'e.g. Weight 104.2 kg, fat 41%' : 'Findings and instructions'} /></Field>
    {a.patient_id && <label className="check"><input type="checkbox" checked={post} onChange={e => setPost(e.target.checked)} /> Also post it as a comment on the patient file</label>}
  </Modal>;
}

function NoteModal({ s, a, onClose }: { s: Step; a: Appointment; onClose: () => void }) {
  const { me, role, toast, log } = useApp(); const inv = useInvalidate(); const [note, setNote] = useState(s.note || ''); const [cm, setCm] = useState('');
  const save = async () => {
    try {
      if (note !== (s.note || '')) await update('visit_steps', s.id, { note: note.trim() || null });
      if (cm.trim() && a.patient_id) await insert('patient_posts', { id: newId('PP'), patient_id: a.patient_id, text: cm.trim(), by_name: me?.name, by_role: role, staff_id: me?.id, context: ST_INFO[s.station].label + ' station' });
      log('Station note', a.name); inv('visit_steps', 'patient_posts'); toast('Saved'); onClose();
    } catch (e: any) { toast(e.message, 'err'); }
  };
  return <Modal title={`${ST_INFO[s.station].label} · ${a.name}`} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" onClick={save}>Save</button></>}>
    <Field label="Station note (shown on this visit)"><textarea rows={2} value={note} onChange={e => setNote(e.target.value)} /></Field>
    {a.patient_id && <Field label="Comment on the patient file (optional)" hint="Everyone on the team sees it in the patient's Comments, with your name."><textarea rows={3} value={cm} onChange={e => setCm(e.target.value)} placeholder="Write a comment…" /></Field>}
  </Modal>;
}
