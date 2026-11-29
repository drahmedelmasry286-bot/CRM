// "Meta forms" tab of the Leads page. The leads shown here come from our Meta leads
// database (lib/metaCrm.ts), the same one the old leads dashboard uses, so the Meta
// triggers keep working exactly as before:
//   New -> stage_1_new (sent automatically when the lead arrives)
//   Contacted -> stage_2_reached · Interested -> stage_3_interested
//   Paid + amount -> stage_4_booked with the value (Paid without an amount waits for it)
//   Junk -> nothing is sent
// The date filter works like the old dashboard: New / Junk by the day the lead came in,
// Contacted / Interested by the day the status changed, Paid by the day it was paid.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '../lib/app';
import { Field, Icon } from '../components/ui';
import {
  META_LABEL, META_PILL, META_STAGE, META_STATUSES, MetaAuthError, metaCounts, metaList, metaLogin, metaLogout, metaMe, metaSave, metaSession,
  type MetaLead, type MetaStatus, type MetaUser,
} from '../lib/metaCrm';

const PER = 100;   // the leads system sends 100 at a time
const RANGES: [string, string][] = [['all', 'All time'], ['today', 'Today'], ['yesterday', 'Yesterday'], ['7d', 'Last 7 days'], ['30d', 'Last 30 days'], ['month', 'This month'], ['lastmonth', 'Last month'], ['custom', 'Custom…']];
const SKIP = /^(full[\s_]*name|first[\s_]*name|last[\s_]*name|name|your[\s_]*name|الاسم|الإسم|phone|phone[\s_]*number|mobile|whatsapp|e-?mail|email[\s_]*address|inbox[\s_]*url)$/i;

const day0 = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const plus = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
function rangeOf(key: string, a: string, b: string): { from?: string; to?: string } {
  const t = day0(new Date()), tm = plus(t, 1); let f: Date | null = null, e: Date | null = null;
  if (key === 'today') { f = t; e = tm; }
  if (key === 'yesterday') { f = plus(t, -1); e = t; }
  if (key === '7d') { f = plus(t, -6); e = tm; }
  if (key === '30d') { f = plus(t, -29); e = tm; }
  if (key === 'month') { f = new Date(t.getFullYear(), t.getMonth(), 1); e = tm; }
  if (key === 'lastmonth') { f = new Date(t.getFullYear(), t.getMonth() - 1, 1); e = new Date(t.getFullYear(), t.getMonth(), 1); }
  if (key === 'custom') { if (a) f = new Date(a + 'T00:00:00'); if (b) e = plus(new Date(b + 'T00:00:00'), 1); }
  return { from: f?.toISOString(), to: e?.toISOString() };
}
// Egyptian numbers shown the local way: +201092990374 -> 01092990374
function local(p?: string | null) {
  const raw = String(p || '').trim(); let d = raw.replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('20') && d.length === 12) return '0' + d.slice(2);
  if (d.startsWith('1') && d.length === 10) return '0' + d;
  return raw;
}
const waNum = (p?: string | null) => { const l = local(p); return /^01\d{9}$/.test(l) ? '20' + l.slice(1) : String(p || '').replace(/\D/g, ''); };
// the date that matters for the lead's current status (same as the old dashboard)
const leadTime = (l: MetaLead) => (l.status === 'converted' && (l.paid_at || l.status_updated_at))
  || ((l.status === 'contacted' || l.status === 'qualified') && l.status_updated_at) || l.created_time || l.inserted_at || '';
function ago(ts: string) {
  if (!ts) return '—'; const m = Math.floor((Date.now() - new Date(ts).getTime()) / 60000);
  if (m < 1) return 'just now'; if (m < 60) return m + 'm ago'; const h = Math.floor(m / 60); if (h < 24) return h + 'h ago'; return Math.floor(h / 24) + 'd ago';
}
const answersOf = (raw: MetaLead['raw_fields']) => Object.entries(raw || {})
  .filter(([k, v]) => v != null && String(v).trim() && !SKIP.test(k.trim()))
  .map(([k, v]) => [k.replace(/_/g, ' ').trim(), String(v).replace(/_/g, ' ')] as [string, string]);

/* ---------------- login to the leads system ---------------- */
function MetaLogin({ onIn }: { onIn: (u: MetaUser) => void }) {
  const s = metaSession();
  const [f, setF] = useState({ username: s.user?.username || '', password: '', code: s.code });
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const go = async () => {
    if (!f.username || !f.password || !f.code) return setErr('Enter the username, the password and the access code');
    setBusy(true); setErr('');
    try { onIn(await metaLogin(f.username, f.password, f.code)); } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  };
  return <div className="card" style={{ maxWidth: 440, margin: '10px auto', padding: 22 }}>
    <h2 style={{ marginTop: 0 }}>Connect to the Meta leads system</h2>
    <p className="small muted" style={{ marginTop: 0 }}>Meta form leads are kept in the leads system, so status changes go straight to Meta. Log in once with your leads-system account (the same username, password and access code as the old leads dashboard).</p>
    <Field label="Username"><input value={f.username} onChange={e => setF({ ...f, username: e.target.value })} autoCapitalize="off" spellCheck={false} autoComplete="username" /></Field>
    <Field label="Password"><input type="password" value={f.password} onChange={e => setF({ ...f, password: e.target.value })} autoComplete="current-password" onKeyDown={e => e.key === 'Enter' && go()} /></Field>
    <Field label="Access code"><input type="password" value={f.code} onChange={e => setF({ ...f, code: e.target.value })} autoComplete="off" onKeyDown={e => e.key === 'Enter' && go()} /></Field>
    {err && <div className="small" style={{ color: 'var(--bad)', marginBottom: 8 }}>{err}</div>}
    <button className="btn pri" style={{ width: '100%' }} disabled={busy} onClick={go}>{busy ? 'Connecting…' : 'Connect'}</button>
  </div>;
}

/* ---------------- one lead row ---------------- */
function LeadRow({ l, admin, onSaved }: { l: MetaLead; admin: boolean; onSaved: () => void }) {
  const { toast } = useApp();
  const [st, setSt] = useState<MetaStatus>(l.status); const [amt, setAmt] = useState(l.amount != null ? String(l.amount) : ''); const [svc, setSvc] = useState(l.service || '');
  const [busy, setBusy] = useState(false); const [open, setOpen] = useState(false);
  useEffect(() => { setSt(l.status); setAmt(l.amount != null ? String(l.amount) : ''); setSvc(l.service || ''); }, [l.leadgen_id, l.status, l.amount, l.service]);
  const dirty = st !== l.status || amt !== (l.amount != null ? String(l.amount) : '') || svc !== (l.service || '');
  const ans = answersOf(l.raw_fields); const a = l.admin;
  const save = async () => {
    const n = amt.trim() === '' ? null : Number(amt);
    if (n !== null && (!isFinite(n) || n < 0)) return toast('The amount must be a number', 'err');
    setBusy(true);
    try {
      const r = await metaSave(l.leadgen_id, st, st === 'converted' ? n : (l.amount ?? null), svc.trim() || null);
      const sent = (r.synced || []).map(s => META_STAGE[s]).filter(Boolean);
      toast(st === 'converted' && n === null ? 'Saved — add the amount so Meta counts the payment (stage_4_booked)' : 'Saved · Meta has: ' + (sent.join(' → ') || 'stage_1_new'));
      onSaved();
    } catch (e: any) { toast(e instanceof MetaAuthError ? 'Please connect to the leads system again' : 'Not saved: ' + e.message, 'err'); if (e instanceof MetaAuthError) onSaved(); }
    finally { setBusy(false); }
  };
  return <>
    <tr>
      <td><b dir="auto">{l.full_name || 'No name'}</b>
        {ans.length > 0 && <div className="small muted" dir="auto" style={{ marginTop: 2, maxWidth: 360 }}>{ans.slice(0, 2).map(([k, v]) => <div key={k}><b>{k}:</b> {v}</div>)}{ans.length > 2 && <button className="lnk small" onClick={() => setOpen(!open)}>{open ? 'less' : `+${ans.length - 2} more`}</button>}</div>}
      </td>
      <td className="num small" style={{ whiteSpace: 'nowrap' }}>{l.phone ? <><div dir="ltr">{local(l.phone)}</div><a href={'tel:' + local(l.phone)}>Call</a> · <a href={'https://wa.me/' + waNum(l.phone)} target="_blank" rel="noopener">WhatsApp</a></> : '—'}</td>
      <td className="small"><span className="tag">Meta form</span><div className="muted" style={{ marginTop: 2 }}>{l.campaign_name || 'organic'}</div></td>
      <td className="small" title={leadTime(l) ? new Date(leadTime(l)).toLocaleString('en-GB') : ''}>{ago(leadTime(l))}</td>
      <td style={{ minWidth: 150 }}>
        <select value={st} onChange={e => setSt(e.target.value as MetaStatus)} aria-label="Status">{[...META_STATUSES, ...(l.status === 'archived' ? ['archived' as MetaStatus] : [])].map(s => <option key={s} value={s}>{META_LABEL[s]}</option>)}</select>
        {st === 'converted' && <div className="row" style={{ gap: 6, marginTop: 6, flexWrap: 'nowrap' }}>
          <input style={{ width: 90 }} inputMode="decimal" placeholder="Amount" value={amt} onChange={e => setAmt(e.target.value)} aria-label="Amount paid" />
          <input style={{ width: 110 }} placeholder="Service" value={svc} onChange={e => setSvc(e.target.value)} aria-label="Service" /></div>}
      </td>
      <td style={{ whiteSpace: 'nowrap' }}>
        <button className={'btn sm' + (dirty ? ' pri' : '')} disabled={busy || !dirty} onClick={save}>{busy ? 'Saving…' : 'Save'}</button>
        {admin && a && <button className="btn sm ghost" style={{ marginInlineStart: 4 }} onClick={() => setOpen(!open)} title="Admin info">IDs</button>}
      </td>
    </tr>
    {open && <tr><td colSpan={6} style={{ background: 'var(--surface-2)' }}>
      <div className="small" dir="auto" style={{ display: 'grid', gap: 3 }}>
        {ans.map(([k, v]) => <div key={k}><b>{k}:</b> {v}</div>)}
        {admin && a && <div style={{ marginTop: 6, paddingTop: 6, borderTop: '1px dashed var(--line)' }}>
          <b>Admin info</b>
          {([['Ad ID', a.ad_id, a.ad_name], ['Ad set ID', a.adset_id, a.adset_name], ['Campaign ID', a.campaign_id, a.campaign_name], ['Form ID', a.form_id, '']] as const)
            .filter(([lb, id]) => id || lb !== 'Ad set ID').map(([lb, id, nm]) => <div key={lb}>{lb}: <code style={{ userSelect: 'all' }}>{id || '—'}</code>{nm ? <span className="muted"> · {nm}</span> : null}</div>)}
          <div>Lead ID: <code style={{ userSelect: 'all' }}>{l.leadgen_id}</code></div>
        </div>}
      </div>
    </td></tr>}
  </>;
}

/* ---------------- the tab ---------------- */
export default function MetaLeads() {
  const [user, setUser] = useState<MetaUser | null>(() => metaSession().token ? metaSession().user : null);
  const [status, setStatus] = useState<MetaStatus>('new');
  const [counts, setCounts] = useState<Partial<Record<MetaStatus, number>>>({});
  const [rows, setRows] = useState<MetaLead[]>([]); const [hasMore, setHasMore] = useState(false); const [page, setPage] = useState(0);
  const [q, setQ] = useState(''); const [qLive, setQLive] = useState('');
  const [rk, setRk] = useState('all'); const [cf, setCf] = useState(''); const [ct, setCt] = useState('');
  const [loading, setLoading] = useState(true); const [err, setErr] = useState('');
  const seq = useRef(0);
  const admin = user?.role === 'admin';
  const lost = useCallback(() => { setUser(null); }, []);

  const load = useCallback(async (quiet = false) => {
    if (!metaSession().token) return lost();
    const my = ++seq.current; if (!quiet) setLoading(true);
    const r = rangeOf(rk, cf, ct);
    try {
      const [c, l] = await Promise.all([metaCounts(r.from, r.to), metaList({ status, offset: page * PER, q: qLive || undefined, ...r })]);
      if (my !== seq.current) return;
      setCounts(c.counts || {}); setRows(l.leads || []); setHasMore(!!l.has_more); setErr('');
    } catch (e: any) { if (my !== seq.current) return; if (e instanceof MetaAuthError) return lost(); setErr(e.message); }
    finally { if (my === seq.current) setLoading(false); }
  }, [status, page, qLive, rk, cf, ct, lost]);

  // check the saved login once, then load; refresh every 30 s while the tab is open
  useEffect(() => { if (user) metaMe().then(setUser).catch(e => { if (e instanceof MetaAuthError) lost(); }); }, []);  // eslint-disable-line
  useEffect(() => { if (user) load(); }, [user, load]);
  useEffect(() => {
    if (!user) return; const t = setInterval(() => {
      const a = document.activeElement as HTMLElement | null;
      if (!(a && ['SELECT', 'INPUT', 'TEXTAREA'].includes(a.tagName) && a.closest('.metaleads'))) load(true);
    }, 30000); return () => clearInterval(t);
  }, [user, load]);
  useEffect(() => { const t = setTimeout(() => { setQLive(q.trim()); setPage(0); }, 350); return () => clearTimeout(t); }, [q]);

  if (!user) return <MetaLogin onIn={u => { setUser(u); setPage(0); }} />;
  const searching = !!qLive;
  return <div className="metaleads">
    <div className="row" style={{ marginBottom: 12, gap: 8 }}>
      <span className="small muted">Meta form leads from the leads system · status changes are sent to Meta · signed in as <b>{user.full_name}</b>{admin && <span className="pill p-acc" style={{ marginInlineStart: 6 }}>Admin</span>}</span>
      <div className="grow" style={{ flex: 1 }} />
      <button className="btn sm ghost" onClick={() => load()}><Icon n="refresh" s={14} />Refresh</button>
      <button className="btn sm ghost" onClick={() => { metaLogout(); setUser(null); }}>Disconnect</button>
    </div>
    <div className="grid" style={{ gridTemplateColumns: 'repeat(5,minmax(0,1fr))', marginBottom: 14 }}>
      {META_STATUSES.map(s => <button key={s} className="card kpi kpi2" style={{ textAlign: 'start', cursor: 'pointer', ...(!searching && status === s ? { borderColor: 'var(--accent)', boxShadow: '0 0 0 3px var(--accent-soft)' } : {}) }}
        onClick={() => { setStatus(s); setPage(0); setQ(''); setQLive(''); }}>
        <div className="v">{counts[s] ?? 0}</div><div className="l">{META_LABEL[s]}</div></button>)}
    </div>
    <div className="card flush">
      <div style={{ padding: '12px 14px', borderBottom: '1px solid var(--line)' }} className="filters">
        <div className="sfield" style={{ width: 260 }}><Icon n="search" s={16} /><input type="search" placeholder="Search name or phone — every Meta lead" value={q} onChange={e => setQ(e.target.value)} aria-label="Search Meta leads" /></div>
        <select value={rk} onChange={e => { setRk(e.target.value); setPage(0); }} aria-label="Date">{RANGES.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
        {rk === 'custom' && <><input type="date" value={cf} onChange={e => { setCf(e.target.value); setPage(0); }} aria-label="From" /><span className="small muted">to</span><input type="date" value={ct} onChange={e => { setCt(e.target.value); setPage(0); }} aria-label="To" /></>}
        <span className="small muted" style={{ marginInlineStart: 'auto' }}>
          {searching ? 'Search results (all statuses)' : `${META_LABEL[status]} · ${counts[status] ?? 0} leads`}
          {rk !== 'all' && !searching && <> · {status === 'converted' ? 'by payment date' : status === 'contacted' || status === 'qualified' ? 'by status-change date' : 'by date received'}</>}
        </span>
      </div>
      {err && <div className="empty" style={{ color: 'var(--bad)' }}>Could not load the Meta leads: {err} <button className="btn sm" onClick={() => load()}>Try again</button></div>}
      <div className="tablewrap"><table><thead><tr><th>Lead</th><th>Phone</th><th>Source</th><th>When</th><th>Status</th><th /></tr></thead><tbody>
        {rows.map(l => <LeadRow key={l.leadgen_id} l={l} admin={admin} onSaved={() => { if (!metaSession().token) lost(); else load(true); }} />)}
        {!rows.length && !loading && !err && <tr><td colSpan={6}><div className="empty">{searching ? 'No Meta lead matches that.' : 'No leads here.'}</div></td></tr>}
        {loading && !rows.length && <tr><td colSpan={6}><div className="empty">Loading…</div></td></tr>}
      </tbody></table></div>
      {(page > 0 || hasMore) && <div className="row" style={{ padding: 12, gap: 8, justifyContent: 'center' }}>
        <button className="btn sm" disabled={page === 0 || loading} onClick={() => setPage(p => p - 1)}>‹ Previous</button>
        <span className="small muted">Page {page + 1}{!searching && counts[status] ? ` of ${Math.max(1, Math.ceil((counts[status] || 0) / PER))}` : ''}</span>
        <button className="btn sm" disabled={!hasMore || loading} onClick={() => setPage(p => p + 1)}>Next ›</button>
      </div>}
    </div>
  </div>;
}
