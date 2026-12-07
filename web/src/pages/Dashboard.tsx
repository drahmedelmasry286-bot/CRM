import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../lib/app';
import { useRows } from '../lib/db';
import { buckets, fmtMin, firstResp, inR, isSurg, kfmt2, metrics, pctOf, perRange2, PERIODS2, sumBy, type DashData, type Metrics, type Range } from '../lib/dash';
import { openOnly, useActionItems, type ActItem } from '../lib/actions';
import { addDays, daysBetween, fdate, hm, money, today } from '../lib/format';
import { ApptPill, Avatar, Icon } from '../components/ui';
import { BookModal } from '../components/modals';
import { WaModal } from '../components/WaModal';
import { BarChart, CH, Delta, Donut, Funnel, HBars, KpiCard, LineChart, MiniBars, RateBar } from '../components/dcharts';
import type { Appointment } from '../lib/types';

type Tab = 'overview' | 'marketing' | 'clinic' | 'patients' | 'finance';
const STATE: { tab: Tab; per: string; doc: string; from?: string; to?: string } = { tab: 'overview', per: '30d', doc: '' };

export default function Dashboard() {
  const app = useApp(); const { me, can, money: moneyOk, clinical, ref } = app; const nav = useNavigate();
  const [st, setSt] = useState(STATE); const set = (p: Partial<typeof st>) => { Object.assign(STATE, p); setSt({ ...STATE }); };
  const [book, setBook] = useState(false);
  const tabs: [Tab, string][] = [['overview', 'Overview']];
  if (can('leads') || can('reports')) tabs.push(['marketing', 'Leads & marketing']);
  if (can('calendar') || can('reception') || can('queue')) tabs.push(['clinic', 'Clinic operations']);
  if (clinical || can('patients')) tabs.push(['patients', 'Patients & outcomes']);
  if (moneyOk) tabs.push(['finance', 'Finance']);
  const tab = tabs.some(t => t[0] === st.tab) ? st.tab : 'overview';
  const r = perRange2(st.per, st.from, st.to); const since = r.prev.from;
  const L = can('leads') || can('reports');
  const { data: leads = [] } = useRows<any>('leads', { select: 'id,name,status,source,agent_id,patient_id,created_at', filters: [['created_at', 'gte', since]] }, L);
  const { data: calls = [] } = useRows<any>('lead_calls', { select: 'lead_id,t,outcome', filters: [['t', 'gte', since]] }, L);
  const { data: appts = [] } = useRows<Appointment>('appointments', { select: 'id,date,time,status,type,name,phone,doctor_id,patient_id,lead_id,package_id,spec' });
  const { data: patients = [] } = useRows<any>('patients', { select: 'id,name,file_no,phone,doctor_id,created_at,medical' });
  const { data: packages = [] } = useRows<any>('packages', { select: 'id,patient_id,service_id,type,created' });
  const { data: invoices = [] } = useRows<any>('invoices', { select: 'id,patient_id,item,doctor_id,price,discount,discount_status,date' }, moneyOk);
  const { data: payments = [] } = useRows<any>('payments', { select: 'id,invoice_id,date,amount,method' }, moneyOk);
  const { data: refunds = [] } = useRows<any>('refunds', { select: 'id,date,amount' }, moneyOk);
  const { data: expenses = [] } = useRows<any>('expenses', { select: 'id,date,amount' }, moneyOk);
  const { data: accts = [] } = useRows<any>('patient_accounts', { select: 'patient_id,balance' }, moneyOk);
  const balances = useMemo(() => accts.filter((a: any) => +a.balance > 0.5).map((a: any) => { const I = invoices.filter((i: any) => i.patient_id === a.patient_id); const last = I.map((i: any) => i.date).sort().pop(); return { id: a.patient_id, patient_id: a.patient_id, doctor_id: I.find((i: any) => i.date === last)?.doctor_id || patients.find((p: any) => p.id === a.patient_id)?.doctor_id || null, date: last || today(), balance: +a.balance }; }), [accts, invoices, patients]);
  const { data: inbody = [] } = useRows<any>('inbody', { select: 'patient_id,date,weight' }, clinical);
  const { data: tasks = [] } = useRows<any>('tasks', { select: 'id,patient_id,due,status,done_at' }, can('followups') || clinical);
  const D: DashData = { leads, calls, appts, patients, packages, invoices, payments, refunds, expenses, balances, inbody, tasks };
  const m = useMemo(() => metrics(D, r, st.doc), [leads, calls, appts, patients, invoices, payments, refunds, expenses, r.from, r.to, st.doc]);
  const p = useMemo(() => metrics(D, r.prev, st.doc), [leads, calls, appts, patients, invoices, payments, refunds, expenses, r.prev.from, r.prev.to, st.doc]);
  const acts = openOnly(useActionItems());
  const h = new Date().getHours(), greet = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  const td = appts.filter(a => a.date === today()), urgent = acts.filter(x => x.pri === 'urgent').length;
  const ctx = { D, r, m, p, doc: st.doc, nav, app, acts };
  return <div>
    <div className="dhead dh2"><div><h2>{greet}, {me?.name.split(' ')[0]}</h2><p className="muted">{td.length} appointments today · {td.filter(a => a.status === 'Arrived').length} waiting in clinic · <Link to="/action">{urgent} urgent action{urgent === 1 ? '' : 's'}</Link></p></div>
      <div className="row" style={{ gap: 8 }}>{can('action') && <button className="btn" onClick={() => nav('/action')}><Icon n="action" />Action center</button>}{can('reports') && <button className="btn" onClick={() => nav('/reports')}><Icon n="reports" />Reports</button>}{can('calendar') && <button className="btn pri" onClick={() => setBook(true)}><Icon n="calendar" />Book appointment</button>}</div></div>
    <div className="dtoolbar"><nav className="tabs">{tabs.map(([k, n]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => set({ tab: k })}>{n}</button>)}</nav>
      <div className="perbar"><select className="persel" aria-label="Period" value={st.per} onChange={e => set({ per: e.target.value })}>{PERIODS2.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
        {st.per === 'custom' && <><input type="date" value={st.from || addDays(today(), -29)} onChange={e => set({ from: e.target.value })} /><span className="muted">to</span><input type="date" value={st.to || today()} onChange={e => set({ to: e.target.value })} /></>}
        <select aria-label="Doctor" value={st.doc} onChange={e => set({ doc: e.target.value })}><option value="">All doctors</option>{ref.doctors.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
        <span className="perlbl"><Icon n="calendar" s={14} />{fdate(r.from)} – {fdate(r.to)}</span></div></div>
    {tab === 'overview' && <Overview {...ctx} />}
    {tab === 'marketing' && <Marketing {...ctx} />}
    {tab === 'clinic' && <Clinic {...ctx} />}
    {tab === 'patients' && <Patients {...ctx} />}
    {tab === 'finance' && <Finance {...ctx} />}
    {book && <BookModal o={{}} onClose={() => setBook(false)} />}
  </div>;
}
interface Ctx { D: DashData; r: Range; m: Metrics; p: Metrics; doc: string; nav: (p: string) => void; app: ReturnType<typeof useApp>; acts: ActItem[] }
const series = (r: Range, fn: (b: { from: string; to: string }) => number) => buckets(r).map(fn);
const go = (nav: Ctx['nav'], path: string) => () => nav(path);
function Card({ title, sub, link, to, children, flush }: { title: string; sub?: string; link?: string; to?: string; children: any; flush?: boolean }) {
  return <div className={'card' + (flush ? ' flush' : '')}><div className={'card-h' + (flush ? ' pad' : '')}><div><h2>{title}</h2>{sub && <p className="small muted">{sub}</p>}</div>{to && <Link className="lnk" to={to}>{link || 'Full report'} →</Link>}</div>{children}</div>;
}
const patOp = (D: DashData, pid: string) => { const s = D.packages.filter(x => x.patient_id === pid && x.type === 'Surgery').map(x => ({ x, a: D.appts.find(a => a.package_id === x.id && a.status === 'Done') })).filter(o => o.a).sort((a, b) => b.a!.date.localeCompare(a.a!.date))[0]; return s ? { svc: s.x.service_id as string, date: s.a!.date } : null; };
function ewlAt(D: DashData, P: any, months: number) {
  const op = patOp(D, P.id); if (!op) return null; const tgt = addDays(op.date, months * 30); if (tgt > today()) return null;
  const w = D.inbody.filter(x => x.patient_id === P.id && x.weight).sort((a, b) => a.date.localeCompare(b.date)); const pre = w.filter(x => x.date <= op.date).slice(-1)[0] || w[0];
  const near = w.filter(x => Math.abs(daysBetween(x.date, tgt)) <= 20).sort((a, b) => Math.abs(daysBetween(a.date, tgt)) - Math.abs(daysBetween(b.date, tgt)))[0];
  if (!pre || !near) return null; const ideal = 25 * Math.pow((+P.medical?.height || 165) / 100, 2); if (+pre.weight <= ideal) return null;
  return (+pre.weight - +near.weight) / (+pre.weight - ideal) * 100;
}
function ActMini({ x, nav }: { x: ActItem; nav: Ctx['nav'] }) {
  return <div className="am" onClick={() => nav(x.go)}><i className={'pr ' + x.pri} /><div style={{ flex: 1, minWidth: 0 }}><b>{x.title}{x.who ? ' · ' + x.who : ''}</b><div className="small muted ell">{x.sub}</div></div><span className={'age ' + x.pri}>{x.age}</span></div>;
}

function Overview({ D, r, m, p, doc, nav, app, acts }: Ctx) {
  const mo = app.money;
  const funnel: [string, number][] = [['Leads', m.leads.length], ['Contacted', m.contacted.length], ['Booked', m.bookedL.length],
    ['Attended', m.leads.filter(l => l.patient_id || D.appts.some(a => a.lead_id === l.id && a.status === 'Done')).length], ['Patient file', m.leads.filter(l => l.patient_id).length],
    ['Surgery', m.leads.filter(l => l.patient_id && D.appts.some(a => a.patient_id === l.patient_id && a.status === 'Done' && isSurg(a))).length]];
  const srcs: Record<string, number> = {}; m.leads.forEach(l => { const s = l.source || 'Other'; srcs[s] = (srcs[s] || 0) + 1; });
  const outstanding = sumBy(D.balances.filter(b => !doc || b.doctor_id === doc), b => Math.max(0, +b.balance));
  const sched = D.appts.filter(a => a.date === today() && (!doc || a.doctor_id === doc)).sort((a, b) => a.time.localeCompare(b.time));
  const docOf = app.doc;
  return <>
    <div className="kgrid">
      <KpiCard l="New leads" v={m.leads.length} d={<Delta cur={m.leads.length} prev={p.leads.length} />} s="vs previous" bars={<MiniBars vals={series(r, b => D.leads.filter(l => inR(l.created_at, b)).length)} />} ic="leads" onClick={go(nav, '/reports?r=lead-sources')} />
      <KpiCard l="Booking rate" v={m.bookRate} u="%" d={<Delta cur={m.bookRate} prev={p.bookRate} />} s={m.bookedL.length + ' booked'} ic="calendar" onClick={go(nav, '/reports?r=lead-sources')} />
      <KpiCard l="Attended visits" v={m.attended.length} d={<Delta cur={m.attended.length} prev={p.attended.length} />} s={'show rate ' + m.showRate + '%'} bars={<MiniBars vals={series(r, b => D.appts.filter(a => inR(a.date, b) && a.status === 'Done' && (!doc || a.doctor_id === doc)).length)} />} ic="reception" onClick={go(nav, '/reports?r=appts')} />
      <KpiCard l="New patients" v={m.newPts.length} d={<Delta cur={m.newPts.length} prev={p.newPts.length} />} s="files opened" ic="patients" onClick={go(nav, '/patients')} />
      <KpiCard l="Surgeries" v={m.surg.length} d={<Delta cur={m.surg.length} prev={p.surg.length} />} s="done in period" ic="sessions" onClick={go(nav, '/surgeries')} />
      {mo && <KpiCard l="Collected" v={kfmt2(m.collected)} u="EGP" d={<Delta cur={m.collected} prev={p.collected} />} s={m.pays.length + ' payments'} bars={<MiniBars c="#5563de" vals={series(r, b => sumBy(m.pays.filter(x => inR(x.date, b)), x => +x.amount))} />} ic="money" onClick={go(nav, '/payments')} />}
      {mo && <KpiCard l="Net cash" v={kfmt2(m.net)} u="EGP" d={<Delta cur={m.net} prev={p.net} />} s="after refunds & expenses" ic="accounting" onClick={go(nav, '/accounting')} />}
      {mo && <KpiCard l="Outstanding" v={kfmt2(outstanding)} u="EGP" s="all open balances" ic="payments" onClick={go(nav, '/payments')} />}
    </div>
    <div className="dgrid g-2-1">
      <Card title="Patient journey" sub="Leads created in this period and how far they got" to="/reports?r=lead-sources"><Funnel steps={funnel} /></Card>
      <Card title="Leads by source" to="/reports?r=lead-sources"><Donut parts={Object.entries(srcs).sort((a, b) => b[1] - a[1]).map(([l, v]) => ({ l, v }))} center="leads" /></Card>
    </div>
    <div className="dgrid g-1-1">
      <div className="card"><div className="card-h"><h2>Today's schedule</h2><Link className="lnk" to="/appointments">Calendar →</Link></div>
        {sched.length ? sched.slice(0, 7).map(a => <div key={a.id} className="srow" style={{ cursor: 'pointer' }} onClick={() => nav(a.patient_id ? `/patients/${a.patient_id}?tab=appts` : '/appointments')}><b className="stime">{hm(a.time)}</b><Avatar name={a.name} size={32} /><div style={{ flex: 1, minWidth: 0 }}><div className="sname">{a.name}</div><div className="small muted">{a.type} · {docOf(a.doctor_id).name}</div></div><ApptPill s={a.status} /></div>) : <div className="empty small">No appointments today</div>}</div>
      <div className="card"><div className="card-h"><h2>Needs your attention</h2><Link className="lnk" to="/action">Action center →</Link></div>
        {acts.length ? acts.slice(0, 6).map(x => <ActMini key={x.id} x={x} nav={nav} />) : <div className="empty small">All caught up</div>}</div>
    </div>
  </>;
}

function Marketing({ D, r, m, p, nav, app }: Ctx) {
  const bk = buckets(r); const srcN = [...new Set(D.leads.map(l => l.source || 'Other'))];
  const bySrc = srcN.map(s => { const ls = m.leads.filter(l => (l.source || 'Other') === s); const b = ls.filter(l => m.bookedL.includes(l)).length; return { s, n: ls.length, c: pctOf(ls.filter(l => m.contacted.includes(l)).length, ls.length), b, br: pctOf(b, ls.length), pts: ls.filter(l => l.patient_id).length }; }).filter(x => x.n).sort((a, b) => b.n - a.n);
  const agents = app.ref.staff.filter(u => u.role === 'agent').map(u => { const ls = m.leads.filter(l => l.agent_id === u.id); const cs = D.calls.filter(c => ls.some(l => l.id === c.lead_id)); const fr = ls.map(l => firstResp(l, D.calls)).filter((x): x is number => x != null).sort((a, b) => a - b); const b = ls.filter(l => m.bookedL.includes(l)).length; return { u, n: ls.length, calls: cs.length, frt: fr.length ? fr[Math.floor(fr.length / 2)] : null, b, br: pctOf(b, ls.length) }; }).sort((a, b) => b.b - a.b);
  const SB: [string, number, number][] = [['Under 5 min', 0, 5], ['5–15 min', 5, 15], ['15–60 min', 15, 60], ['1–4 hours', 60, 240], ['Over 4 hours', 240, 1e9]];
  const sp = SB.map(([l, a, b]) => { const ls = m.leads.filter(x => { const v = firstResp(x, D.calls); return v != null && v >= a && v < b; }); return { l, v: pctOf(ls.filter(x => m.bookedL.includes(x)).length, ls.length), sub: ls.length + ' leads' }; });
  const lost: Record<string, number> = {}; m.leads.filter(l => ['Not interested', 'Wrong number', 'No answer', 'Thinking'].includes(l.status)).forEach(l => { lost[l.status] = (lost[l.status] || 0) + 1; });
  const conv = m.leads.filter(l => l.patient_id).length;
  return <>
    <div className="kgrid">
      <KpiCard l="Leads" v={m.leads.length} d={<Delta cur={m.leads.length} prev={p.leads.length} />} s="vs previous" ic="leads" onClick={go(nav, '/leads')} />
      <KpiCard l="Median first response" v={fmtMin(m.frt)} d={<Delta cur={m.frt} prev={p.frt} lower />} s="target under 15 min" ic="clock" onClick={go(nav, '/lead-ops')} />
      <KpiCard l="Contact rate" v={m.contactRate} u="%" d={<Delta cur={m.contactRate} prev={p.contactRate} />} s={m.contacted.length + ' reached'} ic="phone" onClick={go(nav, '/lead-ops')} />
      <KpiCard l="Booking rate" v={m.bookRate} u="%" d={<Delta cur={m.bookRate} prev={p.bookRate} />} s={m.bookedL.length + ' booked'} ic="calendar" onClick={go(nav, '/leads')} />
      <KpiCard l="Became patients" v={conv} d={<Delta cur={conv} prev={p.leads.filter(l => l.patient_id).length} />} s={pctOf(conv, m.leads.length) + '% of leads'} ic="patients" onClick={go(nav, '/patients')} />
      <KpiCard l="Not called yet" v={m.leads.filter(l => !D.calls.some(c => c.lead_id === l.id) && l.status === 'New').length} s="new leads waiting" ic="flag" onClick={go(nav, '/lead-ops')} />
    </div>
    <div className="card" style={{ marginBottom: 16 }}><div className="card-h"><div><h2>Leads over time</h2><p className="small muted">By source</p></div><Link className="lnk" to="/leads">Lead list →</Link></div>
      <BarChart stacked h={230} labels={bk.map(b => b.l)} series={srcN.map((s, i) => ({ n: s, c: CH[i % CH.length], vals: bk.map(b => m.leads.filter(l => (l.source || 'Other') === s && inR(l.created_at, b)).length) })).filter(s => sumBy(s.vals, v => v || 0))} /></div>
    <div className="card flush" style={{ marginBottom: 16 }}><div className="card-h pad"><div><h2>Source performance</h2><p className="small muted">Which channels bring patients, not just leads</p></div></div>
      <div className="tablewrap"><table className="rt"><thead><tr><th>Source</th><th className="n">Leads</th><th className="n">Reached</th><th className="n">Booked</th><th className="n">Booking rate</th><th className="n">Patients</th></tr></thead><tbody>
        {bySrc.map(x => <tr key={x.s}><td><b>{x.s}</b></td><td className="n">{x.n}</td><td className="n">{x.c}%</td><td className="n">{x.b}</td><td className="n"><RateBar v={x.br} /></td><td className="n">{x.pts}</td></tr>)}</tbody></table></div></div>
    <div className="dgrid g-1-1">
      <div className="card flush"><div className="card-h pad"><h2>Call center leaderboard</h2><Link className="lnk" to="/lead-ops">Agents →</Link></div><div className="tablewrap"><table className="rt"><thead><tr><th>Agent</th><th className="n">Leads</th><th className="n">Calls</th><th className="n">First response</th><th className="n">Booked</th><th className="n">Rate</th></tr></thead><tbody>
        {agents.map((x, i) => <tr key={x.u.id}><td><div className="row" style={{ gap: 8 }}><Avatar name={x.u.name} size={28} /><b>{x.u.name}</b>{i === 0 && x.b > 0 && <span className="pill p-good">Top</span>}</div></td><td className="n">{x.n}</td><td className="n">{x.calls}</td><td className={'n ' + ((x.frt || 0) > 60 ? 'tbad' : '')}>{fmtMin(x.frt)}</td><td className="n">{x.b}</td><td className="n">{x.br}%</td></tr>)}</tbody></table></div></div>
      <Card title="Speed to lead" sub="Booking rate by how fast the first call happened"><HBars rows={sp} pct c="#5563de" /></Card>
    </div>
    <Card title="Why leads don't book" sub="Leads in this period that haven't booked, by status"><HBars rows={Object.entries(lost).sort((a, b) => b[1] - a[1]).map(([l, v]) => ({ l, v }))} c="#f6c98a" /></Card>
  </>;
}

function Clinic({ D, r, m, p, doc, nav, app }: Ctx) {
  const bk = buckets(r); const STS: [string, string][] = [['Done', '#a8d88f'], ['No-show', '#f5b7c0'], ['Cancelled', '#e3e5ee'], ['Booked', '#a9cdf5'], ['Confirmed', '#8fd3c4']];
  const dOk = (a: Appointment) => !doc || a.doctor_id === doc;
  const all = D.appts.filter(a => inR(a.date, r) && dOk(a)); const T = today();
  const ahead = D.appts.filter(a => a.date > T && a.date <= addDays(T, 7) && dOk(a) && ['Booked', 'Confirmed'].includes(a.status)).length;
  const unconf = D.appts.filter(a => a.date === addDays(T, 1) && a.status === 'Booked').length;
  const docCap = (dId: string) => { const d = app.doc(dId); let tot = 0; for (let i = 0; i < r.days; i++) { const x = addDays(r.from, i); if (x > T) break; const dow = String(new Date(x + 'T00:00').getDay()); const hh = (d.schedule?.appt?.days ?? d.week ?? {})[dow]; const h0 = hh === undefined ? [d.start_hour, d.end_hour] : hh; if (h0) tot += Math.max(0, (h0[1] - h0[0]) * 2); } return Math.round(tot); };
  const docs = app.ref.doctors.filter(d => !doc || d.id === doc).map(d => { const a = m.appts.filter(x => x.doctor_id === d.id); const c = docCap(d.id); return { d, n: a.length, done: a.filter(x => x.status === 'Done').length, ns: pctOf(a.filter(x => x.status === 'No-show').length, a.filter(x => ['Done', 'No-show'].includes(x.status)).length), surg: a.filter(x => x.status === 'Done' && isSurg(x)).length, util: pctOf(a.filter(x => x.status !== 'Cancelled').length, c), rev: sumBy(m.pays.filter(x => x.inv.doctor_id === d.id), x => +x.amount) }; });
  const util = pctOf(m.appts.filter(x => x.status !== 'Cancelled').length, sumBy(app.ref.doctors.filter(d => !doc || d.id === doc), d => docCap(d.id)));
  const types: Record<string, number> = {}; m.appts.forEach(a => { types[a.type] = (types[a.type] || 0) + 1; });
  const DOW2 = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu']; const dayIdx = (d: string) => ({ 6: 0, 0: 1, 1: 2, 2: 3, 3: 4, 4: 5 } as Record<number, number>)[new Date(d + 'T00:00').getDay()];
  const hours = [10, 11, 12, 13, 14, 15, 16, 17, 18, 19]; const hmap: Record<string, number> = {}; m.appts.forEach(a => { const di = dayIdx(a.date), hh = +a.time.slice(0, 2); if (di == null) return; const k = di + '-' + hh; hmap[k] = (hmap[k] || 0) + 1; }); const hmx = Math.max(1, ...Object.values(hmap));
  return <>
    <div className="kgrid">
      <KpiCard l="Appointments" v={m.appts.length} d={<Delta cur={m.appts.length} prev={p.appts.length} />} s="scheduled in period" ic="calendar" onClick={go(nav, '/appointments')} />
      <KpiCard l="Attended" v={m.attended.length} d={<Delta cur={m.attended.length} prev={p.attended.length} />} s="visits done" ic="check" onClick={go(nav, '/appointments')} />
      <KpiCard l="Show rate" v={m.showRate} u="%" d={<Delta cur={m.showRate} prev={p.showRate} />} s={m.noshow.length + ' no-shows'} ic="reception" />
      <KpiCard l="Cancelled" v={m.cancelled.length} d={<Delta cur={m.cancelled.length} prev={p.cancelled.length} lower />} s="in period" ic="x" />
      <KpiCard l="Doctor utilization" v={util} u="%" s="booked vs available slots" ic="queue" onClick={go(nav, '/schedules')} />
      <KpiCard l="Avg visits / day" v={(m.attended.length / Math.max(1, Math.min(r.days, daysBetween(r.from, T) + 1))).toFixed(1)} s="attended" ic="activity" />
      <KpiCard l="Booked next 7 days" v={ahead} s="upcoming" ic="clock" onClick={go(nav, '/appointments')} />
      <KpiCard l="Tomorrow unconfirmed" v={unconf} s="send reminder" ic="whatsapp" onClick={go(nav, '/action?cat=Reception')} />
    </div>
    <div className="card" style={{ marginBottom: 16 }}><div className="card-h"><h2>Appointments by outcome</h2></div>
      <BarChart stacked h={230} labels={bk.map(b => b.l)} series={STS.map(([s, c]) => ({ n: s, c, vals: bk.map(b => all.filter(a => a.status === s && inR(a.date, b)).length) })).filter(s => sumBy(s.vals, v => v || 0))} /></div>
    <div className="card flush" style={{ marginBottom: 16 }}><div className="card-h pad"><h2>Doctors</h2><Link className="lnk" to="/schedules">Schedules →</Link></div><div className="tablewrap"><table className="rt"><thead><tr><th>Doctor</th><th className="n">Appointments</th><th className="n">Attended</th><th className="n">No-show</th><th className="n">Surgeries</th><th className="n">Utilization</th>{app.money && <th className="n">Collected</th>}</tr></thead><tbody>
      {docs.map(x => <tr key={x.d.id}><td><div className="row" style={{ gap: 8 }}><Avatar name={x.d.name} size={28} /><b>{x.d.name}</b></div></td><td className="n">{x.n}</td><td className="n">{x.done}</td><td className={'n ' + (x.ns > 20 ? 'tbad' : '')}>{x.ns}%</td><td className="n">{x.surg}</td><td className="n"><RateBar v={x.util} /></td>{app.money && <td className="n">{money(x.rev)}</td>}</tr>)}</tbody></table></div></div>
    <div className="dgrid g-1-1">
      <div className="card"><div className="card-h"><div><h2>Busiest hours</h2><p className="small muted">Appointments by weekday and hour</p></div></div>
        <div className="heat"><div />{hours.map(hh => <span key={hh}>{hh}</span>)}{DOW2.map((d, di) => [<span key={d} className="hd">{d}</span>, ...hours.map(hh => { const v = hmap[di + '-' + hh] || 0; return <i key={d + hh} style={{ background: `rgba(85,99,222,${v ? 0.12 + 0.88 * v / hmx : 0.04})` }} title={`${d} ${hh}:00 · ${v} appointments`}>{v || ''}</i>; })])}</div></div>
      <Card title="Visit types"><Donut parts={Object.entries(types).sort((a, b) => b[1] - a[1]).map(([l, v]) => ({ l, v }))} center="visits" /></Card>
    </div>
  </>;
}

function Patients({ D, r, m, p, doc, nav, app, acts }: Ctx) {
  const clinical = app.clinical; const T = today(); const [wa, setWa] = useState<string | null>(null);
  const pts = D.patients.filter(x => !doc || x.doctor_id === doc);
  const svcName = (id: string) => app.ref.services.find(s => s.id === id)?.name || 'Surgery';
  const stages: Record<string, number> = { 'Consultation only': 0, 'Surgery booked': 0, 'Post-op 0–3 m': 0, 'Post-op 3–6 m': 0, 'Post-op 6–12 m': 0, 'Post-op 12 m+': 0 };
  pts.forEach(P => { const op = patOp(D, P.id); if (op) { const d = daysBetween(op.date, T); stages[d < 90 ? 'Post-op 0–3 m' : d < 180 ? 'Post-op 3–6 m' : d < 365 ? 'Post-op 6–12 m' : 'Post-op 12 m+']++; } else if (D.packages.some(x => x.patient_id === P.id && x.type === 'Surgery')) stages['Surgery booked']++; else stages['Consultation only']++; });
  const active = pts.filter(P => D.appts.some(a => a.patient_id === P.id && a.date <= T && daysBetween(a.date, T) <= 90 && a.status === 'Done')).length;
  const e3 = pts.map(P => ewlAt(D, P, 3)).filter((x): x is number => x != null), e6 = pts.map(P => ewlAt(D, P, 6)).filter((x): x is number => x != null);
  const curve = [1, 2, 3, 4, 5, 6].map(mo => { const v = pts.map(P => ewlAt(D, P, mo)).filter((x): x is number => x != null); return v.length ? +(sumBy(v, x => x) / v.length).toFixed(1) : null; });
  const tasks = D.tasks.filter(t => inR(t.due, r) && t.due <= T && (!doc || pts.some(P => P.id === t.patient_id)));
  const onTime = tasks.filter(t => t.status === 'done' && (!t.done_at || t.done_at.slice(0, 10) <= addDays(t.due, 1))).length;
  const lost = pts.filter(P => { const op = patOp(D, P.id); if (!op) return false; const last = D.appts.filter(a => a.patient_id === P.id && a.status === 'Done').map(a => a.date).sort().pop(); return daysBetween(last || op.date, T) > 60; });
  const surgT: Record<string, number> = {}; D.appts.filter(a => a.status === 'Done' && isSurg(a) && inR(a.date, r) && (!doc || a.doctor_id === doc)).forEach(a => { const ps = D.packages.find(x => x.id === a.package_id); const n = ps ? svcName(ps.service_id) : 'Surgery'; surgT[n] = (surgT[n] || 0) + 1; });
  const surgCard = <Card title="Surgeries by type" to="/surgeries" link="Surgeries"><Donut parts={Object.entries(surgT).map(([l, v]) => ({ l, v }))} center="surgeries" /></Card>;
  return <>
    <div className="kgrid">
      <KpiCard l="Active patients" v={active} s="visited in last 90 days" ic="patients" onClick={go(nav, '/patients')} />
      <KpiCard l="New patient files" v={m.newPts.length} d={<Delta cur={m.newPts.length} prev={p.newPts.length} />} s="in period" ic="plus" onClick={go(nav, '/patients')} />
      <KpiCard l="Surgeries" v={m.surg.length} d={<Delta cur={m.surg.length} prev={p.surg.length} />} s="done in period" ic="sessions" onClick={go(nav, '/surgeries')} />
      {clinical && <KpiCard l="Excess weight lost · 3 m" v={e3.length ? Math.round(sumBy(e3, x => x) / e3.length) : '—'} u="%" s={e3.length + ' patients'} ic="target" />}
      {clinical && <KpiCard l="Excess weight lost · 6 m" v={e6.length ? Math.round(sumBy(e6, x => x) / e6.length) : '—'} u="%" s={e6.length + ' patients'} ic="target" />}
      <KpiCard l="Follow-ups on time" v={pctOf(onTime, tasks.length)} u="%" s={`${onTime} of ${tasks.length} due`} ic="followups" onClick={go(nav, '/followups')} />
      {clinical && <KpiCard l="Labs overdue" v={acts.filter(x => x.id.startsWith('cl-')).length} s="patients" ic="flag" onClick={go(nav, '/action?cat=Clinical')} />}
      {clinical && <KpiCard l="Abnormal labs" v={acts.filter(x => x.id.startsWith('cb-')).length} s="latest result out of range" ic="flag" onClick={go(nav, '/action?cat=Clinical')} />}
      {!clinical && <KpiCard l="Post-op drifting" v={lost.length} s="no visit in 60 days" ic="flag" />}
    </div>
    <div className="dgrid g-1-1">
      <div className="card"><div className="card-h"><div><h2>Where patients are</h2><p className="small muted">All patient files by stage</p></div><Link className="lnk" to="/patients">Patient files →</Link></div><HBars rows={Object.entries(stages).map(([l, v], i) => ({ l, v, c: CH[i] }))} /></div>
      {clinical ? <Card title="Average excess weight lost" sub="By months after surgery, all operated patients"><LineChart labels={['1 m', '2 m', '3 m', '4 m', '5 m', '6 m']} series={[{ n: '%EWL', c: '#5563de', vals: curve }]} unit="%" h={210} dp={1} /></Card> : surgCard}
    </div>
    <div className="dgrid g-1-1">
      {clinical && surgCard}
      <div className="card"><div className="card-h"><div><h2>Post-op patients drifting away</h2><p className="small muted">No visit in the last 60 days</p></div><span className={'pill ' + (lost.length ? 'p-warn' : 'p-good')}>{lost.length}</span></div>
        {lost.slice(0, 6).map(P => { const op = patOp(D, P.id)!; return <div key={P.id} className="srow" style={{ cursor: 'pointer' }} onClick={() => nav(`/patients/${P.id}`)}><Avatar name={P.name} size={30} /><div style={{ flex: 1 }}><div className="sname">{P.name}</div><div className="small muted">{svcName(op.svc)} · {fdate(op.date)}</div></div><button className="btn sm" onClick={e => { e.stopPropagation(); setWa(P.id); }}><Icon n="whatsapp" />Remind</button></div>; })}
        {!lost.length && <div className="empty small">Everyone is on schedule</div>}</div>
    </div>
    {wa && (() => { const P = D.patients.find(x => x.id === wa); return P ? <WaModal name={P.name} phone={P.phone} onClose={() => setWa(null)} /> : null; })()}
  </>;
}

function Finance({ D, r, m, p, doc, nav }: Ctx) {
  const bk = buckets(r); const T = today();
  const meth: Record<string, number> = {}; m.pays.forEach(x => { const k = x.method || 'Other'; meth[k] = (meth[k] || 0) + +x.amount; });
  const svcR: Record<string, number> = {}; m.pays.forEach(x => { const k = x.inv.item || '—'; svcR[k] = (svcR[k] || 0) + +x.amount; });
  const open = D.balances.filter(i => +i.balance > 0 && (!doc || i.doctor_id === doc));
  const AG: [string, number, number][] = [['0–30 days', 0, 30], ['31–60 days', 31, 60], ['61–90 days', 61, 90], ['Over 90 days', 91, 1e9]];
  const aging = AG.map(([l, a, b], i) => ({ l, v: sumBy(open.filter(x => { const d = daysBetween(x.date, T); return d >= a && d <= b; }), x => +x.balance), c: ['#a8d88f', '#f6c98a', '#f5b7c0', '#e5566b'][i] }));
  const debt: Record<string, number> = {}; open.forEach(i => { debt[i.patient_id] = (debt[i.patient_id] || 0) + +i.balance; });
  const pat = (id: string) => D.patients.find(x => x.id === id) || { name: '—', file_no: '' };
  return <>
    <div className="kgrid">
      <KpiCard l="Collected" v={kfmt2(m.collected)} u="EGP" d={<Delta cur={m.collected} prev={p.collected} />} s={m.pays.length + ' payments'} ic="money" onClick={go(nav, '/payments')} />
      <KpiCard l="Invoiced" v={kfmt2(m.invoiced)} u="EGP" d={<Delta cur={m.invoiced} prev={p.invoiced} />} s={m.invs.length + ' invoices'} ic="payments" onClick={go(nav, '/payments')} />
      <KpiCard l="Discounts given" v={kfmt2(m.discounts)} u="EGP" d={<Delta cur={m.discounts} prev={p.discounts} lower />} s={pctOf(m.discounts, m.invoiced + m.discounts) + '% of gross'} ic="flag" onClick={go(nav, '/payments?tab=disc')} />
      <KpiCard l="Refunds" v={kfmt2(m.refundT)} u="EGP" d={<Delta cur={m.refundT} prev={p.refundT} lower />} s={m.refunds.length + ' refunds'} ic="refresh" onClick={go(nav, '/accounting')} />
      <KpiCard l="Expenses" v={kfmt2(m.expT)} u="EGP" d={<Delta cur={m.expT} prev={p.expT} lower />} s={m.exps.length + ' entries'} ic="accounting" onClick={go(nav, '/accounting')} />
      <KpiCard l="Net cash" v={kfmt2(m.net)} u="EGP" d={<Delta cur={m.net} prev={p.net} />} s="collected − refunds − expenses" ic="activity" onClick={go(nav, '/accounting')} />
      <KpiCard l="Outstanding" v={kfmt2(sumBy(open, x => +x.balance))} u="EGP" s={open.length + ' open invoices'} ic="payments" onClick={go(nav, '/payments')} />
      <KpiCard l="Average payment" v={m.pays.length ? kfmt2(m.collected / m.pays.length) : '—'} u="EGP" s="per transaction" ic="money" />
    </div>
    <div className="card" style={{ marginBottom: 16 }}><div className="card-h"><div><h2>Collections over time</h2><p className="small muted">By payment method</p></div><Link className="lnk" to="/accounting">Daily ledger →</Link></div>
      <BarChart stacked isMoney h={230} labels={bk.map(b => b.l)} series={Object.keys(meth).map((k, i) => ({ n: k, c: CH[i % CH.length], vals: bk.map(b => sumBy(m.pays.filter(x => (x.method || 'Other') === k && inR(x.date, b)), x => +x.amount)) }))} /></div>
    <div className="dgrid g-1-1">
      <Card title="By method" to="/payments" link="Payments"><Donut isMoney center="EGP" parts={Object.entries(meth).sort((a, b) => b[1] - a[1]).map(([l, v]) => ({ l, v }))} /></Card>
      <Card title="By service"><HBars isMoney c="#a8d88f" rows={Object.entries(svcR).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([l, v]) => ({ l, v }))} /></Card>
    </div>
    <div className="dgrid g-1-1">
      <Card title="Money owed by age" sub="All open balances"><HBars isMoney rows={aging} /></Card>
      <div className="card"><div className="card-h"><h2>Largest balances</h2><Link className="lnk" to="/payments">Invoices →</Link></div>
        {Object.entries(debt).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([pid, v]) => <div key={pid} className="srow" style={{ cursor: 'pointer' }} onClick={() => nav(`/patients/${pid}?tab=billing`)}><Avatar name={pat(pid).name} size={30} /><div style={{ flex: 1 }}><div className="sname">{pat(pid).name}</div><div className="small muted">File {pat(pid).file_no}</div></div><b>{money(v)}</b><button className="btn sm" onClick={e => { e.stopPropagation(); nav(`/patients/${pid}?tab=billing`); }}>Collect</button></div>)}
        {!Object.keys(debt).length && <div className="empty small">No open balances</div>}</div>
    </div>
  </>;
}
