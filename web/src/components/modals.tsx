import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckInModal } from './journey';
import { checklistMissing } from './surgery';
import { openCreated } from '../lib/open';
import { normPhone } from '../lib/intake';
import { stepTo } from '../lib/journey';
import { supabase } from '../lib/supabase';
import { useApp } from '../lib/app';
import { fetchRows, insert, insertMany, newId, update, useInvalidate } from '../lib/db';
import { freeTimes, KINDS, kindOfType, schedFor, PAT_STAGES } from '../lib/clinic';
import { addDays, fdate, hm, money, nf, today } from '../lib/format';
import type { Appointment, Invoice, Patient } from '../lib/types';
import { ApptPill, Avatar, Field, Icon, Modal } from './ui';
import { BookFlowModal, ChooseService, CreateSessionsModal, SurgeryModal } from './booking';

const nowIso = () => new Date().toISOString();

/* ---------- patient / lead picker ---------- */
export interface Person { kind: 'patient' | 'lead'; id: string; name: string; phone: string; sub: string }
export function PersonPicker({ value, onChange, allowLeads = true, onNew }: { value: Person | null; onChange: (p: Person | null) => void; allowLeads?: boolean; onNew?: (q: string) => void }) {
  const [q, setQ] = useState(''); const [res, setRes] = useState<Person[]>([]);
  useEffect(() => {
    if (value) return;
    const t = setTimeout(async () => {
      const like = `%${q.trim()}%`; const out: Person[] = [];
      let pq = supabase.from('patients').select('id,name,phone,file_no').order('created_at', { ascending: false }).limit(q ? 6 : 4);
      if (q.trim()) pq = pq.or(`name.ilike.${like},phone.ilike.${like},file_no.ilike.${like}`);
      const { data: ps } = await pq; (ps || []).forEach(p => out.push({ kind: 'patient', id: p.id, name: p.name, phone: p.phone, sub: `File ${p.file_no || '—'} · ${p.phone}` }));
      if (allowLeads && q.trim()) { const { data: ls } = await supabase.from('leads').select('id,name,phone,status').is('patient_id', null).or(`name.ilike.${like},phone.ilike.${like}`).limit(4); (ls || []).forEach(l => out.push({ kind: 'lead', id: l.id, name: l.name, phone: l.phone, sub: `Lead · ${l.status} · ${l.phone}` })); }
      setRes(out);
    }, 200); return () => clearTimeout(t);
  }, [q, value]);
  if (value) return <div className="as-pt"><Avatar name={value.name} size={40} /><div style={{ flex: 1, minWidth: 0 }}><b>{value.name}</b> {value.kind === 'lead' && <span className="pill p-info">Lead</span>}<div className="small muted">{value.sub}</div></div><button className="lnk" onClick={() => onChange(null)}>Change</button></div>;
  return <div>
    <div className="ppick"><label className="ppick-s"><Icon n="search" s={18} /><input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder={allowLeads ? 'Search patient or lead by name, mobile or file number' : 'Search patient by name, mobile or file number'} autoFocus />{q && <button type="button" className="ppick-x" aria-label="Clear" onClick={() => setQ('')}>×</button>}</label>{onNew && <button className="btn" onClick={() => onNew(q)}><Icon n="plus" />New patient</button>}</div>
    {!q && res.length > 0 && <div className="ppick-h">Recent patients</div>}
    <div className="ppick-list">{res.map(r => <button key={r.kind + r.id} className="pkrow" onClick={() => onChange(r)}><Avatar name={r.name} size={32} /><div><b>{r.name}</b><span>{r.sub}</span></div>{r.kind === 'lead' && <span className="pill p-info">Lead</span>}<em className="pk-go">›</em></button>)}{!res.length && q && <div className="ppick-none">No patient matches “{q}”.{onNew && <> <button className="lnk" onClick={() => onNew(q)}>Create a new file</button></>}</div>}</div>
  </div>;
}

/* ---------- booking ---------- */
export interface BookOpts { patientId?: string; leadId?: string; docId?: string; date?: string; time?: string; type?: string; room?: string; packageId?: string; rescheduleId?: string; spec?: string }
export function BookModal({ o, onClose, onBooked }: { o: BookOpts; onClose: () => void; onBooked?: () => void }) {
  if (o.type === 'Surgery') return <SurgeryModal patientId={o.patientId} rescheduleId={o.rescheduleId} packageId={o.packageId} onClose={onClose} />;
  const kind = o.type === 'Session' || o.type === 'InBody' || o.packageId ? 'session' : 'appt';
  return <BookFlowModal o={{ kind, patientId: o.patientId, leadId: o.leadId, docId: o.docId, date: o.date, time: o.time, room: o.room, packageId: o.packageId, rescheduleId: o.rescheduleId, wantType: o.type }} onClose={onClose} onBooked={onBooked} />;
}

/* ---------- appointment details & status ---------- */
export function ApptModal({ id, onClose }: { id: string; onClose: () => void }) {
  const { me, doc, room, ref, toast, log } = useApp(); const inv = useInvalidate();
  const [a, setA] = useState<Appointment | null>(null); const [ev, setEv] = useState<any[]>([]); const [resched, setResched] = useState(false); const [rm, setRm] = useState('');
  const [cx, setCx] = useState<string | null>(null); const [ck, setCk] = useState(false);
  const load = async () => { const { data } = await supabase.from('appointments').select('*').eq('id', id).single(); setA(data); setRm(data?.room_id || ''); setEv(await fetchRows('appointment_events', { filters: [['appointment_id', 'eq', id]], order: [['t', false]] })); };
  useEffect(() => { load(); }, [id]);
  if (resched && a) return <BookModal o={{ patientId: a.patient_id || undefined, leadId: a.lead_id || undefined, docId: a.doctor_id || undefined, type: a.type, rescheduleId: a.id, spec: a.spec || undefined, packageId: a.package_id || undefined }} onClose={() => { setResched(false); onClose(); }} />;
  if (!a) return null;
  if (ck) return <CheckInModal a={a} onClose={() => { setCk(false); load(); }} />;
  const setStatus = async (status: string, text: string, extra: any = {}) => {
    if (['Arrived', 'With doctor', 'Done'].includes(status) && await checklistMissing(a)) return toast('Upload the pre-surgery checklist first (Surgeries › open the surgery)', 'err');
    try { await update('appointments', a.id, { status, ...extra }); await insert('appointment_events', { appointment_id: a.id, text, by_name: me?.name }); log(text, a.name); inv('appointments', 'appointment_events'); toast(`${a.name}: ${text}`); await load(); } catch (e: any) { toast(e.message, 'err'); }
  };
  const st = a.status;
  return <Modal title={a.name} onClose={onClose} footer={<>
    {['Booked', 'Confirmed'].includes(st) && <><button className="btn" onClick={() => setCx('')}>Cancel visit</button><button className="btn" onClick={() => setResched(true)}>Reschedule</button></>}
    {st === 'Booked' && <button className="btn" onClick={() => setStatus('Confirmed', 'Confirmed by patient')}>Confirm</button>}
    {['Booked', 'Confirmed'].includes(st) && a.date <= today() && <button className="btn" onClick={() => setStatus('No-show', 'Marked no-show')}>No-show</button>}
    {['Booked', 'Confirmed'].includes(st) && a.date === today() && <button className="btn pri" onClick={() => setCk(true)}>Check in</button>}
    {st === 'Arrived' && <button className="btn pri" onClick={async () => { await setStatus('With doctor', 'Sent in to doctor', { room_id: rm || a.room_id }); await stepTo(a, 'doctor', 'In', me?.name); }}>Send in</button>}
    {st === 'With doctor' && <button className="btn pri" onClick={async () => { await setStatus('Done', 'Visit finished'); await stepTo(a, 'doctor', 'Done', me?.name); }}>Finish visit</button>}
  </>}>
    <div className="kvr"><span>When</span><b>{fdate(a.date)} {a.date.slice(0, 4)} · {hm(a.time)}</b></div>
    <div className="kvr"><span>Type</span><b>{a.type}</b></div>
    <div className="kvr"><span>Doctor</span><b>{doc(a.doctor_id).name}</b></div>
    <div className="kvr"><span>Room</span><b>{room(a.room_id)?.name || '—'}</b></div>
    <div className="kvr"><span>Status</span><b><ApptPill s={st} /></b></div>
    {st === 'Cancelled' && (a as any).cancel_reason && <div className="kvr"><span>Cancel reason</span><b>{(a as any).cancel_reason}</b></div>}
    {cx !== null && <div className="cxbox"><Field label="Why is this visit cancelled? (required)"><textarea rows={2} autoFocus value={cx} onChange={e => setCx(e.target.value)} placeholder="e.g. Patient travelling, will call back next week" /></Field>
      <div className="row" style={{ gap: 8, justifyContent: 'flex-end' }}><button className="btn" onClick={() => setCx(null)}>Keep the visit</button><button className="btn danger" disabled={!cx.trim()} onClick={async () => { await setStatus('Cancelled', 'Cancelled · ' + cx.trim(), { cancel_reason: cx.trim(), cancelled_by: me?.name, cancelled_at: new Date().toISOString() }); setCx(null); }}>Cancel visit</button></div></div>}
    {st === 'Arrived' && <Field label="Send to room"><select value={rm} onChange={e => setRm(e.target.value)}><option value="">Choose room</option>{ref.rooms.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></Field>}
    {a.patient_id && <p><Link className="lnk" to={`/patients/${a.patient_id}`} onClick={onClose}>Open patient file →</Link></p>}
    <h3 style={{ fontSize: 13, margin: '14px 0 6px' }}>History</h3>
    {ev.map(e => <div key={e.id} className="small" style={{ padding: '4px 0', borderTop: '1px solid var(--line)' }}><b>{e.text}</b> <span className="muted">· {e.by_name} · {new Date(e.t).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</span></div>)}
  </Modal>;
}

/* ---------- new patient ---------- */
export function NewPatientModal({ initial = '', onClose, onCreated, leadId, formId }: { initial?: string; onClose: () => void; onCreated?: (p: Patient) => void; leadId?: string; formId?: string }) {
  const { ref, me, toast, log } = useApp(); const inv = useInvalidate();
  const ph = /^[\d+ ]{6,}$/.test(initial);
  const [f, setF] = useState<any>({ name: ph ? '' : initial, phone: ph ? initial : '', gender: 'Female', dob: '', national_id: '', address: '', source: '', doctor_id: '', stage: '', height: '', weight: '', blood: '', allergies: 'None', chronic: 'None' });
  const [forms, setForms] = useState<any[]>([]); const [busy, setBusy] = useState(false);
  const set = (k: string, v: any) => setF((x: any) => ({ ...x, [k]: v }));
  useEffect(() => { (async () => {
    const fs = await fetchRows('form_submissions', { filters: [['status', 'in', ['new', 'reviewed']]], order: [['at', false]], limit: 6 });
    if (formId && !fs.some((x: any) => x.id === formId)) fs.unshift(...await fetchRows('form_submissions', { filters: [['id', 'eq', formId]] }));
    setForms(fs);
    if (leadId) { const { data } = await supabase.from('leads').select('*').eq('id', leadId).single(); if (data) setF((x: any) => ({ ...x, name: data.name, phone: data.phone, source: data.source || '' })); }
  })(); }, []);
  useEffect(() => { if (formId && forms.length) { const fm = forms.find(x => x.id === formId); if (fm) useForm(fm); } }, [forms]);
  function useForm(fm: any) { const d = fm.data; setF((x: any) => ({ ...x, _form: fm.id, name: d.name || x.name, phone: d.phone || x.phone, gender: d.gender || x.gender, dob: d.dob || '', national_id: d.nationalId || '', address: d.address || '', height: d.height || '', weight: d.weight || '', blood: d.blood || '', allergies: d.allergies || 'None', chronic: d.chronicYN === 'Yes' ? d.chronic : 'None', source: (d.heard || []).join(', ') || x.source, intake: d })); }
  async function save() {
    if (!f.name.trim() || !f.phone.trim()) return toast('Name and mobile are required', 'err');
    const ph = normPhone('+20', f.phone); if (!ph) return toast('Enter a valid mobile: 01xxxxxxxxx for Egypt, or +<country code><number>', 'err'); f.phone = ph;
    if (!f.source.trim()) return toast('Where did the patient hear about us?', 'err');
    if (!f.stage) return toast('Choose the patient\'s stage', 'err');
    if (!f.doctor_id) return toast('Choose the doctor', 'err');
    setBusy(true);
    try {
      const { data: dup } = await supabase.from('patients').select('id,name').eq('phone', f.phone.trim()).maybeSingle();
      if (dup) { toast(`A file already exists for this number: ${dup.name}`, 'err'); setBusy(false); return; }
      const { count } = await supabase.from('patients').select('id', { count: 'exact', head: true });
      const fileNo = `${today().slice(0, 4)}-${String((count || 0) + 1001).slice(-4)}`;
      const p = await insert<Patient>('patients', { id: newId('P'), file_no: fileNo, name: f.name.trim(), phone: f.phone.trim(), gender: f.gender, dob: f.dob || null, national_id: f.national_id || null, address: f.address || null, source: f.source, doctor_id: f.doctor_id || null, stage: f.stage, lead_id: leadId || null, medical: { height: f.height, blood: f.blood, allergies: f.allergies, chronic: f.chronic }, intake: { ...(f.intake || {}), name: f.name, phone: f.phone }, questionnaire: {} });
      if (f.weight) await insert('inbody', { id: newId('IB'), patient_id: p.id, date: today(), weight: +f.weight, data: {}, note: 'First visit' });
      if (f._form) await update('form_submissions', f._form, { status: 'used', patient_id: p.id, reviewed_by: me?.id || null, reviewed_at: new Date().toISOString() });
      if (leadId) { await update('leads', leadId, { patient_id: p.id, status: 'Attended' }); await insert('lead_events', { lead_id: leadId, type: 'status', text: `Patient file ${fileNo} opened`, by_name: me?.name }); }
      log('Created patient file', `${p.name} · ${fileNo}`); inv('patients', 'leads', 'form_submissions');
      toast(`File ${fileNo} created for ${p.name}`); if (onCreated) onCreated(p); else { onClose(); openCreated({ kind: 'patient', id: p.id }); }
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  }
  return <Modal wide title="New patient file" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" disabled={busy} onClick={save}>Create file</button></>}>
    {forms.length > 0 && <div className="card" style={{ padding: 12, marginBottom: 12, background: '#f6f7ff' }}><b className="small">Forms filled by patients</b><div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>{forms.map(fm => <button key={fm.id} className={'chipf ' + (f._form === fm.id ? 'on' : '')} onClick={() => useForm(fm)}>{fm.data.name} · {fm.data.phone}</button>)}</div></div>}
    <div className="grid2">
      <Field label="Full name"><input value={f.name} onChange={e => set('name', e.target.value)} /></Field>
      <Field label="Mobile"><input value={f.phone} onChange={e => set('phone', e.target.value)} placeholder="01012345678" /></Field>
      <Field label="Gender"><select value={f.gender} onChange={e => set('gender', e.target.value)}><option>Female</option><option>Male</option></select></Field>
      <Field label="Date of birth"><input type="date" value={f.dob} onChange={e => set('dob', e.target.value)} /></Field>
      <Field label="National ID"><input value={f.national_id} onChange={e => set('national_id', e.target.value)} /></Field>
      <Field label="Address"><input value={f.address} onChange={e => set('address', e.target.value)} /></Field>
      <Field label="Heard about us from"><input value={f.source} onChange={e => set('source', e.target.value)} placeholder="Facebook, friend, Google…" /></Field>
      <Field label="Stage *"><select value={f.stage} onChange={e => set('stage', e.target.value)} aria-invalid={!f.stage || undefined}><option value="">Choose stage…</option>{PAT_STAGES.map(x => <option key={x}>{x}</option>)}</select></Field>
      <Field label="Doctor *"><select value={f.doctor_id} onChange={e => set('doctor_id', e.target.value)}><option value="">Choose doctor…</option>{ref.doctors.filter(d => d.active).map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></Field>
      <Field label="Height (cm)"><input type="number" value={f.height} onChange={e => set('height', e.target.value)} /></Field>
      <Field label="Weight (kg)"><input type="number" value={f.weight} onChange={e => set('weight', e.target.value)} /></Field>
      <Field label="Blood group"><input value={f.blood} onChange={e => set('blood', e.target.value)} /></Field>
      <Field label="Allergies"><input value={f.allergies} onChange={e => set('allergies', e.target.value)} /></Field>
      <Field label="Chronic diseases"><input value={f.chronic} onChange={e => set('chronic', e.target.value)} /></Field>
    </div>
  </Modal>;
}

/* ---------- collect payment ---------- */
export { PayModal } from './money';

/* ---------- add session package or surgery ---------- */
export function AddServiceModal({ patientId, type, onClose }: { patientId?: string; type?: string; onClose: () => void }) {
  if (type === 'Surgery') return <SurgeryModal patientId={patientId} onClose={onClose} />;
  if (type === 'Session') return <CreateSessionsModal patientId={patientId} onClose={onClose} />;
  return <ChooseService patientId={patientId} onClose={onClose} />;
}
export const kindLabel = (k: string) => KINDS.find(x => x[0] === k)?.[1] || k;
export { nowIso };
