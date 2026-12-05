import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useApp } from '../lib/app';
import { fetchRows, insert, insertMany, newId, update, useInvalidate } from '../lib/db';
import { freeTimes, KINDS, kindOfType, schedFor } from '../lib/clinic';
import { addDays, fdate, hm, money, nf, today } from '../lib/format';
import type { Appointment, Invoice, Patient } from '../lib/types';
import { ApptPill, Avatar, Field, Icon, Modal } from './ui';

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
    <div className="row" style={{ gap: 8 }}><input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Search name, phone or file number" autoFocus />{onNew && <button className="btn" onClick={() => onNew(q)}><Icon n="plus" />New patient</button>}</div>
    <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 4 }}>{res.map(r => <button key={r.kind + r.id} className="pkrow" onClick={() => onChange(r)}><Avatar name={r.name} size={30} /><div><b>{r.name}</b><span>{r.sub}</span></div></button>)}{!res.length && q && <div className="small muted">No match.</div>}</div>
  </div>;
}

/* ---------- booking ---------- */
export interface BookOpts { patientId?: string; leadId?: string; docId?: string; date?: string; time?: string; type?: string; room?: string; packageId?: string; rescheduleId?: string; spec?: string }
export function BookModal({ o, onClose }: { o: BookOpts; onClose: () => void }) {
  const { ref, me, toast, log, doc } = useApp(); const inv = useInvalidate();
  const [person, setPerson] = useState<Person | null>(null);
  const [type, setType] = useState(o.type || 'Consultation');
  const [docId, setDocId] = useState(o.docId || ref.doctors[0]?.id || '');
  const [spec, setSpec] = useState(o.spec || ref.doctors.find(d => d.id === (o.docId || ref.doctors[0]?.id))?.specs[0] || '');
  const [date, setDate] = useState(o.date || today()); const [time, setTime] = useState(o.time || '');
  const [room, setRoom] = useState(o.room || ''); const [busy, setBusy] = useState(false);
  const [appts, setAppts] = useState<Appointment[]>([]); const [blocks, setBlocks] = useState<any[]>([]);
  const [showNew, setShowNew] = useState<string | null>(null);
  useEffect(() => { (async () => {
    if (o.patientId) { const { data } = await supabase.from('patients').select('id,name,phone,file_no').eq('id', o.patientId).single(); if (data) setPerson({ kind: 'patient', id: data.id, name: data.name, phone: data.phone, sub: `File ${data.file_no || '—'}` }); }
    else if (o.leadId) { const { data } = await supabase.from('leads').select('id,name,phone,status').eq('id', o.leadId).single(); if (data) setPerson({ kind: 'lead', id: data.id, name: data.name, phone: data.phone, sub: `Lead · ${data.status}` }); }
  })(); }, []);
  useEffect(() => { (async () => { setAppts(await fetchRows('appointments', { filters: [['doctor_id', 'eq', docId], ['date', 'eq', date]] })); setBlocks(await fetchRows('doctor_blocks', { filters: [['doctor_id', 'eq', docId], ['date', 'eq', date]] })); })(); }, [docId, date]);
  const d = doc(docId), slot = ref.specs.find(s => s.id === spec)?.slot_minutes || 30;
  const times = useMemo(() => freeTimes(d, date, appts, blocks, kindOfType(type), o.rescheduleId), [d, date, appts, blocks, type]); void slot;
  const docs = ref.doctors.filter(x => !spec || x.specs.includes(spec));
  async function save() {
    if (!person) return toast('Choose the patient first', 'err');
    if (!docId || !time) return toast('Pick a doctor and a free time', 'err');
    setBusy(true);
    try {
      const A = await insert<Appointment>('appointments', { id: newId('A'), date, time, doctor_id: docId, spec: spec || null, patient_id: person.kind === 'patient' ? person.id : null, lead_id: person.kind === 'lead' ? person.id : null, name: person.name, phone: person.phone, status: 'Booked', type, room_id: room || null, package_id: o.packageId || null });
      await insert('appointment_events', { appointment_id: A.id, text: o.rescheduleId ? 'Booked (rescheduled)' : 'Booked', by_name: me?.name });
      if (o.rescheduleId) { await update('appointments', o.rescheduleId, { status: 'Rescheduled' }); await insert('appointment_events', { appointment_id: o.rescheduleId, text: `Rescheduled to ${fdate(date)} ${time}`, by_name: me?.name }); }
      if (person.kind === 'lead') { await update('leads', person.id, { status: 'Booked' }); await insert('lead_events', { lead_id: person.id, type: 'booking', text: `Appointment booked: ${fdate(date)} ${time} with ${d.name}`, by_name: me?.name }); }
      await insert('wa_log', { to_name: person.name, template: 'Booking confirmation', status: 'Queued' });
      log(o.rescheduleId ? 'Rescheduled appointment' : 'Booked appointment', `${person.name} · ${date} ${time}`);
      inv('appointments', 'leads', 'appointment_events');
      toast(`${person.name} booked with ${d.name} on ${fdate(date)} at ${time}`); onClose();
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  }
  if (showNew !== null) return <NewPatientModal initial={showNew} onClose={() => setShowNew(null)} onCreated={p => { setPerson({ kind: 'patient', id: p.id, name: p.name, phone: p.phone, sub: `File ${p.file_no}` }); setShowNew(null); }} />;
  return <Modal wide title={o.rescheduleId ? 'Reschedule appointment' : 'Book ' + (type === 'Surgery' ? 'surgery' : type === 'Session' ? 'session' : 'appointment')} onClose={onClose}
    footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" disabled={busy} onClick={save}>{o.rescheduleId ? 'Confirm new time' : 'Book'}</button></>}>
    <div className="as-step"><span>1</span>Patient</div>
    <PersonPicker value={person} onChange={setPerson} onNew={q => setShowNew(q)} />
    <div className="as-step"><span>2</span>Visit</div>
    <div className="grid2">
      <Field label="Visit type"><select value={type} onChange={e => setType(e.target.value)}>{['Consultation', 'Follow-up', 'Session', 'InBody', 'Surgery'].map(t => <option key={t}>{t}</option>)}</select></Field>
      <Field label="Specialty"><select value={spec} onChange={e => { setSpec(e.target.value); setTime(''); }}>{ref.specs.map(s => <option key={s.id} value={s.id}>{s.name} · {s.slot_minutes} min</option>)}</select></Field>
      <Field label="Doctor"><select value={docId} onChange={e => { setDocId(e.target.value); setTime(''); }}>{docs.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
      <Field label="Date"><input type="date" min={today()} value={date} onChange={e => { setDate(e.target.value); setTime(''); }} /></Field>
      <Field label="Room"><select value={room} onChange={e => setRoom(e.target.value)}><option value="">Doctor's usual room</option>{ref.rooms.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></Field>
    </div>
    <div className="as-step"><span>3</span>Time <em className="bkinfo">{times.length ? `${d.name} · ${times.filter(t => t.free).length} free` : `${d.name} doesn't work on ${fdate(date)}`}</em></div>
    <div className="slots">{times.map(t => <button key={t.time} disabled={!t.free} className={time === t.time ? 'on' : ''} onClick={() => setTime(t.time)}>{t.time}</button>)}</div>
  </Modal>;
}

/* ---------- appointment details & status ---------- */
export function ApptModal({ id, onClose }: { id: string; onClose: () => void }) {
  const { me, doc, room, ref, toast, log } = useApp(); const inv = useInvalidate();
  const [a, setA] = useState<Appointment | null>(null); const [ev, setEv] = useState<any[]>([]); const [resched, setResched] = useState(false); const [rm, setRm] = useState('');
  const load = async () => { const { data } = await supabase.from('appointments').select('*').eq('id', id).single(); setA(data); setRm(data?.room_id || ''); setEv(await fetchRows('appointment_events', { filters: [['appointment_id', 'eq', id]], order: [['t', false]] })); };
  useEffect(() => { load(); }, [id]);
  if (resched && a) return <BookModal o={{ patientId: a.patient_id || undefined, leadId: a.lead_id || undefined, docId: a.doctor_id || undefined, type: a.type, rescheduleId: a.id, spec: a.spec || undefined, packageId: a.package_id || undefined }} onClose={() => { setResched(false); onClose(); }} />;
  if (!a) return null;
  const setStatus = async (status: string, text: string, extra: any = {}) => {
    try { await update('appointments', a.id, { status, ...extra }); await insert('appointment_events', { appointment_id: a.id, text, by_name: me?.name }); log(text, a.name); inv('appointments', 'appointment_events'); toast(`${a.name}: ${text}`); await load(); } catch (e: any) { toast(e.message, 'err'); }
  };
  const st = a.status;
  return <Modal title={a.name} onClose={onClose} footer={<>
    {['Booked', 'Confirmed'].includes(st) && <><button className="btn" onClick={() => setStatus('Cancelled', 'Cancelled')}>Cancel visit</button><button className="btn" onClick={() => setResched(true)}>Reschedule</button></>}
    {st === 'Booked' && <button className="btn" onClick={() => setStatus('Confirmed', 'Confirmed by patient')}>Confirm</button>}
    {['Booked', 'Confirmed'].includes(st) && a.date <= today() && <button className="btn" onClick={() => setStatus('No-show', 'Marked no-show')}>No-show</button>}
    {['Booked', 'Confirmed'].includes(st) && a.date === today() && <button className="btn pri" onClick={() => setStatus('Arrived', 'Checked in')}>Check in</button>}
    {st === 'Arrived' && <button className="btn pri" onClick={() => setStatus('With doctor', 'Sent in to doctor', { room_id: rm || a.room_id })}>Send in</button>}
    {st === 'With doctor' && <button className="btn pri" onClick={() => setStatus('Done', 'Visit finished')}>Finish visit</button>}
  </>}>
    <div className="kvr"><span>When</span><b>{fdate(a.date)} {a.date.slice(0, 4)} · {hm(a.time)}</b></div>
    <div className="kvr"><span>Type</span><b>{a.type}</b></div>
    <div className="kvr"><span>Doctor</span><b>{doc(a.doctor_id).name}</b></div>
    <div className="kvr"><span>Room</span><b>{room(a.room_id)?.name || '—'}</b></div>
    <div className="kvr"><span>Status</span><b><ApptPill s={st} /></b></div>
    {st === 'Arrived' && <Field label="Send to room"><select value={rm} onChange={e => setRm(e.target.value)}><option value="">Choose room</option>{ref.rooms.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select></Field>}
    {a.patient_id && <p><a className="lnk" href={`/patients/${a.patient_id}`}>Open patient file →</a></p>}
    <h3 style={{ fontSize: 13, margin: '14px 0 6px' }}>History</h3>
    {ev.map(e => <div key={e.id} className="small" style={{ padding: '4px 0', borderTop: '1px solid var(--line)' }}><b>{e.text}</b> <span className="muted">· {e.by_name} · {new Date(e.t).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</span></div>)}
  </Modal>;
}

/* ---------- new patient ---------- */
export function NewPatientModal({ initial = '', onClose, onCreated, leadId, formId }: { initial?: string; onClose: () => void; onCreated?: (p: Patient) => void; leadId?: string; formId?: string }) {
  const { ref, me, toast, log } = useApp(); const inv = useInvalidate();
  const ph = /^[\d+ ]{6,}$/.test(initial);
  const [f, setF] = useState<any>({ name: ph ? '' : initial, phone: ph ? initial : '', gender: 'Female', dob: '', national_id: '', address: '', source: '', doctor_id: ref.doctors[0]?.id || '', height: '', weight: '', blood: '', allergies: 'None', chronic: 'None' });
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
    if (!/^01[0125]\d{8}$/.test(f.phone.replace(/\s/g, ''))) return toast('Enter an Egyptian mobile number, e.g. 01012345678', 'err');
    if (!f.source.trim()) return toast('Where did the patient hear about us?', 'err');
    setBusy(true);
    try {
      const { data: dup } = await supabase.from('patients').select('id,name').eq('phone', f.phone.trim()).maybeSingle();
      if (dup) { toast(`A file already exists for this number: ${dup.name}`, 'err'); setBusy(false); return; }
      const { count } = await supabase.from('patients').select('id', { count: 'exact', head: true });
      const fileNo = `${today().slice(0, 4)}-${String((count || 0) + 1001).slice(-4)}`;
      const p = await insert<Patient>('patients', { id: newId('P'), file_no: fileNo, name: f.name.trim(), phone: f.phone.trim(), gender: f.gender, dob: f.dob || null, national_id: f.national_id || null, address: f.address || null, source: f.source, doctor_id: f.doctor_id || null, lead_id: leadId || null, medical: { height: f.height, blood: f.blood, allergies: f.allergies, chronic: f.chronic }, intake: { ...(f.intake || {}), name: f.name, phone: f.phone }, questionnaire: {} });
      if (f.weight) await insert('inbody', { id: newId('IB'), patient_id: p.id, date: today(), weight: +f.weight, data: {}, note: 'First visit' });
      if (f._form) await update('form_submissions', f._form, { status: 'used', patient_id: p.id, reviewed_by: me?.id || null, reviewed_at: new Date().toISOString() });
      if (leadId) { await update('leads', leadId, { patient_id: p.id, status: 'Attended' }); await insert('lead_events', { lead_id: leadId, type: 'status', text: `Patient file ${fileNo} opened`, by_name: me?.name }); }
      log('Created patient file', `${p.name} · ${fileNo}`); inv('patients', 'leads', 'form_submissions');
      toast(`File ${fileNo} created for ${p.name}`); onCreated ? onCreated(p) : onClose();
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
      <Field label="Doctor"><select value={f.doctor_id} onChange={e => set('doctor_id', e.target.value)}>{ref.doctors.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></Field>
      <Field label="Height (cm)"><input type="number" value={f.height} onChange={e => set('height', e.target.value)} /></Field>
      <Field label="Weight (kg)"><input type="number" value={f.weight} onChange={e => set('weight', e.target.value)} /></Field>
      <Field label="Blood group"><input value={f.blood} onChange={e => set('blood', e.target.value)} /></Field>
      <Field label="Allergies"><input value={f.allergies} onChange={e => set('allergies', e.target.value)} /></Field>
      <Field label="Chronic diseases"><input value={f.chronic} onChange={e => set('chronic', e.target.value)} /></Field>
    </div>
  </Modal>;
}

/* ---------- collect payment ---------- */
export function PayModal({ patientId, invoiceId, onClose }: { patientId?: string; invoiceId?: string; onClose: () => void }) {
  const { ref, me, toast, log } = useApp(); const inv = useInvalidate();
  const [invs, setInvs] = useState<(Invoice & { balance: number })[]>([]); const [sel, setSel] = useState(invoiceId || '');
  const [amount, setAmount] = useState(''); const [method, setMethod] = useState(ref.methods.find(m => m.enabled)?.name || 'Cash'); const [bank, setBank] = useState(''); const [refNo, setRefNo] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => { (async () => {
    let pid = patientId;
    if (!pid && invoiceId) { const { data } = await supabase.from('invoices').select('patient_id').eq('id', invoiceId).single(); pid = data?.patient_id; }
    const rows = await fetchRows<any>('invoice_balances', { filters: [['patient_id', 'eq', pid]], order: [['date', false]] });
    const open = rows.filter(r => +r.balance > 0); setInvs(open);
    const s = invoiceId || open[0]?.id || ''; setSel(s); const b = open.find(r => r.id === s); if (b) setAmount(String(b.balance));
  })(); }, []);
  const cur = invs.find(i => i.id === sel);
  async function save() {
    const amt = +amount; if (!cur) return toast('Nothing to pay', 'err'); if (!(amt > 0)) return toast('Enter the amount', 'err'); if (amt > +cur.balance + 0.01) return toast(`More than what is left (${money(cur.balance)})`, 'err');
    setBusy(true);
    try {
      const rc = 'RC-' + Math.floor(10000 + Math.random() * 89999);
      await insert('payments', { id: newId('PM'), invoice_id: cur.id, date: today(), amount: amt, method, bank: bank || null, ref: refNo || rc, by_name: me?.name });
      // pay installments in order
      const plan = await fetchRows<any>('installments', { filters: [['invoice_id', 'eq', cur.id]], order: [['k']] }); let left = amt;
      for (const p of plan) { if (p.paid_on || left <= 0) continue; const need = +p.amount - +p.paid_part; const pay = Math.min(need, left); left -= pay; await update('installments', p.id, { paid_part: +p.paid_part + pay, paid_on: +p.paid_part + pay >= +p.amount ? today() : null }); }
      log('Collected payment', `${money(amt)} · ${cur.id}`); inv('payments', 'invoices', 'invoice_balances', 'installments');
      toast(`${money(amt)} received. Receipt ${refNo || rc}.`); onClose();
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  }
  return <Modal title="Collect payment" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" disabled={busy || !cur} onClick={save}>Save payment</button></>}>
    {!invs.length ? <div className="empty small">Nothing is owed.</div> : <>
      <Field label="For"><select value={sel} onChange={e => { setSel(e.target.value); const b = invs.find(r => r.id === e.target.value); if (b) setAmount(String(b.balance)); }}>{invs.map(i => <option key={i.id} value={i.id}>{i.item} · {fdate(i.date)} · {nf(i.balance)} left</option>)}</select></Field>
      <div className="grid2">
        <Field label="Amount (EGP)"><input type="number" value={amount} onChange={e => setAmount(e.target.value)} /></Field>
        <Field label="Method"><select value={method} onChange={e => setMethod(e.target.value)}>{ref.methods.filter(m => m.enabled).map(m => <option key={m.name}>{m.name}</option>)}</select></Field>
        {/bank|transfer|instapay/i.test(method) && <><Field label="Bank"><input value={bank} onChange={e => setBank(e.target.value)} /></Field><Field label="Transfer reference"><input value={refNo} onChange={e => setRefNo(e.target.value)} /></Field></>}
      </div>
    </>}
  </Modal>;
}

/* ---------- add session package or surgery ---------- */
export function AddServiceModal({ patientId, type = 'Session', onClose }: { patientId?: string; type?: string; onClose: () => void }) {
  const { ref, me, toast, log, doc } = useApp(); const inv = useInvalidate();
  const [person, setPerson] = useState<Person | null>(null); const [kind, setKind] = useState(type);
  const list = ref.services.filter(s => s.active && (kind === 'Surgery' ? s.type === 'Surgery' : s.type !== 'Surgery'));
  const [sid, setSid] = useState(''); const [docId, setDocId] = useState(ref.doctors[0]?.id || ''); const [disc, setDisc] = useState(''); const [plan, setPlan] = useState('0'); const [book, setBook] = useState(true); const [busy, setBusy] = useState(false);
  const [date, setDate] = useState(''); const [time, setTime] = useState(''); const [room, setRoom] = useState('');
  const [appts, setAppts] = useState<Appointment[]>([]); const [blocks, setBlocks] = useState<any[]>([]);
  useEffect(() => { if (patientId) supabase.from('patients').select('id,name,phone,file_no').eq('id', patientId).single().then(({ data }) => data && setPerson({ kind: 'patient', id: data.id, name: data.name, phone: data.phone, sub: `File ${data.file_no}` })); }, []);
  useEffect(() => { setSid(list[0]?.id || ''); }, [kind]);
  const s = ref.services.find(x => x.id === sid);
  const isSurg = kind === 'Surgery';
  const docs = ref.doctors.filter(x => !s?.spec || x.specs.includes(s.spec));
  useEffect(() => { if (docs.length && !docs.some(x => x.id === docId)) setDocId(docs[0].id); }, [sid]);
  const d = doc(docId); const sk = isSurg ? 'surgery' as const : 'session' as const; const slot = d ? schedFor(d, sk).slot : 30;
  const horizon = useMemo(() => Array.from({ length: 21 }, (_, k) => addDays(today(), k)), []);
  useEffect(() => { if (!docId) return; (async () => {
    setAppts(await fetchRows('appointments', { filters: [['doctor_id', 'eq', docId], ['date', 'gte', horizon[0]], ['date', 'lte', horizon[horizon.length - 1]]] }));
    setBlocks(await fetchRows('doctor_blocks', { filters: [['doctor_id', 'eq', docId], ['date', 'gte', horizon[0]], ['date', 'lte', horizon[horizon.length - 1]]] }));
  })(); }, [docId]);
  const days = useMemo(() => !d ? [] : horizon.map(dt => { const ts = freeTimes(d, dt, appts, blocks, sk); return { dt, works: ts.length > 0, free: ts.filter(t => t.free).length }; }).filter(x => x.works), [d, appts, blocks, slot]);
  useEffect(() => { const first = days.find(x => x.free > 0); setDate(first ? first.dt : ''); setTime(''); }, [days]);
  const times = useMemo(() => d && date ? freeTimes(d, date, appts, blocks, sk) : [], [d, date, appts, blocks, sk]);
  async function save() {
    if (!person || person.kind !== 'patient') return toast('Choose a patient with a file', 'err'); if (!s) return toast('Choose the service', 'err');
    if (book && (!date || !time)) return toast('Pick a free date and time, or choose "Book later"', 'err');
    setBusy(true);
    try {
      const dsc = +disc || 0;
      const invRow = await insert<Invoice>('invoices', { id: 'INV-' + Date.now().toString(36).toUpperCase().slice(-6), patient_id: person.id, item: s.name, doctor_id: docId, price: s.price, discount: dsc, discount_status: dsc > 0 ? 'Pending' : 'None', date: today() });
      const n = +plan; if (n > 1) { const net = s.price - dsc, each = Math.round(net / n); await insertMany('installments', Array.from({ length: n }, (_, k) => ({ invoice_id: invRow.id, k, due: addDays(today(), 30 * k), amount: k === n - 1 ? net - each * (n - 1) : each, paid_part: 0 }))); }
      const pk = await insert<any>('packages', { id: newId('PS'), patient_id: person.id, service_id: s.id, type: s.type === 'Surgery' ? 'Surgery' : 'Session', spec: s.spec, doctor_id: docId, session_count: s.session_count, price: s.price, invoice_id: invRow.id, status: 'Active', approval: s.type === 'Surgery' ? 'Pending' : 'Not needed', checks: {} });
      if (book) {
        const tp = s.type === 'Surgery' ? 'Surgery' : 'Session';
        const A = await insert<Appointment>('appointments', { id: newId('A'), date, time, doctor_id: docId, spec: s.spec || null, patient_id: person.id, name: person.name, phone: person.phone, status: 'Booked', type: tp, room_id: room || null, package_id: pk.id });
        await insert('appointment_events', { appointment_id: A.id, text: 'Booked', by_name: me?.name });
        await insert('wa_log', { to_name: person.name, template: 'Booking confirmation', status: 'Queued' });
      }
      log('Added ' + (s.type === 'Surgery' ? 'surgery' : 'session package'), `${person.name} · ${s.name}${book ? ` · ${date} ${time}` : ''}`); inv('invoices', 'packages', 'invoice_balances', 'installments', 'appointments', 'appointment_events');
      toast(book ? `${s.name} added and booked on ${fdate(date)} at ${time}` : `${s.name} added for ${person.name}`); onClose();
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  }
  const freeN = times.filter(t => t.free).length;
  return <Modal wide title={isSurg ? 'Add surgery' : 'Add session package'} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" disabled={busy} onClick={save}>{book ? (time ? `Add & book ${fdate(date)} · ${time}` : 'Add & book') : 'Add'}</button></>}>
    <div className="as-step"><span>1</span>Patient</div>
    <PersonPicker value={person} onChange={setPerson} allowLeads={false} />
    <div className="as-step"><span>2</span>Service</div>
    <div className="perseg" style={{ marginBottom: 10 }}>{['Session', 'Surgery'].map(k => <button key={k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{k === 'Session' ? 'Sessions & packages' : 'Surgery'}</button>)}</div>
    <div className="grid2">
      <Field label="Service"><select value={sid} onChange={e => setSid(e.target.value)}>{list.map(x => <option key={x.id} value={x.id}>{x.name} · {nf(x.price)} EGP{x.session_count > 1 ? ` · ${x.session_count} sessions` : ''}</option>)}</select></Field>
      <Field label="Doctor"><select value={docId} onChange={e => setDocId(e.target.value)}>{docs.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
      <Field label="Discount (EGP)" hint="needs approval"><input type="number" value={disc} onChange={e => setDisc(e.target.value)} placeholder="0" /></Field>
      <Field label="Pay in"><select value={plan} onChange={e => setPlan(e.target.value)}><option value="0">One payment</option>{[2, 3, 4, 6].map(n => <option key={n} value={n}>{n} monthly installments</option>)}</select></Field>
    </div>
    <div className="as-step"><span>3</span>{isSurg ? 'Surgery date' : 'First session'}
      <div className="perseg" style={{ marginInlineStart: 'auto' }}><button className={book ? 'on' : ''} onClick={() => setBook(true)}>Book now</button><button className={!book ? 'on' : ''} onClick={() => setBook(false)}>Book later</button></div>
    </div>
    {book && <>
      {!days.length ? <div className="muted small" style={{ padding: '6px 2px' }}>{d?.name} has no {isSurg ? 'surgery' : 'session'} days in the next 3 weeks. Set them in Doctor schedules.</div> : <>
        <div className="daychips">{days.map(x => <button key={x.dt} disabled={!x.free} className={date === x.dt ? 'on' : ''} onClick={() => { setDate(x.dt); setTime(''); }}>
          <b>{new Date(x.dt + 'T00:00').toLocaleDateString('en-GB', { weekday: 'short' })}</b><span>{new Date(x.dt + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span><em>{x.free ? `${x.free} free` : 'Full'}</em></button>)}</div>
        <div className="row" style={{ gap: 10, alignItems: 'center', margin: '10px 0 6px', flexWrap: 'wrap' }}>
          <span className="small muted">{date ? `${d?.name} · ${fdate(date)} · ${freeN} free · ${slot}-min slots` : 'Pick a day'}</span>
          <div className="grow" />
          <select value={room} onChange={e => setRoom(e.target.value)} style={{ maxWidth: 220 }}><option value="">{isSurg ? 'Operating room…' : "Doctor's usual room"}</option>{ref.rooms.map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select>
        </div>
        <div className="slots">{times.map(t => <button key={t.time} disabled={!t.free} className={time === t.time ? 'on' : ''} onClick={() => setTime(t.time)}>{t.time}</button>)}</div>
      </>}
    </>}
    {s && <div className="kvr tot" style={{ marginTop: 12 }}><span>Total</span><b>{money(s.price - (+disc || 0))}</b></div>}
  </Modal>;
}
export const kindLabel = (k: string) => KINDS.find(x => x[0] === k)?.[1] || k;
export { nowIso };
