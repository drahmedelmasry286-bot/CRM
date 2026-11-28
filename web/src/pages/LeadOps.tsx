import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../lib/app';
import { insert, insertMany, newId, update, useInvalidate, useRows } from '../lib/db';
import { supabase } from '../lib/supabase';
import { addDays, ago, fdate, fdateY, short, today } from '../lib/format';
import { Avatar, Field, Icon, Kpis, Modal, Tabs } from '../components/ui';
import { HBars, KpiCard } from '../components/dcharts';
import { leadCls, SOURCES } from './Leads';
import type { Lead } from '../lib/types';

const mins = (t: string) => Math.round((Date.now() - Date.parse(t)) / 6e4);
function useOps() { const { ref } = useApp(); return { firstCallMin: 15, maxAttempts: 6, staleDays: 14, mode: 'round', rules: [], hoursFrom: '10:00', hoursTo: '22:00', targets: { calls: 60, bookings: 8 }, ...(ref.settings.lead_ops || {}) } as any; }
const LOP_OPEN = ['New', 'Contacted', 'No answer', 'Interested', 'Thinking'];
type QK = 'unassigned' | 'late' | 'cbLate' | 'new' | 'callback';
interface QItem { l: Lead; kind: QK; mins: number; due: string; note?: string }
function useLopData() {
  const ops = useOps();
  const { data: leads = [] } = useRows<Lead>('leads', { filters: [['created_at', 'gte', addDays(today(), -120)]], order: [['created_at']] });
  const { data: calls = [] } = useRows<any>('lead_calls', { select: 'lead_id,t,outcome', filters: [['t', 'gte', addDays(today(), -120)]] });
  const { data: cbs = [] } = useRows<any>('lead_callbacks', { filters: [['done', 'eq', false], ['t', 'lte', today() + 'T23:59:59']] });
  const firstCall = (l: Lead) => { const c = calls.filter((x: any) => x.lead_id === l.id).map((x: any) => x.t).sort()[0]; return c ? Math.max(0, (Date.parse(c) - Date.parse(l.created_at)) / 6e4) : null; };
  const Q = useMemo(() => { const out: QItem[] = []; const now = new Date().toISOString();
    leads.forEach(l => { if (!LOP_OPEN.includes(l.status)) return; const w = mins(l.created_at);
      if (l.status === 'New' && !calls.some((c: any) => c.lead_id === l.id)) { out.push({ l, kind: !l.agent_id ? 'unassigned' : w > ops.firstCallMin ? 'late' : 'new', mins: w, due: l.created_at }); return; }
      cbs.filter((c: any) => c.lead_id === l.id).forEach((c: any) => out.push({ l, kind: c.t < now ? 'cbLate' : 'callback', mins: Math.abs(mins(c.t)), due: c.t, note: c.note })); });
    const ord: Record<QK, number> = { unassigned: 0, late: 1, cbLate: 2, new: 3, callback: 4 };
    return out.sort((x, y) => ord[x.kind] - ord[y.kind] || y.mins - x.mins); }, [leads, calls, cbs, ops.firstCallMin]);
  return { ops, leads, Q, firstCall };
}
const fmtW = (m: number) => m < 60 ? m + ' min' : m < 1440 ? Math.floor(m / 60) + ' h ' + (m % 60) + ' m' : Math.floor(m / 1440) + ' d ' + Math.floor(m % 1440 / 60) + ' h';
let LTAB = 'queue';
export default function LeadOps() {
  const { role, me, ref, staffName, toast, log } = useApp(); const inv = useInvalidate();
  const [tab, setTabS] = useState(LTAB); const setTab = (t: string) => { LTAB = t; setTabS(t); };
  const { ops, leads, Q, firstCall } = useLopData();
  const agents = ref.staff.filter(s => s.role === 'agent' && s.active);
  if (role === 'agent') return <div><div className="pagehead"><div className="phic"><Icon n="leadops" s={22} /></div><div><h2>My day</h2><p>Everything you need to do today: new leads, callbacks, follow-ups and visits to confirm.</p></div></div><AgentDay fixed={me?.id} /></div>;
  const cnt = (k: QK) => Q.filter(q => q.kind === k).length;
  const todayL = leads.filter(l => l.created_at.slice(0, 10) === today()); const fr = todayL.map(firstCall).filter((x): x is number => x != null);
  const avgFr = fr.length ? Math.round(fr.reduce((x, y) => x + y, 0) / fr.length) : null; const inSla = fr.length ? Math.round(fr.filter(x => x <= ops.firstCallMin).length / fr.length * 100) : null;
  const openLoad = (id: string) => leads.filter(l => l.agent_id === id && LOP_OPEN.includes(l.status)).length;
  const lowest = (except?: string | null) => agents.filter(a => a.id !== except).sort((x, y) => openLoad(x.id) - openLoad(y.id))[0];
  const assignMany = async (pairs: [Lead, string][], why: string) => { if (!pairs.length) return toast('Nothing to assign', 'err'); try { for (const [l, a] of pairs) await update('leads', l.id, { agent_id: a }); await insertMany('lead_events', pairs.map(([l, a]) => ({ lead_id: l.id, type: 'assign', text: `${why} → ${staffName(a)}`, by_name: me?.name }))); log(why, pairs.length + ' leads'); inv('leads', 'lead_events'); toast(`${pairs.length} lead${pairs.length > 1 ? 's' : ''} assigned`); } catch (e: any) { toast(e.message, 'err'); } };
  const autoAll = () => { const load: Record<string, number> = Object.fromEntries(agents.map(a => [a.id, openLoad(a.id)])); const pairs: [Lead, string][] = []; leads.filter(l => !l.agent_id && LOP_OPEN.includes(l.status)).forEach(l => { const rule = (ops.rules || []).find((r: any) => r.source === l.source && r.to && r.to !== 'round' && load[r.to] !== undefined); const a = rule ? rule.to : Object.entries(load).sort((x, y) => x[1] - y[1])[0]?.[0]; if (a) { load[a]++; pairs.push([l, a]); } }); assignMany(pairs, 'Auto-assigned (lowest open load)'); };
  const reassignLate = () => { const pairs: [Lead, string][] = []; Q.filter(q => q.kind === 'late').forEach(q => { const a = lowest(q.l.agent_id); if (a) pairs.push([q.l, a.id]); }); assignMany(pairs, `Re-assigned: not called within ${ops.firstCallMin} min`); };
  const exportCsv = () => { const rows = [['Kind', 'Waiting (min)', 'Lead', 'Phone', 'Source', 'Campaign', 'Agent', 'Note'], ...Q.map(q => [q.kind, q.mins, q.l.name, q.l.phone, q.l.source, q.l.campaign || '', q.l.agent_id ? staffName(q.l.agent_id) : '', q.note || ''])];
    const csv = '﻿' + rows.map(r => r.map(v => { const t = String(v ?? ''); return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; }).join(',')).join('\r\n'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = `lead-queue_${today()}.csv`; a.click(); log('Exported', a.download); };
  const tabs: [string, string, number | null][] = [['queue', 'Live queue', Q.length], ['day', 'Agent calendar', null], ['agents', 'Agents', agents.length], ['rules', 'Assignment rules', null], ['sla', 'SLA & targets', null], ['clean', 'Duplicates & cleanup', null]];
  return <div>
    <div className="pagehead"><div className="phic"><Icon n="leadops" s={22} /></div><div><h2>Lead operations</h2><p>Who calls which lead, how fast, and what is waiting right now.</p></div><div className="row"><button className="btn" onClick={exportCsv}><Icon n="file" />Export</button><button className="btn" onClick={reassignLate}><Icon n="clock" />Re-assign late leads</button><button className="btn pri" onClick={autoAll}><Icon n="leads" />Assign unassigned</button></div></div>
    <div className="kgrid k5" style={{ marginBottom: 16 }}>
      <KpiCard l="Waiting for first call" v={cnt('new') + cnt('late') + cnt('unassigned')} s={`${cnt('late')} over ${ops.firstCallMin} min`} ic="clock" onClick={() => setTab('queue')} />
      <KpiCard l="Unassigned" v={cnt('unassigned')} s="no agent yet" ic="leads" onClick={() => setTab('queue')} />
      <KpiCard l="Callbacks due today" v={cnt('callback') + cnt('cbLate')} s={cnt('cbLate') + ' late'} ic="phone" onClick={() => setTab('queue')} />
      <KpiCard l="Avg first response today" v={avgFr != null ? avgFr : '—'} u={avgFr != null ? 'min' : ''} s={inSla != null ? `${inSla}% within ${ops.firstCallMin} min` : 'no calls yet'} ic="reports" />
      <KpiCard l="Active agents" v={agents.length} s={ref.staff.filter(s => s.role === 'agent').length + ' agents in total'} ic="users" onClick={() => setTab('agents')} />
    </div>
    <div className="restog" style={{ marginBottom: 12 }}>{tabs.map(([k, n, c]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{n}{c != null && <> <span className={'tcount ' + (k === 'queue' && cnt('late') + cnt('unassigned') ? 'warn' : '')}>{c}</span></>}</button>)}</div>
    {tab === 'queue' && <LiveQueue Q={Q} agents={agents} ops={ops} />}{tab === 'day' && <AgentDay />}{tab === 'agents' && <Agents />}{tab === 'rules' && <Rules />}{tab === 'sla' && <Sla leads={leads} firstCall={firstCall} />}{tab === 'clean' && <Clean />}
  </div>;
}
function LiveQueue({ Q, agents, ops }: { Q: QItem[]; agents: any[]; ops: any }) {
  const { me, staffName, toast } = useApp(); const inv = useInvalidate(); const nav = useNavigate();
  const [q, setQ] = useState(''); const [src, setSrc] = useState('');
  const lab: Record<QK, [string, string]> = { unassigned: ['No agent', 'p-bad'], late: ['First call late', 'p-bad'], cbLate: ['Callback late', 'p-warn'], new: ['New', 'p-info'], callback: ['Callback today', ''] };
  const L = Q.filter(x => (!src || x.l.source === src) && (!q || (x.l.name + ' ' + x.l.phone).toLowerCase().includes(q.toLowerCase())));
  const assign = async (l: Lead, a: string) => { try { await update('leads', l.id, { agent_id: a || null }); await insert('lead_events', { lead_id: l.id, type: 'assign', text: a ? `Assigned to ${staffName(a)}` : 'Unassigned', by_name: me?.name }); inv('leads', 'lead_events'); toast('Lead assigned'); } catch (e: any) { toast(e.message, 'err'); } };
  return <div className="card flush"><div className="filters" style={{ padding: '14px 16px' }}><div className="sfield" style={{ width: 240 }}><Icon n="search" s={16} /><input type="search" placeholder="Search name or phone" value={q} onChange={e => setQ(e.target.value)} /></div>
    <select value={src} onChange={e => setSrc(e.target.value)} style={{ width: 'auto' }}><option value="">All sources</option>{SOURCES.map(x => <option key={x}>{x}</option>)}</select><div className="grow" /><span className="small muted">Oldest and most urgent first · first call target {ops.firstCallMin} min</span></div>
    <div className="tablewrap"><table><thead><tr><th>Waiting</th><th>Lead</th><th>Source</th><th>Why it is here</th><th>Agent</th><th /></tr></thead><tbody>
      {L.map((x, i) => { const late = x.kind === 'late' || x.kind === 'cbLate' || (x.kind === 'unassigned' && x.mins > ops.firstCallMin); const hhmm = new Date(x.due).toTimeString().slice(0, 5);
        return <tr key={x.l.id + i} className={late ? 'lop-late' : ''}><td><b className={late ? 'db' : ''}>{fmtW(x.mins)}</b><div className="small muted">{x.kind.startsWith('cb') || x.kind === 'callback' ? 'due ' + hhmm : 'since ' + hhmm}</div></td>
          <td><button className="lnk" onClick={() => nav(`/leads/${x.l.id}`)}><b>{x.l.name}</b></button><div className="small muted">{x.l.phone}</div></td><td className="small">{x.l.source}{x.l.campaign && <div className="muted">{x.l.campaign}</div>}</td>
          <td><span className={'pill ' + lab[x.kind][1]}>{lab[x.kind][0]}</span>{x.note && <div className="small muted">{x.note}</div>}</td>
          <td><select value={x.l.agent_id || ''} onChange={e => assign(x.l, e.target.value)} style={{ width: 'auto' }} aria-label="Agent"><option value="">Unassigned</option>{agents.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></td>
          <td><div className="row" style={{ gap: 6, justifyContent: 'flex-end', flexWrap: 'nowrap' }}><a className="btn sm pri" href={`tel:${x.l.phone}`}><Icon n="phone" s={13} />Call</a><button className="btn sm" onClick={() => nav(`/leads/${x.l.id}`)}>Open</button></div></td></tr>; })}
      {!L.length && <tr><td colSpan={6}><div className="empty">Queue is empty. Every new lead has been called.</div></td></tr>}</tbody></table></div></div>;
}
function Sla({ leads, firstCall }: { leads: Lead[]; firstCall: (l: Lead) => number | null }) {
  const { ref, reloadRef, staffName, toast, log } = useApp(); const ops = useOps(); const nav = useNavigate(); const inv = useInvalidate();
  const { data: calls = [] } = useRows<any>('lead_calls', { select: 'lead_id' });
  const [o, setO] = useState({ firstCallMin: ops.firstCallMin, maxAttempts: ops.maxAttempts, staleDays: ops.staleDays, retry: (ops.retry || ['1 h', '4 h', 'next day']).join(', '), calls: ops.targets?.calls ?? 60, bookings: ops.targets?.bookings ?? 8, answerRate: ops.targets?.answerRate ?? 60 });
  const within = leads.map(firstCall).filter((x): x is number => x != null); const pct = within.length ? Math.round(within.filter(x => x <= ops.firstCallMin).length / within.length * 100) : 0;
  const B: [string, number, number][] = [['Under 5 min', 0, 5], ['5–15 min', 5, 15], ['15–60 min', 15, 60], ['1–4 hours', 60, 240], ['Over 4 hours', 240, 1e9]];
  const n = (id: string) => calls.filter((c: any) => c.lead_id === id).length;
  const tries = leads.filter(l => LOP_OPEN.includes(l.status) && n(l.id) >= ops.maxAttempts);
  const save = async () => { const v = { ...(ref.settings.lead_ops || {}), firstCallMin: +o.firstCallMin, maxAttempts: +o.maxAttempts, staleDays: +o.staleDays, retry: String(o.retry).split(',').map((x: string) => x.trim()).filter(Boolean), targets: { calls: +o.calls, bookings: +o.bookings, answerRate: +o.answerRate } };
    const { error } = await supabase.from('settings').upsert({ key: 'lead_ops', value: v }, { onConflict: 'key' }); if (error) return toast(error.message, 'err'); log('Saved SLA', ''); await reloadRef(); toast('SLA and targets saved'); };
  const lost = async (l: Lead) => { try { await update('leads', l.id, { status: 'Not interested' }); await insert('lead_events', { lead_id: l.id, type: 'status', text: `Closed as lost after ${n(l.id)} attempts`, by_name: 'System' }); inv('leads'); toast('Closed as lost'); } catch (e: any) { toast(e.message, 'err'); } };
  return <div><div className="grid g2" style={{ alignItems: 'start' }}>
    <div className="card"><div className="card-h"><div><h2>Speed to first call</h2><p className="small muted">{pct}% of called leads got their first call within {ops.firstCallMin} min</p></div></div><HBars rows={B.map(([l, a, b]) => ({ l, v: within.filter(x => x >= a && x < b).length }))} /></div>
    <div className="card"><div className="card-h"><h2>Rules the team works to</h2></div>
      <div className="grid2"><Field label="First call within"><select value={o.firstCallMin} onChange={e => setO({ ...o, firstCallMin: +e.target.value })}>{[5, 10, 15, 30, 60].map(m => <option key={m} value={m}>{m} minutes</option>)}</select></Field>
        <Field label="Most call attempts"><input type="number" value={o.maxAttempts} onChange={e => setO({ ...o, maxAttempts: +e.target.value })} /></Field>
        <Field label="No answer: try again after"><input value={o.retry} onChange={e => setO({ ...o, retry: e.target.value })} /></Field>
        <Field label="Close as lost after no reply for"><select value={o.staleDays} onChange={e => setO({ ...o, staleDays: +e.target.value })}>{[7, 14, 21, 30].map(d => <option key={d} value={d}>{d} days</option>)}</select></Field></div>
      <h3 style={{ margin: '10px 0 6px', fontSize: 13 }}>Daily targets per agent</h3>
      <div className="grid g3"><Field label="Calls"><input type="number" value={o.calls} onChange={e => setO({ ...o, calls: +e.target.value })} /></Field><Field label="Bookings"><input type="number" value={o.bookings} onChange={e => setO({ ...o, bookings: +e.target.value })} /></Field><Field label="Answer rate %"><input type="number" value={o.answerRate} onChange={e => setO({ ...o, answerRate: +e.target.value })} /></Field></div>
      <div className="row" style={{ justifyContent: 'flex-end' }}><button className="btn pri" onClick={save}>Save</button></div></div></div>
    <div className="card flush" style={{ marginTop: 12 }}><div className="card-h" style={{ padding: '14px 18px 0' }}><h2>Reached the attempt limit <span className="tcount">{tries.length}</span></h2><span className="small muted">{ops.maxAttempts}+ calls and still open</span></div>
      <div className="tablewrap"><table><tbody>{tries.map(l => <tr key={l.id}><td><button className="lnk" onClick={() => nav(`/leads/${l.id}`)}><b>{l.name}</b></button></td><td className="small">{n(l.id)} calls</td><td><span className={'pill ' + leadCls(l.status)}>{l.status}</span></td><td className="small">{l.agent_id ? staffName(l.agent_id) : '—'}</td><td><button className="btn sm" onClick={() => lost(l)}>Close as lost</button></td></tr>)}{!tries.length && <tr><td><div className="empty small">None</div></td></tr>}</tbody></table></div></div>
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
