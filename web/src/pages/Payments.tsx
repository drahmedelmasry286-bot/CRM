import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../lib/app';
import { insert, newId, update, useInvalidate, useRows } from '../lib/db';
import { inR, perRange, PERIODS } from '../lib/clinic';
import { fdate, fdateY, kfmt, money, nf, sum, today } from '../lib/format';
import { Field, Icon, Kpis, Modal, Search, Tabs } from '../components/ui';
import { PayModal, PersonPicker } from '../components/modals';

export default function Payments() {
  const { ref, doc, role, toast, log, me } = useApp(); const inv = useInvalidate(); const nav = useNavigate();
  const [per, setPer] = useState('30d'); const [dc, setDc] = useState(''); const r = perRange(per);
  const [tab, setTab] = useState<'invoices' | 'payments' | 'accounts' | 'disc'>('invoices'); const [q, setQ] = useState(''); const [st, setSt] = useState(''); const [lim, setLim] = useState(20); const [m, setM] = useState<any>(null);
  const { data: invs = [] } = useRows<any>('invoice_balances', { order: [['date', false]] });
  const { data: pays = [] } = useRows<any>('payments', { filters: [['date', 'gte', r.from], ['date', 'lte', r.to]], order: [['date', false]] });
  const { data: refs = [] } = useRows<any>('refunds', { order: [['date', false]] });
  const { data: plan = [] } = useRows<any>('installments', { filters: [['paid_on', 'is', null]] });
  const { data: pats = [] } = useRows('patients', { select: 'id,name,file_no' });
  const pn = (id: string) => (pats as any[]).find(p => p.id === id)?.name || '—';
  const invR = invs.filter(i => inR(i.date, r) && (!dc || i.doctor_id === dc));
  const invById = (id: string) => invs.find(i => i.id === id);
  const paysR = pays.filter(p => !dc || invById(p.invoice_id)?.doctor_id === dc), refR = refs.filter(x => inR(x.date, r));
  const ovd = plan.filter(p => p.due < today());
  const owed = useMemo(() => { const m: Record<string, number> = {}; invs.forEach(i => { if (i.balance > 0) m[i.patient_id] = (m[i.patient_id] || 0) + i.balance; }); return Object.entries(m).sort((a, b) => b[1] - a[1]); }, [invs]);
  const pend = invs.filter(i => i.discount_status === 'Pending');
  const status = (i: any) => i.discount_status === 'Pending' ? 'pending' : i.balance <= 0 ? 'paid' : i.paid > 0 ? 'part' : 'unpaid';
  const L = invR.filter(i => (!st || status(i) === st) && (!q || (i.id + i.item + pn(i.patient_id)).toLowerCase().includes(q.toLowerCase())));
  const decide = async (i: any, ok: boolean) => { await update('invoices', i.id, { discount_status: ok ? 'Approved' : 'Rejected' }); log(ok ? 'Approved discount' : 'Rejected discount', `${i.id} · ${nf(i.discount)}`); inv('invoices', 'invoice_balances'); toast(ok ? 'Discount approved' : 'Discount rejected'); };
  const prows = [...paysR.map(p => ({ d: p.date, k: 'pay', ref: p.ref || p.id, pid: invById(p.invoice_id)?.patient_id, item: invById(p.invoice_id)?.item, method: p.method, by: p.by_name, amt: +p.amount, st: ['Received', 'p-good'] })), ...refR.map(x => ({ d: x.date, k: 'ref', ref: 'Refund', pid: x.patient_id, item: x.reason, method: x.method, by: x.by_name, amt: -x.amount, st: ['Refunded', 'p-bad'] })), ...plan.filter(p => p.due < today() || inR(p.due, r)).map(p => ({ d: p.due, k: 'inst', ref: `Installment ${p.k + 1}`, pid: invById(p.invoice_id)?.patient_id, item: invById(p.invoice_id)?.item, method: '—', by: '', amt: +p.amount - +p.paid_part, st: p.due < today() ? ['Overdue', 'p-bad'] : ['Installment due', 'p-warn'], inv: p.invoice_id }))].sort((a: any, b: any) => b.d.localeCompare(a.d));
  const PL = prows.filter((x: any) => (!st || x.st[0] === st || (st === 'Installment due' && x.st[0] === 'Overdue')) && (!q || (pn(x.pid) + x.ref).toLowerCase().includes(q.toLowerCase())));
  return <div>
    <div className="ph-row"><div className="perbar"><select className="persel" value={per} onChange={e => setPer(e.target.value)}>{PERIODS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select><select value={dc} onChange={e => setDc(e.target.value)} style={{ width: 'auto' }}><option value="">All doctors</option>{ref.doctors.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></div>
      <div className="row" style={{ gap: 8 }}><button className="btn" onClick={() => setM({ k: 'refund' })}>Refund</button><button className="btn" onClick={() => setM({ k: 'inv' })}><Icon n="plus" />New invoice</button><button className="btn pri" onClick={() => setM({ k: 'pay' })}><Icon n="money" />Collect payment</button></div></div>
    <Kpis items={[{ l: 'Invoiced', v: <>{kfmt(sum(invR, i => i.net))} <small>EGP</small></>, s: `${invR.length} invoices`, onClick: () => setTab('invoices') }, { l: 'Collected', v: <>{kfmt(sum(paysR, p => p.amount) - sum(refR, x => x.amount))} <small>EGP</small></>, s: `${paysR.length} payments · after refunds`, onClick: () => setTab('payments') }, { l: 'Still owed', v: <>{kfmt(sum(owed, x => x[1]))} <small>EGP</small></>, s: `${owed.length} patients`, cls: 'bad', onClick: () => setTab('accounts') }, { l: 'Overdue installments', v: ovd.length, s: money(sum(ovd, p => p.amount - p.paid_part)), cls: ovd.length ? 'bad' : '', onClick: () => { setTab('payments'); setSt('Installment due'); } }]} />
    <div className="rs-top"><Tabs value={tab} onChange={t => { setTab(t); setSt(''); setLim(20); }} tabs={[['invoices', 'Invoices', invR.length], ['payments', 'Payments', prows.length], ['accounts', 'Patient accounts', owed.length], ['disc', 'Discount approvals', pend.length]]} /></div>
    {tab === 'invoices' && <div className="card flush"><div className="filters" style={{ padding: '14px 16px' }}><Search value={q} onChange={setQ} placeholder="Search patient or invoice" /><div className="perseg">{[['', 'All'], ['unpaid', 'Unpaid'], ['part', 'Partly paid'], ['paid', 'Paid'], ['pending', 'Discount pending']].map(([k, n]) => <button key={k} className={st === k ? 'on' : ''} onClick={() => setSt(k)}>{n}</button>)}</div></div>
      <div className="tablewrap"><table className="tbl-clean"><thead><tr><th>Invoice</th><th>Date</th><th>Patient</th><th>Doctor</th><th className="num">Net</th><th className="num">Paid</th><th>Status</th><th /></tr></thead><tbody>
        {L.slice(0, lim).map(i => { const s = status(i); return <tr key={i.id}><td className="small"><b>{i.id}</b></td><td className="small">{fdate(i.date)}</td><td><a className="plink" href="#" onClick={e => { e.preventDefault(); nav(`/patients/${i.patient_id}?tab=billing`); }}>{pn(i.patient_id)}</a></td><td className="small">{doc(i.doctor_id).name}</td><td className="num"><b>{nf(i.net)}</b></td><td className="num">{nf(i.paid - i.refunded)}</td>
          <td>{s === 'paid' ? <span className="pill p-good">Paid</span> : s === 'pending' ? <span className="pill p-warn">Discount pending</span> : s === 'part' ? <span className="pill p-info">{nf(i.balance)} left</span> : <span className="pill p-bad">Unpaid {nf(i.balance)}</span>}</td>
          <td style={{ textAlign: 'right' }}>{i.balance > 0 && <button className="btn sm pri" onClick={() => setM({ k: 'pay', inv: i.id })}>Collect</button>}</td></tr>; })}
        {!L.length && <tr><td colSpan={8}><div className="empty">No invoices in this period</div></td></tr>}</tbody></table></div>
      {L.length > lim && <div style={{ textAlign: 'center', padding: 14 }}><button className="btn" onClick={() => setLim(lim + 40)}>Show more ({L.length - lim} left)</button></div>}</div>}
    {tab === 'payments' && <div className="card flush"><div className="filters" style={{ padding: '14px 16px' }}><Search value={q} onChange={setQ} placeholder="Search patient or receipt" /><div className="perseg">{[['', 'All'], ['Received', 'Received'], ['Installment due', 'Installments'], ['Refunded', 'Refunded']].map(([k, n]) => <button key={k} className={st === k ? 'on' : ''} onClick={() => setSt(k)}>{n}</button>)}</div></div>
      <div className="tablewrap"><table className="tbl-clean"><thead><tr><th>Date</th><th>Reference</th><th>Patient</th><th>Method</th><th>Status</th><th className="num">Amount</th><th /></tr></thead><tbody>
        {PL.slice(0, lim).map((x: any, i) => <tr key={i} className={x.k === 'inst' ? 'pinst' : ''}><td className="small">{fdateY(x.d)}</td><td><b>{x.ref}</b><div className="small muted">{x.item}</div></td><td>{pn(x.pid)}</td><td className="small">{x.method}{x.by && <div className="muted">{x.by}</div>}</td><td><span className={'pill ' + x.st[1]}>{x.st[0]}</span></td><td className="num"><b className={x.amt < 0 ? 'db' : ''}>{x.amt < 0 ? '−' + nf(-x.amt) : nf(x.amt)}</b></td><td style={{ textAlign: 'right' }}>{x.k === 'inst' && <button className="btn sm pri" onClick={() => setM({ k: 'pay', inv: x.inv })}>Collect</button>}</td></tr>)}
        {!PL.length && <tr><td colSpan={7}><div className="empty">Nothing in this period</div></td></tr>}</tbody></table></div>
      {PL.length > lim && <div style={{ textAlign: 'center', padding: 14 }}><button className="btn" onClick={() => setLim(lim + 40)}>Show more</button></div>}</div>}
    {tab === 'accounts' && <div className="card flush"><div className="tablewrap"><table className="tbl-clean"><thead><tr><th>Patient</th><th className="num">Owed</th><th /></tr></thead><tbody>
      {owed.map(([pid, v]) => <tr key={pid}><td><a className="plink" href="#" onClick={e => { e.preventDefault(); nav(`/patients/${pid}?tab=billing`); }}>{pn(pid)}</a></td><td className="num"><b className="db">{nf(v)}</b> <small>EGP</small></td><td style={{ textAlign: 'right' }}><button className="btn sm pri" onClick={() => setM({ k: 'pay', pid })}>Collect</button></td></tr>)}
      {!owed.length && <tr><td colSpan={3}><div className="empty">Nobody owes anything</div></td></tr>}</tbody></table></div></div>}
    {tab === 'disc' && <div className="card flush"><div className="tablewrap"><table className="tbl-clean"><thead><tr><th>Invoice</th><th>Patient</th><th>Service</th><th className="num">Price</th><th className="num">Discount</th><th /></tr></thead><tbody>
      {pend.map(i => <tr key={i.id}><td className="small"><b>{i.id}</b></td><td>{pn(i.patient_id)}</td><td>{i.item}</td><td className="num">{nf(i.price)}</td><td className="num"><b>{nf(i.discount)}</b></td><td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{['admin', 'subadmin', 'accountant'].includes(role || '') ? <><button className="btn sm pri" onClick={() => decide(i, true)}>Approve</button> <button className="btn sm" onClick={() => decide(i, false)}>Reject</button></> : <span className="muted small">Waiting for admin</span>}</td></tr>)}
      {!pend.length && <tr><td colSpan={6}><div className="empty">No discounts waiting</div></td></tr>}</tbody></table></div></div>}
    {m?.k === 'pay' && <PayModal invoiceId={m.inv} patientId={m.pid} onClose={() => setM(null)} />}
    {m?.k === 'pay' && !m.inv && !m.pid && <PickThenPay onClose={() => setM(null)} />}
    {m?.k === 'inv' && <InvoiceModal onClose={() => setM(null)} />}
    {m?.k === 'refund' && <RefundModal onClose={() => setM(null)} />}
    <span hidden>{me?.id}</span>
  </div>;
}
function PickThenPay({ onClose }: { onClose: () => void }) { const [p, setP] = useState<any>(null); if (p) return <PayModal patientId={p.id} onClose={onClose} />; return <Modal title="Collect payment" onClose={onClose}><PersonPicker value={null} onChange={setP} allowLeads={false} /></Modal>; }
function InvoiceModal({ onClose }: { onClose: () => void }) {
  const { ref, toast, log } = useApp(); const inv = useInvalidate();
  const [p, setP] = useState<any>(null); const [sid, setSid] = useState(ref.services[0]?.id || ''); const [price, setPrice] = useState(String(ref.services[0]?.price || '')); const [docId, setDocId] = useState(ref.doctors[0]?.id || ''); const [disc, setDisc] = useState('');
  const save = async () => { if (!p) return toast('Choose a patient', 'err'); const s = ref.services.find(x => x.id === sid); if (!s || !(+price > 0)) return toast('Choose a service and price', 'err'); try { await insert('invoices', { id: 'INV-' + Date.now().toString(36).toUpperCase().slice(-6), patient_id: p.id, item: s.name, doctor_id: docId, price: +price, discount: +disc || 0, discount_status: +disc > 0 ? 'Pending' : 'None', date: today() }); log('New invoice', `${p.name} · ${s.name}`); inv('invoices', 'invoice_balances'); toast('Invoice created'); onClose(); } catch (e: any) { toast(e.message, 'err'); } };
  return <Modal title="New invoice" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" onClick={save}>Create invoice</button></>}>
    <PersonPicker value={p} onChange={setP} allowLeads={false} />
    <div className="grid2" style={{ marginTop: 10 }}><Field label="Service"><select value={sid} onChange={e => { setSid(e.target.value); setPrice(String(ref.services.find(x => x.id === e.target.value)?.price || '')); }}>{ref.services.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field><Field label="Price"><input type="number" value={price} onChange={e => setPrice(e.target.value)} /></Field>
      <Field label="Doctor"><select value={docId} onChange={e => setDocId(e.target.value)}>{ref.doctors.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></Field><Field label="Discount" hint="needs approval"><input type="number" value={disc} onChange={e => setDisc(e.target.value)} /></Field></div></Modal>;
}
function RefundModal({ onClose }: { onClose: () => void }) {
  const { ref, me, toast, log } = useApp(); const inv = useInvalidate();
  const [p, setP] = useState<any>(null); const { data: invs = [] } = useRows<any>('invoice_balances', { filters: [['patient_id', 'eq', p?.id || '-']] }, !!p);
  const [iid, setIid] = useState(''); const [amt, setAmt] = useState(''); const [method, setMethod] = useState('Cash'); const [reason, setReason] = useState('');
  const cur = invs.find((i: any) => i.id === iid); const maxR = cur ? cur.paid - cur.refunded : 0;
  const save = async () => { if (!cur) return toast('Choose the invoice', 'err'); if (!(+amt > 0) || +amt > maxR) return toast(`Refund must be between 1 and ${nf(maxR)}`, 'err'); if (!reason.trim()) return toast('Write the reason', 'err'); try { await insert('refunds', { id: newId('RF'), date: today(), patient_id: p.id, invoice_id: cur.id, method, amount: +amt, reason, by_name: me?.name }); log('Refund', `${p.name} · ${money(+amt)}`); inv('refunds', 'invoice_balances'); toast('Refund saved'); onClose(); } catch (e: any) { toast(e.message, 'err'); } };
  return <Modal title="Refund" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" onClick={save}>Save refund</button></>}>
    <PersonPicker value={p} onChange={setP} allowLeads={false} />
    {p && <div className="grid2" style={{ marginTop: 10 }}><Field label="Invoice"><select value={iid} onChange={e => setIid(e.target.value)}><option value="">Choose…</option>{invs.filter((i: any) => i.paid - i.refunded > 0).map((i: any) => <option key={i.id} value={i.id}>{i.item} · paid {nf(i.paid - i.refunded)}</option>)}</select></Field><Field label="Amount"><input type="number" value={amt} onChange={e => setAmt(e.target.value)} /></Field>
      <Field label="Method"><select value={method} onChange={e => setMethod(e.target.value)}>{ref.methods.filter(x => x.enabled).map(x => <option key={x.name}>{x.name}</option>)}</select></Field><Field label="Reason"><input value={reason} onChange={e => setReason(e.target.value)} /></Field></div>}</Modal>;
}
