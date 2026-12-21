// What the doctor sees before and during the visit: a summary of everything the team wrote,
// one box to ask for labs or anything else and to leave a note for reception, the assistant, nutrition or the lab,
// and the "notes for you" list each of them sees.
import { useState } from 'react';
import { useApp } from '../lib/app';
import { insert, newId, update, useInvalidate, useRows } from '../lib/db';
import { fdate, fdateY, nf } from '../lib/format';
import { LAB_ITEMS, labOut } from '../lib/sheets';
import { LAB_TPS } from '../lib/visits';
import { ST_INFO, type Step } from '../lib/journey';
import { ROLE_LABEL } from '../lib/nav';
import type { Patient, Role } from '../lib/types';
import { PatientSheets, QBrief } from './sheets';
import { Icon, Modal } from './ui';
import { PLink, PostsFeed } from './clinic2';

export const TO_OPTS: [Role, string][] = [['reception', 'Reception'], ['drassist', 'Assistant'], ['nutrition', 'Nutrition'], ['lab', 'Lab'], ['doctor', 'Dr. Ahmed']];
export const toLabel = (r: string[] = []) => r.map(x => TO_OPTS.find(o => o[0] === x)?.[1] || x).join(', ');
const ASK = ['Labs', 'InBody', 'Nutrition plan', 'Follow-up visit', 'Surgery', 'X-ray / scan', 'Endoscopy', 'Psychology review'];
const QUICK = ['Book a follow-up in 2 weeks', 'Book a follow-up in 1 month', 'Fasting labs before the next visit', 'Start the pre-op diet', 'Call the patient tomorrow', 'Collect the payment before he leaves'];
// who usually does what is asked
const ASK_TO: Record<string, Role> = { Labs: 'lab', InBody: 'drassist', 'Nutrition plan': 'nutrition', 'Follow-up visit': 'reception', Surgery: 'reception', 'X-ray / scan': 'reception', Endoscopy: 'reception', 'Psychology review': 'reception' };

/** One box: ask for things and/or write a note to part of the team. */
export function TeamNote({ P, apptId, onSent }: { P: Patient; apptId?: string | null; onSent?: () => void }) {
  const { me, role, toast, log } = useApp(); const inv = useInvalidate();
  const [txt, setTxt] = useState(''); const [to, setTo] = useState<Role[]>(['reception']); const [ask, setAsk] = useState<string[]>([]); const [busy, setBusy] = useState(false);
  const flip = <T,>(xs: T[], x: T) => xs.includes(x) ? xs.filter(y => y !== x) : [...xs, x];
  const pickAsk = (a: string) => { const n = flip(ask, a); setAsk(n); const r = ASK_TO[a]; if (r && n.includes(a) && !to.includes(r)) setTo([...to, r]); };
  const send = async () => {
    if (!txt.trim() && !ask.length) return toast('Write a note or choose what you are asking for', 'err');
    if (txt.trim() && !to.length) return toast('Choose who the note is for', 'err');
    setBusy(true);
    try {
      if (ask.length) await insert('doctor_requests', { id: newId('DR'), patient_id: P.id, appointment_id: apptId || null, doctor_id: me?.doctor_id || P.doctor_id || null, items: ask, note: txt.trim() || null, status: 'Open', by_name: me?.name, for_role: ask.map(a => ASK_TO[a]).find(Boolean) || 'reception' });
      if (txt.trim() || ask.length) await insert('patient_posts', { id: newId('PP'), patient_id: P.id, text: [ask.length ? 'Asked for: ' + ask.join(', ') : '', txt.trim()].filter(Boolean).join('\n'), by_name: me?.name, by_role: role, staff_id: me?.id, context: 'Note to ' + toLabel(to.length ? to : ['reception']), to_roles: to.length ? to : ['reception'] });
      log('Note to team', `${P.name} → ${toLabel(to)}`); inv('patient_posts', 'doctor_requests');
      toast(`Sent to ${toLabel(to.length ? to : ['reception'])}`); setTxt(''); setAsk([]); onSent?.();
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  };
  return <div className="tn">
    <div className="tn-row"><span>Ask for</span><div className="shc">{ASK.map(a => <button key={a} type="button" className={ask.includes(a) ? 'on' : ''} onClick={() => pickAsk(a)}>{ask.includes(a) && <Icon n="check" s={12} />}{a}</button>)}</div></div>
    <textarea rows={2} value={txt} onChange={e => setTxt(e.target.value)} placeholder={`Note about ${P.name.split(' ')[0]} (optional)…`} />
    <div className="tn-q">{QUICK.map(q => <button key={q} type="button" onClick={() => setTxt(t => (t ? t + '\n' : '') + q)}>+ {q}</button>)}</div>
    <div className="tn-row"><span>Send to</span><div className="shc">{TO_OPTS.filter(([r]) => r !== role).map(([r, l]) => <button key={r} type="button" className={to.includes(r) ? 'on' : ''} onClick={() => setTo(flip(to, r))}>{to.includes(r) && <Icon n="check" s={12} />}{l}</button>)}</div>
      <button className="btn pri" disabled={busy} onClick={send}><Icon n="arrow" s={14} />Send</button></div>
  </div>;
}

/** Everything the team wrote about the patient, in one place, for the doctor. */
export function DoctorSummary({ P, apptId, steps = [] }: { P: Patient; apptId?: string | null; steps?: Step[] }) {
  const [pop, setPop] = useState<string | null>(null);
  const { data: forms = [] } = useRows<any>('clinic_forms', { filters: [['patient_id', 'eq', P.id]], order: [['date', false], ['created_at', false]] });
  const { data: posts = [] } = useRows<any>('patient_posts', { filters: [['patient_id', 'eq', P.id]], order: [['created_at', false]], limit: 6 });
  const { data: reqs = [] } = useRows<any>('doctor_requests', { filters: [['patient_id', 'eq', P.id], ['status', 'eq', 'Open']] });
  const q = forms.find((f: any) => f.kind === 'questionnaire'); const lab = forms.find((f: any) => f.kind === 'labs'); const nu = forms.find((f: any) => f.kind === 'nutrition');
  const fem = P.gender === 'Female';
  const bad = lab ? LAB_ITEMS.map(i => ({ i, v: lab.data?.v?.[i.k], o: labOut(i, lab.data?.v?.[i.k], fem) })).filter(x => x.o) : [];
  const todays = steps.filter(s => s.station !== 'doctor');
  const go = (t: string) => setPop(t);
  return <div className="dsum">
    {todays.length > 0 && <div className="dsum-b"><h4>Today's visit <span>each station</span></h4><table><tbody>{todays.map(s => <tr key={s.id}><th>{ST_INFO[s.station].label}</th><td><span className={'jr-c s-' + s.status.toLowerCase()}>{s.status === 'Done' ? '✓ Done' : s.status}</span>{s.by_name && <span className="muted small"> · {s.by_name}</span>}{s.note && <div>{s.note}</div>}</td></tr>)}</tbody></table></div>}
    <div className="dsum-b clk" onClick={e => (e.target as HTMLElement).closest('button') || go('questionnaire')}><h4>Assistant's questionnaire <button className="lnk small" onClick={() => go('questionnaire')}>Open</button></h4>{q ? <><div className="small muted">{fdateY(q.date)} · {q.by_name}</div><QBrief d={q.data} compact /></> : <div className="small muted">Not filled yet</div>}</div>
    <div className="dsum-grid">
      <div className="dsum-b clk" onClick={e => (e.target as HTMLElement).closest('button') || go('labs')}><h4>Latest labs <button className="lnk small" onClick={() => go('labs')}>Lab sheet</button></h4>{lab ? <><div className="small muted">{LAB_TPS.find(t => t.k === lab.timepoint)?.label} · {fdate(lab.date)}{lab.data?.outside ? ' · outside lab' : ''}</div>
        {bad.length ? <table><tbody>{bad.map(({ i, v, o }) => <tr key={i.k} className="ls-bad"><th>{i.l}</th><td>{v} {i.u} <b className="ls-f">{o === 'L' ? '▼ low' : '▲ high'}</b></td></tr>)}</tbody></table> : <div className="good small">All within range</div>}
        {lab.data?.comment && <p className="small">{lab.data.comment}</p>}</> : <div className="small muted">No lab sheet yet</div>}</div>
      <div className="dsum-b clk" onClick={e => (e.target as HTMLElement).closest('button') || go('nutrition')}><h4>Last nutrition visit <button className="lnk small" onClick={() => go('questionnaire')}>Open</button></h4>{nu ? <><div className="small muted">{fdate(nu.date)} · {nu.by_name}</div>
        <table><tbody>
          {nu.data.weight && <tr><th>Weight</th><td>{nf(nu.data.weight)} kg{nu.data.lost ? ` · lost ${nu.data.lost} kg${nu.data.weeks ? ` in ${nu.data.weeks} weeks` : ''}` : ''}</td></tr>}
          <tr><th>Compliance</th><td><div className="rt-row">{([['cNutrition', 'Nutrition'], ['cVitamins', 'Vitamins'], ['cActivity', 'Activity']] as const).map(([k, l]) => <span key={k} className={'rt r-' + String(nu.data[k] || 'none').toLowerCase()}>{l}: {nu.data[k] || '—'}</span>)}</div></td></tr>
          {(nu.data.git || []).length > 0 && <tr><th>Symptoms</th><td>{nu.data.git.join(', ')}</td></tr>}
          {(nu.data.deficiency || []).filter((x: string) => x !== 'None').length > 0 && <tr className="ls-bad"><th>Deficiency</th><td>{nu.data.deficiency.join(', ')}</td></tr>}
          {nu.data.planGiven && <tr><th>Plan</th><td>{nu.data.planGiven}</td></tr>}
          {nu.data.comment && <tr><th>Comment</th><td>{nu.data.comment}</td></tr>}
        </tbody></table></> : <div className="small muted">No nutrition visit yet</div>}</div>
    </div>
    {(reqs.length > 0 || posts.length > 0) && <div className="dsum-b"><h4>Requests & team notes <button className="lnk small" onClick={() => go('comments')}>All comments</button></h4>
      {reqs.map((r: any) => <div key={r.id} className="dsum-n rq"><b>Open request</b> {[...(r.items || []), r.other].filter(Boolean).join(', ')}<span className="muted small"> · {r.by_name} · {fdate(r.created_at)}</span></div>)}
      {posts.slice(0, 4).map((p: any) => <div key={p.id} className="dsum-n"><b>{p.by_name}</b> <span className="muted small">{p.by_role ? ROLE_LABEL[p.by_role as Role] : ''}{p.to_roles?.length ? ' → ' + toLabel(p.to_roles) : ''} · {fdate(p.created_at)}</span><div>{p.text}</div></div>)}</div>}
    {pop && <Modal wide title={P.name + (pop === 'comments' ? ' · comments' : ' · medical')} onClose={() => setPop(null)}>
      {pop === 'comments' ? <PostsFeed P={P} /> : <PatientSheets P={P} start={pop} />}
    </Modal>}
    {apptId === undefined && null}
  </div>;
}

/** Notes addressed to my part of the team that I haven't marked as read. */
export function NotesForMe({ compact }: { compact?: boolean }) {
  const { me, role, toast } = useApp(); const inv = useInvalidate();
  const { data: all = [] } = useRows<any>('patient_posts', { filters: [['to_roles', 'contains', [role || '-']]], order: [['created_at', false]], limit: 60 }, !!role && role !== 'admin');
  const notes = all.filter((n: any) => !(n.seen_roles || []).includes(role));
  const pids = [...new Set(notes.map((n: any) => n.patient_id))] as string[];
  const { data: pn = [] } = useRows<any>('patients', { select: 'id,name', filters: [['id', 'in', pids]] }, pids.length > 0);
  if (!notes.length) return null;
  const seen = async (n: any) => { try { await update('patient_posts', n.id, { seen_roles: [...(n.seen_roles || []), role], seen_by: me?.name, seen_at: new Date().toISOString() }); inv('patient_posts'); toast('Marked as read'); } catch (e: any) { toast(e.message, 'err'); } };
  return <div className={'card nfm' + (compact ? ' compact' : '')}><div className="nfm-h"><Icon n="flag" s={16} /><b>Notes for {role ? (TO_OPTS.find(o => o[0] === role)?.[1] || ROLE_LABEL[role as Role]) : 'you'}</b><span>{notes.length}</span></div>
    <table><tbody>{notes.map((n: any) => <tr key={n.id}><td style={{ width: 170 }}><PLink id={n.patient_id} name={pn.find((x: any) => x.id === n.patient_id)?.name || 'Open patient'} /><div className="small muted">{fdate(n.created_at)} · {new Date(n.created_at).toTimeString().slice(0, 5)}</div></td>
      <td><b className="small">{n.by_name}</b><div className="nfm-t">{n.text}</div></td><td style={{ textAlign: 'right', width: 90 }}><button className="btn sm pri" onClick={() => seen(n)}><Icon n="check" s={13} />Got it</button></td></tr>)}</tbody></table></div>;
}
