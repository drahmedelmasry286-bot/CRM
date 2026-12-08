// Diet module: ready templates the doctor can edit, a plan for each patient (copied from a template and
// changed for that patient), check-ins (weight + how well they followed it), and a printable / WhatsApp diet sheet.
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../lib/app';
import { insert, newId, remove, update, useInvalidate, useRows } from '../lib/db';
import { addDays, age, daysBetween, fdateY, nf, today } from '../lib/format';
import type { Patient } from '../lib/types';
import { Field, Icon, Modal } from './ui';
import { waNumber } from './clinic2';

export const DIET_KINDS = ['Post-op', 'Pre-op', 'Weight loss', 'Low carb', 'Keto', 'Diabetic', 'High protein', 'Maintenance', 'Other'];
export interface Item { food: string; qty?: string; note?: string }
export interface Meal { slot: string; time?: string; items: Item[] }
export interface Plan { description?: string; duration_days?: number | null; calories?: number | null; protein_g?: number | null; carbs_g?: number | null; fat_g?: number | null; water_l?: number | null; meals: Meal[]; rules: string[]; avoid: string[]; supplements: string[] }
export const planOf = (t: any): Plan => ({ description: t.description || '', duration_days: t.duration_days ?? null, calories: t.calories ?? null, protein_g: t.protein_g ?? null, carbs_g: t.carbs_g ?? null, fat_g: t.fat_g ?? null, water_l: t.water_l ?? null, meals: JSON.parse(JSON.stringify(t.meals || [])), rules: [...(t.rules || [])], avoid: [...(t.avoid || [])], supplements: [...(t.supplements || [])] });
export const canEditDiet = (role?: string | null) => !!role && ['admin', 'subadmin', 'doctor', 'drassist', 'nurse'].includes(role);
const KIND_C: Record<string, string> = { 'Post-op': 'k-post', 'Pre-op': 'k-pre', 'Weight loss': 'k-wl', 'Low carb': 'k-lc', Keto: 'k-keto', Diabetic: 'k-dm', 'High protein': 'k-hp', Maintenance: 'k-mt', Other: 'k-ot' };
export const KindTag = ({ k }: { k?: string | null }) => k ? <span className={'dk ' + (KIND_C[k] || 'k-ot')}>{k}</span> : null;

/* ---------------- macros strip ---------------- */
export function Macros({ p }: { p: Plan }) {
  const tot = (+(p.protein_g || 0)) * 4 + (+(p.carbs_g || 0)) * 4 + (+(p.fat_g || 0)) * 9 || 1;
  return <div className="dmac">
    <div className="dmac-k"><b>{p.calories ? nf(+p.calories) : '—'}</b><span>kcal / day</span></div>
    <div className="dmac-k"><b>{p.protein_g ?? '—'}<small>g</small></b><span>Protein</span></div>
    <div className="dmac-k"><b>{p.carbs_g ?? '—'}<small>g</small></b><span>Carbs</span></div>
    <div className="dmac-k"><b>{p.fat_g ?? '—'}<small>g</small></b><span>Fat</span></div>
    <div className="dmac-k"><b>{p.water_l ?? '—'}<small>L</small></b><span>Water</span></div>
    <div className="dmac-bar" title="Share of calories"><i className="p" style={{ width: (+(p.protein_g || 0)) * 4 / tot * 100 + '%' }} /><i className="c" style={{ width: (+(p.carbs_g || 0)) * 4 / tot * 100 + '%' }} /><i className="f" style={{ width: (+(p.fat_g || 0)) * 9 / tot * 100 + '%' }} /></div>
  </div>;
}

/* ---------------- read-only plan ---------------- */
export function PlanView({ p }: { p: Plan }) {
  return <div className="dplan">
    {p.description && <p className="dplan-d">{p.description}</p>}
    <Macros p={p} />
    <div className="dmeals">{p.meals.map((m, i) => <div key={i} className="dmeal"><div className="dmeal-h"><b>{m.slot}</b>{m.time && <span>{m.time}</span>}</div>
      <ul>{m.items.map((it, j) => <li key={j}><span>{it.food}</span>{it.qty && <em>{it.qty}</em>}{it.note && <small>{it.note}</small>}</li>)}</ul></div>)}</div>
    <div className="dlists">
      {p.rules.length > 0 && <div className="dlx do"><h4>Do</h4><ul>{p.rules.map((r, i) => <li key={i}>{r}</li>)}</ul></div>}
      {p.avoid.length > 0 && <div className="dlx dont"><h4>Avoid</h4><ul>{p.avoid.map((r, i) => <li key={i}>{r}</li>)}</ul></div>}
      {p.supplements.length > 0 && <div className="dlx sup"><h4>Supplements</h4><ul>{p.supplements.map((r, i) => <li key={i}>{r}</li>)}</ul></div>}
    </div>
  </div>;
}

/* ---------------- editor: used for templates and for a patient's own plan ---------------- */
function Lines({ label, v, set, ph }: { label: string; v: string[]; set: (x: string[]) => void; ph: string }) {
  return <Field label={label}><div className="dlines">{v.map((x, i) => <div key={i} className="dline"><input value={x} onChange={e => set(v.map((y, j) => j === i ? e.target.value : y))} /><button type="button" className="iconbtn sm" aria-label="Remove" onClick={() => set(v.filter((_, j) => j !== i))}><Icon n="x" s={12} /></button></div>)}
    <button type="button" className="btn sm ghost" onClick={() => set([...v, ''])}><Icon n="plus" s={13} />{ph}</button></div></Field>;
}
export function PlanEditor({ p, set }: { p: Plan; set: (p: Plan) => void }) {
  const n = (k: keyof Plan) => (e: any) => set({ ...p, [k]: e.target.value === '' ? null : +e.target.value });
  const setMeal = (i: number, m: Meal) => set({ ...p, meals: p.meals.map((x, j) => j === i ? m : x) });
  const move = (i: number, d: number) => { const a = [...p.meals]; const j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; set({ ...p, meals: a }); };
  return <div className="ded">
    <Field label="Short description (shown to the patient)"><textarea rows={2} value={p.description || ''} onChange={e => set({ ...p, description: e.target.value })} /></Field>
    <div className="ded-n">
      <Field label="Calories / day"><input type="number" value={p.calories ?? ''} onChange={n('calories')} /></Field>
      <Field label="Protein (g)"><input type="number" value={p.protein_g ?? ''} onChange={n('protein_g')} /></Field>
      <Field label="Carbs (g)"><input type="number" value={p.carbs_g ?? ''} onChange={n('carbs_g')} /></Field>
      <Field label="Fat (g)"><input type="number" value={p.fat_g ?? ''} onChange={n('fat_g')} /></Field>
      <Field label="Water (L)"><input type="number" step="0.5" value={p.water_l ?? ''} onChange={n('water_l')} /></Field>
      <Field label="Duration (days)"><input type="number" value={p.duration_days ?? ''} onChange={n('duration_days')} placeholder="ongoing" /></Field>
    </div>
    <div className="ded-h"><h3>Meals</h3><button type="button" className="btn sm" onClick={() => set({ ...p, meals: [...p.meals, { slot: 'Meal', time: '', items: [{ food: '', qty: '' }] }] })}><Icon n="plus" s={13} />Add meal</button></div>
    {p.meals.map((m, i) => <div key={i} className="ded-m">
      <div className="ded-mh"><input className="ded-slot" value={m.slot} onChange={e => setMeal(i, { ...m, slot: e.target.value })} placeholder="Breakfast" /><input className="ded-time" value={m.time || ''} onChange={e => setMeal(i, { ...m, time: e.target.value })} placeholder="08:00" />
        <div className="grow" /><button type="button" className="iconbtn sm" aria-label="Move up" onClick={() => move(i, -1)}>↑</button><button type="button" className="iconbtn sm" aria-label="Move down" onClick={() => move(i, 1)}>↓</button><button type="button" className="iconbtn sm" aria-label="Remove meal" onClick={() => set({ ...p, meals: p.meals.filter((_, j) => j !== i) })}><Icon n="x" s={13} /></button></div>
      {m.items.map((it, j) => <div key={j} className="ded-i"><input value={it.food} placeholder="Food" onChange={e => setMeal(i, { ...m, items: m.items.map((x, k) => k === j ? { ...x, food: e.target.value } : x) })} /><input value={it.qty || ''} placeholder="Amount" onChange={e => setMeal(i, { ...m, items: m.items.map((x, k) => k === j ? { ...x, qty: e.target.value } : x) })} /><input value={it.note || ''} placeholder="Note" onChange={e => setMeal(i, { ...m, items: m.items.map((x, k) => k === j ? { ...x, note: e.target.value } : x) })} />
        <button type="button" className="iconbtn sm" aria-label="Remove item" onClick={() => setMeal(i, { ...m, items: m.items.filter((_, k) => k !== j) })}><Icon n="x" s={12} /></button></div>)}
      <button type="button" className="btn sm ghost" onClick={() => setMeal(i, { ...m, items: [...m.items, { food: '', qty: '' }] })}><Icon n="plus" s={13} />Add food</button>
    </div>)}
    <div className="grid3"><Lines label="Do" v={p.rules} set={x => set({ ...p, rules: x })} ph="Add rule" /><Lines label="Avoid" v={p.avoid} set={x => set({ ...p, avoid: x })} ph="Add item" /><Lines label="Supplements" v={p.supplements} set={x => set({ ...p, supplements: x })} ph="Add supplement" /></div>
  </div>;
}
const clean = (p: Plan): Plan => ({ ...p, meals: p.meals.filter(m => m.slot.trim()).map(m => ({ ...m, items: m.items.filter(i => i.food.trim()) })), rules: p.rules.filter(x => x.trim()), avoid: p.avoid.filter(x => x.trim()), supplements: p.supplements.filter(x => x.trim()) });

export function TemplateModal({ t, onClose }: { t?: any; onClose: () => void }) {
  const { me, toast, log } = useApp(); const inv = useInvalidate();
  const [name, setName] = useState(t?.name || ''); const [kind, setKind] = useState(t?.kind || 'Weight loss'); const [phase, setPhase] = useState(t?.phase || ''); const [active, setActive] = useState(t?.active !== false);
  const [p, setP] = useState<Plan>(t ? planOf(t) : { meals: [{ slot: 'Breakfast', time: '08:00', items: [{ food: '', qty: '' }] }, { slot: 'Lunch', time: '14:00', items: [{ food: '', qty: '' }] }, { slot: 'Dinner', time: '20:00', items: [{ food: '', qty: '' }] }], rules: [], avoid: [], supplements: [] });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!name.trim()) return toast('Write the template name', 'err');
    const c = clean(p); setBusy(true);
    try {
      const row = { name: name.trim(), kind, phase: phase || null, active, description: c.description || null, duration_days: c.duration_days, calories: c.calories, protein_g: c.protein_g, carbs_g: c.carbs_g, fat_g: c.fat_g, water_l: c.water_l, meals: c.meals, rules: c.rules, avoid: c.avoid, supplements: c.supplements, updated_by: me?.name, updated_at: new Date().toISOString() };
      if (t?.id) await update('diet_templates', t.id, row); else await insert('diet_templates', { id: newId('DT'), ...row, created_by: me?.name });
      log(t?.id ? 'Edited diet template' : 'New diet template', row.name); inv('diet_templates'); toast('Diet template saved'); onClose();
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  };
  return <Modal wide title={t?.id ? 'Edit diet template' : 'New diet template'} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" disabled={busy} onClick={save}>Save template</button></>}>
    <div className="grid3"><Field label="Name"><input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Weight loss · 1400 kcal" /></Field>
      <Field label="Type"><select value={kind} onChange={e => setKind(e.target.value)}>{DIET_KINDS.map(k => <option key={k}>{k}</option>)}</select></Field>
      <Field label="Stage / phase (optional)"><input value={phase} onChange={e => setPhase(e.target.value)} placeholder="e.g. Stage 2 · Full liquids" /></Field></div>
    <label className="check" style={{ marginBottom: 10 }}><input type="checkbox" checked={active} onChange={e => setActive(e.target.checked)} /> Show this template when assigning diets</label>
    <PlanEditor p={p} set={setP} />
  </Modal>;
}

/* ---------------- assign a diet to a patient ---------------- */
export function AssignDietModal({ P, onClose, edit }: { P: Patient; onClose: () => void; edit?: any }) {
  const { me, toast, log } = useApp(); const inv = useInvalidate();
  const { data: tpl = [] } = useRows<any>('diet_templates', { filters: [['active', 'eq', true]], order: [['sort'], ['name']] });
  const { data: cur = [] } = useRows<any>('patient_diets', { filters: [['patient_id', 'eq', P.id], ['status', 'eq', 'Active']] });
  const [tid, setTid] = useState(edit?.template_id || ''); const [kind, setKind] = useState('');
  const [p, setP] = useState<Plan | null>(edit ? { meals: [], rules: [], avoid: [], supplements: [], ...edit.plan } : null);
  const [name, setName] = useState(edit?.name || ''); const [start, setStart] = useState(edit?.start_date || today()); const [notes, setNotes] = useState(edit?.notes || ''); const [busy, setBusy] = useState(false);
  const pick = (t: any) => { setTid(t.id); setName(t.name); setP(planOf(t)); };
  const L = tpl.filter((t: any) => !kind || t.kind === kind);
  const save = async () => {
    if (!p) return toast('Choose a template or start from blank', 'err'); if (!name.trim()) return toast('Write the plan name', 'err');
    const c = clean(p); const t = tpl.find((x: any) => x.id === tid); const end = c.duration_days ? addDays(start, +c.duration_days - 1) : null; setBusy(true);
    try {
      if (edit) { await update('patient_diets', edit.id, { name: name.trim(), start_date: start, end_date: end, plan: c, notes: notes || null, updated_at: new Date().toISOString() }); log('Edited patient diet', `${P.name} · ${name}`); toast('Diet plan saved'); }
      else {
        for (const o of cur as any[]) await update('patient_diets', o.id, { status: 'Done', end_date: today(), stop_reason: 'Moved to a new plan' });
        await insert('patient_diets', { id: newId('PD'), patient_id: P.id, template_id: tid || null, name: name.trim(), kind: t?.kind || null, phase: t?.phase || null, start_date: start, end_date: end, status: 'Active', plan: c, notes: notes || null, by_name: me?.name });
        log('Started diet', `${P.name} · ${name}`); toast(`${name} started for ${P.name}`);
      }
      inv('patient_diets'); onClose();
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  };
  return <Modal wide title={edit ? 'Edit diet plan · ' + P.name : 'Start a diet · ' + P.name} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button>{p && <button className="btn pri" disabled={busy} onClick={save}>{edit ? 'Save plan' : 'Start diet'}</button>}</>}>
    {!edit && <>
      <div className="ded-h"><h3>1 · Choose a ready template</h3><button type="button" className="btn sm ghost" onClick={() => { setTid(''); setName('Custom diet'); setP({ meals: [{ slot: 'Breakfast', time: '08:00', items: [{ food: '', qty: '' }] }], rules: [], avoid: [], supplements: [] }); }}>Start from blank</button></div>
      <div className="perseg" style={{ marginBottom: 8, flexWrap: 'wrap' }}><button type="button" className={!kind ? 'on' : ''} onClick={() => setKind('')}>All</button>{DIET_KINDS.filter(k => tpl.some((t: any) => t.kind === k)).map(k => <button type="button" key={k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{k}</button>)}</div>
      <div className="dpick">{L.map((t: any) => <button type="button" key={t.id} className={'dpick-c' + (tid === t.id ? ' on' : '')} onClick={() => pick(t)}><KindTag k={t.kind} /><b>{t.name}</b><span>{[t.calories ? `${nf(t.calories)} kcal` : '', t.protein_g ? `${t.protein_g} g protein` : '', t.duration_days ? `${t.duration_days} days` : 'ongoing'].filter(Boolean).join(' · ')}</span></button>)}</div>
      {cur.length > 0 && <p className="small" style={{ color: '#b4540f' }}>{P.name.split(' ')[0]} is on “{(cur as any[])[0].name}”. Starting a new diet ends that one.</p>}
    </>}
    {p && <>
      <div className="ded-h"><h3>{edit ? 'Plan' : '2 · Change it for this patient'}</h3></div>
      <div className="grid3"><Field label="Plan name"><input value={name} onChange={e => setName(e.target.value)} /></Field><Field label="Start date"><input type="date" value={start} onChange={e => setStart(e.target.value)} /></Field><Field label="Note for the patient (optional)"><input value={notes} onChange={e => setNotes(e.target.value)} placeholder="e.g. Avoid milk, lactose intolerant" /></Field></div>
      <PlanEditor p={p} set={setP} />
      <p className="small muted">Changes here are for {P.name.split(' ')[0]} only. The template stays as it is.</p>
    </>}
  </Modal>;
}

/* ---------------- printable sheet + WhatsApp ---------------- */
const esc = (x: any) => String(x ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' } as any)[c]);
export function dietSheet(P: Patient, d: any, clinic: string, doctor: string) {
  const p: Plan = d.plan || {};
  const meals = (p.meals || []).map(m => `<div class="m"><h3>${esc(m.slot)}${m.time ? `<span>${esc(m.time)}</span>` : ''}</h3><ul>${(m.items || []).map(i => `<li><b>${esc(i.food)}</b>${i.qty ? ` — ${esc(i.qty)}` : ''}${i.note ? `<em>${esc(i.note)}</em>` : ''}</li>`).join('')}</ul></div>`).join('');
  const list = (t: string, a: string[], c: string) => a?.length ? `<div class="l ${c}"><h4>${t}</h4><ul>${a.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '';
  return `<div class="ds"><header><img src="/logo.png" alt="" onerror="this.style.display='none'"><div><h1>${esc(clinic)}</h1><p>Diet plan · نظام غذائي</p></div></header>
  <section class="pt"><div><span>Patient</span><b>${esc(P.name)}</b></div><div><span>Age</span><b>${P.dob ? age(P.dob) + ' y' : '—'}</b></div><div><span>From</span><b>${esc(fdateY(d.start_date))}</b></div><div><span>To</span><b>${d.end_date ? esc(fdateY(d.end_date)) : 'Ongoing'}</b></div></section>
  <h2>${esc(d.name)}</h2>${p.description ? `<p class="dsc">${esc(p.description)}</p>` : ''}
  <div class="mac">${[['kcal', p.calories], ['Protein g', p.protein_g], ['Carbs g', p.carbs_g], ['Fat g', p.fat_g], ['Water L', p.water_l]].map(([l, v]) => `<div><b>${v ?? '—'}</b><span>${l}</span></div>`).join('')}</div>
  <div class="ms">${meals}</div><div class="ls">${list('Do', p.rules, 'do')}${list('Avoid', p.avoid, 'xavoid')}${list('Supplements', p.supplements, 'sp')}</div>
  ${d.notes ? `<p class="nt"><b>Note:</b> ${esc(d.notes)}</p>` : ''}<footer><div class="sig"><span></span><b>${esc(doctor)}</b></div></footer></div>`;
}
const DS_CSS = `.ds{font-family:Inter,Segoe UI,Tahoma,sans-serif;color:#1d2340;max-width:760px;margin:0 auto;padding:28px 34px;background:#fff;border:1px solid #e3e6f2;border-radius:14px;box-sizing:border-box}
.ds header{display:flex;gap:14px;align-items:center;padding-bottom:12px;border-bottom:3px solid #1e2a5a}.ds header img{height:50px}.ds h1{margin:0;font-size:20px;color:#1e2a5a}.ds header p{margin:2px 0 0;color:#6b7290;font-size:12.5px}
.ds .pt{display:grid;grid-template-columns:2fr 1fr 1.3fr 1.3fr;gap:8px;margin:14px 0;padding:10px 12px;background:#f5f6fc;border-radius:10px}.ds .pt span{display:block;font-size:10px;color:#7a809c;text-transform:uppercase}.ds .pt b{font-size:13.5px}
.ds h2{margin:6px 0 2px;font-size:18px}.ds .dsc{margin:0 0 10px;color:#4a5070;font-size:13px}
.ds .mac{display:grid;grid-template-columns:repeat(5,1fr);gap:8px;margin:8px 0 14px}.ds .mac div{border:1px solid #e3e6f2;border-radius:10px;padding:6px 8px;text-align:center}.ds .mac b{display:block;font-size:16px}.ds .mac span{font-size:10.5px;color:#7a809c}
.ds .ms{display:grid;grid-template-columns:1fr 1fr;gap:10px}.ds .m{border:1px solid #e3e6f2;border-radius:10px;padding:8px 12px;break-inside:avoid}.ds .m h3{margin:0 0 4px;font-size:14px;color:#1e2a5a;display:flex;justify-content:space-between}.ds .m h3 span{color:#7a809c;font-weight:500;font-size:12px}
.ds ul{margin:0;padding-left:18px}.ds li{font-size:12.5px;margin:2px 0}.ds li em{display:block;color:#7a809c;font-style:normal;font-size:11.5px}
.ds .ls{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:12px}.ds .l{border-radius:10px;padding:8px 12px}.ds .l h4{margin:0 0 4px;font-size:13px}.ds .do{background:#e8f6ef}.ds .xavoid{background:#fdecef}.ds .sp{background:#eef1fd}
.ds .nt{margin:12px 0 0;font-size:13px}.ds footer{margin-top:24px}.ds .sig{margin-left:auto;width:220px;text-align:center}.ds .sig span{display:block;height:34px;border-bottom:1.5px solid #1d2340}.ds .sig b{display:block;margin-top:5px}`;
export function DietSheetModal({ P, d, onClose }: { P: Patient; d: any; onClose: () => void }) {
  const { ref, doc, toast, log } = useApp();
  const clinic = ref.settings.clinic_name || 'Dr. Ahmed El Masry Clinic'; const doctor = d.by_name || doc(P.doctor_id).name;
  const html = dietSheet(P, d, clinic, doctor);
  const print = () => { const w = window.open('', '_blank'); if (!w) return toast('Allow pop-ups to print', 'err'); w.document.write(`<html><head><title>Diet · ${esc(P.name)}</title><style>${DS_CSS}@page{size:A4;margin:10mm}@media print{.ds{border:0}}body{margin:0;padding:14px}</style></head><body>${html}<script>setTimeout(()=>window.print(),300)</script></body></html>`); w.document.close(); log('Printed diet', P.name); };
  const wa = () => { const p: Plan = d.plan || {}; const n = waNumber(P.phone); if (!n) return toast('The patient has no mobile number', 'err');
    const txt = [`*${clinic}*`, `النظام الغذائي / Diet plan: *${d.name}*`, `${P.name} · من ${fdateY(d.start_date)}${d.end_date ? ' إلى ' + fdateY(d.end_date) : ''}`, p.calories ? `${p.calories} kcal · ${p.protein_g ?? '-'} g protein · ${p.water_l ?? '-'} L water` : '', '',
      ...(p.meals || []).flatMap(m => [`*${m.slot}*${m.time ? ' (' + m.time + ')' : ''}`, ...(m.items || []).map(i => `• ${i.food}${i.qty ? ' — ' + i.qty : ''}`), '']),
      p.rules?.length ? '✅ ' + p.rules.join('\n✅ ') : '', p.avoid?.length ? '\n❌ ' + p.avoid.join('\n❌ ') : '', p.supplements?.length ? '\n💊 ' + p.supplements.join('\n💊 ') : '', d.notes ? '\n' + d.notes : '', '', doctor].filter(x => x !== '').join('\n');
    window.open(`https://wa.me/${n}?text=${encodeURIComponent(txt)}`, '_blank'); log('Sent diet on WhatsApp', P.name); };
  return <Modal wide title="Diet sheet" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Close</button><button className="btn" onClick={wa}><Icon n="whatsapp" />Send on WhatsApp</button><button className="btn pri" onClick={print}><Icon n="file" />Print</button></>}>
    <style>{DS_CSS}</style><div dangerouslySetInnerHTML={{ __html: html }} /></Modal>;
}

/* ---------------- the patient's Diet tab ---------------- */
export function PatientDiet({ P }: { P: Patient }) {
  const { role, me, toast, log } = useApp(); const inv = useInvalidate(); const can = canEditDiet(role);
  const { data: ds = [] } = useRows<any>('patient_diets', { filters: [['patient_id', 'eq', P.id]], order: [['start_date', false], ['created_at', false]] });
  const { data: ck = [] } = useRows<any>('diet_checkins', { filters: [['patient_id', 'eq', P.id]], order: [['date', false]] });
  const [m, setM] = useState<any>(null);
  const cur = ds.find((d: any) => d.status === 'Active'); const past = ds.filter((d: any) => d !== cur);
  const end = async (d: any, status: 'Done' | 'Stopped', reason = '') => { try { await update('patient_diets', d.id, { status, end_date: today(), stop_reason: reason || null }); log(`Diet ${status.toLowerCase()}`, P.name); inv('patient_diets'); toast(status === 'Done' ? 'Diet marked finished' : 'Diet stopped'); } catch (e: any) { toast(e.message, 'err'); } };
  const day = cur ? daysBetween(cur.start_date, today()) + 1 : 0; const len = cur?.plan?.duration_days;
  const cks = cur ? ck.filter((c: any) => c.patient_diet_id === cur.id) : [];
  return <div>
    {!cur && <div className="card dempty"><div><h2>No diet plan running</h2><p className="muted">Start one from a ready template (after-surgery stages, weight loss, low carb, keto…) and change it for {P.name.split(' ')[0]}.</p></div>{can && <button className="btn pri" onClick={() => setM({ k: 'new' })}><Icon n="plus" />Start a diet</button>}</div>}
    {cur && <div className="card dcur">
      <div className="dcur-h"><div><KindTag k={cur.kind} />{cur.phase && <span className="small muted"> {cur.phase}</span>}<h2>{cur.name}</h2><span className="small muted">Started {fdateY(cur.start_date)} by {cur.by_name || '—'}{cur.end_date ? ` · ends ${fdateY(cur.end_date)}` : ' · ongoing'}</span></div>
        <div className="dcur-a"><button className="btn" onClick={() => setM({ k: 'sheet', d: cur })}><Icon n="file" s={14} />Print · WhatsApp</button>{can && <><button className="btn" onClick={() => setM({ k: 'edit', d: cur })}><Icon n="note" s={14} />Edit</button><button className="btn" onClick={() => setM({ k: 'ck', d: cur })}><Icon n="plus" s={14} />Check-in</button><button className="btn" onClick={() => setM({ k: 'new' })}>Next diet</button><button className="btn ghost" onClick={() => end(cur, 'Done')}>Finish</button><button className="btn ghost" onClick={() => setM({ k: 'stop', d: cur, r: '' })}>Stop</button></>}</div></div>
      {len ? <div className="dprog"><div><i style={{ width: Math.min(100, day / len * 100) + '%' }} /></div><span>Day {Math.min(day, len)} of {len}{day > len ? ' · time to move to the next stage' : ''}</span></div> : <div className="dprog"><span>Day {day}</span></div>}
      {cur.notes && <div className="dnote"><Icon n="note" s={14} />{cur.notes}</div>}
      <PlanView p={{ meals: [], rules: [], avoid: [], supplements: [], ...cur.plan }} />
      <div className="ded-h" style={{ marginTop: 16 }}><h3>Check-ins</h3></div>
      <CheckinTable rows={cks} canDel={can} />
    </div>}
    {past.length > 0 && <div className="card flush" style={{ marginTop: 14 }}><div className="card-h" style={{ padding: '14px 16px 0' }}><h2>Earlier diets</h2></div><div className="tablewrap"><table><thead><tr><th>Diet</th><th>From</th><th>To</th><th>Status</th><th>Check-ins</th><th /></tr></thead><tbody>
      {past.map((d: any) => <tr key={d.id}><td><b>{d.name}</b><div><KindTag k={d.kind} /></div></td><td className="small">{fdateY(d.start_date)}</td><td className="small">{d.end_date ? fdateY(d.end_date) : '—'}</td><td><span className={'pill ' + (d.status === 'Done' ? 'p-good' : d.status === 'Stopped' ? 'p-bad' : 'p-info')}>{d.status}</span>{d.stop_reason && <div className="small muted">{d.stop_reason}</div>}</td><td className="small">{ck.filter((c: any) => c.patient_diet_id === d.id).length}</td><td style={{ textAlign: 'right' }}><button className="btn sm" onClick={() => setM({ k: 'sheet', d })}>View</button></td></tr>)}
    </tbody></table></div></div>}
    {m?.k === 'new' && <AssignDietModal P={P} onClose={() => setM(null)} />}
    {m?.k === 'edit' && <AssignDietModal P={P} edit={m.d} onClose={() => setM(null)} />}
    {m?.k === 'sheet' && <DietSheetModal P={P} d={m.d} onClose={() => setM(null)} />}
    {m?.k === 'stop' && <Modal title="Stop the diet" onClose={() => setM(null)} footer={<><button className="btn" onClick={() => setM(null)}>Cancel</button><button className="btn danger" disabled={!m.r.trim()} onClick={() => { end(m.d, 'Stopped', m.r.trim()); setM(null); }}>Stop diet</button></>}><Field label="Why is it stopped? (required)"><textarea rows={2} autoFocus value={m.r} onChange={e => setM({ ...m, r: e.target.value })} /></Field></Modal>}
    {m?.k === 'ck' && <CheckinModal P={P} d={m.d} me={me?.name} onClose={() => setM(null)} />}
  </div>;
}

function CheckinTable({ rows, canDel }: { rows: any[]; canDel: boolean }) {
  const { toast } = useApp(); const inv = useInvalidate();
  const first = rows.length ? rows[rows.length - 1] : null;
  if (!rows.length) return <div className="empty small">No check-ins yet. Add one at each follow-up: weight and how well the diet was followed.</div>;
  return <div className="tablewrap"><table><thead><tr><th>Date</th><th className="num">Weight</th><th className="num">Change</th><th>Followed the diet</th><th>Note</th><th>By</th><th /></tr></thead><tbody>
    {rows.map((r: any) => { const d = first && r.weight && first.weight && r !== first ? +(+r.weight - +first.weight).toFixed(1) : null; return <tr key={r.id}><td className="small nowrap">{fdateY(r.date)}</td><td className="num">{r.weight ? `${r.weight} kg` : '—'}</td><td className="num">{d != null ? <b className={d < 0 ? 'pos' : 'neg'}>{d > 0 ? '+' : ''}{d} kg</b> : '—'}</td>
      <td>{r.adherence ? <span className="dstars" title={`${r.adherence} of 5`}>{'★'.repeat(r.adherence)}<i>{'★'.repeat(5 - r.adherence)}</i></span> : '—'}</td><td style={{ minWidth: 200 }}>{r.note}</td><td className="small">{r.by_name}</td>
      <td>{canDel && <button className="iconbtn sm" aria-label="Remove" onClick={async () => { try { await remove('diet_checkins', r.id); inv('diet_checkins'); } catch (e: any) { toast(e.message, 'err'); } }}><Icon n="x" s={12} /></button>}</td></tr>; })}
  </tbody></table></div>;
}

function CheckinModal({ P, d, me, onClose }: { P: Patient; d: any; me?: string; onClose: () => void }) {
  const { toast, log } = useApp(); const inv = useInvalidate();
  const [date, setDate] = useState(today()); const [w, setW] = useState(''); const [a, setA] = useState(4); const [note, setNote] = useState('');
  const save = async () => { try { await insert('diet_checkins', { id: newId('DC'), patient_diet_id: d.id, patient_id: P.id, date, weight: w ? +w : null, adherence: a, note: note || null, by_name: me }); log('Diet check-in', P.name); inv('diet_checkins'); toast('Check-in saved'); onClose(); } catch (e: any) { toast(e.message, 'err'); } };
  return <Modal title={'Diet check-in · ' + P.name} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" onClick={save}>Save</button></>}>
    <div className="grid2"><Field label="Date"><input type="date" value={date} onChange={e => setDate(e.target.value)} /></Field><Field label="Weight (kg)"><input type="number" step="0.1" value={w} onChange={e => setW(e.target.value)} /></Field></div>
    <Field label="How well did the patient follow the diet?"><div className="dstar-pick">{[1, 2, 3, 4, 5].map(n => <button key={n} type="button" className={n <= a ? 'on' : ''} onClick={() => setA(n)} aria-label={`${n} of 5`}>★</button>)}<span className="small muted">{['', 'Not at all', 'A little', 'Half the time', 'Mostly', 'Fully'][a]}</span></div></Field>
    <Field label="Note"><textarea rows={3} value={note} onChange={e => setNote(e.target.value)} placeholder="Hunger, side effects, what to change…" /></Field>
  </Modal>;
}

/* ---------------- Diet plans page pieces ---------------- */
export function TemplatesGrid() {
  const { role, toast, log, me } = useApp(); const inv = useInvalidate(); const can = canEditDiet(role);
  const { data: tpl = [] } = useRows<any>('diet_templates', { order: [['sort'], ['name']] });
  const { data: used = [] } = useRows<any>('patient_diets', { select: 'id,template_id,status' });
  const [kind, setKind] = useState(''); const [q, setQ] = useState(''); const [m, setM] = useState<any>(null);
  const L = tpl.filter((t: any) => (!kind || t.kind === kind) && (!q || t.name.toLowerCase().includes(q.toLowerCase())));
  const dup = async (t: any) => { try { const { id, created_at, updated_at, ...rest } = t; void id; void created_at; void updated_at; await insert('diet_templates', { ...rest, id: newId('DT'), name: t.name + ' (copy)', created_by: me?.name }); inv('diet_templates'); toast('Template copied'); log('Copied diet template', t.name); } catch (e: any) { toast(e.message, 'err'); } };
  const del = async (t: any) => { try { await remove('diet_templates', t.id); inv('diet_templates'); toast('Template deleted'); log('Deleted diet template', t.name); setM(null); } catch (e: any) { toast(e.message, 'err'); } };
  return <div>
    <div className="card dbar"><input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder={`Search ${tpl.length} templates`} />
      <div className="perseg" style={{ flexWrap: 'wrap' }}><button className={!kind ? 'on' : ''} onClick={() => setKind('')}>All</button>{DIET_KINDS.filter(k => tpl.some((t: any) => t.kind === k)).map(k => <button key={k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{k} <span className="muted">{tpl.filter((t: any) => t.kind === k).length}</span></button>)}</div>
      {can && <button className="btn pri" onClick={() => setM({ k: 'edit' })}><Icon n="plus" />New template</button>}</div>
    <div className="dgrid">{L.map((t: any) => { const n = (used as any[]).filter(u => u.template_id === t.id && u.status === 'Active').length; return <div key={t.id} className={'card dcard' + (t.active ? '' : ' off')}>
      <div className="dcard-h"><KindTag k={t.kind} />{!t.active && <span className="pill">Hidden</span>}{n > 0 && <span className="small muted">{n} patient{n > 1 ? 's' : ''} on it</span>}</div>
      <h3>{t.name}</h3>{t.phase && <div className="small muted">{t.phase}</div>}
      <p className="small">{t.description}</p>
      <div className="dcard-k"><span><b>{t.calories ? nf(t.calories) : '—'}</b> kcal</span><span><b>{t.protein_g ?? '—'}</b> g protein</span><span><b>{(t.meals || []).length}</b> meals</span><span><b>{t.duration_days || '∞'}</b> days</span></div>
      <div className="dcard-a"><button className="btn sm" onClick={() => setM({ k: 'view', t })}>View</button>{can && <><button className="btn sm" onClick={() => setM({ k: 'edit', t })}><Icon n="note" s={13} />Edit</button><button className="btn sm ghost" onClick={() => dup(t)}>Copy</button><button className="iconbtn sm" aria-label="Delete template" onClick={() => setM({ k: 'del', t })}><Icon n="x" s={13} /></button></>}</div>
    </div>; })}
      {!L.length && <div className="card empty" style={{ gridColumn: '1/-1' }}>No templates{tpl.length ? ' match' : ' yet. Run migration 0016 in Supabase to get the ready templates.'}</div>}</div>
    {m?.k === 'del' && <Modal title="Delete template" onClose={() => setM(null)} footer={<><button className="btn" onClick={() => setM(null)}>Cancel</button><button className="btn danger" onClick={() => del(m.t)}>Delete</button></>}><p>Delete <b>{m.t.name}</b>? Patients already on it keep their own plan. This can't be undone.</p></Modal>}
    {m?.k === 'edit' && <TemplateModal t={m.t} onClose={() => setM(null)} />}
    {m?.k === 'view' && <Modal wide title={m.t.name} onClose={() => setM(null)} footer={<>{can && <button className="btn" onClick={() => setM({ k: 'edit', t: m.t })}><Icon n="note" s={14} />Edit</button>}<button className="btn pri" onClick={() => setM(null)}>Close</button></>}><PlanView p={planOf(m.t)} /></Modal>}
  </div>;
}

export function ActivePlans() {
  const { data: ds = [] } = useRows<any>('patient_diets', { filters: [['status', 'eq', 'Active']], order: [['start_date', false]] });
  const pids = [...new Set(ds.map((d: any) => d.patient_id))] as string[];
  const { data: pats = [] } = useRows<any>('patients', { select: 'id,name,file_no,phone', filters: [['id', 'in', pids]] }, pids.length > 0);
  const { data: ck = [] } = useRows<any>('diet_checkins', { filters: [['patient_id', 'in', pids]], order: [['date', false]] }, pids.length > 0);
  const [kind, setKind] = useState(''); const [f, setF] = useState('');
  const rows = useMemo(() => ds.map((d: any) => { const p = pats.find((x: any) => x.id === d.patient_id); const len = d.plan?.duration_days; const day = daysBetween(d.start_date, today()) + 1; const last = ck.find((c: any) => c.patient_diet_id === d.id); return { d, p, len, day, last, over: len && day > len, quiet: !last || daysBetween(last.date, today()) > 14 }; }), [ds, pats, ck]);
  const L = rows.filter(r => (!kind || r.d.kind === kind) && (!f || (f === 'over' ? r.over : r.quiet)));
  return <div>
    <div className="card dbar"><div className="perseg" style={{ flexWrap: 'wrap' }}><button className={!kind ? 'on' : ''} onClick={() => setKind('')}>All types</button>{DIET_KINDS.filter(k => ds.some((d: any) => d.kind === k)).map(k => <button key={k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{k}</button>)}</div>
      <div className="perseg"><button className={!f ? 'on' : ''} onClick={() => setF('')}>Everyone <span className="muted">{rows.length}</span></button><button className={f === 'over' ? 'on' : ''} onClick={() => setF('over')}>Stage time is up <span className="muted">{rows.filter(r => r.over).length}</span></button><button className={f === 'quiet' ? 'on' : ''} onClick={() => setF('quiet')}>No check-in for 2 weeks <span className="muted">{rows.filter(r => r.quiet).length}</span></button></div></div>
    <div className="card flush"><div className="tablewrap"><table><thead><tr><th>Patient</th><th>Diet</th><th>Started</th><th>Progress</th><th>Last check-in</th><th /></tr></thead><tbody>
      {L.map(({ d, p, len, day, last, over }) => <tr key={d.id}><td><Link className="plink" to={`/patients/${d.patient_id}?tab=diet`}><b>{p?.name || '—'}</b></Link><div className="small muted">{p?.file_no}</div></td><td><b>{d.name}</b><div><KindTag k={d.kind} /></div></td><td className="small">{fdateY(d.start_date)}</td>
        <td>{len ? <><div className="bl-p" style={{ width: 120 }}><i style={{ width: Math.min(100, day / len * 100) + '%' }} /></div><span className={'small ' + (over ? 'tbad' : 'muted')}>Day {Math.min(day, len)} of {len}{over ? ' · move to next stage' : ''}</span></> : <span className="small muted">Day {day} · ongoing</span>}</td>
        <td className="small">{last ? `${fdateY(last.date)}${last.weight ? ` · ${last.weight} kg` : ''}` : <span className="tbad">None yet</span>}</td>
        <td style={{ textAlign: 'right' }}><Link className="btn sm" to={`/patients/${d.patient_id}?tab=diet`}>Open</Link></td></tr>)}
      {!L.length && <tr><td colSpan={6}><div className="empty">No patients on a diet{f || kind ? ' match' : ' yet'}</div></td></tr>}</tbody></table></div></div>
  </div>;
}
