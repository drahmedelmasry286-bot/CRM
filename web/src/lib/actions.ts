import { slotFree } from './waitlist';
import { useMemo } from 'react';
import { useApp } from './app';
import { useRows } from './db';
import { qKind } from './clinic';
import { addDays, daysBetween, fdate, hm, money, nowMin, toMin, today } from './format';
import { fmtMin } from './dash';

export type Pri = 'urgent' | 'high' | 'normal';
export type Act = 'checkin' | 'sendin' | 'confirm' | 'taskdone';
export interface ActItem {
  id: string; cat: 'Leads' | 'Reception' | 'Clinical' | 'Follow-up' | 'Sessions' | 'Finance'; pri: Pri; title: string; who: string; sub: string;
  due: string; age: string; owner?: string | null; sla?: string; btn: string; go: string; act?: Act; ref?: string; phone?: string;
  wa?: { kind: 'patient' | 'lead'; id: string };
  done?: { t: string; by: string } | null; snoozed?: string | null;
}
export const AC_CATS: [ActItem['cat'], string][] = [['Leads', 'leads'], ['Reception', 'reception'], ['Clinical', 'patients'], ['Follow-up', 'followups'], ['Sessions', 'sessions'], ['Finance', 'money']];
const PRI: Record<Pri, number> = { urgent: 0, high: 1, normal: 2 };
export const actSort = (a: ActItem, b: ActItem) => (PRI[a.pri] - PRI[b.pri]) || (a.due || '').localeCompare(b.due || '');
export const TIMEPOINTS: [string, number | null][] = [['Pre-op', null], ['1 month', 30], ['3 months', 90], ['6 months', 180], ['12 months', 365], ['18 months', 540], ['24 months', 730], ['Other', null]];

/** Every open job the signed-in person should act on, computed live from the database (same rules as the prototype's Action center). */
export function useActionItems() {
  const { role, me, can, money: moneyOk, clinical, doc, ref } = useApp();
  const agent = role === 'agent'; const ownOnly = role === 'doctor' && !!me?.doctor_id;
  const T = today(), tom = addDays(T, 1);
  const L = can('leads'), R = can('reception') || can('calendar'), F = can('followups'), S = can('sessions');
  const { data: leads = [] } = useRows<any>('leads', { select: 'id,name,phone,status,source,campaign,agent_id,created_at', filters: [['created_at', 'gte', addDays(T, -60)], ...(agent ? [['agent_id', 'eq', me?.id] as any] : [])] }, L);
  const { data: calls = [] } = useRows<any>('lead_calls', { select: 'lead_id,t', filters: [['t', 'gte', addDays(T, -60)]] }, L);
  const { data: events = [] } = useRows<any>('lead_events', { select: 'lead_id,t', filters: [['t', 'gte', addDays(T, -60)]] }, L);
  const { data: cbs = [] } = useRows<any>('lead_callbacks', { filters: [['done', 'eq', false], ['t', 'lte', T + 'T23:59:59'], ...(agent ? [['agent_id', 'eq', me?.id] as any] : [])] }, L);
  const { data: appts = [] } = useRows<any>('appointments', { select: 'id,date,time,status,type,name,phone,doctor_id,patient_id,lead_id,package_id,spec', filters: [['date', 'gte', addDays(T, -400)]] }, R || clinical || S);
  const { data: pats = [] } = useRows<any>('patients', { select: 'id,name,phone,doctor_id,gender' });
  const { data: pkgs = [] } = useRows<any>('packages', { select: 'id,patient_id,service_id,type,spec,doctor_id,session_count,status,created' }, S || clinical);
  const { data: preops = [] } = useRows<any>('preop_assessments', { select: 'id,patient_id,date,signed_by' }, clinical);
  const { data: labs = [] } = useRows<any>('lab_results', { select: 'id,patient_id,date,timepoint,values' }, clinical);
  const { data: notes = [] } = useRows<any>('doctor_notes', { select: 'patient_id,ref_kind,ref_key', filters: [['ref_kind', 'eq', 'lab']] }, clinical);
  const { data: tasks = [] } = useRows<any>('tasks', { filters: [['status', 'eq', 'open'], ['due', 'lte', tom]] }, F);
  const { data: waits = [] } = useRows<any>('waitlist', { select: 'id,name,doctor_id,from_date,want_time,type,status', filters: [['status', 'eq', 'Waiting'], ['from_date', 'gte', T]] });
  const { data: accts = [] } = useRows<any>('patient_accounts', { select: 'patient_id,balance' }, moneyOk);
  const { data: pendD = [] } = useRows<any>('discounts', { filters: [['status', 'eq', 'Pending']] }, moneyOk);
  const { data: invToday = [] } = useRows<any>('invoices', { select: 'id,patient_id,date', filters: [['date', 'eq', today()]] }, moneyOk);
  const { data: pays = [] } = useRows<any>('payments', { select: 'invoice_id,patient_id,date' }, moneyOk);
  const { data: states = [] } = useRows<any>('action_state', {});
  const { data: closings = [] } = useRows<any>('day_closings', { select: 'date', filters: [['date', 'eq', T]] }, moneyOk && can('accounting'));

  const items = useMemo(() => {
    const out: ActItem[] = []; const now = Date.now();
    const mins = (t: string) => (now - Date.parse(t.length > 10 ? t : t + 'T09:00')) / 6e4;
    const ago = (t: string) => { const m = mins(t); return m < 0 ? 'in ' + fmtMin(-m) : fmtMin(m) + ' ago'; };
    const pat = (id: string) => pats.find((p: any) => p.id === id) || { name: '—', phone: '' };
    const svc = (id: string) => ref.services.find(s => s.id === id)?.name || 'Service';
    const lastTouch = (l: any) => [l.created_at, ...calls.filter((c: any) => c.lead_id === l.id).map((c: any) => c.t), ...events.filter((e: any) => e.lead_id === l.id).map((e: any) => e.t)].sort().pop();
    if (L) {
      leads.filter((l: any) => l.status === 'New').forEach((l: any) => { const w = mins(l.created_at); out.push({ id: 'ln-' + l.id, cat: 'Leads', pri: w > 15 ? 'urgent' : 'high', title: 'Call new lead', who: l.name, sub: [l.source, l.campaign].filter(Boolean).join(' · '), due: l.created_at, age: 'waiting ' + fmtMin(w), sla: w > 15 ? 'SLA 15 min missed' : '', owner: l.agent_id, btn: 'Open lead', go: `/leads/${l.id}`, phone: l.phone, wa: { kind: 'lead', id: l.id } }); });
      cbs.forEach((c: any) => { const l = leads.find((x: any) => x.id === c.lead_id); out.push({ id: 'lc-' + c.id, cat: 'Leads', pri: Date.parse(c.t) < now ? 'high' : 'normal', title: 'Scheduled call back', who: l?.name || '', sub: c.note || 'Call back', due: c.t, age: ago(c.t), owner: c.agent_id, btn: 'Open lead', go: `/leads/${c.lead_id}`, phone: l?.phone, wa: { kind: 'lead', id: c.lead_id } }); });
      leads.filter((l: any) => l.status === 'No answer' && daysBetween(l.created_at, T) <= 14).forEach((l: any) => { const cs = calls.filter((c: any) => c.lead_id === l.id); const last = cs.map((c: any) => c.t).sort().pop() || l.created_at; if (cs.length < 4 && mins(last) > 240) out.push({ id: 'lr-' + l.id, cat: 'Leads', pri: 'normal', title: 'Retry no-answer lead · attempt ' + (cs.length + 1), who: l.name, sub: (l.source || '') + ' · last try ' + ago(last), due: last, age: ago(last), owner: l.agent_id, btn: 'Open lead', go: `/leads/${l.id}`, phone: l.phone, wa: { kind: 'lead', id: l.id } }); });
      leads.filter((l: any) => ['Thinking', 'Interested', 'Contacted'].includes(l.status) && daysBetween(l.created_at, T) <= 30).forEach((l: any) => { const last = lastTouch(l); const d = daysBetween(last, T); if (d >= 3) out.push({ id: 'lf-' + l.id, cat: 'Leads', pri: 'normal', title: 'Follow up undecided lead', who: l.name, sub: `${l.status} · no contact for ${d} days`, due: last, age: ago(last), owner: l.agent_id, btn: 'Open lead', go: `/leads/${l.id}`, phone: l.phone, wa: { kind: 'lead', id: l.id } }); });
    }
    if (R) {
      const nm = nowMin();
      appts.filter((a: any) => a.date === T && ['Booked', 'Confirmed'].includes(a.status)).forEach((a: any) => { const late = toMin(a.time) < nm; out.push({ id: 'ra-' + a.id, cat: 'Reception', pri: late ? 'high' : 'normal', title: late ? 'Late arrival' : 'Expected today', who: a.name, sub: `${hm(a.time)} · ${doc(a.doctor_id).name} · ${a.type}`, due: T + 'T' + a.time, age: late ? 'late ' + fmtMin(nm - toMin(a.time)) : 'at ' + hm(a.time), btn: 'Check in', go: '/reception', act: 'checkin', ref: a.id, phone: a.phone, wa: a.patient_id ? { kind: 'patient', id: a.patient_id } : a.lead_id ? { kind: 'lead', id: a.lead_id } : undefined }); });
      waits.filter((w: any) => slotFree(w, appts)).forEach((w: any) => out.push({ id: 'wf-' + w.id, cat: 'Reception', pri: 'urgent', title: 'Slot freed for waiting patient', who: w.name, sub: `${w.type} · ${fdate(w.from_date)} at ${w.want_time} with ${doc(w.doctor_id).name}`, due: w.from_date + 'T' + w.want_time, age: w.from_date === T ? 'today' : fdate(w.from_date), btn: 'Book', go: w.type === 'Session' ? '/sessions?tab=wait' : '/appointments?tab=wait' }));
      appts.filter((a: any) => a.date === T && a.status === 'Arrived').forEach((a: any) => out.push({ id: 'rw-' + a.id, cat: 'Reception', pri: 'high', title: 'Waiting in clinic', who: a.name, sub: `Arrived for ${hm(a.time)} with ${doc(a.doctor_id).name}`, due: T + 'T' + a.time, age: 'since ' + hm(a.time), btn: 'Send in', go: '/reception', act: 'sendin', ref: a.id }));
      appts.filter((a: any) => a.date === tom && a.status === 'Booked').forEach((a: any) => out.push({ id: 'rc-' + a.id, cat: 'Reception', pri: 'normal', title: "Confirm tomorrow's appointment", who: a.name, sub: `${hm(a.time)} · ${doc(a.doctor_id).name} · send reminder`, due: tom + 'T' + a.time, age: 'tomorrow ' + hm(a.time), btn: 'Send reminder', go: '/appointments', act: 'confirm', ref: a.id, phone: a.phone, wa: a.patient_id ? { kind: 'patient', id: a.patient_id } : a.lead_id ? { kind: 'lead', id: a.lead_id } : undefined }));
      appts.filter((a: any) => a.status === 'No-show' && a.date <= T && daysBetween(a.date, T) <= 7 && !appts.some((b: any) => b.id !== a.id && ((b.patient_id && b.patient_id === a.patient_id) || (b.lead_id && b.lead_id === a.lead_id)) && b.date > a.date)).forEach((a: any) => out.push({ id: 'rn-' + a.id, cat: 'Reception', pri: 'normal', title: 'Rebook no-show', who: a.name, sub: `Missed ${a.type} on ${fdate(a.date)}`, due: a.date, age: daysBetween(a.date, T) + ' d ago', btn: 'Rebook', go: a.patient_id ? `/patients/${a.patient_id}?tab=appts` : a.lead_id ? `/leads/${a.lead_id}` : '/appointments', phone: a.phone }));
    }
    const pkgStats = (ps: any) => { const ap = appts.filter((a: any) => a.package_id === ps.id); const done = ap.filter((a: any) => a.status === 'Done').length; const booked = ap.filter((a: any) => ['Booked', 'Confirmed', 'Arrived', 'With doctor'].includes(a.status)).length; return { done, booked, left: ps.status === 'Cancelled' ? 0 : Math.max(0, (ps.session_count || 1) - done - booked), next: ap.some((a: any) => ['Booked', 'Confirmed'].includes(a.status)) }; };
    const patOp = (pid: string) => { const s = pkgs.filter((x: any) => x.patient_id === pid && x.type === 'Surgery').map((x: any) => ({ x, a: appts.find((a: any) => a.package_id === x.id && a.status === 'Done') })).filter((o: any) => o.a).sort((a: any, b: any) => b.a.date.localeCompare(a.a.date))[0]; return s ? { name: svc(s.x.service_id), date: s.a.date as string } : null; };
    if (clinical) {
      pats.filter((p: any) => !ownOnly || p.doctor_id === me?.doctor_id).forEach((p: any) => {
        const surg = pkgs.find((x: any) => x.patient_id === p.id && x.type === 'Surgery' && pkgStats(x).booked);
        const pre = preops.filter((e: any) => e.patient_id === p.id);
        if (surg && !pre.length) out.push({ id: 'cp-' + p.id, cat: 'Clinical', pri: 'urgent', title: 'Pre-op assessment missing', who: p.name, sub: svc(surg.service_id) + ' booked', due: T, age: 'before surgery', owner: 'd:' + p.doctor_id, btn: 'Open', go: `/patients/${p.id}?tab=comments` });
        pre.filter((e: any) => !e.signed_by).forEach((e: any) => out.push({ id: 'cs-' + e.id, cat: 'Clinical', pri: 'high', title: 'Sign pre-op assessment', who: p.name, sub: 'Filled ' + fdate(e.date), due: e.date, age: ago(e.date), owner: 'd:' + p.doctor_id, btn: 'Review', go: `/patients/${p.id}?tab=comments` }));
        const op = patOp(p.id); const pl = labs.filter((r: any) => r.patient_id === p.id);
        if (op) { const done = new Set(pl.map((r: any) => r.timepoint)); const tp = TIMEPOINTS.find(([n, d]) => d != null && !done.has(n)); if (tp) { const due = addDays(op.date, tp[1]!); if (due < T && daysBetween(due, T) <= 120) out.push({ id: 'cl-' + p.id + tp[0], cat: 'Clinical', pri: daysBetween(due, T) > 14 ? 'high' : 'normal', title: tp[0] + ' labs overdue', who: p.name, sub: 'Were due ' + fdate(due), due, age: daysBetween(due, T) + ' d late', owner: 'd:' + p.doctor_id, btn: 'Open labs', go: `/patients/${p.id}?tab=results`, wa: { kind: 'patient', id: p.id } }); } }
        const lr = [...pl].sort((a: any, b: any) => b.date.localeCompare(a.date))[0];
        if (lr) { const bad = Object.entries(lr.values || {}).filter(([k, v]: any) => { const t = ref.labTests.find(x => x.id === k); if (!t || v === '' || v == null) return false; const f = (p.gender === 'Female'); const lo = f && t.lo_f != null ? t.lo_f : t.lo, hi = f && t.hi_f != null ? t.hi_f : t.hi; return (lo != null && +v < lo) || (hi != null && +v > hi); }).filter(([k]) => !notes.some((n: any) => n.patient_id === p.id && n.ref_key === lr.id + ':' + k)); if (bad.length) out.push({ id: 'cb-' + lr.id, cat: 'Clinical', pri: 'urgent', title: 'Abnormal labs need a plan', who: p.name, sub: bad.map(([k, v]: any) => (ref.labTests.find(x => x.id === k)?.name || k) + ' ' + v).join(', '), due: lr.date, age: ago(lr.date), owner: 'd:' + p.doctor_id, btn: 'Review', go: `/patients/${p.id}?tab=results` }); }
        if (op) { const last = appts.filter((a: any) => a.patient_id === p.id && a.status === 'Done').map((a: any) => a.date).sort().pop() || op.date; const next = appts.some((a: any) => a.patient_id === p.id && a.date >= T && ['Booked', 'Confirmed'].includes(a.status)); if (!next && daysBetween(last, T) > 45) out.push({ id: 'cd-' + p.id, cat: 'Clinical', pri: 'normal', title: 'Post-op patient without a visit', who: p.name, sub: `Last seen ${fdate(last)} · no visit booked`, due: last, age: daysBetween(last, T) + ' d', btn: 'Book', go: `/patients/${p.id}?tab=appts`, wa: { kind: 'patient', id: p.id } }); }
      });
    }
    if (F) tasks.filter((t: any) => !ownOnly || pat(t.patient_id).doctor_id === me?.doctor_id).forEach((t: any) => { const P = pat(t.patient_id); out.push({ id: 'ft-' + t.id, cat: 'Follow-up', pri: t.due < T ? (daysBetween(t.due, T) > 3 ? 'urgent' : 'high') : 'normal', title: t.type, who: P.name, sub: t.note || '', due: t.due, age: t.due < T ? daysBetween(t.due, T) + ' d late' : t.due === T ? 'due today' : 'due tomorrow', owner: t.owner_id, btn: 'Mark done', go: `/patients/${t.patient_id}?tab=appts`, act: 'taskdone', ref: t.id, phone: P.phone, wa: { kind: 'patient', id: t.patient_id } }); });
    if (S) pkgs.filter((ps: any) => { const x = pkgStats(ps); return x.left > 0 && !x.next && ps.status !== 'Cancelled' && daysBetween(ps.created || T, T) <= 180; }).forEach((ps: any) => { const x = pkgStats(ps); out.push({ id: 'ss-' + ps.id, cat: 'Sessions', pri: ps.type === 'Surgery' ? 'high' : 'normal', title: 'Book next ' + (ps.type === 'Surgery' ? 'surgery' : 'session'), who: pat(ps.patient_id).name, sub: `${svc(ps.service_id)} · ${x.left} left of ${ps.session_count || 1}`, due: ps.created || T, age: 'paid, not booked', btn: 'Book', go: `/patients/${ps.patient_id}?tab=treatment`, wa: { kind: 'patient', id: ps.patient_id } }); });
    if (moneyOk) {
      if (role === 'admin' || role === 'subadmin') pendD.forEach((d: any) => out.push({ id: 'md-' + d.id, cat: 'Finance', pri: 'urgent', title: 'Approve discount', who: pat(d.patient_id).name, sub: `${money(d.amount)}${d.reason ? ' · ' + d.reason : ''}`, due: d.date, age: ago(d.date), btn: 'Review', go: '/payments?tab=disc' }));
      accts.filter((a: any) => +a.balance > 0.5).forEach((a: any) => {
        if (invToday.some((i: any) => i.patient_id === a.patient_id)) { out.push({ id: 'mu-' + a.patient_id, cat: 'Finance', pri: 'high', title: 'Collect payment', who: pat(a.patient_id).name, sub: `${money(a.balance)} on the account`, due: T, age: 'today', btn: 'Collect', go: `/patients/${a.patient_id}?tab=billing` }); return; }
        const last = pays.filter((p: any) => p.patient_id === a.patient_id).map((p: any) => p.date).sort().pop(); const d = last ? daysBetween(last, T) : 999;
        if (d >= 30) out.push({ id: 'mi-' + a.patient_id, cat: 'Finance', pri: d > 60 ? 'high' : 'normal', title: 'Balance not paid', who: pat(a.patient_id).name, sub: `${money(a.balance)} owed${last ? ' · last payment ' + fdate(last) : ''}`, due: last || T, age: last ? d + ' d since payment' : 'no payment yet', btn: 'Collect', go: `/patients/${a.patient_id}?tab=billing` });
      });
      if (can('accounting') && !closings.length) { const h = new Date().getHours(); out.push({ id: 'mc-' + T, cat: 'Finance', pri: h >= 17 ? 'urgent' : 'normal', title: "Close today's cash drawer", who: '', sub: 'Count cash and close the day', due: T + 'T18:00', age: h >= 17 ? 'overdue' : 'at 18:00', btn: 'Close day', go: '/accounting?tab=closing' }); }
    }
    const nowIso = new Date().toISOString();
    out.forEach(x => { const st = states.find((z: any) => z.id === x.id); if (!st) return; if (st.assigned_to) x.owner = st.assigned_to; if (st.done_at) x.done = { t: st.done_at, by: st.done_by || '' }; if (st.snooze_until && st.snooze_until > nowIso) x.snoozed = st.snooze_until; });
    return out.sort(actSort);
  }, [states, leads, calls, events, cbs, appts, pats, pkgs, preops, labs, notes, tasks, waits, accts, pendD, invToday, pays, closings, L, R, F, S, clinical, moneyOk, role, me, ref, doc, ownOnly, T, tom]);
  return items;
}
export const actMine = (x: ActItem, me: { id: string; doctor_id?: string | null } | null) => { if (x.owner && x.owner.startsWith('d:')) return !me?.doctor_id || me.doctor_id === x.owner.slice(2); return !x.owner || x.owner === me?.id; };
export const isSurgAppt = (a: any) => qKind(a) === 'surgery';

export const openOnly = (a: ActItem[]) => a.filter(x => !x.done && !x.snoozed);
