import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../lib/app';
import { insert, insertMany, newId, useInvalidate, useRows } from '../lib/db';
import { ago, fdate } from '../lib/format';
import { CountTabs, Field, Icon, Loading, Modal, Search } from '../components/ui';
import type { Lead } from '../lib/types';

export const LEAD_STATUSES = ['New', 'Contacted', 'No answer', 'Interested', 'Thinking', 'Booked', 'Attended', 'Not interested', 'Wrong number'];
export const leadCls = (s: string) => ({ New: 'p-info', Booked: 'p-good', Attended: 'p-good', Interested: 'p-acc', Thinking: 'p-warn', 'No answer': 'p-warn', 'Not interested': 'p-bad', 'Wrong number': 'p-bad' } as Record<string, string>)[s] || '';
export const SOURCES = ['Meta form', 'Google Ads', 'WhatsApp', 'Instagram DM', 'Facebook DM', 'Referral', 'Phone call', 'Walk-in', 'Website form'];

export default function Leads() {
  const { me, role, staffName, ref } = useApp(); const nav = useNavigate();
  const mineOnly = role === 'agent';
  const { data: leads, isLoading } = useRows<Lead>('leads', { filters: mineOnly ? [['agent_id', 'eq', me?.id]] : [], order: [['created_at', false]], limit: 1000 });
  const [tab, setTab] = useState('open'); const [q, setQ] = useState(''); const [src, setSrc] = useState(''); const [agent, setAgent] = useState(''); const [add, setAdd] = useState(false);
  const L = leads || [];
  const groups: Record<string, (l: Lead) => boolean> = { open: l => ['New', 'Contacted', 'No answer', 'Interested', 'Thinking'].includes(l.status), new: l => l.status === 'New', follow: l => ['Interested', 'Thinking', 'No answer'].includes(l.status), booked: l => ['Booked', 'Attended'].includes(l.status), lost: l => ['Not interested', 'Wrong number'].includes(l.status), all: () => true };
  const list = useMemo(() => L.filter(groups[tab]).filter(l => (!src || l.source === src) && (!agent || l.agent_id === agent) && (!q || (l.name + l.phone + (l.campaign || '')).toLowerCase().includes(q.toLowerCase()))), [L, tab, q, src, agent]);
  const agents = ref.staff.filter(s => s.role === 'agent');
  if (isLoading) return <Loading />;
  return <div>
    <div className="fu2-top"><CountTabs value={tab} onChange={setTab} tabs={[['open', 'Open', L.filter(groups.open).length], ['new', 'New', L.filter(groups.new).length, 'bad'], ['follow', 'Follow up', L.filter(groups.follow).length], ['booked', 'Booked', L.filter(groups.booked).length], ['lost', 'Lost', L.filter(groups.lost).length], ['all', 'All', L.length]]} />
      <button className="btn pri" onClick={() => setAdd(true)}><Icon n="plus" />Add lead</button></div>
    <div className="card fu2-bar"><Search value={q} onChange={setQ} placeholder="Search name, phone or campaign" />
      <select value={src} onChange={e => setSrc(e.target.value)}><option value="">All sources</option>{SOURCES.map(s => <option key={s}>{s}</option>)}</select>
      {!mineOnly && <select value={agent} onChange={e => setAgent(e.target.value)}><option value="">All agents</option>{agents.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select>}</div>
    <div className="card flush"><div className="tablewrap"><table className="tbl-clean"><thead><tr><th>Lead</th><th>Source</th><th>Status</th><th>Agent</th><th>Created</th></tr></thead><tbody>
      {list.slice(0, 300).map(l => <tr key={l.id} className="clk" onClick={() => nav(`/leads/${l.id}`)}><td><b>{l.name}</b><div className="small muted">{l.phone}</div></td><td>{l.source}<div className="small muted">{l.campaign}</div></td><td><span className={'pill ' + leadCls(l.status)}>{l.status}</span></td><td className="small">{staffName(l.agent_id)}</td><td className="small">{fdate(l.created_at)}<div className="muted">{ago(l.created_at)}</div></td></tr>)}
      {!list.length && <tr><td colSpan={5}><div className="empty">No leads here</div></td></tr>}
    </tbody></table></div></div>
    {add && <AddLead onClose={() => setAdd(false)} />}
  </div>;
}
function AddLead({ onClose }: { onClose: () => void }) {
  const { me, ref, toast, log } = useApp(); const inv = useInvalidate(); const nav = useNavigate();
  const agents = ref.staff.filter(s => s.role === 'agent' && s.active);
  const [f, setF] = useState({ name: '', phone: '', source: 'Phone call', campaign: '', agent_id: me?.role === 'agent' ? me.id : agents[0]?.id || '', note: '' });
  const set = (k: string, v: string) => setF(x => ({ ...x, [k]: v }));
  async function save() {
    if (!f.name.trim() || !/^01[0125]\d{8}$/.test(f.phone.trim())) return toast('Enter a name and an Egyptian mobile number', 'err');
    try {
      const l = await insert<Lead>('leads', { id: newId('L'), name: f.name.trim(), phone: f.phone.trim(), source: f.source, campaign: f.campaign || null, agent_id: f.agent_id || null, status: 'New', form: f.note ? { note: f.note } : {} });
      await insertMany('lead_events', [{ lead_id: l.id, type: 'lead', text: `Lead added by hand · ${f.source}`, by_name: me?.name }, ...(f.agent_id ? [{ lead_id: l.id, type: 'assign', text: `Assigned to ${ref.staff.find(s => s.id === f.agent_id)?.name}`, by_name: me?.name }] : [])]);
      log('Added lead', l.name); inv('leads'); toast('Lead added'); nav(`/leads/${l.id}`);
    } catch (e: any) { toast(e.message, 'err'); }
  }
  return <Modal title="Add lead" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" onClick={save}>Add lead</button></>}>
    <div className="grid2"><Field label="Name"><input value={f.name} onChange={e => set('name', e.target.value)} autoFocus /></Field><Field label="Mobile"><input value={f.phone} onChange={e => set('phone', e.target.value)} placeholder="01012345678" /></Field>
      <Field label="Source"><select value={f.source} onChange={e => set('source', e.target.value)}>{SOURCES.map(s => <option key={s}>{s}</option>)}</select></Field><Field label="Campaign"><input value={f.campaign} onChange={e => set('campaign', e.target.value)} /></Field>
      <Field label="Agent"><select value={f.agent_id} onChange={e => set('agent_id', e.target.value)}><option value="">Unassigned</option>{agents.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field><Field label="Note"><input value={f.note} onChange={e => set('note', e.target.value)} /></Field></div>
  </Modal>;
}
