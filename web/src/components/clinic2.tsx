// Prescription sheet (print / WhatsApp), doctor requests, the comments feed,
// editing a patient's details, and used / unused sessions with refunds.
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useApp } from '../lib/app';
import { fetchRows, insert, newId, remove, update, useInvalidate, useRows } from '../lib/db';
import { age, fdateY, money, nf, today } from '../lib/format';
import { PAT_STAGES } from '../lib/clinic';
import { ROLE_LABEL } from '../lib/nav';
import { statement, totals } from '../lib/ledger';
import type { Patient, Role } from '../lib/types';
import { Avatar, Field, Icon, Modal } from './ui';

const esc = (x: any) => String(x ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' } as any)[c]);
/** wa.me needs the number in international form without "+". Egyptian 01xxxxxxxxx -> 201xxxxxxxxx. */
export const waNumber = (p?: string | null) => { const d = String(p || '').replace(/[^\d+]/g, ''); return d.startsWith('+') ? d.slice(1) : d.startsWith('00') ? d.slice(2) : /^01\d{9}$/.test(d) ? '2' + d : d; };

/** Patient name that opens the patient file, anywhere in the app. */
export function PLink({ id, name, className }: { id?: string | null; name: string; className?: string }) {
  if (!id) return <span className={className}>{name}</span>;
  return <Link className={'plink ' + (className || '')} to={`/patients/${id}`} onClick={e => e.stopPropagation()}>{name}</Link>;
}

/* ===================== prescription sheet ===================== */
export interface RxRow { id: string; date: string; by_name?: string | null; lines: { name: string; dose?: string; freq?: string; dur?: string; note?: string }[] }
function rxSheetHtml(P: Patient, r: RxRow, clinic: string, doctor: string, footer: string) {
  const lines = (r.lines || []).map((l, i) => `<li><div class="m"><b>${i + 1}. ${esc(l.name)}</b>${l.dose ? ` <span>${esc(l.dose)}</span>` : ''}</div><div class="d">${[l.freq, l.dur].filter(Boolean).map(esc).join(' · ')}${l.note ? `<em>${esc(l.note)}</em>` : ''}</div></li>`).join('');
  return `<div class="rx"><header><img src="/logo.png" alt="" onerror="this.style.display='none'"><div><h1>${esc(clinic)}</h1><p>Bariatric &amp; Metabolic Surgery · جراحات السمنة والتمثيل الغذائي</p></div></header>
  <section class="pt"><div><span>Patient · المريض</span><b>${esc(P.name)}</b></div><div><span>Age · السن</span><b>${P.dob ? age(P.dob) + ' y' : '—'}</b></div><div><span>Date · التاريخ</span><b>${esc(fdateY(r.date))}</b></div><div><span>File · ملف</span><b>${esc(P.file_no || '—')}</b></div></section>
  <div class="sym">℞</div><ol>${lines}</ol>
  <footer><div class="sig"><span></span><b>${esc(doctor)}</b><em>Signature · التوقيع</em></div><p>${esc(footer)}</p></footer></div>`;
}
const RX_CSS = `.rx{font-family:Inter,Segoe UI,Tahoma,sans-serif;color:#1d2340;max-width:720px;margin:0 auto;padding:34px 40px;border:1px solid #e3e6f2;border-radius:14px;background:#fff;position:relative;min-height:880px;display:flex;flex-direction:column;box-sizing:border-box}
.rx header{display:flex;gap:16px;align-items:center;padding-bottom:16px;border-bottom:3px solid #1e2a5a}.rx header img{height:58px}.rx h1{margin:0;font-size:22px;color:#1e2a5a}.rx header p{margin:3px 0 0;color:#6b7290;font-size:12.5px}
.rx .pt{display:grid;grid-template-columns:2fr 1fr 1.3fr 1fr;gap:10px;margin:18px 0;padding:12px 14px;background:#f5f6fc;border-radius:10px}.rx .pt span{display:block;font-size:10.5px;color:#7a809c;text-transform:uppercase;letter-spacing:.04em}.rx .pt b{font-size:14px}
.rx .sym{font-size:44px;font-weight:700;color:#4b55d6;line-height:1;margin:6px 0 4px;font-family:Georgia,serif}
.rx ol{list-style:none;margin:0;padding:0;flex:1}.rx li{padding:12px 4px;border-bottom:1px dashed #d9dcea}.rx li .m b{font-size:15.5px}.rx li .m span{color:#4b55d6;font-weight:600;margin-left:6px}.rx li .d{color:#4a5070;font-size:13.5px;margin-top:3px}.rx li em{display:block;color:#7a809c;font-size:12.5px;margin-top:2px}
.rx footer{margin-top:30px}.rx .sig{margin-left:auto;width:230px;text-align:center}.rx .sig span{display:block;height:40px;border-bottom:1.5px solid #1d2340}.rx .sig b{display:block;margin-top:6px;font-size:15px}.rx .sig em{font-size:11px;color:#7a809c;font-style:normal}.rx footer p{margin:18px 0 0;padding-top:10px;border-top:1px solid #e3e6f2;font-size:11.5px;color:#7a809c;text-align:center}`;

export function RxView({ P, r, onClose }: { P: Patient; r: RxRow; onClose: () => void }) {
  const { ref, doc, log, toast } = useApp();
  const clinic = ref.settings.clinic_name || 'Dr. Ahmed El Masry Clinic';
  const doctor = r.by_name || doc(P.doctor_id).name;
  const footer = [ref.settings.clinic_address, ref.settings.clinic_phone].filter(Boolean).join(' · ') || 'doctorahmedelmasry.com';
  const html = rxSheetHtml(P, r, clinic, doctor, footer);
  const print = () => { const w = window.open('', '_blank'); if (!w) return toast('Allow pop-ups to print', 'err'); w.document.write(`<html><head><title>Prescription · ${esc(P.name)}</title><style>${RX_CSS}@page{size:A5;margin:8mm}@media print{.rx{border:0;min-height:auto}}body{margin:0;padding:16px}</style></head><body>${html}<script>setTimeout(()=>window.print(),300)</script></body></html>`); w.document.close(); log('Printed prescription', P.name); };
  const wa = () => {
    const txt = [`*${clinic}*`, `روشتة / Prescription`, `${P.name} · ${fdateY(r.date)}`, '', ...(r.lines || []).map((l, i) => `${i + 1}) ${l.name}${l.dose ? ' ' + l.dose : ''}${l.freq ? ' — ' + l.freq : ''}${l.dur ? ' — ' + l.dur : ''}${l.note ? ' (' + l.note + ')' : ''}`), '', doctor].join('\n');
    const n = waNumber(P.phone); if (!n) return toast('The patient has no mobile number', 'err');
    window.open(`https://wa.me/${n}?text=${encodeURIComponent(txt)}`, '_blank'); log('Sent prescription on WhatsApp', P.name);
  };
  return <Modal wide title="Prescription" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Close</button><button className="btn" onClick={wa}><Icon n="whatsapp" />Send on WhatsApp</button><button className="btn pri" onClick={print}><Icon n="file" />Print</button></>}>
    <style>{RX_CSS + '.rxwrap .rx{min-height:auto}'}</style><div className="rxwrap" dangerouslySetInnerHTML={{ __html: html }} />
  </Modal>;
}

/* ===================== doctor requests ===================== */
export const REQ_ITEMS = ['Labs', 'InBody', 'Session', 'Surgery', 'Follow-up visit', 'X-ray / scan', 'Nutrition plan'];
export function DrRequestModal({ P, apptId, onClose }: { P: { id: string; name: string; doctor_id?: string | null }; apptId?: string; onClose: () => void }) {
  const { me, toast, log } = useApp(); const inv = useInvalidate();
  const [items, setItems] = useState<string[]>([]); const [other, setOther] = useState(''); const [useOther, setUseOther] = useState(false); const [note, setNote] = useState(''); const [busy, setBusy] = useState(false);
  const flip = (k: string) => setItems(x => x.includes(k) ? x.filter(y => y !== k) : [...x, k]);
  const save = async () => {
    if (!items.length && !(useOther && other.trim())) return toast('Choose what you are requesting', 'err');
    if (useOther && !other.trim()) return toast('Write what "Other" is', 'err');
    setBusy(true);
    try {
      await insert('doctor_requests', { id: newId('DR'), patient_id: P.id, appointment_id: apptId || null, doctor_id: me?.doctor_id || P.doctor_id || null, items, other: useOther ? other.trim() : null, note: note.trim() || null, status: 'Open', by_name: me?.name });
      log('Doctor request', `${P.name} · ${[...items, useOther ? other : ''].filter(Boolean).join(', ')}`); inv('doctor_requests'); toast('Request sent · reception sees it on the patient'); onClose();
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  };
  return <Modal title={'Doctor request · ' + P.name} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" disabled={busy} onClick={save}>Send request</button></>}>
    <p className="small muted" style={{ marginTop: 0 }}>Tick everything the patient needs. Reception and the team see it on the patient file and on the reception list.</p>
    <div className="rq-pick">{REQ_ITEMS.map(k => <label key={k} className={'rq-i' + (items.includes(k) ? ' on' : '')}><input type="checkbox" checked={items.includes(k)} onChange={() => flip(k)} />{k}</label>)}
      <label className={'rq-i' + (useOther ? ' on' : '')}><input type="checkbox" checked={useOther} onChange={() => setUseOther(!useOther)} />Other</label></div>
    {useOther && <Field label="Other (write it)"><input autoFocus value={other} onChange={e => setOther(e.target.value)} placeholder="e.g. Cardiology consult before surgery" /></Field>}
    <Field label="Note for the team (optional)"><textarea rows={2} value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. Labs fasting, book surgery within 2 weeks" /></Field>
  </Modal>;
}

export function DrRequests({ pid, compact }: { pid: string; compact?: boolean }) {
  const { me, role, toast, log } = useApp(); const inv = useInvalidate();
  const { data: rq = [] } = useRows<any>('doctor_requests', { filters: [['patient_id', 'eq', pid]], order: [['created_at', false]] });
  const L = compact ? rq.filter((r: any) => r.status === 'Open') : rq;
  if (compact && !L.length) return null;
  const canDo = role && ['admin', 'subadmin', 'reception', 'doctor', 'drassist', 'nurse', 'lab'].includes(role);
  const set = async (r: any, status: string) => { try { await update('doctor_requests', r.id, { status, done_by: me?.name, done_at: new Date().toISOString() }); log(`Doctor request ${status.toLowerCase()}`, r.id); inv('doctor_requests'); toast(status === 'Done' ? 'Marked done' : 'Request cancelled'); } catch (e: any) { toast(e.message, 'err'); } };
  return <div className="card rq-card"><div className="card-h"><h2>Doctor requests</h2><span className="small muted">{rq.filter((r: any) => r.status === 'Open').length} open</span></div>
    {L.map((r: any) => <div key={r.id} className={'rq-row ' + r.status.toLowerCase()}>
      <div className="rq-t">{[...(r.items || []), r.other].filter(Boolean).map((x: string) => <span key={x} className="rq-tag">{x}</span>)}</div>
      <div className="small muted">{r.by_name} · {fdateY(r.created_at)}{r.note ? ' · ' + r.note : ''}{r.status !== 'Open' ? ` · ${r.status} by ${r.done_by || '—'}` : ''}</div>
      {r.status === 'Open' && canDo && <div className="rq-a"><button className="btn sm pri" onClick={() => set(r, 'Done')}><Icon n="check" s={13} />Done</button><button className="btn sm ghost" onClick={() => set(r, 'Cancelled')}>Cancel</button></div>}
    </div>)}
    {!L.length && <div className="empty small">No requests</div>}</div>;
}

/* ===================== comments feed ===================== */
const TO2: [string, string][] = [['reception', 'Reception'], ['drassist', 'Assistant'], ['nutrition', 'Nutrition'], ['lab', 'Lab'], ['doctor', 'Dr. Ahmed']];
const toL = (r: string[]) => r.map(x => TO2.find(o => o[0] === x)?.[1] || x).join(', ');
const groupOf = (r?: string | null) => !r ? 'other' : ['doctor'].includes(r) ? 'doctor' : r === 'lab' ? 'lab' : ['drassist', 'nurse', 'nurseassist', 'nutrition'].includes(r) ? 'assist' : ['reception'].includes(r) ? 'reception' : ['admin', 'subadmin'].includes(r) ? 'admin' : 'other';
const GROUPS: [string, string][] = [['', 'Everyone'], ['doctor', 'Doctors'], ['lab', 'Lab'], ['assist', 'Assistants, nutrition & nurses'], ['reception', 'Reception'], ['admin', 'Admin']];
const ago = (t: string) => { const m = Math.round((Date.now() - Date.parse(t)) / 6e4); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : fdateY(t); };

function PostImg({ path }: { path: string }) {
  const [u, setU] = useState('');
  useEffect(() => { let live = true; supabase.storage.from('patient-files').createSignedUrl(path, 3600).then(({ data }) => live && data && setU(data.signedUrl)); return () => { live = false; }; }, [path]);
  return u ? <a href={u} target="_blank" rel="noreferrer" className="fb-img"><img src={u} alt="Attached" /></a> : <div className="fb-img ph">Loading picture…</div>;
}

export function PostsFeed({ P, extra = [] }: { P: Patient; extra?: { t: string; by: string; role?: string; ctx: string; text: string }[] }) {
  const { me, role, toast, log } = useApp(); const inv = useInvalidate();
  const { data: posts = [] } = useRows<any>('patient_posts', { filters: [['patient_id', 'eq', P.id]], order: [['created_at', false]] });
  const [txt, setTxt] = useState(''); const [img, setImg] = useState<File | null>(null); const [prev, setPrev] = useState(''); const [busy, setBusy] = useState(false); const [g, setG] = useState(''); const [to, setTo] = useState<string[]>([]);
  useEffect(() => { if (!img) { setPrev(''); return; } const u = URL.createObjectURL(img); setPrev(u); return () => URL.revokeObjectURL(u); }, [img]);
  const canPost = !!role && !['forms', 'agent', 'marketing'].includes(role);
  const post = async () => {
    if (!txt.trim() && !img) return;
    setBusy(true);
    try {
      let path: string | null = null;
      if (img) { path = `${P.id}/posts/${Date.now()}-${img.name.replace(/[^\w.\-]/g, '_')}`; const { error } = await supabase.storage.from('patient-files').upload(path, img); if (error) throw error; }
      await insert('patient_posts', { id: newId('PP'), patient_id: P.id, text: txt.trim() || null, image_path: path, by_name: me?.name, by_role: role, staff_id: me?.id, context: to.length ? 'Note to ' + toL(to) : 'Comment', ...(to.length ? { to_roles: to } : {}) });
      log('Comment on patient', P.name); setTxt(''); setImg(null); setTo([]); inv('patient_posts'); toast('Posted');
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  };
  const del = async (p: any) => { try { await remove('patient_posts', p.id); inv('patient_posts'); toast('Comment deleted'); } catch (e: any) { toast(e.message, 'err'); } };
  const items = useMemo(() => [
    ...posts.map((p: any) => ({ key: p.id, t: p.created_at, by: p.by_name, role: p.by_role, ctx: p.context || 'Comment', text: p.text, img: p.image_path, raw: p })),
    ...extra.map((x, i) => ({ key: 'x' + i, t: x.t, by: x.by, role: x.role, ctx: x.ctx, text: x.text, img: null, raw: null })),
  ].sort((a, b) => String(b.t).localeCompare(String(a.t))), [posts, extra]);
  const L = items.filter(x => !g || groupOf(x.role) === g);
  return <div className="fb">
    {canPost && <div className="card fb-new"><Avatar name={me?.name || ''} size={38} /><div className="fb-new-b">
      <textarea rows={2} value={txt} onChange={e => setTxt(e.target.value)} placeholder={`Write a comment on ${P.name.split(' ')[0]}'s case…`} />
      {prev && <div className="fb-prev"><img src={prev} alt="" /><button type="button" aria-label="Remove picture" onClick={() => setImg(null)}>×</button></div>}
      <div className="fb-to"><span>For</span><button type="button" className={!to.length ? 'on' : ''} onClick={() => setTo([])}>Everyone</button>{TO2.filter(([r]) => r !== role).map(([r, l]) => <button key={r} type="button" className={to.includes(r) ? 'on' : ''} onClick={() => setTo(to.includes(r) ? to.filter(x => x !== r) : [...to, r])}>{l}</button>)}</div>
      <div className="fb-new-a"><label className="btn sm ghost" style={{ cursor: 'pointer' }}><Icon n="file" s={14} />Photo<input type="file" accept="image/*" hidden onChange={e => setImg(e.target.files?.[0] || null)} /></label><span className="small muted">Posting as {me?.name} · {role ? ROLE_LABEL[role as Role] : ''}</span><button className="btn pri" disabled={busy || (!txt.trim() && !img)} onClick={post}>{busy ? 'Posting…' : 'Post'}</button></div>
    </div></div>}
    <div className="dcf">{GROUPS.map(([k, l]) => <button key={k} className={g === k ? 'on' : ''} onClick={() => setG(k)}>{l}<em>{items.filter(x => !k || groupOf(x.role) === k).length}</em></button>)}</div>
    {L.map(x => <article key={x.key} className={'card fb-post g-' + groupOf(x.role)}>
      <header><Avatar name={x.by || '?'} size={40} /><div><b>{x.by || '—'}</b><span>{x.role ? ROLE_LABEL[x.role as Role] || x.role : ''}{x.ctx && x.ctx !== 'Comment' ? ' · ' + x.ctx : ''} · {ago(x.t)}{x.raw?.to_roles?.length ? ((x.raw.seen_roles || []).length ? ` · read by ${toL(x.raw.seen_roles)}${(x.raw.seen_roles || []).length < x.raw.to_roles.length ? ' (not yet ' + toL(x.raw.to_roles.filter((r: string) => !(x.raw.seen_roles || []).includes(r))) + ')' : ''}` : ' · not read yet') : ''}</span></div>
        {x.raw && (x.raw.staff_id === me?.id || role === 'admin' || role === 'subadmin') && <button className="iconbtn sm" aria-label="Delete comment" title="Delete" onClick={() => del(x.raw)}><Icon n="x" s={14} /></button>}</header>
      {x.text && <p>{x.text}</p>}
      {x.img && <PostImg path={x.img} />}
    </article>)}
    {!L.length && <div className="card empty">No comments yet. Be the first to write one.</div>}
  </div>;
}

/* ===================== edit patient ===================== */
export function EditPatientModal({ P, onClose }: { P: Patient; onClose: () => void }) {
  const { ref, clinical, toast, log } = useApp(); const inv = useInvalidate(); const m: any = P.medical || {};
  const [f, setF] = useState<any>({ name: P.name, phone: P.phone, national_id: P.national_id || '', dob: P.dob || '', gender: P.gender || '', address: P.address || '', source: P.source || '', doctor_id: P.doctor_id || '', stage: P.stage || '', height: m.height || '', blood: m.blood || '', allergies: m.allergies || '', chronic: m.chronic || '' });
  const s = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value }); const [busy, setBusy] = useState(false);
  const save = async () => {
    if (f.name.trim().length < 2) return toast('Write the patient name', 'err');
    if (!/^(\+?\d{7,15})$/.test(String(f.phone).replace(/[\s-]/g, ''))) return toast('Write a valid mobile number', 'err');
    if (f.national_id && !/^\d{14}$/.test(f.national_id.trim())) return toast('National ID must be 14 digits', 'err');
    setBusy(true);
    try {
      const patch: any = { name: f.name.trim(), phone: String(f.phone).replace(/[\s-]/g, ''), national_id: f.national_id.trim() || null, dob: f.dob || null, gender: f.gender || null, address: f.address || null, source: f.source || null, doctor_id: f.doctor_id || null, stage: f.stage || null };
      if (clinical) patch.medical = { ...m, height: f.height, blood: f.blood, allergies: f.allergies, chronic: f.chronic };
      await update('patients', P.id, patch); log('Edited patient details', patch.name); inv('patients'); toast('Patient details saved'); onClose();
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  };
  return <Modal wide title={'Edit details · ' + P.name} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" disabled={busy} onClick={save}>Save changes</button></>}>
    <div className="grid2">
      <Field label="Full name"><input value={f.name} onChange={s('name')} /></Field>
      <Field label="Mobile" hint="Egyptian 01… or international +…"><input value={f.phone} onChange={s('phone')} /></Field>
      <Field label="National ID"><input value={f.national_id} onChange={s('national_id')} /></Field>
      <Field label="Date of birth"><input type="date" value={f.dob} onChange={s('dob')} /></Field>
      <Field label="Gender"><select value={f.gender} onChange={s('gender')}><option value="">—</option><option>Female</option><option>Male</option></select></Field>
      <Field label="Address / city"><input value={f.address} onChange={s('address')} /></Field>
      <Field label="Came from"><input value={f.source} onChange={s('source')} placeholder="e.g. Facebook, friend" /></Field>
      <Field label="Doctor"><select value={f.doctor_id} onChange={s('doctor_id')}><option value="">—</option>{ref.doctors.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></Field>
      <Field label="Stage"><select value={f.stage} onChange={s('stage')}><option value="">—</option>{PAT_STAGES.map(x => <option key={x}>{x}</option>)}</select></Field>
      {clinical && <><Field label="Height (cm)"><input type="number" value={f.height} onChange={s('height')} /></Field>
        <Field label="Blood type"><select value={f.blood} onChange={s('blood')}><option value="">—</option>{['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map(x => <option key={x}>{x}</option>)}</select></Field>
        <Field label="Allergies"><input value={f.allergies} onChange={s('allergies')} /></Field>
        <Field label="Chronic diseases"><input value={f.chronic} onChange={s('chronic')} /></Field></>}
    </div>
  </Modal>;
}

/* ===================== used / unused sessions ===================== */
export function UsedUnused({ P }: { P: Patient }) {
  const { ref, can } = useApp(); const [m, setM] = useState<any>(null);
  const { data: pk = [] } = useRows<any>('packages', { filters: [['patient_id', 'eq', P.id]] });
  const { data: ap = [] } = useRows<any>('appointments', { select: 'id,package_id,status', filters: [['patient_id', 'eq', P.id]] });
  const rows = pk.filter((x: any) => x.status !== 'Cancelled').map((x: any) => {
    const n = Math.max(1, +x.session_count || 1), unit = +x.price / n; const A = ap.filter((a: any) => a.package_id === x.id);
    const used = A.filter((a: any) => a.status === 'Done').length, booked = A.filter((a: any) => ['Booked', 'Confirmed', 'Arrived', 'With doctor'].includes(a.status)).length, back = +x.refunded_sessions || 0;
    const unused = Math.max(0, n - used - back);
    return { x, n, unit, used, booked, back, unused, name: ref.services.find(s => s.id === x.service_id)?.name || x.type || 'Package' };
  });
  if (!rows.length) return null;
  const T = rows.reduce((s, r) => ({ used: s.used + r.used * r.unit, unused: s.unused + r.unused * r.unit, back: s.back + r.back * r.unit }), { used: 0, unused: 0, back: 0 });
  return <div className="card flush uu"><div className="card-h" style={{ padding: '14px 16px 0' }}><div><h2>Used & unused</h2><span className="small muted">Sessions and surgeries the patient was charged for</span></div>
    <div className="uu-k"><span>Used <b>{money(T.used)}</b></span><span className="u">Unused <b>{money(T.unused)}</b></span>{T.back > 0 && <span>Given back <b>{money(T.back)}</b></span>}</div></div>
    <div className="tablewrap"><table><thead><tr><th>Service</th><th className="num">Sessions</th><th className="num">Used</th><th className="num">Booked</th><th className="num">Unused</th><th className="num">Price / session</th><th className="num">Used value</th><th className="num">Unused value</th><th /></tr></thead><tbody>
      {rows.map(r => <tr key={r.x.id}><td><b>{r.name}</b><div className="small muted">Created {fdateY(r.x.created)}{r.back ? ` · ${r.back} given back` : ''}</div></td><td className="num">{r.n}</td><td className="num">{r.used}</td><td className="num">{r.booked}</td><td className="num"><b>{r.unused}</b></td><td className="num">{nf(Math.round(r.unit))}</td><td className="num">{nf(Math.round(r.used * r.unit))}</td><td className="num"><b className={r.unused ? 'u-unused' : ''}>{nf(Math.round(r.unused * r.unit))}</b></td>
        <td style={{ textAlign: 'right' }}>{can('payments') && r.unused - r.booked > 0 && <button className="btn sm" onClick={() => setM(r)}>Refund unused</button>}</td></tr>)}
    </tbody></table></div>
    {m && <UnusedRefund P={P} r={m} onClose={() => setM(null)} />}
  </div>;
}

function UnusedRefund({ P, r, onClose }: { P: Patient; r: any; onClose: () => void }) {
  const { ref, me, toast, log } = useApp(); const inv = useInvalidate();
  const max = r.unused - r.booked; const [n, setN] = useState(max); const [amt, setAmt] = useState(String(Math.round(max * r.unit))); const [method, setMethod] = useState(ref.methods.find(x => x.enabled)?.name || 'Cash'); const [reason, setReason] = useState(''); const [busy, setBusy] = useState(false);
  const [acct, setAcct] = useState<ReturnType<typeof totals> | null>(null);
  useEffect(() => { Promise.all(['invoices', 'payments', 'discounts', 'refunds'].map(t => fetchRows<any>(t, { filters: [['patient_id', 'eq', P.id]] }).catch(() => []))).then(([i, p, d, f]) => setAcct(totals(statement(i, p, d, f)))); }, [P.id]);
  const value = +amt || 0; const after = acct ? acct.balance - value : 0; const cash = Math.max(0, Math.min(value, -after));
  const save = async () => {
    if (!(n >= 1 && n <= max)) return toast(`Choose 1 to ${max} sessions`, 'err'); if (!(value > 0)) return toast('Enter the amount', 'err'); if (!reason.trim()) return toast('Write the reason', 'err');
    setBusy(true);
    try {
      await insert('invoices', { id: newId('INV'), patient_id: P.id, item: `Unused ${n} × ${r.name} returned · ${reason.trim()}`, doctor_id: r.x.doctor_id || null, price: -value, discount: 0, discount_status: 'None', date: today() });
      if (cash > 0) await insert('refunds', { id: newId('RF'), date: today(), patient_id: P.id, invoice_id: null, method, amount: cash, reason: `Unused ${r.name}: ${reason.trim()}`, by_name: me?.name });
      await update('packages', r.x.id, { refunded_sessions: (+r.x.refunded_sessions || 0) + n });
      log('Refunded unused sessions', `${P.name} · ${n} × ${r.name} · ${money(value)}`); inv('invoices', 'refunds', 'packages', 'patient_accounts'); toast(cash > 0 ? `${money(cash)} paid back to ${P.name}` : `${money(value)} taken off ${P.name}'s account`); onClose();
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  };
  return <Modal title={'Refund unused · ' + r.name} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" disabled={busy} onClick={save}>Refund</button></>}>
    <p className="small muted" style={{ marginTop: 0 }}>{r.unused} unused session{r.unused === 1 ? '' : 's'}{r.booked ? `, ${r.booked} of them booked (cancel those first to refund them)` : ''}. The value comes off the account; whatever the patient already paid for them is given back.</p>
    <div className="grid2">
      <Field label="Sessions to refund"><input type="number" min={1} max={max} value={n} onChange={e => { const v = Math.max(1, Math.min(max, +e.target.value || 1)); setN(v); setAmt(String(Math.round(v * r.unit))); }} /></Field>
      <Field label="Value (EGP)"><input type="number" min={1} value={amt} onChange={e => setAmt(e.target.value)} /></Field>
      <Field label="Paid back by"><select value={method} onChange={e => setMethod(e.target.value)}>{ref.methods.filter(x => x.enabled).map(x => <option key={x.name}>{x.name}</option>)}</select></Field>
      <Field label="Reason (required)"><input value={reason} onChange={e => setReason(e.target.value)} placeholder="e.g. Patient stopped the laser course" /></Field>
    </div>
    {acct && <div className="uu-sum"><span>Taken off the account <b>{money(value)}</b></span><span>Paid back now <b>{money(cash)}</b></span><span>Account after <b>{after + cash > 0.5 ? money(after + cash) + ' owed' : after + cash < -0.5 ? money(-(after + cash)) + ' credit' : 'Settled'}</b></span></div>}
  </Modal>;
}
