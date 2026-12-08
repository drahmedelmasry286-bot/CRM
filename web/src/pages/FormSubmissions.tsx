import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../lib/app';
import { remove, update, useInvalidate, useRows } from '../lib/db';
import { age, ago } from '../lib/format';
import { INTAKE, answer, bmiOf, normPhone } from '../lib/intake';
import { waNumber } from '../components/clinic2';
import { CountTabs, Empty, Field, Icon, Modal, Pill } from '../components/ui';
import { PLink } from '../components/clinic2';
import { NewPatientModal } from '../components/modals';

type Sub = { id: string; at: string; channel: string | null; status: string; data: any; patient_id?: string | null; reviewed_by?: string | null; reviewed_at?: string | null; lang?: string | null };
const ST: Record<string, [string, string]> = { new: ['New', 'p-info'], reviewed: ['Reviewed', 'p-warn'], used: ['Added to file', 'p-good'] };
const when = (t: string) => new Date(t).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export const formLink = (src?: string, extra?: Record<string, string>) => {
  const u = new URL('/form', window.location.origin); if (src) u.searchParams.set('src', src);
  Object.entries(extra || {}).forEach(([k, v]) => v && u.searchParams.set(k, v)); return u.toString();
};

export default function FormSubmissions() {
  const { cap, can, role, toast } = useApp();
  const { data = [], isLoading } = useRows<Sub>('form_submissions', { order: [['at', false]], limit: 2000 });
  const [tab, setTab] = useState<'new' | 'reviewed' | 'used' | 'all'>('new');
  const [q, setQ] = useState(''); const [open, setOpen] = useState<Sub | null>(null); const [send, setSend] = useState(false);
  const loc = useLocation(); const nav = useNavigate();
  useEffect(() => { if (new URLSearchParams(loc.search).get('send') === '1') { setSend(true); nav('/form-submissions', { replace: true }); } }, [loc.search]);
  const n = (s: string) => data.filter(x => x.status === s).length;
  const L = useMemo(() => data.filter(x => (tab === 'all' || x.status === tab) && (!q || `${x.data?.name} ${x.data?.phone} ${x.data?.nationalId || ''}`.toLowerCase().includes(q.toLowerCase().trim()))), [data, tab, q]);
  const phone = (p: string) => cap('phone.view') ? p : '•••• ' + String(p || '').slice(-3);
  async function copy() { try { await navigator.clipboard.writeText(formLink()); toast('Form link copied. Paste it in WhatsApp, Instagram or your website.'); } catch { toast(formLink()); } }

  return <div>
    <div className="pagehead"><div className="phic"><Icon n="note" s={22} /></div><div><h2>Form submissions</h2><p>Intake forms patients fill from the clinic link before their first visit.</p></div>
      <div className="row" style={{ gap: 8 }}>
        <button className="btn" onClick={copy}><Icon n="file" s={15} /> Copy form link</button>
        <a className="btn" href={formLink()} target="_blank" rel="noreferrer"><Icon n="globe" s={15} /> Open form</a>
        <button className="btn pri" onClick={() => setSend(true)}><Icon n="whatsapp" s={15} /> Send to a patient</button>
      </div></div>
    <div className="card flush">
      <div className="row" style={{ padding: '14px 16px', gap: 12, flexWrap: 'wrap' }}>
        <CountTabs value={tab} onChange={setTab} tabs={[['new', 'New', n('new')], ['reviewed', 'Reviewed', n('reviewed')], ['used', 'Added to file', n('used')], ['all', 'All', data.length]]} />
        <div className="sfield" style={{ width: 260, marginInlineStart: 'auto' }}><Icon n="search" s={16} /><input type="search" placeholder="Search name, mobile or national ID" value={q} onChange={e => setQ(e.target.value)} /></div>
      </div>
      <div className="tablewrap"><table><thead><tr><th>Submitted</th><th>Patient</th><th>Mobile</th><th>Weight · BMI</th><th>Medical</th><th>From</th><th>Status</th><th></th></tr></thead><tbody>
        {L.map(x => { const d = x.data || {}; const b = bmiOf(d); const a = age(d.dob); return <tr key={x.id} style={{ cursor: 'pointer' }} onClick={() => setOpen(x)}>
          <td><b className="small">{when(x.at)}</b><div className="small muted">{ago(x.at)}</div></td>
          <td><b><PLink id={x.patient_id} name={d.name} /></b><div className="small muted">{[d.gender, a != null ? a + ' years' : '', d.address].filter(Boolean).join(' · ')}</div></td>
          <td className="num">{phone(d.phone)}</td>
          <td>{d.weight ? <><b>{d.weight} kg</b>{b && <div className="small muted">BMI {b}</div>}</> : '—'}</td>
          <td className="small">{[d.chronicYN === 'Yes' ? 'Chronic disease' : '', d.prevOps === 'Yes' ? 'Previous operations' : '', d.allergies && !/^none$/i.test(d.allergies) ? 'Allergy' : ''].filter(Boolean).join(' · ') || <span className="muted">Nothing reported</span>}</td>
          <td className="small">{(x.channel || '').replace('Patient form link', 'Form link') || '—'}</td>
          <td><Pill c={ST[x.status]?.[1]}>{ST[x.status]?.[0] || x.status}</Pill></td>
          <td><button className="btn sm" onClick={e => { e.stopPropagation(); setOpen(x); }}>Open</button></td></tr>; })}
        {!L.length && <tr><td colSpan={8}>{isLoading ? <div className="empty">Loading…</div> : <Empty icon="note" title={q ? 'No form matches your search' : tab === 'new' ? 'No new forms' : 'Nothing here yet'} text={tab === 'new' && !q ? 'Send the form link to patients. Their answers appear here as soon as they press Send.' : undefined} />}</td></tr>}
      </tbody></table></div>
    </div>
    {open && <SubModal s={data.find(x => x.id === open.id) || open} onClose={() => setOpen(null)} canFile={can('patients') && cap('patients.create')} canDelete={role === 'admin' || role === 'subadmin'} phone={phone} />}
    {send && <SendModal onClose={() => setSend(false)} />}
  </div>;
}

function SubModal({ s, onClose, canFile, canDelete, phone }: { s: Sub; onClose: () => void; canFile: boolean; canDelete: boolean; phone: (p: string) => string }) {
  const { me, ref, toast, log } = useApp(); const inv = useInvalidate();
  const [file, setFile] = useState(false); const d = s.data || {}; const b = bmiOf(d);
  const by = s.reviewed_by ? ref.staff.find(x => x.id === s.reviewed_by)?.name : '';
  async function mark(status: string) {
    try { await update('form_submissions', s.id, status === 'new' ? { status, reviewed_by: null, reviewed_at: null } : { status, reviewed_by: me?.id || null, reviewed_at: new Date().toISOString() });
      log(status === 'new' ? 'Marked form as new' : 'Reviewed patient form', d.name); inv('form_submissions'); toast(status === 'new' ? 'Moved back to New' : 'Marked as reviewed'); }
    catch (e: any) { toast(e.message, 'err'); }
  }
  async function del() {
    if (!confirm(`Delete the form from ${d.name}? This can't be undone.`)) return;
    try { await remove('form_submissions', s.id); log('Deleted patient form', d.name); inv('form_submissions'); onClose(); toast('Form deleted'); } catch (e: any) { toast(e.message, 'err'); }
  }
  if (file) return <NewPatientModal formId={s.id} onClose={() => { setFile(false); onClose(); }} />;
  const val = (k: string, v: string) => k === 'phone' || k === 'homePhone' ? (v ? phone(v) : '') : v;
  return <Modal wide title={d.name || 'Patient form'} onClose={onClose} footer={<>
    {canDelete && <button className="btn bad" style={{ marginInlineEnd: 'auto' }} onClick={del}>Delete</button>}
    <button className="btn" onClick={() => window.print()}>Print</button>
    {s.status === 'new' && <button className="btn" onClick={() => mark('reviewed')}><Icon n="check" s={15} /> Mark as reviewed</button>}
    {s.status === 'reviewed' && <button className="btn" onClick={() => mark('new')}>Move back to New</button>}
    {canFile && s.status !== 'used' && <button className="btn pri" onClick={() => setFile(true)}><Icon n="plus" s={15} /> Create patient file</button>}
  </>}>
    <div className="fsub-meta">
      <Pill c={ST[s.status]?.[1]}>{ST[s.status]?.[0] || s.status}</Pill>
      <span>Submitted {when(s.at)}</span><span>{s.channel || 'Form link'}</span>{s.lang && <span>Filled in {s.lang === 'ar' ? 'Arabic' : 'English'}</span>}
      {by && <span>{s.status === 'used' ? 'File created' : 'Reviewed'} by {by}{s.reviewed_at ? ' · ' + when(s.reviewed_at) : ''}</span>}
    </div>
    <div className="fsub-print">
      {INTAKE.map(sec => <div className="fsub-sec" key={sec.k}><h3>{sec.en}</h3><dl>
        {sec.fields.filter(f => f.t !== 'ops' || d.prevOps === 'Yes').filter(f => f.k !== 'chronic' || d.chronicYN === 'Yes').map(f => { const v = val(f.k, answer(f, d)); return <div key={f.k} className={f.t === 'ops' || f.t === 'area' ? 'full' : ''}><dt>{f.en || sec.en}</dt><dd className={v ? '' : 'muted'}>{v || '—'}</dd></div>; })}
        {sec.k === 'body' && <div><dt>BMI</dt><dd>{b ?? '—'}</dd></div>}
      </dl></div>)}
    </div>
    {!normPhone('+20', d.phone || '') && <p className="small" style={{ color: 'var(--bad)' }}>The mobile number looks wrong. Call the patient to confirm it.</p>}
  </Modal>;
}

function SendModal({ onClose }: { onClose: () => void }) {
  const { toast, log } = useApp();
  const [p, setP] = useState(''); const [nm, setNm] = useState('');
  const link = formLink('whatsapp', { phone: p.replace(/\D/g, ''), name: nm.trim() });
  const msg = `أهلاً${nm.trim() ? ' ' + nm.trim().split(' ')[0] : ''} 👋\nعشان نجهز ملفك في عيادة د. أحمد المصري قبل الزيارة، من فضلك املأ الاستمارة دي (3 دقايق):\n${link}`;
  function go() {
    const ph = normPhone('+20', p); if (!ph) return toast('Enter a valid mobile: 01xxxxxxxxx for Egypt, or +<country code><number>', 'err');
    window.open(`https://wa.me/${waNumber(ph)}?text=${encodeURIComponent(msg)}`, '_blank'); log('Sent patient form link', ph); onClose();
  }
  return <Modal title="Send the form to a patient" onClose={onClose} footer={<><button className="btn" onClick={async () => { try { await navigator.clipboard.writeText(msg); toast('Message copied'); } catch { /* ignore */ } }}>Copy message</button><button className="btn pri" onClick={go}><Icon n="whatsapp" s={15} /> Open in WhatsApp</button></>}>
    <div className="grid g2"><Field label="Patient mobile"><input value={p} onChange={e => setP(e.target.value)} placeholder="01xxxxxxxxx or +966…" inputMode="tel" /></Field>
      <Field label="Patient name (optional)"><input value={nm} onChange={e => setNm(e.target.value)} placeholder="Pre-fills the form" /></Field></div>
    <Field label="Message" hint="WhatsApp opens with this message ready. You press Send from the clinic's WhatsApp."><textarea rows={5} dir="rtl" readOnly value={msg} /></Field>
  </Modal>;
}
