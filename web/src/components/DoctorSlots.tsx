import { useMemo, useState } from 'react';
import { useApp } from '../lib/app';
import { useRows } from '../lib/db';
import { docHours, doctorSlots, KINDS, qKind, type Kind } from '../lib/clinic';
import { addDays, fdate, fromMin, today } from '../lib/format';
import { ApptPill, Avatar, Icon } from './ui';
import { AddServiceModal, ApptModal, BookModal, type BookOpts } from './modals';
import type { Appointment } from '../lib/types';

export function DoctorSlots({ defKind, lock }: { defKind: Kind; lock?: boolean }) {
  const { ref, me, role, doc, room } = useApp();
  const [kind, setKind] = useState<Kind>(defKind); const [date, setDate] = useState(today()); const [docId, setDocId] = useState('');
  const { data: appts = [] } = useRows<Appointment>('appointments', { filters: [['date', 'eq', date]] });
  const { data: blocks = [] } = useRows('doctor_blocks', { filters: [['date', 'eq', date]] });
  const [book, setBook] = useState<BookOpts | null>(null); const [open, setOpen] = useState<string | null>(null); const [svc, setSvc] = useState(false);
  const docs = ref.doctors.filter(d => d.active && (role !== 'doctor' || !me?.doctor_id || d.id === me.doctor_id) && (kind !== 'surgery' || d.specs.includes('bar')));
  const sel = docs.find(d => d.id === docId) || docs.find(d => appts.some(a => a.doctor_id === d.id && qKind(a) === kind)) || docs[0];
  const slotOf = (s?: string | null) => ref.specs.find(x => x.id === s)?.slot_minutes || 30;
  const slots = useMemo(() => sel ? doctorSlots(sel, kind, date, appts, blocks, slotOf) : null, [sel, kind, date, appts, blocks]);
  const defRoom = (dId: string) => (kind === 'surgery' ? ref.rooms.find(r => r.type === 'Surgery') : kind === 'session' ? ref.rooms.find(r => r.doctor_id === dId && r.type !== 'Consultation') || ref.rooms.find(r => r.doctor_id === dId) : ref.rooms.find(r => r.doctor_id === dId && r.type === 'Consultation') || ref.rooms.find(r => r.doctor_id === dId));
  const kl = KINDS.find(x => x[0] === kind)!; const h = sel ? docHours(sel, date, kind) : null; const rm = sel ? defRoom(sel.id) : undefined;
  const cnt = (dId: string) => appts.filter(a => a.doctor_id === dId && qKind(a) === kind && !['Cancelled', 'Rescheduled'].includes(a.status)).length;
  const free = (dId: string) => { const d = ref.doctors.find(x => x.id === dId)!; const s = doctorSlots(d, kind, date, appts, blocks, slotOf); return s ? s.filter(x => x.free).length : null; };
  const dlabel = date === today() ? 'Today' : date === addDays(today(), 1) ? 'Tomorrow' : date === addDays(today(), -1) ? 'Yesterday' : fdate(date);
  return <div>
    <div className="card drbar">
      {!lock && <div className="perseg drk">{KINDS.map(([k, n]) => <button key={k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{n}</button>)}</div>}
      <div className="ag-date"><button className="iconbtn sm" onClick={() => setDate(addDays(date, -1))} aria-label="Previous day">‹</button><b>{dlabel}</b><span>{fdate(date)} {date.slice(0, 4)}</span><button className="iconbtn sm" onClick={() => setDate(addDays(date, 1))} aria-label="Next day">›</button><input type="date" className="ag-pick" value={date} onChange={e => e.target.value && setDate(e.target.value)} aria-label="Pick a date" />{date !== today() && <button className="lnk small" onClick={() => setDate(today())}>Today</button>}</div>
      {role !== 'doctor' && <button className="btn pri" style={{ marginLeft: 'auto' }} onClick={() => kind === 'appt' ? setBook({ docId: sel?.id, date, type: 'Consultation', room: rm?.id }) : setSvc(true)}><Icon n="plus" />Add {kind === 'appt' ? 'appointment' : kind === 'session' ? 'session' : 'surgery'}</button>}
    </div>
    <div className="drlay">
      <div className="card flush drdocs"><div className="drdocs-h">Doctors</div>{docs.map(d => { const hh = docHours(d, date, kind), c = cnt(d.id); return <button key={d.id} className={'drd ' + (d.id === sel?.id ? 'on' : '')} onClick={() => setDocId(d.id)}><Avatar name={d.name} size={30} /><div><b>{d.name}</b><span>{hh ? `${c} booked · ${free(d.id)} free` : 'Off this day'}</span></div>{c > 0 && <em>{c}</em>}</button>; })}</div>
      <div className="card flush drs">
        {sel ? <><div className="drs-h"><Avatar name={sel.name} size={40} /><div><h2>{sel.name}</h2><span>{h ? `Works ${fromMin(h[0] * 60)} – ${fromMin(h[1] * 60)}` : 'Off this day'}{rm ? ` · ${rm.name}` : ''} · {sel.specs.map(s => ref.specs.find(x => x.id === s)?.name).join(', ')}</span></div></div>
          {!slots ? <div className="empty"><Icon n="calendar" s={24} /><p>{sel.name} doesn't work on {fdate(date)}.</p></div> : <div className="drlist">{slots.filter(x => (x.a && qKind(x.a) === kind) || x.block).map((x, i) => {
            if (x.a && qKind(x.a) !== kind) { const k = qKind(x.a); return <div key={i} className="drsl blk"><div className="drsl-t"><b>{x.t}</b><span>{x.end}</span></div><div className="drsl-m"><b>Busy</b><span>Doctor has {k === 'surgery' ? 'a surgery' : k === 'session' ? 'a session' : 'an appointment'} at this time</span></div></div>; }
            if (x.a) { const a = x.a, k = qKind(a), r = room(a.room_id); return <div key={i} className={'drsl bk ' + (k === kind ? '' : 'other')} onClick={() => setOpen(a.id)}><div className="drsl-t"><b>{x.t}</b><span>{x.end}</span></div><div className="drsl-m"><span className={'apk ' + (k === 'surgery' ? 'k-s' : k === 'session' ? 'k-n' : 'k-a')}>{k === 'surgery' ? 'Surgery' : k === 'session' ? 'Session' : a.type}</span><b>{a.name}</b><span>{a.type}{r ? ' · ' + r.name : ''}</span></div><ApptPill s={a.status} /></div>; }
            if (x.block) return <div key={i} className="drsl blk"><div className="drsl-t"><b>{x.t}</b><span>{x.end}</span></div><div className="drsl-m"><b>Blocked</b><span>{x.block.reason || 'Not available'}</span></div></div>;
            return <div key={i} className="drsl free"><div className="drsl-t"><b>{x.t}</b><span>{x.end}</span></div><div className="drsl-m"><span className="drfree">Free</span></div>{role !== 'doctor' && <button className="btn sm" onClick={() => setBook({ docId: sel.id, date, time: x.t, type: kl[2], spec: sel.specs[0], room: rm?.id })}><Icon n="plus" s={13} />Book {kind === 'appt' ? 'appointment' : kl[2].toLowerCase()}</button>}</div>;
          })}</div>}
          {slots && !slots.some(x => (x.a && qKind(x.a) === kind) || x.block) && <div className="empty small">No bookings on {fdate(date)} · {slots.filter(x => x.free).length} free slots</div>}
          </> : <div className="empty">No doctors</div>}
      </div>
    </div>
    {book && <BookModal o={book} onClose={() => setBook(null)} />}
    {open && <ApptModal id={open} onClose={() => setOpen(null)} />}
    {svc && <AddServiceModal type={kind === 'surgery' ? 'Surgery' : 'Session'} onClose={() => setSvc(false)} />}
    <span hidden>{doc('').name}</span>
  </div>;
}
