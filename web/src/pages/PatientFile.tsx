import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { SHOW_SESSIONS } from '../lib/visits';
import { useApp } from '../lib/app';
import { supabase } from '../lib/supabase';
import { insert, newId, update, useInvalidate, useRows } from '../lib/db';
import { account, ACTIVE, labDist, labFlag, labRange, PAT_STAGES, patStage, qKind, type Kind } from '../lib/clinic';
import { lineChart, barSpark, type Pt } from '../lib/charts';
import { age, bmi, daysBetween, fdate, fdateY, fx, hm, money, nf, short, today } from '../lib/format';
import { ApptPill, Avatar, Field, Icon, Loading, Modal, Tabs } from '../components/ui';
import { AddServiceModal, ApptModal, BookModal, PayModal } from '../components/modals';
import { Statement } from '../components/money';
import { WaModal } from '../components/WaModal';
import { SurgeryPanel } from '../components/surgery';
import { BodyMap, PhotosView } from '../components/bodymap';
import { PatientDiet } from '../components/diet';
import { PkgTab } from '../components/pkgtab';
import { PatientSheets } from '../components/sheets';
import { DoctorSummary, TeamNote } from '../components/drview';
import { DrRequestModal, DrRequests, EditPatientModal, PostsFeed, RxView, UsedUnused } from '../components/clinic2';
import { PostopModal, PreopModal } from '../components/ClinicalForms';
import type { Appointment, Installment, Invoice, LabTest, Patient, Payment, Pkg, Refund, Task } from '../lib/types';

const TABS = [['overview', 'Overview'], ['appts', 'Bookings'], ['pkgs', 'Surgeries'], ['sheets', 'Clinic sheets'], ['results', 'Results'], ['treatment', 'Treatment'], ['diet', 'Diet'], ['billing', 'Billing'], ['comments', 'Comments'], ['files', 'Files']] as const;
type TabK = typeof TABS[number][0];
const Svg = ({ html }: { html: string }) => <div dangerouslySetInnerHTML={{ __html: html }} />;

export default function PatientFile() {
  const { id = '' } = useParams(); const [sp, setSp] = useSearchParams();
  const app = useApp(); const { money: moneyOk, doc } = app;
  const tab = (sp.get('tab') as TabK) || 'overview'; const setTab = (t: string) => setSp({ tab: t }, { replace: true });
  const { data: prow, isLoading } = useRows<Patient>('patients', { filters: [['id', 'eq', id]] });
  const { data: appts = [] } = useRows<Appointment>('appointments', { filters: [['patient_id', 'eq', id]], order: [['date', false], ['time', false]] });
  const { data: pkgs = [] } = useRows<Pkg>('packages', { filters: [['patient_id', 'eq', id]] });
  const { data: inbody = [] } = useRows<any>('inbody', { filters: [['patient_id', 'eq', id]], order: [['date']] });
  const { data: tasks = [] } = useRows<Task>('tasks', { filters: [['patient_id', 'eq', id], ['status', 'eq', 'open']], order: [['due']] });
  const [modal, setModal] = useState<string | null>(null);
  const P = prow?.[0];
  if (isLoading) return <Loading />;
  if (!P) return <div className="card empty">Patient not found. <Link to="/patients">Back to patients</Link></div>;
  const st = patStage(P, appts, pkgs), cur = inbody[inbody.length - 1];
  const allergy = P.medical?.allergies && !/^none$/i.test(P.medical.allergies) ? P.medical.allergies : '';
  const chronic = P.medical?.chronic && !/^none$/i.test(P.medical.chronic) ? P.medical.chronic : '';
  const nv = appts.filter(a => a.date >= today() && ACTIVE.includes(a.status)).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))[0];
  return <div className="pf4">
    <div className="card ph2">
      <div className="ph2-top"><Avatar name={P.name} size={52} />
        <div className="ph2-id"><div className="ph2-n"><h1>{P.name}</h1>{st.op || st.label === 'Surgery booked' || !app.can('patients') ? <span className={'pill ' + st.cls}>{st.op ? `Post-op · day ${daysBetween(st.op.date, today())}` : st.label}</span> : <StagePick p={P} label={st.label} cls={st.cls} />}</div>
          <div className="ph2-m">{P.gender}{P.dob ? ` · ${age(P.dob)} years` : ''}<i />File {P.file_no || '—'}<i />{doc(P.doctor_id).name}<i />{P.phone}</div></div>
        <div className="pabs2">
          <button className="pab2 chat" onClick={() => setModal('wa')} title="WhatsApp"><Icon n="whatsapp" s={17} /><span>Chat</span></button>
          <a className="pab2 call" href={`tel:${P.phone}`} title={P.phone}><Icon n="phone" s={17} /><span>Call</span></a>
          {moneyOk && <button className="pab2 pay" onClick={() => setModal('pay')}><Icon n="money" s={17} /><span>Pay</span></button>}
          {(app.cap('rx.write') || app.clinicalWrite) && <button className="pab2 req" onClick={() => setModal('req')} title="Request labs, a session, surgery or anything else"><Icon n="flag" s={17} /><span>Ask / note</span></button>}
          {app.can('patients') && <button className="pab2 edit" onClick={() => setModal('edit')} title="Edit patient details"><Icon n="note" s={17} /><span>Edit</span></button>}
          {app.can('calendar') && <button className="pab2 book" onClick={() => setModal('book')} title={nv ? `Next: ${fdate(nv.date)} ${hm(nv.time)}` : 'No visit booked'}><Icon n="calendar" s={17} /><span>Book</span></button>}
        </div></div>
      <div className="ph2-s">
        <div><span>Height</span><b>{P.medical?.height ? <>{P.medical.height} <small>cm</small></> : '—'}</b></div>
        <div><span>Weight</span><b>{cur ? <>{cur.weight} <small>kg</small></> : '—'}</b></div>
        <div><span>BMI</span><b>{cur ? bmi(cur.weight, P.medical?.height) ?? '—' : '—'}</b></div>
        {app.clinical && <><div><span>Blood</span><b>{P.medical?.blood || '—'}</b></div><div className={allergy ? 'bad' : ''}><span>Allergies</span><b>{allergy || 'None'}</b></div><div className={chronic ? 'warn' : ''}><span>Chronic</span><b>{chronic || 'None'}</b></div></>}
        <div><span>Next visit</span><b>{nv ? `${short(nv.date)} ${hm(nv.time)}` : '—'}</b></div>
      </div>
    </div>
    <nav className="ptabs3">{TABS.filter(t => t[0] !== 'billing' || moneyOk).map(([k, n]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{n}</button>)}</nav>
    <div>
      {tab === 'overview' && app.clinical && <div className="card" style={{ marginBottom: 14 }}><div className="qs-qh"><h3>Summary from the team</h3><span className="small muted">questionnaire, labs, nutrition, requests and notes</span></div><DoctorSummary P={P} /></div>}
      {tab === 'overview' && <Overview P={P} appts={appts} inbody={inbody} tasks={tasks} st={st} go={setTab} />}
      {tab === 'appts' && <Appts P={P} appts={appts} tasks={tasks} onBook={(t?: string) => setModal(t ? 'book:' + t : 'book')} />}
      {tab === 'results' && <Results P={P} inbody={inbody} op={st.op?.date} />}
      {tab === 'treatment' && <Treatment P={P} />}
      {tab === 'billing' && moneyOk && <><UsedUnused P={P} /><Statement pid={P.id} name={P.name} /></>}
      {tab === 'comments' && <Comments P={P} />}
      {tab === 'diet' && <PatientDiet P={P} />}
      {tab === 'pkgs' && <PkgTab P={P} />}
      {tab === 'sheets' && <PatientSheets P={P} />}
      {tab === 'files' && <Files P={P} />}
    </div>
    {modal === 'wa' && <WaModal name={P.name} phone={P.phone} vars={{ doctor: nv ? doc(nv.doctor_id).name : doc(P.doctor_id).name, date: nv ? fdate(nv.date) : '', time: nv ? hm(nv.time) : '', clinic: 'Dr. Ahmed El Masry clinic' }} onClose={() => setModal(null)} />}
    {modal === 'pay' && <PayModal patientId={P.id} onClose={() => setModal(null)} />}
    {modal === 'edit' && <EditPatientModal P={P} onClose={() => setModal(null)} />}
    {modal === 'req' && <Modal wide title={'Ask for something or leave a note · ' + P.name} onClose={() => setModal(null)}><TeamNote P={P} onSent={() => setModal(null)} /></Modal>}
    {modal?.startsWith('book') && <BookModal o={{ patientId: P.id, docId: P.doctor_id || undefined, type: modal.split(':')[1] || undefined }} onClose={() => setModal(null)} />}
  </div>;
}

/* ---------------- overview ---------------- */
function Overview({ P, appts, inbody, tasks, st, go }: any) {
  const { doc } = useApp();
  const cur = inbody[inbody.length - 1], pre = st.op ? (inbody.filter((x: any) => x.date <= st.op.date).pop() || inbody[0]) : inbody[0];
  const h = (+P.medical?.height || 165) / 100, goal = Math.round(25 * h * h);
  const ewl = st.op && pre && cur && pre.weight > goal ? Math.round((pre.weight - cur.weight) / (pre.weight - goal) * 100) : null;
  const last = appts.filter((a: Appointment) => a.status === 'Done')[0], nv = appts.filter((a: Appointment) => a.date >= today() && ACTIVE.includes(a.status)).slice(-1)[0];
  const fu = tasks[0];
  return <div>
    <DrRequests pid={P.id} compact />
    {(fu && fu.due < today()) && <div className="alertbar"><button onClick={() => go('appts')}><Icon n="flag" />Follow-up overdue: {fu.type}</button></div>}
    <div className="vitrow">
      <button className="card vcard" onClick={() => go('results')}><div className="vh"><span className="vi"><Icon n="scale" /></span>Weight</div><div className="vv"><b>{cur?.weight ?? '—'}</b><small>kg</small>{pre && cur && pre.weight > cur.weight && <span className="vtag">−{(pre.weight - cur.weight).toFixed(1)} kg</span>}</div></button>
      <button className="card vcard" onClick={() => go('results')}><div className="vh"><span className="vi"><Icon n="activity" /></span>BMI</div><div className="vv"><b>{cur ? bmi(cur.weight, P.medical?.height) : '—'}</b></div></button>
      <button className="card vcard" onClick={() => go('results')}><div className="vh"><span className="vi"><Icon n="target" /></span>Excess weight lost</div><div className="vv"><b>{ewl ?? '—'}</b><small>{ewl != null ? '%' : ''}</small></div></button>
      <button className="card vcard" onClick={() => go('appts')}><div className="vh"><span className="vi"><Icon n="calendar" /></span>Next appointment</div><div className="vv"><b>{nv ? short(nv.date) : '—'}</b><small>{nv ? hm(nv.time) : 'not booked'}</small></div></button>
    </div>
    <div className="ovgrid">
      <div className="card"><div className="card-h"><h2>Weight</h2><button className="lnk" onClick={() => go('results')}>All results →</button></div><Svg html={lineChart(inbody.map((x: any) => ({ d: x.date, v: +x.weight })), { w: 700, h: 220, op: st.op?.date })} /></div>
      <div className="ovside">
        <div className="card"><div className="card-h"><h2>Coming up</h2></div>
          <div className="ovr"><span>Follow-up</span><b>{fu ? `${fdate(fu.due)} · ${fu.type}` : 'None planned'}</b></div>
          <div className="ovr"><span>Last visit</span><b>{last ? `${fdate(last.date)} · ${last.type}` : '—'}</b></div></div>
        <div className="card"><div className="card-h"><h2>File</h2></div>
          <div className="ovr"><span>Came from</span><b>{P.source || '—'}</b></div>
          <div className="ovr"><span>File opened</span><b>{fdateY(P.created_at)}</b></div>
          <div className="ovr"><span>Doctor</span><b>{doc(P.doctor_id).name}</b></div>
          <div className="ovr"><span>Previous surgery</span><b>{P.medical?.pastSurgeries || 'None'}</b></div></div>
      </div>
    </div>
  </div>;
}

/* ---------------- appointments ---------------- */
function Appts({ P, appts, tasks, onBook }: { P: Patient; appts: Appointment[]; tasks: Task[]; onBook: (type?: string) => void }) {
  const goBook = useNavigate();
  const { doc, room, staffName, me, toast, role, ref } = useApp(); const inv = useInvalidate(); const [open, setOpen] = useState<string | null>(null);
  const [sp] = useSearchParams(); const hl = sp.get('pkg') || '';
  useEffect(() => { if (hl) setTimeout(() => document.getElementById('pk-' + hl)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 400); }, [hl]);
  const [create, setCreate] = useState(''); const [sg, setSg] = useState(''); const [bk, setBk] = useState<any>(null); const app_can = role !== 'doctor' && role !== 'lab';
  const { data: pkgs = [] } = useRows<any>('packages', { filters: [['patient_id', 'eq', P.id]], order: [['created', false]] });
  const [kf, setKf] = useState<'all' | Kind>('all'); const [df, setDf] = useState('');
  const live = appts.filter(a => a.status !== 'Rescheduled');
  const docIds = [...new Set(live.map(a => a.doctor_id).filter(Boolean))] as string[];
  const shown = live.filter(a => (kf === 'all' || qKind(a) === kf) && (!df || a.doctor_id === df));
  const up = shown.filter(a => a.date >= today() && ACTIVE.includes(a.status)).reverse(), past = shown.filter(a => !up.includes(a));
  const cnt = (k: 'all' | Kind) => live.filter(a => (k === 'all' || qKind(a) === k) && (!df || a.doctor_id === df) && a.date >= today() && ACTIVE.includes(a.status)).length;
  const tot = (k: 'all' | Kind) => live.filter(a => (k === 'all' || qKind(a) === k) && (!df || a.doctor_id === df)).length;
  const KL: Record<string, string> = { all: 'All', appt: 'Appointments', session: 'Sessions', surgery: 'Surgeries' };
  const bookType = kf === 'surgery' ? 'Surgery' : kf === 'session' ? 'Session' : kf === 'appt' ? 'Consultation' : undefined;
  const item = (a: Appointment, isUp: boolean) => { const k = qKind(a); return <button key={a.id} className={'api ' + (isUp ? '' : 'past')} onClick={() => setOpen(a.id)}>
    <div className="apd"><b>{+a.date.slice(8)}</b><span>{short(a.date).split(' ')[1]}</span></div>
    <div className="apt"><b>{hm(a.time)}</b><span>{isUp ? (daysBetween(today(), a.date) === 0 ? 'Today' : daysBetween(today(), a.date) === 1 ? 'Tomorrow' : `In ${daysBetween(today(), a.date)} days`) : a.date.slice(0, 4)}</span></div>
    <div className="apm"><div><span className={'apk ' + (k === 'surgery' ? 'k-s' : k === 'session' ? 'k-n' : 'k-a')}>{k === 'surgery' ? 'Surgery' : k === 'session' ? 'Session' : 'Appointment'}</span><b>{a.type}</b></div><span>{doc(a.doctor_id).name}{room(a.room_id) ? ' · ' + room(a.room_id)!.name : ''}</span></div>
    <ApptPill s={a.status} /></button>; };
  const done = async (t: Task) => { await update('tasks', t.id, { status: 'done', done_at: new Date().toISOString(), outcome: 'Done' }); inv('tasks'); toast('Follow-up done'); };
  const what = kf === 'all' ? 'appointments' : KL[kf].toLowerCase();
  return <div>
    <div className="apf">
      <div className="apf-k">{(['all', 'appt', 'session', 'surgery'] as const).map(k => <button key={k} className={'apf-b ' + (kf === k ? 'on' : '') + (k !== 'all' ? ' kk-' + k : '')} onClick={() => setKf(k)}>
        {k !== 'all' && <i />}<span>{KL[k]}</span><em>{tot(k)}</em>{cnt(k) > 0 && <small>{cnt(k)} upcoming</small>}</button>)}</div>
      {docIds.length > 1 && <div className="perseg apf-d"><button className={!df ? 'on' : ''} onClick={() => setDf('')}>All doctors</button>{docIds.map(id => <button key={id} className={df === id ? 'on' : ''} onClick={() => setDf(id)}>{doc(id).name}</button>)}</div>}
    </div>
    <div className="card aps"><div className="aps-h"><h2>Upcoming {kf !== 'all' ? KL[kf].toLowerCase() : ''}</h2><span className="tcount">{up.length}</span><div className="grow" />{app_can && <>{SHOW_SESSIONS && <button className="btn sm" onClick={() => setCreate('Session')}><Icon n="sessions" s={14} />Create sessions</button>}<button className="btn sm" onClick={() => setCreate('Surgery')}><Icon n="pin" s={14} />Create surgery</button></>}<button className="btn sm pri" onClick={() => kf === 'surgery' || kf === 'session' ? onBook(bookType) : goBook(`/book?patient=${P.id}`)}><Icon n="plus" />{kf === 'surgery' ? 'Book surgery' : kf === 'session' ? 'Book session' : 'Book a visit'}</button></div>{up.map(a => item(a, true))}{!up.length && <div className="empty small">No upcoming {what}{df ? ` with ${doc(df).name}` : ''}</div>}</div>
    {(kf === 'all' || kf === 'session' || kf === 'surgery') && pkgs.filter((x: any) => kf === 'all' || (kf === 'surgery') === (x.type === 'Surgery')).length > 0 && <div className="card aps"><div className="aps-h"><h2>Created sessions & surgeries</h2><span className="tcount">{pkgs.length}</span></div>
      <div className="pkx">{pkgs.filter((x: any) => kf === 'all' || (kf === 'surgery') === (x.type === 'Surgery')).map((x: any) => { const A = appts.filter(a => a.package_id === x.id); const dn = A.filter(a => a.status === 'Done').length, bkd = A.filter(a => ACTIVE.includes(a.status)).length; const sur = x.type === 'Surgery'; const left = x.session_count - dn - bkd - (x.refunded_sessions || 0);
        return <div key={x.id} id={'pk-' + x.id} className={'pkx-r' + (sur ? ' s' : '') + (hl === x.id ? ' hl' : '')}><span className={'apk ' + (sur ? 'k-s' : 'k-n')}>{sur ? 'Surgery' : 'Sessions'}</span><div className="pkx-n"><b>{ref.services.find(v => v.id === x.service_id)?.name || x.type}</b><span>{doc(x.doctor_id).name} · created {short(x.created)}{sur ? (x.checklist_path ? ' · checklist ✓' : ' · checklist missing') : ''}</span></div>
          <div className="pkx-p"><div className="bl-p"><i style={{ width: Math.round(dn / (x.session_count || 1) * 100) + '%' }} /></div><span className="small muted">{dn}/{x.session_count} done{bkd ? ` · ${bkd} booked` : ''}</span></div>
          <div className="row" style={{ gap: 6 }}>{sur && <button className="btn sm" onClick={() => setSg(x.id)}>Open</button>}{app_can && x.status === 'Active' && left > 0 && <button className="btn sm pri" onClick={() => setBk(x)}>Book {sur ? 'date' : 'next'}</button>}</div></div>; })}</div></div>}
    {create && <AddServiceModal patientId={P.id} type={create} onClose={() => setCreate('')} />}
    {sg && <SurgeryPanel pkgId={sg} onClose={() => setSg('')} />}
    {bk && <BookModal o={{ patientId: P.id, docId: bk.doctor_id || undefined, type: bk.type === 'Surgery' ? 'Surgery' : 'Session', packageId: bk.id }} onClose={() => setBk(null)} />}
    {kf === 'all' && <DrRequests pid={P.id} />}
    {tasks.length > 0 && kf === 'all' && <div className="card aps"><div className="aps-h"><h2>Follow-up calls</h2><span className="tcount">{tasks.length}</span></div>{tasks.map(t => <div key={t.id} className="api fu"><div className="apd"><b>{+t.due.slice(8)}</b><span>{short(t.due).split(' ')[1]}</span></div><div className="apt"><b className={t.due < today() ? 'db' : ''}>{t.due < today() ? 'Overdue' : fdate(t.due)}</b><span>{staffName(t.owner_id)}</span></div><div className="apm"><div><span className="apk k-f">{t.type}</span></div><span>{t.note}</span></div><button className="btn sm" onClick={() => done(t)}><Icon n="check" s={13} />Done</button></div>)}</div>}
    <div className="card aps"><div className="aps-h"><h2>Past {kf !== 'all' ? KL[kf].toLowerCase() : ''}</h2><span className="tcount">{past.length}</span></div>{past.map(a => item(a, false))}{!past.length && <div className="empty small">None yet</div>}</div>
    {open && <ApptModal id={open} onClose={() => setOpen(null)} />}
    <span hidden>{me?.id}{P.id}</span>
  </div>;
}

/* ---------------- results ---------------- */
const MEAS: [string, string][] = [['waist', 'Waist'], ['hips', 'Hips'], ['chest', 'Chest'], ['upperAbs', 'Upper abdomen'], ['lowerAbs', 'Lower abdomen'], ['neck', 'Neck'], ['leftArm', 'Left arm'], ['rightArm', 'Right arm'], ['leftThigh', 'Left thigh'], ['rightThigh', 'Right thigh']];
interface Row { k: string; l: string; u: string; dir: number; t?: LabTest; vals: (number | null)[] }
interface RS { cols: { date: string; tp?: string }[]; groups: { g: string; rows: Row[] }[] }
function Results({ P, inbody, op }: { P: Patient; inbody: any[]; op?: string }) {
  const { ref, clinical, clinicalWrite, role } = useApp();
  const { data: labs = [] } = useRows<any>('lab_results', { filters: [['patient_id', 'eq', P.id]], order: [['date']] }, clinical);
  const { data: meas = [] } = useRows<any>('measurements', { filters: [['patient_id', 'eq', P.id]], order: [['date']] });
  const [view, setView] = useState('over'); const [mode, setMode] = useState<'cmp' | 'hist'>('cmp'); const [a, setA] = useState(0); const [b, setB] = useState(-1); const [abn, setAbn] = useState(false);
  const [modal, setModal] = useState<string | null>(null); const [chart, setChart] = useState<Row | null>(null);
  const h = P.medical?.height;
  const body = useMemo((): RS => { const cols = inbody.map(x => ({ date: x.date })); const rows: Row[] = [
    { k: 'weight', l: 'Weight', u: 'kg', dir: -1, vals: inbody.map(x => +x.weight) },
    { k: 'bmi', l: 'BMI', u: '', dir: -1, vals: inbody.map(x => bmi(+x.weight, h)) },
    { k: 'fat', l: 'Body fat', u: '%', dir: -1, vals: inbody.map(x => x.data?.fat != null ? +x.data.fat : null) },
    { k: 'muscle', l: 'Muscle mass', u: 'kg', dir: 1, vals: inbody.map(x => x.data?.muscle != null ? +x.data.muscle : null) },
  ]; return { cols, groups: [{ g: 'Weight and body', rows: rows.filter(r => r.vals.some(v => v != null)) }] }; }, [inbody]);
  const labsR = useMemo((): RS => { const cols = labs.map((l: any) => ({ date: l.date, tp: l.timepoint })); const panels = [...new Set(ref.labTests.map(t => t.panel))];
    return { cols, groups: panels.map(pn => ({ g: pn, rows: ref.labTests.filter(t => t.panel === pn).map(t => ({ k: t.id, l: t.name, u: t.unit, dir: 0, t, vals: labs.map((l: any) => { const v = parseFloat(l.values?.[t.id]); return isNaN(v) ? null : v; }) })).filter(r => r.vals.some(v => v != null)) })).filter(g => g.rows.length) }; }, [labs, ref.labTests]);
  const measR = useMemo((): RS => ({ cols: meas.map((m: any) => ({ date: m.date })), groups: [{ g: 'Measurements', rows: MEAS.map(([k, l]) => ({ k, l, u: 'cm', dir: -1, vals: meas.map((m: any) => { const v = parseFloat(m.v?.[k]); return isNaN(v) ? null : v; }) })).filter(r => r.vals.some(v => v != null)) }] }), [meas]);
  const judge = (r: Row, x: number | null, y: number | null) => { if (x == null || y == null) return ''; const d = +(y - x).toFixed(1); if (!d) return 'same'; if (r.t) { const p = labDist(r.t, x, P.gender), q = labDist(r.t, y, P.gender); return q < p ? 'good' : q > p ? 'bad' : 'same'; } return r.dir ? (Math.sign(d) === Math.sign(r.dir) ? 'good' : 'bad') : 'same'; };
  const chg = (r: Row, x: number | null, y: number | null) => { if (x == null || y == null) return <span className="chg none">—</span>; const d = +(y - x).toFixed(1); if (!d) return <span className="chg same">No change</span>; return <span className={'chg ' + judge(r, x, y)}>{d > 0 ? '+' : '−'}{fx(Math.abs(d))}{r.u === '%' ? '%' : r.u ? ' ' + r.u : ''}</span>; };
  const val = (r: Row, v: number | null) => { if (v == null) return <span className="muted">—</span>; const f = r.t ? labFlag(r.t, v, P.gender) : ''; return <><b className={f === 'H' || f === 'L' ? 'out' : ''}>{fx(v)}</b>{f === 'H' && <span className="hl">High</span>}{f === 'L' && <span className="hl">Low</span>}</>; };
  const range = (r: Row, v: number | null) => { if (!r.t) return null; const g = labRange(r.t, P.gender); if (g.lo == null && g.hi == null) return null; const lo = g.lo ?? 0, hi = g.hi ?? lo * 2, span = (hi - lo) || 1, mn = lo - span * .6, mx = hi + span * .6, pos = v == null ? null : Math.max(0, Math.min(100, (v - mn) / (mx - mn) * 100)), f = labFlag(r.t, v, P.gender);
    return <><div className="rbar"><div className="rz" style={{ left: `${(lo - mn) / (mx - mn) * 100}%`, width: `${(hi - lo) / (mx - mn) * 100}%` }} />{pos != null && <i className={f === 'N' ? '' : 'bad'} style={{ left: `${pos}%` }} />}</div><span className="rtx">{g.lo ?? '<'} – {g.hi ?? ''}</span></>; };
  const ed = clinicalWrite || role === 'reception' || role === 'nurseassist';
  const tabs: [string, string][] = [['over', 'Overview'], ['body', 'Body composition'], ...(clinical ? [['labs', 'Lab results'] as [string, string]] : []), ['meas', 'Measurements'], ['photos', 'Before & after']];
  const addBtn = view === 'photos' ? null : view === 'labs' ? (clinicalWrite && <button className="btn pri" onClick={() => setModal('lab')}><Icon n="plus" />Add lab results</button>) : view === 'meas' ? (ed && <button className="btn pri" onClick={() => setModal('meas')}><Icon n="plus" />Add measurements</button>) : (ed && <button className="btn pri" onClick={() => setModal('inbody')}><Icon n="plus" />Add weight / InBody</button>);
  const R = view === 'labs' ? labsR : view === 'meas' ? measR : body;
  const table = () => {
    const cols = R.cols; if (!cols.length) return <div className="card empty">Nothing recorded yet.</div>;
    const ai = Math.min(a, cols.length - 1), bi = b < 0 || b >= cols.length ? cols.length - 1 : b;
    let groups = R.groups; if (view === 'labs' && abn) groups = groups.map(g => ({ g: g.g, rows: g.rows.filter(r => r.vals.some(v => v != null && ['H', 'L'].includes(labFlag(r.t!, v, P.gender)))) })).filter(g => g.rows.length);
    const opt = cols.map((c: any, i: number) => <option key={i} value={i}>{fdateY(c.date)}{c.tp ? ' · ' + c.tp : ''}</option>);
    return <>
      <div className="card rsbar"><div className="perseg">{(['cmp', 'hist'] as const).map(k => <button key={k} className={mode === k ? 'on' : ''} onClick={() => setMode(k)}>{k === 'cmp' ? 'Compare two dates' : 'All dates'}</button>)}</div>
        {mode === 'cmp' && <div className="rsbar-c"><select value={ai} onChange={e => setA(+e.target.value)}>{opt}</select><span>→</span><select value={bi} onChange={e => setB(+e.target.value)}>{opt}</select></div>}
        {view === 'labs' && <label className="rsbar-f"><input type="checkbox" checked={abn} onChange={e => setAbn(e.target.checked)} /> Out of range only</label>}</div>
      <div className="card flush"><div className={'tablewrap ' + (mode === 'hist' ? 'rsh' : '')}><table className="rst">
        {mode === 'cmp' ? <><thead><tr><th>Result</th><th className="num">{fdateY(cols[ai].date)}</th><th className="num">{fdateY(cols[bi].date)}</th><th className="num">Change</th>{view === 'labs' && <th>Normal range</th>}</tr></thead>
          <tbody>{groups.map(g => [<tr key={g.g} className="rst-g"><td colSpan={5}>{g.g}</td></tr>, ...g.rows.map(r => <tr key={r.k} className="clk" onClick={() => setChart(r)}><td><b>{r.l}</b> <span className="muted small">{r.u}</span></td><td className="num">{val(r, r.vals[ai])}</td><td className="num">{val(r, r.vals[bi])}</td><td className="num">{chg(r, r.vals[ai], r.vals[bi])}</td>{view === 'labs' && <td>{range(r, r.vals[bi] ?? r.vals[ai])}</td>}</tr>)])}</tbody></>
          : <><thead><tr><th>Result</th>{cols.map((c: any, i: number) => <th key={i} className="num">{short(c.date)}<div className="small muted">{c.date.slice(0, 4)}</div></th>)}</tr></thead>
            <tbody>{groups.map(g => [<tr key={g.g} className="rst-g"><td colSpan={cols.length + 1}>{g.g}</td></tr>, ...g.rows.map(r => <tr key={r.k} className="clk" onClick={() => setChart(r)}><td><b>{r.l}</b> <span className="muted small">{r.u}</span></td>{r.vals.map((v, i) => <td key={i} className="num">{val(r, v)}</td>)}</tr>)])}</tbody></>}
      </table></div></div><p className="small muted" style={{ margin: '8px 4px' }}>Green means better, red means worse. Click any row to see its chart.</p></>;
  };
  const overview = () => {
    const w = inbody.map(x => ({ d: x.date, v: +x.weight })); if (!w.length) return <div className="card empty">No weight recorded yet.</div>;
    const cur = w[w.length - 1], pre = op ? (w.filter(x => x.d <= op).pop() || w[0]) : w[0], hh = (+h || 165) / 100, goal = Math.round(25 * hh * hh), pct = pre.v > goal ? Math.max(0, Math.min(100, Math.round((pre.v - cur.v) / (pre.v - goal) * 100))) : 0;
    const minis = body.groups[0].rows.filter(r => r.k !== 'weight');
    const lr = labsR.groups.flatMap(g => g.rows).map(r => { let i = r.vals.length - 1; while (i >= 0 && r.vals[i] == null) i--; return { r, v: i >= 0 ? r.vals[i] : null, d: i >= 0 ? labsR.cols[i].date : null }; }).sort((x, y) => (['H', 'L'].includes(labFlag(x.r.t!, x.v, P.gender)) ? 0 : 1) - (['H', 'L'].includes(labFlag(y.r.t!, y.v, P.gender)) ? 0 : 1));
    const nb = lr.filter(x => ['H', 'L'].includes(labFlag(x.r.t!, x.v, P.gender))).length;
    return <>
      <div className="card rsw"><div className="rsw-h"><h2>Weight</h2><div className="rsw-k"><div><span>{op ? 'Before surgery' : 'Start'}</span><b>{fx(pre.v)} <small>kg</small></b></div><div><span>Now</span><b>{fx(cur.v)} <small>kg</small></b></div><div><span>Lost</span><b className="dg">{fx(pre.v - cur.v)} <small>kg</small></b></div><div><span>Target</span><b>{goal} <small>kg</small></b></div></div></div>
        <div className="rsw-p"><div style={{ width: pct + '%' }} /></div><div className="rsw-pt">{pct}% of the way to target{cur.v > goal ? ` · ${fx(cur.v - goal)} kg to go` : ''}</div>
        <Svg html={lineChart(w, { w: 1000, h: 220, op })} /></div>
      {minis.length > 0 && <div className="rcgrid">{minis.map(r => { const pts: Pt[] = body.cols.map((c: any, i: number) => ({ d: c.date, v: r.vals[i] as number })).filter(p => p.v != null); if (!pts.length) return null; return <button key={r.k} className="card rcm" onClick={() => setChart(r)}><div className="rcm-h"><span>{r.l}</span>{pts.length > 1 && chg(r, pts[0].v, pts[pts.length - 1].v)}</div><div className="rcm-v">{val(r, pts[pts.length - 1].v)} <small>{r.u}</small></div><Svg html={barSpark(pts)} /></button>; })}</div>}
      {clinical && lr.length > 0 && <div className="card rsl"><div className="rsl-h"><div><h2>Latest labs</h2><span className={nb ? 'tbad' : 'dg'}>{nb ? `${nb} out of normal range` : 'All in normal range'}</span></div><button className="lnk" onClick={() => setView('labs')}>All lab results →</button></div>
        {lr.slice(0, 8).map(({ r, v, d }) => <button key={r.k} className="rsl-r" onClick={() => setChart(r)}><span className="rsl-n">{r.l}<em>{d ? short(d) : ''}</em></span><span className="rsl-v">{val(r, v)} <small>{r.u}</small></span><span className="rsl-b">{range(r, v)}</span></button>)}</div>}
    </>;
  };
  const chartRow = chart && (() => { const src = labsR.groups.flatMap(g => g.rows).includes(chart) ? labsR : measR.groups[0].rows.includes(chart) ? measR : body; const pts = src.cols.map((c: any, i: number) => ({ d: c.date, v: chart.vals[i] as number })).filter(p => p.v != null); const g = chart.t ? labRange(chart.t, P.gender) : { lo: null, hi: null };
    return <Modal title={chart.l + (chart.u ? ' · ' + chart.u : '')} onClose={() => setChart(null)}><Svg html={lineChart(pts, { w: 620, h: 230, lo: g.lo, hi: g.hi, band: true, op })} />
      <div className="tablewrap" style={{ marginTop: 10 }}><table><thead><tr><th>Date</th><th className="num">Value</th><th className="num">Change</th></tr></thead><tbody>{pts.slice().reverse().map((p, i, arr) => <tr key={p.d + i}><td>{fdateY(p.d)}</td><td className="num">{val(chart, p.v)}</td><td className="num">{arr[i + 1] ? chg(chart, arr[i + 1].v, p.v) : null}</td></tr>)}</tbody></table></div></Modal>; })();
  return <div>
    <div className="rs-top"><div className="perseg rs-seg">{tabs.map(([k, n]) => <button key={k} className={view === k ? 'on' : ''} onClick={() => { setView(k); setA(0); setB(-1); }}>{n}</button>)}</div>{addBtn}</div>
    {view === 'over' ? overview() : view === 'photos' ? <PhotosView P={P} /> : <>{view === 'meas' && meas.length > 0 && <div className="card bm-card"><div className="card-h"><h2>Latest measurements</h2><span className="small muted">{fdateY(meas[meas.length - 1].date)}{meas.length > 1 ? ` · change since ${fdateY(meas[0].date)}` : ''}</span></div><BodyMap v={meas[meas.length - 1].v || {}} prev={meas.length > 1 ? meas[0].v : null} /></div>}{table()}<ResultFiles P={P} view={view} canUp={view === 'labs' ? clinicalWrite : ed} /></>}
    {chartRow}
    {modal === 'inbody' && <InbodyModal P={P} onClose={() => setModal(null)} />}
    {modal === 'lab' && <LabModal P={P} onClose={() => setModal(null)} />}
    {modal === 'meas' && <MeasModal P={P} onClose={() => setModal(null)} />}
  </div>;
}
export function InbodyModal({ P, onClose }: { P: Patient; onClose: () => void }) {
  const { me, toast, log } = useApp(); const inv = useInvalidate();
  const [f, setF] = useState({ date: today(), weight: '', fat: '', muscle: '', note: '' }); const [files, setFiles] = useState<File[]>([]);
  const save = async () => { if (!(+f.weight > 20) && !files.length) return toast('Enter the weight or attach the InBody print-out', 'err'); try { if (files.length) { await uploadFiles(P.id, files, 'InBody'); inv('attachments'); } if (!(+f.weight > 20)) { log('Uploaded InBody', P.name); toast('Uploaded'); onClose(); return; } await insert('inbody', { id: newId('IB'), patient_id: P.id, date: f.date, weight: +f.weight, data: { ...(f.fat ? { fat: +f.fat } : {}), ...(f.muscle ? { muscle: +f.muscle } : {}), by: me?.name }, note: f.note || null }); log('Added weight', P.name); inv('inbody'); toast('Saved'); onClose(); } catch (e: any) { toast(e.message, 'err'); } };
  return <Modal title="Add weight / InBody" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" onClick={save}>Save</button></>}>
    <div className="grid2">{([['date', 'Date', 'date'], ['weight', 'Weight (kg)', 'number'], ['fat', 'Body fat (%)', 'number'], ['muscle', 'Muscle mass (kg)', 'number']] as const).map(([k, l, t]) => <Field key={k} label={l}><input type={t} value={(f as any)[k]} onChange={e => setF({ ...f, [k]: e.target.value })} /></Field>)}</div>
    <Field label="Note"><input value={f.note} onChange={e => setF({ ...f, note: e.target.value })} /></Field>
    <Field label="InBody print-out"><FilePick files={files} setFiles={setFiles} /></Field></Modal>;
}
function LabModal({ P, onClose }: { P: Patient; onClose: () => void }) {
  const { ref, me, toast, log } = useApp(); const inv = useInvalidate();
  const [date, setDate] = useState(today()); const [tp, setTp] = useState('Follow-up'); const [lab, setLab] = useState(''); const [v, setV] = useState<Record<string, string>>({}); const [comment, setComment] = useState(''); const [files, setFiles] = useState<File[]>([]);
  const save = async () => { const values = Object.fromEntries(Object.entries(v).filter(([, x]) => x !== '')); if (!Object.keys(values).length && !files.length) return toast('Enter at least one result or attach the lab report', 'err'); try { if (files.length) { await uploadFiles(P.id, files, 'Lab result'); inv('attachments'); } if (!Object.keys(values).length) { log('Uploaded lab report', P.name); toast('Lab report uploaded'); onClose(); return; } await insert('lab_results', { id: newId('LR'), patient_id: P.id, date, timepoint: tp, lab: lab || null, by_name: me?.name, values, comment: comment || null }); log('Added lab results', P.name); inv('lab_results'); toast('Lab results saved'); onClose(); } catch (e: any) { toast(e.message, 'err'); } };
  const panels = [...new Set(ref.labTests.map(t => t.panel))];
  return <Modal wide title="Add lab results" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" onClick={save}>Save results</button></>}>
    <div className="grid3"><Field label="Date"><input type="date" value={date} onChange={e => setDate(e.target.value)} /></Field><Field label="Time point"><select value={tp} onChange={e => setTp(e.target.value)}>{['Pre-op', '1 month', '3 months', '6 months', '12 months', 'Follow-up'].map(x => <option key={x}>{x}</option>)}</select></Field><Field label="Lab"><input value={lab} onChange={e => setLab(e.target.value)} placeholder="Alfa Lab" /></Field></div>
    <Field label="Lab report (photo or PDF)" hint="you can upload the report alone, without typing the values"><FilePick files={files} setFiles={setFiles} /></Field>
    {panels.map(pn => <div key={pn}><div className="as-step" style={{ marginTop: 8 }}>{pn}</div><div className="grid3">{ref.labTests.filter(t => t.panel === pn).map(t => { const g = labRange(t, P.gender); return <Field key={t.id} label={t.name} hint={`${t.unit} · ${g.lo ?? ''}–${g.hi ?? ''}`}><input type="number" step="any" value={v[t.id] || ''} onChange={e => setV({ ...v, [t.id]: e.target.value })} /></Field>; })}</div></div>)}
    <Field label="Doctor's comment"><textarea rows={2} value={comment} onChange={e => setComment(e.target.value)} /></Field></Modal>;
}
function MeasModal({ P, onClose }: { P: Patient; onClose: () => void }) {
  const { data: prevM = [] } = useRows<any>('measurements', { filters: [['patient_id', 'eq', P.id]], order: [['date', false]], limit: 1 }); const last = prevM[0];
  const { me, toast } = useApp(); const inv = useInvalidate(); const [date, setDate] = useState(today()); const [v, setV] = useState<Record<string, string>>({}); const [files, setFiles] = useState<File[]>([]);
  const save = async () => { const vals = Object.fromEntries(Object.entries(v).filter(([, x]) => x)); if (!Object.keys(vals).length && !files.length) return toast('Enter at least one measurement or attach a photo', 'err'); try { if (files.length) { await uploadFiles(P.id, files, 'Measurements'); inv('attachments'); } if (!Object.keys(vals).length) { toast('Uploaded'); onClose(); return; } await insert('measurements', { id: newId('MS'), patient_id: P.id, date, by_name: me?.name, v: vals }); inv('measurements'); toast('Saved'); onClose(); } catch (e: any) { toast(e.message, 'err'); } };
  return <Modal wide title="Add measurements (cm)" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" onClick={save}>Save</button></>}>
    <Field label="Date"><input type="date" value={date} onChange={e => setDate(e.target.value)} /></Field><p className="small muted" style={{ margin: '0 0 6px' }}>Type each measurement in its place on the body.</p><BodyMap v={v} prev={last?.v} onChange={(k, x) => setV({ ...v, [k]: x })} />
    <Field label="Photo or PDF"><FilePick files={files} setFiles={setFiles} /></Field></Modal>;
}


/* ---------------- result files (lab reports, InBody print-outs, measurement sheets) ---------------- */
const KIND_OF: Record<string, string> = { labs: 'Lab result', body: 'InBody', over: 'InBody', meas: 'Measurements' };
async function uploadFiles(pid: string, files: File[], kind: string) {
  for (const f of files) {
    const path = `${pid}/${Date.now()}-${f.name.replace(/[^\w.\-]/g, '_')}`;
    const { error } = await supabase.storage.from('patient-files').upload(path, f); if (error) throw error;
    await insert('attachments', { id: newId('AT'), patient_id: pid, name: f.name, kind, storage_path: path, size_label: f.size > 1e6 ? (f.size / 1e6).toFixed(1) + ' MB' : Math.round(f.size / 1e3) + ' KB', date: today() });
  }
}
async function openFile(f: any, toast: (m: string, t?: any) => void) { if (!f.storage_path) return toast('This sample file has no stored copy', 'err'); const { data, error } = await supabase.storage.from('patient-files').createSignedUrl(f.storage_path, 300); if (error) return toast(error.message, 'err'); window.open(data.signedUrl, '_blank'); }
function FilePick({ files, setFiles }: { files: File[]; setFiles: (f: File[]) => void }) {
  return <div className="fpick"><label className="btn" style={{ cursor: 'pointer' }}><Icon n="upload" s={15} />Attach photo or PDF<input type="file" accept="image/*,application/pdf" capture="environment" multiple hidden onChange={e => setFiles([...files, ...Array.from(e.target.files || [])])} /></label>
    {files.map((f, i) => <span key={i} className="fpick-f">{f.name}<button type="button" aria-label="Remove" onClick={() => setFiles(files.filter((_, j) => j !== i))}>×</button></span>)}</div>;
}
function ResultFiles({ P, view, canUp }: { P: Patient; view: string; canUp: boolean }) {
  const { toast, log } = useApp(); const inv = useInvalidate(); const kind = KIND_OF[view] || 'Report'; const [busy, setBusy] = useState(false);
  const { data: files = [] } = useRows<any>('attachments', { filters: [['patient_id', 'eq', P.id], ['kind', 'eq', kind]], order: [['date', false]] });
  const up = async (fl: FileList | null) => { if (!fl?.length) return; setBusy(true); try { await uploadFiles(P.id, Array.from(fl), kind); log('Uploaded ' + kind.toLowerCase(), P.name); inv('attachments'); toast('Uploaded'); } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); } };
  if (!files.length && !canUp) return null;
  return <div className="card rfiles"><div className="rfiles-h"><b>{kind === 'Lab result' ? 'Lab reports' : kind === 'InBody' ? 'InBody print-outs' : 'Measurement sheets'}</b><span className="small muted">{files.length ? files.length + ' file' + (files.length > 1 ? 's' : '') : 'Upload a photo or PDF of the paper result'}</span>
    {canUp && <label className="btn sm" style={{ cursor: 'pointer', marginInlineStart: 'auto' }}><Icon n="upload" s={14} />{busy ? 'Uploading…' : 'Upload photo / PDF'}<input type="file" accept="image/*,application/pdf" multiple hidden onChange={e => up(e.target.files)} /></label>}</div>
    {files.length > 0 && <div className="rfiles-l">{files.map((f: any) => <button key={f.id} className="rfile" onClick={() => openFile(f, toast)}><Icon n="file" s={16} /><span><b>{f.name}</b><em>{fdateY(f.date)} · {f.size_label}</em></span></button>)}</div>}
  </div>;
}

/* ---------------- treatment: prescriptions ---------------- */
function Treatment({ P }: { P: Patient }) {
  const { clinicalWrite, me, toast, log, doc } = useApp(); const inv = useInvalidate();
  const { data: rx = [] } = useRows<any>('prescriptions', { filters: [['patient_id', 'eq', P.id]], order: [['date', false]] });
  const [open, setOpen] = useState<Record<string, boolean>>({}); const [add, setAdd] = useState(false); const [view, setView] = useState<any>(null);
  const act = rx.filter((r: any) => r.status === 'Active'), meds = act.flatMap((r: any) => (r.lines || []).map((l: any) => ({ ...l, rid: r.id })));
  const stop = async (r: any) => { await update('prescriptions', r.id, { status: 'Stopped' }); log('Stopped prescription', P.name); inv('prescriptions'); toast('Prescription stopped'); };
  return <div>
    <div className="card rxa"><div className="rxa-h"><div><h2>Current medicines</h2><span className="muted small">{meds.length} medicines from {act.length} active prescriptions</span></div>{clinicalWrite && <button className="btn pri" onClick={() => setAdd(true)}><Icon n="plus" />New prescription</button>}</div>
      {meds.length ? <><div className="rxa-hd"><span /><span>Medicine</span><span>Dose</span><span>How often</span><span>How long</span><span>Note</span></div><div className="rxa-l">{meds.map((m: any, i: number) => <div key={i} className="rxm"><span className="rxm-i"><Icon n="pill" s={16} /></span><b className="rxm-n">{m.name}</b><span>{m.dose || '—'}</span><span>{m.freq || '—'}</span><span className="rxm-d">{m.dur || 'Ongoing'}</span><span className="muted">{m.note}</span></div>)}</div></> : <div className="empty small">No active medicines</div>}</div>
    <div className="card flush"><div className="aps-h"><h2>All prescriptions</h2><span className="tcount">{rx.length}</span></div>
      {rx.map((r: any) => <div key={r.id} className={'rxh ' + (open[r.id] ? 'open' : '')}><button className="rxh-r" onClick={() => setOpen({ ...open, [r.id]: !open[r.id] })}><span className="apd"><b>{+r.date.slice(8)}</b><span>{short(r.date).split(' ')[1]}</span></span><div className="rxh-b"><b>{(r.lines || []).map((l: any) => l.name).join(' · ')}</b><span>{r.by_name} · {(r.lines || []).length} medicines · {r.date.slice(0, 4)}</span></div><span className={'pill ' + (r.status === 'Active' ? 'p-good' : '')}>{r.status}</span><span className="rxh-c"><Icon n="chevron" s={14} /></span></button>
        {open[r.id] && <div className="rxh-x"><table><thead><tr><th>Medicine</th><th>Dose</th><th>How often</th><th>How long</th><th>Note</th></tr></thead><tbody>{(r.lines || []).map((l: any, i: number) => <tr key={i}><td><b>{l.name}</b></td><td>{l.dose || '—'}</td><td>{l.freq || '—'}</td><td>{l.dur || '—'}</td><td className="muted">{l.note}</td></tr>)}</tbody></table><div className="row" style={{ gap: 8, justifyContent: 'flex-end', marginTop: 10 }}><button className="btn sm" onClick={() => setView(r)}><Icon n="file" s={13} />View · print · WhatsApp</button>{clinicalWrite && r.status === 'Active' && <button className="btn sm" onClick={() => stop(r)}>Stop</button>}</div></div>}</div>)}
      {!rx.length && <div className="empty small">No prescriptions yet</div>}</div>
    {add && <RxModal P={P} onClose={() => setAdd(false)} />}{view && <RxView P={P} r={view} onClose={() => setView(null)} />}
    <span hidden>{me?.id}</span>
  </div>;
}
export function RxModal({ P, onClose }: { P: Patient; onClose: () => void }) {
  const { ref, me, toast, log } = useApp(); const inv = useInvalidate();
  const blank = { name: '', dose: '', freq: '', dur: '', note: '' }; const [lines, setLines] = useState([{ ...blank }]); const [saved, setSaved] = useState<any>(null);
  const set = (i: number, k: string, v: string) => setLines(ls => ls.map((l, j) => j === i ? { ...l, [k]: v } : l));
  const pick = (i: number, id: string) => { const m = ref.meds.find((x: any) => x.id === id); if (m) setLines(ls => ls.map((l, j) => j === i ? { name: m.name, dose: m.dose || '', freq: m.freq || '', dur: m.dur || '', note: '' } : l)); };
  const save = async () => { const L = lines.filter(l => l.name.trim()); if (!L.length) return toast('Add at least one medicine', 'err'); try { const row = { id: newId('RX'), patient_id: P.id, date: today(), by_name: me?.name, status: 'Active', lines: L }; await insert('prescriptions', row); log('New prescription', P.name); inv('prescriptions'); toast('Prescription saved'); setSaved(row); } catch (e: any) { toast(e.message, 'err'); } };
  if (saved) return <RxView P={P} r={saved} onClose={onClose} />;
  return <Modal wide title="New prescription" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" onClick={save}>Save prescription</button></>}>
    {lines.map((l, i) => <div key={i} className="card" style={{ padding: 12, marginBottom: 10 }}>
      <div className="grid2"><Field label="From list"><select value="" onChange={e => pick(i, e.target.value)}><option value="">Choose a common medicine…</option>{ref.meds.map((m: any) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></Field><Field label="Medicine"><input value={l.name} onChange={e => set(i, 'name', e.target.value)} /></Field>
        <Field label="Dose"><input value={l.dose} onChange={e => set(i, 'dose', e.target.value)} /></Field><Field label="How often"><input value={l.freq} onChange={e => set(i, 'freq', e.target.value)} /></Field>
        <Field label="How long"><input value={l.dur} onChange={e => set(i, 'dur', e.target.value)} /></Field><Field label="Note"><input value={l.note} onChange={e => set(i, 'note', e.target.value)} /></Field></div>
      {lines.length > 1 && <button className="lnk small" onClick={() => setLines(lines.filter((_, j) => j !== i))}>Remove</button>}</div>)}
    <button className="btn" onClick={() => setLines([...lines, { ...blank }])}><Icon n="plus" />Add medicine</button></Modal>;
}

/* ---------------- billing ---------------- */
function printReceipt(P: Patient, r: any) { const w = window.open('', '_blank'); if (!w) return; const esc = (x: any) => String(x ?? '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' } as any)[c]);
  w.document.write(`<html><head><title>Receipt ${esc(r.ref)}</title><style>body{font-family:sans-serif;padding:40px;max-width:560px}td{padding:6px 0}.r{text-align:right}</style></head><body><img src="/logo.png" style="height:50px"><h2>Payment receipt</h2><table style="width:100%"><tr><td>Receipt</td><td class=r><b>${esc(r.ref)}</b></td></tr><tr><td>Date</td><td class=r>${esc(fdateY(r.d))}</td></tr><tr><td>Patient</td><td class=r>${esc(P.name)} · File ${esc(P.file_no)}</td></tr><tr><td>Method</td><td class=r>${esc(r.method)}</td></tr><tr><td>Received by</td><td class=r>${esc(r.by)}</td></tr><tr><td><b>Amount</b></td><td class=r><b>${esc(nf(r.amt))} EGP</b></td></tr></table><p style="margin-top:30px;font-size:12px;color:#666">Payments for sessions not yet done can be refunded as per clinic policy. المبالغ المدفوعة لجلسات لم تتم يمكن استردادها حسب سياسة العيادة.</p><script>window.print()</script></body></html>`); w.document.close(); }
const invNetOf = (i: Invoice) => +i.price - (i.discount_status === 'Approved' ? +i.discount : 0);

/* ---------------- doctor comments ---------------- */
function Comments({ P }: { P: Patient }) {
  const { clinical, clinicalWrite } = useApp();
  const { data: notes = [] } = useRows<any>('doctor_notes', { filters: [['patient_id', 'eq', P.id]], order: [['t', false]] }, clinical);
  const { data: post = [] } = useRows<any>('postop_visits', { filters: [['patient_id', 'eq', P.id]] }, clinical);
  const { data: pre = [] } = useRows<any>('preop_assessments', { filters: [['patient_id', 'eq', P.id]] }, clinical);
  const { data: labs = [] } = useRows<any>('lab_results', { select: 'id,date,timepoint,comment,by_name', filters: [['patient_id', 'eq', P.id]] }, clinical);
  const { data: steps = [] } = useRows<any>('visit_steps', { filters: [['patient_id', 'eq', P.id]] });
  const [form, setForm] = useState<string | null>(null);
  const SL: Record<string, string> = { lab: 'Labs', inbody: 'InBody', nurse: 'Nurse', doctor: 'Doctor' };
  const extra = useMemo(() => [...notes.map((n: any) => ({ t: n.t, by: n.by_name, role: 'doctor', ctx: n.context || 'Doctor note', text: n.text })),
    ...post.map((v: any) => ({ t: v.date, by: v.by_name, role: 'doctor', ctx: 'Post-op visit', text: [v.data?.patientIs, v.data?.nb].filter(Boolean).join(' ') })).filter((x: any) => x.text),
    ...pre.map((v: any) => ({ t: v.date, by: v.by_name || v.signed_by, role: 'doctor', ctx: 'Pre-op assessment', text: v.data?.conclusion })).filter((x: any) => x.text),
    ...labs.filter((l: any) => l.comment).map((l: any) => ({ t: l.date, by: l.by_name, role: 'lab', ctx: 'Labs', text: l.comment })),
    ...steps.filter((x: any) => x.note).map((x: any) => ({ t: x.done_at || x.started_at || x.created_at, by: x.by_name, role: x.station === 'lab' ? 'lab' : x.station === 'doctor' ? 'doctor' : 'drassist', ctx: SL[x.station] + ' station', text: x.note }))], [notes, post, pre, labs, steps]);
  return <div>
    {clinicalWrite && <div className="row" style={{ gap: 8, marginBottom: 12 }}><button className="btn" onClick={() => setForm('pre')}><Icon n="file" />Pre-op assessment</button><button className="btn" onClick={() => setForm('post')}><Icon n="file" />Post-op visit</button></div>}
    {form === 'pre' && <PreopModal P={P} onClose={() => setForm(null)} />}{form === 'post' && <PostopModal P={P} onClose={() => setForm(null)} />}
    <PostsFeed P={P} extra={extra} />
  </div>;
}

/* ---------------- files ---------------- */
function Files({ P }: { P: Patient }) {
  const { toast, log } = useApp(); const inv = useInvalidate();
  const { data: files = [] } = useRows<any>('attachments', { filters: [['patient_id', 'eq', P.id]], order: [['date', false]] });
  const [kind, setKind] = useState('Report'); const [busy, setBusy] = useState(false);
  const up = async (fl: FileList | null) => { if (!fl?.length) return; setBusy(true); try { for (const f of Array.from(fl)) { const path = `${P.id}/${Date.now()}-${f.name.replace(/[^\w.\-]/g, '_')}`; const { error } = await supabase.storage.from('patient-files').upload(path, f); if (error) throw error; await insert('attachments', { id: newId('AT'), patient_id: P.id, name: f.name, kind, storage_path: path, size_label: f.size > 1e6 ? (f.size / 1e6).toFixed(1) + ' MB' : Math.round(f.size / 1e3) + ' KB', date: today() }); } log('Uploaded file', P.name); inv('attachments'); toast('Uploaded'); } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); } };
  const open = async (f: any) => { if (!f.storage_path) return toast('This sample file has no stored copy', 'err'); const { data, error } = await supabase.storage.from('patient-files').createSignedUrl(f.storage_path, 300); if (error) return toast(error.message, 'err'); window.open(data.signedUrl, '_blank'); };
  return <div>
    <div className="card fu2-bar"><select value={kind} onChange={e => setKind(e.target.value)}>{['Report', 'Lab result', 'InBody', 'Measurements', 'ID copy', 'Consent', 'Scan', 'Photo', 'Other'].map(k => <option key={k}>{k}</option>)}</select><label className="btn pri" style={{ cursor: 'pointer' }}><Icon n="upload" />{busy ? 'Uploading…' : 'Upload files'}<input type="file" multiple hidden onChange={e => up(e.target.files)} /></label></div>
    <div className="card flush"><div className="tablewrap"><table className="tbl-clean"><thead><tr><th>File</th><th>Type</th><th>Date</th><th>Size</th><th /></tr></thead><tbody>
      {files.map((f: any) => <tr key={f.id}><td><b>{f.name}</b></td><td>{f.kind}</td><td className="small">{fdateY(f.date)}</td><td className="small">{f.size_label}</td><td style={{ textAlign: 'right' }}><button className="btn sm" onClick={() => open(f)}>Open</button></td></tr>)}
      {!files.length && <tr><td colSpan={5}><div className="empty">No files yet</div></td></tr>}</tbody></table></div></div>
  </div>;
}
export { money };

function StagePick({ p, label, cls }: { p: Patient; label: string; cls: string }) {
  const { toast, log } = useApp(); const inv = useInvalidate();
  async function set(v: string) { try { await update('patients', p.id, { stage: v }); log('Changed patient stage', `${p.name} · ${v}`); inv('patients'); toast(`Stage set to ${v}`); } catch (e: any) { toast(e.message, 'err'); } }
  return <label className={'pill stagepick ' + cls} title="Change stage"><select value={p.stage || label} onChange={e => set(e.target.value)}>{PAT_STAGES.map(x => <option key={x}>{x}</option>)}</select></label>;
}
