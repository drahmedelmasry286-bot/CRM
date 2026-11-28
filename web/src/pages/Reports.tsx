import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApp } from '../lib/app';
import { supabase } from '../lib/supabase';
import { useRows } from '../lib/db';
import { perRange2, PERIODS2, sumBy } from '../lib/dash';
import { PILL, REPORTS, RF_LABEL, RFMT, rfOptions, type Chart, type Col, type RepCtx, type RepData, type Report } from '../lib/reports';
import { xlsxBlob } from '../lib/xlsx';
import { addDays, fdate, today } from '../lib/format';
import { useUrlParam } from '../lib/urlparam';
import { Field, Icon, Modal } from '../components/ui';
import { BarChart, Donut, HBars, LineChart } from '../components/dcharts';

const Q: { id: string | null; q: string; f: Record<string, string>; sort: { k: string; dir: number } | null; tq: string; more: boolean } = { id: null, q: '', f: { per: '30d' }, sort: null, tq: '', more: false };
const favKey = (uid?: string) => 'elm-rep-fav-' + (uid || '');
function loadFav(uid?: string): string[] { try { return JSON.parse(localStorage.getItem(favKey(uid)) || '[]'); } catch { return []; } }

export function RepChart({ c }: { c: Chart }) {
  if (c.t === 'bar') return <BarChart labels={c.labels} series={c.series} stacked={!!c.stacked} isMoney={!!c.money} h={c.w ? 280 : 250} />;
  if (c.t === 'line') return <LineChart labels={c.labels} series={c.series} unit={c.unit} h={250} dp={1} />;
  if (c.t === 'donut') return <Donut parts={c.parts} isMoney={!!c.money} center={c.center} />;
  return <HBars rows={c.rows} isMoney={!!c.money} pct={!!c.pct} c={c.c} />;
}

export default function Reports() {
  const app = useApp(); const { can, money, clinical, role, me, ref, toast, log } = app; const nav = useNavigate();
  const [s, setS] = useState({ ...Q }); const set = (p: Partial<typeof Q>) => { Object.assign(Q, p); setS({ ...Q }); };
  const [fav, setFav] = useState<string[]>(() => loadFav(me?.id));
  const [modal, setModal] = useState<'' | 'print' | 'sched'>('');
  useUrlParam('r', v => set({ id: v, sort: null, tq: '' }));
  const toggleFav = (id: string) => { const n = fav.includes(id) ? fav.filter(x => x !== id) : [...fav, id]; setFav(n); try { localStorage.setItem(favKey(me?.id), JSON.stringify(n)); } catch { /* storage off */ } };
  const since = addDays(today(), -800);
  const L = can('leads') || can('reports');
  const { data: leads = [] } = useRows<any>('leads', { select: 'id,name,phone,source,campaign,status,agent_id,patient_id,created_at', filters: [['created_at', 'gte', since]] }, L);
  const { data: calls = [] } = useRows<any>('lead_calls', { select: 'lead_id,t,outcome,duration_sec', filters: [['t', 'gte', since]] }, L);
  const { data: appts = [] } = useRows<any>('appointments', { select: 'id,date,time,status,type,name,phone,doctor_id,patient_id,lead_id,package_id,spec' });
  const { data: patients = [] } = useRows<any>('patients', { select: 'id,name,phone,file_no,source,doctor_id,created_at,medical,gender' });
  const { data: packages = [] } = useRows<any>('packages', { select: 'id,patient_id,service_id,type,doctor_id,session_count,price,invoice_id,created,status' });
  const { data: invoices = [] } = useRows<any>('invoice_balances', {}, money);
  const { data: payments = [] } = useRows<any>('payments', { select: 'id,invoice_id,date,amount,method,by_name' }, money);
  const { data: refunds = [] } = useRows<any>('refunds', {}, money);
  const { data: expenses = [] } = useRows<any>('expenses', {}, money);
  const { data: inbody = [] } = useRows<any>('inbody', { select: 'patient_id,date,weight' }, clinical);
  const { data: tasks = [] } = useRows<any>('tasks', {}, can('followups'));
  const { data: labs = [] } = useRows<any>('lab_results', { select: 'id,patient_id,date,timepoint,values' }, clinical);
  const { data: notes = [] } = useRows<any>('doctor_notes', { select: 'patient_id,ref_key,text', filters: [['ref_kind', 'eq', 'lab']] }, clinical);
  const { data: audit = [] } = useRows<any>('audit_log', { filters: [['t', 'gte', since]], order: [['t', false]], limit: 5000 }, can('audit'));
  const D: RepData = { leads, calls, appts, patients, packages, invoices, payments, refunds, expenses, inbody, tasks, labs, audit, notes };
  const ctx: RepCtx = { D, doctors: ref.doctors, staff: ref.staff, services: ref.services, labTests: ref.labTests, can, money, clinical, role, me };
  const list = REPORTS.filter(x => { try { return x.need(ctx); } catch { return false; } });
  const R = list.find(x => x.id === s.id);

  if (!R) {
    const groups = [...new Set(list.map(x => x.g))]; const q = s.q.toLowerCase();
    const fil = list.filter(x => !q || (x.n + ' ' + x.d + ' ' + x.g).toLowerCase().includes(q)); const favs = fil.filter(x => fav.includes(x.id));
    const card = (x: Report) => <div key={x.id} className="card rpc" onClick={() => set({ id: x.id, sort: null, tq: '', more: false })}><div className="rph"><span className="vic"><Icon n={x.ic} s={18} /></span><button className={'star ' + (fav.includes(x.id) ? 'on' : '')} onClick={e => { e.stopPropagation(); toggleFav(x.id); }} aria-label="Favourite">★</button></div><b>{x.n}</b><p>{x.d}</p><span className="lnk">Open report →</span></div>;
    return <div>
      <div className="rhead"><div><h2 style={{ margin: 0 }}>Reports library</h2><p className="muted" style={{ margin: '4px 0 0' }}>{list.length} reports · every report has filters and exports to Excel, CSV or PDF</p></div>
        <div className="sfield" style={{ width: 280 }}><Icon n="search" s={16} /><input type="search" placeholder="Find a report" value={s.q} onChange={e => set({ q: e.target.value })} aria-label="Find a report" /></div></div>
      {favs.length > 0 && <><div className="sec-t">Favourites</div><div className="rgrid">{favs.map(card)}</div></>}
      {groups.map(g => { const xs = fil.filter(x => x.g === g); return xs.length ? <div key={g}><div className="sec-t">{g}</div><div className="rgrid">{xs.map(card)}</div></div> : null; })}
      {!fil.length && <div className="card empty">No report matches that search.</div>}
    </div>;
  }
  return <ReportView R={R} list={list} ctx={ctx} s={s} set={set} fav={fav} toggleFav={toggleFav} modal={modal} setModal={setModal} nav={nav} log={log} toast={toast} />;
}

function ReportView({ R, list, ctx, s, set, fav, toggleFav, modal, setModal, nav, log, toast }: any) {
  const f: Record<string, string> = s.f; const r = perRange2(f.per || '30d', f.from, f.to);
  const out = useMemo(() => R.run(f, r, ctx), [R, JSON.stringify(f), ctx.D]);
  const cols: Col[] = out.cols.filter((c: Col) => !c.m || ctx.money);
  let rows: any[] = out.rows.slice(); const qq = s.tq.toLowerCase();
  if (qq) rows = rows.filter(x => cols.some(c => String(x[c.k] ?? '').toLowerCase().includes(qq)));
  if (s.sort) { const { k, dir } = s.sort; const v = (x: any) => x[k] == null ? -1e18 : x[k]; rows.sort((a, b) => v(a) > v(b) ? dir : v(a) < v(b) ? -dir : 0); }
  const active = (R.fl || []).filter((k: string) => f[k]).length + (f.per !== '30d' ? 1 : 0);
  const period = R.noPeriod ? 'as of today' : `${fdate(r.from)} ${r.from.slice(0, 4)} – ${fdate(r.to)} ${r.to.slice(0, 4)}`;
  const fileName = (ext: string) => `${R.id}_${R.noPeriod ? today() : r.from + '_' + r.to}.${ext}`;
  const cells = () => [cols.map(c => c.l), ...rows.map(x => cols.map(c => { const v = x[c.k]; if (v == null) return ''; if (c.f === 'dt') return String(v).replace('T', ' ').slice(0, 16); if (c.f === 'min') return Math.round(v); return v; }))];
  const download = (blob: Blob, name: string) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); log('Exported report', name); toast('Downloading ' + name); };
  const exportCsv = () => { const csv = '﻿' + cells().map(rw => rw.map(v => { const t = String(v); return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; }).join(',')).join('\r\n'); download(new Blob([csv], { type: 'text/csv;charset=utf-8' }), fileName('csv')); };
  const exportXlsx = () => download(xlsxBlob(R.n, `${R.noPeriod ? 'As of ' + today() : r.from + ' to ' + r.to} · exported ${new Date().toISOString().slice(0, 16).replace('T', ' ')} by ${ctx.me?.name || ''}`, cells()), fileName('xlsx'));
  const cell = (c: Col, x: any) => { const v = c.f ? RFMT[c.f](x[c.k]) : (x[c.k] ?? '—'); if (c.pill) return <span className={'pill ' + (PILL[x[c.k]] || '')}>{x[c.k]}</span>; if (c.link) return <a href={c.link(x)} onClick={e => { e.preventDefault(); nav(c.link!(x)); }}>{v}</a>; return v; };
  const sortBy = (c: Col) => set({ sort: { k: c.k, dir: s.sort && s.sort.k === c.k ? -s.sort.dir : (c.n ? -1 : 1) } });
  const setF = (p: Record<string, string>) => set({ f: { ...f, ...p } });
  return <div className="rlay">
    <aside className="card rside"><button className="lnk" onClick={() => set({ id: null })}>← All reports</button>
      {[...new Set(list.map((x: Report) => x.g))].map((g: any) => <div key={g}><div className="rsg">{g}</div>{list.filter((x: Report) => x.g === g).map((x: Report) => <button key={x.id} className={x.id === R.id ? 'on' : ''} onClick={() => set({ id: x.id, sort: null, tq: '', more: false })}>{x.n}</button>)}</div>)}</aside>
    <section style={{ minWidth: 0 }}>
      <div className="card rtop"><div className="row between" style={{ gap: 12, flexWrap: 'wrap' }}><div style={{ minWidth: 0 }}><div className="row" style={{ gap: 10 }}><span className="vic"><Icon n={R.ic} s={18} /></span><div><h2 style={{ margin: 0 }}>{R.n}</h2><p className="small muted" style={{ margin: '2px 0 0' }}>{R.d} · {period}</p></div></div></div>
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}><button className="btn sm" onClick={() => toggleFav(R.id)}>{fav.includes(R.id) ? '★ Favourite' : '☆ Favourite'}</button><button className="btn sm" onClick={exportXlsx}><Icon n="file" />Excel</button><button className="btn sm" onClick={exportCsv}><Icon n="file" />CSV</button><button className="btn sm" onClick={() => setModal('print')}><Icon n="file" />PDF / print</button><button className="btn sm pri" onClick={() => setModal('sched')}><Icon n="clock" />Schedule</button></div></div>
        <div className="rfbar">
          {!R.noPeriod && <div className="perbar"><select className="persel" aria-label="Period" value={f.per || '30d'} onChange={e => setF({ per: e.target.value })}>{PERIODS2.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
            {f.per === 'custom' && <><input type="date" value={f.from || addDays(today(), -29)} onChange={e => setF({ from: e.target.value })} /><span className="muted">to</span><input type="date" value={f.to || today()} onChange={e => setF({ to: e.target.value })} /></>}
            <span className="perlbl"><Icon n="calendar" s={14} />{fdate(r.from)} – {fdate(r.to)}</span></div>}
          {(R.fl || []).map((k: string) => <label key={k} className="rf"><span>{RF_LABEL[k]}</span><select value={f[k] || ''} onChange={e => setF({ [k]: e.target.value })}><option value="">All</option>{rfOptions(k, ctx).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>)}
          {active > 0 && <button className="lnk" onClick={() => set({ f: { per: '30d' } })}>Reset filters</button>}</div></div>
      <div className="rkp">{out.kpis.map(([l, v]: any) => <div key={l} className="card"><span>{l}</span><b>{v}</b></div>)}</div>
      {out.chart && <div className="card" style={{ marginBottom: 16 }}><div className="card-h"><h2>{out.chart.title}</h2></div><RepChart c={out.chart} /></div>}
      <div className="card flush"><div className="card-h pad"><div><h2>Details</h2><p className="small muted" style={{ margin: '2px 0 0' }}>{rows.length} row{rows.length === 1 ? '' : 's'}{s.sort ? ' · sorted by ' + (cols.find(c => c.k === s.sort.k)?.l || '') : ''}</p></div>
        <div className="sfield" style={{ width: 240 }}><Icon n="search" s={15} /><input type="search" placeholder="Search in table" value={s.tq} onChange={e => set({ tq: e.target.value })} aria-label="Search in table" /></div></div>
        <div className="tablewrap"><table className="rt"><thead><tr>{cols.map(c => <th key={c.k} className={(c.n ? 'n ' : '') + 'sortable'} onClick={() => sortBy(c)}>{c.l}{s.sort && s.sort.k === c.k ? (s.sort.dir > 0 ? ' ↑' : ' ↓') : ''}</th>)}</tr></thead>
          <tbody>{rows.slice(0, s.more ? 2000 : 100).map((x, i) => <tr key={i}>{cols.map(c => <td key={c.k} className={c.n ? 'n' : ''}>{cell(c, x)}</td>)}</tr>)}{!rows.length && <tr><td colSpan={cols.length} className="empty small">No rows for these filters</td></tr>}</tbody>
          {out.total && rows.length > 0 && <tfoot><tr>{cols.map((c, i) => <td key={c.k} className={c.n ? 'n' : ''}><b>{i === 0 ? 'Total' : out.total.includes(c.k) ? (c.f ? RFMT[c.f](sumBy(rows, x => +x[c.k] || 0)) : sumBy(rows, x => +x[c.k] || 0)) : ''}</b></td>)}</tr></tfoot>}</table></div>
        {rows.length > 100 && !s.more && <div style={{ padding: '12px 16px' }}><button className="btn sm" onClick={() => set({ more: true })}>Show all {rows.length} rows</button></div>}</div>
    </section>
    {modal === 'print' && <Modal wide title={'Print preview · ' + R.n} onClose={() => setModal('')} footer={<><button className="btn" onClick={() => setModal('')}>Close</button><button className="btn pri" onClick={() => window.print()}><Icon n="file" />Print / save as PDF</button></>}>
      <div className="rprint" id="paper"><div className="row between"><div><h2 style={{ margin: 0 }}>{R.n}</h2><div className="small muted">{R.noPeriod ? 'As of ' + fdate(today()) : period} · printed by {ctx.me?.name}</div></div><b>Dr. Ahmed El Masry Clinic</b></div>
        <div className="rkp" style={{ margin: '14px 0' }}>{out.kpis.map(([l, v]: any) => <div key={l} className="card"><span>{l}</span><b>{v}</b></div>)}</div>
        {out.chart && <RepChart c={out.chart} />}
        <table className="rt" style={{ marginTop: 12 }}><thead><tr>{cols.map(c => <th key={c.k} className={c.n ? 'n' : ''}>{c.l}</th>)}</tr></thead><tbody>{rows.slice(0, 300).map((x, i) => <tr key={i}>{cols.map(c => <td key={c.k} className={c.n ? 'n' : ''}>{c.f ? RFMT[c.f](x[c.k]) : (x[c.k] ?? '—')}</td>)}</tr>)}</tbody></table></div>
    </Modal>}
    {modal === 'sched' && <Schedule R={R} f={f} onClose={() => setModal('')} />}
  </div>;
}

function Schedule({ R, f, onClose }: { R: Report; f: Record<string, string>; onClose: () => void }) {
  const { me, ref, reloadRef, toast, log } = useApp();
  const all: any[] = ref.settings.report_schedules || []; const cur = all.find(x => x.id === R.id) || {};
  const [freq, setFreq] = useState(cur.freq || 'Every Sunday at 8:00'); const [to, setTo] = useState(cur.to || me?.email || '');
  const save = async () => { if (!/@/.test(to)) return toast('Enter an email address', 'err'); const value = [...all.filter(x => x.id !== R.id), { id: R.id, freq, to, f }];
    const { error } = await supabase.from('settings').upsert({ key: 'report_schedules', value }, { onConflict: 'key' }); if (error) return toast(error.message, 'err');
    log('Scheduled report', R.n + ' · ' + freq); await reloadRef(); toast('Scheduled: ' + R.n + ' · ' + freq); onClose(); };
  return <Modal title={'Schedule · ' + R.n} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" onClick={save}>Save schedule</button></>}>
    <p className="small muted" style={{ marginTop: 0 }}>The report is generated with the current filters and emailed as an Excel file. Emails start once sending is connected (same as WhatsApp).</p>
    <div className="grid2"><Field label="How often"><select value={freq} onChange={e => setFreq(e.target.value)}>{['Daily at 8:00', 'Every Sunday at 8:00', 'First day of the month'].map(o => <option key={o}>{o}</option>)}</select></Field>
      <Field label="Send to"><input type="email" value={to} onChange={e => setTo(e.target.value)} /></Field></div>
    <p className="small" style={{ marginTop: 10 }}><Link to="/settings">Clinic settings</Link></p>
  </Modal>;
}
