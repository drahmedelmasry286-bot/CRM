// Book a visit in one screen: find the patient (or open a file), the system says what visit they need,
// then only the right days of the right branch show, with how many places are left in each hour.
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useApp } from '../lib/app';
import { supabase } from '../lib/supabase';
import { fetchRows, insert, newId, update, useInvalidate, useRows } from '../lib/db';
import { fdate, fdateY, hm, today } from '../lib/format';
import { normPhone, COUNTRIES } from '../lib/intake';
import { CAPSULE_KINDS, daysFor, deskOfPatient, DESKS, h12, hourOf, hours, kindOf, myDesk, nextDates, patientStatus, sameGroup, SOURCES, VISITS, type ClinicDay, type Desk, type VisitKind } from '../lib/visits';
import { useProgressCtx } from '../components/summary';
import { addDays, daysBetween } from '../lib/format';
import { ST_INFO } from '../lib/journey';
import { PersonPicker, type Person } from '../components/modals';
import { SurgeryModal } from '../components/booking';
import { waNumber } from '../components/clinic2';
import { openCreated } from '../lib/open';
import { Field, Icon } from '../components/ui';
import type { Appointment, Patient } from '../lib/types';

const ACT = ['Booked', 'Confirmed', 'Arrived', 'With doctor'];

export default function Book() {
  const { me, ref, toast, log } = useApp(); const inv = useInvalidate(); const nav = useNavigate(); const [sp] = useSearchParams();
  const [person, setPerson] = useState<Person | null>(null); const [P, setP] = useState<Patient | null>(null);
  const [newQ, setNewQ] = useState<string | null>(null);
  const [kind, setKind] = useState<VisitKind | null>(null); const [branch, setBranch] = useState(''); const [date, setDate] = useState(''); const [hour, setHour] = useState<number | null>(null);
  const [note, setNote] = useState(''); const [wa, setWa] = useState(true); const [busy, setBusy] = useState(false); const [surg, setSurg] = useState(false);
  const { data: days = [] } = useRows<ClinicDay>('clinic_days', { order: [['weekday']] });
  const { data: future = [] } = useRows<Appointment>('appointments', { filters: [['date', 'gte', today()]] });
  const mq = useRows<Appointment>('appointments', { filters: [['patient_id', 'eq', P?.id || '-']] }, !!P); const mine = mq.data || [];
  const lq = useRows<any>('clinic_forms', { select: 'patient_id,timepoint,date', filters: [['patient_id', 'eq', P?.id || '-'], ['kind', 'eq', 'labs']] }, !!P); const labs = lq.data || [];
  const loaded = !!P && mq.isSuccess && lq.isSuccess && !mq.isFetching;
  const svcName = (id?: string | null) => ref.services.find(s => s.id === id)?.name || 'surgery';
  const st0 = useMemo(() => P && loaded ? patientStatus(P, mine, labs, svcName) : null, [P, mine, labs, loaded]);
  const desk = myDesk(me); const pdesk: Desk | null = P && loaded ? deskOfPatient(P as any, mine) : null;
  const st = useMemo(() => { if (!st0 || !P) return st0; if ((P as any).track !== 'capsule') return st0;
    const has = (k: VisitKind, d = true) => mine.some(a => kindOf(a) === k && (d ? a.status === 'Done' : a.status !== 'Cancelled'));
    const sg: VisitKind = !has('cap_new') ? 'cap_new' : !has('cap_take') ? 'cap_take' : 'cap_fu';
    return { ...st0, key: 'pre' as const, label: sg === 'cap_new' ? 'Capsule · new' : sg === 'cap_take' ? 'Capsule · ready to take it' : 'Capsule taken', suggest: sg, why: sg === 'cap_new' ? 'First capsule visit: labs and medicines' : sg === 'cap_take' ? 'Labs and medicines done: book the day to take the capsule' : 'Capsule follow-up' }; }, [st0, P, mine]);
  const prog = useProgressCtx(P?.id || '-'); const pr = P && loaded ? prog(P) : null;
  const planFu = pr && pr.next && pr.next.key.startsWith('fu') ? pr.next : null;
  const nextB = mine.filter(a => a.date >= today() && ACT.includes(a.status)).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))[0];
  const lastV = mine.filter(a => a.date < today() && a.status === 'Done').sort((a, b) => b.date.localeCompare(a.date))[0];

  // open a patient from ?patient=
  useEffect(() => { const id = sp.get('patient'); if (id) pick({ kind: 'patient', id, name: '', phone: '', sub: '' }); }, []);
  const wantKind = sp.get('kind') as VisitKind | null;
  async function pick(p: Person | null) {
    setPerson(p); setP(null); setKind(null); setDate(''); setHour(null); setNewQ(null);
    if (!p) return;
    if (p.kind === 'lead') { setNewQ(p.name + '|' + p.phone + '|' + p.id); return; }
    const [row] = await fetchRows<Patient>('patients', { filters: [['id', 'eq', p.id]] }); if (row) { setP(row); setPerson({ ...p, name: row.name, phone: row.phone }); }
  }
  useEffect(() => { if (st && !kind) setKind(wantKind && wantKind in VISITS ? wantKind : st.suggest); }, [st]);
  // the branch: the patient's last branch, else the first that works this kind of visit
  const kDay = kind ? VISITS[kind].day : 'clinic';
  const branches = ref.branches.filter(b => b.active && daysFor(days, kDay, b.id).length);
  useEffect(() => { if (!kind) return; const last = [...mine].reverse().find(a => a.branch_id && branches.some(b => b.id === a.branch_id))?.branch_id; const b = branches.find(x => x.id === branch) ? branch : last || branches[0]?.id || ''; setBranch(b); setDate(''); setHour(null); }, [kind, days.length, ref.branches.length]);

  const fromD = planFu?.date && kind && !CAPSULE_KINDS.includes(kind) && kind !== 'new' && kind !== 'preop' && daysBetween(today(), planFu.date) > 7 ? addDays(planFu.date, -7) : today();
  const dates = branch && kind ? nextDates(days, kDay, branch, fromD, 12) : [];
  const usedIn = (dt: string, h?: number) => future.filter(a => a.date === dt && (a.branch_id === branch || !a.branch_id) && sameGroup(a, kDay) && (h == null || hourOf(a.time) === h)).length;
  const dayRow = dates.find(x => x.date === date)?.d;
  const freeOf = (dt: string, d: ClinicDay) => hours(d).length * d.per_hour - usedIn(dt);
  useEffect(() => { if (!date && dates.length) { const f = dates.find(x => freeOf(x.date, x.d) > 0); if (f) setDate(f.date); } }, [dates.length, branch, kind]);

  const book = async () => {
    if (!P || !kind || !date || hour == null) return toast('Choose the visit, day and hour', 'err');
    const d = dayRow!; if (usedIn(date, hour) >= d.per_hour) return toast('This hour is full, choose another', 'err');
    setBusy(true);
    try {
      const v = VISITS[kind];
      const doc = ref.doctors.find(x => /ahmed/i.test(x.name) && x.active) || ref.doctors.find(x => x.active);
      const svc = ref.services.find(s => s.active && (kind === 'new' || kind === 'cap_new' ? /^consult/i.test(s.name) : kind === 'cap_take' ? /capsule/i.test(s.name) : /^follow-up visit/i.test(s.name)));
      const taken = future.filter(a => a.date === date && hourOf(a.time) === hour && (a.branch_id === branch || !a.branch_id) && sameGroup(a, kDay)).length;
      const time = `${String(hour).padStart(2, '0')}:${String(Math.min(59, Math.floor(taken * 60 / d.per_hour))).padStart(2, '0')}`;
      const A = await insert<Appointment>('appointments', { id: newId('A'), date, time, doctor_id: doc?.id || null, spec: svc?.spec || null, patient_id: P.id, lead_id: P.lead_id || null, name: P.name, phone: P.phone, status: 'Booked', type: v.type, room_id: null, package_id: null, branch_id: branch, service_id: svc?.id || null, visit_kind: kind });
      await insert('appointment_events', { appointment_id: A.id, text: `Booked · ${v.short}${note ? ' · ' + note : ''}`, by_name: me?.name });
      const bn = ref.branches.find(b => b.id === branch)?.name || '';
      if (wa) {
        await insert('wa_log', { to_name: P.name, template: 'Booking confirmation', status: 'Queued' });
        const msg = `أهلاً ${P.name.split(' ')[0]}، تم تأكيد ميعادك في عيادة د. أحمد المصري\n${v.short}\nيوم ${fdate(date)} الساعة ${h12(hour)}\nفرع ${bn}\nبرجاء الحضور في الميعاد${kind === 'new' || kind === 'cap_new' || kind === 'postop_labs' ? ' وصائم 8 ساعات للتحاليل' : ''}.`;
        window.open(`https://wa.me/${waNumber(P.phone)}?text=${encodeURIComponent(msg)}`, '_blank');
      }
      log('Booked ' + v.short, `${P.name} · ${date} ${h12(hour)}`); inv('appointments', 'appointment_events');
      toast(`${P.name} booked · ${v.short} · ${fdate(date)} ${h12(hour)} · ${bn}`);
      openCreated({ kind: 'appt', id: A.id });
      setPerson(null); setP(null); setKind(null); setDate(''); setHour(null); setNote('');
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  };

  const R = kind ? VISITS[kind].route : [];
  return <div className="bk">
    <div className="bk-main">
      {/* 1. who */}
      <section className="bk-s"><h2 className="bk-h"><span>1</span>Who is the patient?</h2>
        {newQ == null && <PersonPicker value={person} onChange={pick} onNew={q => { setPerson(null); setNewQ(q); }} />}
        {newQ != null && <QuickIntake desk={desk} init={newQ} onCancel={() => { setNewQ(null); setPerson(null); }} onCreated={p => { setNewQ(null); setPerson({ kind: 'patient', id: p.id, name: p.name, phone: p.phone, sub: '' }); setP(p); }} />}
        {P && st && <div className={'bk-pt k-' + st.key}>
          <table className="bk-facts"><tbody>
            <tr><th>Status</th><td><div className="row" style={{ justifyContent: 'space-between', gap: 8 }}><span className={'bk-st k-' + st.key}>{st.label}</span><button className="lnk small" onClick={() => nav('/patients/' + P.id)}>Open file →</button></div></td></tr>
            {st.opDate && <tr><th>Surgery</th><td>{st.opName} · {fdateY(st.opDate)}</td></tr>}
            {st.due && <tr className={st.due.state === 'late' || st.due.state === 'due' ? 'bk-warn' : ''}><th>Labs</th><td>{st.due.label} labs {st.due.state === 'late' ? 'overdue since' : st.due.state === 'due' ? 'due since' : 'due on'} {fdateY(st.due.date)}{st.due.booked && ` · booked ${fdate(st.due.booked.date)}`}</td></tr>}
            <tr><th>Last visit</th><td>{lastV ? `${fdateY(lastV.date)} · ${lastV.type}` : 'None yet'}</td></tr>
            <tr className={nextB ? 'bk-warn' : ''}><th>Next booking</th><td>{nextB ? `${fdate(nextB.date)} ${hm(nextB.time)} · ${nextB.type} (already booked)` : 'None'}</td></tr>
          </tbody></table></div>}
      </section>

      {/* 2. visit */}
      {P && st && <section className="bk-s"><h2 className="bk-h"><span>2</span>What visit?</h2>
        {desk && pdesk && pdesk !== desk && <div className="bk-other"><Icon n="info" s={14} />This patient is followed by the <b>{DESKS[pdesk].label}</b> team.</div>}
        {planFu && <div className={'bk-plan ' + (['due', 'late'].includes(planFu.state) ? 'bad' : '')}><Icon n="calendar" s={14} />Next follow-up in the plan: <b>{planFu.label}</b> · {fdateY(planFu.date)}{planFu.note ? ' · ' + planFu.note : ''}</div>}
        <div className="bk-groups">{([['Consultation', ['new']], ['Follow-up', ['preop', 'postop', 'postop_labs', 'nutrition']], ['Capsule', ['cap_new', 'cap_take', 'cap_fu']]] as [string, VisitKind[]][]).map(([g, ks]) => [g, ks.filter(k => !desk || (DESKS[desk].kinds as string[]).includes(k))] as [string, VisitKind[]]).filter(([, ks]) => ks.length).map(([g, ks]) => <div key={g} className="bk-grp"><h4>{g}</h4><div className="bk-kinds">{ks.map(k => { const v = VISITS[k]; return <button key={k} className={'bk-k tone-' + v.tone + (kind === k ? ' on' : '')} onClick={() => { setKind(k); setDate(''); setHour(null); }}>
          {st.suggest === k && <em>Suggested</em>}<b>{v.short}</b><span>{v.route.map(s => ST_INFO[s].label).join(' → ')}</span></button>; })}</div></div>)}
          {(!desk || DESKS[desk].surgery) && <div className="bk-grp"><h4>Surgery</h4><div className="bk-kinds"><button className="bk-k tone-red" onClick={() => setSurg(true)}><b>Book a surgery</b><span>Doctor, hospital and date</span></button></div></div>}</div>
        {kind && <p className="bk-why"><Icon n="info" s={14} />{st.suggest === kind ? st.why + '. ' : ''}{VISITS[kind].hint}.</p>}
      </section>}

      {/* 3. branch and day */}
      {P && kind && <section className="bk-s"><h2 className="bk-h"><span>3</span>Branch and day</h2>
        {!branches.length ? <div className="empty small">No clinic days are set for {VISITS[kind].short}. Add them in Clinic settings › Clinic days.</div> : <>
          <div className="perseg bk-br">{branches.map(b => <button key={b.id} className={branch === b.id ? 'on' : ''} onClick={() => { setBranch(b.id); setDate(''); setHour(null); }}>{b.name}<small>{daysFor(days, kDay, b.id).map(d => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.weekday]).join(', ')}</small></button>)}</div>
          <div className="bk-days">{dates.map(({ date: dt, d }) => { const fr = freeOf(dt, d); return <button key={dt} disabled={fr <= 0} className={(date === dt ? 'on ' : '') + (fr <= 0 ? 'full' : fr < 8 ? 'few' : '')} onClick={() => { setDate(dt); setHour(null); }}><b>{fdate(dt)}</b><span>{fr <= 0 ? 'Full' : `${fr} free`}</span></button>; })}</div></>}
      </section>}

      {/* 4. hour */}
      {P && kind && date && dayRow && <section className="bk-s"><h2 className="bk-h"><span>4</span>Hour <small className="muted">· up to {dayRow.per_hour} patients an hour. Whoever comes late goes in after the ones already waiting.</small></h2>
        <table className="bk-hours"><thead><tr><th>Hour</th><th>Booked</th><th style={{ width: '40%' }} /><th className="num">Free</th><th /></tr></thead><tbody>
          {hours(dayRow).map(h => { const u = usedIn(date, h); const fr = dayRow.per_hour - u; const past = date === today() && h < new Date().getHours(); return <tr key={h} className={(hour === h ? 'sel ' : '') + (fr <= 0 || past ? 'off' : '')} onClick={() => fr > 0 && !past && setHour(h)}>
            <td><b>{h12(h)} – {h12(h + 1)}</b></td><td>{u} / {dayRow.per_hour}</td><td><div className="bk-bar"><span style={{ width: `${Math.min(100, u / dayRow.per_hour * 100)}%` }} className={fr <= 0 ? 'full' : fr <= 2 ? 'few' : ''} /></div></td>
            <td className="num"><b>{past ? '—' : fr <= 0 ? 'Full' : fr}</b></td><td style={{ textAlign: 'right' }}>{fr > 0 && !past && <button className={'btn sm ' + (hour === h ? 'pri' : '')}>{hour === h ? <><Icon n="check" s={13} />Chosen</> : 'Choose'}</button>}</td></tr>; })}
        </tbody></table>
      </section>}
    </div>

    {/* summary */}
    <aside className="bk-sum card">
      <h3>Booking</h3>
      <table className="bk-facts"><tbody>
        <tr><th>Patient</th><td>{P ? P.name : <span className="muted">—</span>}</td></tr>
        <tr><th>Visit</th><td>{kind ? VISITS[kind].short : <span className="muted">—</span>}</td></tr>
        <tr><th>Route</th><td>{R.length ? R.map(s => ST_INFO[s].label).join(' → ') : <span className="muted">—</span>}</td></tr>
        <tr><th>Branch</th><td>{ref.branches.find(b => b.id === branch)?.name || <span className="muted">—</span>}</td></tr>
        <tr><th>Day</th><td>{date ? fdateY(date) : <span className="muted">—</span>}</td></tr>
        <tr><th>Hour</th><td>{hour != null ? `${h12(hour)} – ${h12(hour + 1)}` : <span className="muted">—</span>}</td></tr>
      </tbody></table>
      <Field label="Note (optional)"><input value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. Coming with her sister" /></Field>
      <label className="check"><input type="checkbox" checked={wa} onChange={e => setWa(e.target.checked)} /> Send the confirmation on WhatsApp</label>
      <button className="btn pri bk-go" disabled={busy || !P || !kind || !date || hour == null} onClick={book}><Icon n="check" />Confirm booking</button>
    </aside>
    {surg && P && <SurgeryModal patientId={P.id} onClose={() => setSurg(false)} />}
  </div>;
}

/** The short intake form (استمارة تعارف) to open a file while booking. */
function QuickIntake({ init, desk, onCancel, onCreated }: { init: string; desk: Desk | null; onCancel: () => void; onCreated: (p: Patient) => void }) {
  const { ref, me, toast, log } = useApp(); const inv = useInvalidate();
  const [nm, ph0, leadId] = init.includes('|') ? init.split('|') : [/^[\d+ ]{6,}$/.test(init) ? '' : init, /^[\d+ ]{6,}$/.test(init) ? init : '', ''];
  const [f, setF] = useState<any>({ name: nm, cc: '+20', phone: ph0, gender: 'Female', age: '', job: '', email: '', source: '', prevOps: '', ops: '', chronicYN: '', chronic: '' });
  const [busy, setBusy] = useState(false); const s = (k: string) => (e: any) => setF({ ...f, [k]: e.target.value });
  const [comes, setComes] = useState<Desk>(desk || 'consult'); const [op, setOp] = useState({ sid: '', date: '' });
  const surgs = ref.services.filter(x => x.active && x.type === 'Surgery' && !/capsule/i.test(x.name));
  const save = async () => {
    if (!f.name.trim()) return toast('Write the name', 'err');
    const phone = normPhone(f.cc, f.phone); if (!phone) return toast('Enter a valid mobile', 'err');
    if (!f.source) return toast('Where did they hear about us?', 'err');
    if (comes === 'followup' && (!op.sid || !op.date)) return toast('Which surgery and when?', 'err');
    setBusy(true);
    try {
      const { data: dup } = await supabase.from('patients').select('*').eq('phone', phone).maybeSingle();
      if (dup) { toast(`${dup.name} already has a file with this number`); onCreated(dup as Patient); return; }
      const { count } = await supabase.from('patients').select('id', { count: 'exact', head: true });
      const fileNo = `${today().slice(0, 4)}-${String((count || 0) + 1001).slice(-4)}`;
      const doc = ref.doctors.find(x => /ahmed/i.test(x.name) && x.active) || ref.doctors.find(x => x.active);
      const dob = f.age ? `${new Date().getFullYear() - +f.age}-01-01` : null;
      const intake = { age: f.age, job: f.job, email: f.email, heard: [f.source], prevOps: f.prevOps, ops: f.ops ? [[f.ops, '']] : [], chronicYN: f.chronicYN, chronic: f.chronic };
      const p = await insert<Patient>('patients', { id: newId('P'), file_no: fileNo, name: f.name.trim(), phone, gender: f.gender, dob, source: f.source, doctor_id: doc?.id || null, stage: comes === 'followup' ? 'Post-op' : 'Consultation', track: comes === 'capsule' ? 'capsule' : 'surgery', lead_id: leadId || null, medical: { chronic: f.chronicYN === 'Yes' ? f.chronic : 'None', allergies: 'None' }, intake, questionnaire: {} });
      await insert('clinic_forms', { id: newId('CF'), patient_id: p.id, kind: 'intake', date: today(), data: intake, by_name: me?.name, staff_id: me?.id || null }).catch(() => {});
      if (comes === 'followup') { const sv = surgs.find(x => x.id === op.sid); const A = await insert<Appointment>('appointments', { id: newId('A'), date: op.date, time: '09:00', doctor_id: doc?.id || null, spec: sv?.spec || null, patient_id: p.id, name: p.name, phone: p.phone, status: 'Done', type: 'Surgery', room_id: null, package_id: null, service_id: op.sid }); await insert('appointment_events', { appointment_id: A.id, text: 'Surgery done before the file was opened', by_name: me?.name }); }
      if (leadId) { await update('leads', leadId, { patient_id: p.id, status: 'Booked' }); await insert('lead_events', { lead_id: leadId, type: 'status', text: `Patient file ${fileNo} opened`, by_name: me?.name }); }
      log('Created patient file', `${p.name} · ${fileNo}`); inv('patients', 'leads'); toast(`File ${fileNo} opened for ${p.name}`); onCreated(p);
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  };
  return <div className="bk-new">
    <div className="bk-new-h"><b>New patient file</b><span className="muted small">The intake form (استمارة تعارف). The rest is filled at the clinic.</span></div>
    <div className="bk-comes"><span>Comes for</span><div className="perseg">{(desk ? [desk] : ['consult', 'capsule', 'followup'] as Desk[]).map(k => <button key={k} type="button" className={comes === k ? 'on' : ''} onClick={() => setComes(k)}>{k === 'consult' ? 'Surgery consultation' : k === 'capsule' ? 'The capsule' : 'Follow-up after a surgery'}</button>)}</div></div>
    {comes === 'followup' && <div className="grid3" style={{ marginBottom: 6 }}><Field label="Surgery done *"><select value={op.sid} onChange={e => setOp({ ...op, sid: e.target.value })}><option value="">Choose…</option>{surgs.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field><Field label="Surgery date *"><input type="date" max={today()} value={op.date} onChange={e => setOp({ ...op, date: e.target.value })} /></Field></div>}
    <div className="grid3">
      <Field label="Full name *"><input value={f.name} onChange={s('name')} autoFocus /></Field>
      <Field label="Mobile *"><div className="pf-tel"><select value={f.cc} onChange={s('cc')} aria-label="Country code">{COUNTRIES.map(([c, n]) => <option key={c} value={c}>{c} {n}</option>)}</select><input value={f.phone} onChange={s('phone')} placeholder="01012345678" /></div></Field>
      <Field label="Gender"><div className="yn"><button type="button" className={f.gender === 'Female' ? 'on' : ''} onClick={() => setF({ ...f, gender: 'Female' })}>Female</button><button type="button" className={f.gender === 'Male' ? 'on' : ''} onClick={() => setF({ ...f, gender: 'Male' })}>Male</button></div></Field>
      <Field label="Age"><input type="number" value={f.age} onChange={s('age')} /></Field>
      <Field label="Job"><input value={f.job} onChange={s('job')} /></Field>
      <Field label="Email"><input type="email" value={f.email} onChange={s('email')} /></Field>
      <Field label="Heard about us from *"><select value={f.source} onChange={s('source')}><option value="">Choose…</option>{SOURCES.map(x => <option key={x}>{x}</option>)}</select></Field>
      <Field label="Operations before?"><div className="yn"><button type="button" className={f.prevOps === 'Yes' ? 'on y' : 'y'} onClick={() => setF({ ...f, prevOps: 'Yes' })}>Yes</button><button type="button" className={f.prevOps === 'No' ? 'on n' : 'n'} onClick={() => setF({ ...f, prevOps: 'No', ops: '' })}>No</button></div></Field>
      <Field label="Chronic diseases?"><div className="yn"><button type="button" className={f.chronicYN === 'Yes' ? 'on y' : 'y'} onClick={() => setF({ ...f, chronicYN: 'Yes' })}>Yes</button><button type="button" className={f.chronicYN === 'No' ? 'on n' : 'n'} onClick={() => setF({ ...f, chronicYN: 'No', chronic: '' })}>No</button></div></Field>
      {f.prevOps === 'Yes' && <Field label="Which operations"><input value={f.ops} onChange={s('ops')} placeholder="e.g. C-section 2019" /></Field>}
      {f.chronicYN === 'Yes' && <Field label="Diseases and medicines"><input value={f.chronic} onChange={s('chronic')} placeholder="e.g. Diabetes on Metformin" /></Field>}
    </div>
    <div className="row" style={{ gap: 8, justifyContent: 'flex-end' }}><button className="btn" onClick={onCancel}>Cancel</button><button className="btn pri" disabled={busy} onClick={save}><Icon n="check" />Open the file</button></div>
  </div>;
}
