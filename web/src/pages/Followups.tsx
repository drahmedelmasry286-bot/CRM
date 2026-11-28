import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../lib/app';
import { insert, newId, update, useInvalidate, useRows } from '../lib/db';
import { addDays, daysBetween, fdate, short, today } from '../lib/format';
import { CountTabs, Field, Icon, Modal, PersonPicker, Search } from '../components/fuparts';
import type { Task } from '../lib/types';
import { useUrlParam } from '../lib/urlparam';

export const FU_TYPES = ['Follow-up call', 'Call', 'WhatsApp check-in', 'Visit', 'Labs reminder', 'Installment reminder', 'InBody check'];
export default function Followups() {
  const { me, role, ref, staffName, toast, log } = useApp(); const inv = useInvalidate(); const nav = useNavigate();
  const { data: tasks = [] } = useRows<Task>('tasks', { order: [['due']] });
  const { data: pats = [] } = useRows('patients', { select: 'id,name,phone' });
  const [range, setRange] = useState('today'); const [q, setQ] = useState(''); const [type, setType] = useState(''); const [own, setOwn] = useState(role === 'agent' ? me?.id || '' : ''); const [m, setM] = useState<any>(null); useUrlParam('new', () => setM({ k: 'new' }));
  const open = tasks.filter(t => t.status === 'open'), wk = addDays(today(), 6);
  const k = { over: open.filter(t => t.due < today()).length, today: open.filter(t => t.due === today()).length, week: open.filter(t => t.due > today() && t.due <= wk).length };
  const doneWk = tasks.filter(t => t.status === 'done' && t.done_at && t.done_at.slice(0, 10) >= addDays(today(), -6));
  const base = range === 'done' ? doneWk : open.filter(t => range === 'over' ? t.due < today() : range === 'today' ? t.due === today() : range === 'week' ? t.due > today() && t.due <= wk : true);
  const pn = (id: string) => pats.find((p: any) => p.id === id) as any;
  const L = base.filter(t => (!type || t.type === type) && (!own || t.owner_id === own) && (!q || ((pn(t.patient_id)?.name || '') + (t.note || '')).toLowerCase().includes(q.toLowerCase())));
  const bucket = (t: Task) => range === 'done' ? 'Done this week' : t.due < today() ? 'Overdue' : t.due === today() ? 'Today' : t.due === addDays(today(), 1) ? 'Tomorrow' : t.due <= wk ? 'Next 7 days' : 'Later';
  const groups = [...new Set(L.map(bucket))];
  const done = async (t: Task) => { await update('tasks', t.id, { status: 'done', done_at: new Date().toISOString(), outcome: 'Done' }); log('Follow-up done', pn(t.patient_id)?.name); inv('tasks'); toast('Marked done'); };
  const tc: Record<string, string> = { Call: 'k-a', 'Follow-up call': 'k-a', 'WhatsApp check-in': 'k-g', Visit: 'k-n', 'Labs reminder': 'k-s', 'Installment reminder': 'k-f', 'InBody check': 'k-n' };
  return <div>
    <div className="fu2-top"><CountTabs value={range} onChange={setRange} tabs={[['over', 'Overdue', k.over, 'bad'], ['today', 'Today', k.today], ['week', 'Next 7 days', k.week], ['open', 'All open', open.length], ['done', 'Done', doneWk.length]]} /><button className="btn pri" onClick={() => setM({ k: 'new' })}><Icon n="plus" />New follow-up</button></div>
    <div className="card fu2-bar"><Search value={q} onChange={setQ} placeholder="Search patient or note" /><select value={type} onChange={e => setType(e.target.value)}><option value="">All types</option>{FU_TYPES.map(t => <option key={t}>{t}</option>)}</select>
      <select value={own} onChange={e => setOwn(e.target.value)}><option value="">Everyone</option>{ref.staff.filter(s => ['agent', 'reception', 'supervisor'].includes(s.role)).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
    {groups.map(g => <div key={g} className="card flush fu2g"><div className={'fu2-h ' + (g === 'Overdue' ? 'bad' : '')}>{g}<span className="tcount">{L.filter(t => bucket(t) === g).length}</span></div>
      {L.filter(t => bucket(t) === g).map(t => { const P = pn(t.patient_id), late = t.status === 'open' && t.due < today(); return <div key={t.id} className={'fu2 ' + (late ? 'late ' : '') + (t.status === 'done' ? 'done' : '')}><span />
        <div className={'apd ' + (late ? 'bad' : t.due === today() ? 'now' : '')}><b>{+t.due.slice(8)}</b><span>{short(t.due).split(' ')[1]}</span></div>
        <div className="fu2-m"><div className="fu2-t"><span className={'apk ' + (tc[t.type] || 'k-a')}>{t.type}</span>{late && <span className="fu2-late">{daysBetween(t.due, today())} days late</span>}</div><div className="fu2-p"><a href="#" onClick={e => { e.preventDefault(); nav(`/patients/${t.patient_id}`); }}>{P?.name}</a><span>{t.note}{t.status === 'done' && t.done_at ? ` · done ${fdate(t.done_at)}` : ''}</span></div></div>
        <div className="fu2-o">{staffName(t.owner_id)}</div>
        {t.status === 'open' ? <div className="fu2-a"><a className="iconbtn sm" href={`tel:${P?.phone}`} aria-label="Call"><Icon n="phone" s={15} /></a><a className="iconbtn sm" href={`https://wa.me/2${P?.phone}`} target="_blank" rel="noreferrer" aria-label="WhatsApp"><Icon n="whatsapp" s={15} /></a><button className="iconbtn sm" aria-label="Reschedule" onClick={() => setM({ k: 'move', t })}><Icon n="calendar" s={15} /></button><button className="btn sm pri" onClick={() => done(t)}><Icon n="check" s={13} />Done</button></div> : <span className="bl-st ok">Done</span>}</div>; })}</div>)}
    {!L.length && <div className="card empty">Nothing here</div>}
    {m?.k === 'new' && <NewTask onClose={() => setM(null)} />}
    {m?.k === 'move' && <MoveTask t={m.t} onClose={() => setM(null)} />}
  </div>;
}
function NewTask({ onClose }: { onClose: () => void }) {
  const { me, ref, toast } = useApp(); const inv = useInvalidate();
  const [p, setP] = useState<any>(null); const [type, setType] = useState(FU_TYPES[0]); const [due, setDue] = useState(addDays(today(), 1)); const [owner, setOwner] = useState(me?.id || ''); const [note, setNote] = useState('');
  const save = async () => { if (!p) return toast('Choose a patient', 'err'); try { await insert('tasks', { id: newId('T'), patient_id: p.id, type, due, status: 'open', owner_id: owner || null, note: note || null }); inv('tasks'); toast('Follow-up added'); onClose(); } catch (e: any) { toast(e.message, 'err'); } };
  return <Modal title="New follow-up" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" onClick={save}>Add</button></>}>
    <PersonPicker value={p} onChange={setP} allowLeads={false} />
    <div className="grid2" style={{ marginTop: 10 }}><Field label="Type"><select value={type} onChange={e => setType(e.target.value)}>{FU_TYPES.map(t => <option key={t}>{t}</option>)}</select></Field><Field label="Due"><input type="date" value={due} onChange={e => setDue(e.target.value)} /></Field>
      <Field label="Assigned to"><select value={owner} onChange={e => setOwner(e.target.value)}>{ref.staff.filter(s => s.active).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field><Field label="Note"><input value={note} onChange={e => setNote(e.target.value)} /></Field></div></Modal>;
}
function MoveTask({ t, onClose }: { t: Task; onClose: () => void }) {
  const { toast } = useApp(); const inv = useInvalidate(); const [due, setDue] = useState(addDays(today(), 1));
  return <Modal title="Move follow-up" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" onClick={async () => { await update('tasks', t.id, { due }); inv('tasks'); toast(`Moved to ${fdate(due)}`); onClose(); }}>Move</button></>}><Field label="New date"><input type="date" value={due} onChange={e => setDue(e.target.value)} /></Field></Modal>;
}
