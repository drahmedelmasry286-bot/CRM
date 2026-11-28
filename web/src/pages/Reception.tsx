import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../lib/app';
import { insert, update, useInvalidate, useRows } from '../lib/db';
import { hm, money, nowMin, sum, toMin, today } from '../lib/format';
import { Avatar, CountTabs, Icon, Search } from '../components/ui';
import { ApptModal, BookModal, NewPatientModal, PayModal } from '../components/modals';
import type { Appointment } from '../lib/types';

const ST: Record<string, [string, string]> = { arrive: ['To arrive', ''], wait: ['Waiting', 'p-warn'], in: ['With doctor', 'p-info'], done: ['Finished', 'p-good'], missed: ['No-show', 'p-bad'] };
const stage = (a: Appointment) => ['Booked', 'Confirmed'].includes(a.status) ? 'arrive' : a.status === 'Arrived' ? 'wait' : a.status === 'With doctor' ? 'in' : a.status === 'Done' ? 'done' : 'missed';
export default function Reception() {
  const { me, doc, room, ref, money: moneyOk, toast, log } = useApp(); const inv = useInvalidate(); const nav = useNavigate();
  const { data: appts = [] } = useRows<Appointment>('appointments', { filters: [['date', 'eq', today()]], order: [['time']] });
  const { data: events = [] } = useRows('appointment_events', { filters: [['t', 'gte', today() + 'T00:00:00']] });
  const { data: pays = [] } = useRows('payments', { filters: [['date', 'eq', today()]] }, moneyOk);
  const [tab, setTab] = useState('all'); const [dc, setDc] = useState(''); const [q, setQ] = useState(''); const [m, setM] = useState<any>(null);
  const A = appts.filter(a => !['Cancelled', 'Rescheduled'].includes(a.status) && (!dc || a.doctor_id === dc));
  const cnt = (k: string) => A.filter(a => stage(a) === k).length;
  const L = A.filter(a => (tab === 'all' || stage(a) === tab) && (!q || a.name.toLowerCase().includes(q.toLowerCase())));
  const evAt = (id: string, re: RegExp) => { const e = (events as any[]).filter(x => x.appointment_id === id && re.test(x.text)).pop(); return e ? Math.round((Date.now() - Date.parse(e.t)) / 6e4) : null; };
  const act = async (a: Appointment, status: string, text: string, extra: any = {}) => { try { await update('appointments', a.id, { status, ...extra }); await insert('appointment_events', { appointment_id: a.id, text, by_name: me?.name }); log(text, a.name); inv('appointments', 'appointment_events'); toast(`${a.name}: ${text}`); } catch (e: any) { toast(e.message, 'err'); } };
  const busyRooms = new Set(A.filter(a => a.status === 'With doctor').map(a => a.room_id));
  const byM: Record<string, number> = {}; (pays as any[]).forEach(p => { byM[p.method || 'Other'] = (byM[p.method || 'Other'] || 0) + +p.amount; });
  return <div>
    <div className="pagebar"><div style={{ flex: 1 }}><Search value={q} onChange={setQ} placeholder="Find a patient in today's list" /></div><div className="row" style={{ gap: 8 }}><button className="btn" onClick={() => setM({ k: 'new' })}><Icon n="plus" />New patient</button><button className="btn pri" onClick={() => setM({ k: 'book' })}><Icon n="calendar" />Book appointment</button></div></div>
    <div className="rclay">
      <div style={{ minWidth: 0 }}>
        <div className="rc-tabs"><CountTabs value={tab} onChange={setTab} tabs={[['all', 'All today', A.length], ['arrive', 'To arrive', cnt('arrive')], ['wait', 'Waiting', cnt('wait')], ['in', 'With doctor', cnt('in')], ['done', 'Finished', cnt('done')], ['missed', 'No-show', cnt('missed'), cnt('missed') ? 'bad' : '']]} />
          <select style={{ width: 'auto' }} value={dc} onChange={e => setDc(e.target.value)}><option value="">All doctors</option>{ref.doctors.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></div>
        <div className="card flush rlist">{L.map(a => { const s = stage(a), sl = ST[s], tags: [string, string][] = [];
          if (s === 'arrive' && toMin(a.time) < nowMin()) tags.push(['bad', `Late ${nowMin() - toMin(a.time)} min`]);
          if (s === 'wait') { const w = evAt(a.id, /Checked in/) || 0; tags.push([w > 20 ? 'bad' : 'warn', `Waiting ${w} min`]); }
          if (s === 'in') tags.push(['info', `Inside ${evAt(a.id, /Sent in/) || 0} min${room(a.room_id) ? ' · ' + room(a.room_id)!.name : ''}`]);
          return <div key={a.id} className={'rc2r st-' + s}><div className="rc2-t">{hm(a.time)}</div>
            <div className="rc2-w"><Avatar name={a.name} size={30} /><div><a className="rc2-n" href="#" onClick={e => { e.preventDefault(); a.patient_id ? nav(`/patients/${a.patient_id}`) : setM({ k: 'appt', id: a.id }); }}>{a.name}</a><span>{a.type} · {doc(a.doctor_id).name}</span></div></div>
            <div className="rc2-g">{tags.map(([c, t]) => <span key={t} className={'rc2-tag ' + c}>{t}</span>)}</div>
            <div className="rc2-s"><span className={'pill ' + sl[1]}>{sl[0]}</span></div>
            <div className="rc2-a">
              {s === 'arrive' && <button className="btn sm pri" onClick={() => act(a, 'Arrived', 'Checked in')}><Icon n="check" s={13} />Check in</button>}
              {s === 'wait' && <select className="btn sm" style={{ width: 'auto' }} value="" onChange={e => e.target.value && act(a, 'With doctor', 'Sent in to doctor', { room_id: e.target.value })}><option value="">Send in to…</option>{ref.rooms.filter(r => !busyRooms.has(r.id)).map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select>}
              {s === 'done' && moneyOk && a.patient_id && <button className="btn sm" onClick={() => setM({ k: 'pay', pid: a.patient_id })}>Collect</button>}
              <button className="iconbtn sm" aria-label="More" onClick={() => setM({ k: 'appt', id: a.id })}><Icon n="more" s={15} /></button>
            </div></div>; })}
          {!L.length && <div className="empty">Nothing here</div>}</div>
      </div>
      <aside className="rcside">
        <div className="card"><div className="card-h"><h2>Rooms</h2><span className="small muted">{busyRooms.size} in use</span></div>{ref.rooms.map(r => { const a = A.find(x => x.status === 'With doctor' && x.room_id === r.id); return <div key={r.id} className="kvr"><span><b style={{ color: 'var(--ink)' }}>{r.name}</b>{a && <div className="small">{a.name}</div>}</span><span className={'pill ' + (a ? 'p-info' : 'p-good')}>{a ? 'In use' : 'Free'}</span></div>; })}</div>
        {moneyOk && <div className="card"><div className="card-h"><h2>Today's cash</h2></div>{Object.entries(byM).map(([k, v]) => <div key={k} className="kvr"><span>{k}</span><b>{money(v)}</b></div>)}{!pays.length && <div className="empty small">No payments yet</div>}<div className="kvr tot"><span>Total</span><b>{money(sum(pays as any[], p => p.amount))}</b></div></div>}
      </aside>
    </div>
    {m?.k === 'appt' && <ApptModal id={m.id} onClose={() => setM(null)} />}
    {m?.k === 'book' && <BookModal o={{}} onClose={() => setM(null)} />}
    {m?.k === 'new' && <NewPatientModal onClose={() => setM(null)} onCreated={p => { setM(null); nav(`/patients/${p.id}`); }} />}
    {m?.k === 'pay' && <PayModal patientId={m.pid} onClose={() => setM(null)} />}
  </div>;
}
