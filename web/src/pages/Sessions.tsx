import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useUrlParam } from '../lib/urlparam';
import { useApp } from '../lib/app';
import { update, useInvalidate, useRows } from '../lib/db';
import { ACTIVE } from '../lib/clinic';
import { fdate, nf } from '../lib/format';
import { Icon, Search, Tabs } from '../components/ui';
import { WaitlistPanel, useWaitCount } from '../components/Waitlist';
import { DoctorSlots } from '../components/DoctorSlots';
import { AddServiceModal, BookModal, NewPatientModal } from '../components/modals';
import { SurgeryPanel } from '../components/surgery';
import type { Appointment, Pkg } from '../lib/types';

export default function Sessions() {
  const [tab, setTab] = useState<'board' | 'pkgs' | 'sched' | 'wait' | 'appr'>('board'); useUrlParam('tab', v => setTab(v as any)); const waitN = useWaitCount('session'); const [hm2, setHm2] = useState('');
  const { ref: R0 } = useApp(); const lowStock = (R0.materials || []).filter((m: any) => +m.stock <= +m.min_stock).length;
  const { data: pkgs = [] } = useRows<Pkg>('packages', { order: [['created', false]] });
  const { data: appts = [] } = useRows<Appointment>('appointments', { select: 'id,package_id,status,date' });
  const { data: pats = [] } = useRows('patients', { select: 'id,name,file_no' });
  const sessions = pkgs.filter(p => p.type !== 'Surgery');
  const toSched = sessions.filter(p => p.status === 'Active' && !appts.some(a => a.package_id === p.id && ACTIVE.includes(a.status)) && appts.filter(a => a.package_id === p.id && a.status === 'Done').length < p.session_count);
  const appr = pkgs.filter(p => p.approval === 'Pending');
  return <div>
    <div className="rs-top"><Tabs value={tab} onChange={setTab} tabs={[['board', 'By doctor'], ['pkgs', 'Packages', sessions.length], ['sched', 'To schedule', toSched.length], ['wait', 'Waiting list', waitN], ['appr', 'Approvals', appr.length]]} /><div className="row" style={{ gap: 8 }}><Link className="btn" to="/materials">Materials & stock{lowStock > 0 && <span className="tcount warn" style={{ marginLeft: 6 }}>{lowStock}</span>}</Link><button className="btn" onClick={() => setHm2('new')}><Icon n="file" />New patient</button><button className="btn" onClick={() => setHm2('svc')}><Icon n="plus" />Create sessions</button><button className="btn pri" onClick={() => setHm2('book')}><Icon n="calendar" />Book session</button></div></div>
    {hm2 === 'new' && <NewPatientModal onClose={() => setHm2('')} />}{hm2 === 'svc' && <AddServiceModal type="Session" onClose={() => setHm2('')} />}{hm2 === 'book' && <BookModal o={{ type: 'Session' }} onClose={() => setHm2('')} />}
    {tab === 'board' && <DoctorSlots defKind="session" lock noAdd />}
    {tab === 'wait' && <WaitlistPanel kind="session" />}
    {tab !== 'board' && tab !== 'wait' && <PkgList rows={tab === 'pkgs' ? sessions : tab === 'sched' ? toSched : appr} appts={appts} pats={pats} approvals={tab === 'appr'} />}
  </div>;
}
export function PkgList({ rows, appts, pats, approvals, kind = 'Session' }: { rows: Pkg[]; appts: Appointment[]; pats: any[]; approvals?: boolean; kind?: 'Session' | 'Surgery' }) {
  const { ref, doc, role, toast, log } = useApp(); const inv = useInvalidate(); const nav = useNavigate();
  const [q, setQ] = useState(''); const [book, setBook] = useState<Pkg | null>(null); const [add, setAdd] = useState(false); const [open, setOpen] = useState('');
  const pn = (id: string) => pats.find(p => p.id === id);
  const L = rows.filter(p => !q || (pn(p.patient_id)?.name || '').toLowerCase().includes(q.toLowerCase()));
  const approve = async (p: Pkg, ok: boolean) => { await update('packages', p.id, { approval: ok ? 'Approved' : 'Rejected' }); log(ok ? 'Approved' : 'Rejected', ref.services.find(s => s.id === p.service_id)?.name || ''); inv('packages'); toast(ok ? 'Approved' : 'Rejected'); };
  return <div>
    <div className="card fu2-bar"><Search value={q} onChange={setQ} placeholder="Search patient" />{role !== 'doctor' && <button className="btn pri" onClick={() => setAdd(true)}><Icon n="plus" />{kind === 'Surgery' ? 'Create surgery' : 'Create sessions'}</button>}</div>
    <div className="card flush"><div className="tablewrap"><table className="tbl-clean"><thead><tr><th>Patient</th><th>Service</th><th>Doctor</th><th>Progress</th><th>Status</th><th /></tr></thead><tbody>
      {L.map(p => { const done = appts.filter(a => a.package_id === p.id && a.status === 'Done').length, bk = appts.filter(a => a.package_id === p.id && ACTIVE.includes(a.status)).length; const P = pn(p.patient_id);
        return <tr key={p.id}><td><a className="plink" href="#" onClick={e => { e.preventDefault(); nav(`/patients/${p.patient_id}`); }}>{P?.name}</a><div className="small muted">{P?.file_no} · {fdate(p.created)}</div></td><td>{ref.services.find(s => s.id === p.service_id)?.name || p.type}<div className="small muted">{nf(p.price)} EGP</div></td><td className="small">{doc(p.doctor_id).name}</td>
          <td><div className="bl-p" style={{ width: 120 }}><i style={{ width: Math.round(done / (p.session_count || 1) * 100) + '%' }} /></div><span className="bl-pt">{done} of {p.session_count} done{bk ? ` · ${bk} booked` : ''}</span></td>
          <td><span className={'pill ' + (p.status === 'Active' ? 'p-good' : '')}>{p.status}</span>{p.approval !== 'Not needed' && <div className="small muted">{p.approval}</div>}</td>
          <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{kind === 'Surgery' && <><button className="btn sm" onClick={() => setOpen(p.id)}>Open{!p.checklist_path ? ' · checklist missing' : ''}</button> </>}{approvals && ['admin', 'subadmin', 'doctor'].includes(role || '') ? <><button className="btn sm pri" onClick={() => approve(p, true)}>Approve</button> <button className="btn sm" onClick={() => approve(p, false)}>Reject</button></> : role !== 'doctor' && p.status === 'Active' && done < p.session_count && <button className="btn sm" onClick={() => setBook(p)}>Book next</button>}</td></tr>; })}
      {!L.length && <tr><td colSpan={6}><div className="empty">Nothing here</div></td></tr>}</tbody></table></div></div>
    {book && <BookModal o={{ patientId: book.patient_id, docId: book.doctor_id || undefined, type: book.type === 'Surgery' ? 'Surgery' : 'Session', packageId: book.id }} onClose={() => setBook(null)} />}
    {add && <AddServiceModal type={kind} onClose={() => setAdd(false)} />}
    {open && <SurgeryPanel pkgId={open} onClose={() => setOpen('')} />}
  </div>;
}
