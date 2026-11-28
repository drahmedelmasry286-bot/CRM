import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { account } from '../lib/clinic';
import { PickThenPay, RefundModal } from './Payments';
import { useApp } from '../lib/app';
import { insert, newId, upsertClosing, useInvalidate, useRows } from '../lib/dbx';
import { addDays, fdate, fdateY, money, nf, sum, today } from '../lib/format';
import { Field, Icon, Modal } from '../components/ui';
import { useUrlParam } from '../lib/urlparam';

const AC_PER: [string, string][] = [['today', 'Today'], ['7', '7 days'], ['30', '30 days'], ['60', '60 days'], ['365', '365 days'], ['mtd', 'Month to date'], ['qtd', 'Quarter to date'], ['ytd', 'Year to date'], ['all', 'All time']];
const perFrom = (k: string) => { const T = today(); if (k === 'today') return T; if (k === 'mtd') return T.slice(0, 8) + '01'; if (k === 'qtd') { const m = +T.slice(5, 7), q = Math.floor((m - 1) / 3) * 3 + 1; return T.slice(0, 5) + String(q).padStart(2, '0') + '-01'; } if (k === 'ytd') return T.slice(0, 4) + '-01-01'; if (k === 'all') return '2000-01-01'; return addDays(T, -(+k - 1)); };
const GROUP: [string, string, (m: string) => boolean][] = [['cash', 'Cash', m => m === 'Cash'], ['card', 'Card', m => m === 'Card'], ['online', 'InstaPay & bank', m => /insta|bank|transfer|wallet|vodafone/i.test(m)], ['bnpl', 'Valu, Souhoola, Aman & other BNPL', m => /valu|souhoola|aman|sympl|contact|forsa|bnpl/i.test(m)], ['inst', 'Clinic installments', m => /install/i.test(m)]];
const grpOf = (m?: string | null) => (GROUP.find(g => g[2](m || '')) || GROUP[0])[0];
let TAB = 'overview', PER = '30';

export default function Accounting() {
  const { ref, me, toast, log } = useApp(); const inv = useInvalidate(); const nav = useNavigate();
  const [tab, setTabS] = useState(TAB); const setTab = (t: string) => { TAB = t; setTabS(t); };
  const [per, setPerS] = useState(PER); const setPer = (p: string) => { PER = p; setPerS(p); };
  const [m, setM] = useState(''); useUrlParam('new', v => setM(v === '1' ? 'expense' : v)); useUrlParam('tab', v => setTab(v));
  const [lf, setLf] = useState(addDays(today(), -29)); const [lt, setLt] = useState(today());
  const from = perFrom(per);
  const { data: pays = [] } = useRows<any>('payments', { order: [['date', false]] });
  const { data: refs = [] } = useRows<any>('refunds', { order: [['date', false]] });
  const { data: exps = [] } = useRows<any>('expenses', { order: [['date', false]] });
  const { data: deps = [] } = useRows<any>('deposits', { order: [['date', false]] });
  const { data: invs = [] } = useRows<any>('invoice_balances', {});
  const { data: plan = [] } = useRows<any>('installments', { filters: [['paid_on', 'is', null]] });
  const { data: pkgs = [] } = useRows<any>('packages', { select: 'id,patient_id,invoice_id,type,session_count' });
  const { data: appts = [] } = useRows<any>('appointments', { select: 'id,patient_id,package_id,status,type,date' });
  const { data: pats = [] } = useRows<any>('patients', { select: 'id,name' });
  const { data: closings = [] } = useRows<any>('day_closings', { order: [['date', false]], limit: 30 });
  const pn = (id: string) => pats.find((p: any) => p.id === id)?.name || '—';
  const invOf = (id: string) => invs.find((i: any) => i.id === id);
  const P = pays.filter((p: any) => p.date >= from), R = refs.filter((x: any) => x.date >= from), E = exps.filter((x: any) => x.date >= from);
  const tot = sum(P, (p: any) => +p.amount), rf = sum(R, (x: any) => +x.amount), ex = sum(E, (x: any) => +x.amount);
  const openBal = sum(invs, (i: any) => Math.max(0, +i.balance));
  const byG = GROUP.map(([g, l]) => ({ l, v: sum(P.filter((p: any) => grpOf(p.method) === g), (p: any) => +p.amount) }));
  const deptOf = (p: any) => { const i = invOf(p.invoice_id); const k = pkgs.find((x: any) => x.invoice_id === i?.id); const svc = ref.services.find(s => s.name === i?.item || s.id === k?.service_id); return svc?.spec || ref.doctors.find(d => d.id === i?.doctor_id)?.specs[0] || ''; };
  const byD = ref.specs.map(s => ({ l: s.name, v: sum(P.filter((p: any) => deptOf(p) === s.id), (p: any) => +p.amount) })).filter(x => x.v);
  const byE = Object.entries(E.reduce((o: any, e: any) => { const k = e.type || 'Other'; o[k] = (o[k] || 0) + +e.amount; return o; }, {})).map(([l, v]: any) => ({ l, v }));
  const owed = useMemo(() => { let due = 0, fut = 0, credit = 0; [...new Set(invs.map((i: any) => i.patient_id))].forEach(pid => { const I = invs.filter((i: any) => i.patient_id === pid); const a = account(I, pays.filter((p: any) => I.some((i: any) => i.id === p.invoice_id)), refs.filter((x: any) => x.patient_id === pid), pkgs.filter((k: any) => k.patient_id === pid), appts.filter((x: any) => x.patient_id === pid), []); due += a.dueNow; fut += a.future; credit += a.credit; }); return { due, fut, credit }; }, [invs, pays, refs, pkgs, appts]);
  const ovd = plan.filter((p: any) => p.due < today()), soon = plan.filter((p: any) => p.due >= today() && p.due <= addDays(today(), 30));
  const left = (p: any) => +p.amount - +(p.paid_part || 0);
  const bars = (rows: { l: string; v: number }[], col?: string, full?: boolean) => { const mx = Math.max(1, ...rows.map(x => x.v)); return <div className="bars">{rows.map(x => <div key={x.l} className="barrow"><span className="small">{x.l}</span><div className="track"><i style={{ width: x.v / mx * 100 + '%', ...(col ? { background: col } : {}) }} /></div><span className="num small">{full ? x.v.toLocaleString() : Math.round(x.v / 1000) + 'k'}</span></div>)}{!rows.length && <div className="small muted">Nothing in this period</div>}</div>; };
  // ledger
  const days: string[] = []; for (let d = lf; d <= lt; d = addDays(d, 1)) days.push(d);
  let run = 0; const led = days.map(d => { const p = pays.filter((x: any) => x.date === d); const g = (k: string[]) => sum(p.filter((x: any) => k.includes(grpOf(x.method))), (x: any) => +x.amount); const r: any = { d, cash: g(['cash']), card: g(['card']), online: g(['online']), bnpl: g(['bnpl', 'inst']), ref: sum(refs.filter((x: any) => x.date === d), (x: any) => +x.amount), exp: sum(exps.filter((x: any) => x.date === d), (x: any) => +x.amount) }; r.net = r.cash + r.card + r.online + r.bnpl - r.ref - r.exp; run += r.net; r.run = run; return r; }).filter(r => r.cash || r.card || r.online || r.bnpl || r.ref || r.exp).reverse();
  const LT = (k: string) => sum(led, (r: any) => r[k]);
  // closing
  const todayPays = pays.filter((p: any) => p.date === today()); const tm: Record<string, number> = {}; todayPays.forEach((p: any) => { tm[p.method || 'Other'] = (tm[p.method || 'Other'] || 0) + +p.amount; });
  const closed = closings.find((c: any) => c.date === today());
  const close = async () => { try { await upsertClosing({ date: today(), data: { byMethod: tm, total: sum(todayPays, (p: any) => +p.amount), count: todayPays.length }, by_name: me?.name }); log('Closed the day', money(sum(todayPays, (p: any) => +p.amount))); inv('day_closings'); toast('Day closed'); } catch (e: any) { toast(e.message, 'err'); } };
  const tabs: [string, string][] = [['overview', 'Overview'], ['ledger', 'Daily ledger'], ['expenses', 'Expenses'], ['refunds', 'Refunds'], ['deposits', 'Bank deposits'], ['closing', 'Daily closing']];
  return <div>
    <div className="pagehead"><div className="phic"><Icon n="accounting" s={22} /></div><div><h2>Accounting</h2><p>Collections, refunds, expenses, bank deposits and the daily cash closing.</p></div>
      <div className="row"><button className="btn" onClick={() => setM('expense')}><Icon n="plus" />Expense</button><button className="btn" onClick={() => setM('refund')}><Icon n="plus" />Refund</button><button className="btn" onClick={() => setM('deposit')}><Icon n="plus" />Bank deposit</button><button className="btn pri" onClick={() => setM('pay')}><Icon n="money" />Record payment</button></div></div>
    <div className="tabs">{tabs.map(([k, n]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{n}</button>)}</div>
    {tab === 'overview' && <>
      <div className="filters" style={{ marginBottom: 12 }}><div className="seg">{AC_PER.map(([k, n]) => <button key={k} className={per === k ? 'on' : ''} onClick={() => setPer(k)}>{n}</button>)}</div></div>
      <div className="grid g4" style={{ marginBottom: 14 }}>
        <div className="card kpi kpi2 tone-green"><div className="kic"><Icon n="money" s={18} /></div><div className="l">Total collected</div><div className="v num" style={{ fontSize: 20 }}>{money(tot)}</div><div className="s">{P.length} payments</div></div>
        <div className="card kpi kpi2 tone-red"><div className="kic"><Icon n="payments" s={18} /></div><div className="l">Refunds</div><div className="v num" style={{ fontSize: 20, color: 'var(--bad)' }}>{money(rf)}</div><div className="s">{R.length} refunds</div></div>
        <div className="card kpi kpi2 tone-red"><div className="kic"><Icon n="payments" s={18} /></div><div className="l">Expenses</div><div className="v num" style={{ fontSize: 20 }}>{money(ex)}</div><div className="s">{E.length} entries</div></div>
        <div className="card kpi kpi2 tone-green"><div className="kic"><Icon n="money" s={18} /></div><div className="l">Net (collected − refunds − expenses)</div><div className="v num" style={{ fontSize: 20, color: tot - rf - ex >= 0 ? 'var(--good)' : 'var(--bad)' }}>{money(tot - rf - ex)}</div><div className="s">{money(openBal)} still owed by patients</div></div></div>
      <div className="grid g3"><div className="card"><h2 style={{ marginBottom: 12 }}>Collected by method</h2>{bars(byG)}</div><div className="card"><h2 style={{ marginBottom: 12 }}>Collected by department</h2>{bars(byD)}</div><div className="card"><h2 style={{ marginBottom: 12 }}>Expenses by type</h2>{bars(byE, 'var(--muted)', true)}</div></div>
      <div className="card" style={{ marginTop: 14 }}><div className="card-h"><div><h2>Owed by patients</h2><p className="small muted" style={{ margin: '2px 0 0' }}>As of today, from every patient account</p></div><a className="lnk" href="/payments?tab=accounts" onClick={e => { e.preventDefault(); nav('/payments?tab=accounts'); }}>Patient accounts →</a></div>
        <div className="actiles a5">{[['Due now', owed.due, 'For sessions already done', 'r'], ['For upcoming sessions', owed.fut, 'Not due yet', ''], ['Installments overdue', sum(ovd, left), ovd.length + ' installments', 'w'], ['Installments next 30 days', sum(soon, left), soon.length + ' installments', ''], ['Patient credit', owed.credit, 'Paid ahead, not used yet', 'g']].map(([l, v, s2, c]: any) => <div key={l} className={'act ' + c}><span>{l}</span><b>{nf(v)}</b><em>{s2}</em></div>)}</div></div>
    </>}
    {tab === 'ledger' && <><div className="filters" style={{ marginBottom: 12 }}><label className="small muted">From</label><input type="date" value={lf} onChange={e => setLf(e.target.value)} style={{ width: 'auto' }} /><label className="small muted">to</label><input type="date" value={lt} max={today()} onChange={e => setLt(e.target.value)} style={{ width: 'auto' }} /><button className="btn sm" onClick={() => { setLf(addDays(today(), -29)); setLt(today()); }}>Last 30 days</button></div>
      <div className="card flush"><div className="tablewrap"><table><thead><tr><th>Date</th><th>Cash</th><th>Card</th><th>InstaPay & bank</th><th>BNPL & installments</th><th>Refunds</th><th>Expenses</th><th>Net</th><th>Running balance</th></tr></thead><tbody>
        {led.map((r: any) => <tr key={r.d}><td>{fdate(r.d)}</td>{['cash', 'card', 'online', 'bnpl'].map(k => <td key={k} className="num">{r[k] ? r[k].toLocaleString() : '—'}</td>)}<td className="num" style={{ color: 'var(--bad)' }}>{r.ref ? '−' + r.ref.toLocaleString() : '—'}</td><td className="num">{r.exp ? '−' + r.exp.toLocaleString() : '—'}</td><td className="num"><b>{r.net.toLocaleString()}</b></td><td className="num">{r.run.toLocaleString()}</td></tr>)}
        {!led.length && <tr><td colSpan={9}><div className="empty">No movements in this range</div></td></tr>}
        {led.length > 0 && <tr style={{ background: 'var(--surface-2)' }}><td><b>Total</b></td>{['cash', 'card', 'online', 'bnpl'].map(k => <td key={k} className="num"><b>{LT(k).toLocaleString()}</b></td>)}<td className="num"><b>−{LT('ref').toLocaleString()}</b></td><td className="num"><b>−{LT('exp').toLocaleString()}</b></td><td className="num"><b>{LT('net').toLocaleString()}</b></td><td /></tr>}</tbody></table></div></div><p className="small muted">Amounts in EGP. Running balance starts from the first day of the range.</p></>}
    {tab === 'expenses' && <div className="card flush"><div className="card-h" style={{ padding: '14px 16px 0' }}><h2>Expenses</h2><button className="btn sm pri" onClick={() => setM('expense')}><Icon n="plus" />Add expense</button></div><div className="tablewrap"><table><thead><tr><th>Date</th><th>Type</th><th>Description</th><th>Amount</th><th>Receipt</th><th>By</th></tr></thead><tbody>{exps.map((e: any) => <tr key={e.id}><td>{fdate(e.date)}</td><td><span className="tag">{e.type}</span></td><td>{e.description}</td><td className="num">{money(e.amount)}</td><td className="small">{e.receipt ? e.receipt : <span className="muted">—</span>}</td><td className="small">{e.by_name}</td></tr>)}{!exps.length && <tr><td colSpan={6}><div className="empty">No expenses</div></td></tr>}</tbody></table></div></div>}
    {tab === 'refunds' && <div className="card flush"><div className="card-h" style={{ padding: '14px 16px 0' }}><h2>Refunds</h2><button className="btn sm pri" onClick={() => setM('refund')}><Icon n="plus" />Add refund</button></div><div className="tablewrap"><table><thead><tr><th>Date</th><th>Patient</th><th>Invoice</th><th>Method</th><th>Amount</th><th>Reason</th><th>By</th></tr></thead><tbody>{refs.map((r: any) => <tr key={r.id}><td>{fdate(r.date)}</td><td>{pn(r.patient_id)}</td><td className="small">{r.invoice_id}</td><td>{r.method}</td><td className="num" style={{ color: 'var(--bad)' }}>{money(r.amount)}</td><td className="small">{r.reason}</td><td className="small">{r.by_name}</td></tr>)}{!refs.length && <tr><td colSpan={7}><div className="empty">No refunds</div></td></tr>}</tbody></table></div></div>}
    {tab === 'deposits' && <div className="card flush"><div className="card-h" style={{ padding: '14px 16px 0' }}><div><h2>Bank deposits</h2><p className="small muted" style={{ margin: '2px 0 0' }}>Cash moved from the clinic drawer to the bank.</p></div><button className="btn sm pri" onClick={() => setM('deposit')}><Icon n="plus" />Add deposit</button></div><div className="tablewrap"><table><thead><tr><th>Date</th><th>Bank account</th><th>Reference</th><th>Amount</th><th>By</th></tr></thead><tbody>{deps.map((r: any) => <tr key={r.id}><td>{fdate(r.date)}</td><td>{r.bank}</td><td className="small">{r.ref}</td><td className="num">{money(r.amount)}</td><td className="small">{r.by_name}</td></tr>)}{!deps.length && <tr><td colSpan={5}><div className="empty">No deposits</div></td></tr>}</tbody></table></div></div>}
    {tab === 'closing' && <div className="grid2" style={{ alignItems: 'start' }}><div className="card"><div className="card-h"><h2>Today</h2>{closed ? <span className="pill p-good">Closed by {closed.by_name}</span> : <button className="btn pri" onClick={close}>Close the day</button>}</div>{Object.entries(tm).map(([k, v]) => <div key={k} className="kvr"><span>{k}</span><b>{money(v)}</b></div>)}<div className="kvr tot"><span>Total · {todayPays.length} payments</span><b>{money(sum(todayPays, (p: any) => +p.amount))}</b></div></div>
      <div className="card flush"><div className="aps-h"><h2>Past closings</h2></div>{closings.map((c: any) => <div key={c.id} className="kvr" style={{ padding: '10px 18px' }}><span>{fdateY(c.date)} · {c.by_name}</span><b>{money(c.data?.total)}</b></div>)}{!closings.length && <div className="empty small">None yet</div>}</div></div>}
    {m === 'expense' && <ExpenseModal types={ref.settings.expense_types || ['Rent', 'Salaries', 'Medical supplies', 'Marketing', 'Utilities', 'Maintenance', 'Other']} onClose={() => setM('')} />}
    {m === 'refund' && <RefundModal onClose={() => setM('')} />}
    {m === 'pay' && <PickThenPay onClose={() => setM('')} />}
    {m === 'deposit' && <DepositModal onClose={() => setM('')} />}
  </div>;
}
function DepositModal({ onClose }: { onClose: () => void }) {
  const { me, toast, log } = useApp(); const inv = useInvalidate(); const [f, setF] = useState({ date: today(), amount: '', bank: 'CIB · clinic account', ref: '' });
  const save = async () => { if (!(+f.amount > 0)) return toast('Enter the amount', 'err'); try { await insert('deposits', { id: newId('D'), ...f, amount: +f.amount, by_name: me?.name }); log('Bank deposit', money(+f.amount)); inv('deposits'); toast('Deposit saved'); onClose(); } catch (e: any) { toast(e.message, 'err'); } };
  return <Modal title="Bank deposit" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" onClick={save}>Save</button></>}>
    <div className="grid2"><Field label="Date"><input type="date" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} /></Field><Field label="Amount"><input type="number" value={f.amount} onChange={e => setF({ ...f, amount: e.target.value })} /></Field><Field label="Bank account"><input value={f.bank} onChange={e => setF({ ...f, bank: e.target.value })} /></Field><Field label="Reference"><input value={f.ref} onChange={e => setF({ ...f, ref: e.target.value })} /></Field></div></Modal>;
}
function ExpenseModal({ types, onClose }: { types: string[]; onClose: () => void }) {
  const { me, toast, log } = useApp(); const inv = useInvalidate();
  const [f, setF] = useState({ date: today(), type: types[0], amount: '', description: '' });
  const save = async () => { if (!(+f.amount > 0)) return toast('Enter the amount', 'err'); try { await insert('expenses', { id: newId('E'), ...f, amount: +f.amount, by_name: me?.name }); log('Added expense', `${f.type} · ${money(+f.amount)}`); inv('expenses'); toast('Expense saved'); onClose(); } catch (e: any) { toast(e.message, 'err'); } };
  return <Modal title="Add expense" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" onClick={save}>Save</button></>}>
    <div className="grid2"><Field label="Date"><input type="date" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} /></Field><Field label="Type"><select value={f.type} onChange={e => setF({ ...f, type: e.target.value })}>{types.map(t => <option key={t}>{t}</option>)}</select></Field><Field label="Amount"><input type="number" value={f.amount} onChange={e => setF({ ...f, amount: e.target.value })} /></Field><Field label="Description"><input value={f.description} onChange={e => setF({ ...f, description: e.target.value })} /></Field></div></Modal>;
}
