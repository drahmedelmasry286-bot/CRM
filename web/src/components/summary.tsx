// The patient's summary: where they are in the treatment (with arrows), a progress table,
// what is missing, the last visit, whether they follow up regularly, the decision and the surgery money.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../lib/app';
import { insert, newId, update, useInvalidate, useRows } from '../lib/db';
import { daysBetween, fdateY, hm, money, today } from '../lib/format';
import { DEC_LABEL, progressOf, type PCtx, type Progress, type PState } from '../lib/progress';
import { deskOfPatient, DESKS, kindOf, VISITS } from '../lib/visits';
import type { Appointment, Patient } from '../lib/types';
import { Field, Icon, Modal } from './ui';

export const PS_LABEL: Record<PState, string> = { done: 'Done', now: 'Booked / in progress', due: 'Due now', late: 'Missed', missing: 'Missing', later: 'Later', na: '—' };

/** Loads what the progress needs, for one patient or for all. */
export function useProgressCtx(pid?: string) {
  const { ref, money: moneyOk } = useApp();
  const f = pid ? [['patient_id', 'eq', pid] as any] : [];
  const { data: appts = [] } = useRows<Appointment>('appointments', { select: 'id,patient_id,date,time,type,status,visit_kind,service_id', filters: f });
  const { data: forms = [] } = useRows<any>('clinic_forms', { select: 'patient_id,kind,timepoint,date', filters: f });
  const { data: inbody = [] } = useRows<any>('inbody', { select: 'patient_id,date', filters: f });
  const { data: pkgs = [] } = useRows<any>('packages', { select: 'patient_id,type,price,status,deposit,pay_plan,created', filters: f });
  const { data: accts = [] } = useRows<any>('patient_accounts', { filters: f }, moneyOk);
  const { data: rx = [] } = useRows<any>('prescriptions', { select: 'patient_id,date', filters: f });
  const dep = +(ref.settings.surgery_deposit ?? 5000) || 5000;
  return (p: Patient): Progress => progressOf(p, { appts, forms, inbody, pkgs, rx, acct: (accts as any[]).find(a => a.patient_id === p.id) || null, depositDefault: dep } as PCtx);
}

/** ✓ Consultation ➜ ✓ Labs ➜ ● Decision ➜ ○ Surgery … */
export function StageArrows({ pr }: { pr: Progress }) {
  const groups: { g: string; st: PState }[] = [];
  pr.rows.forEach(r => { if (r.key === 'file') return; const g = groups.find(x => x.g === r.group); const rank = (s: PState) => ({ late: 5, missing: 4, due: 3, now: 2, later: 1, done: 0, na: -1 } as any)[s];
    if (!g) groups.push({ g: r.group, st: r.state }); else if (g.st === 'done' && r.state !== 'done' && r.state !== 'na') g.st = r.state === 'later' ? 'now' : r.state; else if (rank(r.state) > rank(g.st) && g.st !== 'later') g.st = r.state; });
  const cur = groups.findIndex(g => g.st !== 'done' && g.st !== 'na');
  return <div className="sarr">{groups.map((g, i) => <span key={g.g} className="sarr-i">{i > 0 && <i className={'sarr-a' + (i <= cur || cur < 0 ? ' on' : '')}>➜</i>}
    <span className={'sarr-s s-' + (g.st === 'done' ? 'done' : i === cur ? (['late', 'missing', 'due'].includes(g.st) ? 'bad' : 'now') : g.st === 'na' ? 'na' : 'later')}>{g.st === 'done' ? '✓ ' : i === cur ? '● ' : ''}{g.g}</span></span>)}</div>;
}

export function PatientSummary({ P, onTab }: { P: Patient & { track?: string; decision?: string; decision_note?: string }; onTab?: (t: string) => void }) {
  const { money: moneyOk } = useApp(); const prog = useProgressCtx(P.id); const pr = prog(P);
  const { data: appts = [] } = useRows<Appointment>('appointments', { filters: [['patient_id', 'eq', P.id]] });
  const desk = deskOfPatient(P, appts); const nav = useNavigate(); const [dec, setDec] = useState(false);
  const lv = pr.lastVisit; const ago = lv ? daysBetween(lv.date, today()) : null;
  const groups = [...new Set(pr.rows.map(r => r.group))];
  return <div className="psum">
    <div className="card psum-top">
      <div className="psum-h"><div><span className={'vk tone-' + DESKS[desk].tone}>{DESKS[desk].label + ' team'}</span><h2>{pr.track === 'capsule' ? 'Capsule journey' : 'Surgery journey'}</h2></div>
        <div className="psum-pct"><b>{pr.pct}%</b><span>done</span><div className="bk-bar"><span style={{ width: pr.pct + '%' }} /></div></div></div>
      <StageArrows pr={pr} />
      <table className="psum-facts"><tbody>
        <tr><th>Reached</th><td><b>{pr.stage}</b></td><th>Next step</th><td className={pr.next && ['missing', 'late', 'due'].includes(pr.next.state) ? 'bad' : ''}>{pr.next ? <><b>{pr.next.label}</b>{pr.next.date ? ' · ' + fdateY(pr.next.date) : ''}{pr.next.note ? <span className="muted"> · {pr.next.note}</span> : null}</> : 'Nothing left'}</td></tr>
        <tr><th>Last visit</th><td>{lv ? <>{fdateY(lv.date)} · {kindOf(lv) ? VISITS[kindOf(lv)!].short : lv.type} <span className={ago! > 120 ? 'bad' : 'muted'}>({ago === 0 ? 'today' : ago + ' days ago'})</span></> : 'None yet'}</td><th>Next booking</th><td>{pr.nextVisit ? <>{fdateY(pr.nextVisit.date)} {hm(pr.nextVisit.time)} · {kindOf(pr.nextVisit) ? VISITS[kindOf(pr.nextVisit)!].short : pr.nextVisit.type}</> : <span className="bad">Nothing booked</span>}</td></tr>
        <tr><th>Follow-ups</th><td>{pr.regular ? <span className={'pill p-' + pr.regular.cls}>{pr.regular.label}</span> : <span className="muted">Not started</span>}</td>
          <th>{pr.track === 'surgery' ? 'Decision' : 'Missing'}</th><td>{pr.track === 'surgery' ? (pr.decision ? <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}><span className={'pill ' + (pr.decision.state === 'surgery' ? 'p-good' : pr.decision.state === 'expired' ? 'p-bad' : 'p-warn')}>{pr.decision.label}</span>{!['surgery', 'declined', 'capsule'].includes(pr.decision.state) && <span className="small">{pr.decision.state === 'expired' ? `ended ${fdateY(pr.decision.until)}` : `${pr.decision.daysLeft} days left · until ${fdateY(pr.decision.until)}`}</span>}{pr.decision.state !== 'surgery' && <button className="lnk small" onClick={() => setDec(true)}>Change</button>}</div> : <span className="muted">After the consultation</span>) : pr.missing.length ? <span className="bad">{pr.missing.length} item{pr.missing.length > 1 ? 's' : ''}</span> : 'Nothing'}</td></tr>
        {moneyOk && pr.pay && <tr><th>Surgery money</th><td colSpan={3}><span className={'pill p-' + pr.pay.cls}>{pr.pay.label}</span> <b>{money(pr.pay.paid)}</b> paid of {money(pr.pay.price)} · deposit {money(pr.pay.deposit)} · {pr.pay.plan === 'deposit_half_rest' ? 'plan: deposit → half → rest on surgery day' : pr.pay.plan === 'full' ? 'plan: paid in one go' : 'plan: deposit → the rest before surgery'}</td></tr>}
      </tbody></table>
      {P.decision_note && <p className="small muted" style={{ margin: '8px 0 0' }}>Decision note: {P.decision_note}</p>}
    </div>
    {pr.missing.length > 0 && <div className="card psum-miss"><h3><Icon n="flag" s={15} />Missing or late ({pr.missing.length})</h3><ul>{pr.missing.map(r => <li key={r.key} className={'s-' + r.state}><b>{r.label}</b>{r.date ? ' · ' + fdateY(r.date) : ''}{r.note ? ' · ' + r.note : ''}</li>)}</ul>
      <div className="row" style={{ gap: 8 }}><button className="btn sm pri" onClick={() => nav('/book?patient=' + P.id)}><Icon n="calendar" s={13} />Book a visit</button>{onTab && <button className="btn sm" onClick={() => onTab('sheets')}>Open the medical sheets</button>}</div></div>}
    <div className="card flush"><div className="tablewrap"><table className="ptab"><thead><tr><th style={{ width: '34%' }}>Step</th><th>Status</th><th>Date</th><th>Note</th></tr></thead><tbody>
      {groups.map(g => [<tr key={'g' + g} className="ptab-g"><td colSpan={4}>{g}</td></tr>, ...pr.rows.filter(r => r.group === g).map(r => <tr key={r.key} className={'ptab-r s-' + r.state}><td>{r.label}</td><td><span className={'ps ps-' + r.state}>{r.state === 'done' ? '✓ ' : r.state === 'late' || r.state === 'missing' ? '✗ ' : r.state === 'now' ? '● ' : ''}{PS_LABEL[r.state]}</span></td><td>{r.date ? fdateY(r.date) : '—'}</td><td className="small">{r.note || ''}</td></tr>)])}
    </tbody></table></div></div>
    {dec && <DecisionModal pid={P.id} onClose={() => setDec(false)} />}
  </div>;
}

/** After a consultation without a surgery booked: the patient has 3 months to decide. */
export function DecisionModal({ pid, onClose }: { pid: string; onClose: () => void }) {
  const { me, toast, log } = useApp(); const inv = useInvalidate();
  const { data: rows = [] } = useRows<any>('patients', { select: 'id,name,decision,decision_note', filters: [['id', 'eq', pid]] }); const p = rows[0];
  const [d, setD] = useState<string | null>(null); const [note, setNote] = useState<string | null>(null);
  const cur = d ?? p?.decision ?? 'undecided'; const nt = note ?? p?.decision_note ?? '';
  const save = async () => { try { await update('patients', pid, { decision: cur, decision_note: nt || null, decision_at: new Date().toISOString(), decision_by: me?.name || null }); await insert('patient_posts', { id: newId('PP'), patient_id: pid, text: `Decision: ${DEC_LABEL[cur]}${nt ? ' · ' + nt : ''}`, context: 'decision', by_name: me?.name, by_role: me?.role, staff_id: me?.id }).catch(() => {}); log('Decision', `${p?.name} · ${DEC_LABEL[cur]}`); inv('patients', 'patient_posts'); toast(`${p?.name}: ${DEC_LABEL[cur]}`); onClose(); } catch (e: any) { toast(e.message, 'err'); } };
  return <Modal title={'Decision · ' + (p?.name || '')} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" onClick={save}><Icon n="check" />Save</button></>}>
    <p className="small muted" style={{ marginTop: 0 }}>The patient came for the consultation and did not book a surgery. They have 3 months from the consultation to decide.</p>
    <div className="dec-opts">{(['thinking', 'undecided', 'capsule', 'declined'] as const).map(k => <button key={k} type="button" className={cur === k ? 'on' : ''} onClick={() => setD(k)}><b>{DEC_LABEL[k]}</b><span>{k === 'thinking' ? 'Interested, will tell us' : k === 'undecided' ? 'No answer yet' : k === 'capsule' ? 'Prefers the capsule' : 'Will not do it'}</span></button>)}</div>
    <div style={{ marginTop: 12 }}><Field label="Note"><textarea rows={2} value={nt} onChange={e => setNote(e.target.value)} placeholder="e.g. Will decide after talking to her husband, call on the 15th" /></Field></div>
  </Modal>;
}
