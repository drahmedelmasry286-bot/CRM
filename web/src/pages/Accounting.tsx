import { useState } from 'react';
import { useApp } from '../lib/app';
import { insert, newId, upsertClosing, useInvalidate, useRows } from '../lib/dbx';
import { inR, perRange, PERIODS } from '../lib/clinic';
import { fdateY, kfmt, money, nf, sum, today } from '../lib/format';
import { Field, Icon, Kpis, Modal, Tabs } from '../components/ui';

export default function Accounting() {
  const { ref, me, toast, log } = useApp(); const inv = useInvalidate();
  const [per, setPer] = useState('month'); const r = perRange(per); const [tab, setTab] = useState<'overview' | 'expenses' | 'closing'>('overview'); const [add, setAdd] = useState(false);
  const { data: pays = [] } = useRows<any>('payments', { filters: [['date', 'gte', r.from], ['date', 'lte', r.to]] });
  const { data: refs = [] } = useRows<any>('refunds', { filters: [['date', 'gte', r.from], ['date', 'lte', r.to]] });
  const { data: exps = [] } = useRows<any>('expenses', { order: [['date', false]] });
  const { data: closings = [] } = useRows<any>('day_closings', { order: [['date', false]], limit: 30 });
  const { data: todayPays = [] } = useRows<any>('payments', { filters: [['date', 'eq', today()]] });
  const expR = exps.filter(e => inR(e.date, r)); const income = sum(pays, p => p.amount) - sum(refs, x => x.amount), out = sum(expR, e => e.amount);
  const byType: Record<string, number> = {}; expR.forEach(e => byType[e.type || 'Other'] = (byType[e.type || 'Other'] || 0) + +e.amount);
  const byM: Record<string, number> = {}; pays.forEach(p => byM[p.method || 'Other'] = (byM[p.method || 'Other'] || 0) + +p.amount);
  const tm: Record<string, number> = {}; todayPays.forEach(p => tm[p.method || 'Other'] = (tm[p.method || 'Other'] || 0) + +p.amount);
  const closed = closings.find(c => c.date === today());
  const close = async () => { try { await upsertClosing({ date: today(), data: { byMethod: tm, total: sum(todayPays, p => p.amount), count: todayPays.length }, by_name: me?.name }); log('Closed the day', money(sum(todayPays, p => p.amount))); inv('day_closings'); toast('Day closed'); } catch (e: any) { toast(e.message, 'err'); } };
  return <div>
    <div className="ph-row"><div className="perbar"><select className="persel" value={per} onChange={e => setPer(e.target.value)}>{PERIODS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></div><button className="btn pri" onClick={() => setAdd(true)}><Icon n="plus" />Add expense</button></div>
    <Kpis items={[{ l: 'Money in', v: <>{kfmt(income)} <small>EGP</small></>, s: 'payments after refunds', cls: 'good' }, { l: 'Expenses', v: <>{kfmt(out)} <small>EGP</small></>, s: `${expR.length} expenses` }, { l: 'Net', v: <>{kfmt(income - out)} <small>EGP</small></>, cls: income - out < 0 ? 'bad' : 'good' }, { l: 'Refunds', v: <>{kfmt(sum(refs, x => x.amount))} <small>EGP</small></> }]} />
    <div className="rs-top"><Tabs value={tab} onChange={setTab} tabs={[['overview', 'Overview'], ['expenses', 'Expenses', expR.length], ['closing', 'Daily closing']]} /></div>
    {tab === 'overview' && <div className="grid2" style={{ alignItems: 'start' }}><div className="card"><div className="card-h"><h2>Money in by method</h2></div>{Object.entries(byM).sort((a, b) => b[1] - a[1]).map(([k, v]) => <div key={k} className="kvr"><span>{k}</span><b>{money(v)}</b></div>)}</div><div className="card"><div className="card-h"><h2>Expenses by type</h2></div>{Object.entries(byType).sort((a, b) => b[1] - a[1]).map(([k, v]) => <div key={k} className="kvr"><span>{k}</span><b>{money(v)}</b></div>)}{!expR.length && <div className="empty small">No expenses</div>}</div></div>}
    {tab === 'expenses' && <div className="card flush"><div className="tablewrap"><table className="tbl-clean"><thead><tr><th>Date</th><th>Type</th><th>Description</th><th>By</th><th className="num">Amount</th></tr></thead><tbody>{expR.map(e => <tr key={e.id}><td className="small">{fdateY(e.date)}</td><td>{e.type}</td><td>{e.description}</td><td className="small">{e.by_name}</td><td className="num"><b>{nf(e.amount)}</b></td></tr>)}{!expR.length && <tr><td colSpan={5}><div className="empty">No expenses</div></td></tr>}</tbody></table></div></div>}
    {tab === 'closing' && <div className="grid2" style={{ alignItems: 'start' }}><div className="card"><div className="card-h"><h2>Today</h2>{closed ? <span className="pill p-good">Closed by {closed.by_name}</span> : <button className="btn pri" onClick={close}>Close the day</button>}</div>{Object.entries(tm).map(([k, v]) => <div key={k} className="kvr"><span>{k}</span><b>{money(v)}</b></div>)}<div className="kvr tot"><span>Total · {todayPays.length} payments</span><b>{money(sum(todayPays, p => p.amount))}</b></div></div>
      <div className="card flush"><div className="aps-h"><h2>Past closings</h2></div>{closings.map(c => <div key={c.id} className="kvr" style={{ padding: '10px 18px' }}><span>{fdateY(c.date)} · {c.by_name}</span><b>{money(c.data?.total)}</b></div>)}{!closings.length && <div className="empty small">None yet</div>}</div></div>}
    {add && <ExpenseModal types={ref.settings.expense_types || ['Rent', 'Salaries', 'Supplies', 'Marketing', 'Utilities', 'Maintenance', 'Other']} onClose={() => setAdd(false)} />}
  </div>;
}
function ExpenseModal({ types, onClose }: { types: string[]; onClose: () => void }) {
  const { me, toast, log } = useApp(); const inv = useInvalidate();
  const [f, setF] = useState({ date: today(), type: types[0], amount: '', description: '' });
  const save = async () => { if (!(+f.amount > 0)) return toast('Enter the amount', 'err'); try { await insert('expenses', { id: newId('E'), ...f, amount: +f.amount, by_name: me?.name }); log('Added expense', `${f.type} · ${money(+f.amount)}`); inv('expenses'); toast('Expense saved'); onClose(); } catch (e: any) { toast(e.message, 'err'); } };
  return <Modal title="Add expense" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" onClick={save}>Save</button></>}>
    <div className="grid2"><Field label="Date"><input type="date" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} /></Field><Field label="Type"><select value={f.type} onChange={e => setF({ ...f, type: e.target.value })}>{types.map(t => <option key={t}>{t}</option>)}</select></Field><Field label="Amount"><input type="number" value={f.amount} onChange={e => setF({ ...f, amount: e.target.value })} /></Field><Field label="Description"><input value={f.description} onChange={e => setF({ ...f, description: e.target.value })} /></Field></div></Modal>;
}
