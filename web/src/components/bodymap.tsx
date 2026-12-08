// Body measurements placed on a body figure (enter them on the picture, or read them there),
// and the before / after photo gallery with a side-by-side compare.
import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useApp } from '../lib/app';
import { insert, newId, remove, useInvalidate, useRows } from '../lib/db';
import { fdateY, today } from '../lib/format';
import type { Patient } from '../lib/types';
import { Field, Icon, Modal } from './ui';

// [key, label, point on the body (x,y in a 600×620 box), side of the label, label y]
export const SPOTS: [string, string, number, number, 'l' | 'r', number][] = [
  ['neck', 'Neck', 300, 112, 'l', 70], ['chest', 'Chest', 300, 180, 'l', 150], ['rightArm', 'Right arm', 212, 222, 'l', 230], ['waist', 'Waist', 300, 292, 'l', 310], ['rightThigh', 'Right thigh', 262, 440, 'l', 430],
  ['upperAbs', 'Upper abdomen', 300, 240, 'r', 150], ['leftArm', 'Left arm', 388, 222, 'r', 230], ['lowerAbs', 'Lower abdomen', 300, 330, 'r', 310], ['hips', 'Hips', 300, 372, 'r', 380], ['leftThigh', 'Left thigh', 338, 440, 'r', 450],
];
const FIG = `<g fill="#e7eaf6" stroke="#b9c0dc" stroke-width="2">
  <circle cx="300" cy="62" r="34"/><path d="M286 94h28v22h-28z"/>
  <path d="M232 128q68-22 136 0l22 40q6 70-14 130 10 40 12 80H212q2-40 12-80-20-60-14-130z"/>
  <path d="M232 132q-30 8-38 40l-24 120q-4 26 8 52l14 40 16-6-8-44q-4-20 4-40l26-86z"/><path d="M368 132q30 8 38 40l24 120q4 26-8 52l-14 40-16-6 8-44q4-20-4-40l-26-86z"/>
  <path d="M214 376h84l-6 120-6 100h-36l-8-100q-30-60-28-120z"/><path d="M302 376h84q2 60-28 120l-8 100h-36l-6-100z"/></g>`;

export function BodyMap({ v, prev, onChange, unit = 'cm' }: { v: Record<string, any>; prev?: Record<string, any> | null; onChange?: (k: string, x: string) => void; unit?: string }) {
  return <div className="bm">
    <svg viewBox="0 0 600 620" className="bm-svg" aria-hidden="true">
      <g dangerouslySetInnerHTML={{ __html: FIG }} />
      {SPOTS.map(([k, , x, y, side, ly]) => { const has = onChange || (v[k] !== '' && v[k] != null); if (!has) return null; const ex = side === 'l' ? 168 : 432; return <g key={k}>
        <path d={`M${x} ${y} L${side === 'l' ? x - 18 : x + 18} ${y} L${ex} ${ly}`} fill="none" stroke="#5563de" strokeWidth="1.5" strokeDasharray="3 3" />
        <circle cx={x} cy={y} r="5" fill="#5563de" /></g>; })}
    </svg>
    {SPOTS.map(([k, l, , , side, ly]) => { const val = v[k]; const p = prev?.[k]; const d = val !== '' && val != null && p != null && p !== '' ? +(+val - +p).toFixed(1) : null;
      if (!onChange && (val === '' || val == null)) return null;
      return <div key={k} className={'bm-l ' + side} style={{ top: `${ly / 620 * 100}%` }}>
        <span>{l}</span>
        {onChange ? <label><input type="number" inputMode="decimal" value={val || ''} onChange={e => onChange(k, e.target.value)} placeholder="—" aria-label={l} /><em>{unit}</em></label>
          : <b>{val} <em>{unit}</em></b>}
        {d != null && d !== 0 && <i className={d < 0 ? 'down' : 'up'}>{d > 0 ? '+' : '−'}{Math.abs(d)}</i>}
      </div>; })}
  </div>;
}

/* ---------------- before / after photos ---------------- */
function useSigned(path?: string | null) {
  const [u, setU] = useState('');
  useEffect(() => { let live = true; if (!path) { setU(''); return; } supabase.storage.from('patient-files').createSignedUrl(path, 3600).then(({ data }) => live && data && setU(data.signedUrl)); return () => { live = false; }; }, [path]);
  return u;
}
function Img({ path, alt }: { path: string; alt: string }) { const u = useSigned(path); return u ? <img src={u} alt={alt} /> : <div className="ph-ph">Loading…</div>; }

export function PhotosView({ P }: { P: Patient }) {
  const { role, toast, log } = useApp(); const inv = useInvalidate();
  const { data: ph = [] } = useRows<any>('patient_photos', { filters: [['patient_id', 'eq', P.id]], order: [['date'], ['created_at']] });
  const [add, setAdd] = useState(false); const [kind, setKind] = useState(''); const [a, setA] = useState(''); const [b, setB] = useState('');
  const can = !!role && ['admin', 'subadmin', 'doctor', 'drassist', 'nurse', 'nurseassist', 'reception'].includes(role);
  const before = ph.filter((x: any) => x.kind === 'Before'), after = ph.filter((x: any) => x.kind !== 'Before');
  useEffect(() => { if (!a && before.length) setA(before[0].id); if (!b && after.length) setB(after[after.length - 1].id); }, [ph.length]);
  const A = ph.find((x: any) => x.id === a), B = ph.find((x: any) => x.id === b);
  const del = async (x: any) => { try { await remove('patient_photos', x.id); inv('patient_photos'); toast('Photo removed'); log('Removed photo', P.name); } catch (e: any) { toast(e.message, 'err'); } };
  const L = ph.filter((x: any) => !kind || x.kind === kind);
  const lbl = (x: any) => `${x.kind}${x.view ? ' · ' + x.view : ''} · ${fdateY(x.date)}${x.weight ? ` · ${x.weight} kg` : ''}`;
  return <div>
    <div className="card rsbar"><div className="perseg">{['', 'Before', 'After', 'Progress'].map(k => <button key={k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{k || 'All'} <span className="muted">{ph.filter((x: any) => !k || x.kind === k).length}</span></button>)}</div><div className="grow" />{can && <button className="btn pri" onClick={() => setAdd(true)}><Icon n="plus" />Add photos</button>}</div>
    {A && B && <div className="card ph-cmp"><div className="ph-cmp-h"><h2>Before & after</h2>
      <select value={a} onChange={e => setA(e.target.value)}>{ph.map((x: any) => <option key={x.id} value={x.id}>{lbl(x)}</option>)}</select><span>→</span>
      <select value={b} onChange={e => setB(e.target.value)}>{ph.map((x: any) => <option key={x.id} value={x.id}>{lbl(x)}</option>)}</select></div>
      <div className="ph-two"><figure><Img path={A.path} alt="Before" /><figcaption><b>{A.kind}</b> {fdateY(A.date)}{A.weight ? ` · ${A.weight} kg` : ''}</figcaption></figure>
        <figure><Img path={B.path} alt="After" /><figcaption><b>{B.kind}</b> {fdateY(B.date)}{B.weight ? ` · ${B.weight} kg` : ''}{A.weight && B.weight ? <em className={+B.weight < +A.weight ? 'dg' : 'tbad'}> {+B.weight < +A.weight ? '−' : '+'}{Math.abs(+(+B.weight - +A.weight).toFixed(1))} kg</em> : null}</figcaption></figure></div></div>}
    <div className="ph-grid">{L.map((x: any) => <figure key={x.id} className="card ph-c"><Img path={x.path} alt={x.kind} /><figcaption><span className={'pill ' + (x.kind === 'Before' ? 'p-warn' : x.kind === 'After' ? 'p-good' : 'p-info')}>{x.kind}</span> {x.view && <span className="small">{x.view}</span>}<div className="small muted">{fdateY(x.date)}{x.weight ? ` · ${x.weight} kg` : ''}{x.note ? ' · ' + x.note : ''}</div></figcaption>
      {can && <button className="iconbtn sm ph-x" aria-label="Remove photo" onClick={() => del(x)}><Icon n="x" s={13} /></button>}</figure>)}
      {!L.length && <div className="card empty" style={{ gridColumn: '1/-1' }}>No photos yet{can ? ' · add the before photos first' : ''}</div>}</div>
    {add && <AddPhotos P={P} onClose={() => setAdd(false)} first={!before.length} />}
  </div>;
}

function AddPhotos({ P, onClose, first }: { P: Patient; onClose: () => void; first: boolean }) {
  const { me, toast, log } = useApp(); const inv = useInvalidate();
  const [kind, setKind] = useState(first ? 'Before' : 'After'); const [view, setView] = useState('Front'); const [date, setDate] = useState(today()); const [w, setW] = useState(''); const [note, setNote] = useState(''); const [files, setFiles] = useState<File[]>([]); const [busy, setBusy] = useState(false);
  const urls = useMemo(() => files.map(f => URL.createObjectURL(f)), [files]); useEffect(() => () => urls.forEach(URL.revokeObjectURL), [urls]);
  const save = async () => {
    if (!files.length) return toast('Choose at least one photo', 'err');
    setBusy(true);
    try {
      for (const f of files) { const path = `${P.id}/photos/${Date.now()}-${f.name.replace(/[^\w.\-]/g, '_')}`; const { error } = await supabase.storage.from('patient-files').upload(path, f); if (error) throw error;
        await insert('patient_photos', { id: newId('PH'), patient_id: P.id, kind, view, date, weight: w ? +w : null, path, note: note || null, by_name: me?.name }); }
      log(`Added ${kind.toLowerCase()} photos`, P.name); inv('patient_photos'); toast(`${files.length} photo${files.length > 1 ? 's' : ''} added`); onClose();
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  };
  return <Modal title="Add photos" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" disabled={busy} onClick={save}>{busy ? 'Uploading…' : 'Save'}</button></>}>
    <div className="perseg" style={{ marginBottom: 12 }}>{['Before', 'After', 'Progress'].map(k => <button key={k} type="button" className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{k}</button>)}</div>
    <div className="grid3"><Field label="View"><select value={view} onChange={e => setView(e.target.value)}><option>Front</option><option>Side</option><option>Back</option><option>Face</option></select></Field>
      <Field label="Date"><input type="date" value={date} onChange={e => setDate(e.target.value)} /></Field><Field label="Weight (kg, optional)"><input type="number" value={w} onChange={e => setW(e.target.value)} /></Field></div>
    <Field label="Note (optional)"><input value={note} onChange={e => setNote(e.target.value)} /></Field>
    <label className="btn" style={{ cursor: 'pointer' }}><Icon n="file" s={15} />Choose photos<input type="file" accept="image/*" multiple hidden onChange={e => setFiles([...files, ...Array.from(e.target.files || [])])} /></label>
    {urls.length > 0 && <div className="ph-prev">{urls.map((u, i) => <div key={i}><img src={u} alt="" /><button type="button" aria-label="Remove" onClick={() => setFiles(files.filter((_, j) => j !== i))}>×</button></div>)}</div>}
  </Modal>;
}
