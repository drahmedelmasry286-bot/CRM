// Booking flows:
//  - Appointment: patient → branch → doctor → service (Consultation / Follow-up) → free room → day & time
//  - Session:     patient → one of their created sessions → branch → doctor → free room → day & time
//  - Create sessions: patient → doctor → session type → how many → optional discount (no booking; price comes from the price list)
//  - Surgery:     patient → surgery → doctor → hospital → day & time (no branch, no room)
import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useApp, type Ref } from '../lib/app';
import { fetchRows, insert, insertMany, newId, update, useInvalidate, useRows, type Filter } from '../lib/db';
import { freeTimes, qKind, schedFor, type Kind } from '../lib/clinic';
import { addDays, fdate, money, nf, toMin, today } from '../lib/format';
import type { Appointment, Doctor, Invoice, Pkg, Service } from '../lib/types';
import { Field, Icon, Modal } from './ui';
import { openCreated } from '../lib/open';
import { NewPatientModal, PersonPicker, type Person } from './modals';

const DEAD = ['Cancelled', 'Rescheduled', 'No-show'];
const HORIZON = 21;
export const docsAt = (ref: Ref, branchId: string) => ref.doctors.filter(d => d.active && (!branchId || !d.branches?.length || d.branches.includes(branchId)));
/** Does this doctor do this service? Uses the doctor's own service list, or their departments when none is set. */
export const does = (d: Doctor, s?: Service) => !s || (d.services?.length ? d.services.includes(s.id) : (!s.spec || d.specs.includes(s.spec)));
export const roomsFor = (ref: Ref, branchId: string, serviceId: string, docId?: string) => {
  const inBranch0 = ref.rooms.filter(r => r.type !== 'Surgery' && (!ref.branches.length || !branchId || r.branch_id === branchId));
  const mine = inBranch0.filter(r => docId && (r.doctors || []).includes(docId));
  const inBranch = mine.length ? mine : inBranch0.filter(r => !(r.doctors || []).length || !docId);
  const exact = inBranch.filter(r => (r.services || []).includes(serviceId));
  return exact.length ? exact : inBranch.filter(r => !(r.services || []).length);
};
const visitType = (s?: Service) => /follow/i.test(s?.name || '') ? 'Follow-up' : 'Consultation';
async function loadPerson(o: { patientId?: string; leadId?: string }): Promise<Person | null> {
  if (o.patientId) { const { data } = await supabase.from('patients').select('id,name,phone,file_no').eq('id', o.patientId).single(); return data ? { kind: 'patient', id: data.id, name: data.name, phone: data.phone, sub: `File ${data.file_no || '—'}` } : null; }
  if (o.leadId) { const { data } = await supabase.from('leads').select('id,name,phone,status').eq('id', o.leadId).single(); return data ? { kind: 'lead', id: data.id, name: data.name, phone: data.phone, sub: `Lead · ${data.status}` } : null; }
  return null;
}

/** Free day/time picker for one doctor (and optionally one room) over the next 3 weeks. */
function useFree(d: Doctor | undefined, kind: Kind, roomId: string, ignoreId?: string) {
  const { doc } = useApp();
  const [start, setStart0] = useState(today()); const setStart = (dt: string) => setStart0(dt < today() ? today() : dt);
  const horizon = useMemo(() => Array.from({ length: HORIZON }, (_, k) => addDays(start, k)), [start]);
  const [appts, setAppts] = useState<Appointment[]>([]); const [roomAppts, setRoomAppts] = useState<Appointment[]>([]); const [blocks, setBlocks] = useState<any[]>([]);
  const range: Filter[] = [['date', 'gte', horizon[0]], ['date', 'lte', horizon[HORIZON - 1]]];
  useEffect(() => { if (!d) return; let live = true; (async () => {
    const [a, b] = await Promise.all([fetchRows<Appointment>('appointments', { filters: [['doctor_id', 'eq', d.id], ...range] }), fetchRows('doctor_blocks', { filters: [['doctor_id', 'eq', d.id], ...range] })]);
    if (live) { setAppts(a); setBlocks(b); }
  })(); return () => { live = false; }; }, [d?.id, start]);
  useEffect(() => { if (!roomId) { setRoomAppts([]); return; } let live = true; (async () => { const r = await fetchRows<Appointment>('appointments', { filters: [['room_id', 'eq', roomId], ...range] }); if (live) setRoomAppts(r); })(); return () => { live = false; }; }, [roomId, start]);
  const timesOn = (dt: string) => {
    if (!d) return [];
    const ts = freeTimes(d, dt, appts, blocks, kind, ignoreId); const slot = schedFor(d, kind).slot;
    const rb = roomAppts.filter(a => a.date === dt && a.id !== ignoreId && a.doctor_id !== d.id && !DEAD.includes(a.status)).map(a => { const o = doc(a.doctor_id); const s = toMin(a.time); return [s, s + (o?.id ? schedFor(o, qKind(a)).slot : 30)]; });
    return ts.map(t => { const m = toMin(t.time); return { ...t, free: t.free && !rb.some(([a, b]) => m < b && m + slot > a) }; });
  };
  const days = useMemo(() => !d ? [] : horizon.map(dt => { const ts = timesOn(dt); return { dt, works: ts.length > 0, free: ts.filter(t => t.free).length }; }).filter(x => x.works), [d, appts, blocks, roomAppts, kind, horizon]);
  return { days, timesOn, slot: d ? schedFor(d, kind).slot : 30, start, setStart };
}

function DayTime({ days, timesOn, date, setDate, time, setTime, empty, onBusy, busyT, start, setStart }: { days: { dt: string; free: number }[]; timesOn: (d: string) => { time: string; free: boolean }[]; date: string; setDate: (d: string) => void; time: string; setTime: (t: string) => void; empty: string; onBusy?: (t: string) => void; busyT?: string; start?: string; setStart?: (d: string) => void }) {
  const want = useRef(''); // a date picked from the calendar: select it once its window loads
  useEffect(() => { if (want.current && days.some(x => x.dt === want.current)) { setDate(want.current); setTime(''); want.current = ''; return; } if (!days.some(x => x.dt === date && (x.free || onBusy))) { const f = days.find(x => x.free > 0); setDate(f ? f.dt : ''); setTime(''); } }, [days]);
  const jump = setStart && start ? <div className="bk-jump"><button type="button" className="btn sm" disabled={start <= today()} onClick={() => setStart(addDays(start, -HORIZON))}>‹ Earlier</button>
    <label className="btn sm bk-cal"><Icon n="calendar" s={14} />Pick any date<input type="date" min={today()} value={date || ''} onChange={e => { const v = e.target.value; if (!v) return; want.current = v; setStart(v); setDate(v); setTime(''); }} aria-label="Pick any date" /></label>
    <span className="small muted">{new Date(start + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} – {new Date(addDays(start, HORIZON - 1) + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
    <button type="button" className="btn sm" onClick={() => setStart(addDays(start, HORIZON))}>Later ›</button></div> : null;
  const now = toMin(new Date().toTimeString().slice(0, 5));
  const times = (date ? timesOn(date) : []).filter(t => t.free || (onBusy && (date > today() || toMin(t.time) > now)));
  if (!days.length) return <>{jump}<div className="bk-empty">{empty}</div></>;
  return <>
    {jump}
    <div className="daychips">{days.map(x => <button key={x.dt} disabled={!x.free && !onBusy} className={date === x.dt ? 'on' : ''} onClick={() => { setDate(x.dt); setTime(''); }}>
      <b>{new Date(x.dt + 'T00:00').toLocaleDateString('en-GB', { weekday: 'short' })}</b><span>{new Date(x.dt + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span><em>{x.free ? `${x.free} free` : 'Full'}</em></button>)}</div>
    {date && <div className="slots" style={{ marginTop: 10 }}>{times.map(t => t.free
      ? <button key={t.time} className={time === t.time ? 'on' : ''} onClick={() => setTime(t.time)}>{t.time}</button>
      : <button key={t.time} className={'busy' + (busyT === t.time ? ' on' : '')} title="Booked. Click to put the patient on the waiting list for this time" onClick={() => { setTime(''); onBusy!(t.time); }}>{t.time}<em>booked</em></button>)}</div>}
    {date && onBusy && times.some(t => !t.free) && <p className="small muted" style={{ margin: '8px 2px 0' }}>Grey times are booked. Click one if the patient wants that exact time: they go on the waiting list in case it frees up.</p>}
  </>;
}

const Step = ({ n, t, done, children }: { n: number; t: string; done?: string; children?: any }) => <div className="bk-step"><div className="as-step"><span>{n}</span>{t}{done && <em className="bkinfo">{done}</em>}</div>{children}</div>;
const Chips = ({ items, value, onChange, empty }: { items: { id: string; name: string; sub?: string; off?: boolean }[]; value: string; onChange: (id: string) => void; empty?: string }) =>
  items.length ? <div className="bk-chips">{items.map(x => <button key={x.id} type="button" disabled={x.off} className={value === x.id ? 'on' : ''} onClick={() => onChange(x.id)}><b>{x.name}</b>{x.sub && <span>{x.sub}</span>}</button>)}</div> : <div className="bk-empty">{empty}</div>;

/* ---------------- appointment & session booking ---------------- */
export interface FlowOpts { kind: 'appt' | 'session'; patientId?: string; leadId?: string; docId?: string; date?: string; time?: string; room?: string; packageId?: string; rescheduleId?: string; branchId?: string; serviceId?: string; wantType?: string }
export function BookFlowModal({ o, onClose, onBooked }: { o: FlowOpts; onClose: () => void; onBooked?: () => void }) {
  const { ref, me, toast, log, doc } = useApp(); const inv = useInvalidate();
  const isS = o.kind === 'session';
  const [person, setPerson] = useState<Person | null>(null); const [showNew, setShowNew] = useState<string | null>(null);
  const [pkgId, setPkgId] = useState(o.packageId || ''); const [pkgs, setPkgs] = useState<(Pkg & { used: number })[]>([]); const [create, setCreate] = useState(false);
  const [branch, setBranch] = useState(o.branchId || (ref.branches.length === 1 ? ref.branches[0].id : ''));
  const [docId, setDocId] = useState(o.docId || ''); const [svc, setSvc] = useState(o.serviceId || (o.kind === 'appt' && o.wantType ? ref.services.find(s => s.active && s.type === 'Visit' && visitType(s) === o.wantType)?.id || '' : ''));
  const [room, setRoom] = useState(o.room || ''); const [date, setDate] = useState(o.date || ''); const [time, setTime] = useState(o.time || ''); const [busy, setBusy] = useState(false);
  const [wantT, setWantT] = useState(''); const [wNote, setWNote] = useState(''); const [wPrio, setWPrio] = useState('Normal');
  useEffect(() => { loadPerson(o).then(p => p && setPerson(p));
    if (o.rescheduleId) supabase.from('appointments').select('*').eq('id', o.rescheduleId).single().then(({ data: a }) => { if (!a) return; if (a.branch_id) setBranch(a.branch_id); if (a.service_id) setSvc(a.service_id); else if (!isS) { const v = ref.services.find(s => s.type === 'Visit' && visitType(s) === a.type); v && setSvc(v.id); } if (a.room_id) setRoom(a.room_id); if (a.doctor_id) setDocId(a.doctor_id); if (a.package_id) setPkgId(a.package_id); }); }, []);
  // a patient's created sessions and how many are already booked / done
  const loadPkgs = async (pid: string) => {
    const [P, A] = await Promise.all([fetchRows<Pkg>('packages', { filters: [['patient_id', 'eq', pid], ['status', 'eq', 'Active']], order: [['created', false]] }), fetchRows<Appointment>('appointments', { select: 'id,package_id,status', filters: [['patient_id', 'eq', pid]] })]);
    const L = P.filter(p => p.type !== 'Surgery').map(p => ({ ...p, used: A.filter(a => a.package_id === p.id && !DEAD.includes(a.status) && a.id !== o.rescheduleId).length }));
    setPkgs(L); if (!o.packageId) { const f = L.find(p => p.used < p.session_count); setPkgId(f ? f.id : ''); }
  };
  useEffect(() => { if (isS && person?.kind === 'patient') loadPkgs(person.id); else setPkgs([]); }, [person?.id]);
  const pkg = pkgs.find(p => p.id === pkgId);
  useEffect(() => { if (isS && pkg) { setSvc(pkg.service_id || ''); if (pkg.doctor_id && !o.docId) setDocId(pkg.doctor_id); } }, [pkgId, pkgs.length]);

  const d0 = docId ? ref.doctors.find(x => x.id === docId) : undefined;
  const services = ref.services.filter(s => s.active && (isS ? s.type !== 'Surgery' && s.type !== 'Visit' : s.type === 'Visit') && (!d0 || isS || does(d0, s)));
  const service = ref.services.find(s => s.id === svc);
  const doctors = docsAt(ref, branch).filter(d => !isS || does(d, service));
  useEffect(() => { if (docId && !doctors.some(d => d.id === docId)) setDocId(''); if (!docId && doctors.length === 1) setDocId(doctors[0].id); }, [branch, svc]);
  const rooms = svc && (branch || !ref.branches.length) ? roomsFor(ref, branch, svc, docId) : [];
  useEffect(() => { if (!isS && svc && d0 && !does(d0, ref.services.find(x => x.id === svc))) setSvc(''); }, [docId]);
  useEffect(() => { if (!rooms.some(r => r.id === room)) setRoom(rooms.length === 1 ? rooms[0].id : (rooms.find(r => r.doctor_id === docId) || rooms[0])?.id || ''); }, [branch, svc, docId]);
  const d = docId ? doc(docId) : undefined;
  const ready = !!(person && (!isS || pkg) && (branch || !ref.branches.length) && docId && svc && (room || !rooms.length));
  const free = useFree(ready ? d : undefined, o.kind, room, o.rescheduleId);
  const left = pkg ? pkg.session_count - pkg.used : 0;

  async function save() {
    if (!person) return toast('Choose the patient first', 'err');
    if (isS && !pkg) return toast('Choose which of the patient\'s sessions to book', 'err');
    if (isS && left <= 0) return toast('All sessions in this package are already booked', 'err');
    if (ref.branches.length && !branch) return toast('Choose the branch', 'err');
    if (!docId || !svc) return toast('Choose the doctor and the service', 'err');
    if (!date || !time) return toast('Pick a free day and time', 'err');
    setBusy(true);
    try {
      const type = isS ? 'Session' : visitType(service);
      const A = await insert<Appointment>('appointments', { id: newId('A'), date, time, doctor_id: docId, spec: service?.spec || null, patient_id: person.kind === 'patient' ? person.id : null, lead_id: person.kind === 'lead' ? person.id : null, name: person.name, phone: person.phone, status: 'Booked', type, room_id: room || null, package_id: isS ? pkg!.id : null, branch_id: branch || null, service_id: svc });
      await insert('appointment_events', { appointment_id: A.id, text: o.rescheduleId ? 'Booked (rescheduled)' : 'Booked', by_name: me?.name });
      if (o.rescheduleId) { await update('appointments', o.rescheduleId, { status: 'Rescheduled' }); await insert('appointment_events', { appointment_id: o.rescheduleId, text: `Rescheduled to ${fdate(date)} ${time}`, by_name: me?.name }); }
      if (person.kind === 'lead') { await update('leads', person.id, { status: 'Booked' }); await insert('lead_events', { lead_id: person.id, type: 'booking', text: `Appointment booked: ${fdate(date)} ${time} with ${d?.name}`, by_name: me?.name }); }
      await insert('wa_log', { to_name: person.name, template: 'Booking confirmation', status: 'Queued' });
      const br = ref.branches.find(b => b.id === branch)?.name;
      log(o.rescheduleId ? 'Rescheduled ' + (isS ? 'session' : 'appointment') : 'Booked ' + (isS ? 'session' : 'appointment'), `${person.name} · ${service?.name} · ${date} ${time}${br ? ' · ' + br : ''}`);
      inv('appointments', 'leads', 'appointment_events', 'packages');
      await onBooked?.();
      toast(`${person.name} booked: ${service?.name} with ${d?.name} on ${fdate(date)} at ${time}${br ? ' · ' + br : ''}`); onClose(); openCreated({ kind: 'appt', id: A.id });
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  }
  async function addWait() {
    if (!person) return toast('Choose the patient first', 'err'); if (!d || !service) return;
    setBusy(true);
    try {
      await insert('waitlist', { patient_id: person.kind === 'patient' ? person.id : null, doctor_id: d.id, spec: service.spec || null, type: isS ? 'Session' : visitType(service), pref: `Wants ${wantT}`, from_date: date, want_time: wantT, branch_id: branch || null, priority: wPrio, note: [isS ? service.name : '', wNote.trim()].filter(Boolean).join(' · ') || null, status: 'Waiting', name: person.name, phone: person.phone });
      log('Added to waiting list', `${person.name} · ${fdate(date)} ${wantT} · ${d.name}`); inv('waitlist');
      toast(`${person.name} is on the waiting list for ${fdate(date)} at ${wantT}`); onClose();
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  }
  if (showNew !== null) return <NewPatientModal initial={showNew} onClose={() => setShowNew(null)} onCreated={p => { setPerson({ kind: 'patient', id: p.id, name: p.name, phone: p.phone, sub: `File ${p.file_no}` }); setShowNew(null); }} />;
  if (create && person) return <CreateSessionsModal patientId={person.id} onClose={() => { setCreate(false); loadPkgs(person.id); }} />;
  const svcName = service?.name; const bname = ref.branches.find(b => b.id === branch)?.name;
  const needBranch = ref.branches.length > 0 && !branch;
  const N = (() => { const order = ['patient', ...(isS ? ['pkg'] : []), ...(ref.branches.length ? ['branch'] : []), ...(isS ? ['doctor'] : ['doctor', 'service']), 'room', 'time']; return (k: string) => order.indexOf(k) + 1; })();
  const branchStep = ref.branches.length > 0 && <Step n={N('branch')} t="Branch" done={bname}><Chips value={branch} onChange={b => { setBranch(b); setTime(''); }} items={ref.branches.filter(b => b.active).map(b => ({ id: b.id, name: b.name, sub: b.address || undefined }))} /></Step>;
  const docStep = <Step n={N('doctor')} t="Doctor" done={d?.name}>{needBranch ? <div className="bk-empty">Choose the branch first</div> : <Chips value={docId} onChange={x => { setDocId(x); setTime(''); }} empty="No doctor works at this branch for this service" items={doctors.map(x => ({ id: x.id, name: x.name, sub: x.specs.map(s => ref.specs.find(y => y.id === s)?.name).filter(Boolean).slice(0, 2).join(', ') }))} />}</Step>;
  const svcStep = isS ? null : <Step n={N('service')} t="Service" done={svcName}><Chips value={svc} onChange={x => { setSvc(x); setTime(''); }} items={services.map(s => ({ id: s.id, name: s.name }))} empty="No consultation / follow-up services. Add them in Settings › Sessions, surgeries & prices." /></Step>;
  return <Modal wide title={o.rescheduleId ? (isS ? 'Reschedule session' : 'Reschedule appointment') : isS ? 'Book a session' : 'Book an appointment'} onClose={onClose}
    footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" disabled={busy || !time} onClick={save}>{time ? `${o.rescheduleId ? 'Move to' : 'Book'} ${fdate(date)} · ${time}` : 'Pick a time'}</button></>}>
    <Step n={1} t="Patient" done={person?.name}><PersonPicker value={person} onChange={setPerson} allowLeads={!isS} onNew={q => setShowNew(q)} /></Step>
    {isS && person && <Step n={N('pkg')} t="Which session" done={pkg ? `${ref.services.find(s => s.id === pkg.service_id)?.name || 'Session'} · ${left} left` : undefined}>
      {person.kind !== 'patient' ? <div className="bk-empty">Sessions are booked for patients with a file.</div> : <>
        <Chips value={pkgId} onChange={setPkgId} empty="This patient has no sessions created yet." items={pkgs.map(p => ({ id: p.id, name: ref.services.find(s => s.id === p.service_id)?.name || 'Session', sub: `${p.used} of ${p.session_count} booked · created ${fdate(p.created)}`, off: p.used >= p.session_count }))} />
        <button className="lnk small" style={{ marginTop: 8 }} onClick={() => setCreate(true)}>+ Create new sessions for {person.name.split(' ')[0]}</button></>}
    </Step>}
    {branchStep}
    {isS ? docStep : <>{docStep}{svcStep}</>}
    <Step n={N('room')} t="Room" done={ref.rooms.find(r => r.id === room)?.name}>
      {needBranch ? <div className="bk-empty">Choose the branch first</div> : !svc ? <div className="bk-empty">Choose the {isS ? 'session' : 'service'} first</div> : <Chips value={room} onChange={x => { setRoom(x); setTime(''); }} empty={`No room${bname ? ' in ' + bname : ''} is set up for ${svcName}. Set it in Settings › Rooms.`} items={rooms.map(r => ({ id: r.id, name: r.name, sub: r.type }))} />}
    </Step>
    <Step n={N('time')} t="Day & time" done={time ? `${fdate(date)} · ${time}` : undefined}>
      {!ready ? <div className="bk-empty">Choose the steps above to see free times</div> : <><DayTime {...free} date={date} setDate={d2 => { setDate(d2); setWantT(''); }} time={time} setTime={t => { setTime(t); if (t) setWantT(''); }} onBusy={o.rescheduleId ? undefined : setWantT} busyT={wantT} empty={`${d?.name} has no free ${isS ? 'session' : 'appointment'} times in these dates. Use Later › or Pick any date. Check Doctor schedules.`} />
        {wantT && <div className="wl-want"><div><b>{fdate(date)} at {wantT} is booked</b><span>Put {person?.name.split(' ')[0]} on the waiting list for this exact time. If that patient cancels or doesn't come, you'll see it in Action center and on the waiting list.</span></div>
          <div className="grid2"><Field label="Note"><input value={wNote} onChange={e => setWNote(e.target.value)} placeholder="e.g. Can only come at this time, works mornings" autoFocus /></Field>
            <Field label="Priority"><select value={wPrio} onChange={e => setWPrio(e.target.value)}><option>Normal</option><option>High</option></select></Field></div>
          <div className="row" style={{ gap: 8, justifyContent: 'flex-end' }}><button className="btn" onClick={() => setWantT('')}>Cancel</button><button className="btn pri" disabled={busy} onClick={addWait}>Add to waiting list for {wantT}</button></div></div>}</>}
    </Step>
  </Modal>;
}

/** A discount typed while creating sessions / a surgery: counts right away for admin, otherwise waits for approval. */
async function addDiscountRow(pid: string, amount: number, item: string, me: any, role: string | null) {
  if (!(amount > 0)) return;
  const admin = role === 'admin' || role === 'subadmin';
  await insert('discounts', { id: newId('DS'), patient_id: pid, date: today(), amount, reason: 'Discount on ' + item, status: admin ? 'Approved' : 'Pending', by_name: me?.name, ...(admin ? { decided_by: me?.name, decided_at: new Date().toISOString() } : {}) });
}

/* ---------------- create sessions (no booking) ---------------- */
export function CreateSessionsModal({ patientId, onClose, onBook }: { patientId?: string; onClose: () => void; onBook?: (pkgId: string, patientId: string) => void }) {
  const { ref, me, role, toast, log } = useApp(); const inv = useInvalidate();
  const [person, setPerson] = useState<Person | null>(null);
  const list = ref.services.filter(s => s.active && s.type !== 'Surgery' && s.type !== 'Visit');
  const [sid, setSid] = useState(list[0]?.id || ''); const s = ref.services.find(x => x.id === sid);
  const per = s ? +s.price / (s.session_count || 1) : 0;
  const [count, setCount] = useState(String(s?.session_count || 1)); const [disc, setDisc] = useState(''); const [docId, setDocId] = useState(''); const [sq, setSq] = useState(''); const [cat, setCat] = useState('');
  const [busy, setBusy] = useState(false); const [made, setMade] = useState<{ id: string; pid: string } | null>(null);
  useEffect(() => { if (patientId) loadPerson({ patientId }).then(p => p && setPerson(p)); }, []);
  useEffect(() => { setCount(String(s?.session_count || 1)); }, [sid]);
  const lim = s ? Math.max(1, s.max_sessions || Math.max(s.session_count || 1, 10)) : 10; // the most sessions that can be created at once
  const n = Math.max(1, Math.min(lim, Math.round(+count || 1)));
  const total = Math.round(per * n);
  const docs = ref.doctors.filter(d => d.active && list.some(x => does(d, x)));
  const dd = docId ? ref.doctors.find(x => x.id === docId) : undefined; const mineList = list.filter(x => !dd || does(dd, x));
  useEffect(() => { if (!mineList.some(x => x.id === sid)) setSid(mineList[0]?.id || ''); }, [docId]);
  async function save() {
    if (!person || person.kind !== 'patient') return toast('Choose a patient with a file', 'err'); if (!s) return toast('Choose the session type', 'err');
    setBusy(true);
    try {
      const name = `${s.name}${n !== s.session_count ? ` · ${n} sessions` : ''}`;
      const invRow = await insert<Invoice>('invoices', { id: 'INV-' + Date.now().toString(36).toUpperCase().slice(-6), patient_id: person.id, item: name, doctor_id: docId || null, price: total, discount: 0, discount_status: 'None', date: today() });
      const pk = await insert<any>('packages', { id: newId('PS'), patient_id: person.id, service_id: s.id, type: 'Session', spec: s.spec, doctor_id: docId || null, session_count: n, price: total, invoice_id: invRow.id, status: 'Active', approval: 'Not needed' });
      await addDiscountRow(person.id, +disc, name, me, role);
      log('Created sessions', `${person.name} · ${n} × ${s.name}`); inv('invoices', 'packages', 'invoice_balances', 'installments', 'discounts', 'patient_accounts');
      toast(`${n} ${s.name} session${n > 1 ? 's' : ''} created for ${person.name}`); if (onBook) setMade({ id: pk.id, pid: person.id }); else { onClose(); openCreated({ kind: 'sessions', pkgId: pk.id, patientId: person.id }); }
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  }
  if (made) return <Modal title="Sessions created" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Done</button>{onBook && <button className="btn pri" onClick={() => onBook(made.id, made.pid)}><Icon n="calendar" s={15} /> Book the first session</button>}</>}>
    <div className="bk-done"><div className="pf-tick">✓</div><p><b>{n} × {s?.name}</b> created for <b>{person?.name}</b>. Book each session whenever the patient is ready, from <b>Book session</b>.</p></div>
  </Modal>;
  return <Modal wide title="Create sessions" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" disabled={busy} onClick={save}>Create {n} session{n > 1 ? 's' : ''}</button></>}>
    <p className="small muted" style={{ marginTop: 0 }}>Creates the sessions and adds their price to the patient's account. Each session is booked later, one by one.</p>
    <Step n={1} t="Patient" done={person?.name}><PersonPicker value={person} onChange={setPerson} allowLeads={false} /></Step>
    <Step n={2} t="Doctor" done={dd?.name || 'Any doctor'}><Chips value={docId || '_any'} onChange={x => setDocId(x === '_any' ? '' : x)} items={[{ id: '_any', name: 'Any doctor', sub: 'all session types' }, ...docs.map(x => ({ id: x.id, name: x.name, sub: list.filter(y => does(x, y)).length + ' session types' }))]} /></Step>
    <Step n={3} t="Session type" done={s?.name}>
      {mineList.length > 6 && <div className="sx-bar"><input type="search" value={sq} onChange={e => setSq(e.target.value)} placeholder={`Search ${mineList.length} session types`} />
        <div className="perseg">{['', ...new Set(mineList.map(x => x.spec).filter(Boolean) as string[])].map(c => <button key={c || 'all'} type="button" className={cat === c ? 'on' : ''} onClick={() => setCat(c)}>{c ? (ref.specs.find(z => z.id === c)?.name || c) : 'All'}</button>)}</div></div>}
      <div className="sx-list">{mineList.filter(x => (!cat || x.spec === cat) && (!sq || x.name.toLowerCase().includes(sq.toLowerCase()))).map(x => { const pp = +x.price / (x.session_count || 1); return <button key={x.id} type="button" className={'sx-r' + (sid === x.id ? ' on' : '')} onClick={() => setSid(x.id)}>
        <i className="sx-dot" /><span className="sx-n"><b>{x.name}</b><em>{ref.specs.find(z => z.id === x.spec)?.name || ''}</em></span>
        <span className="sx-c"><b>{x.session_count}</b><em>in course</em></span><span className="sx-c"><b>{nf(Math.round(pp))}</b><em>EGP / session</em></span><span className="sx-c"><b>{nf(+x.price)}</b><em>EGP course</em></span></button>; })}
        {!mineList.length && <div className="bk-empty">No session services. Add them in Settings › Sessions, surgeries &amp; prices.</div>}</div>
    </Step>
    <Step n={4} t="Number & discount" done={s ? `${n} × ${nf(Math.round(per))} = ${nf(total)} EGP` : undefined}>
      <div className="grid2">
        <Field label={`Number of sessions (1 to ${lim})`}><div className="sx-step"><button type="button" className="btn" disabled={n <= 1} onClick={() => setCount(String(n - 1))}>−</button><input type="number" min={1} max={lim} value={count} onChange={e => setCount(e.target.value)} onBlur={() => setCount(String(n))} /><button type="button" className="btn" disabled={n >= lim} onClick={() => setCount(String(n + 1))}>+</button></div></Field>
        <Field label="Discount (EGP)" hint={role === 'admin' || role === 'subadmin' ? 'optional' : 'optional · counts after admin approval'}><input type="number" min={0} value={disc} onChange={e => setDisc(e.target.value)} placeholder="0" /></Field>
      </div>
      {s && <div className="sx-tot"><span>{n} session{n > 1 ? 's' : ''} × {nf(Math.round(per))} EGP</span>{+disc > 0 && <span>Discount −{nf(+disc)}{role === 'admin' || role === 'subadmin' ? '' : ' (after approval)'}</span>}<b>{nf(Math.max(0, total - (+disc || 0)))} EGP</b></div>}
      {+count > lim && <p className="small" style={{ color: '#c9384f', margin: '6px 2px 0' }}>The limit for {s?.name} is {lim} sessions at a time. Admin can change it in Settings.</p>}
      <p className="small muted" style={{ margin: '8px 2px 0' }}>The price comes from the price list and goes on the patient's account.</p>
    </Step>
  </Modal>;
}

/* ---------------- surgery: doctor, hospital, team, checklist, date ---------------- */
export async function uploadChecklist(pkgId: string, pid: string, f: File, by?: string | null) {
  const path = `${pid}/checklists/${pkgId}-${Date.now()}-${f.name.replace(/[^\w.\-]/g, '_')}`;
  const { error } = await supabase.storage.from('patient-files').upload(path, f); if (error) throw error;
  await update('packages', pkgId, { checklist_path: path, checklist_name: f.name, checklist_by: by || null, checklist_at: new Date().toISOString() });
}
export function SurgeryModal({ patientId, rescheduleId, packageId, onClose }: { patientId?: string; rescheduleId?: string; packageId?: string; onClose: () => void }) {
  const { ref, me, role, toast, log, doc } = useApp(); const inv = useInvalidate();
  const [person, setPerson] = useState<Person | null>(null); const [orig, setOrig] = useState<Appointment | null>(null);
  const list = ref.services.filter(s => s.active && s.type === 'Surgery');
  const [sid, setSid] = useState(''); const s = ref.services.find(x => x.id === sid);
  const [docId, setDocId] = useState(''); const [hosp, setHosp] = useState(ref.hospitals.length === 1 ? ref.hospitals[0].id : '');
  const [later, setLater] = useState(false); const [disc, setDisc] = useState('');
  const [date, setDate] = useState(''); const [time, setTime] = useState(''); const [busy, setBusy] = useState(false);
  const [plan, setPlan] = useState<'deposit_rest' | 'deposit_half_rest' | 'full'>('deposit_rest'); const [dep, setDep] = useState(String(+(ref.settings.surgery_deposit ?? 5000) || 5000)); const [halfOn, setHalfOn] = useState('');
  const { data: team = [] } = useRows<any>('team_members', { filters: [['active', 'eq', true]], order: [['name']] });
  const [an, setAn] = useState(''); const [lab, setLab] = useState(''); const [asst, setAsst] = useState<string[]>([]); const [ck, setCk] = useState<File | null>(null);
  const tm = (r: string) => (team as any[]).filter(t => t.role === r);
  useEffect(() => { (async () => {
    if (rescheduleId) { const { data } = await supabase.from('appointments').select('*').eq('id', rescheduleId).single(); if (data) { setOrig(data); setDocId(data.doctor_id || ''); setHosp(data.hospital_id || ''); setSid(data.service_id || ''); const p = await loadPerson({ patientId: data.patient_id }); p && setPerson(p); } }
    else if (packageId) { const { data: k } = await supabase.from('packages').select('*').eq('id', packageId).single(); if (k) { setDocId(k.doctor_id || ''); setSid(k.service_id || ''); const p = await loadPerson({ patientId: k.patient_id }); p && setPerson(p); } }
    else if (patientId) { const p = await loadPerson({ patientId }); p && setPerson(p); }
  })(); }, []);
  const fixed = !!(rescheduleId || packageId);
  const docs = ref.doctors.filter(d => d.active && does(d, s));
  useEffect(() => { if (!fixed && docId && !docs.some(d => d.id === docId)) setDocId(''); if (!docId && docs.length === 1) setDocId(docs[0].id); }, [sid]);
  const d = docId ? doc(docId) : undefined;
  const ready = !!(person && (fixed || s) && docId);
  const free = useFree(ready && !later ? d : undefined, 'surgery', '', rescheduleId);
  async function save() {
    if (!person || person.kind !== 'patient') return toast('Choose a patient with a file', 'err');
    if (!rescheduleId && !s) return toast('Choose the surgery', 'err'); if (!docId) return toast('Choose the doctor', 'err');
    if (ref.hospitals.length && !hosp) return toast('Choose the hospital', 'err');
    if (!later && (!date || !time)) return toast('Pick the surgery day and time, or choose "Date not set yet"', 'err');
    setBusy(true);
    try {
      const hn = ref.hospitals.find(h => h.id === hosp)?.name;
      if (rescheduleId && orig) {
        const A = await insert<Appointment>('appointments', { id: newId('A'), date, time, doctor_id: docId, spec: orig.spec, patient_id: orig.patient_id, name: orig.name, phone: orig.phone, status: 'Booked', type: 'Surgery', room_id: null, package_id: orig.package_id, hospital_id: hosp || null, service_id: orig.service_id || null });
        await insert('appointment_events', { appointment_id: A.id, text: 'Booked (rescheduled)', by_name: me?.name });
        await update('appointments', rescheduleId, { status: 'Rescheduled' }); await insert('appointment_events', { appointment_id: rescheduleId, text: `Rescheduled to ${fdate(date)} ${time}`, by_name: me?.name });
        log('Rescheduled surgery', `${orig.name} · ${date} ${time}`); inv('appointments', 'appointment_events'); toast(`Surgery moved to ${fdate(date)} at ${time}`); onClose(); return;
      }
      if (packageId) {
        if (!date || !time) { setBusy(false); return toast('Pick the surgery day and time', 'err'); }
        const A = await insert<Appointment>('appointments', { id: newId('A'), date, time, doctor_id: docId, spec: s?.spec || null, patient_id: person.id, name: person.name, phone: person.phone, status: 'Booked', type: 'Surgery', room_id: null, package_id: packageId, hospital_id: hosp || null, service_id: s?.id || null });
        await insert('appointment_events', { appointment_id: A.id, text: `Surgery booked${hn ? ' at ' + hn : ''}`, by_name: me?.name });
        log('Booked surgery date', `${person.name} · ${date} ${time}`); inv('appointments', 'appointment_events'); toast(`Surgery booked on ${fdate(date)} at ${time}`); onClose(); openCreated({ kind: 'surgery', pkgId: packageId }); return;
      }
      const invRow = await insert<Invoice>('invoices', { id: 'INV-' + Date.now().toString(36).toUpperCase().slice(-6), patient_id: person.id, item: s!.name, doctor_id: docId, price: s!.price, discount: 0, discount_status: 'None', date: today() });
      await addDiscountRow(person.id, +disc, s!.name, me, role);
      const pk = await insert<any>('packages', { id: newId('PS'), patient_id: person.id, service_id: s!.id, type: 'Surgery', spec: s!.spec, doctor_id: docId, session_count: 1, price: s!.price, invoice_id: invRow.id, status: 'Active', approval: 'Pending', hospital_id: hosp || null, anaesthesia_id: an || null, lab_id: lab || null, assistant_ids: asst });
      if (ck) await uploadChecklist(pk.id, person.id, ck, me?.name);
      { // the payment plan: deposit now, then the rest (or half, then the rest on the surgery day)
        const net = Math.max(0, +s!.price - (+disc || 0)); const D = Math.min(net, Math.max(0, +dep || 0)); const opDay = !later && date ? date : addDays(today(), 30);
        const parts: [string, number][] = plan === 'full' ? [[today(), net]] : plan === 'deposit_rest' ? [[today(), D], [addDays(opDay, -1), net - D]] : [[today(), D], [halfOn || addDays(opDay, -7), Math.max(0, Math.round(net / 2) - D)], [opDay, net - Math.max(D, Math.round(net / 2))]];
        await update('packages', pk.id, { pay_plan: plan, deposit: plan === 'full' ? net : D }).catch(() => {});
        await insertMany('installments', parts.filter(([, a]) => a > 0).map(([due, amount], i) => ({ invoice_id: invRow.id, k: i + 1, due, amount, paid_part: 0 }))).catch(() => {});
      }
      if (!later) {
        const A = await insert<Appointment>('appointments', { id: newId('A'), date, time, doctor_id: docId, spec: s!.spec || null, patient_id: person.id, name: person.name, phone: person.phone, status: 'Booked', type: 'Surgery', room_id: null, package_id: pk.id, hospital_id: hosp || null, service_id: s!.id });
        await insert('appointment_events', { appointment_id: A.id, text: `Surgery booked${hn ? ' at ' + hn : ''}`, by_name: me?.name });
        await insert('wa_log', { to_name: person.name, template: 'Booking confirmation', status: 'Queued' });
      }
      log('Created surgery', `${person.name} · ${s!.name}${hn ? ' · ' + hn : ''}${later ? '' : ` · ${date} ${time}`}`); inv('invoices', 'packages', 'invoice_balances', 'installments', 'appointments', 'appointment_events', 'discounts', 'patient_accounts');
      toast(later ? `${s!.name} created for ${person.name}. Set the date when it's confirmed.` : `${s!.name} for ${person.name} on ${fdate(date)} at ${time}${hn ? ' · ' + hn : ''}`); onClose(); openCreated({ kind: 'surgery', pkgId: pk.id });
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  }
  return <Modal wide title={rescheduleId ? 'Reschedule surgery' : packageId ? 'Book surgery date' : 'Create surgery'} onClose={onClose}
    footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" disabled={busy || (!later && !time)} onClick={save}>{fixed ? (time ? `${rescheduleId ? 'Move to' : 'Book'} ${fdate(date)} · ${time}` : 'Pick a time') : later ? 'Create surgery' : time ? `Create · ${fdate(date)} ${time}` : 'Pick a time'}</button></>}>
    <Step n={1} t="Patient" done={person?.name}>{fixed ? <div className="bk-fixed">{person?.name}</div> : <PersonPicker value={person} onChange={setPerson} allowLeads={false} />}</Step>
    <Step n={2} t="Surgery" done={s?.name}>{fixed ? <div className="bk-fixed">{s?.name || orig?.type}</div> : <Chips value={sid} onChange={setSid} items={list.map(x => ({ id: x.id, name: x.name }))} empty="No surgeries in the price list. Add them in Settings." />}</Step>
    <Step n={3} t="Doctor" done={d?.name}><Chips value={docId} onChange={x => { setDocId(x); setTime(''); }} items={docs.map(x => ({ id: x.id, name: x.name }))} empty="Choose the surgery first" /></Step>
    <Step n={4} t="Hospital" done={ref.hospitals.find(h => h.id === hosp)?.name}><Chips value={hosp} onChange={setHosp} items={ref.hospitals.filter(h => h.active).map(h => ({ id: h.id, name: h.name, sub: h.address || undefined }))} empty="No hospitals yet. Add them in Settings › Hospitals." /></Step>
    <Step n={5} t="Day & time" done={later ? 'Not set yet' : time ? `${fdate(date)} · ${time}` : undefined}>
      {!fixed && <div className="perseg" style={{ marginBottom: 10 }}><button className={!later ? 'on' : ''} onClick={() => setLater(false)}>Pick the date</button><button className={later ? 'on' : ''} onClick={() => setLater(true)}>Date not set yet</button></div>}
      {later ? <div className="bk-empty">The surgery is saved without a date. Book the date from Surgeries › To schedule when the hospital confirms.</div> : !ready ? <div className="bk-empty">Choose the patient, surgery and doctor to see the doctor's surgery days</div> : <DayTime {...free} date={date} setDate={setDate} time={time} setTime={setTime} empty={`${d?.name} has no free surgery times in these dates. Use Later › or Pick any date. Set surgery days in Doctor schedules.`} />}
    </Step>
    {!fixed && <Step n={6} t="Surgery team" done={[team.find((t: any) => t.id === an)?.name, team.find((t: any) => t.id === lab)?.name, asst.length ? `${asst.length} assistant${asst.length > 1 ? 's' : ''}` : ''].filter(Boolean).join(' · ') || undefined}>
      <div className="grid2"><Field label="Anaesthesia doctor"><select value={an} onChange={e => setAn(e.target.value)}><option value="">— Not chosen yet —</option>{tm('Anaesthesia').map((t: any) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>
        <Field label="Lab doctor"><select value={lab} onChange={e => setLab(e.target.value)}><option value="">— Not chosen yet —</option>{tm('Lab doctor').map((t: any) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Field></div>
      <Field label="Assistants (choose one or more)"><div className="rq-pick" style={{ marginBottom: 0 }}>{[...tm('Assistant'), ...tm('Nurse')].map((t: any) => <label key={t.id} className={'rq-i' + (asst.includes(t.id) ? ' on' : '')}><input type="checkbox" checked={asst.includes(t.id)} onChange={() => setAsst(x => x.includes(t.id) ? x.filter(y => y !== t.id) : [...x, t.id])} />{t.name}{t.role === 'Nurse' ? ' · nurse' : ''}</label>)}{!tm('Assistant').length && !tm('Nurse').length && <span className="small muted">Add assistants in Settings › Surgery team.</span>}</div></Field>
    </Step>}
    {!fixed && <Step n={7} t="Pre-surgery checklist" done={ck?.name}><div className="fpick"><label className="btn" style={{ cursor: 'pointer' }}><Icon n="file" s={15} />{ck ? 'Change file' : 'Upload checklist (photo or PDF)'}<input type="file" accept="image/*,application/pdf" hidden onChange={e => setCk(e.target.files?.[0] || null)} /></label>{ck && <span className="fpick-f">{ck.name}<button type="button" aria-label="Remove" onClick={() => setCk(null)}>×</button></span>}</div>
      <p className="small muted" style={{ margin: '8px 2px 0' }}>Required before the surgery can be checked in or finished. You can upload it now or later from the surgery card.</p></Step>}
    {!fixed && <Step n={8} t="Discount"><div className="grid2"><Field label="Discount (EGP)" hint={role === 'admin' || role === 'subadmin' ? 'optional' : 'optional · counts after admin approval'}><input type="number" min={0} value={disc} onChange={e => setDisc(e.target.value)} placeholder="0" /></Field></div>
      <p className="small muted" style={{ margin: '8px 2px 0' }}>The price comes from the price list and goes on the patient's account.</p></Step>}
    {!fixed && <Step n={9} t="Payment plan" done={plan === 'full' ? 'Paid in one go' : `Deposit ${(+dep || 0).toLocaleString('en-US')} EGP`}>
      <div className="payplan">{([['deposit_rest', 'Deposit, then the rest', 'Deposit now, the rest before the surgery'], ['deposit_half_rest', 'Deposit, half, then the rest', 'Deposit now, up to half before the surgery, the rest on the surgery day'], ['full', 'All at once', 'The full price now']] as const).map(([k, l, h]) => <button key={k} type="button" className={plan === k ? 'on' : ''} onClick={() => setPlan(k)}><b>{l}</b><span>{h}</span></button>)}</div>
      {plan !== 'full' && <div className="grid2" style={{ marginTop: 10 }}><Field label="Deposit (EGP)"><input type="number" min={0} value={dep} onChange={e => setDep(e.target.value)} /></Field>{plan === 'deposit_half_rest' && <Field label="Half to be paid by" hint="optional · default a week before the surgery"><input type="date" value={halfOn} onChange={e => setHalfOn(e.target.value)} /></Field>}</div>}
      {s && (() => { const net = Math.max(0, +s.price - (+disc || 0)); const D = Math.min(net, +dep || 0); const half = Math.round(net / 2); return <table className="pp-tbl"><tbody>
        {plan === 'full' ? <tr><td>Now</td><td className="num"><b>{net.toLocaleString('en-US')} EGP</b></td></tr> : <><tr><td>Deposit · now</td><td className="num"><b>{D.toLocaleString('en-US')} EGP</b></td></tr>
          {plan === 'deposit_half_rest' && <tr><td>Up to half · before the surgery</td><td className="num">{Math.max(0, half - D).toLocaleString('en-US')} EGP</td></tr>}
          <tr><td>{plan === 'deposit_half_rest' ? 'The rest · on the surgery day' : 'The rest · before the surgery'}</td><td className="num">{(net - (plan === 'deposit_half_rest' ? Math.max(D, half) : D)).toLocaleString('en-US')} EGP</td></tr></>}
        <tr className="ci-tot"><td>Total</td><td className="num"><b>{net.toLocaleString('en-US')} EGP</b></td></tr></tbody></table>; })()}
    </Step>}
  </Modal>;
}

/** Shown when a page asks to "add a service" without saying which kind. */
export function ChooseService({ patientId, onClose }: { patientId?: string; onClose: () => void }) {
  const [k, setK] = useState<'' | 'create' | 'book' | 'surgery'>(''); const [bp, setBp] = useState<{ id: string; pid: string } | null>(null);
  if (bp) return <BookFlowModal o={{ kind: 'session', patientId: bp.pid, packageId: bp.id }} onClose={onClose} />;
  if (k === 'create') return <CreateSessionsModal patientId={patientId} onClose={onClose} onBook={(id, pid) => setBp({ id, pid })} />;
  if (k === 'book') return <BookFlowModal o={{ kind: 'session', patientId }} onClose={onClose} />;
  if (k === 'surgery') return <SurgeryModal patientId={patientId} onClose={onClose} />;
  return <Modal title="Add a service" onClose={onClose}>
    <div className="bk-choose">
      <button onClick={() => setK('create')}><Icon n="plus" s={20} /><b>Create sessions</b><span>e.g. 5 laser sessions for the patient (no time yet)</span></button>
      <button onClick={() => setK('book')}><Icon n="calendar" s={20} /><b>Book a session</b><span>Book one of the sessions already created</span></button>
      <button onClick={() => setK('surgery')}><Icon n="pin" s={20} /><b>Create surgery</b><span>Doctor, hospital and date</span></button>
    </div>
  </Modal>;
}
export const sessionsLeft = (p: Pkg, appts: Appointment[]) => p.session_count - appts.filter(a => a.package_id === p.id && !DEAD.includes(a.status)).length;
