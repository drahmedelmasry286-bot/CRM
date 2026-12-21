// Every booking with when it was made (created at) and when the visit is (visit at), with all details.
import { useMemo, useState } from 'react';
import { useApp } from '../lib/app';
import { useRows } from '../lib/db';
import { addDays, daysBetween, fdateY, hm, today } from '../lib/format';
import { qKind } from '../lib/clinic';
import { xlsxBlob } from '../lib/xlsx';
import { ApptPill, Icon, Search } from '../components/ui';
import { ApptModal } from '../components/modals';
import { PLink } from '../components/clinic2';
import type { Appointment } from '../lib/types';

const KL: Record<string, string> = { appt: 'Appointment', session: 'Session', surgery: 'Surgery' };
const dt = (t?: string) => t ? new Date(t).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

export default function BookingsLog() {
  const { ref, doc, room, log } = useApp();
  const [basis, setBasis] = useState<'created' | 'visit'>('created'); const [from, setFrom] = useState(addDays(today(), -6)); const [to, setTo] = useState(today());
  const [kind, setKind] = useState(''); const [dc, setDc] = useState(''); const [st, setSt] = useState(''); const [q, setQ] = useState(''); const [open, setOpen] = useState(''); const [lim, setLim] = useState(100);
  const filters: any[] = basis === 'created' ? [['created_at', 'gte', from + 'T00:00:00'], ['created_at', 'lte', to + 'T23:59:59']] : [['date', 'gte', from], ['date', 'lte', to]];
  const { data: appts = [], isLoading } = useRows<Appointment>('appointments', { filters, order: [[basis === 'created' ? 'created_at' : 'date', false], ['time', false]], limit: 2000 });
  const ids = appts.map(a => a.id);
  const { data: evs = [] } = useRows<any>('appointment_events', { select: 'appointment_id,text,by_name,t', filters: [['appointment_id', 'in', ids.slice(0, 900)]], order: [['t']] }, ids.length > 0);
  const firstEv = useMemo(() => { const m: Record<string, any> = {}; (evs as any[]).forEach(e => { if (!m[e.appointment_id]) m[e.appointment_id] = e; }); return m; }, [evs]);
  const L = appts.filter(a => (!kind || qKind(a) === kind) && (!dc || a.doctor_id === dc) && (!st || a.status === st) && (!q || `${a.name} ${a.phone || ''}`.toLowerCase().includes(q.toLowerCase())));
  const svc = (a: Appointment) => ref.services.find(s => s.id === a.service_id)?.name || '';
  const br = (a: Appointment) => ref.branches.find(b => b.id === a.branch_id)?.name || (a.hospital_id ? ref.hospitals.find(h => h.id === a.hospital_id)?.name : '') || '';
  const lead = (a: Appointment) => a.created_at ? daysBetween(a.created_at.slice(0, 10), a.date) : null;
  const exportX = () => {
    const cells = [['Created at', 'Booked by', 'Patient', 'Mobile', 'Kind', 'Type', 'Service', 'Doctor', 'Branch / hospital', 'Room', 'Visit date', 'Visit time', 'Days ahead', 'Status', 'Cancel reason'],
      ...L.map(a => [dt(a.created_at), firstEv[a.id]?.by_name || '', a.name, a.phone || '', KL[qKind(a)], a.type, svc(a), doc(a.doctor_id).name, br(a), room(a.room_id)?.name || '', a.date, hm(a.time), lead(a) ?? '', a.status, (a as any).cancel_reason || ''])];
    const b = xlsxBlob('Bookings log', `${basis === 'created' ? 'Created' : 'Visit'} ${from} to ${to}`, cells); const x = document.createElement('a'); x.href = URL.createObjectURL(b); x.download = `bookings_${from}_${to}.xlsx`; x.click(); log('Exported bookings log', `${L.length} rows`);
  };
  const quick = (d: number) => { setFrom(addDays(today(), -d)); setTo(today()); };
  return <div>
    <div className="card bl-f">
      <div className="perseg"><button className={basis === 'created' ? 'on' : ''} onClick={() => setBasis('created')}>By created at</button><button className={basis === 'visit' ? 'on' : ''} onClick={() => setBasis('visit')}>By visit date</button></div>
      <label className="bl-d">From<input type="date" value={from} onChange={e => e.target.value && setFrom(e.target.value)} /></label>
      <label className="bl-d">To<input type="date" value={to} onChange={e => e.target.value && setTo(e.target.value)} /></label>
      <div className="perseg"><button onClick={() => { setFrom(today()); setTo(today()); }}>Today</button><button onClick={() => quick(6)}>7 days</button><button onClick={() => quick(29)}>30 days</button>{basis === 'visit' && <button onClick={() => { setFrom(today()); setTo(addDays(today(), 30)); }}>Next 30 days</button>}</div>
      <div style={{ flex: 1, minWidth: 200 }}><Search value={q} onChange={setQ} placeholder="Patient name or mobile" /></div>
      <select value={kind} onChange={e => setKind(e.target.value)} aria-label="Kind"><option value="">All kinds</option><option value="appt">Appointments</option><option hidden value="session">Sessions</option><option value="surgery">Surgeries</option></select>
      <select value={dc} onChange={e => setDc(e.target.value)} aria-label="Doctor"><option value="">All doctors</option>{ref.doctors.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
      <select value={st} onChange={e => setSt(e.target.value)} aria-label="Status"><option value="">All statuses</option>{['Booked', 'Confirmed', 'Arrived', 'With doctor', 'Done', 'No-show', 'Cancelled', 'Rescheduled'].map(s => <option key={s}>{s}</option>)}</select>
      <button className="btn" onClick={exportX} disabled={!L.length}><Icon n="file" />Excel</button>
    </div>
    <div className="bl-k"><span><b>{L.length}</b> bookings</span><span><b>{L.filter(a => a.status === 'Cancelled').length}</b> cancelled</span><span><b>{L.filter(a => a.status === 'No-show').length}</b> no-show</span><span><b>{L.filter(a => a.status === 'Done').length}</b> attended</span></div>
    <div className="card flush"><div className="tablewrap"><table className="striped bl-t"><thead><tr><th>Created at</th><th>Booked by</th><th>Patient</th><th>Kind · type</th><th>Doctor</th><th>Branch / room</th><th>Visit at</th><th className="num">Days ahead</th><th>Status</th><th>Cancel reason</th></tr></thead><tbody>
      {L.slice(0, lim).map(a => <tr key={a.id} onClick={() => setOpen(a.id)} style={{ cursor: 'pointer' }}>
        <td className="small nowrap">{dt(a.created_at)}</td><td className="small">{firstEv[a.id]?.by_name || '—'}</td>
        <td><PLink id={a.patient_id} name={a.name} /><div className="small muted">{a.phone}</div></td>
        <td><span className={'apk ' + (qKind(a) === 'surgery' ? 'k-s' : qKind(a) === 'session' ? 'k-n' : 'k-a')}>{KL[qKind(a)]}</span> <span className="small">{a.type}{svc(a) && svc(a) !== a.type ? ' · ' + svc(a) : ''}</span></td>
        <td className="small">{doc(a.doctor_id).name}</td><td className="small">{br(a) || '—'}{room(a.room_id) ? ' · ' + room(a.room_id)!.name : ''}</td>
        <td className="nowrap"><b>{fdateY(a.date)}</b> <span className="small">{hm(a.time)}</span></td><td className="num">{lead(a) ?? '—'}</td>
        <td><ApptPill s={a.status} /></td><td className="small">{(a as any).cancel_reason || ''}</td></tr>)}
      {!L.length && <tr><td colSpan={10}><div className="empty">{isLoading ? 'Loading…' : 'No bookings in this period'}</div></td></tr>}</tbody></table></div>
      {L.length > lim && <div style={{ textAlign: 'center', padding: 14 }}><button className="btn" onClick={() => setLim(lim + 200)}>Show more ({L.length - lim} left)</button></div>}</div>
    {open && <ApptModal id={open} onClose={() => setOpen('')} />}
  </div>;
}
