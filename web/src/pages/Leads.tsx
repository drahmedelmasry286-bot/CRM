import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../lib/app';
import { insert, insertMany, newId, update, useInvalidate, useRows } from '../lib/db';
import { fdate } from '../lib/format';
import { Avatar, Field, Icon, Loading, Modal } from '../components/ui';
import type { Lead } from '../lib/types';
import { useUrlParam } from '../lib/urlparam';
import { supabase } from '../lib/supabase';
import MetaLeads from './MetaLeads';

export const LEAD_STATUSES = ['New', 'Contacted', 'No answer', 'Interested', 'Thinking', 'Booked', 'Attended', 'Not interested', 'Wrong number'];
export const leadCls = (s: string) => ({ New: 'p-info', Booked: 'p-good', Attended: 'p-good', Interested: 'p-acc', Thinking: 'p-warn', 'No answer': 'p-warn', 'Not interested': 'p-bad', 'Wrong number': 'p-bad' } as Record<string, string>)[s] || '';
export const SOURCES = ['Meta form', 'Google Ads', 'WhatsApp', 'Instagram DM', 'Facebook DM', 'Referral', 'Phone call', 'Walk-in', 'Website form'];

// Meta forms first: those are the real leads (from the Meta leads system). Google and DMs
// tabs are hidden until those sources are connected.
const SRC_TABS: [string, string, string[] | null][] = [['meta', 'Meta forms', ['Meta form']], ['all', 'All leads', null], ['other', 'Calls, walk-ins & referrals', ['Phone call', 'Walk-in', 'Referral', 'Website form']]];
const KPI_ST: [string, string, string][] = [['New', 'plus', 'blue'], ['Contacted', 'phone', 'teal'], ['Interested', 'flag', 'amber'], ['Booked', 'check', 'green'], ['Not interested', 'x', 'red']];
export const normPhone = (p: string) => { let d = String(p || '').replace(/\D/g, ''); if (d.startsWith('0020')) d = d.slice(4); else if (d.startsWith('20') && d.length === 12) d = d.slice(2); if (d.length === 10 && d.startsWith('1')) d = '0' + d; return d; };
export const validPhone = (p: string) => /^01[0125]\d{8}$/.test(p);
const F = { src: 'meta', q: '', status: '', agent: '', campaign: '' };

export default function Leads() {
  const { me, role, staffName, ref } = useApp(); const nav = useNavigate();
  const mineOnly = role === 'agent'; const sup = ['admin', 'subadmin', 'supervisor'].includes(role || '');
  const { data: leads, isLoading } = useRows<Lead>('leads', { filters: mineOnly ? [['agent_id', 'eq', me?.id]] : [], order: [['created_at', false]], limit: 3000 });
  const { data: calls = [] } = useRows<any>('lead_calls', { select: 'lead_id,t,outcome', order: [['t', false]] });
  const [f, setFS] = useState({ ...F }); const set = (p: Partial<typeof F>) => { Object.assign(F, p); setFS({ ...F }); };
  const [modal, setModal] = useState(''); const [sel, setSel] = useState<string[]>([]);
  useUrlParam('new', () => setModal('add'));
  const L = leads || [];
  const tabOf = (k: string) => SRC_TABS.find(t => t[0] === k)!;
  const inTab = (l: Lead, k = f.src) => { const t = tabOf(k)[2]; return !t || t.includes(l.source || ''); };
  const srcL = L.filter(l => inTab(l));
  const qd = normPhone(f.q), q = f.q.toLowerCase();
  const list = useMemo(() => srcL.filter(l => (!q || l.name.toLowerCase().includes(q) || (qd.length >= 3 && l.phone.includes(qd))) && (!f.status || l.status === f.status) && (!f.agent || l.agent_id === f.agent) && (!f.campaign || l.campaign === f.campaign)), [L, f]);
  const lastCall = (id: string) => calls.find((c: any) => c.lead_id === id);
  const agents = ref.staff.filter(s => s.role === 'agent');
  if (isLoading) return <Loading />;
  const allSel = list.length > 0 && list.slice(0, 300).every(l => sel.includes(l.id));
  return <div>
    <div className="pagehead"><div className="phic"><Icon n="leads" s={22} /></div><div><h2>{mineOnly ? 'My leads' : 'All leads'}</h2><p>{f.src === 'meta' ? 'Meta form leads arrive automatically. Changing a status here is sent to Meta.' : mineOnly ? 'Only leads assigned to you are shown.' : 'Add calls, walk-ins and referrals by hand or by CSV.'}</p></div>
      <div className="row">{sup && f.src !== 'meta' && <button className="btn" disabled={!sel.length} onClick={() => setModal('assign')}>{sel.length ? `Assign selected (${sel.length})` : 'Assign selected'}</button>}
        {role !== 'marketing' && f.src !== 'meta' && <><button className="btn" onClick={() => setModal('import')}>Import CSV</button><button className="btn pri" onClick={() => setModal('add')}><Icon n="plus" />Add lead</button></>}</div></div>
    <div className="tabs">{SRC_TABS.map(([k, n]) => <button key={k} className={f.src === k ? 'on' : ''} onClick={() => set({ src: k, campaign: '' })}>{n} {k !== 'meta' && <span className="tag">{L.filter(l => inTab(l, k)).length}</span>}</button>)}</div>
    {f.src === 'meta' ? <MetaLeads /> : <>
    <div className="grid" style={{ gridTemplateColumns: 'repeat(5,minmax(0,1fr))', marginBottom: 14 }}>{KPI_ST.map(([st, ic, tone]) => <button key={st} className={'card kpi kpi2 tone-' + tone} style={{ textAlign: 'start', cursor: 'pointer', ...(f.status === st ? { borderColor: 'var(--accent)', boxShadow: '0 0 0 3px var(--accent-soft)' } : {}) }} onClick={() => set({ status: f.status === st ? '' : st })}><div className="kic"><Icon n={ic} s={18} /></div><div className="v">{srcL.filter(l => l.status === st).length}</div><div className="l">{st}</div></button>)}</div>
    <div className="card flush">
      <div style={{ padding: '12px 14px', borderBottom: '1px solid var(--line)' }} className="filters">
        <div className="sfield" style={{ width: 240 }}><Icon n="search" s={16} /><input type="search" placeholder="Search name or phone" value={f.q} onChange={e => set({ q: e.target.value })} aria-label="Search leads" /></div>
        <select value={f.status} onChange={e => set({ status: e.target.value })} aria-label="Status"><option value="">All statuses</option>{LEAD_STATUSES.map(x => <option key={x}>{x}</option>)}</select>
        {!mineOnly && <select value={f.agent} onChange={e => set({ agent: e.target.value })} aria-label="Agent"><option value="">All agents</option>{agents.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select>}
        <select value={f.campaign} onChange={e => set({ campaign: e.target.value })} aria-label="Campaign"><option value="">All campaigns / details</option>{[...new Set(srcL.map(l => l.campaign).filter(Boolean))].map(c => <option key={c!}>{c}</option>)}</select>
        <button className="btn sm ghost" onClick={() => set({ q: '', status: '', agent: '', campaign: '' })}>Clear</button>
        <span className="small muted" style={{ marginInlineStart: 'auto' }}>{list.length} leads</span></div>
      <div className="tablewrap"><table><thead><tr>{sup && <th style={{ width: 32 }}><input type="checkbox" aria-label="Select all" checked={allSel} onChange={e => setSel(e.target.checked ? [...new Set([...sel, ...list.slice(0, 300).map(l => l.id)])] : sel.filter(id => !list.some(l => l.id === id)))} /></th>}<th>Lead</th><th>Phone</th><th>Source</th><th>Status</th><th>Agent</th><th>Created</th><th>Last call</th><th /></tr></thead><tbody>
        {list.slice(0, 300).map(l => { const lc = lastCall(l.id); const fm: any = l.form || {}; return <tr key={l.id} className="click" onClick={() => nav(`/leads/${l.id}`)}>
          {sup && <td onClick={e => e.stopPropagation()}><input type="checkbox" aria-label={'Select ' + l.name} checked={sel.includes(l.id)} onChange={e => setSel(e.target.checked ? [...sel, l.id] : sel.filter(x => x !== l.id))} /></td>}
          <td><div className="row" style={{ gap: 10, flexWrap: 'nowrap' }}><Avatar name={l.name} size={34} /><div><b>{l.name}</b><div className="small muted">{[fm.goal, fm.city].filter(Boolean).join(' · ') || fm.note || '—'}</div></div></div></td>
          <td className="num small">{role === 'accountant' ? '•••• ' + l.phone.slice(-3) : l.phone}</td>
          <td className="small"><span className="tag">{l.source}</span><div className="muted" style={{ marginTop: 2 }}>{l.campaign}</div></td>
          <td><span className={'pill ' + leadCls(l.status)}>{l.status}</span></td><td className="small">{l.agent_id ? staffName(l.agent_id) : '—'}</td>
          <td className="small">{fdate(l.created_at)} · {new Date(l.created_at).toTimeString().slice(0, 5)}</td><td className="small">{lc ? lc.outcome : <span className="muted">—</span>}</td><td><button className="btn sm">Open</button></td></tr>; })}
        {!list.length && <tr><td colSpan={9}><div className="empty">No leads match these filters</div></td></tr>}
      </tbody></table></div>
      {list.length > 300 && <div className="small muted" style={{ padding: 12 }}>Showing the newest 300 of {list.length}. Use the filters to narrow down.</div>}
    </div></>}
    {modal === 'add' && <AddLead onClose={() => setModal('')} />}
    {modal === 'import' && <ImportCsv leads={L} onClose={() => setModal('')} />}
    {modal === 'assign' && <AssignLeads ids={sel} leads={L} onClose={() => setModal('')} onDone={() => setSel([])} />}
    {modal === 'sim' && <SimulateLead leads={L} onClose={() => setModal('')} />}
  </div>;
}
const OPEN = ['New', 'No answer', 'Thinking', 'Interested', 'Contacted'];
function pickAgent(agents: any[], leads: Lead[]) { const c = agents.map(a => leads.filter(l => l.agent_id === a.id && OPEN.includes(l.status)).length); return agents[c.indexOf(Math.min(...c))]; }
function AssignLeads({ ids, leads, onClose, onDone }: { ids: string[]; leads: Lead[]; onClose: () => void; onDone: () => void }) {
  const { ref, me, toast, log } = useApp(); const inv = useInvalidate(); const agents = ref.staff.filter(s => s.role === 'agent');
  const [a, setA] = useState(agents[0]?.id || '');
  const save = async () => { const nm = agents.find(x => x.id === a)?.name; try { for (const id of ids) await update('leads', id, { agent_id: a }); await insertMany('lead_events', ids.map(id => ({ lead_id: id, type: 'assign', text: 'Assigned to ' + nm, by_name: me?.name }))); await insert('notifications', { text: `${ids.length} lead(s) assigned to ${nm}` }); log('Assigned leads', `${ids.length} → ${nm}`); inv('leads', 'notifications'); onDone(); onClose(); toast(`${ids.length} lead(s) assigned to ${nm}`); } catch (e: any) { toast(e.message, 'err'); } };
  return <Modal title={`Assign ${ids.length} lead${ids.length > 1 ? 's' : ''}`} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" onClick={save}>Assign</button></>}>
    <Field label="Agent"><select value={a} onChange={e => setA(e.target.value)}>{agents.map(u => <option key={u.id} value={u.id}>{u.name} · {leads.filter(l => l.agent_id === u.id && !['Booked', 'Not interested', 'Wrong number'].includes(l.status)).length} open</option>)}</select></Field>
    <p className="small muted" style={{ margin: 0 }}>The agent gets an in-app alert.</p></Modal>;
}
function ImportCsv({ leads, onClose }: { leads: Lead[]; onClose: () => void }) {
  const { ref, me, toast, log } = useApp(); const inv = useInvalidate(); const agents = ref.staff.filter(s => s.role === 'agent' && s.active);
  const [txt, setTxt] = useState(''); const [pick, setPick] = useState('auto'); const [busy, setBusy] = useState(false);
  const rows = useMemo(() => { const r = txt.split(/\r?\n/).map(l => l.split(',').map(x => x.trim())).filter(x => x.length >= 2 && x[0]); if (r.length && !/\d/.test(r[0][1])) r.shift();
    return r.map(x => { const ph = normPhone(x[1]); const src = SOURCES.find(s => s.toLowerCase() === (x[2] || '').toLowerCase()) || 'Phone call'; const st = !validPhone(ph) ? 'Invalid phone' : leads.some(l => l.phone === ph) ? 'Duplicate → merge' : 'New'; return { name: x[0], phone: ph, source: src, st }; }); }, [txt]);
  const read = (fl?: File) => { if (!fl) return; const rd = new FileReader(); rd.onload = () => setTxt(String(rd.result)); rd.readAsText(fl); };
  const go = async () => { const ok = rows.filter(x => x.st !== 'Invalid phone'); if (!ok.length) return toast('Nothing to import. Add rows with a name and a valid phone.', 'err'); setBusy(true);
    try { let k = 0, added = 0, merged = 0; const day = new Date().toISOString().slice(0, 10);
      for (const x of ok) { const ex = leads.find(l => l.phone === x.phone); if (ex) { await insert('lead_events', { lead_id: ex.id, type: 'lead', text: `Appeared again in CSV import (${x.source}) · merged`, by_name: me?.name }); merged++; continue; }
        const ag = pick === 'auto' ? agents[k++ % Math.max(1, agents.length)]?.id : pick; const l = await insert<Lead>('leads', { id: newId('L'), name: x.name, phone: x.phone, source: x.source, campaign: 'CSV import ' + day, status: 'New', agent_id: ag || null, form: {} });
        await insertMany('lead_events', [{ lead_id: l.id, type: 'lead', text: 'Lead imported from CSV · ' + x.source, by_name: me?.name }, ...(ag ? [{ lead_id: l.id, type: 'assign', text: 'Assigned to ' + ref.staff.find(s => s.id === ag)?.name, by_name: me?.name }] : [])]); added++; }
      log('Imported leads', `${added} added, ${merged} merged`); await insert('notifications', { text: `${added} leads imported from CSV` }); inv('leads', 'notifications'); toast(`${added} leads imported${merged ? `, ${merged} merged into existing leads` : ''}.`); onClose();
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); } };
  const ok = rows.filter(x => x.st === 'New').length, dup = rows.filter(x => x.st.startsWith('Dup')).length, bad = rows.filter(x => x.st === 'Invalid phone').length;
  return <Modal wide title="Import leads from CSV" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" disabled={busy} onClick={go}>Import</button></>}>
    <p className="small muted" style={{ margin: 0 }}>Columns: <b>name, phone, source</b> (source optional). First row can be headers. Duplicate numbers are merged, not added twice.</p>
    <Field label="CSV file"><input type="file" accept=".csv,text/csv" onChange={e => read(e.target.files?.[0])} /></Field>
    <Field label="Or paste rows"><textarea value={txt} onChange={e => setTxt(e.target.value)} rows={4} placeholder={'name,phone,source\nMona Sayed,01012345678,Instagram DM\nAli Fouad,+20 115 555 4433,Phone call'} /></Field>
    <Field label="Assign to"><select value={pick} onChange={e => setPick(e.target.value)}><option value="auto">Spread across agents (round-robin)</option>{agents.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select></Field>
    {rows.length > 0 && <><div className="small" style={{ marginBottom: 6 }}><b>{ok}</b> new · <b>{dup}</b> will merge · <b style={{ color: 'var(--bad)' }}>{bad}</b> skipped (invalid phone)</div>
      <div className="tablewrap" style={{ maxHeight: 200, overflow: 'auto', border: '1px solid var(--line)', borderRadius: 8 }}><table><thead><tr><th>Name</th><th>Phone</th><th>Source</th><th>Result</th></tr></thead><tbody>{rows.map((x, i) => <tr key={i}><td>{x.name}</td><td className="num small">{x.phone}</td><td className="small">{x.source}</td><td><span className={'pill ' + (x.st === 'New' ? 'p-good' : x.st === 'Invalid phone' ? 'p-bad' : 'p-warn')}>{x.st}</span></td></tr>)}</tbody></table></div></>}
  </Modal>;
}
function SimulateLead({ leads, onClose }: { leads: Lead[]; onClose: () => void }) {
  const { ref, toast, log } = useApp(); const inv = useInvalidate(); const nav = useNavigate();
  const [f, setF] = useState({ name: 'Test Lead ' + Math.floor(Math.random() * 900 + 100), phone: '010' + String(Math.floor(Math.random() * 1e8)).padStart(8, '0'), campaign: 'Sleeve – Cairo – Nov', goal: 'Lose 20+ kg', city: 'Cairo' });
  const run = async () => { const ph = normPhone(f.phone); if (!validPhone(ph)) return toast('Enter a valid Egyptian mobile', 'err');
    try { const ex = leads.find(l => l.phone === ph);
      if (ex) { await insert('lead_events', { lead_id: ex.id, type: 'lead', text: `Same phone submitted again from "${f.campaign}" · merged into this lead (no duplicate created)`, by_name: 'System' }); await insert('notifications', { text: `Duplicate lead merged into ${ex.name}` }); inv('leads', 'notifications'); toast(`Existing phone · merged into ${ex.name} instead of creating a duplicate.`); onClose(); return; }
      const ag = pickAgent(ref.staff.filter(s => s.role === 'agent' && s.active), leads);
      const l = await insert<Lead>('leads', { id: newId('L'), name: f.name, phone: ph, source: 'Meta form', campaign: f.campaign, ad: 'Ad 2', form: { goal: f.goal, city: f.city }, status: 'New', agent_id: ag?.id || null });
      await insertMany('lead_events', [{ lead_id: l.id, type: 'lead', text: 'Lead created from Meta lead form · ' + f.campaign, by_name: 'System' }, ...(ag ? [{ lead_id: l.id, type: 'assign', text: `Auto-assigned to ${ag.name} (lowest open load)`, by_name: 'System' }] : []), { lead_id: l.id, type: 'wa', text: 'WhatsApp template queued: Welcome', by_name: 'System' }]);
      await insert('wa_log', { to_name: l.name, template: 'Welcome', status: 'Queued' }); await insert('notifications', { text: `New Meta lead assigned to ${ag?.name || 'nobody'}: ${l.name}` });
      log('Simulated Meta lead', l.name); inv('leads', 'notifications', 'lead_events'); toast(`New Meta lead ${l.name} arrived and was assigned to ${ag?.name || 'nobody'}.`); onClose(); nav(`/leads/${l.id}`);
    } catch (e: any) { toast(e.message, 'err'); } };
  return <Modal title="Simulate a Meta lead (testing)" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" onClick={run}>Send test lead</button></>}>
    <p className="small muted" style={{ marginTop: 0 }}>Creates a lead exactly like the Meta webhook will: auto-assigned to the agent with the fewest open leads, welcome WhatsApp queued, and merged if the phone already exists.</p>
    <div className="grid2"><Field label="Name"><input value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></Field><Field label="Phone"><input value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} /></Field>
      <Field label="Campaign"><input value={f.campaign} onChange={e => setF({ ...f, campaign: e.target.value })} /></Field><Field label="Goal"><input value={f.goal} onChange={e => setF({ ...f, goal: e.target.value })} /></Field><Field label="City"><input value={f.city} onChange={e => setF({ ...f, city: e.target.value })} /></Field></div>
  </Modal>;
}
function AddLead({ onClose }: { onClose: () => void }) {
  const { me, ref, toast, log } = useApp(); const inv = useInvalidate(); const nav = useNavigate();
  const agents = ref.staff.filter(s => s.role === 'agent' && s.active);
  const [f, setF] = useState({ name: '', phone: '', source: 'Phone call', campaign: '', agent_id: me?.role === 'agent' ? me.id : 'auto', note: '', goal: '', city: '' });
  const set = (k: string, v: string) => setF(x => ({ ...x, [k]: v }));
  async function save() {
    const ph = normPhone(f.phone); if (!f.name.trim() || !validPhone(ph)) return toast('Enter a name and an Egyptian mobile number', 'err');
    const { data: ex } = await supabase.from('leads').select('id,name').eq('phone', ph).maybeSingle(); if (ex) { toast(`This number already belongs to ${ex.name} · opening that lead`, 'err'); nav(`/leads/${ex.id}`); onClose(); return; }
    try {
      let agentId = f.agent_id; let how = 'by hand';
      if (agentId === 'auto') { const { data: open } = await supabase.from('leads').select('agent_id').in('status', OPEN); const c = agents.map(a => (open || []).filter((x: any) => x.agent_id === a.id).length); agentId = agents[c.indexOf(Math.min(...c))]?.id || ''; how = 'auto, lowest open load'; }
      const l = await insert<Lead>('leads', { id: newId('L'), name: f.name.trim(), phone: ph, source: f.source, campaign: f.campaign || null, agent_id: agentId || null, status: 'New', form: { ...(f.goal ? { goal: f.goal } : {}), ...(f.city ? { city: f.city } : {}), ...(f.note ? { note: f.note } : {}) } });
      f.agent_id = agentId; void how;
      await insertMany('lead_events', [{ lead_id: l.id, type: 'lead', text: `Lead added by hand · ${f.source}`, by_name: me?.name }, ...(f.agent_id ? [{ lead_id: l.id, type: 'assign', text: `Assigned to ${ref.staff.find(s => s.id === f.agent_id)?.name}`, by_name: me?.name }] : [])]);
      log('Added lead', l.name); inv('leads'); toast('Lead added'); nav(`/leads/${l.id}`);
    } catch (e: any) { toast(e.message, 'err'); }
  }
  return <Modal title="Add lead" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" onClick={save}>Add lead</button></>}>
    <div className="grid2"><Field label="Name"><input value={f.name} onChange={e => set('name', e.target.value)} autoFocus /></Field><Field label="Mobile"><input value={f.phone} onChange={e => set('phone', e.target.value)} placeholder="01012345678" /></Field>
      <Field label="Source"><select value={f.source} onChange={e => set('source', e.target.value)}>{SOURCES.filter(s => s !== 'Meta form').map(s => <option key={s}>{s}</option>)}</select></Field><Field label="Campaign"><input value={f.campaign} onChange={e => set('campaign', e.target.value)} /></Field>
      <Field label="Goal"><input value={f.goal} onChange={e => set('goal', e.target.value)} placeholder="e.g. Lose 20+ kg" /></Field><Field label="City"><input value={f.city} onChange={e => set('city', e.target.value)} /></Field>
      <Field label="Agent"><select value={f.agent_id} disabled={me?.role === 'agent'} onChange={e => set('agent_id', e.target.value)}><option value="auto">Auto-assign (lowest open load)</option><option value="">Unassigned</option>{agents.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field><Field label="Note"><input value={f.note} onChange={e => set('note', e.target.value)} /></Field></div>
  </Modal>;
}
