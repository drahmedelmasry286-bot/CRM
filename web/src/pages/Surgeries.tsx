import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../lib/app';
import { update, useInvalidate, useRows } from '../lib/db';
import { fdate, hm, today } from '../lib/format';
import { ApptPill, Icon, Tabs } from '../components/ui';
import { AddServiceModal } from '../components/modals';
import { DoctorSlots } from '../components/DoctorSlots';
import { PkgList } from './Sessions';
import { SurgeryPanel } from '../components/surgery';
import type { Appointment, Pkg } from '../lib/types';

const CHECKS: [string, string][] = [['consent', 'Consent signed'], ['anesth', 'Anaesthesia review'], ['hospital', 'Hospital booked'], ['fasting', 'Fasting instructions']];
export default function Surgeries() {
  const [tab, setTab] = useState<'board' | 'up' | 'pkgs'>('board'); const [addS, setAddS] = useState(false); const [open, setOpen] = useState('');
  const { doc, room, toast, ref } = useApp(); const inv = useInvalidate(); const nav = useNavigate();
  const { data: appts = [] } = useRows<Appointment>('appointments', { filters: [['type', 'eq', 'Surgery']], order: [['date'], ['time']] });
  const { data: pkgs = [] } = useRows<Pkg>('packages', { filters: [['type', 'eq', 'Surgery']] });
  const { data: all = [] } = useRows<Appointment>('appointments', { select: 'id,package_id,status,date,patient_id,type' });
  const { data: pats = [] } = useRows('patients', { select: 'id,name,file_no' });
  const up = appts.filter(a => a.date >= today() && !['Cancelled', 'Rescheduled'].includes(a.status));
  const pk = (a: Appointment) => pkgs.find(p => p.id === a.package_id) || pkgs.find(p => p.patient_id === a.patient_id && p.status === 'Active');
  const tick = async (p: Pkg, k: string) => { await update('packages', p.id, { checks: { ...p.checks, [k]: !p.checks?.[k] } }); inv('packages'); toast('Checklist updated'); };
  return <div>
    <div className="rs-top"><Tabs value={tab} onChange={setTab} tabs={[['board', 'By doctor'], ['up', 'Upcoming surgeries', up.length], ['pkgs', 'Surgery bookings', pkgs.length]]} /><button className="btn pri" onClick={() => setAddS(true)}><Icon n="plus" />Create surgery</button></div>
    {addS && <AddServiceModal type="Surgery" onClose={() => setAddS(false)} />}
    {tab === 'board' && <DoctorSlots defKind="surgery" lock noAdd />}
    {tab === 'up' && <div className="card flush"><div className="tablewrap"><table className="tbl-clean"><thead><tr><th>Date</th><th>Patient</th><th>Doctor</th><th>Where</th><th>Checklist</th><th>Ready?</th><th>Status</th><th /></tr></thead><tbody>
      {up.map(a => { const p = pk(a); const n = p ? CHECKS.filter(([k]) => p.checks?.[k]).length : 0; return <tr key={a.id}><td><b>{fdate(a.date)}</b><div className="small muted">{hm(a.time)}</div></td><td><a className="plink" href="#" onClick={e => { e.preventDefault(); a.patient_id && nav(`/patients/${a.patient_id}`); }}>{a.name}</a></td><td className="small">{doc(a.doctor_id).name}</td><td className="small">{ref.hospitals.find(h => h.id === a.hospital_id)?.name || room(a.room_id)?.name || '—'}</td>
        <td>{p ? <button className={'pill ' + (p.checklist_path ? 'p-good' : 'p-bad')} style={{ border: 0, cursor: 'pointer' }} onClick={() => setOpen(p.id)}>{p.checklist_path ? 'Uploaded' : 'Missing'}</button> : '—'}</td>
        <td>{p ? <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>{CHECKS.map(([k, l]) => <button key={k} className={'chipf ' + (p.checks?.[k] ? 'on' : '')} onClick={() => tick(p, k)} title={l}>{l}</button>)}<span className="small muted">{n}/4</span></div> : <span className="muted small">No booking linked</span>}</td><td><ApptPill s={a.status} /></td><td>{p && <button className="btn sm" onClick={() => setOpen(p.id)}>Open</button>}</td></tr>; })}
      {!up.length && <tr><td colSpan={8}><div className="empty">No upcoming surgeries</div></td></tr>}</tbody></table></div></div>}
    {tab === 'pkgs' && <PkgList rows={pkgs} appts={all} pats={pats} kind="Surgery" />}
    {open && <SurgeryPanel pkgId={open} onClose={() => setOpen('')} />}
  </div>;
}
