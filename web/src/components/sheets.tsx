import type React from 'react';
// The clinic's paper sheets on screen: intake, bariatric questionnaire, nutrition follow-up, lab follow-up, weight sheet.
import { Fragment, useEffect, useMemo, useState } from 'react';
import { useApp } from '../lib/app';
import { insert, newId, update, useInvalidate, useRows } from '../lib/db';
import { fdateY, nf, short, today } from '../lib/format';
import { ans, LAB_ITEMS, labOut, missing, RATE, rangeTxt, SHEETS, type F, type Sec, type SheetKind } from '../lib/sheets';
import { LAB_TPS, lastSurgery, monthsSince } from '../lib/visits';
import type { Appointment, Patient } from '../lib/types';
import { Field, Icon, Modal } from './ui';

export interface FormRow { id: string; patient_id: string; appointment_id: string | null; kind: string; date: string; timepoint: string | null; data: any; by_name: string | null; created_at: string; updated_at?: string }

// ---------- filling a sheet ----------
function Yn({ v, set }: { v: string; set: (v: string) => void }) {
  return <div className="yn">{['Yes', 'No'].map(x => <button key={x} type="button" className={(v === x ? 'on ' : '') + (x === 'Yes' ? 'y' : 'n')} onClick={() => set(v === x ? '' : x)}>{x}</button>)}</div>;
}
function Chips({ o, v, set }: { o: string[]; v: string[]; set: (v: string[]) => void }) {
  const flip = (x: string) => { const none = x === 'None'; set(v.includes(x) ? v.filter(y => y !== x) : none ? ['None'] : [...v.filter(y => y !== 'None'), x]); };
  return <div className="shc">{o.map(x => <button key={x} type="button" className={v.includes(x) ? 'on' : ''} onClick={() => flip(x)}>{v.includes(x) && <Icon n="check" s={12} />}{x}</button>)}</div>;
}
function TableIn({ cols, v, set }: { cols: string[]; v: string[][]; set: (v: string[][]) => void }) {
  const rows = v.length ? v : [cols.map(() => '')];
  const put = (i: number, j: number, x: string) => set(rows.map((r, k) => k === i ? r.map((c, m) => m === j ? x : c) : r));
  return <div className="sht"><table><thead><tr>{cols.map(c => <th key={c}>{c}</th>)}<th /></tr></thead><tbody>
    {rows.map((r, i) => <tr key={i}>{cols.map((c, j) => <td key={c}><input value={r[j] || ''} onChange={e => put(i, j, e.target.value)} aria-label={c} /></td>)}<td><button type="button" className="iconbtn" aria-label="Remove row" onClick={() => set(rows.filter((_, k) => k !== i))}><Icon n="x" s={14} /></button></td></tr>)}
  </tbody></table><button type="button" className="btn sm ghost" onClick={() => set([...rows, cols.map(() => '')])}><Icon n="plus" s={13} />Add row</button></div>;
}
function FieldIn({ f, d, set }: { f: F; d: any; set: (k: string, v: any) => void }) {
  const v = d[f.k];
  if (f.t === 'grid') return <div className="shg"><div className="shg-h"><b>{f.l}</b><button type="button" className="lnk small" onClick={() => f.items!.forEach(([k]) => !d[k] && set(k, 'No'))}>Mark the rest No</button></div>
    <table><tbody>{f.items!.map(([k, l]) => <tr key={k} className={d[k] === 'Yes' ? 'isy' : ''}><td>{l}</td><td style={{ width: 120 }}><Yn v={d[k] || ''} set={x => set(k, x)} /></td></tr>)}</tbody></table></div>;
  const lab = <>{f.l}{f.req && <span className="req"> *</span>}{f.u && <span className="muted"> ({f.u})</span>}</>;
  const input = f.t === 'yn' ? <Yn v={v || ''} set={x => set(f.k, x)} />
    : f.t === 'rate' ? <div className="yn rate">{RATE.map(x => <button key={x} type="button" className={(v === x ? 'on ' : '') + 'r-' + x.toLowerCase()} onClick={() => set(f.k, v === x ? '' : x)}>{x}</button>)}</div>
    : f.t === 'sel' ? <select value={v || ''} onChange={e => set(f.k, e.target.value)}><option value="">Choose…</option>{f.o!.map(o => <option key={o}>{o}</option>)}</select>
    : f.t === 'multi' ? <Chips o={f.o!} v={v || []} set={x => set(f.k, x)} />
    : f.t === 'table' ? <TableIn cols={f.cols!} v={v || []} set={x => set(f.k, x)} />
    : f.t === 'area' ? <textarea rows={2} value={v || ''} placeholder={f.ph} onChange={e => set(f.k, e.target.value)} />
    : <input type={f.t === 'num' ? 'number' : f.t === 'date' ? 'date' : 'text'} value={v ?? ''} placeholder={f.ph} onChange={e => set(f.k, e.target.value)} />;
  return <div className={'shf' + (f.wide || ['multi', 'table', 'area'].includes(f.t) ? ' wide' : '')}><label>{lab}</label>{input}</div>;
}
export function SheetForm({ secs, d, set }: { secs: Sec[]; d: any; set: (k: string, v: any) => void }) {
  return <div className="shform">{secs.map((s, i) => <section key={s.k} className="shs">
    <h3 className="shs-h"><span>{i + 1}</span>{s.l}</h3>
    <div className="shs-b">{s.f.filter(f => !f.show || f.show(d)).map(f => <FieldIn key={f.k} f={f} d={d} set={set} />)}
      <div className="shf wide shnote"><input value={d[s.k + '_note'] || ''} onChange={e => set(s.k + '_note', e.target.value)} placeholder={`Comment on ${s.l.toLowerCase()} (if needed)`} aria-label={`Comment on ${s.l}`} /></div></div>
  </section>)}</div>;
}

// ---------- reading a sheet ----------
export function SheetView({ secs, d }: { secs: Sec[]; d: any }) {
  return <div className="shview">{secs.map(s => {
    const rows: [string, string, string?][] = [];
    s.f.filter(f => !f.show || f.show(d)).forEach(f => {
      if (f.t === 'grid') { const y = f.items!.filter(([k]) => d[k] === 'Yes').map(x => x[1]); const n = f.items!.filter(([k]) => d[k] === 'No').length; if (y.length || n) rows.push([f.l, y.length ? 'Yes: ' + y.join(', ') : 'All no', y.length ? 'y' : 'n']); return; }
      const a = ans(f, d[f.k]); if (a) rows.push([f.l, a, d[f.k] === 'Yes' ? 'y' : '']);
    });
    if (d[s.k + '_note']) rows.push(['Comment', d[s.k + '_note'], 'c']);
    if (!rows.length) return null;
    return <div key={s.k} className="shv"><h4>{s.l}</h4><table><tbody>{rows.map(([l, a, c], i) => <tr key={i} className={c ? 'v-' + c : ''}><th>{l}</th><td>{a.split('\n').map((x, j) => <div key={j}>{x}</div>)}</td></tr>)}</tbody></table></div>;
  })}</div>;
}

// ---------- the modal used everywhere a sheet is filled ----------
export function SheetModal({ P, kind, row, apptId, onClose, onSaved }: { P: Patient; kind: SheetKind; row?: FormRow | null; apptId?: string | null; onClose: () => void; onSaved?: () => void }) {
  const { me, toast, log } = useApp(); const inv = useInvalidate();
  const { data: ib = [] } = useRows<any>('inbody', { filters: [['patient_id', 'eq', P.id]], order: [['date', false]], limit: 1 });
  const seed = () => {
    if (row) return { ...row.data };
    if (kind === 'intake') return { ...(P.intake || {}), height: P.medical?.height || (P.intake || {}).height || '', job: (P.intake || {}).job || '', heard: (P.intake || {}).heard || [] };
    if (kind === 'questionnaire') return { height: P.medical?.height || '', weight: ib[0]?.weight || '', occupation: (P.intake || {}).job || '' };
    return { weight: ib[0]?.date === today() ? ib[0].weight : '' };
  };
  const [d, setD] = useState<any>(seed); const [busy, setBusy] = useState(false); const [touched, setTouched] = useState(false);
  const set = (k: string, v: any) => { setTouched(true); setD((x: any) => ({ ...x, [k]: v })); };
  // the questionnaire is one per patient: open the existing one to edit
  const { data: ex = [] } = useRows<FormRow>('clinic_forms', { filters: [['patient_id', 'eq', P.id], ['kind', 'eq', 'questionnaire']], order: [['created_at', false]], limit: 1 }, kind === 'questionnaire' && !row);
  const [cur, setCur] = useState<FormRow | null | undefined>(row);
  useEffect(() => { if (!row && ex[0] && !touched) { setCur(ex[0]); setD({ ...ex[0].data }); } }, [ex[0]?.id]);
  useEffect(() => { if (!row && !cur && !touched && ib[0] && kind === 'questionnaire' && !d.weight) setD((x: any) => ({ ...x, weight: ib[0].weight })); }, [ib[0]?.id]);
  const S = SHEETS[kind];
  const save = async () => {
    const miss = missing(S.secs, d); if (miss.length) return toast('Fill: ' + miss.join(', '), 'err');
    setBusy(true);
    try {
      const now = new Date().toISOString();
      if (cur) await update('clinic_forms', cur.id, { data: d, updated_at: now, by_name: me?.name });
      else await insert('clinic_forms', { id: newId('CF'), patient_id: P.id, appointment_id: apptId || null, kind, date: today(), data: d, by_name: me?.name, staff_id: me?.id || null });
      if (kind === 'intake') await update('patients', P.id, { intake: { ...(P.intake || {}), ...d }, source: (d.heard || []).join(', ') || P.source, medical: { ...(P.medical || {}), height: d.height || P.medical?.height, chronic: d.chronicYN === 'Yes' ? d.chronic : 'None' } });
      if (kind === 'nutrition' && d.weight && !(ib[0]?.date === today())) await insert('inbody', { id: newId('IB'), patient_id: P.id, date: today(), weight: +d.weight, data: { by: me?.name }, note: 'Nutrition visit' });
      log(`${S.title} saved`, P.name); inv('clinic_forms', 'patients', 'inbody'); toast(`${S.title} saved`); onSaved?.(); onClose();
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  };
  return <Modal wide title={`${S.title} · ${P.name}`} onClose={onClose} footer={<><span className="muted small" style={{ marginInlineEnd: 'auto' }}>Only fill what applies. Every part has a comment box.</span><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" disabled={busy} onClick={save}><Icon n="check" />Save</button></>}>
    <SheetForm secs={S.secs} d={d} set={set} />
  </Modal>;
}

// ---------- lab follow-up sheet ----------
export function LabSheet({ P, canEdit }: { P: Patient; canEdit: boolean }) {
  const { data: rows = [] } = useRows<FormRow>('clinic_forms', { filters: [['patient_id', 'eq', P.id], ['kind', 'eq', 'labs']], order: [['date']] });
  const { data: appts = [] } = useRows<Appointment>('appointments', { filters: [['patient_id', 'eq', P.id]] });
  const [ed, setEd] = useState<{ tp: string; row?: FormRow } | null>(null);
  const fem = P.gender === 'Female';
  const op = lastSurgery(P.id, appts);
  const cols = LAB_TPS.map(t => ({ ...t, row: rows.filter(r => r.timepoint === t.k).pop() }));
  const groups = [...new Set(LAB_ITEMS.map(i => i.grp))];
  const suggest = op ? (monthsSince(op.date) >= 13 ? 'after1y' : monthsSince(op.date) >= 9 ? '1y' : '6m') : 'first';
  return <div>
    <div className="sh-bar"><div><b>Lab results sheet</b><span className="muted small"> · results outside the normal range show in red. {op ? `Surgery ${fdateY(op.date)} (month ${monthsSince(op.date)})` : 'No surgery yet'}</span></div>
      {canEdit && <button className="btn pri sm" onClick={() => setEd({ tp: suggest, row: cols.find(c => c.k === suggest)?.row })}><Icon n="plus" s={13} />Enter results</button>}</div>
    <div className="card flush"><div className="tablewrap"><table className="labsheet"><thead><tr><th>Test</th><th className="small">Normal</th>{cols.map(c => <th key={c.k}><div className="ls-h"><span>{c.label}</span>{c.row ? <em>{short(c.row.date)}</em> : <em className="muted">not done</em>}{canEdit && <button className="lnk small" onClick={() => setEd({ tp: c.k, row: c.row })}>{c.row ? 'Edit' : 'Add'}</button>}</div></th>)}</tr></thead>
      <tbody>{groups.map(g => <Fragment key={g}><tr className="ls-g"><td colSpan={2 + cols.length}>{g}</td></tr>
        {LAB_ITEMS.filter(i => i.grp === g).map(it => <tr key={it.k}><td><b>{it.l}</b> <span className="muted small">{it.u}</span></td><td className="small muted num">{rangeTxt(it, fem)}</td>
          {cols.map(c => { const v = c.row?.data?.v?.[it.k]; const o = labOut(it, v, fem); return <td key={c.k} className={'num ' + (o ? 'ls-bad' : '')}>{v ?? <span className="muted">—</span>}{o && <span className="ls-f">{o === 'L' ? '▼ low' : '▲ high'}</span>}</td>; })}</tr>)}
      </Fragment>)}
        <tr className="ls-g"><td colSpan={2 + cols.length}>Treatment given / comments</td></tr>
        <tr><td colSpan={2} className="small muted">Comments</td>{cols.map(c => <td key={c.k} className="small">{c.row?.data?.comment || <span className="muted">—</span>}{c.row?.data?.outside && <div className="tag" style={{ marginTop: 4 }}>Done outside</div>}</td>)}</tr>
      </tbody></table></div></div>
    {ed && <LabModal P={P} tp={ed.tp} row={ed.row} onClose={() => setEd(null)} />}
  </div>;
}
export function LabModal({ P, tp: tp0, row, apptId, onClose }: { P: Patient; tp: string; row?: FormRow; apptId?: string | null; onClose: () => void }) {
  const { me, toast, log } = useApp(); const inv = useInvalidate();
  const { data: all = [] } = useRows<FormRow>('clinic_forms', { filters: [['patient_id', 'eq', P.id], ['kind', 'eq', 'labs']] });
  const [tp, setTp] = useState(tp0); const cur = row && row.timepoint === tp ? row : all.filter(r => r.timepoint === tp).pop();
  const [v, setV] = useState<Record<string, string>>(cur?.data?.v || {}); const [date, setDate] = useState(cur?.date || today());
  const [comment, setComment] = useState(cur?.data?.comment || ''); const [outside, setOutside] = useState(!!cur?.data?.outside);
  const fem = P.gender === 'Female';
  const pickTp = (x: string) => { setTp(x); const r = all.filter(y => y.timepoint === x).pop(); setV(r?.data?.v || {}); setDate(r?.date || today()); setComment(r?.data?.comment || ''); setOutside(!!r?.data?.outside); };
  const save = async () => {
    const vals = Object.fromEntries(Object.entries(v).filter(([, x]) => x !== '' && x != null));
    if (!Object.keys(vals).length) return toast('Enter at least one result', 'err');
    try {
      const data = { v: vals, comment, outside };
      if (cur) await update('clinic_forms', cur.id, { data, date, by_name: me?.name, updated_at: new Date().toISOString() });
      else await insert('clinic_forms', { id: newId('CF'), patient_id: P.id, appointment_id: apptId || null, kind: 'labs', timepoint: tp, date, data, by_name: me?.name, staff_id: me?.id || null });
      const bad = LAB_ITEMS.filter(i => labOut(i, vals[i.k], fem)).map(i => i.l);
      log('Lab sheet saved', `${P.name} · ${LAB_TPS.find(t => t.k === tp)?.label}`); inv('clinic_forms'); toast(bad.length ? `Saved · outside the range: ${bad.join(', ')}` : 'Saved · all within range'); onClose();
    } catch (e: any) { toast(e.message, 'err'); }
  };
  const groups = [...new Set(LAB_ITEMS.map(i => i.grp))];
  return <Modal wide title={`Lab results · ${P.name}`} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" onClick={save}><Icon n="check" />Save results</button></>}>
    <div className="grid3"><Field label="Follow-up"><select value={tp} onChange={e => pickTp(e.target.value)}>{LAB_TPS.map(t => <option key={t.k} value={t.k}>{t.label}</option>)}</select></Field>
      <Field label="Date of the results"><input type="date" value={date} onChange={e => setDate(e.target.value)} /></Field>
      <Field label="Where"><div className="yn"><button type="button" className={!outside ? 'on' : ''} onClick={() => setOutside(false)}>In the clinic</button><button type="button" className={outside ? 'on' : ''} onClick={() => setOutside(true)}>Outside lab</button></div></Field></div>
    <div className="lab-in">{groups.map(g => <div key={g} className="lab-g"><h4>{g}</h4>
      <table><tbody>{LAB_ITEMS.filter(i => i.grp === g).map(it => { const o = labOut(it, v[it.k], fem); return <tr key={it.k} className={o ? 'ls-bad' : ''}><td>{it.l}</td><td style={{ width: 110 }}><input type="number" step="any" value={v[it.k] ?? ''} onChange={e => setV({ ...v, [it.k]: e.target.value })} aria-label={it.l} /></td><td className="small muted">{it.u}</td><td className="small muted num">{rangeTxt(it, fem)}</td><td className="small" style={{ width: 54 }}>{o && <b className="ls-f">{o === 'L' ? '▼ low' : '▲ high'}</b>}</td></tr>; })}</tbody></table></div>)}</div>
    <Field label="Treatment given or comments"><textarea rows={2} value={comment} onChange={e => setComment(e.target.value)} placeholder="e.g. Ferritin low: iron injection, repeat in 3 months" /></Field>
  </Modal>;
}

// ---------- weight sheet ----------
export function WeightSheet({ P, canEdit }: { P: Patient; canEdit: boolean }) {
  const { me, toast, ref } = useApp(); const inv = useInvalidate();
  const { data: ib = [] } = useRows<any>('inbody', { filters: [['patient_id', 'eq', P.id]], order: [['date']] });
  const { data: appts = [] } = useRows<Appointment>('appointments', { filters: [['patient_id', 'eq', P.id]] });
  const op = lastSurgery(P.id, appts);
  const [f, setF] = useState({ date: today(), weight: '', note: '' });
  const add = async () => { if (!f.weight) return toast('Write the weight', 'err'); try { await insert('inbody', { id: newId('IB'), patient_id: P.id, date: f.date, weight: +f.weight, data: { by: me?.name }, note: f.note || null }); inv('inbody'); setF({ date: today(), weight: '', note: '' }); toast('Weight added'); } catch (e: any) { toast(e.message, 'err'); } };
  const first = ib[0]?.weight; const atOp = op ? [...ib].filter((x: any) => x.date <= op.date).pop()?.weight || first : null;
  return <div>
    <div className="ws-h card"><div><span>Patient</span><b>{P.name}</b></div><div><span>Operation</span><b>{op ? ref.services.find(s => s.id === op.service_id)?.name || 'Surgery' : '—'}</b></div><div><span>Operation date</span><b>{op ? fdateY(op.date) : '—'}</b></div><div><span>Lost since {op ? 'surgery' : 'first visit'}</span><b>{ib.length > 1 ? nf((op ? atOp : first) - ib[ib.length - 1].weight) + ' kg' : '—'}</b></div></div>
    <div className="card flush"><table><thead><tr><th>Date</th>{op && <th>Since surgery</th>}<th className="num">Weight (kg)</th><th className="num">Change</th><th>Notes</th></tr></thead><tbody>
      {(ib as any[]).map((x, i) => { const ch = i ? +x.weight - +ib[i - 1].weight : null; return <tr key={x.id}><td>{fdateY(x.date)}</td>{op && <td className="small muted">{x.date >= op.date ? `month ${monthsSince(op.date, x.date)}` : 'before'}</td>}<td className="num"><b>{nf(x.weight)}</b></td><td className={'num ' + (ch == null ? '' : ch <= 0 ? 'good' : 'bad')}>{ch == null ? '—' : (ch > 0 ? '+' : '') + nf(ch)}</td><td className="small">{x.note || <span className="muted">—</span>}</td></tr>; })}
      {!ib.length && <tr><td colSpan={5}><div className="empty">No weights yet.</div></td></tr>}
      {canEdit && <tr className="ws-add"><td><input type="date" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} aria-label="Date" /></td>{op && <td />}<td><input type="number" step="0.1" placeholder="kg" value={f.weight} onChange={e => setF({ ...f, weight: e.target.value })} aria-label="Weight" /></td><td /><td><div className="row" style={{ gap: 6 }}><input placeholder="Notes" value={f.note} onChange={e => setF({ ...f, note: e.target.value })} aria-label="Notes" /><button className="btn sm pri" onClick={add}>Add</button></div></td></tr>}
    </tbody></table></div>
  </div>;
}

// ---------- the "Clinic sheets" tab in the patient file ----------
const SUB: [string, string][] = [['intake', 'Intake form'], ['questionnaire', 'Questionnaire'], ['weight', 'Weight sheet'], ['labs', 'Lab follow-up'], ['nutrition', 'Nutrition follow-up']];
export function PatientSheets({ P, extra = [], start }: { P: Patient; extra?: [string, string, React.ReactNode][]; start?: string }) {
  const { clinicalWrite, role } = useApp();
  const canEdit = clinicalWrite || role === 'reception' || role === 'lab' || role === 'nutrition';
  const [sub, setSub] = useState(start || 'questionnaire');
  const { data: rows = [] } = useRows<FormRow>('clinic_forms', { filters: [['patient_id', 'eq', P.id]], order: [['date', false], ['created_at', false]] });
  const [m, setM] = useState<{ kind: SheetKind; row?: FormRow | null } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const cnt = (k: string) => k === 'weight' || extra.some(x => x[0] === k) ? null : rows.filter(r => r.kind === k).length;
  const list = rows.filter(r => r.kind === sub);
  const intakeRow = useMemo(() => ({ id: '', patient_id: P.id, appointment_id: null, kind: 'intake', date: P.created_at?.slice(0, 10), timepoint: null, data: P.intake || {}, by_name: null, created_at: P.created_at } as FormRow), [P]);
  return <div>
    <div className="sh-tabs">{[...SUB, ...extra.map(([k, l]) => [k, l] as [string, string])].map(([k, l]) => <button key={k} className={sub === k ? 'on' : ''} onClick={() => setSub(k)}>{l}{cnt(k) ? <em>{cnt(k)}</em> : null}</button>)}</div>
    {extra.map(([k, , el]) => sub === k ? <div key={k}>{el}</div> : null)}
    {sub === 'weight' && <WeightSheet P={P} canEdit={canEdit} />}
    {sub === 'labs' && <LabSheet P={P} canEdit={canEdit} />}
    {sub === 'intake' && <div className="card"><div className="sh-bar"><b>Intake form (استمارة تعارف)</b>{canEdit && <button className="btn sm pri" onClick={() => setM({ kind: 'intake', row: rows.find(r => r.kind === 'intake') || null })}><Icon n="edit" s={13} />Edit</button>}</div>
      <div className="shview"><div className="shv"><h4>File</h4><table><tbody><tr><th>Name</th><td>{P.name}</td></tr><tr><th>Mobile</th><td>{P.phone}</td></tr><tr><th>File number</th><td>{P.file_no || '—'}</td></tr><tr><th>Heard about us from</th><td>{P.source || '—'}</td></tr></tbody></table></div></div>
      <SheetView secs={SHEETS.intake.secs} d={(rows.find(r => r.kind === 'intake') || intakeRow).data} /></div>}
    {(sub === 'questionnaire' || sub === 'nutrition') && <>
      <div className="sh-bar"><div><b>{SHEETS[sub as SheetKind].title}</b><span className="muted small"> · {sub === 'questionnaire' ? "filled by the doctor's assistant on the first visit" : 'filled by nutrition on every follow-up'}</span></div>
        {canEdit && <button className="btn sm pri" onClick={() => setM({ kind: sub as SheetKind, row: sub === 'questionnaire' ? list[0] || null : null })}><Icon n={sub === 'questionnaire' && list[0] ? 'edit' : 'plus'} s={13} />{sub === 'questionnaire' && list[0] ? 'Edit questionnaire' : sub === 'questionnaire' ? 'Fill questionnaire' : 'New nutrition visit'}</button>}</div>
      {sub === 'nutrition' && list.length > 0 && <div className="card flush" style={{ marginBottom: 12 }}><table><thead><tr><th>Date</th><th className="num">Weight</th><th>Lost</th><th>Compliance</th><th>Symptoms</th><th>By</th><th /></tr></thead><tbody>
        {list.map(r => <tr key={r.id} className={open === r.id ? 'sel' : ''}><td>{fdateY(r.date)}</td><td className="num">{r.data.weight ? nf(r.data.weight) + ' kg' : '—'}</td><td className="small">{r.data.lost ? `${r.data.lost} kg${r.data.weeks ? ` / ${r.data.weeks} wk` : ''}` : '—'}</td>
          <td><div className="rt-row">{([['cNutrition', 'Nutrition'], ['cVitamins', 'Vitamins'], ['cActivity', 'Activity']] as const).map(([k, l]) => <span key={k} className={'rt r-' + String(r.data[k] || 'none').toLowerCase()}>{l}: {r.data[k] || '—'}</span>)}</div></td><td className="small">{(r.data.git || []).join(', ') || '—'}</td><td className="small">{r.by_name}</td>
          <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}><button className="btn sm" onClick={() => setOpen(open === r.id ? null : r.id)}>{open === r.id ? 'Close' : 'View'}</button>{canEdit && <button className="btn sm ghost" onClick={() => setM({ kind: 'nutrition', row: r })}>Edit</button>}</td></tr>)}</tbody></table></div>}
      {sub === 'questionnaire' && list[0] && <div className="card"><div className="small muted" style={{ marginBottom: 8 }}>Filled {fdateY(list[0].date)} by {list[0].by_name}{list[0].updated_at && list[0].updated_at.slice(0, 10) !== list[0].created_at.slice(0, 10) ? ` · last edited ${short(list[0].updated_at)}` : ''}</div><QBrief d={list[0].data} /><SheetView secs={SHEETS.questionnaire.secs} d={list[0].data} /></div>}
      {sub === 'nutrition' && open && <div className="card"><SheetView secs={SHEETS.nutrition.secs} d={list.find(r => r.id === open)?.data || {}} /></div>}
      {!list.length && <div className="card empty"><p>Not filled yet.</p></div>}
    </>}
    {m && <SheetModal P={P} kind={m.kind} row={m.row} onClose={() => setM(null)} />}
  </div>;
}

/** The questionnaire's bottom line, for the doctor. */
export function QBrief({ d, compact }: { d: any; compact?: boolean }) {
  const ys = SHEETS.questionnaire.secs.flatMap(s => s.f).flatMap(f => f.t === 'grid' ? f.items!.filter(([k]) => d[k] === 'Yes').map(x => x[1].replace(/ \(.*\)$/, '')) : f.t === 'yn' && d[f.k] === 'Yes' && ['diabetes', 'thyroid', 'allergy', 'prevSurgery', 'balloon'].includes(f.k) ? [f.l] : []);
  return <div className={'qb' + (compact ? ' compact' : '')}>
    <div className="qb-top"><div><span>Most likely candidate for</span><b>{d.candidate || '—'}</b></div>{d.interestLevel && <div><span>Patient</span><b>{d.interestLevel}</b></div>}{(d.weight && d.height) ? <div><span>BMI</span><b>{(+d.weight / Math.pow(+d.height / 100, 2)).toFixed(1)}</b></div> : null}</div>
    {d.conclusion && <p><b>Conclusion:</b> {d.conclusion}</p>}
    {d.forDoctor && <p className="qb-dr"><b>For Dr. Ahmed:</b> {d.forDoctor}</p>}
    {ys.length > 0 && <div className="qb-y">{ys.map(y => <span key={y}>{y}</span>)}</div>}
  </div>;
}
