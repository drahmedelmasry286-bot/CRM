import { useMemo, useState } from 'react';
import { useApp } from '../lib/app';
import { useRows } from '../lib/db';
import { inR } from '../lib/clinic';
import { perRange2, PERIODS2 } from '../lib/dash';
import { KpiCard, HBars } from '../components/dcharts';
import { useUrlParam } from '../lib/urlparam';
import { fdate, fdateY, kfmt, money, nf, sum } from '../lib/format';
import { Icon, Modal, Search, Tabs } from '../components/ui';
import { ChargeModal, DecideBtns, DiscountModal, PayModal, RefundModal, Statement } from '../components/money';
import { PLink } from '../components/clinic2';
import { balLabel, balTxt } from '../lib/ledger';

// Payments work like a bank account per patient: charges are debits, payments and approved discounts are credits.
export default function Payments() {
  const { role, log } = useApp();
  const [per, setPer] = useState('30d'); const r = perRange2(per);
  const [tab, setTab] = useState<'accounts' | 'moves' | 'disc'>('accounts'); const [q, setQ] = useState(''); const [af, setAf] = useState('owe'); const [mv, setMv] = useState(''); const [lim, setLim] = useState(40);
  const [m, setM] = useState<any>(null);
  useUrlParam('tab', v => setTab((v === 'invoices' || v === 'payments' ? 'moves' : v) as any));
  const { data: accs = [] } = useRows<any>('patient_accounts', {});
  const { data: pats = [] } = useRows<any>('patients', { select: 'id,name,file_no,phone,doctor_id' });
  const { data: invs = [] } = useRows<any>('invoices', { filters: [['date', 'gte', r.from], ['date', 'lte', r.to]], order: [['date', false]] });
  const { data: pays = [] } = useRows<any>('payments', { filters: [['date', 'gte', r.from], ['date', 'lte', r.to]], order: [['date', false]] });
  const { data: refs = [] } = useRows<any>('refunds', { order: [['date', false]] });
  const { data: discs = [] } = useRows<any>('discounts', { order: [['date', false]] });
  const P = (id: string) => pats.find((p: any) => p.id === id);
  const pn = (id: string) => P(id)?.name || '—';
  const refR = refs.filter((x: any) => inR(x.date, r)), discR = discs.filter((x: any) => inR(x.date, r) && x.status === 'Approved');
  const pend = discs.filter((d: any) => d.status === 'Pending');
  const rows = useMemo(() => accs.filter((a: any) => +a.charges || +a.paid || +a.refunded || +a.discounts || +a.pending_discounts).map((a: any) => ({ a, p: P(a.patient_id) })).filter((x: any) => x.p), [accs, pats]);
  const owing = rows.filter((x: any) => +x.a.balance > 0.5), credit = rows.filter((x: any) => +x.a.balance < -0.5);
  const AL = rows.filter((x: any) => (af === 'all' || (af === 'owe' && +x.a.balance > 0.5) || (af === 'credit' && +x.a.balance < -0.5) || (af === 'settled' && Math.abs(+x.a.balance) <= 0.5)) && (!q || `${x.p.name} ${x.p.file_no} ${x.p.phone}`.toLowerCase().includes(q.toLowerCase()))).sort((a: any, b: any) => +b.a.balance - +a.a.balance);
  const moves: any[] = [
    ...invs.map((i: any) => ({ d: i.date, at: i.created_at, k: 'charge', pid: i.patient_id, text: i.item, debit: +i.price, credit: 0, by: '' })),
    ...pays.map((p: any) => ({ d: p.date, at: p.created_at, k: 'payment', pid: p.patient_id, text: 'Payment · ' + (p.method || ''), sub: p.ref, debit: 0, credit: +p.amount, by: p.by_name, method: p.method })),
    ...discR.map((x: any) => ({ d: x.date, at: x.created_at, k: 'discount', pid: x.patient_id, text: 'Discount · ' + (x.reason || ''), debit: 0, credit: +x.amount, by: x.by_name })),
    ...refR.map((x: any) => ({ d: x.date, at: x.date, k: 'refund', pid: x.patient_id, text: 'Refund · ' + (x.reason || ''), debit: +x.amount, credit: 0, by: x.by_name })),
  ].sort((a: any, b: any) => b.d.localeCompare(a.d) || String(b.at).localeCompare(String(a.at)));
  const ML = moves.filter(x => (!mv || x.k === mv) && (!q || (pn(x.pid) + x.text).toLowerCase().includes(q.toLowerCase())));
  const collected = sum(pays, (p: any) => +p.amount) - sum(refR, (x: any) => +x.amount);
  const byDay = <T,>(arr: T[], d: (x: T) => string) => { const out: { d: string; l: T[] }[] = []; arr.forEach(x => { const k = d(x); let g = out.find(y => y.d === k); if (!g) out.push(g = { d: k, l: [] }); g.l.push(x); }); return out; };
  const exportCsv = () => {
    const data: any[][] = tab === 'accounts' ? [['Patient', 'File', 'Charges', 'Paid', 'Discounts', 'Refunded', 'Balance'], ...AL.map((x: any) => [x.p.name, x.p.file_no, x.a.charges, x.a.paid, x.a.discounts, x.a.refunded, x.a.balance])]
      : [['Date', 'Patient', 'Description', 'Debit', 'Credit', 'By'], ...ML.map(x => [x.d, pn(x.pid), x.text, x.debit || '', x.credit || '', x.by || ''])];
    const csv = '﻿' + data.map(rw => rw.map(v => { const t = String(v ?? ''); return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; }).join(',')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = `${tab}_${r.from}_${r.to}.csv`; a.click(); log('Exported', a.download);
  };
  return <div>
    <div className="ph-row"><div className="perbar"><select className="persel" value={per} onChange={e => setPer(e.target.value)}>{PERIODS2.filter(x => x[0] !== 'custom').map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select><span className="perlbl"><Icon n="calendar" s={14} />{fdate(r.from)} – {fdate(r.to)}</span></div>
      <div className="row" style={{ gap: 8 }}><button className="iconbtn" title="Export" aria-label="Export" onClick={exportCsv}><Icon n="file" s={16} /></button>
        <button className="btn" onClick={() => setM({ k: 'refund' })}>Refund</button><button className="btn" onClick={() => setM({ k: 'charge' })}>Add charge</button><button className="btn" onClick={() => setM({ k: 'disc' })}>Discount</button>
        <button className="btn pri" onClick={() => setM({ k: 'pay' })}><Icon n="money" />Take payment</button></div></div>
    <div className="kgrid k5">
      <KpiCard l="Owed to the clinic" v={kfmt(sum(owing, (x: any) => +x.a.balance))} u="EGP" s={owing.length + ' patients owe'} ic="flag" onClick={() => { setTab('accounts'); setAf('owe'); }} />
      <KpiCard l="Collected" v={kfmt(collected)} u="EGP" s={pays.length + ' payments · after refunds'} ic="money" onClick={() => { setTab('moves'); setMv('payment'); }} />
      <KpiCard l="Charged" v={kfmt(sum(invs, (i: any) => +i.price))} u="EGP" s={invs.length + ' charges in this period'} ic="reports" onClick={() => { setTab('moves'); setMv('charge'); }} />
      <KpiCard l="Patients in credit" v={kfmt(-sum(credit, (x: any) => +x.a.balance))} u="EGP" s={credit.length + ' paid ahead'} ic="check" onClick={() => { setTab('accounts'); setAf('credit'); }} />
      <KpiCard l="Discounts to approve" v={pend.length} s={money(sum(pend, (d: any) => +d.amount))} ic="clock" onClick={() => setTab('disc')} />
    </div>
    <div className="rs-top"><Tabs value={tab} onChange={t => { setTab(t); setLim(40); }} tabs={[['accounts', 'Patient accounts', owing.length], ['moves', 'Transactions', moves.length], ['disc', 'Discount approvals', pend.length]]} /></div>

    {tab === 'accounts' && <div className="card flush"><div className="filters" style={{ padding: '14px 16px' }}><Search value={q} onChange={setQ} placeholder="Search patient, file or phone" />
      <div className="perseg">{[['owe', 'Owes', owing.length], ['credit', 'In credit', credit.length], ['settled', 'Settled'], ['all', 'All', rows.length]].map(([k, l, n]: any) => <button key={k} className={af === k ? 'on' : ''} onClick={() => setAf(k)}>{l}{n != null && <span className="tcount">{n}</span>}</button>)}</div></div>
      <div className="tablewrap"><table><thead><tr><th>Patient</th><th className="num">Charges (debit)</th><th className="num">Paid (credit)</th><th className="num">Discounts</th><th className="num">Refunded</th><th className="num">Balance</th><th /></tr></thead><tbody>
        {AL.slice(0, lim).map(({ a, p }: any) => { const [bl, bc] = balLabel(+a.balance); return <tr key={p.id} style={{ cursor: 'pointer' }} onClick={() => setM({ k: 'acc', pid: p.id, name: p.name })}>
          <td><b><PLink id={p.id} name={p.name} /></b><div className="small muted">{p.file_no} · {p.phone}</div></td><td className="num">{nf(+a.charges)}</td><td className="num">{nf(+a.paid)}</td>
          <td className="num">{+a.discounts ? nf(+a.discounts) : '—'}{+a.pending_discounts > 0 && <div className="small" style={{ color: 'var(--warn)' }}>{nf(+a.pending_discounts)} waiting</div>}</td><td className="num">{+a.refunded ? nf(+a.refunded) : '—'}</td>
          <td className="num"><b>{nf(Math.abs(+a.balance))}</b> <span className={'pill ' + bc}>{bl}</span></td>
          <td style={{ textAlign: 'right' }}>{+a.balance > 0.5 && <button className="btn sm pri" onClick={e => { e.stopPropagation(); setM({ k: 'pay', pid: p.id }); }}>Take payment</button>}</td></tr>; })}
        {!AL.length && <tr><td colSpan={7}><div className="empty">No patients here</div></td></tr>}</tbody>
        {AL.length > 0 && <tfoot><tr><td><b>Total</b></td><td className="num"><b>{nf(sum(AL, (x: any) => +x.a.charges))}</b></td><td className="num"><b>{nf(sum(AL, (x: any) => +x.a.paid))}</b></td><td className="num"><b>{nf(sum(AL, (x: any) => +x.a.discounts))}</b></td><td className="num"><b>{nf(sum(AL, (x: any) => +x.a.refunded))}</b></td><td className="num"><b>{balTxt(sum(AL, (x: any) => +x.a.balance))}</b></td><td /></tr></tfoot>}</table></div>
      {AL.length > lim && <div style={{ textAlign: 'center', padding: 14 }}><button className="btn" onClick={() => setLim(lim + 60)}>Show more ({AL.length - lim} left)</button></div>}</div>}

    {tab === 'moves' && <div className="paym2"><div className="card flush"><div className="filters" style={{ padding: '14px 16px' }}><Search value={q} onChange={setQ} placeholder="Search patient or description" />
      <div className="perseg">{[['', 'All'], ['charge', 'Charges'], ['payment', 'Payments'], ['discount', 'Discounts'], ['refund', 'Refunds']].map(([k, l]) => <button key={k} className={mv === k ? 'on' : ''} onClick={() => setMv(k)}>{l}</button>)}</div></div>
      <div className="tablewrap"><table><thead><tr><th>Patient</th><th>Description</th><th className="num">Debit</th><th className="num">Credit</th></tr></thead><tbody>
        {byDay(ML.slice(0, lim), x => x.d).map(g => [<tr key={'d' + g.d} className="pdayh"><td colSpan={4}>{fdateY(g.d)}<span>in {nf(sum(g.l, x => x.credit))} · charged {nf(sum(g.l, x => x.debit))}</span></td></tr>,
          ...g.l.map((x, i) => <tr key={g.d + i} style={{ cursor: 'pointer' }} onClick={() => setM({ k: 'acc', pid: x.pid, name: pn(x.pid) })}><td><b><PLink id={x.pid} name={pn(x.pid)} /></b></td><td>{x.text}{(x.sub || x.by) && <div className="small muted">{[x.sub, x.by].filter(Boolean).join(' · ')}</div>}</td><td className="num">{x.debit ? nf(x.debit) : ''}</td><td className="num">{x.credit ? <b style={{ color: 'var(--good)' }}>{nf(x.credit)}</b> : ''}</td></tr>)])}
        {!ML.length && <tr><td colSpan={4}><div className="empty">Nothing in this period</div></td></tr>}</tbody></table></div>
      {ML.length > lim && <div style={{ textAlign: 'center', padding: 14 }}><button className="btn" onClick={() => setLim(lim + 80)}>Show more ({ML.length - lim} left)</button></div>}</div>
      <div className="card"><div className="card-h"><h2>Collected by method</h2></div><HBars isMoney rows={Object.entries(pays.reduce((o: any, p: any) => { const k = String(p.method || 'Other').split(' · ')[0]; o[k] = (o[k] || 0) + +p.amount; return o; }, {})).sort((a: any, b: any) => b[1] - a[1]).map(([l, v]: any) => ({ l, v }))} /></div></div>}

    {tab === 'disc' && <div className="card flush"><div className="tablewrap"><table><thead><tr><th>Patient</th><th>Reason</th><th className="num">Amount</th><th>Asked by</th><th /></tr></thead><tbody>
      {pend.map((d: any) => <tr key={d.id}><td><b><PLink id={d.patient_id} name={pn(d.patient_id)} /></b><div className="small muted">{fdate(d.date)}</div></td><td>{d.reason || '—'}</td><td className="num"><b>{nf(d.amount)}</b></td><td className="small">{d.by_name || '—'}</td>
        <td style={{ textAlign: 'right' }}>{role === 'admin' || role === 'subadmin' ? <DecideBtns d={d} /> : <span className="small muted">Waiting for admin</span>}</td></tr>)}
      {!pend.length && <tr><td colSpan={5}><div className="empty">No discounts waiting</div></td></tr>}</tbody></table></div></div>}

    {m?.k === 'acc' && <Modal wide title={m.name} onClose={() => setM(null)}><Statement pid={m.pid} /></Modal>}
    {m?.k === 'pay' && <PayModal patientId={m.pid} onClose={() => setM(null)} />}
    {m?.k === 'disc' && <DiscountModal onClose={() => setM(null)} />}
    {m?.k === 'charge' && <ChargeModal onClose={() => setM(null)} />}
    {m?.k === 'refund' && <RefundModal onClose={() => setM(null)} />}
  </div>;
}
export function PickThenPay({ onClose }: { onClose: () => void }) { return <PayModal onClose={onClose} />; }
export { RefundModal };
