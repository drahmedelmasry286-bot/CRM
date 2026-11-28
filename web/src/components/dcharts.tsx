import type { ReactNode } from 'react';
import { kfmt2, pctOf, sumBy } from '../lib/dash';
import { money } from '../lib/format';
import { Icon } from './ui';

export const CH = ['#5563de', '#a8d88f', '#f6c98a', '#a9cdf5', '#d7c4f3', '#8fd3c4', '#f5b7c0', '#c8d0e8', '#e3e5ee'];
const niceMax = (v: number) => { if (v <= 0) return 1; const p = Math.pow(10, Math.floor(Math.log10(v))); const n = v / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p; };
export interface Series { n: string; c?: string; vals: (number | null)[] }

export function Delta({ cur, prev, lower }: { cur: number | null; prev: number | null; lower?: boolean }) {
  if (prev == null || cur == null) return null;
  if (!prev) return cur ? <span className="dl up">new</span> : <span className="dl">—</span>;
  const p = Math.round((cur - prev) / Math.abs(prev) * 100); if (!p) return <span className="dl">0%</span>;
  const good = lower ? p < 0 : p > 0;
  return <span className={'dl ' + (good ? 'up' : 'down')}>{p > 0 ? '↗' : '↘'} {Math.abs(p)}%</span>;
}
export function MiniBars({ vals, c }: { vals: number[]; c?: string }) {
  if (!vals.length) return null; const mx = Math.max(1, ...vals);
  return <span className="mbars">{vals.slice(-12).map((v, i) => <i key={i} style={{ height: Math.max(8, v / mx * 100) + '%', background: c || '#a8d88f' }} />)}</span>;
}
export interface KpiProps { l: string; v: ReactNode; u?: string; d?: ReactNode; s?: ReactNode; bars?: ReactNode; ic?: string; onClick?: () => void; tip?: string }
export function KpiCard(o: KpiProps) {
  return <button className="card kp" onClick={o.onClick} disabled={!o.onClick} title={o.tip}>
    <div className="kph"><span>{o.l}</span>{o.ic && <i className="kpi-ic"><Icon n={o.ic} s={15} /></i>}</div>
    <div className="kpv"><b>{o.v}</b>{o.u && <small>{o.u}</small>}</div>
    <div className="kpf">{o.d}<em>{o.s}</em>{o.bars}</div>
  </button>;
}
export function BarChart({ labels, series, stacked, isMoney, h = 250 }: { labels: string[]; series: Series[]; stacked?: boolean; isMoney?: boolean; h?: number }) {
  const W = 1150, H = h, pl = 44, pr = 10, pt = 12, pb = 26, n = labels.length; if (!n || !series.length) return <div className="empty small">No data</div>;
  const tot = labels.map((_, i) => stacked ? sumBy(series, s => s.vals[i] || 0) : Math.max(...series.map(s => s.vals[i] || 0)));
  const top = niceMax(Math.max(...tot, 1)), cw = (W - pl - pr) / n, Y = (v: number) => pt + (H - pt - pb) * (1 - v / top);
  const fv = (v: number) => isMoney ? money(v) : String(v);
  return <>
    {series.length > 1 && <div className="lgd">{series.map((s, i) => <span key={s.n}><i style={{ background: s.c || CH[i] }} />{s.n}</span>)}</div>}
    <svg viewBox={`0 0 ${W} ${H}`} className="chartsvg" role="img">
      {[0, 1, 2, 3, 4].map(k => { const v = top * k / 4, y = Y(v); return <g key={k}><line x1={pl} x2={W - pr} y1={y} y2={y} stroke="#eceef6" /><text x={pl - 8} y={y + 4} textAnchor="end" fontSize="10.5" fill="#9aa0b8">{kfmt2(v)}</text></g>; })}
      {labels.map((l, i) => {
        const x = pl + i * cw, gw = cw * .62, gx = x + (cw - gw) / 2; const parts: ReactNode[] = [];
        if (stacked) { let acc = 0; series.forEach((s, si) => { const v = s.vals[i] || 0; if (!v) return; const y1 = Y(acc + v), y0 = Y(acc); parts.push(<rect key={si} x={gx} y={y1} width={gw} height={Math.max(0, y0 - y1)} rx={si === series.length - 1 ? 4 : 0} fill={s.c || CH[si]}><title>{l} · {s.n}: {fv(v)}</title></rect>); acc += v; }); if (!tot[i]) parts.push(<rect key="z" x={gx} y={Y(0) - 2} width={gw} height={2} rx={1} fill="#e3e5ee" />); }
        else { const bw = gw / series.length; series.forEach((s, si) => { const v = s.vals[i] || 0, y = Y(v); parts.push(<rect key={si} x={gx + si * bw + 1} y={y} width={Math.max(1, bw - 2)} height={Math.max(2, Y(0) - y)} rx={4} fill={v ? (s.c || CH[si]) : '#e3e5ee'}><title>{l} · {s.n}: {fv(v)}</title></rect>); }); }
        if (n <= 16 || i % Math.ceil(n / 12) === 0) parts.push(<text key="t" x={x + cw / 2} y={H - 8} textAnchor="middle" fontSize="10.5" fill="#9aa0b8">{l}</text>);
        return <g key={i}>{parts}</g>;
      })}
    </svg></>;
}
export function LineChart({ labels, series, unit = '', h = 220, dp = 0 }: { labels: string[]; series: Series[]; unit?: string; h?: number; dp?: number }) {
  const W = 640, H = h, pl = 44, pr = 14, pt = 14, pb = 26, n = labels.length;
  const all = series.flatMap(s => s.vals.filter((v): v is number => v != null)); if (n < 2 || !all.length) return <div className="empty small">Not enough data yet</div>;
  const top = niceMax(Math.max(...all, 1)), X = (i: number) => pl + i * (W - pl - pr) / (n - 1), Y = (v: number) => pt + (H - pt - pb) * (1 - v / top);
  return <svg viewBox={`0 0 ${W} ${H}`} className="chartsvg" role="img">
    {[0, 1, 2, 3, 4].map(k => { const v = top * k / 4, y = Y(v); return <g key={k}><line x1={pl} x2={W - pr} y1={y} y2={y} stroke="#eceef6" /><text x={pl - 8} y={y + 4} textAnchor="end" fontSize="10.5" fill="#9aa0b8">{kfmt2(v)}{unit}</text></g>; })}
    {series.map((s, si) => { const c = s.c || CH[si]; const pts = s.vals.map((v, i) => v == null ? null : [X(i), Y(v)] as [number, number]).filter((p): p is [number, number] => !!p); if (!pts.length) return null;
      return <g key={si}>{si === 0 && <polygon points={`${pts[0][0]},${Y(0)} ${pts.map(q => q.join(',')).join(' ')} ${pts[pts.length - 1][0]},${Y(0)}`} fill={c} opacity=".10" />}
        <polyline points={pts.map(q => q.join(',')).join(' ')} fill="none" stroke={c} strokeWidth="2.4" strokeLinejoin="round" />
        {s.vals.map((v, i) => v != null && <circle key={i} cx={X(i)} cy={Y(v)} r="3.5" fill="#fff" stroke={c} strokeWidth="2"><title>{labels[i]} · {s.n}: {(+v).toFixed(dp)}{unit}</title></circle>)}</g>; })}
    {labels.map((l, i) => (n <= 14 || i % Math.ceil(n / 10) === 0) && <text key={i} x={X(i)} y={H - 8} textAnchor="middle" fontSize="10.5" fill="#9aa0b8">{l}</text>)}
  </svg>;
}
export function Donut({ parts, isMoney, center = 'total' }: { parts: { l: string; v: number; c?: string }[]; isMoney?: boolean; center?: string }) {
  const tot = sumBy(parts, p => p.v); const R = 62, C = 2 * Math.PI * R; let off = 0;
  const arcs = tot ? parts.filter(p => p.v > 0).map((p, i) => { const len = p.v / tot * C, gap = parts.length > 1 ? 3 : 0, L = Math.max(0, len - gap); const el = <circle key={i} cx="80" cy="80" r={R} fill="none" stroke={p.c || CH[i]} strokeWidth="20" strokeDasharray={`${L} ${C - L}`} strokeDashoffset={-off}><title>{p.l}: {isMoney ? money(p.v) : p.v} ({pctOf(p.v, tot)}%)</title></circle>; off += len; return el; }) : <circle cx="80" cy="80" r={R} fill="none" stroke="#eceef6" strokeWidth="20" />;
  return <div className="dn2"><svg viewBox="0 0 160 160" width="150" height="150" role="img"><g transform="rotate(-90 80 80)">{arcs}</g><text x="80" y="78" textAnchor="middle" fontSize="20" fontWeight="700" fill="#1d2033">{isMoney ? kfmt2(tot) : tot}</text><text x="80" y="96" textAnchor="middle" fontSize="10.5" fill="#9aa0b8">{center}</text></svg>
    <ul>{parts.map((p, i) => <li key={p.l}><i style={{ background: p.c || CH[i] }} /><span>{p.l}</span><b>{isMoney ? kfmt2(p.v) : p.v}</b><em>{pctOf(p.v, tot)}%</em></li>)}</ul></div>;
}
export function HBars({ rows, isMoney, pct, c }: { rows: { l: string; v: number; c?: string; sub?: string; onClick?: () => void }[]; isMoney?: boolean; pct?: boolean; c?: string }) {
  const mx = Math.max(1, ...rows.map(r => r.v));
  if (!rows.length) return <div className="hb"><div className="empty small">No data</div></div>;
  return <div className="hb">{rows.map((r, i) => <div key={r.l + i} className="hbr" onClick={r.onClick} style={r.onClick ? { cursor: 'pointer' } : undefined}>
    <div className="hbl"><span>{r.l}</span><b>{isMoney ? money(r.v) : pct ? r.v + '%' : r.v}</b></div>
    <div className="hbt"><i style={{ width: r.v / mx * 100 + '%', background: r.c || c || CH[0] }} /></div>{r.sub && <small>{r.sub}</small>}</div>)}</div>;
}
export function Funnel({ steps }: { steps: [string, number][] }) {
  const top = steps[0]?.[1] || 1;
  return <div className="fun">{steps.map(([l, v], i) => <div key={l} className="fst"><div className="fbar" style={{ width: Math.max(6, v / top * 100) + '%', background: CH[i % CH.length] }}><b>{v}</b></div>
    <div className="flab"><span>{l}</span>{i > 0 && <em>{pctOf(v, steps[i - 1][1])}% of previous</em>}</div></div>)}</div>;
}
export const RateBar = ({ v }: { v: number }) => <><span className="rbar"><i style={{ width: Math.min(100, v) + '%' }} /></span><span>{v}%</span></>;
