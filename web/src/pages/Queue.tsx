import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useApp } from '../lib/app';
import { insert, insertMany, newId, update, useInvalidate, useRows } from '../lib/db';
import { docHours, kindOfType, labFlag, qKind, type Kind } from '../lib/clinic';
import { addDays, age, bmi, daysBetween, fdate, fromMin, hm, nowMin, toMin, today } from '../lib/format';
import { lineChart } from '../lib/charts';
import { chargeVisit } from '../lib/ledger';
import { ApptPill, Avatar, Field, Icon, Modal } from '../components/ui';
import { AddServiceModal } from '../components/modals';
import { RxModal } from './PatientFile';
import { DayPick } from '../components/DayPick';
import { DrRequestModal, DrRequests } from '../components/clinic2';
import { SHOW_SESSIONS } from '../lib/visits';
import { DoctorSummary, NotesForMe, TeamNote } from '../components/drview';
import { AssignDietModal, DietSheetModal, canEditDiet } from '../components/diet';
import { RouteChips } from '../components/journey';
import { stepsOf, stepTo, whereIs, type Step } from '../lib/journey';
import { PLink } from '../components/clinic2';
import type { Appointment, Patient } from '../lib/types';

const minsSince = (t?: string | null) => t ? Math.max(0, Math.round((Date.now() - Date.parse(t)) / 6e4)) : 0;
const tmr = (m: number) => m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + (m % 60) + ' min';
let QK: Kind = 'appt';

export default function Queue() {
  const { me, role, ref, doc, room, money, clinicalWrite, cap, toast, log } = useApp(); const inv = useInvalidate(); const nav = useNavigate();
  const own = cap('own.only') && !!me?.doctor_id;
  const [dId, setDId] = useState(me?.doctor_id || ref.doctors[0]?.id || ''); const [k, setKS] = useState<Kind>(QK); const setK = (x: Kind) => { QK = x; setKS(x); setSel(null); };
  const [sel, setSel] = useState<string | null>(null); const [modal, setModal] = useState<'' | 'delay' | 'finish'>('');
  const D = doc(dId); const [T, setT] = useState(today());
  const { data: appts = [] } = useRows<Appointment>('appointments', { filters: [['date', 'eq', T], ['doctor_id', 'eq', dId]], order: [['time']] });
  const { data: evs = [] } = useRows<any>('appointment_events', { filters: [['t', 'gte', addDays(T, -1) + 'T18:00:00'], ['t', 'lte', addDays(T, 1) + 'T06:00:00']] });
  const { data: vsteps = [] } = useRows<Step>('visit_steps', { filters: [['date', 'eq', T]] });
  const { data: delays = [] } = useRows<any>('doctor_delays', { filters: [['date', 'eq', T], ['doctor_id', 'eq', dId]] });
  const { data: pats = [] } = useRows<any>('patients', { select: 'id,medical', filters: [['id', 'in', [...new Set(appts.map(a => a.patient_id).filter(Boolean))]]] }, appts.length > 0);
  const { data: firsts = [] } = useRows<any>('appointments', { select: 'patient_id,date', filters: [['status', 'eq', 'Done'], ['date', 'lt', T]] });
  const evAt = (a: Appointment, re: RegExp) => evs.filter((e: any) => e.appointment_id === a.id && re.test(e.text)).map((e: any) => e.t).sort().pop();
  const all0 = appts.filter(a => !['Rescheduled', 'Cancelled'].includes(a.status));
  const all = all0.filter(a => qKind(a) === k);
  const now = all.filter(a => a.status === 'With doctor'), wait = all.filter(a => a.status === 'Arrived'), later = all.filter(a => ['Booked', 'Confirmed'].includes(a.status)), done = all.filter(a => ['Done', 'No-show'].includes(a.status));
  const durs = all.filter(a => a.status === 'Done').map(a => { const s = evAt(a, /Sent in/), f = evAt(a, /Visit finished|Completed visit/); return s && f ? (Date.parse(f) - Date.parse(s)) / 6e4 : null; }).filter((x): x is number => x != null && x > 0);
  const avgD = durs.length ? Math.round(durs.reduce((s, x) => s + x, 0) / durs.length) : 15; const dl = delays[0]?.minutes || 0;
  const finish = fromMin(Math.min(23 * 60 + 59, Math.max(later.length ? toMin(later[later.length - 1].time) + avgD : 0, nowMin() + (wait.length + now.length + later.length) * avgD) + dl));
  const cur = (sel && all.find(a => a.id === sel)) || now[0] || wait[0] || later[0] || null;
  const isFirst = (a: Appointment) => !a.patient_id || !firsts.some((x: any) => x.patient_id === a.patient_id);
  const allergy = (a: Appointment) => { const m = pats.find((p: any) => p.id === a.patient_id)?.medical; return m?.allergies && !/^none$/i.test(m.allergies) ? m.allergies : ''; };
  const h = docHours(D, T, k);
  async function setStatus(a: Appointment, status: string, text: string) { try { if (['With doctor', 'Done'].includes(status)) chargeVisit(a, ref); await update('appointments', a.id, { status, ...(status === 'With doctor' && !a.room_id ? { room_id: ref.rooms.find(r => r.doctor_id === dId && r.type === 'Consultation')?.id || null } : {}) }); await insert('appointment_events', { appointment_id: a.id, text, by_name: me?.name }); if (status === 'With doctor') await stepTo(a, 'doctor', 'In', me?.name); log(text, a.name); inv('appointments', 'appointment_events', 'visit_steps'); } catch (e: any) { toast(e.message, 'err'); } }
  const callNext = async () => { const w = wait[0]; if (!w) return toast('No one is waiting', 'err'); await setStatus(w, 'With doctor', 'Sent in to the doctor'); setSel(w.id); toast(`Calling ${w.name} · reception screen updated`); };
  const item = (a: Appointment, kind: string) => { const w = minsSince(evAt(a, /Checked in/));
    const loc = whereIs(stepsOf(vsteps, a.id));
    const sub = kind === 'wait' ? (loc.step && loc.step.station !== 'doctor' ? <span className="tvio">{loc.text}</span> : <span className={w > 20 ? 'tbad' : ''}>waiting {tmr(w)}</span>) : kind === 'now' ? <>in room {tmr(minsSince(evAt(a, /Sent in/)))}</> : kind === 'later' ? (toMin(a.time) < nowMin() ? <span className="tbad">not arrived</span> : <>in {tmr(toMin(a.time) - nowMin())}</>) : a.status === 'No-show' ? 'no-show' : 'done';
    return <button key={a.id} className={'ql ' + (cur?.id === a.id ? 'on ' : '') + 'k-' + kind} onClick={() => setSel(a.id)}><b className="num">{hm(a.time)}</b><div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}><div className="ql-n">{a.name}{isFirst(a) && <> <i className="dotv" title="First visit" /></>}{allergy(a) && <> <i className="dotr" title="Allergy" /></>}</div><div className="small ell">{a.type}{a.spec ? ' · ' + (ref.specs.find(s => s.id === a.spec)?.name || '') : ''}</div><div className="small muted ell">{room(a.room_id)?.name ? room(a.room_id)!.name + ' · ' : ''}{sub}</div></div></button>; };
  const grp = (t: string, list: Appointment[], kind: string, emp: string) => <div className="qg"><div className="qg-h">{t}<span>{list.length}</span></div>{list.map(a => item(a, kind))}{!list.length && <div className="qg-e">{emp}</div>}</div>;
  return <div>
    <NotesForMe />
    <div className="qtop card">
      <div className="row" style={{ gap: 12, flex: 1, minWidth: 0 }}><Avatar name={D.name} size={40} /><div><b style={{ fontSize: 16 }}>{D.name}</b><div className="small muted">{fdate(T)} · {h ? `${fromMin(Math.round(h[0] * 60))}–${fromMin(Math.round(h[1] * 60))}` : 'Day off'}{dl > 0 && <> · <span className="tbad">{dl} min late</span></>}</div></div>
        {!own && <select style={{ width: 'auto' }} value={dId} onChange={e => { setDId(e.target.value); setSel(null); }} aria-label="Doctor">{ref.doctors.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select>}<DayPick value={T} onChange={x => { setT(x); setSel(null); }} /></div>
      <div className="qstat"><div><b>{done.filter(a => a.status === 'Done').length}<small>/{all.length}</small></b><span>seen</span></div><div><b className={wait.length ? 'tw' : ''}>{wait.length}</b><span>waiting</span></div><div><b>{later.length}</b><span>to come</span></div><div><b>{avgD}<small>m</small></b><span>avg visit</span></div><div><b>{finish}</b><span>finish</span></div></div>
      <div className="row" style={{ gap: 8 }}><button className="btn" onClick={() => setModal('delay')}><Icon n="clock" />Running late</button><button className="btn pri" disabled={!wait.length} onClick={callNext}><Icon n="arrow" />Call next{wait.length ? ' · ' + wait[0].name.split(' ')[0] : ''}</button></div>
    </div>
    <div className="qkind">{([['appt', 'Appointments', 'calendar'], ['session', 'Sessions', 'sessions'], ['surgery', 'Surgeries', 'surgeries']] as [Kind, string, string][]).filter(x => SHOW_SESSIONS || x[0] !== 'session').map(([kk, n, icn]) => <button key={kk} className={k === kk ? 'on' : ''} onClick={() => setK(kk)}><Icon n={icn} s={16} /><b>{n}</b><span>{all0.filter(a => qKind(a) === kk && !['Done', 'No-show'].includes(a.status)).length} left · {all0.filter(a => qKind(a) === kk).length} today</span></button>)}</div>
    <div className="qlay">
      <aside className="card qside">{grp('With you', now, 'now', 'Room is free')}{grp('Waiting', wait, 'wait', 'No one waiting')}{grp('Later today', later, 'later', 'No more appointments')}{grp('Finished', done, 'done', 'None yet')}</aside>
      <section style={{ minWidth: 0 }}>{cur ? <Snapshot a={cur} steps={stepsOf(vsteps, cur.id)} evAt={evAt} isFirst={isFirst(cur)} onCallIn={() => setStatus(cur, 'With doctor', 'Sent in to the doctor')} onFinish={() => setModal('finish')} canEdit={clinicalWrite} canRx={cap('rx.write')} money={money} nav={nav} /> : <div className="card empty"><Icon n="reception" s={30} /><h2 style={{ marginTop: 8 }}>No patients today</h2></div>}
        {!now.length && wait.length > 0 && (!cur || cur.status !== 'Arrived') && <div className="banner" style={{ marginTop: 12 }}><Icon n="arrow" s={18} /><div>Your room is free and <b>{wait.length}</b> patient{wait.length > 1 ? 's are' : ' is'} waiting. <a href="#" onClick={e => { e.preventDefault(); callNext(); }}>Call {wait[0].name} in</a></div></div>}</section>
    </div>
    {modal === 'delay' && <DelayModal dId={dId} current={dl} affected={appts.filter(a => ['Arrived', 'Booked', 'Confirmed'].includes(a.status))} onClose={() => setModal('')} />}
    {modal === 'finish' && cur && <FinishVisit a={cur} onClose={() => setModal('')} />}
    <span hidden>{role}</span>
  </div>;
}

function Snapshot({ a, steps, evAt, isFirst, onCallIn, onFinish, canEdit, canRx, money, nav }: { a: Appointment; steps: Step[]; evAt: (a: Appointment, re: RegExp) => string | undefined; isFirst: boolean; onCallIn: () => void; onFinish: () => void; canEdit: boolean; canRx: boolean; money: boolean; nav: (p: string) => void }) {
  const { ref, room, clinical, role } = useApp(); const [rx, setRx] = useState(false); const [rq, setRq] = useState(false); const [dt, setDt] = useState(''); const T = today();
  const { data: diets = [] } = useRows<any>('patient_diets', { filters: [['patient_id', 'eq', a.patient_id || '_'], ['status', 'eq', 'Active']] }, !!a.patient_id); const diet = diets[0];

  const pid = a.patient_id || '';
  const { data: P } = useRows<Patient>('patients', { filters: [['id', 'eq', pid]] }, !!pid);
  const p = P?.[0];
  const { data: ib = [] } = useRows<any>('inbody', { select: 'date,weight', filters: [['patient_id', 'eq', pid]], order: [['date']] }, !!pid);
  const { data: labs = [] } = useRows<any>('lab_results', { filters: [['patient_id', 'eq', pid]], order: [['date', false]] }, !!pid && clinical);
  const { data: rxs = [] } = useRows<any>('prescriptions', { filters: [['patient_id', 'eq', pid], ['status', 'eq', 'Active']] }, !!pid && clinical);
  const { data: notes = [] } = useRows<any>('doctor_notes', { filters: [['patient_id', 'eq', pid]], order: [['t', false]], limit: 3 }, !!pid && clinical);
  const { data: pre = [] } = useRows<any>('preop_assessments', { select: 'id,date,signed_by', filters: [['patient_id', 'eq', pid]] }, !!pid && clinical);
  const { data: pkgs = [] } = useRows<any>('packages', { filters: [['patient_id', 'eq', pid]] }, !!pid);
  const { data: pa = [] } = useRows<any>('appointments', { select: 'id,date,time,status,type,package_id', filters: [['patient_id', 'eq', pid]] }, !!pid);
  const { data: lead } = useRows<any>('leads', { filters: [['id', 'eq', a.lead_id || '']] }, !pid && !!a.lead_id);
  const st = a.status;
  const timer = st === 'With doctor' ? <span className="tmr"><Icon n="clock" s={12} /> {tmr(minsSince(evAt(a, /Sent in/)))} in the room</span> : st === 'Arrived' ? <span className={'tmr ' + (minsSince(evAt(a, /Checked in/)) > 20 ? 'bad' : '')}><Icon n="clock" s={12} /> waiting {tmr(minsSince(evAt(a, /Checked in/)))}</span> : null;
  const head = <div className="qs-head"><Avatar name={a.name} size={58} /><div style={{ flex: 1, minWidth: 0 }}><div className="row" style={{ gap: 8, flexWrap: 'wrap' }}><h2 style={{ margin: 0 }}><PLink id={a.patient_id} name={a.name} /></h2><ApptPill s={st} />{timer}{isFirst && <span className="pill p-violet">First visit</span>}</div>
    <div className="muted small" style={{ marginTop: 4 }}>{p ? `${p.gender || ''}${p.dob ? ' · ' + age(p.dob) + ' years' : ''} · File ${p.file_no}` : 'No file yet · opens at check-in'} · {a.type} at {hm(a.time)}{room(a.room_id) ? ' · ' + room(a.room_id)!.name : ''}</div></div></div>;
  const acts = <div className="qs-acts">{st === 'Arrived' && <button className="btn pri" onClick={onCallIn}><Icon n="arrow" />Call in now</button>}
    {st === 'With doctor' && canEdit && <button className="btn pri" onClick={onFinish}><Icon n="check" />Finish visit</button>}
    {p && canRx && <button className="btn" onClick={() => setRx(true)}><Icon n="file" />Prescription</button>}{p && canEdit && <button className="btn" onClick={() => setRq(true)}><Icon n="flag" />Ask / note to team</button>}{p && canEditDiet(role) && <button className="btn" onClick={() => setDt(diet ? 'menu' : 'new')}><Icon n="pill" />Diet plan</button>}{p && <button className="btn" onClick={() => nav(`/patients/${p.id}`)}><Icon n="patients" />Full file</button>}</div>;
  if (!pid) { const L = lead?.[0]; return <div className="card qs">{head}{acts}<div className="qs-grid"><div className="qs-box"><h3>From the call center</h3>{L ? <dl className="kv"><dt>Came from</dt><dd>{L.source} · {L.campaign || '—'}</dd><dt>Goal</dt><dd>{L.form?.goal || '—'}</dd><dt>Weight</dt><dd>{L.form?.weight || '—'}</dd><dt>City</dt><dd>{L.form?.city || '—'}</dd></dl> : <div className="small muted">Walk-in, no lead record</div>}</div>
    <div className="qs-box"><h3>Before you start</h3><ul className="qs-list"><li>Intake form and questionnaire are filled at check-in</li><li>InBody is taken before the consultation</li><li>Use Finish visit to add the surgery or a plan</li></ul></div></div></div>; }
  if (!p) return <div className="card qs">{head}<div className="empty small">Loading…</div></div>;
  const svcName = (id: string) => ref.services.find(s => s.id === id)?.name || 'Service';
  const surgPk = pkgs.filter((x: any) => x.type === 'Surgery').map((x: any) => ({ x, a: pa.find((y: any) => y.package_id === x.id && y.status === 'Done') })).filter((o: any) => o.a).sort((m: any, n: any) => n.a.date.localeCompare(m.a.date))[0];
  const op = surgPk ? { name: svcName(surgPk.x.service_id), date: surgPk.a.date as string } : null;
  const w = ib.filter((x: any) => x.weight); const last = w[w.length - 1]; const first = op && w.length ? (w.filter((x: any) => x.date <= op.date).pop() || w[0]) : w[0];
  const m: any = p.medical || {}; const ideal = 25 * Math.pow((+m.height || 165) / 100, 2);
  const ewl = op && first && last && +first.weight > ideal ? Math.round((+first.weight - +last.weight) / (+first.weight - ideal) * 100) : null;
  const al = m.allergies && !/^none$/i.test(m.allergies) ? m.allergies : ''; const it: any = p.intake || {};
  const lines = rxs.flatMap((r: any) => r.lines || []);
  const lr = labs[0]; const bad = lr ? Object.entries(lr.values || {}).filter(([k, v]: any) => { const t = ref.labTests.find(x => x.id === k); return t && v !== '' && ['H', 'L'].includes(labFlag(t, +v, p.gender)); }) : [];
  const pkStat = (x: any) => { const ap = pa.filter((y: any) => y.package_id === x.id); const d = ap.filter((y: any) => y.status === 'Done').length, b = ap.filter((y: any) => ['Booked', 'Confirmed', 'Arrived', 'With doctor'].includes(y.status)).length; return { done: d, booked: b, left: Math.max(0, (x.session_count || 1) - d - b) }; };
  const pss = pkgs.filter((x: any) => x.status !== 'Cancelled');
  const nv = pa.filter((x: any) => (x.date + x.time) > (a.date + a.time) && ['Booked', 'Confirmed'].includes(x.status)).sort((x: any, y: any) => (x.date + x.time).localeCompare(y.date + y.time))[0];
  const pre0 = [...pre].sort((x: any, y: any) => y.date.localeCompare(x.date))[0];
  const flags: [string, string][] = []; if (al) flags.push(['bad', 'Allergy: ' + al]); if (bad.length) flags.push(['bad', bad.length + ' abnormal lab' + (bad.length > 1 ? 's' : '')]);
  if (pss.some((x: any) => x.type === 'Surgery' && pkStat(x).booked) && !pre0) flags.push(['bad', 'Pre-op assessment missing']); if (pre0 && !pre0.signed_by) flags.push(['warn', 'Pre-op not signed']);
  const stage = op ? 'Day ' + daysBetween(op.date, T) : pss.some((x: any) => x.type === 'Surgery') ? 'Surgery booked' : 'Consultation';
  return <div className="card qs">{head}{steps.length > 0 && <div style={{ margin: '0 0 10px' }}><RouteChips steps={steps} /></div>}{flags.length > 0 && <div className="qs-flags">{flags.map(([c, t]) => <span key={t} className={'pill p-' + c}><Icon n="flag" s={12} /> {t}</span>)}</div>}{acts}
    <div className="qs-nums"><div><span>Weight</span><b>{last ? (+last.weight).toFixed(1) : '—'}<small> kg</small></b><em>{last && first && +first.weight > +last.weight ? `−${(+first.weight - +last.weight).toFixed(1)} kg ${op ? 'since surgery' : 'since first visit'}` : ' '}</em></div>
      <div><span>BMI</span><b>{last ? bmi(+last.weight, m.height) ?? '—' : '—'}</b><em>{m.height ? m.height + ' cm' : 'height missing'}</em></div>
      <div><span>Excess weight lost</span><b>{ewl != null ? ewl + '%' : '—'}</b><em>{op ? 'target 50% at 6 m' : 'no surgery yet'}</em></div>
      <div><span>Stage</span><b className="sm">{stage}</b><em>{op ? op.name : ' '}</em></div></div>
    {clinical && <div className="qs-team"><div className="qs-qh"><h3>From the team</h3><span className="small muted">what the assistant, labs and nutrition wrote</span><button className="lnk" onClick={() => nav(`/patients/${p.id}`)}>Full patient file →</button></div><DoctorSummary P={p} apptId={a.id} steps={steps} /></div>}
    {canEdit && <div className="qs-team"><div className="qs-qh"><h3>Ask for something or leave a note</h3><span className="small muted">reception, the assistant, nutrition or the lab see it right away</span></div><TeamNote P={p} apptId={a.id} /></div>}
    {clinical ? <div className="qs-grid">
      <div className="qs-box"><h3>Medical background</h3><dl className="kv"><dt>Chronic</dt><dd>{(it.chronicYN === 'Yes' && it.chronic) || m.chronic || 'None'}</dd><dt>Previous surgery</dt><dd>{m.pastSurgeries || 'None'}</dd><dt>Allergies</dt><dd className={al ? 'tbad' : ''}>{al || 'None'}</dd><dt>Blood type</dt><dd>{m.blood || '—'}</dd></dl>
        <h3 style={{ marginTop: 14 }}>Current medications</h3>{lines.length ? <ul className="qs-list">{lines.map((l: any, i: number) => <li key={i}><b>{l.name}</b> · {l.freq}</li>)}</ul> : <div className="small muted">None</div>}
        <button className="lnk" style={{ marginTop: 8 }} onClick={() => nav(`/patients/${p.id}?tab=overview`)}>Full medical history →</button></div>
      <div className="qs-box"><h3>Weight progress</h3>{w.length > 1 ? <div className="chart" dangerouslySetInnerHTML={{ __html: lineChart(w.map((x: any) => ({ d: x.date, v: +x.weight })), { w: 360, h: 150, op: op?.date || null }) }} /> : <div className="small muted">Only one weight recorded so far.</div>}
        <h3 style={{ marginTop: 14 }}>Latest labs {lr && <span className="small muted" style={{ fontWeight: 400 }}>· {lr.timepoint || ''} · {fdate(lr.date)}</span>}</h3>
        {lr ? (bad.length ? <ul className="qs-list">{bad.map(([kk, v]: any) => { const t = ref.labTests.find(x => x.id === kk)!; const f = labFlag(t, +v, p.gender); return <li key={kk}>{t.name} <span className={'pill ' + (f === 'H' ? 'p-bad' : 'p-warn')}>{v} {f}</span></li>; })}</ul> : <div className="small" style={{ color: '#2f9a5b', fontWeight: 600 }}>All within range</div>) : <div className="small muted">No labs yet</div>}
        <button className="lnk" style={{ marginTop: 8 }} onClick={() => nav(`/patients/${p.id}?tab=results`)}>All results →</button></div>
      <div className="qs-box"><h3>Last visit</h3>{notes[0] ? <div className="qnote" style={{ margin: 0 }}><span>{fdate(notes[0].t)} · {notes[0].by_name}</span>{notes[0].text}</div> : <div className="small muted">No notes yet</div>}
        <h3 style={{ marginTop: 14 }}>Treatment</h3>{pss.length ? pss.map((x: any) => { const s = pkStat(x); return <div key={x.id} className="qs-pk"><b>{svcName(x.service_id)}</b><span>{s.done}/{x.session_count || 1} done{s.left ? ' · ' + s.left + ' left' : ''}</span></div>; }) : <div className="small muted">No sessions or surgery</div>}
        <h3 style={{ marginTop: 14 }}>Diet</h3>{diet ? <div className="qs-pk"><b>{diet.name}</b><span>since {fdate(diet.start_date)}{diet.plan?.calories ? ` · ${diet.plan.calories} kcal` : ''} · <button className="lnk" onClick={() => setDt('sheet')}>view</button></span></div> : <div className="small muted">No diet plan</div>}
        <h3 style={{ marginTop: 14 }}>Next appointment</h3>{nv ? <div className="small"><b>{fdate(nv.date)} · {hm(nv.time)}</b> · {nv.type}</div> : <div className="small muted">Not booked · reception books it at checkout</div>}</div>
    </div> : <div className="small muted" style={{ padding: 16 }}>Medical details are hidden for your role.</div>}
    <div style={{ marginTop: 12 }}><DrRequests pid={p.id} compact /></div>
    {rx && <RxModal P={p} onClose={() => setRx(false)} />}{rq && <Modal wide title={'Ask for something or leave a note · ' + p.name} onClose={() => setRq(false)}><TeamNote P={p} apptId={a.id} onSent={() => setRq(false)} /></Modal>}
    {dt === 'new' && <AssignDietModal P={p} onClose={() => setDt('')} />}{dt === 'edit' && diet && <AssignDietModal P={p} edit={diet} onClose={() => setDt('')} />}{dt === 'sheet' && diet && <DietSheetModal P={p} d={diet} onClose={() => setDt('')} />}
    {dt === 'menu' && diet && <Modal title={'Diet plan · ' + p.name} onClose={() => setDt('')}><p style={{ marginTop: 0 }}>{p.name.split(' ')[0]} is on <b>{diet.name}</b> since {fdate(diet.start_date)}.</p><div className="bk-choose">
      <button onClick={() => setDt('edit')}><Icon n="note" s={20} /><b>Edit this plan</b><span>Change meals, calories or rules for this patient</span></button>
      <button onClick={() => setDt('new')}><Icon n="plus" s={20} /><b>Start the next diet</b><span>From a ready template; the current one ends</span></button>
      <button onClick={() => setDt('sheet')}><Icon n="file" s={20} /><b>Print / WhatsApp</b><span>The diet sheet for the patient</span></button></div></Modal>}
    <span hidden>{String(money)}</span>
  </div>;
}

function DelayModal({ dId, current, affected, onClose }: { dId: string; current: number; affected: Appointment[]; onClose: () => void }) {
  const { doc, me, toast, log } = useApp(); const inv = useInvalidate(); const [m, setM] = useState(current || 20);
  const save = async () => { try { const { error } = await supabase.from('doctor_delays').upsert({ doctor_id: dId, date: today(), minutes: m, set_by: me?.name, set_at: new Date().toISOString() }, { onConflict: 'doctor_id,date' }); if (error) throw new Error(error.message);
    if (m) await insertMany('wa_log', affected.map(a => ({ to_name: a.name, template: `Doctor running late (${m} min)`, status: 'Queued' })));
    log('Doctor delay', `${doc(dId).name} · ${m} min`); inv('doctor_delays'); toast(m ? `${affected.length} patients told the doctor is ${m} min late` : 'Marked on time'); onClose(); } catch (e: any) { toast(e.message, 'err'); } };
  return <Modal title={'Running late · ' + doc(dId).name} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" onClick={save}>Update patients</button></>}>
    <p className="small muted" style={{ marginTop: 0 }}>{affected.length} patient{affected.length === 1 ? '' : 's'} still waiting or expected today will get a WhatsApp message with the new time.</p>
    <div className="seg">{[0, 10, 20, 30, 45, 60].map(x => <button key={x} className={m === x ? 'on' : ''} onClick={() => setM(x)}>{x ? x + ' min' : 'On time'}</button>)}</div></Modal>;
}

const PLANS: Record<string, [string, number[]]> = { post: ['Post-op follow-up', [7, 30, 90, 180, 365]], diet: ['Nutrition follow-up', [14, 28, 42, 56, 70, 84]], month: ['Monthly check-in', [30, 60, 90, 120, 150, 180]] };
function FinishVisit({ a, onClose }: { a: Appointment; onClose: () => void }) {
  const { me, doc, toast, log } = useApp(); const inv = useInvalidate();
  const [note, setNote] = useState(''); const [step, setStep] = useState('done'); const [plan, setPlan] = useState('post'); const [next, setNext] = useState<'' | 'svc' | 'rx'>('');
  const { data: P } = useRows<Patient>('patients', { filters: [['id', 'eq', a.patient_id || '']] }, !!a.patient_id);
  useEffect(() => { if (kindOfType(a.type) === 'surgery') setPlan('post'); }, []);
  const save = async () => { try {
      await update('appointments', a.id, { status: 'Done' }); await insert('appointment_events', { appointment_id: a.id, text: 'Visit finished', by_name: me?.name }); await stepTo(a, 'doctor', 'Done', me?.name);
      if (a.patient_id && note.trim()) await insert('doctor_notes', { id: newId('N'), patient_id: a.patient_id, by_name: doc(a.doctor_id).name, context: a.type, text: note.trim() });
      if (a.patient_id && step === 'plan') { const [name, days] = PLANS[plan]; await insertMany('tasks', days.map(d => ({ id: newId('T'), patient_id: a.patient_id, type: name, due: addDays(today(), d), status: 'open', owner_id: me?.id, note: `${name} · day ${d}` }))); }
      log('Finished visit', a.name); inv('appointments', 'appointment_events', 'doctor_notes', 'tasks', 'visit_steps'); toast('Visit finished');
      if (step === 'session' && a.patient_id) setNext('svc'); else if (step === 'rx' && a.patient_id) setNext('rx'); else onClose();
    } catch (e: any) { toast(e.message, 'err'); } };
  const p = useMemo(() => P?.[0], [P]);
  if (next === 'svc') return <AddServiceModal patientId={a.patient_id!} onClose={onClose} />;
  if (next === 'rx' && p) return <RxModal P={p} onClose={onClose} />;
  return <Modal title={'Finish visit · ' + a.name} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" onClick={save}>Finish visit</button></>}>
    <Field label="Doctor's note"><textarea rows={3} value={note} onChange={e => setNote(e.target.value)} placeholder="Findings, plan, instructions" /></Field>
    <Field label="Next step"><div className="stack" style={{ gap: 4 }}>{[['done', 'Visit done, nothing else'], ['session', 'Add a session or surgery'], ['rx', 'Write a prescription'], ['plan', 'Start a follow-up plan']].map(([k, l]) => <label key={k} className="check"><input type="radio" name="fv" checked={step === k} onChange={() => setStep(k)} disabled={!a.patient_id && k !== 'done'} /> {l}</label>)}</div></Field>
    {step === 'plan' && <Field label="Follow-up plan"><select value={plan} onChange={e => setPlan(e.target.value)}><option value="post">Post-op: 1 week, 1, 3, 6, 12 months</option><option value="diet">Nutrition: every 2 weeks × 6</option><option value="month">Monthly check-in × 6</option></select></Field>}
  </Modal>;
}
