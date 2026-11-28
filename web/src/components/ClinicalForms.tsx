import { useState } from 'react';
import { useApp } from '../lib/app';
import { insert, newId, useInvalidate } from '../lib/db';
import { today } from '../lib/format';
import type { Patient } from '../lib/types';
import { Field, Modal } from './ui';

const YN = ['', 'No', 'Yes'];
const sel = (v: string, set: (v: string) => void, opts: string[]) => <select value={v} onChange={e => set(e.target.value)}>{opts.map(o => <option key={o} value={o}>{o || '—'}</option>)}</select>;
export function PreopModal({ P, onClose }: { P: Patient; onClose: () => void }) {
  const { me, toast, log } = useApp(); const inv = useInvalidate();
  const [f, setF] = useState<any>({ weight: '', height: P.medical?.height || '', prevSurg: '', balloon: '', interest: 'Sleeve gastrectomy', diabetes: '', hypertension: '', sleepApnea: '', reflux: '', smoker: '', psych: '', conclusion: '', candidate: 'Yes' });
  const s = (k: string) => (v: string) => setF((x: any) => ({ ...x, [k]: v }));
  const save = async () => { if (!f.conclusion.trim()) return toast('Write the conclusion', 'err'); try { await insert('preop_assessments', { id: newId('PQ'), patient_id: P.id, date: today(), by_name: me?.name, signed_by: me?.name, signed_at: new Date().toISOString(), data: { ...f, done: true } }); log('Pre-op assessment', P.name); inv('preop_assessments'); toast('Pre-op assessment signed'); onClose(); } catch (e: any) { toast(e.message, 'err'); } };
  return <Modal wide title="Pre-op assessment" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" onClick={save}>Sign and save</button></>}>
    <div className="grid3">
      <Field label="Weight (kg)"><input type="number" value={f.weight} onChange={e => s('weight')(e.target.value)} /></Field><Field label="Height (cm)"><input type="number" value={f.height} onChange={e => s('height')(e.target.value)} /></Field>
      <Field label="Surgery of interest">{sel(f.interest, s('interest'), ['Sleeve gastrectomy', 'Gastric bypass (RYGB)', 'Mini gastric bypass', 'Intragastric balloon', 'Revision surgery'])}</Field>
      <Field label="Previous bariatric surgery">{sel(f.prevSurg, s('prevSurg'), YN)}</Field><Field label="Had a balloon before">{sel(f.balloon, s('balloon'), YN)}</Field><Field label="Diabetes">{sel(f.diabetes, s('diabetes'), ['', 'No', 'Type 1', 'Type 2', 'Pre-diabetes'])}</Field>
      <Field label="High blood pressure">{sel(f.hypertension, s('hypertension'), YN)}</Field><Field label="Sleep apnea">{sel(f.sleepApnea, s('sleepApnea'), YN)}</Field><Field label="Reflux">{sel(f.reflux, s('reflux'), YN)}</Field>
      <Field label="Smoker">{sel(f.smoker, s('smoker'), YN)}</Field><Field label="Psychological review">{sel(f.psych, s('psych'), ['', 'Not needed', 'Done · fit', 'Needed'])}</Field><Field label="Candidate for surgery">{sel(f.candidate, s('candidate'), ['Yes', 'Not yet', 'No'])}</Field>
    </div>
    <Field label="Conclusion"><textarea rows={3} value={f.conclusion} onChange={e => s('conclusion')(e.target.value)} placeholder="e.g. Fit for sleeve after 2-week liver diet" /></Field>
  </Modal>;
}
export function PostopModal({ P, onClose }: { P: Patient; onClose: () => void }) {
  const { me, toast, log, role } = useApp(); const inv = useInvalidate();
  const [kind, setKind] = useState(role === 'doctor' ? 'Surgeon' : 'Nutrition');
  const [f, setF] = useState<any>({ visitNo: '', weight: '', nausea: '', reflux: '', hair: '', water: '', diet: '', exercise: '', whey: '', vitamins: '', satisfied: '', patientIs: '', nb: '' });
  const s = (k: string) => (v: string) => setF((x: any) => ({ ...x, [k]: v }));
  const save = async () => { try { await insert('postop_visits', { id: newId('PO'), patient_id: P.id, date: today(), kind, by_name: me?.name, data: { ...f, date: today() } }); if (f.weight) await insert('inbody', { id: newId('IB'), patient_id: P.id, date: today(), weight: +f.weight, data: { by: me?.name }, note: `${kind} post-op visit` }); log('Post-op visit', P.name); inv('postop_visits', 'inbody'); toast('Post-op visit saved'); onClose(); } catch (e: any) { toast(e.message, 'err'); } };
  return <Modal wide title="Post-op visit" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" onClick={save}>Save visit</button></>}>
    <div className="perseg" style={{ marginBottom: 10 }}>{['Surgeon', 'Nutrition'].map(k => <button key={k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{k}</button>)}</div>
    <div className="grid3">
      <Field label="Visit number"><input value={f.visitNo} onChange={e => s('visitNo')(e.target.value)} /></Field><Field label="Weight today (kg)"><input type="number" value={f.weight} onChange={e => s('weight')(e.target.value)} /></Field><Field label="Water (litres/day)"><input value={f.water} onChange={e => s('water')(e.target.value)} /></Field>
      <Field label="Nausea / vomiting">{sel(f.nausea, s('nausea'), ['', 'None', 'Behavioral', 'Frequent'])}</Field><Field label="Reflux">{sel(f.reflux, s('reflux'), ['', 'None', 'Few episodes, accepted', 'Needs treatment'])}</Field><Field label="Hair loss">{sel(f.hair, s('hair'), ['', 'None', 'Mild', 'Marked'])}</Field>
      <Field label="Diet stage">{sel(f.diet, s('diet'), ['', 'Clear liquids', 'Full liquids', 'Soft', 'Regular'])}</Field><Field label="Exercise">{sel(f.exercise, s('exercise'), ['', 'None', 'Walking', 'Gym'])}</Field><Field label="Protein shakes">{sel(f.whey, s('whey'), ['', 'Daily', 'Sometimes', 'No'])}</Field>
      <Field label="Vitamins">{sel(f.vitamins, s('vitamins'), ['', 'Regular', 'Irregular', 'Stopped'])}</Field><Field label="Satisfied">{sel(f.satisfied, s('satisfied'), ['', 'Yes', 'Partly', 'No'])}</Field>
    </div>
    <Field label="Patient is"><input value={f.patientIs} onChange={e => s('patientIs')(e.target.value)} placeholder="e.g. Doing well, tolerating soft diet" /></Field>
    <Field label="Notes for next visit"><textarea rows={2} value={f.nb} onChange={e => s('nb')(e.target.value)} /></Field>
  </Modal>;
}
