// Who is due for a follow-up: 6-month and 1-year labs after surgery, worked out from the surgery date.
// Reception calls or WhatsApps them and books from here.
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../lib/app';
import { insert, useInvalidate, useRows } from '../lib/db';
import { daysBetween, fdate, fdateY, today } from '../lib/format';
import { dueFor, monthsSince, type DueItem } from '../lib/visits';
import { waNumber, PLink } from '../components/clinic2';
import { Icon, Search } from '../components/ui';
import type { Appointment, Patient } from '../lib/types';

const STATE: Record<DueItem['state'], [string, string]> = { late: ['Overdue', 'p-bad'], due: ['Due now', 'p-warn'], soon: ['Due in the next 3 weeks', 'p-info'], later: ['Later', ''] };

export default function Due() {
  const { me, ref, toast, log } = useApp(); const inv = useInvalidate(); const nav = useNavigate();
  const { data: surg = [] } = useRows<Appointment>('appointments', { filters: [['type', 'eq', 'Surgery'], ['status', 'eq', 'Done']] });
  const pids = [...new Set(surg.map(a => a.patient_id).filter(Boolean))] as string[];
  const { data: pats = [] } = useRows<Patient>('patients', { filters: [['id', 'in', pids]] }, pids.length > 0);
  const { data: appts = [] } = useRows<Appointment>('appointments', { filters: [['patient_id', 'in', pids]] }, pids.length > 0);
  const { data: labs = [] } = useRows<any>('clinic_forms', { select: 'patient_id,timepoint,date', filters: [['kind', 'eq', 'labs'], ['patient_id', 'in', pids]] }, pids.length > 0);
  const { data: evs = [] } = useRows<any>('wa_log', { filters: [['template', 'eq', 'Follow-up labs reminder']], order: [['t', false]], limit: 300 });
  const [tab, setTab] = useState<'now' | 'soon' | 'booked' | 'all'>('now'); const [q, setQ] = useState('');
  const rows = useMemo(() => pats.map(p => {
    const mine = appts.filter(a => a.patient_id === p.id); const op = mine.filter(a => a.type === 'Surgery' && a.status === 'Done').sort((a, b) => b.date.localeCompare(a.date))[0];
    const due = op ? dueFor(p, op, mine, labs) : null; return { p, op, due };
  }).filter(r => r.op && r.due).sort((a, b) => a.due!.date.localeCompare(b.due!.date)), [pats, appts, labs]);
  const inTab = (r: typeof rows[0], t: string) => t === 'all' ? true : t === 'booked' ? !!r.due!.booked : !r.due!.booked && (t === 'now' ? ['due', 'late'].includes(r.due!.state) : r.due!.state === 'soon');
  const L = rows.filter(r => inTab(r, tab) && (!q || r.p.name.toLowerCase().includes(q.toLowerCase()) || r.p.phone.includes(q)));
  const sent = (name: string) => (evs as any[]).find(e => e.to_name === name);
  const remind = async (p: Patient, d: DueItem) => {
    const msg = `أهلاً ${p.name.split(' ')[0]}، معاد تحاليل متابعة الـ ${d.tp === '6m' ? '6 شهور' : 'سنة'} بعد العملية ${d.state === 'soon' ? 'قرب' : 'جه'}. تحب نحجزلك ميعاد؟ عيادة د. أحمد المصري`;
    window.open(`https://wa.me/${waNumber(p.phone)}?text=${encodeURIComponent(msg)}`, '_blank');
    try { await insert('wa_log', { to_name: p.name, template: 'Follow-up labs reminder', status: 'Sent' }); log('Follow-up labs reminder', p.name); inv('wa_log'); } catch (e: any) { toast(e.message, 'err'); }
  };
  const c = (t: string) => rows.filter(r => inTab(r, t)).length;
  return <div>
    <div className="pagebar"><div className="perseg">{([['now', 'Due now & overdue'], ['soon', 'Coming up'], ['booked', 'Already booked'], ['all', 'All']] as const).map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l} <span className="tcount">{c(k)}</span></button>)}</div>
      <div style={{ flex: 1, minWidth: 220 }}><Search value={q} onChange={setQ} placeholder="Find a patient" /></div></div>
    <p className="small muted" style={{ margin: '0 0 10px' }}>Patients who had surgery get labs at 6 months and at 1 year. This list works it out from the surgery date and drops a patient once their labs are booked or entered.</p>
    <div className="card flush"><div className="tablewrap"><table><thead><tr><th>Patient</th><th>Surgery</th><th>Month</th><th>Follow-up</th><th>Due date</th><th>Status</th><th>Reminder</th><th /></tr></thead><tbody>
      {L.map(({ p, op, due }) => { const s = STATE[due!.state]; const r = sent(p.name); return <tr key={p.id}>
        <td><PLink id={p.id} name={p.name} /><div className="small muted">{p.phone}</div></td>
        <td className="small">{ref.services.find(x => x.id === op!.service_id)?.name || 'Surgery'}<div className="muted">{fdateY(op!.date)}</div></td>
        <td className="num">{monthsSince(op!.date)}</td>
        <td><b>{due!.label} labs</b></td>
        <td>{fdateY(due!.date)}<div className="small muted">{daysBetween(today(), due!.date) >= 0 ? `in ${daysBetween(today(), due!.date)} days` : `${-daysBetween(today(), due!.date)} days ago`}</div></td>
        <td>{due!.booked ? <span className="pill p-good">Booked {fdate(due!.booked.date)}</span> : <span className={'pill ' + s[1]}>{s[0]}</span>}</td>
        <td className="small">{r ? <span className="muted">Sent {fdate(r.t)}</span> : <span className="muted">—</span>}</td>
        <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{!due!.booked && <><button className="btn sm" onClick={() => remind(p, due!)}><Icon n="whatsapp" s={13} />WhatsApp</button> <button className="btn sm pri" onClick={() => nav(`/book?patient=${p.id}`)}><Icon n="calendar" s={13} />Book</button></>}</td>
      </tr>; })}
      {!L.length && <tr><td colSpan={8}><div className="empty">No one in this list.</div></td></tr>}
    </tbody></table></div></div>
    {me && null}
  </div>;
}
