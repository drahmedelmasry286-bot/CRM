import { MONTHS, fx } from './format';
const rcD = (d: string) => +d.slice(8, 10) + ' ' + MONTHS[+d.slice(5, 7) - 1];
export interface Pt { d: string; v: number }
export function lineChart(pts: Pt[], o: { w?: number; h?: number; c?: string; lo?: number | null; hi?: number | null; band?: boolean; op?: string | null } = {}) {
  if (!pts.length) return '<div class="rc-empty">No readings yet</div>';
  const W = o.w || 460, H = o.h || 170, pl = 18, pr = 18, pt = 28, pb = 30, c = o.c || '#5563de';
  const ys = pts.map(p => p.v).concat(o.band && o.lo != null ? [o.lo] : [], o.band && o.hi != null ? [o.hi] : []);
  let mn = Math.min(...ys), mx = Math.max(...ys); const pad = Math.max((mx - mn) * .25, Math.abs(mx) * .03, .5); mn -= pad; mx += pad * .6;
  const n = pts.length, X = (i: number) => n === 1 ? W / 2 : pl + 24 + i * (W - pl - pr - 48) / (n - 1), Y = (v: number) => pt + (mx - v) / (mx - mn) * (H - pt - pb);
  let s = `<line x1="${pl}" x2="${W - pr}" y1="${H - pb}" y2="${H - pb}" stroke="#e6e8f2"/>`;
  if (o.band && (o.lo != null || o.hi != null)) { const a = Y(o.hi != null ? Math.min(o.hi, mx) : mx), b = Y(o.lo != null ? Math.max(o.lo, mn) : mn); s += `<rect x="${pl}" y="${a}" width="${W - pl - pr}" height="${Math.max(0, b - a)}" fill="#3fae6a" opacity=".08" rx="4"/><text x="${W - pr - 6}" y="${a + 12}" text-anchor="end" font-size="10" fill="#3a9a60">Normal range</text>`; }
  if (o.op) { const k = pts.findIndex(p => p.d > o.op!); if (k > 0) { const x = (X(k - 1) + X(k)) / 2; s += `<line x1="${x}" x2="${x}" y1="${pt - 14}" y2="${H - pb}" stroke="#e0b65a" stroke-dasharray="3 3"/><text x="${x}" y="${pt - 18}" text-anchor="middle" font-size="10" font-weight="600" fill="#b9862a">Surgery</text>`; } }
  const P2 = pts.map((p, i) => [X(i), Y(p.v)]);
  if (n > 1) { const line = P2.map(p => p.join(',')).join(' '); s += `<polygon points="${P2[0][0]},${H - pb} ${line} ${P2[n - 1][0]},${H - pb}" fill="${c}" opacity=".08"/><polyline points="${line}" fill="none" stroke="${c}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`; }
  const every = n <= 8 ? 1 : Math.ceil(n / 6);
  pts.forEach((p, i) => { const last = i === n - 1, bad = (o.lo != null && p.v < o.lo) || (o.hi != null && p.v > o.hi), col = bad ? '#d9534f' : c, show = last || i === 0 || i % every === 0;
    s += `<circle cx="${P2[i][0]}" cy="${P2[i][1]}" r="${last ? 5 : 3.5}" fill="${last ? col : '#fff'}" stroke="${col}" stroke-width="2"><title>${rcD(p.d)}: ${fx(p.v)}</title></circle>`;
    if (show) s += `<text x="${P2[i][0]}" y="${P2[i][1] - 11}" text-anchor="middle" font-size="${last ? 13 : 11.5}" font-weight="${last ? 700 : 600}" fill="${bad ? '#c0392b' : last ? '#1b1f3b' : '#5b6080'}">${fx(p.v)}</text><text x="${P2[i][0]}" y="${H - 10}" text-anchor="middle" font-size="10.5" fill="#9aa0b8">${rcD(p.d)}</text>`; });
  return `<svg viewBox="0 0 ${W} ${H}" class="rc2" role="img">${s}</svg>`;
}
export function barSpark(pts: Pt[], c = '#5563de') {
  if (!pts.length) return ''; const W = 300, H = 64, n = pts.length, gap = 6, bw = Math.min(26, (W - gap * (n - 1)) / n), x0 = (W - (n * bw + gap * (n - 1))) / 2;
  const mn = Math.min(...pts.map(p => p.v)), mx = Math.max(...pts.map(p => p.v)), base = mn - (mx - mn || Math.abs(mx) * .1 || 1) * .6;
  return `<svg viewBox="0 0 ${W} ${H}" class="rc2">${pts.map((p, i) => { const h = Math.max(4, (p.v - base) / ((mx - base) || 1) * (H - 6)); return `<rect x="${x0 + i * (bw + gap)}" y="${H - h}" width="${bw}" height="${h}" rx="4" fill="${i === n - 1 ? c : '#dfe2f6'}"><title>${rcD(p.d)}: ${fx(p.v)}</title></rect>`; }).join('')}</svg><div class="rcb-x"><span>${rcD(pts[0].d)}</span><span>${rcD(pts[n - 1].d)}</span></div>`;
}
