import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../lib/app';
import { insert, insertMany, update, useInvalidate, useRows } from '../lib/db';
import { addDays, hm, money, nf, nowMin, sum, toMin, today } from '../lib/format';
import { qKind } from '../lib/clinic';
import { Avatar, Icon, Modal, Search } from '../components/ui';
import { AddServiceModal, ApptModal, BookModal, NewPatientModal, PayModal } from '../components/modals';
import { DayPick } from '../components/DayPick';
import { CheckInModal, RouteChips } from '../components/journey';
import { chargeVisit } from '../lib/ledger';
import { dur, minsBetween, stepsOf, stepTo, ST_INFO, whereIs, type Step } from '../lib/journey';
import type { Appointment } from '../lib/types';
import { NotesForMe } from '../components/drview';
import { byTurn, isLate, kindOf, SHOW_SESSIONS, VISITS } from '../lib/visits';

// one colour per status (row stripe + pill)
const ST: Record<string, [string, string]> = {
  arrive: ['To arrive', 's-arrive'], late: ['Late', 's-late'], station: ['At a station', 's-station'], wait: ['Waiting for doctor', 's-wait'],
  in: ['With doctor', 's-in'], settle: ['To settle', 's-settle'], done: ['Finished', 's-done'], missed: ['No-show', 's-missed'],
};
const TYPES: [string, string][] = [['new', 'New consultations'], ['preop', 'Pre-op'], ['postop', 'Post-op'], ['postop_labs', 'Follow-up + labs'], ['nutrition', 'Nutrition'], ['surgery', 'Surgeries'], ...(SHOW_SESSIONS ? [['session', 'Sessions'] as [string, string]] : [])];
const typeKey = (a: Appointment) => a.type === 'Surgery' ? 'surgery' : qKind(a) === 'session' ? 'session' : kindOf(a) || 'other';

export default function Reception() {
  const { me, doc, room, ref, money: moneyOk, toast, log } = useApp(); const inv = useInvalidate(); const nav = useNavigate();
  const [day, setDay] = useState(today()); const isToday = day === today();
  const { data: appts = [] } = useRows<Appointment>('appointments', { filters: [['date', 'eq', day]], order: [['time']] });
  const { data: events = [] } = useRows('appointment_events', { filters: [['t', 'gte', addDays(day, -1) + 'T18:00:00'], ['t', 'lte', addDays(day, 1) + 'T06:00:00']] });
  const { data: steps = [] } = useRows<Step>('visit_steps', { filters: [['date', 'eq', day]] });
  const { data: pays = [] } = useRows('payments', { filters: [['date', 'eq', day]] }, moneyOk);
  const { data: tom = [] } = useRows<Appointment>('appointments', { filters: [['date', 'eq', addDays(day, 1)], ['status', 'eq', 'Booked']] });
  const pidsToday = [...new Set(appts.map(a => a.patient_id).filter(Boolean))] as string[];
  const { data: pmed = [] } = useRows<any>('patients', { select: 'id,medical', filters: [['id', 'in', pidsToday]] }, pidsToday.length > 0);
  const { data: prior = [] } = useRows<any>('appointments', { select: 'patient_id', filters: [['status', 'eq', 'Done'], ['date', 'lt', day], ['patient_id', 'in', pidsToday]] }, pidsToday.length > 0);
  const { data: bals = [] } = useRows<any>('patient_accounts', { select: 'patient_id,balance', filters: [['patient_id', 'in', pidsToday]] }, moneyOk && pidsToday.length > 0);
  const { data: reqs = [] } = useRows<any>('doctor_requests', { filters: [['status', 'eq', 'Open'], ['patient_id', 'in', pidsToday]] }, pidsToday.length > 0);
  const owes = (pid?: string | null) => pid ? sum((bals as any[]).filter(b => b.patient_id === pid && +b.balance > 0), b => +b.balance) : 0;
  const allergy = (pid?: string | null) => { const m = (pmed as any[]).find(x => x.id === pid)?.medical; return m?.allergies && !/^none$/i.test(m.allergies) ? m.allergies : ''; };
  const firstVisit = (a: Appointment) => !a.patient_id || !(prior as any[]).some(x => x.patient_id === a.patient_id);
  const sendReminders = async () => { try { await insertMany('wa_log', tom.map(a => ({ to_name: a.name, template: 'Day-before reminder', status: 'Queued' }))); await insertMany('appointment_events', tom.map(a => ({ appointment_id: a.id, text: 'WhatsApp reminder sent', by_name: me?.name }))); log('Sent reminders', tom.length + ' patients'); toast(`Reminder queued for ${tom.length} patient${tom.length === 1 ? '' : 's'}`); } catch (e: any) { toast(e.message, 'err'); } };

  const [tab, setTab] = useState('all'); const [dc, setDc] = useState(''); const [ty, setTy] = useState(''); const [br, setBr] = useState(''); const [at, setAt] = useState(''); const [flag, setFlag] = useState('');
  const [q, setQ] = useState(''); const [m, setM] = useState<any>(null);
  const evT = (id: string, re: RegExp) => (events as any[]).filter(x => x.appointment_id === id && re.test(x.text)).map(x => x.t).sort()[0] as string | undefined;
  const live = appts.filter(a => !['Cancelled', 'Rescheduled'].includes(a.status));
  const S = (a: Appointment) => stepsOf(steps, a.id);
  const stg = (a: Appointment) => {
    if (['Booked', 'Confirmed'].includes(a.status)) return isToday && toMin(a.time) < nowMin() ? 'late' : day < today() ? 'missed' : 'arrive';
    if (a.status === 'Arrived') { const w = whereIs(S(a)); return w.step && w.step.station !== 'doctor' ? 'station' : 'wait'; }
    if (a.status === 'With doctor') return 'in';
    if (a.status === 'Done') return moneyOk && owes(a.patient_id) > 0 ? 'settle' : 'done';
    return 'missed';
  };
  // everything except the status tab, so the tab counts follow the other filters
  const base = live.filter(a => (!dc || a.doctor_id === dc) && (!ty || typeKey(a) === ty) && (!br || a.branch_id === br)
    && (!at || (at === 'doctor' ? ['wait', 'in'].includes(stg(a)) : whereIs(S(a)).step?.station === at))
    && (!flag || (flag === 'first' ? firstVisit(a) : flag === 'owes' ? owes(a.patient_id) > 0 : flag === 'allergy' ? !!allergy(a.patient_id) : flag === 'req' ? (reqs as any[]).some(r => r.patient_id === a.patient_id) : true))
    && (!q || a.name.toLowerCase().includes(q.toLowerCase()) || (a.phone || '').includes(q.replace(/\s/g, ''))));
  const cnt = (k: string) => base.filter(a => k === 'active' ? ['station', 'wait', 'in'].includes(stg(a)) : stg(a) === k).length;
  const L = byTurn(base.filter(a => tab === 'all' || (tab === 'active' ? ['station', 'wait', 'in'].includes(stg(a)) : stg(a) === tab)));
  const act = async (a: Appointment, status: string, text: string, extra: any = {}) => { try { await update('appointments', a.id, { status, ...extra }); await insert('appointment_events', { appointment_id: a.id, text, by_name: me?.name }); if (['Arrived', 'With doctor', 'Done'].includes(status) && await chargeVisit(a, ref)) inv('invoices', 'patient_accounts'); if (status === 'With doctor') await stepTo(a, 'doctor', 'In', me?.name); log(text, a.name); inv('appointments', 'appointment_events', 'visit_steps'); toast(`${a.name}: ${text}`); } catch (e: any) { toast(e.message, 'err'); } };
  const busyRooms = new Set(live.filter(a => a.status === 'With doctor').map(a => a.room_id));
  const byM: Record<string, number> = {}; (pays as any[]).forEach(p => { byM[p.method || 'Other'] = (byM[p.method || 'Other'] || 0) + +p.amount; });
  const docsToday = ref.doctors.filter(d => live.some(a => a.doctor_id === d.id));
  const clear = () => { setTab('all'); setDc(''); setTy(''); setBr(''); setAt(''); setFlag(''); setQ(''); };
  const filtered = !!(dc || ty || br || at || flag || q || tab !== 'all');

  return <div>
    <NotesForMe />
    <div className="pagebar"><DayPick value={day} onChange={setDay} /><div style={{ flex: 1, minWidth: 220 }}><Search value={q} onChange={setQ} placeholder="Find a patient by name or mobile" /></div><div className="row" style={{ gap: 8 }}><button className="btn" onClick={() => setM({ k: 'walk' })}><Icon n="plus" />Walk-in</button><button className="btn" onClick={() => setM({ k: 'new' })}><Icon n="file" />New patient</button><button className="btn pri" onClick={() => nav('/book')}><Icon n="calendar" />Book</button></div></div>

    {/* what the day holds, by type */}
    <div className="rcsum">{TYPES.map(([k, l]) => { const xs = live.filter(a => typeKey(a) === k); const dn = xs.filter(a => ['Done', 'No-show'].includes(a.status)).length; const inside = xs.filter(a => ['Arrived', 'With doctor'].includes(a.status)).length;
      return <button key={k} className={'rcsum-c t-' + k.replace(/\W/g, '').toLowerCase() + (ty === k ? ' on' : '')} onClick={() => setTy(ty === k ? '' : k)}><span>{l}</span><b>{xs.length}</b><em>{inside} in clinic · {dn} done · {xs.length - dn - inside} to come</em></button>; })}</div>

    {/* each doctor's day */}
    {docsToday.length > 0 && <div className="rcdocs">{docsToday.map(d => { const xs = live.filter(a => a.doctor_id === d.id); const c = (k: string) => xs.filter(a => typeKey(a) === k).length;
      const inn = xs.find(a => a.status === 'With doctor'); const w = xs.filter(a => a.status === 'Arrived').length;
      return <button key={d.id} className={'rcdoc' + (dc === d.id ? ' on' : '')} onClick={() => setDc(dc === d.id ? '' : d.id)}>
        <div className="rcdoc-h"><Avatar name={d.name} size={30} /><div><b>{d.name}</b><span>{inn ? `With ${inn.name.split(' ')[0]}` : w ? `${w} waiting` : 'Free'}</span></div></div>
        <div className="rcdoc-n">{TYPES.filter(([k]) => c(k) > 0).map(([k, l]) => <i key={k}>{c(k)} {l.toLowerCase()}</i>)}</div>
        <div className="rcdoc-p"><span style={{ width: `${xs.length ? xs.filter(a => a.status === 'Done').length / xs.length * 100 : 0}%` }} /></div></button>; })}</div>}

    <div className="rclay">
      <div style={{ minWidth: 0 }}>
        <div className="rcfil card">
          <div className="rcst">{([['all', 'All', base.length], ['arrive', 'To arrive', cnt('arrive')], ['late', 'Late', cnt('late')], ['active', 'In clinic', cnt('active')], ['station', 'At a station', cnt('station')], ['wait', 'Waiting for doctor', cnt('wait')], ['in', 'With doctor', cnt('in')], ...(moneyOk ? [['settle', 'To settle', cnt('settle')]] : []), ['done', 'Finished', cnt('done')], ['missed', 'No-show', cnt('missed')]] as [string, string, number][]).map(([k, l, n]) =>
            <button key={k} className={(tab === k ? 'on ' : '') + (ST[k]?.[1] || '')} onClick={() => setTab(k)}>{ST[k] && <i />}{l}<em>{n}</em></button>)}</div>
          <div className="rcsel">
            <select value={dc} onChange={e => setDc(e.target.value)} aria-label="Doctor"><option value="">All doctors</option>{ref.doctors.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
            <select value={ty} onChange={e => setTy(e.target.value)} aria-label="Type"><option value="">All types</option>{TYPES.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
            {ref.branches.length > 1 && <select value={br} onChange={e => setBr(e.target.value)} aria-label="Branch"><option value="">All branches</option>{ref.branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select>}
            <select value={at} onChange={e => setAt(e.target.value)} aria-label="Where"><option value="">Anywhere</option><option value="lab">At Labs</option><option value="inbody">At InBody</option><option value="assistant">With the assistant</option><option value="nutrition">At nutrition</option><option value="nurse">With nurse</option><option value="doctor">Doctor (waiting or inside)</option></select>
            <select value={flag} onChange={e => setFlag(e.target.value)} aria-label="Flag"><option value="">All patients</option><option value="first">First visit</option>{moneyOk && <option value="owes">Owes money</option>}<option value="allergy">Has allergy</option><option value="req">Has doctor request</option></select>
            {filtered && <button className="btn sm ghost" onClick={clear}>Clear filters</button>}
          </div>
        </div>
        <div className="card flush"><div className="tablewrap"><table className="rctbl"><thead><tr><th>Time</th><th>Patient</th><th>Visit</th><th>Status</th><th>Where / time in clinic</th><th>Notes</th><th /></tr></thead><tbody>
          {L.map(a => { const s = stg(a), sl = ST[s], tags: [string, string][] = []; const st = S(a); const w = whereIs(st);
          const tin = evT(a.id, /Checked in/); const tout = evT(a.id, /Visit finished|Completed visit|Marked done/);
          const inClinic = tin && ['station', 'wait', 'in'].includes(s) ? `In clinic ${dur(minsBetween(tin))}` : tin && ['done', 'settle'].includes(s) ? `Spent ${dur(minsBetween(tin, tout || null))}` : '';
          if (['arrive', 'late', 'station', 'wait'].includes(s) && firstVisit(a)) tags.push(['violet', 'First visit']);
          if (['arrive', 'late', 'station', 'wait', 'in'].includes(s) && allergy(a.patient_id)) tags.push(['bad', 'Allergy']);
          if ((reqs as any[]).some(r => r.patient_id === a.patient_id)) tags.push(['warn', 'Doctor request']);
          if (s === 'in' && room(a.room_id)) tags.push(['info', room(a.room_id)!.name]);
          return <tr key={a.id} className={'rcrow ' + sl[1]}>
            <td className="rct-t"><b>{hm(a.time)}</b>{a.arrived_at && <div className="small muted">came {new Date(a.arrived_at).toTimeString().slice(0, 5)}{isLate(a) && <span className="late-t">late</span>}</div>}</td>
            <td><div className="rct-p"><Avatar name={a.name} size={28} /><div><a className="rc2-n" href={a.patient_id ? `/patients/${a.patient_id}` : '#'} onClick={e => { e.preventDefault(); a.patient_id ? nav(`/patients/${a.patient_id}`) : setM({ k: 'appt', id: a.id }); }}>{a.name}</a><span className="small muted">{a.phone}</span></div></div></td>
            <td className="rct-v">{kindOf(a) ? <span className={'vk tone-' + VISITS[kindOf(a)!].tone}>{VISITS[kindOf(a)!].short}</span> : <b>{a.type}</b>}<span>{a.type === 'Surgery' ? doc(a.doctor_id).name : ref.branches.find(b => b.id === a.branch_id)?.name || doc(a.doctor_id).name}</span></td>
            <td><span className={'stpill ' + sl[1]}>{s === 'station' && w.text ? w.text : sl[0]}</span></td>
            <td>{st.length > 0 && <RouteChips steps={st} />}{inClinic && <div className="rct-tin">{inClinic}</div>}{!st.length && !inClinic && <span className="muted small">—</span>}</td>
            <td>{tags.length > 0 ? <div className="rc2-tags">{tags.map(([c, t]) => <span key={t} className={'rc2-tag ' + c}>{t}</span>)}</div> : <span className="muted small">—</span>}</td>
            <td><div className="rct-a">
              {['arrive', 'late'].includes(s) && isToday && <button className="btn sm pri" onClick={() => setM({ k: 'checkin', a })}><Icon n="check" s={13} />Check in</button>}
              {['station', 'wait'].includes(s) && <select className="rc2-send" value="" aria-label="Send in to a room" onChange={e => e.target.value && act(a, 'With doctor', 'Sent in to doctor', { room_id: e.target.value })}><option value="">Send to doctor…</option>{ref.rooms.filter(r => r.type !== 'Surgery' && !busyRooms.has(r.id) && (!a.branch_id || !r.branch_id || r.branch_id === a.branch_id) && (!(r.doctors || []).length || (r.doctors || []).includes(a.doctor_id || ''))).map(r => <option key={r.id} value={r.id}>{r.name}</option>)}</select>}
              {['station', 'wait', 'settle'].includes(s) && moneyOk && owes(a.patient_id) > 0 && <button className={'btn sm ' + (s === 'settle' ? 'pri' : '')} onClick={() => setM({ k: 'pay', pid: a.patient_id })} title={`Collect ${nf(owes(a.patient_id))} EGP`}><Icon n="money" s={13} />Collect {nf(owes(a.patient_id))}</button>}
              <button className="iconbtn sm" aria-label="More" onClick={() => setM({ k: 'appt', id: a.id })}><Icon n="more" s={15} /></button>
            </div></td></tr>; })}
          {!L.length && <tr><td colSpan={7}><div className="empty">{filtered ? 'No patient matches these filters' : 'No bookings on this day'}</div></td></tr>}
        </tbody></table></div></div>
        <div className="rclegend">{Object.entries(ST).filter(([k]) => k !== 'settle' || moneyOk).map(([k, [l, c]]) => <span key={k} className={c}><i />{l}</span>)}</div>
      </div>
      <aside className="rcside">
        {tom.length > 0 && <div className="card"><b>{tom.length} patient{tom.length === 1 ? '' : 's'} tomorrow not confirmed</b><p className="small muted" style={{ margin: '4px 0 10px' }}>Send one WhatsApp reminder to all of them.</p><button className="btn pri" style={{ width: '100%', justifyContent: 'center' }} onClick={sendReminders}><Icon n="whatsapp" />Send reminders</button></div>}
        <div className="card"><div className="card-h"><h2>Stations now</h2></div>{(['lab', 'inbody', 'assistant', 'nutrition'] as const).map(k => { const xs = live.filter(a => whereIs(S(a)).step?.station === k); return <div key={k} className="kvr"><span><b style={{ color: 'var(--ink)' }}>{ST_INFO[k].label}</b>{xs.length > 0 && <div className="small">{xs.map(a => a.name.split(' ')[0] + (whereIs(S(a)).step?.status === 'In' ? ' (in)' : '')).join(', ')}</div>}</span><span className={'pill ' + (xs.length ? 'p-violet' : 'p-good')}>{xs.length ? xs.length : 'Free'}</span></div>; })}</div>
        <div className="card"><div className="card-h"><h2>Rooms</h2><span className="small muted">{busyRooms.size} in use</span></div>{ref.rooms.map(r => { const a = live.find(x => x.status === 'With doctor' && x.room_id === r.id); return <div key={r.id} className="kvr"><span><b style={{ color: 'var(--ink)' }}>{r.name}</b>{a && <div className="small">{a.name}</div>}</span><span className={'pill ' + (a ? 'p-info' : 'p-good')}>{a ? 'In use' : 'Free'}</span></div>; })}</div>
        {moneyOk && <div className="card"><div className="card-h"><h2>Today's cash</h2><a className="lnk" href="/accounting?tab=closing" onClick={e => { e.preventDefault(); nav('/accounting?tab=closing'); }}>Close day →</a></div>{Object.entries(byM).map(([k, v]) => <div key={k} className="kvr"><span>{k}</span><b>{money(v)}</b></div>)}{!pays.length && <div className="empty small">No payments yet</div>}<div className="kvr tot"><span>Total</span><b>{money(sum(pays as any[], p => p.amount))}</b></div></div>}
      </aside>
    </div>
    {m?.k === 'appt' && <ApptModal id={m.id} onClose={() => setM(null)} />}
    {m?.k === 'checkin' && <CheckInModal a={m.a} onClose={() => setM(null)} />}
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
