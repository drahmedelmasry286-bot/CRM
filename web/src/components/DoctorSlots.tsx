import { useMemo, useState } from 'react';
import { useApp } from '../lib/app';
import { useRows } from '../lib/db';
import { docHours, doctorSlots, KINDS, qKind, type Kind } from '../lib/clinic';
import { addDays, fdate, fromMin, today } from '../lib/format';
import { ApptPill, Avatar, Icon } from './ui';
import { AddServiceModal, ApptModal, BookModal, type BookOpts } from './modals';
import { PLink } from './clinic2';
import type { Appointment } from '../lib/types';

export function DoctorSlots({ defKind, lock, noAdd }: { defKind: Kind; lock?: boolean; noAdd?: boolean }) {
  const { ref, me, role, doc, room } = useApp();
  const [kind, setKind] = useState<Kind>(defKind); const [date, setDate] = useState(today()); const [docId, setDocId] = useState('');
  const [br, setBr] = useState(() => { try { return localStorage.getItem('elm-branch') || ''; } catch { return ''; } });
  const pickBr = (b: string) => { setBr(b); try { localStorage.setItem('elm-branch', b); } catch { /* ignore */ } };
  const useBr = kind !== 'surgery' && ref.branches.length > 0 && !!br;
  const inBr = (a: Appointment) => !useBr || a.branch_id === br;
  const { data: appts = [] } = useRows<Appointment>('appointments', { filters: [['date', 'eq', date]] });
  const { data: blocks = [] } = useRows('doctor_blocks', { filters: [['date', 'eq', date]] });
  const [book, setBook] = useState<BookOpts | null>(null); const [open, setOpen] = useState<string | null>(null); const [svc, setSvc] = useState(false);
  const docs = ref.doctors.filter(d => d.active && (!useBr || !d.branches?.length || d.branches.includes(br)) && (role !== 'doctor' || !me?.doctor_id || d.id === me.doctor_id) && (kind !== 'surgery' || d.specs.includes('bar')));
  const sel = docs.find(d => d.id === docId) || docs.find(d => appts.some(a => a.doctor_id === d.id && qKind(a) === kind)) || docs[0];
  const slotOf = (s?: string | null) => ref.specs.find(x => x.id === s)?.slot_minutes || 30;
  const slots = useMemo(() => sel ? doctorSlots(sel, kind, date, appts, blocks, slotOf) : null, [sel, kind, date, appts, blocks]);
  const mine = (x: any) => (x.a && qKind(x.a) === kind && inBr(x.a)) || x.block;
  const defRoom = (dId: string) => (kind === 'surgery' ? ref.rooms.find(r => r.type === 'Surgery') : kind === 'session' ? ref.rooms.find(r => r.doctor_id === dId && r.type !== 'Consultation') || ref.rooms.find(r => r.doctor_id === dId) : ref.rooms.find(r => r.doctor_id === dId && r.type === 'Consultation') || ref.rooms.find(r => r.doctor_id === dId));
  const kl = KINDS.find(x => x[0] === kind)!; const h = sel ? docHours(sel, date, kind) : null; const rm = sel ? defRoom(sel.id) : undefined;
  const cnt = (dId: string) => appts.filter(a => a.doctor_id === dId && qKind(a) === kind && inBr(a) && !['Cancelled', 'Rescheduled'].includes(a.status)).length;
  const free = (dId: string) => { const d = ref.doctors.find(x => x.id === dId)!; const s = doctorSlots(d, kind, date, appts, blocks, slotOf); return s ? s.filter(x => x.free).length : null; };
  const dlabel = date === today() ? 'Today' : date === addDays(today(), 1) ? 'Tomorrow' : date === addDays(today(), -1) ? 'Yesterday' : fdate(date);
  return <div>
    <div className="card drbar">
      {!lock && <div className="perseg drk">{KINDS.map(([k, n]) => <button key={k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{n}</button>)}</div>}
      <div className="ag-date"><button className="iconbtn sm" onClick={() => setDate(addDays(date, -1))} aria-label="Previous day">‹</button><b>{dlabel}</b><span>{fdate(date)} {date.slice(0, 4)}</span><button className="iconbtn sm" onClick={() => setDate(addDays(date, 1))} aria-label="Next day">›</button><input type="date" className="ag-pick" value={date} onChange={e => e.target.value && setDate(e.target.value)} aria-label="Pick a date" />{date !== today() && <button className="lnk small" onClick={() => setDate(today())}>Today</button>}</div>
      {kind !== 'surgery' && ref.branches.length > 0 && <div className="br-filter"><Icon n="pin" s={15} /><select value={br} onChange={e => pickBr(e.target.value)} aria-label="Branch"><option value="">All branches</option>{ref.branches.filter(b => b.active).map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></div>}
      {role !== 'doctor' && !noAdd && <div className="row" style={{ gap: 8, marginInlineStart: 'auto' }}>
        {kind === 'appt' && <button className="btn pri" onClick={() => setBook({ docId: sel?.id })}><Icon n="plus" />Book appointment</button>}
        {kind === 'session' && <><button className="btn" onClick={() => setSvc(true)}><Icon n="plus" />Create sessions</button><button className="btn pri" onClick={() => setBook({ type: 'Session', docId: sel?.id })}><Icon n="calendar" />Book session</button></>}
        {kind === 'surgery' && <button className="btn pri" onClick={() => setSvc(true)}><Icon n="plus" />Create surgery</button>}
      </div>}
    </div>
    <div className="drlay">
      <div className="card flush drdocs"><div className="drdocs-h">Doctors</div>{docs.map(d => { const hh = docHours(d, date, kind), c = cnt(d.id); return <button key={d.id} className={'drd ' + (d.id === sel?.id ? 'on' : '')} onClick={() => setDocId(d.id)}><Avatar name={d.name} size={30} /><div><b>{d.name}</b><span>{hh ? `${c} booked · ${free(d.id)} free` : 'Off this day'}</span></div>{c > 0 && <em>{c}</em>}</button>; })}</div>
      <div className="card flush drs">
        {sel ? <><div className="drs-h"><Avatar name={sel.name} size={40} /><div><h2>{sel.name}</h2><span>{h ? `Works ${fromMin(h[0] * 60)} – ${fromMin(h[1] * 60)}` : 'Off this day'}{rm ? ` · ${rm.name}` : ''} · {sel.specs.map(s => ref.specs.find(x => x.id === s)?.name).join(', ')}</span></div></div>
          {!slots ? <div className="empty"><Icon n="calendar" s={24} /><p>{sel.name} doesn't work on {fdate(date)}.</p></div> : <div className="drlist">{slots.filter(mine).map((x, i) => {
            if (x.a && qKind(x.a) !== kind) { const k = qKind(x.a); return <div key={i} className="drsl blk"><div className="drsl-t"><b>{x.t}</b><span>{x.end}</span></div><div className="drsl-m"><b>Busy</b><span>Doctor has {k === 'surgery' ? 'a surgery' : k === 'session' ? 'a session' : 'an appointment'} at this time</span></div></div>; }
            if (x.a) { const a = x.a, k = qKind(a), r = room(a.room_id); return <div key={i} className={'drsl bk ' + (k === kind ? '' : 'other')} onClick={() => setOpen(a.id)}><div className="drsl-t"><b>{x.t}</b><span>{x.end}</span></div><div className="drsl-m"><span className={'apk ' + (k === 'surgery' ? 'k-s' : k === 'session' ? 'k-n' : 'k-a')}>{k === 'surgery' ? 'Surgery' : k === 'session' ? 'Session' : a.type}</span><b><PLink id={a.patient_id} name={a.name} /></b><span>{ref.services.find(v => v.id === a.service_id)?.name || a.type}{r ? ' · ' + r.name : ''}{a.branch_id && !useBr ? ' · ' + (ref.branches.find(b => b.id === a.branch_id)?.name || '') : ''}{a.hospital_id ? ' · ' + (ref.hospitals.find(h => h.id === a.hospital_id)?.name || '') : ''}</span></div><ApptPill s={a.status} /></div>; }
            if (x.block) return <div key={i} className="drsl blk"><div className="drsl-t"><b>{x.t}</b><span>{x.end}</span></div><div className="drsl-m"><b>Blocked</b><span>{x.block.reason || 'Not available'}</span></div></div>;
            return <div key={i} className="drsl free"><div className="drsl-t"><b>{x.t}</b><span>{x.end}</span></div><div className="drsl-m"><span className="drfree">Free</span></div>{role !== 'doctor' && <button className="btn sm" onClick={() => setBook({ docId: sel.id, date, time: x.t, type: kl[2], spec: sel.specs[0], room: rm?.id })}><Icon n="plus" s={13} />Book {kind === 'appt' ? 'appointment' : kl[2].toLowerCase()}</button>}</div>;
          })}</div>}
          {slots && !slots.some(mine) && <div className="empty small">No bookings on {fdate(date)} · {slots.filter(x => x.free).length} free slots</div>}
          </> : <div className="empty">No doctors</div>}
      </div>
    </div>
    {book && <BookModal o={book} onClose={() => setBook(null)} />}
    {open && <ApptModal id={open} onClose={() => setOpen(null)} />}
    {svc && <AddServiceModal type={kind === 'surgery' ? 'Surgery' : 'Session'} onClose={() => setSvc(false)} />}
    <span hidden>{doc('').name}</span>
  </div>;
}
