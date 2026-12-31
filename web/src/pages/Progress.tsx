// Every patient on one page: how far they got, the next step, what is missing, their last visit,
// whether they follow up regularly, and (after a consultation) their decision.
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../lib/app';
import { useRows } from '../lib/db';
import { daysBetween, fdate, fdateY, today } from '../lib/format';
import { deskOfPatient, DESK_KEYS, DESKS, kindOf, myDesk, VISITS, type Desk } from '../lib/visits';
import { DecisionModal, StageArrows, useProgressCtx } from '../components/summary';
import { Avatar, CountTabs, Loading, Search } from '../components/ui';
import type { Appointment, Patient } from '../lib/types';

export default function Progress() {
  const { me } = useApp(); const nav = useNavigate();
  const { data: pats, isLoading } = useRows<Patient & { track?: string; decision?: string }>('patients', { order: [['name']] });
  const { data: appts = [] } = useRows<Appointment>('appointments', { select: 'id,patient_id,date,type,status,visit_kind' });
  const prog = useProgressCtx();
  const fixed = myDesk(me); const [deskSel, setDeskSel] = useState<Desk | ''>(''); const desk = fixed || deskSel;
  const [tab, setTab] = useState('all'); const [q, setQ] = useState(''); const [dec, setDec] = useState<string | null>(null);
  const rows = useMemo(() => (pats || []).map(p => ({ p, pr: prog(p), desk: deskOfPatient(p, appts) })), [pats, appts, prog]);
  const base = rows.filter(r => (!desk || r.desk === desk) && (!q || (r.p.name + r.p.phone + (r.p.file_no || '')).toLowerCase().includes(q.toLowerCase())));
  const isDeciding = (r: typeof rows[0]) => !!r.pr.decision && ['thinking', 'undecided', 'expired'].includes(r.pr.decision.state);
  const T: Record<string, (r: typeof rows[0]) => boolean> = {
    all: () => true, miss: r => r.pr.missing.length > 0, dec: isDeciding,
    irr: r => !!r.pr.regular && r.pr.regular.cls !== 'good', none: r => !r.pr.nextVisit && !['declined'].includes(r.pr.decision?.state || ''),
  };
  const L = base.filter(T[tab]).sort((a, b) => tab === 'dec' ? (a.pr.decision?.daysLeft ?? 0) - (b.pr.decision?.daysLeft ?? 0) : 0);
  if (isLoading) return <Loading />;
  return <div>
    {fixed ? <div className={'desk-b tone-' + DESKS[fixed].tone}><b>Your team: {DESKS[fixed].label}</b><span>Only your team's patients are shown</span></div>
      : <div className="desk-sel">{([['', 'All teams'], ...DESK_KEYS.map(k => [k, DESKS[k].label])] as [Desk | '', string][]).map(([k, l]) => <button key={k} className={(desk === k ? 'on ' : '') + (k ? 'tone-' + DESKS[k as Desk].tone : '')} onClick={() => setDeskSel(k)}>{l}<em>{rows.filter(r => !k || r.desk === k).length}</em></button>)}</div>}
    <div className="fu2-top"><CountTabs value={tab} onChange={setTab} tabs={[['all', 'All', base.length], ['miss', 'Missing something', base.filter(T.miss).length, 'bad'], ['dec', 'Deciding (3 months)', base.filter(T.dec).length], ['irr', 'Not regular', base.filter(T.irr).length, 'bad'], ['none', 'Nothing booked', base.filter(T.none).length]]} /></div>
    <div className="card fu2-bar"><Search value={q} onChange={setQ} placeholder="Name, phone or file number" /></div>
    <div className="card flush"><div className="tablewrap"><table className="prg"><thead><tr><th>Patient</th><th style={{ width: '30%' }}>Where they are</th><th>Next step</th><th>Missing</th><th>Last visit</th><th>{tab === 'dec' ? 'Decision' : 'Follow-ups'}</th></tr></thead><tbody>
      {L.map(({ p, pr, desk: dk }) => { const lv = pr.lastVisit; const ago = lv ? daysBetween(lv.date, today()) : null; return <tr key={p.id} className="prow" onClick={() => nav(`/patients/${p.id}?tab=overview`)}>
        <td><div className="pcell"><Avatar name={p.name} size={30} /><div><b className="pnm">{p.name}</b><span><span className={'vk tone-' + DESKS[dk].tone}>{DESKS[dk].label}</span> {p.file_no}</span></div></div></td>
        <td><StageArrows pr={pr} /><div className="prg-bar"><div className="bk-bar"><span style={{ width: pr.pct + '%' }} /></div><span>{pr.pct}%</span></div></td>
        <td className={pr.next && ['missing', 'late', 'due'].includes(pr.next.state) ? 'bad' : ''}>{pr.next ? <><b>{pr.next.label}</b><div className="small">{pr.next.date ? fdate(pr.next.date) : ''}{pr.next.note ? ' · ' + pr.next.note : ''}</div></> : <span className="muted">Done</span>}</td>
        <td>{pr.missing.length ? <span className="prg-miss" title={pr.missing.map(m => m.label).join(', ')}>{pr.missing.slice(0, 2).map(m => m.label).join(', ')}{pr.missing.length > 2 ? ` +${pr.missing.length - 2}` : ''}</span> : <span className="ok">✓ Nothing</span>}</td>
        <td>{lv ? <><b>{fdateY(lv.date)}</b><div className={'small ' + (ago! > 120 ? 'bad' : 'muted')}>{ago === 0 ? 'today' : ago + ' days ago'} · {kindOf(lv) ? VISITS[kindOf(lv)!].short : lv.type}</div></> : <span className="muted">Never came</span>}</td>
        <td onClick={e => { if (tab === 'dec') { e.stopPropagation(); setDec(p.id); } }}>{tab === 'dec' && pr.decision ? <><span className={'pill ' + (pr.decision.state === 'expired' ? 'p-bad' : 'p-warn')}>{pr.decision.label}</span><div className="small">{pr.decision.state === 'expired' ? `ended ${fdate(pr.decision.until)}` : `${pr.decision.daysLeft} days left`} · <button className="lnk small">Change</button></div></>
          : pr.regular ? <span className={'pill p-' + pr.regular.cls}>{pr.regular.came}/{pr.regular.of} · {pr.regular.cls === 'good' ? 'Regular' : pr.regular.cls === 'bad' ? 'Stopped coming' : 'Not regular'}</span> : pr.decision && pr.decision.state !== 'surgery' ? <span className="pill p-warn">{pr.decision.label}</span> : <span className="muted small">—</span>}</td>
      </tr>; })}
      {!L.length && <tr><td colSpan={6}><div className="empty">No patients here</div></td></tr>}
    </tbody></table></div></div>
    {dec && <DecisionModal pid={dec} onClose={() => setDec(null)} />}
  </div>;
}
