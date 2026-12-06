import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useApp } from '../lib/app';
import { useInvalidate, useRows } from '../lib/db';
import { NAV, type NavItem } from '../lib/nav';
import { openOnly, useActionItems } from '../lib/actions';
import { today } from '../lib/format';
import { t } from '../lib/i18n';
import { Icon } from './ui';
import { AddServiceModal, BookModal, NewPatientModal, PayModal } from './modals';

export interface QA { label: string; ic: string; run: () => void }
export function useQuickActions(open: (m: string) => void): QA[] {
  const { can, role, money } = useApp(); const nav = useNavigate(); const a: QA[] = [];
  if (can('leads') && role !== 'marketing') a.push({ label: 'New lead', ic: 'leads', run: () => nav('/leads?new=1') });
  if (['admin', 'subadmin', 'reception', 'doctor', 'drassist'].includes(role || '')) a.push({ label: 'New patient file', ic: 'patients', run: () => open('patient') });
  if (can('calendar') && !['doctor', 'drassist'].includes(role || '')) a.push({ label: 'Book appointment', ic: 'calendar', run: () => open('book') });
  if (can('sessions') && role !== 'accountant') { a.push({ label: 'Create sessions', ic: 'sessions', run: () => open('csess') }); a.push({ label: 'Book a session', ic: 'calendar', run: () => open('bsess') }); }
  if (can('surgeries') && role !== 'accountant') a.push({ label: 'Create surgery', ic: 'sessions', run: () => open('surg') });
  if (money && ['admin', 'subadmin', 'reception', 'accountant'].includes(role || '')) a.push({ label: 'Record payment', ic: 'money', run: () => open('pay') });
  if (can('forms')) a.push({ label: 'Patient form link', ic: 'note', run: () => nav('/form-submissions?send=1') });
  if (can('accounting')) a.push({ label: 'Expense', ic: 'accounting', run: () => nav('/accounting?new=expense') });
  if (can('followups')) a.push({ label: 'Follow-up task', ic: 'followups', run: () => nav('/followups?new=1') });
  return a;
}

/** "+ New" button, notifications bell, and the Ctrl K command palette, as in the prototype header. */
export function TopActions() {
  const { lang } = useApp(); const [menu, setMenu] = useState<'' | 'new' | 'notif'>(''); const [modal, setModal] = useState(''); const [pal, setPal] = useState(false);
  const qa = useQuickActions(setModal);
  const { data: notifs = [] } = useRows<any>('notifications', { order: [['t', false]], limit: 20 });
  const inv = useInvalidate(); const unread = notifs.filter((n: any) => !n.read).length;
  useEffect(() => { const k = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setPal(true); } }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, []);
  useEffect(() => { if (menu !== 'notif' || !unread) return; const tm = setTimeout(async () => { await supabase.from('notifications').update({ read: true }).eq('read', false); inv('notifications'); }, 1500); return () => clearTimeout(tm); }, [menu]);
  useEffect(() => { if (!menu) return; const c = (e: MouseEvent) => { if (!(e.target as HTMLElement).closest('[data-menu]')) setMenu(''); }; document.addEventListener('mousedown', c); return () => document.removeEventListener('mousedown', c); }, [menu]);
  return <>
    <button className="cmdk" onClick={() => setPal(true)} aria-label="Search and commands"><Icon n="search" /><span>{lang === 'ar' ? 'بحث أو أمر' : 'Search or jump to…'}</span><kbd>Ctrl K</kbd></button>
    {qa.length > 0 && <div style={{ position: 'relative' }} data-menu><button className="btn pri" onClick={() => setMenu(menu === 'new' ? '' : 'new')} aria-haspopup="true"><Icon n="plus" />{lang === 'ar' ? 'جديد' : 'New'}</button>
      {menu === 'new' && <div className="menuPop" style={{ minWidth: 240 }}>{qa.map(a => <button key={a.label} className="mi row" style={{ gap: 10 }} onClick={() => { setMenu(''); a.run(); }}><Icon n={a.ic} s={16} /><span>{a.label}</span></button>)}</div>}</div>}
    <div style={{ position: 'relative' }} data-menu><button className="iconbtn" onClick={() => setMenu(menu === 'notif' ? '' : 'notif')} aria-label="Notifications"><Icon n="bell" />{unread > 0 && <span className="dot" />}</button>
      {menu === 'notif' && <div className="menuPop" style={{ width: 320 }}><div style={{ padding: '6px 10px' }} className="row between"><b>Notifications</b><button className="btn sm ghost" onClick={() => setMenu('')}>Close</button></div>
        {notifs.slice(0, 8).map((n: any) => <div key={n.id} className="mi" style={{ cursor: 'default' }}><div className={n.read ? 'muted' : ''}>{n.text}</div><div className="small muted">{new Date(n.t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</div></div>)}
        {!notifs.length && <div className="mi muted">No notifications</div>}</div>}</div>
    {pal && <Palette qa={qa} onClose={() => setPal(false)} />}
    {modal === 'book' && <BookModal o={{}} onClose={() => setModal('')} />}
    {modal === 'patient' && <NewPatientModal onClose={() => setModal('')} />}
    {modal === 'service' && <AddServiceModal onClose={() => setModal('')} />}
    {modal === 'csess' && <AddServiceModal type="Session" onClose={() => setModal('')} />}
    {modal === 'bsess' && <BookModal o={{ type: 'Session' }} onClose={() => setModal('')} />}
    {modal === 'surg' && <AddServiceModal type="Surgery" onClose={() => setModal('')} />}
    {modal === 'pay' && <PayModal onClose={() => setModal('')} />}
  </>;
}

function Palette({ qa, onClose }: { qa: QA[]; onClose: () => void }) {
  const { can, lang } = useApp(); const nav = useNavigate(); const [q, setQ] = useState(''); const [i, setI] = useState(0); const [found, setFound] = useState<any[]>([]); const inp = useRef<HTMLInputElement>(null);
  useEffect(() => { inp.current?.focus(); }, []);
  useEffect(() => { const s = q.trim(); if (s.length < 2) { setFound([]); return; } const tm = setTimeout(async () => {
    const like = `%${s}%`; const out: any[] = [];
    if (can('patients')) { const { data } = await supabase.from('patients').select('id,name,phone,file_no').or(`name.ilike.${like},phone.ilike.${like},file_no.ilike.${like}`).limit(6); (data || []).forEach((p: any) => out.push({ g: 'Patients', label: p.name, sub: `File ${p.file_no || '—'} · ${p.phone}`, ic: 'patients', run: () => nav(`/patients/${p.id}`) })); }
    if (can('leads')) { const { data } = await supabase.from('leads').select('id,name,phone,status,source').or(`name.ilike.${like},phone.ilike.${like}`).limit(6); (data || []).forEach((l: any) => out.push({ g: 'Leads', label: l.name, sub: `${l.source || ''} · ${l.status}`, ic: 'leads', run: () => nav(`/leads/${l.id}`) })); }
    setFound(out); }, 200); return () => clearTimeout(tm); }, [q]);
  const items = useMemo(() => { const s = q.trim().toLowerCase(); const out: any[] = [];
    qa.forEach(a => { if (!s || a.label.toLowerCase().includes(s)) out.push({ g: 'Actions', label: a.label, ic: a.ic, run: a.run }); });
    let sec = ''; NAV.forEach(n => { if ('sec' in n) { sec = n.sec; return; } const it = n as NavItem; if (!can(it.id)) return; const lbl = t(lang, it.label); if (!s || lbl.toLowerCase().includes(s) || it.label.toLowerCase().includes(s) || sec.toLowerCase().includes(s)) out.push({ g: 'Pages', label: lbl, sub: t(lang, sec), ic: it.icon, run: () => nav(it.path) }); });
    return [...out, ...found].slice(0, 24); }, [q, found, qa, lang]);
  const run = (k: number) => { const it = items[k]; if (!it) return; onClose(); it.run(); };
  let g = '';
  return <div className="modalBg" style={{ alignItems: 'start' }} onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="pal" role="dialog" aria-label="Search"><div className="palin"><Icon n="search" s={18} /><input ref={inp} value={q} placeholder="Search patients, leads, pages or actions" autoComplete="off" aria-label="Search"
      onChange={e => { setQ(e.target.value); setI(0); }} onKeyDown={e => { if (e.key === 'ArrowDown') { e.preventDefault(); setI((i + 1) % Math.max(items.length, 1)); } else if (e.key === 'ArrowUp') { e.preventDefault(); setI((i - 1 + items.length) % Math.max(items.length, 1)); } else if (e.key === 'Enter') { e.preventDefault(); run(i); } else if (e.key === 'Escape') onClose(); }} /><kbd>Esc</kbd></div>
      <div className="palr">{items.map((it, k) => { const head = it.g !== g ? (g = it.g, <div key={'g' + k} className="palg">{it.g}</div>) : null; return [head, <button key={k} className={'pali ' + (k === i ? 'on' : '')} onMouseEnter={() => setI(k)} onClick={() => run(k)}><Icon n={it.ic} s={16} /><span>{it.label}</span>{it.sub && <small className="muted">{it.sub}</small>}</button>]; })}
        {!items.length && <div className="empty small">No matches</div>}</div></div>
  </div>;
}

/** Red counters next to menu items, same rules as the prototype. */
export function useNavCounts(): Record<string, number> {
  const { can, role, me } = useApp(); const T = today(); const agent = role === 'agent';
  const { data: newLeads = [] } = useRows<any>('leads', { select: 'id', filters: [['status', 'eq', 'New'], ...(agent ? [['agent_id', 'eq', me?.id] as any] : [])] }, can('leads'));
  const { data: td = [] } = useRows<any>('appointments', { select: 'id,status,doctor_id', filters: [['date', 'eq', T]] }, can('reception') || can('queue'));
  const { data: due = [] } = useRows<any>('tasks', { select: 'id', filters: [['status', 'eq', 'open'], ['due', 'lte', T]] }, can('followups'));
  const { data: forms = [] } = useRows<any>('form_submissions', { select: 'id', filters: [['status', 'eq', 'new']] }, can('forms'));
  const { data: disc = [] } = useRows<any>('invoices', { select: 'id', filters: [['discount_status', 'eq', 'Pending']] }, can('payments'));
  const acts = openOnly(useActionItems());
  const qDoc = me?.doctor_id || null;
  return {
    leads: newLeads.length, reception: td.filter((a: any) => ['Booked', 'Confirmed'].includes(a.status)).length,
    queue: td.filter((a: any) => ['Arrived', 'With doctor'].includes(a.status) && (!qDoc || a.doctor_id === qDoc)).length,
    followups: due.length, payments: disc.length, forms: forms.length, action: acts.filter(x => x.pri === 'urgent').length,
  };
}
