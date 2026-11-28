import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useApp } from '../lib/app';
import { insert, newId, update, useInvalidate, useRows } from '../lib/db';
import { fdate, hm } from '../lib/format';
import { ApptPill, Avatar, Field, Icon, Loading, Modal } from '../components/ui';
import { BookModal, NewPatientModal } from '../components/modals';
import { LEAD_STATUSES, leadCls } from './Leads';
import { WaModal } from '../components/WaModal';
import { CallbackModal } from './LeadOps';
import type { Appointment, Lead } from '../lib/types';

export default function LeadDetail() {
  const { id = '' } = useParams(); const { me, ref, staffName, toast, log, doc } = useApp(); const inv = useInvalidate(); const nav = useNavigate();
  const { data: rows, isLoading } = useRows<Lead>('leads', { filters: [['id', 'eq', id]] });
  const { data: events = [] } = useRows('lead_events', { filters: [['lead_id', 'eq', id]], order: [['t', false]] });
  const { data: calls = [] } = useRows('lead_calls', { filters: [['lead_id', 'eq', id]], order: [['t', false]] });
  const { data: appts = [] } = useRows<Appointment>('appointments', { filters: [['lead_id', 'eq', id]], order: [['date', false]] });
  const { data: cbs = [] } = useRows<any>('lead_callbacks', { filters: [['lead_id', 'eq', id]], order: [['t', false]] });
  const [call, setCall] = useState(false); const [wa, setWa] = useState(false); const [cb, setCb] = useState(false); const [book, setBook] = useState(false); const [conv, setConv] = useState(false);
  const l = rows?.[0];
  if (isLoading) return <Loading />;
  if (!l) return <div className="card empty">Lead not found. <Link to="/leads">Back</Link></div>;
  const setStatus = async (s: string) => { await update('leads', l.id, { status: s }); await insert('lead_events', { lead_id: l.id, type: 'status', text: `Status changed to ${s}`, by_name: me?.name }); log('Lead status', `${l.name} → ${s}`); inv('leads', 'lead_events'); toast(`Status: ${s}`); };
  const setAgent = async (a: string) => { await update('leads', l.id, { agent_id: a || null }); await insert('lead_events', { lead_id: l.id, type: 'assign', text: `Assigned to ${staffName(a)}`, by_name: me?.name }); inv('leads', 'lead_events'); toast('Agent changed'); };
  return <div>
    <div className="card ph2"><div className="ph2-top"><Avatar name={l.name} size={52} /><div className="ph2-id"><div className="ph2-n"><h1>{l.name}</h1><span className={'pill ' + leadCls(l.status)}>{l.status}</span></div><div className="ph2-m">{l.phone}<i />{l.source}{l.campaign && <><i />{l.campaign}</>}<i />Added {fdate(l.created_at)}</div></div>
      <div className="pabs2">
        <button className="pab2 chat" onClick={() => setWa(true)}><Icon n="whatsapp" s={17} /><span>Chat</span></button>
        <button className="pab2" onClick={() => setCb(true)}><Icon n="clock" s={17} /><span>Call back later</span></button>
        <button className="pab2 call" onClick={() => setCall(true)}><Icon n="phone" s={17} /><span>Log call</span></button>
        {l.patient_id ? <button className="pab2" onClick={() => nav(`/patients/${l.patient_id}`)}><Icon n="patients" s={17} /><span>Patient file</span></button> : <button className="pab2" onClick={() => setConv(true)}><Icon n="patients" s={17} /><span>Open file</span></button>}
        <button className="pab2 book" onClick={() => setBook(true)}><Icon n="calendar" s={17} /><span>Book</span></button>
      </div></div>
      <div className="ph2-s"><div><span>Status</span><select value={l.status} onChange={e => setStatus(e.target.value)} style={{ marginTop: 4 }}>{LEAD_STATUSES.map(s => <option key={s}>{s}</option>)}</select></div>
        <div><span>Agent</span><select value={l.agent_id || ''} onChange={e => setAgent(e.target.value)} style={{ marginTop: 4 }} disabled={me?.role === 'agent'}><option value="">Unassigned</option>{ref.staff.filter(s => s.role === 'agent').map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
        <div><span>Calls</span><b>{calls.length}</b></div>{Object.entries(l.form || {}).slice(0, 3).map(([k, v]) => <div key={k}><span>{k}</span><b>{String(v)}</b></div>)}</div></div>
    <div className="grid2" style={{ alignItems: 'start' }}>
      <div className="card flush"><div className="aps-h"><h2>Timeline</h2><span className="tcount">{events.length}</span></div>
        {events.map((e: any) => <div key={e.id} className="api" style={{ cursor: 'default', gridTemplateColumns: '110px minmax(0,1fr)' }}><span className="small muted">{fdate(e.t)} · {new Date(e.t).toTimeString().slice(0, 5)}</span><div className="apm"><div><b style={{ fontWeight: 500, whiteSpace: 'normal' }}>{e.text}</b></div><span>{e.by_name}</span></div></div>)}</div>
      <div>
        <div className="card flush" style={{ marginBottom: 14 }}><div className="aps-h"><h2>Calls</h2><span className="tcount">{calls.length}</span></div>{calls.map((c: any) => <div key={c.id} className="kvr" style={{ padding: '10px 18px' }}><span>{fdate(c.t)} · {c.by_name}<div className="small">{c.comment}</div></span><b>{c.outcome}</b></div>)}{!calls.length && <div className="empty small">No calls yet</div>}</div>
        <div className="card flush" style={{ marginBottom: 14 }}><div className="aps-h"><h2>Callbacks</h2><span className="tcount">{cbs.length}</span></div>{cbs.map((c: any) => <div key={c.id} className="kvr" style={{ padding: '10px 18px' }}><span>{fdate(c.t)} {new Date(c.t).toTimeString().slice(0, 5)} · {c.note}</span><span className={'pill ' + (c.done ? 'p-good' : Date.parse(c.t) < Date.now() ? 'p-bad' : 'p-info')}>{c.done ? 'Done' : Date.parse(c.t) < Date.now() ? 'Missed' : 'Planned'}</span></div>)}{!cbs.length && <div className="empty small">None</div>}</div>
        <div className="card flush"><div className="aps-h"><h2>Appointments</h2></div>{appts.map(a => <div key={a.id} className="kvr" style={{ padding: '10px 18px' }}><span>{fdate(a.date)} {hm(a.time)} · {a.type} · {doc(a.doctor_id).name}</span><ApptPill s={a.status} /></div>)}{!appts.length && <div className="empty small">None</div>}</div>
      </div>
    </div>
    {wa && <WaModal name={l.name} phone={l.phone} onClose={() => setWa(false)} />}
    {cb && <CallbackModal agent={l.agent_id || me?.id || ''} leadId={l.id} onClose={() => setCb(false)} />}
    {call && <CallModal lead={l} onClose={() => setCall(false)} />}
    {book && <BookModal o={{ leadId: l.id }} onClose={() => setBook(false)} />}
    {conv && <NewPatientModal leadId={l.id} onClose={() => setConv(false)} onCreated={p => nav(`/patients/${p.id}`)} />}
  </div>;
}
function CallModal({ lead, onClose }: { lead: Lead; onClose: () => void }) {
  const { me, toast, log } = useApp(); const inv = useInvalidate();
  const [o, setO] = useState('Answered'); const [c, setC] = useState(''); const [st, setSt] = useState(lead.status === 'New' ? 'Contacted' : lead.status); const [dur, setDur] = useState('2');
  async function save() {
    try {
      await insert('lead_calls', { id: newId('C'), lead_id: lead.id, outcome: o, duration_sec: Math.round(+dur * 60), comment: c || null, by_name: me?.name });
      const ns = o === 'No answer' ? 'No answer' : o === 'Wrong number' ? 'Wrong number' : st;
      await insert('lead_events', { lead_id: lead.id, type: 'call', text: `Call · ${o}${c ? ' · ' + c : ''}`, by_name: me?.name });
      if (ns !== lead.status) { await update('leads', lead.id, { status: ns }); await insert('lead_events', { lead_id: lead.id, type: 'status', text: `Status changed to ${ns}`, by_name: me?.name }); }
      log('Logged call', `${lead.name} · ${o}`); inv('leads', 'lead_calls', 'lead_events'); toast('Call saved'); onClose();
    } catch (e: any) { toast(e.message, 'err'); }
  }
  return <Modal title={`Call ${lead.name}`} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" onClick={save}>Save call</button></>}>
    <p><a className="btn" href={`tel:${lead.phone}`}><Icon n="phone" />Call {lead.phone}</a></p>
    <div className="grid2"><Field label="Result"><select value={o} onChange={e => setO(e.target.value)}>{['Answered', 'No answer', 'Busy', 'Wrong number'].map(x => <option key={x}>{x}</option>)}</select></Field><Field label="Minutes"><input type="number" value={dur} onChange={e => setDur(e.target.value)} /></Field>
      {o === 'Answered' && <Field label="New status"><select value={st} onChange={e => setSt(e.target.value)}>{LEAD_STATUSES.map(s => <option key={s}>{s}</option>)}</select></Field>}</div>
    <Field label="Note"><textarea rows={2} value={c} onChange={e => setC(e.target.value)} /></Field>
  </Modal>;
}
