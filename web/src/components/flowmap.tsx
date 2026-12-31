// The clinic as a map: each room is a box, arrows show the way a patient goes,
// and every patient in the clinic now sits in the box of the room they are in.
import { dur, minsBetween, ST_INFO, whereIs, defaultRoute, type Station, type Step } from '../lib/journey';
import type { Appointment } from '../lib/types';
import { kindOf, VISITS } from '../lib/visits';

export type Stage = 'arrive' | 'late' | 'recep' | 'station' | 'wait' | 'in' | 'settle' | 'done' | 'missed';
type Box = { k: string; label: string; sub: string; tone: string };
const BOXES: Box[] = [
  { k: 'recep', label: 'Reception', sub: 'Arrived · waiting to be sent', tone: 'recep' },
  { k: 'lab', label: 'Labs', sub: 'Lab doctor', tone: 'room' },
  { k: 'inbody', label: 'InBody', sub: 'Scan', tone: 'room' },
  { k: 'assistant', label: 'Assistant', sub: 'Questionnaire', tone: 'room' },
  { k: 'nutrition', label: 'Nutrition', sub: 'Nutritionist', tone: 'room' },
  { k: 'doctor', label: 'Dr. Ahmed', sub: 'Doctor', tone: 'dr' },
  { k: 'settle', label: 'Pay', sub: 'Owes money', tone: 'pay' },
  { k: 'done', label: 'Left the clinic', sub: 'Finished today', tone: 'out' },
];

/** Which box a patient is in now. */
function boxOf(s: Stage, steps: Step[]): { box: string; inside: boolean; since?: string | null } | null {
  if (s === 'recep') { const last = [...steps].filter(x => x.done_at).sort((a, b) => (a.done_at || '').localeCompare(b.done_at || '')).pop(); return { box: 'recep', inside: false, since: last?.done_at }; }
  if (s === 'station' || s === 'wait' || s === 'in') { const w = whereIs(steps); const st = w.step?.station || 'doctor'; return { box: st === 'nurse' ? 'inbody' : st, inside: w.step?.status === 'In' || s === 'in', since: w.step?.status === 'In' ? w.step.started_at : w.step?.created_at }; }
  if (s === 'settle') return { box: 'settle', inside: false };
  if (s === 'done') return { box: 'done', inside: false };
  return null;
}

export function ClinicMap({ list, stage, stepsOf, next, onOpen }: { list: Appointment[]; stage: (a: Appointment) => Stage; stepsOf: (a: Appointment) => Step[]; next: (a: Appointment) => Station | null; onOpen: (a: Appointment) => void }) {
  const at: Record<string, { a: Appointment; inside: boolean; since?: string | null }[]> = {};
  list.forEach(a => { const b = boxOf(stage(a), stepsOf(a)); if (b) (at[b.box] = at[b.box] || []).push({ a, inside: b.inside, since: b.since }); });
  const coming = list.filter(a => ['arrive', 'late'].includes(stage(a))).length;
  const late = list.filter(a => stage(a) === 'late').length;
  const inNow = list.filter(a => ['recep', 'station', 'wait', 'in'].includes(stage(a))).length;
  return <div className="fmap card">
    <div className="fmap-h"><h3>Where the patients are now</h3>
      <div className="fmap-k"><span><b>{inNow}</b> in the clinic</span><span><b>{coming}</b> still to come{late ? <em> · {late} late</em> : null}</span><span className="lg"><i className="in" />inside the room</span><span className="lg"><i className="wt" />waiting at the door</span></div></div>
    <div className="fmap-flow">
      {BOXES.map((b, i) => { const xs = at[b.k] || []; const show = b.k === 'done' ? xs.slice(-4) : xs; return <div key={b.k} className="fmap-step">
        {i > 0 && <div className={'fmap-arr' + (b.k === 'settle' ? ' alt' : '')} aria-hidden>➜</div>}
        <div className={`fmap-box t-${b.tone}${xs.length ? ' has' : ''}`}>
          <div className="fmap-bh"><b>{b.label}</b><em>{xs.length}</em></div><span className="fmap-bs">{b.sub}</span>
          <div className="fmap-pts">{show.map(({ a, inside, since }) => { const nx = b.k === 'recep' ? next(a) : null; const k = kindOf(a); return <button key={a.id} type="button" className={'fmap-pt ' + (b.k === 'done' ? 'out' : inside ? 'in' : 'wt')} onClick={() => onOpen(a)} title="See the route, times and notes">
            <b>{a.name.split(' ').slice(0, 2).join(' ')}</b>
            <span>{k ? VISITS[k].short : a.type}{since && b.k !== 'done' ? ` · ${dur(minsBetween(since))}` : ''}</span>
            {nx && <span className="fmap-nx">next ➜ {ST_INFO[nx].label}</span>}
          </button>; })}
            {b.k === 'done' && xs.length > 4 && <span className="small muted">+{xs.length - 4} more</span>}
            {!xs.length && <span className="fmap-empty">—</span>}</div>
        </div></div>; })}
    </div>
  </div>;
}

/** One patient's route on this visit with arrows: ✓ done · ● here now · ○ next. */
export function RouteMap({ a, steps, labsOutside }: { a: Appointment; steps: Step[]; labsOutside?: boolean }) {
  const plan = defaultRoute(a);
  const order: Station[] = [];
  [...steps].sort((x, y) => x.seq - y.seq).forEach(s => { if (!order.includes(s.station)) order.push(s.station); });
  plan.forEach(s => { if (!order.includes(s)) order.push(s); });
  if (!order.length) return null;
  const stOf = (x: Station) => { const s = [...steps].reverse().find(y => y.station === x); if (!s) return 'todo'; if (s.status === 'Skipped') return s.started_at ? (/outside/i.test(s.note || '') ? 'out' : 'done') : 'skip'; return s.status === 'Done' ? 'done' : s.status === 'In' ? 'in' : 'wait'; };
  return <div className="rmap">{order.map((x, i) => { const s = stOf(x); return <span key={x} className="rmap-i">{i > 0 && <i className={'rmap-a' + (s === 'todo' || s === 'skip' ? '' : ' on')}>➜</i>}
    <span className={'rmap-s r-' + s} title={s === 'out' ? 'Done outside' : s === 'skip' ? 'Skipped' : s === 'in' ? 'Inside now' : s === 'wait' ? 'Waiting at the door' : s === 'done' ? 'Done' : 'Not yet'}>{s === 'done' || s === 'out' ? '✓ ' : s === 'in' ? '● ' : ''}{ST_INFO[x].label}</span></span>; })}{labsOutside ? null : null}</div>;
}
