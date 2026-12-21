import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../lib/app';
import { update } from '../lib/db';
import { KINDS, schedFor, type Kind } from '../lib/clinic';
import type { KindSched, Schedule } from '../lib/types';
import { Avatar, Icon } from '../components/ui';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const ORDER = [6, 0, 1, 2, 3, 4, 5]; // clinic week starts Saturday
const SLOTS = [10, 15, 20, 30, 45, 60, 90, 120, 180, 240];
const toHM = (h: number) => { const m = Math.round(h * 60); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const fromHM = (s: string) => { const [a, b] = s.split(':').map(Number); return a + (b || 0) / 60; };
const KCOL: Record<Kind, string> = { appt: 'k-appt', session: 'k-sess', surgery: 'k-surg' };
const DEF_HOURS: Record<Kind, [number, number]> = { appt: [10, 18], session: [11, 17], surgery: [9, 15] };

export default function Schedules() {
  const { ref, role, reloadRef, toast, log } = useApp();
  const canEdit = role === 'admin' || role === 'subadmin';
  const docs = ref.doctors.filter(d => d.active !== false);
  const [docId, setDocId] = useState(docs[0]?.id || '');
  const d = ref.doctors.find(x => x.id === docId);
  const [kind, setKind] = useState<Kind>('appt');
  const [draft, setDraft] = useState<Record<Kind, KindSched> | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (d) setDraft({ appt: schedFor(d, 'appt'), session: schedFor(d, 'session'), surgery: schedFor(d, 'surgery') }); }, [docId, d]);
  const dirty = useMemo(() => !!d && !!draft && JSON.stringify(draft) !== JSON.stringify({ appt: schedFor(d, 'appt'), session: schedFor(d, 'session'), surgery: schedFor(d, 'surgery') }), [d, draft]);
  if (!d || !draft) return <div className="card empty">No doctors yet. Add one in Clinic settings.</div>;
  const cur = draft[kind];
  const setDay = (i: number, v: [number, number] | null) => setDraft({ ...draft, [kind]: { ...cur, days: { ...cur.days, [String(i)]: v } } });
  const perWeek = (k: Kind) => { const s = draft[k]; let n = 0; for (let i = 0; i < 7; i++) { const h = s.days[String(i)]; if (h) n += Math.max(0, Math.floor(((h[1] - h[0]) * 60) / s.slot)); } return n; };
  const daysOn = (k: Kind) => ORDER.filter(i => draft[k].days[String(i)]).length;
  async function save() {
    if (!d || !draft) return;
    for (const k of ['appt', 'session', 'surgery'] as Kind[]) for (let i = 0; i < 7; i++) { const h = draft[k].days[String(i)]; if (h && h[1] <= h[0]) return toast(`${(KINDS.find(x => x[0] === k) || [k, k])[1]} · ${DAYS[i]}: end time must be after start`, 'err'); }
    setBusy(true);
    try {
      const schedule: Schedule = draft;
      await update('doctors', d.id, { schedule, week: draft.appt.days });
      log('Doctor schedule changed', d.name); await reloadRef(); toast(`${d.name}'s schedule saved`);
    } catch (e: any) { toast(e.message, 'err'); } finally { setBusy(false); }
  }
  const copyFrom = (k: Kind) => setDraft({ ...draft, [kind]: { ...cur, days: { ...draft[k].days } } });
  const kl = KINDS.find(x => x[0] === kind)!;

  return <div className="sch">
    <div className="card flush drdocs sch-docs">
      <div className="drdocs-h">Doctors</div>
      {docs.map(x => <button key={x.id} className={'drd ' + (x.id === docId ? 'on' : '')} onClick={() => { if (dirty && !confirm('Discard unsaved changes?')) return; setDocId(x.id); }}>
        <Avatar name={x.name} size={30} /><div><b>{x.name}</b><span>{x.specs.map(s => ref.specs.find(z => z.id === s)?.name).filter(Boolean).join(', ')}</span></div>
      </button>)}
    </div>

    <div className="sch-main">
      <div className="card sch-week">
        <div className="sch-week-h"><div><h3>{d.name}</h3><p className="muted small">Weekly schedule · bookings follow these hours</p></div>
          {canEdit && <div className="row" style={{ gap: 8 }}>{dirty && <span className="small" style={{ color: 'var(--warn)' }}>Unsaved changes</span>}<button className="btn pri" disabled={!dirty || busy} onClick={save}><Icon n="check" />Save schedule</button></div>}
        </div>
        <div className="sch-grid">
          <div className="sch-gh" />{ORDER.map(i => <div key={i} className="sch-gh">{DAYS[i].slice(0, 3)}</div>)}
          {KINDS.map(([k, label]) => <div key={k} className="sch-row" style={{ display: 'contents' }}>
            <button className={'sch-rl ' + (k === kind ? 'on' : '')} onClick={() => setKind(k)}><i className={KCOL[k]} />{label}<small>{daysOn(k)} days · {perWeek(k)} slots</small></button>
            {ORDER.map(i => { const h = draft[k].days[String(i)]; return <button key={i} className={'sch-cell ' + (h ? KCOL[k] : 'off') + (k === kind ? ' cur' : '')} onClick={() => setKind(k)}>{h ? <>{toHM(h[0])}<span>–</span>{toHM(h[1])}</> : 'Off'}</button>; })}
          </div>)}
        </div>
      </div>

      <div className="card sch-ed">
        <div className="sch-ed-h">
          <div className="perseg">{KINDS.map(([k, label]) => <button key={k} className={k === kind ? 'on' : ''} onClick={() => setKind(k)}>{label}</button>)}</div>
          <div className="grow" />
          <label className="row small" style={{ gap: 8 }}>Slot length
            <select disabled={!canEdit} value={cur.slot} onChange={e => setDraft({ ...draft, [kind]: { ...cur, slot: +e.target.value } })} style={{ width: 'auto' }}>{SLOTS.map(n => <option key={n} value={n}>{n < 60 ? `${n} min` : `${n / 60} h`}</option>)}</select>
          </label>
          {canEdit && <select value="" onChange={e => e.target.value && copyFrom(e.target.value as Kind)} style={{ width: 'auto' }}><option value="">Copy days from…</option>{KINDS.filter(x => x[0] !== kind).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>}
        </div>
        <p className="muted small" style={{ margin: '4px 0 12px' }}>{kl[1]} with {d.name} can only be booked inside these hours. A booking of any type blocks the doctor at that time.</p>
        <div className="sch-days">{ORDER.map(i => { const h = cur.days[String(i)]; const n = h ? Math.max(0, Math.floor(((h[1] - h[0]) * 60) / cur.slot)) : 0; return <div key={i} className={'sch-day ' + (h ? 'on' : '')}>
          <label className="sch-tog"><input type="checkbox" disabled={!canEdit} checked={!!h} onChange={e => setDay(i, e.target.checked ? DEF_HOURS[kind] : null)} /><b>{DAYS[i]}</b></label>
          {h ? <>
            <input type="time" step={900} disabled={!canEdit} value={toHM(h[0])} onChange={e => e.target.value && setDay(i, [fromHM(e.target.value), h[1]])} />
            <span className="muted">to</span>
            <input type="time" step={900} disabled={!canEdit} value={toHM(h[1])} onChange={e => e.target.value && setDay(i, [h[0], fromHM(e.target.value)])} />
            <span className={'sch-n ' + (h[1] <= h[0] ? 'bad' : '')}>{h[1] <= h[0] ? 'End before start' : `${n} slot${n === 1 ? '' : 's'}`}</span>
          </> : <span className="muted small">Not working</span>}
        </div>; })}</div>
        {!canEdit && <p className="muted small" style={{ marginTop: 10 }}>Only admins can change schedules.</p>}
      </div>
    </div>
  </div>;
}
