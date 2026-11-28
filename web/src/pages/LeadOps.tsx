import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../lib/app';
import { insert, insertMany, newId, update, useInvalidate, useRows } from '../lib/db';
import { supabase } from '../lib/supabase';
import { addDays, ago, fdate, fdateY, short, today } from '../lib/format';
import { Avatar, Field, Icon, Kpis, Modal, Tabs } from '../components/ui';
import { leadCls, SOURCES } from './Leads';
import type { Lead } from '../lib/types';

const mins = (t: string) => Math.round((Date.now() - Date.parse(t)) / 6e4);
export default function LeadOps() {
  const { role, me } = useApp();
  const [tab, setTab] = useState<'queue' | 'day' | 'agents' | 'rules' | 'clean'>(role === 'agent' ? 'day' : 'queue');
  const tabs: ['queue' | 'day' | 'agents' | 'rules' | 'clean', string][] = role === 'agent' ? [['day', 'My day']] : [['queue', 'Queue'], ['day', 'Agent day'], ['agents', 'Agents'], ['rules', 'Rules'], ['clean', 'Clean up']];
  return <div>
    <div className="rs-top"><Tabs value={tab} onChange={setTab} tabs={tabs} /></div>
    {tab === 'queue' && <Queue />}{tab === 'day' && <AgentDay fixed={role === 'agent' ? me?.id : undefined} />}{tab === 'agents' && <Agents />}{tab === 'rules' && <Rules />}{tab === 'clean' && <Clean />}
  </div>;
}
function useOps() { const { ref } = useApp(); return { firstCallMin: 15, maxAttempts: 6, staleDays: 14, mode: 'round', rules: [], hoursFrom: '10:00', hoursTo: '22:00', targets: { calls: 60, bookings: 8 }, ...(ref.settings.lead_ops || {}) } as any; }

function Queue() {
  const { ref, me, staffName, toast, log } = useApp(); const inv = useInvalidate(); const nav = useNavigate(); const ops = useOps();
  const { data: leads = [] } = useRows<Lead>('leads', { filters: [['status', 'in', ['New', 'Contacted', 'No answer', 'Interested', 'Thinking']]], order: [['created_at']] });
  const { data: calls = [] } = useRows<any>('lead_calls', { select: 'lead_id,t' });
  const agents = ref.staff.filter(s => s.role === 'agent' && s.active);
  const callsOf = (id: string) => calls.filter(c => c.lead_id === id).length;
  const unassigned = leads.filter(l => !l.agent_id), late = leads.filter(l => l.status === 'New' && !callsOf(l.id) && mins(l.created_at) > ops.firstCallMin);
  const assign = async (l: Lead, a: string) => { await update('leads', l.id, { agent_id: a }); await insert('lead_events', { lead_id: l.id, type: 'assign', text: `Assigned to ${staffName(a)}`, by_name: me?.name }); inv('leads'); };
  const auto = async () => {
    if (!agents.length) return toast('No active agents', 'err');
    const load: Record<string, number> = Object.fromEntries(agents.map(a => [a.id, leads.filter(l => l.agent_id === a.id).length]));
    const evs: any[] = [];
    for (const l of unassigned) { const rule = (ops.rules || []).find((r: any) => r.source === l.source && r.to && r.to !== 'round' && load[r.to] !== undefined); const a = rule ? rule.to : Object.entries(load).sort((x, y) => x[1] - y[1])[0][0]; load[a]++; await update('leads', l.id, { agent_id: a }); evs.push({ lead_id: l.id, type: 'assign', text: `Auto-assigned to ${staffName(a)}${rule ? ' (rule)' : ' (round-robin)'}`, by_name: 'System' }); }
    await insertMany('lead_events', evs); log('Auto-assigned leads', `${evs.length} leads`); inv('leads'); toast(`${evs.length} leads assigned`);
  };
  return <div>
    <Kpis items={[{ l: 'Open leads', v: leads.length }, { l: 'Unassigned', v: unassigned.length, cls: unassigned.length ? 'bad' : '' }, { l: `Not called in ${ops.firstCallMin} min`, v: late.length, cls: late.length ? 'bad' : '' }, { l: 'Active agents', v: agents.length }]} />
    <div className="card flush"><div className="aps-h"><h2>Queue</h2><span className="tcount">{leads.length}</span><div className="grow" />{unassigned.length > 0 && <button className="btn pri sm" onClick={auto}>Assign {unassigned.length} automatically</button>}</div>
      <div className="tablewrap"><table className="tbl-clean"><thead><tr><th>Lead</th><th>Waiting</th><th>Source</th><th>Status</th><th>Calls</th><th>Agent</th></tr></thead><tbody>
        {leads.map(l => { const w = mins(l.created_at), bad = l.status === 'New' && !callsOf(l.id) && w > ops.firstCallMin; return <tr key={l.id}><td><a className="plink" href="#" onClick={e => { e.preventDefault(); nav(`/leads/${l.id}`); }}>{l.name}</a><div className="small muted">{l.phone}</div></td><td><b className={bad ? 'db' : ''}>{ago(l.created_at)}</b></td><td className="small">{l.source}</td><td><span className={'pill ' + leadCls(l.status)}>{l.status}</span></td><td>{callsOf(l.id)} / {ops.maxAttempts}</td>
          <td><select value={l.agent_id || ''} onChange={e => assign(l, e.target.value)} style={{ width: 'auto' }}><option value="">Unassigned</option>{agents.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></td></tr>; })}
        {!leads.length && <tr><td colSpan={6}><div className="empty">Queue is empty</div></td></tr>}</tbody></table></div></div>
  </div>;
}

function AgentDay({ fixed }: { fixed?: string }) {
  const { ref, me, toast, log } = useApp(); const inv = useInvalidate(); const nav = useNavigate();
  const agents = ref.staff.filter(s => s.role === 'agent');
  const [agent, setAgent] = useState(fixed || agents[0]?.id || ''); const [date, setDate] = useState(today()); const [m, setM] = useState<any>(null);
  const { data: cbs = [] } = useRows<any>('lead_callbacks', { filters: [['agent_id', 'eq', agent]], order: [['t']] });
  const { data: leads = [] } = useRows<Lead>('leads', { filters: [['agent_id', 'eq', agent]] });
  const { data: calls = [] } = useRows<any>('lead_calls', { select: 'lead_id,t', filters: [['t', 'gte', date + 'T00:00:00']] });
  const { data: tasks = [] } = useRows<any>('tasks', { filters: [['owner_id', 'eq', agent], ['status', 'eq', 'open'], ['due', 'lte', date]] });
  const { data: pats = [] } = useRows('patients', { select: 'id,name,phone' });
  const ln = (id: string) => leads.find(l => l.id === id);
  const dayCb = cbs.filter(c => c.t.slice(0, 10) === date || (date === today() && !c.done && c.t.slice(0, 10) < date));
  const newL = leads.filter(l => l.status === 'New' && (l.created_at.slice(0, 10) === date || date === today()));
  const items: any[] = [
    ...dayCb.map(c => ({ k: 'cb', id: c.id, t: c.t, done: c.done, title: ln(c.lead_id)?.name || 'Lead', sub: c.note, late: !c.done && Date.parse(c.t) < Date.now(), lead: c.lead_id })),
    ...newL.map(l => ({ k: 'new', id: l.id, t: l.created_at, done: false, title: l.name, sub: `New lead · ${l.source}`, late: mins(l.created_at) > 15, lead: l.id })),
    ...tasks.map(t => ({ k: 'task', id: t.id, t: t.due + 'T09:00:00', done: false, title: (pats as any[]).find(p => p.id === t.patient_id)?.name || 'Patient', sub: `${t.type}${t.note ? ' · ' + t.note : ''}`, late: t.due < today(), pid: t.patient_id })),
  ].sort((a, b) => a.t.localeCompare(b.t));
  const doneCb = async (id: string) => { await update('lead_callbacks', id, { done: true, done_at: new Date().toISOString() }); inv('lead_callbacks'); toast('Done'); };
  const doneTask = async (id: string) => { await update('tasks', id, { status: 'done', done_at: new Date().toISOString(), outcome: 'Done' }); inv('tasks'); toast('Done'); };
  const callsToday = calls.filter(c => leads.some(l => l.id === c.lead_id)).length;
  return <div>
    <div className="card drbar">{!fixed ? <select value={agent} onChange={e => setAgent(e.target.value)} style={{ width: 'auto' }}>{agents.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select> : <b>My day</b>}
      <div className="ag-date"><button className="iconbtn sm" onClick={() => setDate(addDays(date, -1))}>‹</button><b>{date === today() ? 'Today' : fdate(date)}</b><button className="iconbtn sm" onClick={() => setDate(addDays(date, 1))}>›</button></div>
      <div className="ag-k"><span><b>{items.filter(i => !i.done).length}</b> to do</span><span><b>{items.filter(i => i.late && !i.done).length}</b> late</span><span><b>{callsToday}</b> calls made</span></div>
      <button className="btn pri" style={{ marginLeft: 'auto' }} onClick={() => setM({ k: 'add' })}><Icon n="plus" />Add callback</button></div>
    <div className="card flush">{items.map(i => <div key={i.k + i.id} className={'fu2 ' + (i.late && !i.done ? 'late ' : '') + (i.done ? 'done' : '')} style={{ gridTemplateColumns: '18px 70px minmax(0,1fr) auto' }}><span />
      <div><b style={{ fontVariantNumeric: 'tabular-nums' }}>{i.k === 'task' ? 'Today' : new Date(i.t).toTimeString().slice(0, 5)}</b>{i.late && !i.done && <div className="fu2-late">Missed time</div>}</div>
      <div className="fu2-m"><div className="fu2-t"><span className={'apk ' + (i.k === 'cb' ? 'k-a' : i.k === 'new' ? 'k-s' : 'k-f')}>{i.k === 'cb' ? 'Callback' : i.k === 'new' ? 'New lead' : 'Follow-up'}</span></div><div className="fu2-p"><a href="#" onClick={e => { e.preventDefault(); i.k === 'task' ? nav(`/patients/${(i as any).pid}`) : nav(`/leads/${i.lead}`); }}>{i.title}</a><span>{i.sub}</span></div></div>
      <div className="fu2-a">{!i.done && (i.k === 'cb' ? <><button className="iconbtn sm" title="Move" onClick={() => setM({ k: 'move', id: i.id })}><Icon n="calendar" s={15} /></button><button className="btn sm pri" onClick={() => doneCb(i.id)}>Done</button></> : i.k === 'task' ? <button className="btn sm pri" onClick={() => doneTask(i.id)}>Done</button> : <button className="btn sm pri" onClick={() => nav(`/leads/${i.lead}`)}>Call now</button>)}{i.done && <span className="bl-st ok">Done</span>}</div></div>)}
      {!items.length && <div className="empty">Nothing on this day</div>}</div>
    {m?.k === 'add' && <CallbackModal agent={agent} leads={leads} onClose={() => setM(null)} />}
    {m?.k === 'move' && <MoveCb id={m.id} onClose={() => setM(null)} />}
    <span hidden>{me?.id}{log.name}</span>
  </div>;
}
export function CallbackModal({ agent, leads, leadId, onClose }: { agent: string; leads?: Lead[]; leadId?: string; onClose: () => void }) {
  const { me, toast } = useApp(); const inv = useInvalidate();
  const [lid, setLid] = useState(leadId || leads?.[0]?.id || ''); const [d, setD] = useState(addDays(today(), 1)); const [t, setT] = useState('12:00'); const [note, setNote] = useState('');
  const save = async () => { if (!lid) return toast('Choose a lead', 'err'); try { await insert('lead_callbacks', { id: newId('SC'), lead_id: lid, agent_id: agent || null, t: new Date(`${d}T${t}:00`).toISOString(), note: note || null }); await insert('lead_events', { lead_id: lid, type: 'callback', text: `Callback set for ${fdate(d)} ${t}${note ? ' · ' + note : ''}`, by_name: me?.name }); inv('lead_callbacks', 'lead_events'); toast('Callback saved'); onClose(); } catch (e: any) { toast(e.message, 'err'); } };
  return <Modal title="Call back later" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" onClick={save}>Save</button></>}>
    {!leadId && <Field label="Lead"><select value={lid} onChange={e => setLid(e.target.value)}>{(leads || []).map(l => <option key={l.id} value={l.id}>{l.name} · {l.phone}</option>)}</select></Field>}
    <div className="grid2"><Field label="Date"><input type="date" value={d} onChange={e => setD(e.target.value)} /></Field><Field label="Time"><input type="time" value={t} onChange={e => setT(e.target.value)} /></Field></div><Field label="Note"><input value={note} onChange={e => setNote(e.target.value)} /></Field></Modal>;
}
function MoveCb({ id, onClose }: { id: string; onClose: () => void }) {
  const { toast } = useApp(); const inv = useInvalidate(); const [d, setD] = useState(addDays(today(), 1)); const [t, setT] = useState('12:00');
  return <Modal title="Move callback" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" onClick={async () => { await update('lead_callbacks', id, { t: new Date(`${d}T${t}:00`).toISOString() }); inv('lead_callbacks'); toast('Moved'); onClose(); }}>Move</button></>}><div className="grid2"><Field label="Date"><input type="date" value={d} onChange={e => setD(e.target.value)} /></Field><Field label="Time"><input type="time" value={t} onChange={e => setT(e.target.value)} /></Field></div></Modal>;
}

function Agents() {
  const { ref } = useApp(); const ops = useOps();
  const { data: leads = [] } = useRows<Lead>('leads', { select: 'id,agent_id,status,created_at' });
  const { data: calls = [] } = useRows<any>('lead_calls', { select: 'lead_id,t,outcome,by_name', filters: [['t', 'gte', today() + 'T00:00:00']] });
  const agents = ref.staff.filter(s => s.role === 'agent');
  return <div className="card flush"><div className="tablewrap"><table className="tbl-clean"><thead><tr><th>Agent</th><th className="num">Open leads</th><th className="num">New</th><th className="num">Calls today</th><th className="num">Answered</th><th className="num">Booked (all time)</th></tr></thead><tbody>
    {agents.map(a => { const L = leads.filter(l => l.agent_id === a.id), C = calls.filter(c => c.by_name === a.name); return <tr key={a.id}><td><div className="row" style={{ gap: 8 }}><Avatar name={a.name} size={28} /><b>{a.name}</b></div></td><td className="num">{L.filter(l => ['New', 'Contacted', 'No answer', 'Interested', 'Thinking'].includes(l.status)).length}</td><td className="num">{L.filter(l => l.status === 'New').length}</td><td className="num"><b>{C.length}</b> <span className="muted small">/ {ops.targets?.calls}</span></td><td className="num">{C.length ? Math.round(C.filter(c => c.outcome === 'Answered').length / C.length * 100) : 0}%</td><td className="num">{L.filter(l => ['Booked', 'Attended'].includes(l.status)).length} <span className="muted small">· {L.length ? Math.round(L.filter(l => ['Booked', 'Attended'].includes(l.status)).length / L.length * 100) : 0}%</span></td></tr>; })}
  </tbody></table></div></div>;
}

function Rules() {
  const { ref, reloadRef, toast, log } = useApp(); const ops = useOps(); const [f, setF] = useState<any>(ops);
  const agents = ref.staff.filter(s => s.role === 'agent');
  const save = async () => { const { error } = await supabase.from('settings').upsert({ key: 'lead_ops', value: f }); if (error) return toast(error.message, 'err'); log('Lead rules changed', ''); await reloadRef(); toast('Saved'); };
  const rules = f.rules || [];
  return <div className="grid2" style={{ alignItems: 'start' }}>
    <div className="card"><div className="card-h"><h2>Timing</h2></div>
      <div className="grid2"><Field label="First call within (minutes)"><input type="number" value={f.firstCallMin} onChange={e => setF({ ...f, firstCallMin: +e.target.value })} /></Field><Field label="Max call attempts"><input type="number" value={f.maxAttempts} onChange={e => setF({ ...f, maxAttempts: +e.target.value })} /></Field>
        <Field label="Working from"><input type="time" value={f.hoursFrom} onChange={e => setF({ ...f, hoursFrom: e.target.value })} /></Field><Field label="Working to"><input type="time" value={f.hoursTo} onChange={e => setF({ ...f, hoursTo: e.target.value })} /></Field>
        <Field label="Lead is stale after (days)"><input type="number" value={f.staleDays} onChange={e => setF({ ...f, staleDays: +e.target.value })} /></Field><Field label="Daily calls target"><input type="number" value={f.targets?.calls || 0} onChange={e => setF({ ...f, targets: { ...f.targets, calls: +e.target.value } })} /></Field></div>
      <button className="btn pri" onClick={save}>Save</button></div>
    <div className="card"><div className="card-h"><h2>Who gets which leads</h2><button className="lnk" onClick={() => setF({ ...f, rules: [...rules, { id: newId('R'), source: SOURCES[0], to: 'round' }] })}>+ Add rule</button></div>
      {rules.map((r: any, i: number) => <div key={r.id} className="row" style={{ gap: 8, marginBottom: 8 }}><select value={r.source} onChange={e => setF({ ...f, rules: rules.map((x: any, j: number) => j === i ? { ...x, source: e.target.value } : x) })}>{SOURCES.map(s => <option key={s}>{s}</option>)}</select><span>→</span>
        <select value={r.to} onChange={e => setF({ ...f, rules: rules.map((x: any, j: number) => j === i ? { ...x, to: e.target.value } : x) })}><option value="round">Round-robin</option>{agents.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select><button className="iconbtn sm" onClick={() => setF({ ...f, rules: rules.filter((_: any, j: number) => j !== i) })} aria-label="Remove"><Icon n="x" s={14} /></button></div>)}
      <p className="small muted">Leads from a source with a rule go to that agent; everything else is shared evenly.</p><button className="btn pri" onClick={save}>Save</button></div>
  </div>;
}

function Clean() {
  const { me, toast, log } = useApp(); const inv = useInvalidate(); const ops = useOps(); const nav = useNavigate();
  const { data: leads = [] } = useRows<Lead>('leads', { order: [['created_at']] });
  const dups = useMemo(() => { const m: Record<string, Lead[]> = {}; leads.forEach(l => { const p = l.phone.replace(/\D/g, '').slice(-10); (m[p] = m[p] || []).push(l); }); return Object.values(m).filter(g => g.length > 1); }, [leads]);
  const stale = leads.filter(l => ['Contacted', 'No answer', 'Thinking', 'Interested'].includes(l.status) && l.created_at.slice(0, 10) < addDays(today(), -ops.staleDays));
  const merge = async (g: Lead[]) => { const [keep, ...rest] = g; for (const l of rest) { await update('leads', l.id, { status: 'Wrong number' }); await insert('lead_events', { lead_id: l.id, type: 'status', text: `Duplicate of ${keep.name} (${keep.id}) — closed`, by_name: me?.name }); } log('Merged duplicates', keep.name); inv('leads'); toast('Duplicates closed'); };
  const closeStale = async () => { for (const l of stale) { await update('leads', l.id, { status: 'Not interested' }); await insert('lead_events', { lead_id: l.id, type: 'status', text: `Closed: no progress in ${ops.staleDays} days`, by_name: me?.name }); } log('Closed stale leads', `${stale.length}`); inv('leads'); toast(`${stale.length} leads closed`); };
  return <div className="grid2" style={{ alignItems: 'start' }}>
    <div className="card flush"><div className="aps-h"><h2>Same phone number</h2><span className="tcount">{dups.length}</span></div>{dups.map((g, i) => <div key={i} className="kvr" style={{ padding: '10px 18px' }}><span>{g.map(l => <div key={l.id}><a className="plink" href="#" onClick={e => { e.preventDefault(); nav(`/leads/${l.id}`); }}>{l.name}</a> <span className="small muted">{l.phone} · {short(l.created_at)} · {l.status}</span></div>)}</span><button className="btn sm" onClick={() => merge(g)}>Keep the first</button></div>)}{!dups.length && <div className="empty small">No duplicates</div>}</div>
    <div className="card flush"><div className="aps-h"><h2>No progress in {ops.staleDays} days</h2><span className="tcount">{stale.length}</span><div className="grow" />{stale.length > 0 && <button className="btn sm" onClick={closeStale}>Close all</button>}</div>{stale.slice(0, 50).map(l => <div key={l.id} className="kvr" style={{ padding: '8px 18px' }}><span><b>{l.name}</b> <span className="small muted">· {fdateY(l.created_at)}</span></span><span className={'pill ' + leadCls(l.status)}>{l.status}</span></div>)}{!stale.length && <div className="empty small">Nothing stale</div>}</div>
  </div>;
}
