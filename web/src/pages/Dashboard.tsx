import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../lib/app';
import { useRows } from '../lib/db';
import { inR, perRange, PERIODS, qKind } from '../lib/clinic';
import { fdate, hm, kfmt, sum, today } from '../lib/format';
import { ApptPill, Avatar, Kpis } from '../components/ui';
import type { Appointment, Lead } from '../lib/types';

export default function Dashboard() {
  const { me, money, doc } = useApp(); const nav = useNavigate();
  const [per, setPer] = useState('30d'); const r = perRange(per);
  const { data: leads = [] } = useRows<Lead>('leads', { select: 'id,status,source,created_at', filters: [['created_at', 'gte', r.from]] });
  const { data: appts = [] } = useRows<Appointment>('appointments', { select: 'id,date,time,status,type,name,doctor_id,patient_id,package_id', filters: [['date', 'gte', r.from < today() ? r.from : today()]] });
  const { data: pats = [] } = useRows('patients', { select: 'id,created_at', filters: [['created_at', 'gte', r.from]] });
  const { data: pays = [] } = useRows('payments', { select: 'id,amount,date', filters: [['date', 'gte', r.from]] }, money);
  const { data: bal = [] } = useRows('invoice_balances', { select: 'id,balance' }, money);
  const { data: tasks = [] } = useRows('tasks', { select: 'id,due,status', filters: [['status', 'eq', 'open']] });
  const inP = appts.filter(a => inR(a.date, r)), td = appts.filter(a => a.date === today()).sort((a, b) => a.time.localeCompare(b.time));
  const booked = leads.filter(l => !['New', 'Contacted', 'No answer', 'Not interested', 'Wrong number', 'Thinking', 'Interested'].includes(l.status)).length;
  const srcs: Record<string, number> = {}; leads.forEach(l => { const s = l.source || 'Other'; srcs[s] = (srcs[s] || 0) + 1; });
  const h = new Date().getHours(), greet = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  return <div>
    <div className="pagebar"><div><h2 style={{ margin: 0, fontSize: 22 }}>{greet}, {me?.name.split(' ')[0]}</h2><p className="muted" style={{ margin: '4px 0 0' }}>{td.length} appointments today · {td.filter(a => a.status === 'Arrived').length} waiting · {tasks.filter(t => t.due <= today()).length} follow-ups due</p></div>
      <select className="persel" value={per} onChange={e => setPer(e.target.value)}>{PERIODS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></div>
    <Kpis items={[
      { l: 'New leads', v: leads.length, s: `${leads.length ? Math.round(booked / leads.length * 100) : 0}% booked`, onClick: () => nav('/leads') },
      { l: 'Attended visits', v: inP.filter(a => a.status === 'Done').length, s: `${inP.filter(a => a.status === 'No-show').length} no-shows`, onClick: () => nav('/appointments') },
      { l: 'New patients', v: pats.length, s: 'files opened', onClick: () => nav('/patients') },
      { l: 'Surgeries', v: inP.filter(a => qKind(a) === 'surgery' && a.status === 'Done').length, s: 'done in period', onClick: () => nav('/surgeries') },
      ...(money ? [{ l: 'Collected', v: <>{kfmt(sum(pays, (p: any) => p.amount))} <small>EGP</small></>, s: `${pays.length} payments`, onClick: () => nav('/payments') }, { l: 'Outstanding', v: <>{kfmt(sum(bal.filter((b: any) => b.balance > 0), (b: any) => b.balance))} <small>EGP</small></>, s: 'all open balances', cls: 'bad', onClick: () => nav('/payments') }] : []),
    ]} />
    <div className="grid2" style={{ alignItems: 'start' }}>
      <div className="card flush"><div className="aps-h"><h2>Today's schedule</h2><span className="tcount">{td.length}</span><div className="grow" /><Link className="lnk" to="/appointments">Appointments →</Link></div>
        {td.map(a => <div key={a.id} className="api" style={{ cursor: 'default', gridTemplateColumns: '60px minmax(0,1fr) auto' }}><b>{hm(a.time)}</b><div className="apm"><div><Avatar name={a.name} size={26} /><b>{a.name}</b></div><span>{a.type} · {doc(a.doctor_id).name}</span></div><ApptPill s={a.status} /></div>)}
        {!td.length && <div className="empty small">Nothing booked today</div>}
      </div>
      <div className="card"><div className="card-h"><h2>Leads by source</h2><Link className="lnk" to="/leads">Leads →</Link></div>
        {Object.entries(srcs).sort((a, b) => b[1] - a[1]).map(([s, n]) => <div key={s} className="kvr"><span>{s}</span><b>{n} <span className="muted small">· {Math.round(n / leads.length * 100)}%</span></b></div>)}
        {!leads.length && <div className="empty small">No leads in this period</div>}
        <p className="small muted" style={{ marginTop: 10 }}>{fdate(r.from)} – {fdate(r.to)}</p>
      </div>
    </div>
  </div>;
}
