import { useState } from 'react';
import { useApp } from '../lib/app';
import { useRows } from '../lib/db';
import { inR, perRange, PERIODS } from '../lib/clinic';
import { money, nf, sum } from '../lib/format';
import { Kpis } from '../components/ui';

export default function Reports() {
  const { ref, staffName, money: moneyOk } = useApp(); const [per, setPer] = useState('30d'); const r = perRange(per);
  const { data: leads = [] } = useRows<any>('leads', { select: 'id,status,source,agent_id,created_at', filters: [['created_at', 'gte', r.from]] });
  const { data: appts = [] } = useRows<any>('appointments', { select: 'id,date,status,doctor_id,type', filters: [['date', 'gte', r.from], ['date', 'lte', r.to]] });
  const { data: invs = [] } = useRows<any>('invoice_balances', { filters: [['date', 'gte', r.from], ['date', 'lte', r.to]] }, moneyOk);
  const { data: pays = [] } = useRows<any>('payments', { filters: [['date', 'gte', r.from], ['date', 'lte', r.to]] }, moneyOk);
  const bookedSt = ['Booked', 'Attended'];
  const bySrc: Record<string, [number, number]> = {}; leads.forEach(l => { const s = l.source || 'Other'; bySrc[s] = bySrc[s] || [0, 0]; bySrc[s][0]++; if (bookedSt.includes(l.status)) bySrc[s][1]++; });
  const byAgent: Record<string, [number, number]> = {}; leads.forEach(l => { const a = l.agent_id || ''; byAgent[a] = byAgent[a] || [0, 0]; byAgent[a][0]++; if (bookedSt.includes(l.status)) byAgent[a][1]++; });
  const byDoc = ref.doctors.map(d => { const A = appts.filter(a => a.doctor_id === d.id && inR(a.date, r)); return { d, done: A.filter(a => a.status === 'Done').length, ns: A.filter(a => a.status === 'No-show').length, rev: sum(invs.filter(i => i.doctor_id === d.id), i => i.net) }; });
  const tbl = (title: string, head: string[], rows: (string | number)[][]) => <div className="card flush" style={{ marginBottom: 14 }}><div className="aps-h"><h2>{title}</h2></div><table className="tbl-clean"><thead><tr>{head.map((h, i) => <th key={h} className={i ? 'num' : ''}>{h}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={j ? 'num' : ''}>{j ? c : <b>{c}</b>}</td>)}</tr>)}</tbody></table></div>;
  return <div>
    <div className="ph-row"><div className="perbar"><select className="persel" value={per} onChange={e => setPer(e.target.value)}>{PERIODS.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></div></div>
    <Kpis items={[{ l: 'Leads', v: leads.length }, { l: 'Booked', v: leads.filter(l => bookedSt.includes(l.status)).length, s: `${leads.length ? Math.round(leads.filter(l => bookedSt.includes(l.status)).length / leads.length * 100) : 0}%` }, { l: 'Visits done', v: appts.filter(a => a.status === 'Done').length }, { l: 'No-shows', v: appts.filter(a => a.status === 'No-show').length, cls: 'bad' }, ...(moneyOk ? [{ l: 'Invoiced', v: money(sum(invs, i => i.net)) }, { l: 'Collected', v: money(sum(pays, p => p.amount)) }] : [])]} />
    <div className="grid2" style={{ alignItems: 'start' }}>
      {tbl('Leads by source', ['Source', 'Leads', 'Booked', 'Rate'], Object.entries(bySrc).sort((a, b) => b[1][0] - a[1][0]).map(([s, [n, b]]) => [s, n, b, Math.round(b / n * 100) + '%']))}
      {tbl('Agents', ['Agent', 'Leads', 'Booked', 'Rate'], Object.entries(byAgent).map(([a, [n, b]]) => [staffName(a), n, b, Math.round(b / n * 100) + '%']))}
    </div>
    {tbl('Doctors', ['Doctor', 'Visits done', 'No-shows', ...(moneyOk ? ['Invoiced (EGP)'] : [])], byDoc.map(x => [x.d.name, x.done, x.ns, ...(moneyOk ? [nf(x.rev)] : [])]))}
  </div>;
}
