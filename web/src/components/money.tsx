// Patient account screens: statement, take payment, discount, refund, extra charge.
import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../lib/app';
import { fetchRows, insert, newId, update, useInvalidate, useRows } from '../lib/db';
import { fdateY, money, nf, today } from '../lib/format';
import { balLabel, balTxt, statement, totals } from '../lib/ledger';
import { Field, Icon, Modal } from './ui';
import { PersonPicker, type Person } from './modals';

export function usePatientEntries(pid?: string | null) {
  const on = !!pid; const f: any = { filters: [['patient_id', 'eq', pid || '-']] };
  const { data: invs = [] } = useRows<any>('invoices', f, on);
  const { data: pays = [] } = useRows<any>('payments', f, on);
  const { data: discs = [] } = useRows<any>('discounts', f, on);
  const { data: refs = [] } = useRows<any>('refunds', f, on);
  const E = statement(invs, pays, discs, refs); return { E, t: totals(E) };
}
async function balanceOf(pid: string) {
  const [i, p, d, r] = await Promise.all(['invoices', 'payments', 'discounts', 'refunds'].map(t => fetchRows<any>(t, { filters: [['patient_id', 'eq', pid]] }).catch(() => [])));
  return totals(statement(i, p, d, r));
}

/* ---------- statement (patient file › Billing, and Payments › account) ---------- */
export function Statement({ pid, name }: { pid: string; name?: string }) {
  const { role, can } = useApp(); const { E, t } = usePatientEntries(pid);
  const [m, setM] = useState(''); const [show, setShow] = useState<'all' | 'charge' | 'payment' | 'discount'>('all');
  const [bl, bc] = balLabel(t.balance); const admin = role === 'admin' || role === 'subadmin';
  // used / unused value of every charge: a course of sessions is used session by session, a surgery once it is done
  const { data: pk = [] } = useRows<any>('packages', { filters: [['patient_id', 'eq', pid]] });
  const { data: ap = [] } = useRows<any>('appointments', { select: 'id,package_id,status', filters: [['patient_id', 'eq', pid]] });
  const use = useMemo(() => { const m: Record<string, { used: number; unused: number; note: string }> = {};
    E.filter(e => e.kind === 'charge').forEach(e => { const k = (pk as any[]).find(x => x.invoice_id === e.id); const price = e.debit;
      if (!k) { m[e.id] = { used: price, unused: 0, note: '' }; return; }
      const n = Math.max(1, +k.session_count || 1), done = (ap as any[]).filter(a => a.package_id === k.id && a.status === 'Done').length, back = +k.refunded_sessions || 0;
      const unit = price / n, left = k.status === 'Cancelled' ? 0 : Math.max(0, n - done - back);
      m[e.id] = { used: Math.round(done * unit), unused: Math.round(left * unit), note: k.type === 'Surgery' ? (done ? 'Surgery done' : 'Surgery not done yet') : `${done} of ${n} sessions used${back ? ` · ${back} given back` : ''}` }; });
    return m; }, [E, pk, ap]);
  const used = Object.values(use).reduce((x, u) => x + u.used, 0), unused = Object.values(use).reduce((x, u) => x + u.unused, 0);
  const L = [...E].reverse().filter(e => show === 'all' || e.kind === show || (show === 'charge' && e.kind === 'refund'));
  return <div>
    <div className="acc-hero">
      <div className={'acc-bal ' + (t.balance > 0.5 ? 'owe' : 'ok')}><span>Balance</span><b>{money(Math.abs(t.balance))}</b><em className={'pill ' + bc}>{bl}</em></div>
      <div><span>Charges</span><b>{nf(t.charges + t.refunded)}</b></div>
      <div><span>Paid</span><b>{nf(t.paid)}</b></div>
      <div className="acc-used"><span>Used</span><b>{nf(used)}</b><em className="small">services given</em></div>
      <div className="acc-unused"><span>Unused</span><b>{nf(unused)}</b><em className="small">charged, not given yet</em></div>
      {t.returned > 0 && <div><span>Returned (unused)</span><b>{nf(t.returned)}</b></div>}
      <div><span>Discounts</span><b>{nf(t.disc)}</b>{t.pending > 0 && <em className="small">{nf(t.pending)} waiting approval</em>}</div>
      {can('payments') && <div className="acc-acts">
        <button className="btn pri" onClick={() => setM('pay')}><Icon n="money" />Take payment</button>
        <button className="btn" onClick={() => setM('disc')}>Discount</button>
        <button className="btn" onClick={() => setM('charge')}>Add charge</button>
        <button className="btn" onClick={() => setM('refund')}>Refund</button>
        <button className="iconbtn" title="Print statement" aria-label="Print statement" onClick={() => window.print()}><Icon n="file" s={16} /></button>
      </div>}
    </div>
    <div className="card flush acc-print">
      <div className="filters" style={{ padding: '12px 16px' }}><b>{name ? name + ' · ' : ''}Account statement</b><div className="perseg" style={{ marginInlineStart: 'auto' }}>{([['all', 'All'], ['charge', 'Charges'], ['payment', 'Payments'], ['discount', 'Discounts']] as const).map(([k, l]) => <button key={k} className={show === k ? 'on' : ''} onClick={() => setShow(k)}>{l}</button>)}</div></div>
      <div className="tablewrap"><table className="acc-tbl"><thead><tr><th>Date</th><th>Description</th><th className="num">Debit (charge)</th><th className="num">Used</th><th className="num">Unused</th><th className="num">Credit (paid)</th><th className="num">Balance</th>{admin && <th />}</tr></thead><tbody>
        {L.map(e => <tr key={e.kind + e.id} className={'k-' + e.kind + (e.counts ? '' : ' off')}>
          <td className="small">{fdateY(e.date)}</td>
          <td><b>{e.text}</b>{e.status && e.status !== 'Approved' && <span className={'pill ' + (e.status === 'Pending' ? 'p-warn' : 'p-bad')} style={{ marginInlineStart: 8 }}>{e.status === 'Pending' ? 'Waiting approval' : 'Rejected'}</span>}{e.sub && <div className="small muted">{e.sub}{use[e.id]?.note ? ' · ' + use[e.id].note : ''}</div>}</td>
          <td className="num">{e.debit ? nf(e.debit) : ''}</td>
          <td className="num">{use[e.id] ? <span className="u-used">{nf(use[e.id].used)}</span> : ''}</td><td className="num">{use[e.id] ? <span className={use[e.id].unused ? 'u-unused' : 'muted'}>{nf(use[e.id].unused)}</span> : ''}</td>
          <td className="num">{e.credit ? nf(e.credit) : ''}</td>
          <td className="num"><b className={(e.bal || 0) > 0.5 ? 'neg' : (e.bal || 0) < -0.5 ? 'pos' : ''}>{balTxt(e.bal || 0)}</b></td>
          {admin && <td style={{ textAlign: 'right' }}>{e.kind === 'discount' && e.status === 'Pending' && <DecideBtns d={e.raw} />}</td>}</tr>)}
        {!L.length && <tr><td colSpan={8}><div className="empty">No charges or payments yet</div></td></tr>}
      </tbody>{E.length > 0 && <tfoot><tr><td colSpan={2}><b>Total</b></td><td className="num"><b>{nf(t.charges + t.refunded)}</b></td><td className="num"><b className="u-used">{nf(used)}</b></td><td className="num"><b className="u-unused">{nf(unused)}</b></td><td className="num"><b>{nf(t.paid + t.disc + t.returned)}</b></td><td className="num"><b>{balTxt(t.balance)}</b></td>{admin && <td />}</tr></tfoot>}</table></div>
    </div>
    {m === 'pay' && <PayModal patientId={pid} onClose={() => setM('')} />}
    {m === 'disc' && <DiscountModal patientId={pid} onClose={() => setM('')} />}
    {m === 'charge' && <ChargeModal patientId={pid} onClose={() => setM('')} />}
    {m === 'refund' && <RefundModal patientId={pid} onClose={() => setM('')} />}
  </div>;
}

export function DecideBtns({ d }: { d: any }) {
  const { me, toast, log } = useApp(); const inv = useInvalidate();
  const go = async (ok: boolean) => { try { await update('discounts', d.id, { status: ok ? 'Approved' : 'Rejected', decided_by: me?.name, decided_at: new Date().toISOString() }); log(ok ? 'Approved discount' : 'Rejected discount', nf(d.amount)); inv('discounts', 'patient_accounts'); toast(ok ? 'Discount approved' : 'Discount rejected'); } catch (e: any) { toast(e.message, 'err'); } };
  return <span style={{ whiteSpace: 'nowrap' }}><button className="btn sm pri" onClick={() => go(true)}>Approve</button> <button className="btn sm" onClick={() => go(false)}>Reject</button></span>;
}

/* ---------- picker shared by the money modals ---------- */
function usePatient(patientId?: string) {
  const [p, setP] = useState<Person | null>(null); const [bal, setBal] = useState<ReturnType<typeof totals> | null>(null);
  useEffect(() => { if (!patientId) return; fetchRows<any>('patients', { select: 'id,name,phone,file_no', filters: [['id', 'eq', patientId]] }).then(r => r[0] && setP({ kind: 'patient', id: r[0].id, name: r[0].name, phone: r[0].phone, sub: `File ${r[0].file_no || '—'}` })); }, [patientId]);
  useEffect(() => { setBal(null); if (p) balanceOf(p.id).then(setBal); }, [p?.id]);
  const pick = <>{!patientId && <Field label="Patient"><PersonPicker value={p} onChange={setP} allowLeads={false} /></Field>}
    {p && <div className="acc-mini"><b>{p.name}</b>{bal ? <span className={'pill ' + balLabel(bal.balance)[1]}>{bal.balance > 0.5 ? `Owes ${money(bal.balance)}` : bal.balance < -0.5 ? `In credit ${money(-bal.balance)}` : 'Settled'}</span> : <span className="small muted">Loading balance…</span>}</div>}</>;
  return { p, bal, pick };
}

export function PayModal({ patientId, onClose }: { patientId?: string; invoiceId?: string; onClose: () => void }) {
  const { ref, me, toast, log } = useApp(); const inv = useInvalidate(); const { p, bal, pick } = usePatient(patientId);
  const [amount, setAmount] = useState(''); const [method, setMethod] = useState(ref.methods.find(m => m.enabled)?.name || 'Cash'); const [bank, setBank] = useState(''); const [refNo, setRefNo] = useState(''); const [busy, setBusy] = useState(false);
  useEffect(() => { if (bal && bal.balance > 0 && !amount) setAmount(String(Math.round(bal.balance))); }, [bal]);
  async function save() {
    if (!p) return toast('Choose the patient', 'err'); const amt = +amount; if (!(amt > 0)) return toast('Enter the amount', 'err');
    setBusy(true);
    try { const rc = 'RC-' + Math.floor(10000 + Math.random() * 89999);
      await insert('payments', { id: newId('PM'), patient_id: p.id, invoice_id: null, date: today(), amount: amt, method, bank: bank || null, ref: refNo || rc, by_name: me?.name });
      log('Took payment', `${p.name} · ${money(amt)} · ${method}`); inv('payments', 'patient_accounts', 'invoice_balances');
      toast(`${money(amt)} received from ${p.name}. Receipt ${refNo || rc}.`); onClose();
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  }
  const m = ref.methods.find(x => x.name === method);
  return <Modal title="Take payment" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" disabled={busy} onClick={save}>Save payment{+amount > 0 ? ' · ' + money(+amount) : ''}</button></>}>
    {pick}
    <p className="small muted" style={{ marginTop: 0 }}>The payment goes on the patient's account and lowers the balance. It isn't tied to one service.</p>
    <div className="grid2">
      <Field label="Amount (EGP)"><input type="number" min={1} value={amount} onChange={e => setAmount(e.target.value)} autoFocus={!!patientId} /></Field>
      <Field label="Method"><select value={method} onChange={e => setMethod(e.target.value)}>{ref.methods.filter(x => x.enabled).map(x => <option key={x.name}>{x.name}</option>)}</select></Field>
      {(m as any)?.needs_ref !== false && method !== 'Cash' && <><Field label="Bank / wallet"><input value={bank} onChange={e => setBank(e.target.value)} /></Field><Field label="Reference no."><input value={refNo} onChange={e => setRefNo(e.target.value)} /></Field></>}
    </div>
  </Modal>;
}

export function DiscountModal({ patientId, onClose }: { patientId?: string; onClose: () => void }) {
  const { me, role, toast, log } = useApp(); const inv = useInvalidate(); const { p, pick } = usePatient(patientId);
  const [amount, setAmount] = useState(''); const [reason, setReason] = useState(''); const [busy, setBusy] = useState(false);
  const admin = role === 'admin' || role === 'subadmin';
  async function save() {
    if (!p) return toast('Choose the patient', 'err'); if (!(+amount > 0)) return toast('Enter the discount amount', 'err'); if (!reason.trim()) return toast('Write the reason', 'err');
    setBusy(true);
    try { await insert('discounts', { id: newId('DS'), patient_id: p.id, date: today(), amount: +amount, reason: reason.trim(), status: admin ? 'Approved' : 'Pending', by_name: me?.name, ...(admin ? { decided_by: me?.name, decided_at: new Date().toISOString() } : {}) });
      log(admin ? 'Gave discount' : 'Asked for discount', `${p.name} · ${money(+amount)}`); inv('discounts', 'patient_accounts');
      toast(admin ? `Discount of ${money(+amount)} added` : `Discount of ${money(+amount)} sent for approval`); onClose();
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  }
  return <Modal title="Discount" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" disabled={busy} onClick={save}>{admin ? 'Add discount' : 'Send for approval'}</button></>}>
    {pick}
    <p className="small muted" style={{ marginTop: 0 }}>{admin ? 'As admin, your discount counts right away.' : 'The discount counts on the account only after an admin approves it.'}</p>
    <div className="grid2"><Field label="Amount (EGP)"><input type="number" min={1} value={amount} onChange={e => setAmount(e.target.value)} /></Field>
      <Field label="Reason"><input value={reason} onChange={e => setReason(e.target.value)} placeholder="e.g. Package offer, staff relative" /></Field></div>
  </Modal>;
}

export function ChargeModal({ patientId, onClose }: { patientId?: string; onClose: () => void }) {
  const { ref, toast, log } = useApp(); const inv = useInvalidate(); const { p, pick } = usePatient(patientId);
  const [sid, setSid] = useState(''); const [item, setItem] = useState(''); const [price, setPrice] = useState(''); const [docId, setDocId] = useState(''); const [busy, setBusy] = useState(false);
  async function save() {
    if (!p) return toast('Choose the patient', 'err'); if (!item.trim() || !(+price > 0)) return toast('Write what the charge is for and its price', 'err');
    setBusy(true);
    try { await insert('invoices', { id: newId('INV'), patient_id: p.id, item: item.trim(), doctor_id: docId || null, price: +price, discount: 0, discount_status: 'None', date: today() });
      log('Added charge', `${p.name} · ${item} · ${money(+price)}`); inv('invoices', 'patient_accounts', 'invoice_balances'); toast(`${money(+price)} charged to ${p.name}`); onClose();
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  }
  return <Modal title="Add a charge" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" disabled={busy} onClick={save}>Add charge</button></>}>
    {pick}
    <p className="small muted" style={{ marginTop: 0 }}>For anything charged by hand. Surgeries and sessions are charged when created, consultations and follow-ups when the patient checks in.</p>
    <div className="grid2">
      <Field label="From price list"><select value={sid} onChange={e => { const s = ref.services.find(x => x.id === e.target.value); setSid(e.target.value); if (s) { setItem(s.name); setPrice(String(s.price)); } }}><option value="">— Other —</option>{ref.services.filter(s => s.active).map(s => <option key={s.id} value={s.id}>{s.name} · {nf(s.price)}</option>)}</select></Field>
      <Field label="Doctor"><select value={docId} onChange={e => setDocId(e.target.value)}><option value="">—</option>{ref.doctors.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></Field>
      <Field label="Description"><input value={item} onChange={e => setItem(e.target.value)} placeholder="e.g. Extra InBody test" /></Field>
      <Field label="Price (EGP)"><input type="number" min={1} value={price} onChange={e => setPrice(e.target.value)} /></Field>
    </div>
  </Modal>;
}

export function RefundModal({ patientId, onClose }: { patientId?: string; onClose: () => void }) {
  const { ref, me, toast, log } = useApp(); const inv = useInvalidate(); const { p, bal, pick } = usePatient(patientId);
  const [amount, setAmount] = useState(''); const [method, setMethod] = useState('Cash'); const [reason, setReason] = useState(''); const [busy, setBusy] = useState(false);
  const maxR = bal ? bal.paid - bal.refunded : 0;
  async function save() {
    if (!p) return toast('Choose the patient', 'err'); if (!(+amount > 0) || +amount > maxR + 0.01) return toast(`Refund must be between 1 and ${nf(maxR)} (what the patient paid)`, 'err'); if (!reason.trim()) return toast('Write the reason', 'err');
    setBusy(true);
    try { await insert('refunds', { id: newId('RF'), date: today(), patient_id: p.id, invoice_id: null, method, amount: +amount, reason: reason.trim(), by_name: me?.name });
      log('Refunded', `${p.name} · ${money(+amount)}`); inv('refunds', 'patient_accounts', 'invoice_balances'); toast(`${money(+amount)} refunded to ${p.name}`); onClose();
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  }
  return <Modal title="Refund" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" disabled={busy} onClick={save}>Save refund</button></>}>
    {pick}
    <p className="small muted" style={{ marginTop: 0 }}>Money given back to the patient. It's added to the account as a debit.{bal ? ` Up to ${money(maxR)}.` : ''}</p>
    <div className="grid2"><Field label="Amount (EGP)"><input type="number" min={1} value={amount} onChange={e => setAmount(e.target.value)} /></Field>
      <Field label="Method"><select value={method} onChange={e => setMethod(e.target.value)}>{ref.methods.filter(x => x.enabled).map(x => <option key={x.name}>{x.name}</option>)}</select></Field>
      <Field label="Reason"><input value={reason} onChange={e => setReason(e.target.value)} /></Field></div>
  </Modal>;
}
