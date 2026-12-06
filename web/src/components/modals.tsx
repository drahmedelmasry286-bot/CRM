import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useApp } from '../lib/app';
import { fetchRows, insert, insertMany, newId, update, useInvalidate } from '../lib/db';
import { freeTimes, KINDS, kindOfType, schedFor } from '../lib/clinic';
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
export function AddServiceModal({ patientId, type, onClose }: { patientId?: string; type?: string; onClose: () => void }) {
  if (type === 'Surgery') return <SurgeryModal patientId={patientId} onClose={onClose} />;
  if (type === 'Session') return <CreateSessionsModal patientId={patientId} onClose={onClose} />;
  return <ChooseService patientId={patientId} onClose={onClose} />;
}
export const kindLabel = (k: string) => KINDS.find(x => x[0] === k)?.[1] || k;
export { nowIso };
