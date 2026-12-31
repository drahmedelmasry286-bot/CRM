import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../lib/app';
import { useRows } from '../lib/db';
import { nextVisit, patStage } from '../lib/clinic';
import { addDays, age, daysBetween, fdate, hm, nf, today } from '../lib/format';
import { Avatar, CountTabs, Icon, Loading, Search } from '../components/ui';
import { NewPatientModal } from '../components/modals';
import type { Appointment, Patient, Pkg, Task } from '../lib/types';
import { deskOfPatient, DESKS, myDesk } from '../lib/visits';

export default function Patients() {
  const { money, doc, ref, me, role } = useApp(); const nav = useNavigate();
  const { data: pats, isLoading } = useRows<Patient>('patients', { order: [['created_at', false]] });
  const { data: appts = [] } = useRows<Appointment>('appointments', { select: 'id,patient_id,date,time,type,status,package_id,visit_kind' });
  const desk = myDesk(me);
  const { data: pkgs = [] } = useRows<Pkg>('packages', { select: 'id,patient_id,type,status' });
  const { data: tasks = [] } = useRows<Task>('tasks', { select: 'id,patient_id,due,type,status', filters: [['status', 'eq', 'open']] });
  const { data: inb = [] } = useRows('inbody', { select: 'patient_id,date,weight', order: [['date']] });
  const { data: bal = [] } = useRows('patient_accounts', { select: 'patient_id,balance' }, money);
  const [chip, setChip] = useState('all'); const [q, setQ] = useState(''); const [dc, setDc] = useState(role === 'doctor' && me?.doctor_id ? me.doctor_id : ''); const [opened, setOpened] = useState('all'); const [add, setAdd] = useState(false);
  const rows = useMemo(() => (pats || []).map(p => {
    const st = patStage(p, appts, pkgs), w = inb.filter((x: any) => x.patient_id === p.id), cur = w[w.length - 1], pre = st.op ? (w.filter((x: any) => x.date <= st.op!.date).pop() || w[0]) : w[0];
    const nv = nextVisit(p.id, appts), t = tasks.filter(x => x.patient_id === p.id).sort((a, b) => a.due.localeCompare(b.due))[0];
    const nx = [nv && { d: nv.date, main: `${hm(nv.time)} · ${nv.type}` }, t && { d: t.due, main: t.type }].filter(Boolean).sort((a: any, b: any) => a.d.localeCompare(b.d))[0] as any;
    const balance = bal.filter((b: any) => b.patient_id === p.id).reduce((s: number, b: any) => s + Math.max(0, b.balance), 0);
    const att = (t && t.due < today()) || balance > 0 && false;
    return { p, st, cur, pre, nx, balance, att: !!att || (nx && nx.d < today()) };
  }), [pats, appts, pkgs, tasks, inb, bal]);
  const from = opened === 'month' ? today().slice(0, 8) + '01' : opened === '30' ? addDays(today(), -29) : opened === '90' ? addDays(today(), -89) : '';
  const base = rows.filter(r => (!desk || deskOfPatient(r.p as any, appts) === desk) && (!dc || r.p.doctor_id === dc) && (!from || r.p.created_at >= from) && (!q || (r.p.name + r.p.phone + (r.p.file_no || '') + (r.p.national_id || '')).toLowerCase().includes(q.toLowerCase())));
  const cnt = { all: base.length, consult: base.filter(r => r.st.key === 'consult').length, pre: base.filter(r => r.st.key === 'pre').length, post: base.filter(r => r.st.key === 'post').length, att: base.filter(r => r.att).length, bal: base.filter(r => r.balance > 0).length };
  const L = base.filter(r => chip === 'all' || (chip === 'att' ? r.att : chip === 'bal' ? r.balance > 0 : r.st.key === chip));
  if (isLoading) return <Loading />;
  const sd = (d: string) => { const n = daysBetween(today(), d); return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === -1 ? 'Yesterday' : fdate(d); };
  return <div>
    {desk && <div className={'desk-b tone-' + DESKS[desk].tone}><b>Your team: {DESKS[desk].label}</b><span>Only your team's patients are shown</span></div>}
    <div className="fu2-top"><CountTabs value={chip} onChange={setChip} tabs={[['all', 'All files', cnt.all], ['consult', 'Consultation', cnt.consult], ['pre', 'Surgery booked', cnt.pre], ['post', 'Post-op', cnt.post], ['att', 'Need attention', cnt.att, 'bad'], ...(money ? [['bal', 'With balance', cnt.bal, 'bad'] as [string, string, number, string]] : [])]} />
      <button className="btn pri" onClick={() => setAdd(true)}><Icon n="plus" />New patient</button></div>
    <div className="card fu2-bar"><Search value={q} onChange={setQ} placeholder="Name, phone, file number or national ID" />
      <select value={dc} onChange={e => setDc(e.target.value)}><option value="">All doctors</option>{ref.doctors.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
      <select value={opened} onChange={e => setOpened(e.target.value)}><option value="all">Opened any time</option><option value="month">Opened this month</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option></select></div>
    <div className="card flush"><div className="tablewrap"><table className="rt ptbl ptbl2"><colgroup><col /><col style={{ width: '18%' }} /><col style={{ width: '12%' }} /><col style={{ width: '28%' }} />{money && <col style={{ width: '12%' }} />}</colgroup>
      <thead><tr><th>Patient</th><th>Stage</th><th className="n">Weight</th><th style={{ paddingLeft: 32 }}>Next step</th>{money && <th className="n">Balance</th>}</tr></thead><tbody>
        {L.map(({ p, st, cur, pre, nx, balance }) => { const late = nx && nx.d < today(); return <tr key={p.id} className="prow" onClick={() => nav(`/patients/${p.id}`)}>
          <td><div className="pcell"><Avatar name={p.name} size={34} /><div><b className="pnm">{p.name}</b><span>{p.file_no} · {p.gender?.[0]}{p.dob ? ' · ' + age(p.dob) : ''}</span></div></div></td>
          <td><span className={'pill ' + st.cls}>{st.label}</span><span className="pts">{st.op ? `${st.op.type} · day ${daysBetween(st.op.date, today())}` : doc(p.doctor_id).name}</span></td>
          <td className="n">{cur ? <><b>{cur.weight}</b> <small>kg</small>{pre && pre.weight > cur.weight && <span className="pw">−{(pre.weight - cur.weight).toFixed(1)}</span>}</> : <span className="muted">—</span>}</td>
          <td>{nx ? <div className="pnx"><span className={'pnx-d ' + (late ? 'bad' : nx.d === today() ? 'now' : '')}>{late ? 'Overdue' : sd(nx.d)}</span><span className="pnx-t">{nx.main}</span></div> : <span className="pnx-none" style={{ paddingLeft: 16 }}>Nothing booked</span>}</td>
          {money && <td className="n">{balance > 0 ? <><b className="pbal">{nf(balance)}</b> <small>EGP</small></> : <span className="muted">—</span>}</td>}
        </tr>; })}
        {!L.length && <tr><td colSpan={5}><div className="empty">No patients match</div></td></tr>}
      </tbody></table></div></div>
    {add && <NewPatientModal onClose={() => setAdd(false)} onCreated={p => nav(`/patients/${p.id}`)} />}
  </div>;
}
