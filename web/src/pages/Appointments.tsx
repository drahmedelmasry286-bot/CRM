import { useState } from 'react';
import { useApp } from '../lib/app';
import { insert, update, useInvalidate, useRows } from '../lib/db';
import { addDays, fdate, hm, today } from '../lib/format';
import { ApptPill, Search, Tabs } from '../components/ui';
import { DoctorSlots } from '../components/DoctorSlots';
import { ApptModal, BookModal } from '../components/modals';
import type { Appointment } from '../lib/types';
import { kindOfType } from '../lib/clinic';
const isAppt = (a: { type?: string | null }) => kindOfType(a.type) === 'appt';

export default function Appointments() {
  const [tab, setTab] = useState<'board' | 'list' | 'month' | 'wait' | 'req'>('board');
  const { data: wl = [] } = useRows('waitlist', { filters: [['status', 'eq', 'Waiting']] });
  const { data: rq = [] } = useRows('booking_requests', { filters: [['status', 'eq', 'Pending']] });
  return <div>
    <div className="rs-top"><Tabs value={tab} onChange={setTab} tabs={[['board', 'By doctor'], ['list', 'All appointments'], ['month', 'Month'], ['wait', 'Waiting list', wl.length], ['req', 'Booking requests', rq.length]]} /></div>
    {tab === 'board' && <DoctorSlots defKind="appt" lock />}
    {tab === 'list' && <AllList />}
    {tab === 'month' && <Month />}
    {tab === 'wait' && <Waitlist rows={wl} />}
    {tab === 'req' && <Requests rows={rq} />}
  </div>;
}
function AllList() {
  const { doc, ref } = useApp();
  const [from, setFrom] = useState(today()); const [to, setTo] = useState(addDays(today(), 6)); const [q, setQ] = useState(''); const [st, setSt] = useState(''); const [dc, setDc] = useState(''); const [open, setOpen] = useState<string | null>(null);
  const { data = [] } = useRows<Appointment>('appointments', { filters: [['date', 'gte', from], ['date', 'lte', to]], order: [['date'], ['time']] });
  const L = data.filter(a => isAppt(a) && a.status !== 'Rescheduled' && (!st || a.status === st) && (!dc || a.doctor_id === dc) && (!q || (a.name + (a.phone || '')).toLowerCase().includes(q.toLowerCase())));
  return <div>
    <div className="card fu2-bar"><Search value={q} onChange={setQ} placeholder="Search patient" /><input type="date" value={from} onChange={e => setFrom(e.target.value)} style={{ width: 'auto' }} /><input type="date" value={to} onChange={e => setTo(e.target.value)} style={{ width: 'auto' }} />
      <select value={dc} onChange={e => setDc(e.target.value)}><option value="">All doctors</option>{ref.doctors.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
      <select value={st} onChange={e => setSt(e.target.value)}><option value="">All statuses</option>{['Booked', 'Confirmed', 'Arrived', 'With doctor', 'Done', 'No-show', 'Cancelled'].map(s => <option key={s}>{s}</option>)}</select></div>
    <div className="card flush"><div className="tablewrap"><table className="tbl-clean"><thead><tr><th>Date</th><th>Time</th><th>Patient</th><th>Type</th><th>Doctor</th><th>Status</th></tr></thead><tbody>
      {L.map(a => <tr key={a.id} className="clk" onClick={() => setOpen(a.id)}><td>{fdate(a.date)}</td><td><b>{hm(a.time)}</b></td><td><b>{a.name}</b><div className="small muted">{a.phone}</div></td><td>{a.type}</td><td className="small">{doc(a.doctor_id).name}</td><td><ApptPill s={a.status} /></td></tr>)}
      {!L.length && <tr><td colSpan={6}><div className="empty">No appointments</div></td></tr>}</tbody></table></div></div>
    {open && <ApptModal id={open} onClose={() => setOpen(null)} />}
  </div>;
}
function Waitlist({ rows }: { rows: any[] }) {
  const { doc, toast } = useApp(); const inv = useInvalidate(); const [book, setBook] = useState<any>(null);
  return <div className="card flush"><div className="tablewrap"><table className="tbl-clean"><thead><tr><th>Patient</th><th>Wants</th><th>Doctor</th><th>Priority</th><th>Note</th><th /></tr></thead><tbody>
    {rows.map(w => <tr key={w.id}><td><b>{w.name}</b><div className="small muted">{w.phone}</div></td><td>{w.type} · {w.pref}<div className="small muted">from {fdate(w.from_date)}</div></td><td className="small">{doc(w.doctor_id).name}</td><td><span className={'pill ' + (w.priority === 'High' ? 'p-bad' : '')}>{w.priority}</span></td><td className="small muted">{w.note}</td>
      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}><button className="btn sm pri" onClick={() => setBook(w)}>Book</button> <button className="btn sm" onClick={async () => { await update('waitlist', w.id, { status: 'Removed' }); inv('waitlist'); toast('Removed'); }}>Remove</button></td></tr>)}
    {!rows.length && <tr><td colSpan={6}><div className="empty">Nobody is waiting</div></td></tr>}</tbody></table></div>
    {book && <BookModal o={{ patientId: book.patient_id, docId: book.doctor_id, type: book.type }} onClose={async () => { await update('waitlist', book.id, { status: 'Booked' }); inv('waitlist'); setBook(null); }} />}</div>;
}
function Requests({ rows }: { rows: any[] }) {
  const { doc, me, toast } = useApp(); const inv = useInvalidate();
  const toLead = async (r: any) => { try { const l = await insert<any>('leads', { id: 'L' + Date.now().toString(36).toUpperCase(), name: r.name, phone: r.phone, source: r.source || 'Website form', status: 'Interested', form: { note: r.note || '' } }); await insert('lead_events', { lead_id: l.id, type: 'lead', text: `From booking request · ${r.pref_date || ''} ${r.pref_time || ''}`, by_name: me?.name }); await update('booking_requests', r.id, { status: 'Converted' }); inv('booking_requests', 'leads'); toast(`${r.name} added to leads`); } catch (e: any) { toast(e.message, 'err'); } };
  return <div className="card flush"><div className="tablewrap"><table className="tbl-clean"><thead><tr><th>Name</th><th>Source</th><th>Preferred</th><th>Doctor</th><th>Note</th><th /></tr></thead><tbody>
    {rows.map(r => <tr key={r.id}><td><b>{r.name}</b><div className="small muted">{r.phone}</div></td><td className="small">{r.source}</td><td className="small">{fdate(r.pref_date)} · {r.pref_time}</td><td className="small">{doc(r.doctor_id).name}</td><td className="small muted">{r.note}</td>
      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}><button className="btn sm pri" onClick={() => toLead(r)}>Add to leads</button> <button className="btn sm" onClick={async () => { await update('booking_requests', r.id, { status: 'Declined' }); inv('booking_requests'); }}>Decline</button></td></tr>)}
    {!rows.length && <tr><td colSpan={6}><div className="empty">No pending requests</div></td></tr>}</tbody></table></div></div>;
}

function Month() {
  const [ym, setYm] = useState(today().slice(0, 7)); const [day, setDay] = useState<string | null>(null); const [open, setOpen] = useState<string | null>(null); const { doc } = useApp();
  const first = ym + '-01', start = addDays(first, -new Date(first + 'T00:00:00').getDay()), last = addDays(addDays(first, 32).slice(0, 7) + '-01', -1);
  const { data = [] } = useRows<Appointment>('appointments', { select: 'id,date,time,name,type,status,doctor_id', filters: [['date', 'gte', start], ['date', 'lte', addDays(start, 41)]], order: [['time']] });
  const A = data.filter(a => isAppt(a) && !['Cancelled', 'Rescheduled'].includes(a.status));
  const move = (n: number) => { const d = new Date(first + 'T00:00:00'); d.setMonth(d.getMonth() + n); setYm(d.toISOString().slice(0, 7)); };
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const label = new Date(first + 'T00:00:00').toLocaleString('en-GB', { month: 'long', year: 'numeric' });
  return <div>
    <div className="card drbar"><div className="ag-date"><button className="iconbtn sm" onClick={() => move(-1)}>‹</button><b>{label}</b><button className="iconbtn sm" onClick={() => move(1)}>›</button></div><span className="small muted">{A.filter(a => a.date >= first && a.date <= last).length} appointments this month</span></div>
    <div className="card mcal">{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => <div key={d} className="mcal-h">{d}</div>)}
      {days.map(d => { const L = A.filter(a => a.date === d); return <button key={d} className={'mcal-d ' + (d.slice(0, 7) !== ym ? 'out ' : '') + (d === today() ? 'today' : '')} onClick={() => setDay(d)}><b>{+d.slice(8)}</b>{L.slice(0, 3).map(a => <span key={a.id} className={'mcal-e k' + (a.type === 'Surgery' ? 's' : a.type === 'Session' || a.type === 'InBody' ? 'n' : 'a')}>{a.time.slice(0, 5)} {a.name.split(' ')[0]}</span>)}{L.length > 3 && <em>+{L.length - 3} more</em>}</button>; })}</div>
    {day && <div className="card flush" style={{ marginTop: 14 }}><div className="aps-h"><h2>{fdate(day)}</h2><span className="tcount">{A.filter(a => a.date === day).length}</span></div>{A.filter(a => a.date === day).map(a => <div key={a.id} className="kvr" style={{ padding: '10px 18px', cursor: 'pointer' }} onClick={() => setOpen(a.id)}><span><b style={{ color: 'var(--ink)' }}>{hm(a.time)} · {a.name}</b> <span className="small">· {a.type} · {doc(a.doctor_id).name}</span></span><ApptPill s={a.status} /></div>)}</div>}
    {open && <ApptModal id={open} onClose={() => setOpen(null)} />}
  </div>;
}
