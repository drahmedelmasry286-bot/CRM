// Patient file › Sessions & surgeries: everything the patient was given as sessions or surgery, in striped tables.
import { useState } from 'react';
import { useApp } from '../lib/app';
import { useRows } from '../lib/db';
import { fdateY, hm, nf } from '../lib/format';
import type { Patient } from '../lib/types';
import { ApptPill, Icon } from './ui';
import { AddServiceModal, ApptModal, BookModal } from './modals';
import { SurgeryPanel } from './surgery';

const ACTIVE = ['Booked', 'Confirmed', 'Arrived', 'With doctor'];
export function PkgTab({ P }: { P: Patient }) {
  const { ref, doc, room, role, money: moneyOk } = useApp();
  const { data: pk = [] } = useRows<any>('packages', { filters: [['patient_id', 'eq', P.id]], order: [['created', false]] });
  const { data: ap = [] } = useRows<any>('appointments', { filters: [['patient_id', 'eq', P.id]], order: [['date', false], ['time', false]] });
  const [kind, setKind] = useState<'' | 'Session' | 'Surgery'>(''); const [m, setM] = useState<any>(null);
  const canBook = role !== 'doctor' && role !== 'lab';
  const sur = (x: any) => x.type === 'Surgery';
  const rows = pk.filter((x: any) => !kind || (kind === 'Surgery') === sur(x)).map((x: any) => {
    const A = ap.filter((a: any) => a.package_id === x.id); const n = Math.max(1, +x.session_count || 1);
    const used = A.filter((a: any) => a.status === 'Done').length, booked = A.filter((a: any) => ACTIVE.includes(a.status)).length, back = +x.refunded_sessions || 0;
    const left = x.status === 'Cancelled' ? 0 : Math.max(0, n - used - booked - back), unit = +x.price / n;
    return { x, A, n, used, booked, back, left, unit, name: ref.services.find(s => s.id === x.service_id)?.name || x.type || 'Package' };
  });
  const visits = ap.filter((a: any) => a.package_id && pk.some((x: any) => x.id === a.package_id && (!kind || (kind === 'Surgery') === sur(x))) || (!a.package_id && (kind === 'Surgery' ? /surg/i.test(a.type) : kind === 'Session' ? /session/i.test(a.type) : /surg|session/i.test(a.type))));
  const pkName = (id?: string) => rows.find(r => r.x.id === id)?.name;
  const T = rows.reduce((s, r) => ({ n: s.n + r.n, used: s.used + r.used, booked: s.booked + r.booked, left: s.left + r.left, price: s.price + +r.x.price, uv: s.uv + r.used * r.unit, lv: s.lv + (r.left + r.booked) * r.unit }), { n: 0, used: 0, booked: 0, left: 0, price: 0, uv: 0, lv: 0 });
  return <div>
    <div className="card dbar"><div className="perseg">{([['', 'All'], ['Session', 'Sessions'], ['Surgery', 'Surgeries']] as const).map(([k, l]) => <button key={k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{l} <span className="muted">{pk.filter((x: any) => !k || (k === 'Surgery') === sur(x)).length}</span></button>)}</div>
      <div className="grow" />{canBook && <><button className="btn" onClick={() => setM({ k: 'create', t: 'Session' })}><Icon n="sessions" s={14} />Create sessions</button><button className="btn" onClick={() => setM({ k: 'create', t: 'Surgery' })}><Icon n="pin" s={14} />Create surgery</button></>}</div>
    <div className="card flush"><div className="card-h" style={{ padding: '14px 16px 0' }}><h2>Created sessions & surgeries</h2><span className="small muted">{rows.length}</span></div><div className="tablewrap"><table><thead><tr>
      <th>Type</th><th>Service</th><th>Doctor</th><th>Sessions</th>{moneyOk && <><th className="num">Price</th><th className="num">Used / unused</th></>}<th>Status</th><th /></tr></thead><tbody>
      {rows.map(r => { const nx = r.A.filter((a: any) => ACTIVE.includes(a.status)).sort((a: any, b: any) => (a.date + a.time).localeCompare(b.date + b.time))[0]; const last = r.A.find((a: any) => a.status === 'Done');
        return <tr key={r.x.id}><td><span className={'apk ' + (sur(r.x) ? 'k-s' : 'k-n')}>{sur(r.x) ? 'Surgery' : 'Sessions'}</span></td>
          <td style={{ minWidth: 170 }}><b>{r.name}</b>{sur(r.x) && <div className="small" style={{ color: r.x.checklist_path ? '#1e9467' : '#c9384f' }}>{r.x.checklist_path ? 'Checklist ✓' : 'Checklist missing'}{r.x.hospital_id ? ' · ' + (ref.hospitals.find(h => h.id === r.x.hospital_id)?.name || '') : ''}</div>}{r.back > 0 && <div className="small muted">{r.back} given back</div>}</td>
          <td className="small nowrap">{doc(r.x.doctor_id).name}<div className="muted">Created {fdateY(r.x.created)}</div></td>
          <td className="nowrap"><div className="bl-p" style={{ width: 110 }}><i style={{ width: Math.round(r.used / r.n * 100) + '%' }} /></div><span className="small"><b>{r.used}</b>/{r.n} done{r.booked ? ` · ${r.booked} booked` : ''} · <b>{r.left}</b> left</span></td>
          {moneyOk && <><td className="num">{nf(+r.x.price)}</td><td className="num nowrap"><span className="small muted">used </span><span className="u-used">{nf(Math.round(r.used * r.unit))}</span><div><span className="small muted">unused </span><span className="u-unused">{nf(Math.round((r.left + r.booked) * r.unit))}</span></div></td></>}
          <td><span className={'pill ' + (r.x.status === 'Active' ? 'p-good' : r.x.status === 'Cancelled' ? 'p-bad' : '')}>{r.x.status}</span>{r.x.approval && r.x.approval !== 'Not needed' && <div className="small muted">{r.x.approval}</div>}
            <div className="small">{nx ? <>Next {fdateY(nx.date)} · {hm(nx.time)}</> : last ? <span className="muted">Last {fdateY(last.date)}</span> : null}</div></td>
          <td><div className="row" style={{ gap: 6, justifyContent: 'flex-end', flexWrap: 'nowrap' }}>{sur(r.x) && <button className="btn sm" onClick={() => setM({ k: 'surg', id: r.x.id })}>Open</button>}{canBook && r.x.status === 'Active' && r.left > 0 && <button className="btn sm pri" onClick={() => setM({ k: 'book', x: r.x })}>Book {sur(r.x) ? 'date' : 'next'}</button>}</div></td></tr>; })}
      {!rows.length && <tr><td colSpan={8}><div className="empty">No sessions or surgeries created yet</div></td></tr>}
    </tbody>{rows.length > 1 && <tfoot><tr><td colSpan={3}><b>Total</b></td><td className="small"><b>{T.used}</b>/{T.n} done · <b>{T.left}</b> left</td>{moneyOk && <><td className="num"><b>{nf(T.price)}</b></td><td className="num"><b className="u-used">{nf(Math.round(T.uv))}</b><div><b className="u-unused">{nf(Math.round(T.lv))}</b></div></td></>}<td colSpan={2} /></tr></tfoot>}</table></div></div>

    <div className="card flush" style={{ marginTop: 14 }}><div className="card-h" style={{ padding: '14px 16px 0' }}><h2>Every session & surgery visit</h2><span className="small muted">{visits.length}</span></div><div className="tablewrap"><table><thead><tr><th>Date</th><th>Time</th><th>Type</th><th>Service</th><th>Doctor</th><th>Branch / hospital</th><th>Room</th><th>Status</th></tr></thead><tbody>
      {visits.map((a: any) => <tr key={a.id} onClick={() => setM({ k: 'appt', id: a.id })} style={{ cursor: 'pointer' }}><td className="nowrap"><b>{fdateY(a.date)}</b></td><td className="small">{hm(a.time)}</td><td><span className={'apk ' + (/surg/i.test(a.type) ? 'k-s' : 'k-n')}>{/surg/i.test(a.type) ? 'Surgery' : 'Session'}</span></td>
        <td className="small">{pkName(a.package_id) || ref.services.find(s => s.id === a.service_id)?.name || a.type}</td><td className="small">{doc(a.doctor_id).name}</td>
        <td className="small">{ref.branches.find(b => b.id === a.branch_id)?.name || ref.hospitals.find(h => h.id === a.hospital_id)?.name || '—'}</td><td className="small">{room(a.room_id)?.name || '—'}</td><td><ApptPill s={a.status} />{a.cancel_reason && <div className="small muted">{a.cancel_reason}</div>}</td></tr>)}
      {!visits.length && <tr><td colSpan={8}><div className="empty">No session or surgery visits yet</div></td></tr>}</tbody></table></div></div>
    {m?.k === 'create' && <AddServiceModal patientId={P.id} type={m.t} onClose={() => setM(null)} />}
    {m?.k === 'surg' && <SurgeryPanel pkgId={m.id} onClose={() => setM(null)} />}
    {m?.k === 'book' && <BookModal o={{ patientId: P.id, docId: m.x.doctor_id || undefined, type: sur(m.x) ? 'Surgery' : 'Session', packageId: m.x.id }} onClose={() => setM(null)} />}
    {m?.k === 'appt' && <ApptModal id={m.id} onClose={() => setM(null)} />}
  </div>;
}
