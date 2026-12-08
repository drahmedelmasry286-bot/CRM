// One surgery, everything about it: team, pre-surgery checklist, dates, follow-up history, finance breakdown.
import { useState } from 'react';
import { supabase } from '../lib/supabase';
import { useApp } from '../lib/app';
import { insert, newId, remove, update, useInvalidate, useRows } from '../lib/db';
import { fdateY, hm, money, nf, today } from '../lib/format';
import type { Pkg } from '../lib/types';
import { ApptPill, Field, Icon, Modal } from './ui';
import { uploadChecklist } from './booking';
import { PLink } from './clinic2';

export const STAGES = ['Day 1', 'Week 1', 'Week 2', 'Month 1', 'Month 3', 'Month 6', 'Year 1', 'Other'];
const PARTIES = ['Surgeon', 'Anaesthesia', 'Hospital', 'Lab', 'Assistant', 'Materials', 'Other'];

/** A surgery can't be checked in or finished before its checklist is uploaded. */
export async function checklistMissing(a: { type: string; package_id?: string | null }) {
  if (!/surg/i.test(a.type) || !a.package_id) return false;
  const { data } = await supabase.from('packages').select('checklist_path').eq('id', a.package_id).maybeSingle();
  return !!data && !data.checklist_path;
}

export function SurgeryPanel({ pkgId, onClose, start }: { pkgId: string; onClose: () => void; start?: 'over' | 'fu' | 'fin' }) {
  const { ref, doc, money: moneyOk } = useApp();
  const { data: pk = [] } = useRows<Pkg>('packages', { filters: [['id', 'eq', pkgId]] });
  const P = pk[0];
  const { data: pat = [] } = useRows<any>('patients', { select: 'id,name,file_no,phone', filters: [['id', 'eq', P?.patient_id || '_']] }, !!P);
  const [tab, setTab] = useState(start || 'over');
  if (!P) return <Modal title="Surgery" onClose={onClose}><div className="empty">Loading…</div></Modal>;
  const svc = ref.services.find(s => s.id === P.service_id)?.name || 'Surgery';
  return <Modal wide title={svc} onClose={onClose}>
    <div className="sg-h"><div><PLink id={P.patient_id} name={pat[0]?.name || '—'} className="sg-p" /><span className="small muted">{pat[0]?.file_no} · {doc(P.doctor_id).name} · {ref.hospitals.find(h => h.id === P.hospital_id)?.name || 'Hospital not set'}</span></div>
      <span className={'pill ' + (P.checklist_path ? 'p-good' : 'p-bad')}>{P.checklist_path ? 'Checklist uploaded' : 'Checklist missing'}</span></div>
    <div className="perseg" style={{ margin: '12px 0' }}><button className={tab === 'over' ? 'on' : ''} onClick={() => setTab('over')}>Team & checklist</button><button className={tab === 'fu' ? 'on' : ''} onClick={() => setTab('fu')}>Follow-up</button>{moneyOk && <button className={tab === 'fin' ? 'on' : ''} onClick={() => setTab('fin')}>Finance breakdown</button>}</div>
    {tab === 'over' && <Overview P={P} />}
    {tab === 'fu' && <FollowUps P={P} />}
    {tab === 'fin' && moneyOk && <Finance P={P} svc={svc} />}
  </Modal>;
}

function Overview({ P }: { P: Pkg }) {
  const { me, role, ref, doc, toast, log } = useApp(); const inv = useInvalidate();
  const { data: team = [] } = useRows<any>('team_members', { order: [['name']] });
  const { data: ap = [] } = useRows<any>('appointments', { filters: [['package_id', 'eq', P.id]], order: [['date', false]] });
  const [ed, setEd] = useState(false); const [an, setAn] = useState(P.anaesthesia_id || ''); const [lab, setLab] = useState(P.lab_id || ''); const [asst, setAsst] = useState<string[]>(P.assistant_ids || []); const [hosp, setHosp] = useState(P.hospital_id || ''); const [busy, setBusy] = useState(false);
  const can = !!role && ['admin', 'subadmin', 'reception', 'doctor', 'drassist', 'nurse'].includes(role);
  const nm = (id?: string | null) => (team as any[]).find(t => t.id === id)?.name;
  const tm = (r: string) => (team as any[]).filter(t => t.role === r && (t.active || t.id === an || t.id === lab || asst.includes(t.id)));
  const save = async () => { try { await update('packages', P.id, { anaesthesia_id: an || null, lab_id: lab || null, assistant_ids: asst, hospital_id: hosp || null }); log('Updated surgery team', P.id); inv('packages'); toast('Surgery team saved'); setEd(false); } catch (e: any) { toast(e.message, 'err'); } };
  const up = async (f?: File | null) => { if (!f) return; setBusy(true); try { await uploadChecklist(P.id, P.patient_id, f, me?.name); log('Uploaded surgery checklist', P.id); inv('packages'); toast('Checklist uploaded'); } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); } };
  const view = async () => { const { data, error } = await supabase.storage.from('patient-files').createSignedUrl(P.checklist_path!, 300); if (error) return toast(error.message, 'err'); window.open(data.signedUrl, '_blank'); };
  return <div className="sg-grid">
    <div className="card sg-c"><div className="card-h"><h2>Surgery team</h2>{can && !ed && <button className="btn sm" onClick={() => setEd(true)}><Icon n="note" s={13} />Edit</button>}</div>
      {!ed ? <>
        <div className="kvr"><span>Surgeon</span><b>{doc(P.doctor_id).name}</b></div>
        <div className="kvr"><span>Hospital</span><b>{ref.hospitals.find(h => h.id === P.hospital_id)?.name || '—'}</b></div>
        <div className="kvr"><span>Anaesthesia</span><b>{nm(P.anaesthesia_id) || '—'}</b></div>
        <div className="kvr"><span>Lab doctor</span><b>{nm(P.lab_id) || '—'}</b></div>
        <div className="kvr"><span>Assistants</span><b>{(P.assistant_ids || []).map(nm).filter(Boolean).join(', ') || '—'}</b></div>
      </> : <>
        <Field label="Hospital"><select value={hosp} onChange={e => setHosp(e.target.value)}><option value="">—</option>{ref.hospitals.map(h => <option key={h.id} value={h.id}>{h.name}</option>)}</select></Field>
        <Field label="Anaesthesia doctor"><select value={an} onChange={e => setAn(e.target.value)}><option value="">—</option>{tm('Anaesthesia').map((t: any) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>
        <Field label="Lab doctor"><select value={lab} onChange={e => setLab(e.target.value)}><option value="">—</option>{tm('Lab doctor').map((t: any) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></Field>
        <Field label="Assistants"><div className="rq-pick" style={{ marginBottom: 0 }}>{[...tm('Assistant'), ...tm('Nurse')].map((t: any) => <label key={t.id} className={'rq-i' + (asst.includes(t.id) ? ' on' : '')}><input type="checkbox" checked={asst.includes(t.id)} onChange={() => setAsst(x => x.includes(t.id) ? x.filter(y => y !== t.id) : [...x, t.id])} />{t.name}</label>)}</div></Field>
        <div className="row" style={{ gap: 8, justifyContent: 'flex-end' }}><button className="btn" onClick={() => setEd(false)}>Cancel</button><button className="btn pri" onClick={save}>Save team</button></div>
      </>}
    </div>
    <div className={'card sg-c sg-ck ' + (P.checklist_path ? 'ok' : 'miss')}><div className="card-h"><h2>Pre-surgery checklist</h2></div>
      {P.checklist_path ? <><p style={{ margin: '0 0 10px' }}><b>{P.checklist_name || 'Checklist'}</b><br /><span className="small muted">Uploaded by {P.checklist_by || '—'} · {P.checklist_at ? fdateY(P.checklist_at) : ''}</span></p>
        <div className="row" style={{ gap: 8 }}><button className="btn" onClick={view}><Icon n="file" s={14} />Open</button>{can && <label className="btn ghost" style={{ cursor: 'pointer' }}>Replace<input type="file" accept="image/*,application/pdf" hidden onChange={e => up(e.target.files?.[0])} /></label>}</div></>
        : <><p className="small" style={{ margin: '0 0 10px', color: '#b02c42' }}>Not uploaded yet. The surgery can't be checked in or finished until it is.</p>
          {can && <label className="btn pri" style={{ cursor: 'pointer' }}><Icon n="file" s={14} />{busy ? 'Uploading…' : 'Upload checklist'}<input type="file" accept="image/*,application/pdf" hidden disabled={busy} onChange={e => up(e.target.files?.[0])} /></label>}</>}
    </div>
    <div className="card sg-c" style={{ gridColumn: '1 / -1' }}><div className="card-h"><h2>Surgery dates</h2></div>
      {(ap as any[]).map(a => <div key={a.id} className="kvr"><span>{fdateY(a.date)} · {hm(a.time)}</span><ApptPill s={a.status} /></div>)}
      {!ap.length && <div className="empty small">No date booked yet. Book it from Surgeries › Surgery bookings.</div>}</div>
  </div>;
}

function FollowUps({ P }: { P: Pkg }) {
  const { me, role, toast, log } = useApp(); const inv = useInvalidate();
  const { data: fu = [] } = useRows<any>('surgery_followups', { filters: [['package_id', 'eq', P.id]], order: [['date', false]] });
  const can = !!role && ['admin', 'subadmin', 'doctor', 'drassist', 'nurse'].includes(role);
  const blank = { date: today(), stage: 'Week 1', weight: '', status: 'Good', note: '', next_date: '' };
  const [f, setF] = useState<any>(blank); const [open, setOpen] = useState(false); const s = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const add = async () => {
    if (!f.note.trim() && !f.weight) return toast('Write a note or the weight', 'err');
    try { await insert('surgery_followups', { id: newId('SF'), package_id: P.id, patient_id: P.patient_id, date: f.date, stage: f.stage, weight: f.weight ? +f.weight : null, status: f.status, note: f.note.trim() || null, next_date: f.next_date || null, by_name: me?.name }); log('Surgery follow-up', P.id); inv('surgery_followups'); toast('Follow-up added'); setF(blank); setOpen(false); } catch (e: any) { toast(e.message, 'err'); }
  };
  const del = async (r: any) => { try { await remove('surgery_followups', r.id); inv('surgery_followups'); toast('Removed'); } catch (e: any) { toast(e.message, 'err'); } };
  return <div>
    {can && (open ? <div className="card sg-fu-new"><div className="grid3">
      <Field label="Date"><input type="date" value={f.date} onChange={s('date')} /></Field>
      <Field label="Follow-up"><select value={f.stage} onChange={s('stage')}>{STAGES.map(x => <option key={x}>{x}</option>)}</select></Field>
      <Field label="Weight (kg)"><input type="number" value={f.weight} onChange={s('weight')} /></Field>
      <Field label="Condition"><select value={f.status} onChange={s('status')}><option>Good</option><option>Needs attention</option><option>Complication</option></select></Field>
      <Field label="Next follow-up"><input type="date" value={f.next_date} onChange={s('next_date')} /></Field></div>
      <Field label="Doctor's note"><textarea rows={3} value={f.note} onChange={s('note')} placeholder="Findings, instructions, medication changes…" /></Field>
      <div className="row" style={{ gap: 8, justifyContent: 'flex-end' }}><button className="btn" onClick={() => setOpen(false)}>Cancel</button><button className="btn pri" onClick={add}>Add follow-up</button></div></div>
      : <button className="btn pri" style={{ marginBottom: 12 }} onClick={() => setOpen(true)}><Icon n="plus" />Add follow-up</button>)}
    <div className="card flush"><div className="tablewrap"><table><thead><tr><th>Date</th><th>Follow-up</th><th className="num">Weight</th><th>Condition</th><th>Note</th><th>Next</th><th>By</th><th /></tr></thead><tbody>
      {(fu as any[]).map(r => <tr key={r.id}><td className="nowrap">{fdateY(r.date)}</td><td><b>{r.stage}</b></td><td className="num">{r.weight ? nf(+r.weight) + ' kg' : '—'}</td>
        <td><span className={'pill ' + (r.status === 'Good' ? 'p-good' : r.status === 'Complication' ? 'p-bad' : 'p-warn')}>{r.status || '—'}</span></td><td style={{ whiteSpace: 'pre-wrap', minWidth: 220 }}>{r.note}</td><td className="nowrap small">{r.next_date ? fdateY(r.next_date) : '—'}</td><td className="small">{r.by_name}</td>
        <td>{can && <button className="iconbtn sm" aria-label="Remove" onClick={() => del(r)}><Icon n="x" s={13} /></button>}</td></tr>)}
      {!fu.length && <tr><td colSpan={8}><div className="empty">No follow-ups yet</div></td></tr>}</tbody></table></div></div>
  </div>;
}

function Finance({ P, svc }: { P: Pkg; svc: string }) {
  const { me, role, doc, ref, toast, log } = useApp(); const inv = useInvalidate();
  const { data: costs = [] } = useRows<any>('surgery_costs', { filters: [['package_id', 'eq', P.id]], order: [['created_at']] });
  const { data: disc = [] } = useRows<any>('discounts', { filters: [['patient_id', 'eq', P.patient_id], ['status', 'eq', 'Approved']] });
  const { data: team = [] } = useRows<any>('team_members');
  const can = !!role && ['admin', 'subadmin', 'accountant'].includes(role);
  const d = (disc as any[]).filter(x => (x.reason || '').includes(svc)).reduce((s, x) => s + +x.amount, 0);
  const price = +P.price, net = price - d, cost = (costs as any[]).reduce((s, x) => s + +x.amount, 0), paid = (costs as any[]).filter(x => x.paid).reduce((s, x) => s + +x.amount, 0);
  const [f, setF] = useState({ party: 'Surgeon', item: '', amount: '' });
  const add = async (rows: any[]) => { try { for (const r of rows) await insert('surgery_costs', { id: newId('SC'), package_id: P.id, by_name: me?.name, ...r }); log('Surgery cost', P.id); inv('surgery_costs'); toast(rows.length > 1 ? `${rows.length} lines added` : 'Line added'); } catch (e: any) { toast(e.message, 'err'); } };
  const fill = () => { const nm = (id?: string | null) => (team as any[]).find(t => t.id === id); const rows: any[] = [{ party: 'Surgeon', item: doc(P.doctor_id).name, amount: 0 }];
    if (P.hospital_id) rows.push({ party: 'Hospital', item: ref.hospitals.find(h => h.id === P.hospital_id)?.name, amount: 0 });
    if (nm(P.anaesthesia_id)) rows.push({ party: 'Anaesthesia', item: nm(P.anaesthesia_id).name, amount: +nm(P.anaesthesia_id).fee || 0 });
    if (nm(P.lab_id)) rows.push({ party: 'Lab', item: nm(P.lab_id).name, amount: +nm(P.lab_id).fee || 0 });
    (P.assistant_ids || []).forEach(id => nm(id) && rows.push({ party: 'Assistant', item: nm(id).name, amount: +nm(id).fee || 0 }));
    add(rows.filter(r => !(costs as any[]).some(c => c.party === r.party && c.item === r.item))); };
  const setAmt = async (r: any, v: string) => { if (+v === +r.amount) return; try { await update('surgery_costs', r.id, { amount: +v || 0 }); inv('surgery_costs'); } catch (e: any) { toast(e.message, 'err'); } };
  const togglePaid = async (r: any) => { try { await update('surgery_costs', r.id, { paid: !r.paid, paid_at: !r.paid ? today() : null }); inv('surgery_costs'); } catch (e: any) { toast(e.message, 'err'); } };
  const del = async (r: any) => { try { await remove('surgery_costs', r.id); inv('surgery_costs'); } catch (e: any) { toast(e.message, 'err'); } };
  return <div>
    <div className="sg-fin">
      <div><span>Surgery price</span><b>{money(price)}</b></div><div><span>Discounts</span><b>{d ? '−' + money(d) : '0'}</b></div><div><span>Net revenue</span><b>{money(net)}</b></div>
      <div><span>Costs (team, hospital…)</span><b>{money(cost)}</b><em>{money(paid)} paid · {money(cost - paid)} to pay</em></div>
      <div className={'big ' + (net - cost >= 0 ? 'pos' : 'neg')}><span>Clinic net</span><b>{money(net - cost)}</b><em>{net ? Math.round((net - cost) / net * 100) : 0}% of revenue</em></div>
    </div>
    <div className="card flush"><div className="tablewrap"><table><thead><tr><th>Who</th><th>Name / item</th><th className="num">Amount (EGP)</th><th className="num">Share</th><th>Paid out</th><th /></tr></thead><tbody>
      {(costs as any[]).map(r => <tr key={r.id}><td><b>{r.party}</b></td><td>{r.item || '—'}</td>
        <td className="num">{can ? <input className="sg-amt" type="number" defaultValue={+r.amount} onBlur={e => setAmt(r, e.target.value)} /> : nf(+r.amount)}</td><td className="num small">{net ? Math.round(+r.amount / net * 100) : 0}%</td>
        <td>{can ? <label className="check"><input type="checkbox" checked={r.paid} onChange={() => togglePaid(r)} /> {r.paid ? `Paid ${r.paid_at ? fdateY(r.paid_at) : ''}` : 'Not yet'}</label> : r.paid ? 'Paid' : 'Not yet'}</td>
        <td>{can && <button className="iconbtn sm" aria-label="Remove line" onClick={() => del(r)}><Icon n="x" s={13} /></button>}</td></tr>)}
      {!costs.length && <tr><td colSpan={6}><div className="empty">No cost lines yet{can ? ' · use "Fill from the team" to start' : ''}</div></td></tr>}
    </tbody>{costs.length > 0 && <tfoot><tr><td colSpan={2}><b>Total costs</b></td><td className="num"><b>{nf(cost)}</b></td><td className="num small">{net ? Math.round(cost / net * 100) : 0}%</td><td colSpan={2} /></tr></tfoot>}</table></div></div>
    {can && <div className="card sg-add"><button className="btn" onClick={fill}><Icon n="patients" s={14} />Fill from the team</button><span className="small muted">or add a line:</span>
      <select value={f.party} onChange={e => setF({ ...f, party: e.target.value })}>{PARTIES.map(x => <option key={x}>{x}</option>)}</select>
      <input placeholder="Name / item" value={f.item} onChange={e => setF({ ...f, item: e.target.value })} />
      <input type="number" placeholder="Amount" value={f.amount} onChange={e => setF({ ...f, amount: e.target.value })} style={{ width: 120 }} />
      <button className="btn pri" disabled={!f.amount} onClick={() => { add([{ party: f.party, item: f.item || null, amount: +f.amount }]); setF({ ...f, item: '', amount: '' }); }}>Add</button></div>}
  </div>;
}
