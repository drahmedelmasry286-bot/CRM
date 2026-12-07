import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../lib/app';
import { insert, insertMany, update, useInvalidate, useRows } from '../lib/db';
import { addDays, hm, money, nf, nowMin, sum, toMin, today } from '../lib/format';
import { Avatar, CountTabs, Icon, Modal, Search } from '../components/ui';
import { AddServiceModal, ApptModal, BookModal, NewPatientModal, PayModal } from '../components/modals';
import { DayPick } from '../components/DayPick';
import { chargeVisit } from '../lib/ledger';
import type { Appointment } from '../lib/types';

const ST: Record<string, [string, string]> = { settle: ['To settle', 'p-warn'], arrive: ['To arrive', ''], wait: ['Waiting', 'p-warn'], in: ['With doctor', 'p-info'], done: ['Finished', 'p-good'], missed: ['No-show', 'p-bad'] };
const stage = (a: Appointment) => ['Booked', 'Confirmed'].includes(a.status) ? 'arrive' : a.status === 'Arrived' ? 'wait' : a.status === 'With doctor' ? 'in' : a.status === 'Done' ? 'done' : 'missed';
export default function Reception() {
  const { me, doc, room, ref, money: moneyOk, toast, log } = useApp(); const inv = useInvalidate(); const nav = useNavigate();
  const [day, setDay] = useState(today()); const isToday = day === today();
  const { data: appts = [] } = useRows<Appointment>('appointments', { filters: [['date', 'eq', day]], order: [['time']] });
  const { data: events = [] } = useRows('appointment_events', { filters: [['t', 'gte', day + 'T00:00:00'], ['t', 'lte', day + 'T23:59:59']] });
  const { data: pays = [] } = useRows('payments', { filters: [['date', 'eq', day]] }, moneyOk);
  const { data: tom = [] } = useRows<Appointment>('appointments', { filters: [['date', 'eq', addDays(day, 1)], ['status', 'eq', 'Booked']] });
  const pidsToday = [...new Set(appts.map(a => a.patient_id).filter(Boolean))] as string[];
  const { data: pmed = [] } = useRows<any>('patients', { select: 'id,medical', filters: [['id', 'in', pidsToday]] }, pidsToday.length > 0);
  const { data: prior = [] } = useRows<any>('appointments', { select: 'patient_id', filters: [['status', 'eq', 'Done'], ['date', 'lt', day], ['patient_id', 'in', pidsToday]] }, pidsToday.length > 0);
  const { data: bals = [] } = useRows<any>('patient_accounts', { select: 'patient_id,balance', filters: [['patient_id', 'in', pidsToday]] }, moneyOk && pidsToday.length > 0);
  const owes = (pid?: string | null) => pid ? sum((bals as any[]).filter(b => b.patient_id === pid && +b.balance > 0), b => +b.balance) : 0;
  const allergy = (pid?: string | null) => { const m = (pmed as any[]).find(x => x.id === pid)?.medical; return m?.allergies && !/^none$/i.test(m.allergies) ? m.allergies : ''; };
  const firstVisit = (a: Appointment) => !a.patient_id || !(prior as any[]).some(x => x.patient_id === a.patient_id);
  const sendReminders = async () => { try { await insertMany('wa_log', tom.map(a => ({ to_name: a.name, template: 'Day-before reminder', status: 'Queued' }))); await insertMany('appointment_events', tom.map(a => ({ appointment_id: a.id, text: 'WhatsApp reminder sent', by_name: me?.name }))); log('Sent reminders', tom.length + ' patients'); toast(`Reminder queued for ${tom.length} patient${tom.length === 1 ? '' : 's'}`); } catch (e: any) { toast(e.message, 'err'); } };
  const [tab, setTab] = useState('all'); const [dc, setDc] = useState(''); const [q, setQ] = useState(''); const [m, setM] = useState<any>(null);
  const A = appts.filter(a => !['Cancelled', 'Rescheduled'].includes(a.status) && (!dc || a.doctor_id === dc));
  const stg = (a: Appointment) => stage(a) === 'done' && moneyOk && owes(a.patient_id) > 0 ? 'settle' : stage(a);
  const cnt = (k: string) => A.filter(a => stg(a) === k).length;
  const L = A.filter(a => (tab === 'all' || stg(a) === tab) && (!q || a.name.toLowerCase().includes(q.toLowerCase())));
  const evAt = (id: string, re: RegExp) => { const e = (events as any[]).filter(x => x.appointment_id === id && re.test(x.text)).pop(); return e ? Math.round((Date.now() - Date.parse(e.t)) / 6e4) : null; };
  const act = async (a: Appointment, status: string, text: string, extra: any = {}) => { try { await update('appointments', a.id, { status, ...extra }); await insert('appointment_events', { appointment_id: a.id, text, by_name: me?.name }); if (['Arrived', 'With doctor', 'Done'].includes(status) && await chargeVisit(a, ref)) inv('invoices', 'patient_accounts'); log(text, a.name); inv('appointments', 'appointment_events'); toast(`${a.name}: ${text}`); } catch (e: any) { toast(e.message, 'err'); } };
  const busyRooms = new Set(A.filter(a => a.status === 'With doctor').map(a => a.room_id));
  const byM: Record<string, number> = {}; (pays as any[]).forEach(p => { byM[p.method || 'Other'] = (byM[p.method || 'Other'] || 0) + +p.amount; });
  return <div>
    <div className="pagebar"><DayPick value={day} onChange={setDay} /><div style={{ flex: 1 }}><Search value={q} onChange={setQ} placeholder={isToday ? "Find a patient in today's list" : 'Find a patient on this day'} /></div><div className="row" style={{ gap: 8 }}><button className="btn" onClick={() => setM({ k: 'walk' })}><Icon n="plus" />Walk-in</button><button className="btn" onClick={() => setM({ k: 'new' })}><Icon n="file" />New patient</button><button className="btn pri" onClick={() => setM({ k: 'book' })}><Icon n="calendar" />Book</button></div></div>
    <div className="rclay">
      <div style={{ minWidth: 0 }}>
        <div className="rc-tabs"><CountTabs value={tab} onChange={setTab} tabs={[['all', 'All today', A.length], ['arrive', 'To arrive', cnt('arrive')], ['wait', 'Waiting', cnt('wait')], ['in', 'With doctor', cnt('in')], ...(moneyOk ? [['settle', 'To settle', cnt('settle')] as any] : []), ['done', 'Finished', cnt('done')], ['missed', 'No-show', cnt('missed'), cnt('missed') ? 'bad' : '']]} />
          <select style={{ width: 'auto' }} value={dc} onChange={e => setDc(e.target.value)}><option value="">All doctors</option>{ref.doctors.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></div>
        <div className="card flush rlist">{L.map(a => { const s = stg(a), sl = ST[s], tags: [string, string][] = [];
          if (s === 'arrive' && toMin(a.time) < nowMin()) tags.push(['bad', `Late ${nowMin() - toMin(a.time)} min`]);
          if (s === 'wait') { const w = evAt(a.id, /Checked in/) || 0; tags.push([w > 20 ? 'bad' : 'warn', `Waiting ${w} min`]); }
          if (['arrive', 'wait'].includes(s) && firstVisit(a)) tags.push(['info', 'First visit']);
          if (['arrive', 'wait', 'in'].includes(s) && allergy(a.patient_id)) tags.push(['bad', 'Allergy']);
          if (s === 'in') tags.push(['info', `Inside ${evAt(a.id, /Sent in/) || 0} min${room(a.room_id) ? ' · ' + room(a.room_id)!.name : ''}`]);
          return <div key={a.id} className={'rc2r st-' + s}><div className="rc2-t">{hm(a.time)}</div>
            <div className="rc2-w"><Avatar name={a.name} size={30} /><div><a className="rc2-n" href="#" onClick={e => { e.preventDefault(); a.patient_id ? nav(`/patients/${a.patient_id}`) : setM({ k: 'appt', id: a.id }); }}>{a.name}</a><span>{a.type} · {doc(a.doctor_id).name}</span></div></div>
            <div className="rc2-g">{tags.map(([c, t]) => <span key={t} className={'rc2-tag ' + c}>{t}</span>)}</div>
            <div className="rc2-s"><span className={'pill ' + sl[1]}>{sl[0]}</span></div>
            <div className="rc2-a">
              {s === 'arrive' && isToday && <button className="btn sm pri" onClick={() => act(a, 'Arrived', 'Checked in')}><Icon n="check" s={13} />Check in</button>}
              {s === 'wait' && <select className="rc2-send" value="" aria-label="Send in to a room" onChange={e => e.target.value && act(a, 'With doctor', 'Sent in to doctor', { room_id: e.target.value })}><option value="">Send in…</option>{ref.rooms.filter(r => r.type !== 'Surgery' && !busyRooms.has(r.id) && (!a.branch_id || !r.branch_id || r.branch_id === a.branch_id) && (!(r.doctors || []).length || (r.doctors || []).includes(a.doctor_id || ''))).map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select>}
              {['wait', 'settle'].includes(s) && moneyOk && owes(a.patient_id) > 0 && <button className={'btn sm ' + (s === 'settle' ? 'pri' : '')} onClick={() => setM({ k: 'pay', pid: a.patient_id })} title={`Collect ${nf(owes(a.patient_id))} EGP`}><Icon n="money" s={13} />Collect {nf(owes(a.patient_id))}</button>}
              <button className="iconbtn sm" aria-label="More" onClick={() => setM({ k: 'appt', id: a.id })}><Icon n="more" s={15} /></button>
            </div></div>; })}
          {!L.length && <div className="empty">Nothing here</div>}</div>
      </div>
      <aside className="rcside">
        {tom.length > 0 && <div className="card"><b>{tom.length} patient{tom.length === 1 ? '' : 's'} tomorrow not confirmed</b><p className="small muted" style={{ margin: '4px 0 10px' }}>Send one WhatsApp reminder to all of them.</p><button className="btn pri" style={{ width: '100%', justifyContent: 'center' }} onClick={sendReminders}><Icon n="whatsapp" />Send reminders</button></div>}
        <div className="card"><div className="card-h"><h2>Rooms</h2><span className="small muted">{busyRooms.size} in use</span></div>{ref.rooms.map(r => { const a = A.find(x => x.status === 'With doctor' && x.room_id === r.id); return <div key={r.id} className="kvr"><span><b style={{ color: 'var(--ink)' }}>{r.name}</b>{a && <div className="small">{a.name}</div>}</span><span className={'pill ' + (a ? 'p-info' : 'p-good')}>{a ? 'In use' : 'Free'}</span></div>; })}</div>
        {moneyOk && <div className="card"><div className="card-h"><h2>Today's cash</h2><a className="lnk" href="/accounting?tab=closing" onClick={e => { e.preventDefault(); nav('/accounting?tab=closing'); }}>Close day →</a></div>{Object.entries(byM).map(([k, v]) => <div key={k} className="kvr"><span>{k}</span><b>{money(v)}</b></div>)}{!pays.length && <div className="empty small">No payments yet</div>}<div className="kvr tot"><span>Total</span><b>{money(sum(pays as any[], p => p.amount))}</b></div></div>}
      </aside>
    </div>
    {m?.k === 'appt' && <ApptModal id={m.id} onClose={() => setM(null)} />}
    {m?.k === 'book' && <Modal title="Book" onClose={() => setM(null)}><div className="bk-choose">
      <button onClick={() => setM({ k: 'bappt' })}><Icon n="calendar" s={20} /><b>Appointment</b><span>Consultation or follow-up</span></button>
      <button onClick={() => setM({ k: 'bsess' })}><Icon n="sessions" s={20} /><b>Session</b><span>Book one of the patient's created sessions</span></button>
      <button onClick={() => setM({ k: 'bsurg' })}><Icon n="pin" s={20} /><b>Surgery</b><span>Doctor, hospital and date</span></button></div></Modal>}
    {m?.k === 'bappt' && <BookModal o={{ date: isToday ? undefined : day }} onClose={() => setM(null)} />}
    {m?.k === 'bsess' && <BookModal o={{ type: 'Session' }} onClose={() => setM(null)} />}
    {m?.k === 'bsurg' && <AddServiceModal type="Surgery" onClose={() => setM(null)} />}
    {m?.k === 'walk' && <BookModal o={{ date: today(), type: 'Consultation' }} onClose={() => setM(null)} />}
    {m?.k === 'new' && <NewPatientModal onClose={() => setM(null)} onCreated={p => { setM(null); nav(`/patients/${p.id}`); }} />}
    {m?.k === 'pay' && <PayModal patientId={m.pid} onClose={() => setM(null)} />}
  </div>;
}
