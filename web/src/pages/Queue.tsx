import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../lib/app';
import { insert, update, useInvalidate, useRows } from '../lib/db';
import { qKind, type Kind } from '../lib/clinic';
import { hm, today } from '../lib/format';
import { ApptPill, Avatar, Icon } from '../components/ui';
import type { Appointment } from '../lib/types';

export default function Queue() {
  const { me, role, ref, room, toast, log } = useApp(); const inv = useInvalidate(); const nav = useNavigate();
  const [dc, setDc] = useState(role === 'doctor' && me?.doctor_id ? me.doctor_id : ref.doctors[0]?.id || '');
  const [k, setK] = useState<Kind>('appt');
  const { data: appts = [] } = useRows<Appointment>('appointments', { filters: [['date', 'eq', today()], ['doctor_id', 'eq', dc]], order: [['time']] });
  const A = appts.filter(a => !['Cancelled', 'Rescheduled'].includes(a.status));
  const L = A.filter(a => qKind(a) === k);
  const act = async (a: Appointment, status: string, text: string) => { try { await update('appointments', a.id, { status }); await insert('appointment_events', { appointment_id: a.id, text, by_name: me?.name }); log(text, a.name); inv('appointments'); toast(`${a.name}: ${text}`); } catch (e: any) { toast(e.message, 'err'); } };
  const now = L.find(a => a.status === 'With doctor'), next = L.find(a => a.status === 'Arrived');
  return <div>
    <div className="pagebar">{role !== 'doctor' ? <select style={{ width: 'auto' }} value={dc} onChange={e => setDc(e.target.value)}>{ref.doctors.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select> : <h2 style={{ margin: 0 }}>My queue today</h2>}</div>
    <div className="qkind">{([['appt', 'Appointments', 'calendar'], ['session', 'Sessions', 'sessions'], ['surgery', 'Surgeries', 'surgeries']] as [Kind, string, string][]).map(([kk, n, icn]) => <button key={kk} className={k === kk ? 'on' : ''} onClick={() => setK(kk)}><Icon n={icn} s={16} /><b>{n}</b><span>{A.filter(a => qKind(a) === kk && !['Done', 'No-show'].includes(a.status)).length} left · {A.filter(a => qKind(a) === kk).length} today</span></button>)}</div>
    {(now || next) && <div className="card" style={{ padding: 16, marginBottom: 14, display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
      {now && <><span className="pill p-info">With you now</span><b>{now.name}</b><span className="muted">{now.type}</span><button className="btn" onClick={() => now.patient_id && nav(`/patients/${now.patient_id}`)}>Open file</button><button className="btn pri" onClick={() => act(now, 'Done', 'Visit finished')}>Finish visit</button></>}
      {!now && next && <><span className="pill p-warn">Next</span><b>{next.name}</b><span className="muted">waiting · {next.type}</span><button className="btn pri" onClick={() => act(next, 'With doctor', 'Sent in to doctor')}>Call in</button></>}
    </div>}
    <div className="card flush">{L.map(a => <div key={a.id} className={'rc2r st-' + (a.status === 'Arrived' ? 'wait' : a.status === 'With doctor' ? 'in' : a.status === 'Done' ? 'done' : 'arrive')} style={{ gridTemplateColumns: '62px minmax(200px,1.6fr) 1fr 110px auto' }}>
      <div className="rc2-t">{hm(a.time)}</div><div className="rc2-w"><Avatar name={a.name} size={30} /><div><a className="rc2-n" href="#" onClick={e => { e.preventDefault(); a.patient_id && nav(`/patients/${a.patient_id}`); }}>{a.name}</a><span>{a.type}</span></div></div>
      <div className="small muted">{room(a.room_id)?.name || ''}</div><ApptPill s={a.status} />
      <div className="rc2-a">{a.status === 'Arrived' && <button className="btn sm pri" onClick={() => act(a, 'With doctor', 'Sent in to doctor')}>Call in</button>}{a.status === 'With doctor' && <button className="btn sm pri" onClick={() => act(a, 'Done', 'Visit finished')}>Finish</button>}</div></div>)}
      {!L.length && <div className="empty">Nothing in this list today</div>}</div>
  </div>;
}
