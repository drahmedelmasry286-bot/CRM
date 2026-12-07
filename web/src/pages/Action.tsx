import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../lib/app';
import { supabase } from '../lib/supabase';
import { insert, update, useInvalidate, useRows } from '../lib/db';
import { actMine, actSort, AC_CATS, useActionItems, type ActItem } from '../lib/actions';
import { pctOf } from '../lib/dash';
import { addDays, today } from '../lib/format';
import { useUrlParam } from '../lib/urlparam';
import { chargeVisit } from '../lib/ledger';
import { Avatar, Icon } from '../components/ui';
import { KpiCard } from '../components/dcharts';
import { WaModal } from '../components/WaModal';
import { ROLE_LABEL } from '../lib/nav';

const ST = { cat: 'All', pri: '', owner: '', scope: 'mine', q: '', sort: 'pri' };
const fdt = (t: string) => new Date(t).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export default function Action() {
  const { role, me, doc, ref, toast, log } = useApp(); const nav = useNavigate(); const inv = useInvalidate();
  const all = useActionItems();
  const [A, setA] = useState({ ...ST }); const set = (p: Partial<typeof ST>) => { Object.assign(ST, p); setA({ ...ST }); };
  const [sel, setSel] = useState<string[]>([]); const [menu, setMenu] = useState(''); const [wa, setWa] = useState<ActItem | null>(null);
  useUrlParam('cat', v => set({ cat: v }));
  const teamOk = ['admin', 'subadmin', 'supervisor'].includes(role || '');
  const scope = teamOk ? A.scope : 'mine';
  const { data: pats = [] } = useRows<any>('patients', { select: 'id,name,phone' });
  const { data: leadsP = [] } = useRows<any>('leads', { select: 'id,name,phone', filters: [['created_at', 'gte', addDays(today(), -60)]] });
  useEffect(() => { if (!menu) return; const c = (e: MouseEvent) => { if (!(e.target as HTMLElement).closest('[data-menu]')) setMenu(''); }; document.addEventListener('mousedown', c); return () => document.removeEventListener('mousedown', c); }, [menu]);
  const ownerName = (o?: string | null) => !o ? 'Unassigned' : o.startsWith('d:') ? doc(o.slice(2)).name : ref.staff.find(s => s.id === o)?.name || '—';
  let open = all.filter(x => !x.done && !x.snoozed); if (scope === 'mine') open = open.filter(x => actMine(x, me));
  const counts: Record<string, number> = {}; open.forEach(x => { counts[x.cat] = (counts[x.cat] || 0) + 1; });
  const list = open.filter(x => (A.cat === 'All' || x.cat === A.cat) && (!A.pri || x.pri === A.pri) && (!A.owner || (A.owner === 'none' ? !x.owner : x.owner === A.owner)) && (!A.q || (x.title + ' ' + x.who + ' ' + x.sub).toLowerCase().includes(A.q.toLowerCase())))
    .sort(A.sort === 'old' ? (a, b) => (a.due || '').localeCompare(b.due || '') : A.sort === 'new' ? (a, b) => (b.due || '').localeCompare(a.due || '') : actSort);
  const T = today();
  const doneToday = all.filter(x => x.done && x.done.t.slice(0, 10) === T && (scope !== 'mine' || x.done.by === me?.name));
  const snoozed = all.filter(x => x.snoozed && (scope !== 'mine' || actMine(x, me)));
  const urgent = open.filter(x => x.pri === 'urgent').length, overdue = open.filter(x => /late|overdue|missed|ago/.test(x.age || '') && x.pri !== 'normal').length;
  const prog = pctOf(doneToday.length, doneToday.length + open.length);
  const owners = [...new Set(all.map(x => x.owner).filter(Boolean))] as string[];
  const assignees = ref.staff.filter(u => u.active !== false && ['agent', 'reception', 'supervisor', 'drassist', 'nurse'].includes(u.role));
  const selIds = sel.filter(id => list.some(x => x.id === id));
  const save = async (ids: string[], patch: any) => { const { error } = await supabase.from('action_state').upsert(ids.map(id => ({ id, ...patch, updated_at: new Date().toISOString() })), { onConflict: 'id' }); if (error) throw new Error(error.message); inv('action_state'); };
  async function markDone(ids: string[]) {
    try { for (const id of ids) { const x = all.find(i => i.id === id); if (x?.act === 'taskdone' && x.ref) { await update('tasks', x.ref, { status: 'done', done_at: new Date().toISOString(), outcome: 'Done' }); inv('tasks'); } }
      await save(ids, { done_at: new Date().toISOString(), done_by: me?.name, snooze_until: null }); log('Completed actions', ids.length + ' item(s)'); setSel([]); setMenu(''); toast(ids.length + ' action' + (ids.length > 1 ? 's' : '') + ' marked done');
    } catch (e: any) { toast(e.message, 'err'); }
  }
  async function snooze(ids: string[], mins: number | 'tom') { const until = mins === 'tom' ? addDays(T, 1) + 'T09:00:00' : new Date(Date.now() + mins * 6e4).toISOString(); try { await save(ids, { snooze_until: new Date(until).toISOString() }); setSel([]); setMenu(''); toast('Snoozed until ' + fdt(until)); } catch (e: any) { toast(e.message, 'err'); } }
  async function assign(ids: string[], uid: string) { try { await save(ids, { assigned_to: uid }); log('Assigned actions', ids.length + ' to ' + ownerName(uid)); setSel([]); setMenu(''); toast(`${ids.length} action${ids.length > 1 ? 's' : ''} assigned to ${ownerName(uid)}`); } catch (e: any) { toast(e.message, 'err'); } }
  async function undo(id: string) { await supabase.from('action_state').update({ done_at: null, done_by: null, snooze_until: null }).eq('id', id); inv('action_state'); }
  async function run(x: ActItem) {
    try {
      if (x.act === 'checkin' && x.ref) { await update('appointments', x.ref, { status: 'Arrived' }); { const { data: ap } = await supabase.from('appointments').select('*').eq('id', x.ref).single(); if (ap) await chargeVisit(ap, ref); } await insert('appointment_events', { appointment_id: x.ref, text: 'Checked in', by_name: me?.name }); log('Checked in', x.who); inv('appointments', 'appointment_events'); toast(x.who + ' checked in'); return; }
      if (x.act === 'sendin' && x.ref) { await update('appointments', x.ref, { status: 'With doctor' }); await insert('appointment_events', { appointment_id: x.ref, text: 'Sent in to the doctor', by_name: me?.name }); inv('appointments', 'appointment_events'); toast(x.who + ' sent in'); return; }
      if (x.act === 'confirm' && x.ref) { await update('appointments', x.ref, { status: 'Confirmed' }); await insert('appointment_events', { appointment_id: x.ref, text: 'Confirmed by WhatsApp reminder', by_name: me?.name }); await insert('wa_log', { to_name: x.who, template: 'Appointment reminder', status: 'Queued' }); log('Sent reminder', x.who); inv('appointments', 'appointment_events'); toast('Reminder sent and appointment confirmed'); return; }
      if (x.act === 'taskdone') return markDone([x.id]);
      nav(x.go);
    } catch (e: any) { toast(e.message, 'err'); }
  }
  const waPerson = (x: ActItem) => { if (!x.wa) return null; const p = (x.wa.kind === 'patient' ? pats : leadsP).find((z: any) => z.id === x.wa!.id); return p ? { name: p.name, phone: p.phone } : x.phone ? { name: x.who, phone: x.phone } : null; };
  const catIcon = (c: string) => AC_CATS.find(k => k[0] === c)?.[1] || 'flag';
  const row = (x: ActItem) => <div key={x.id} className={'ai ' + (selIds.includes(x.id) ? 'sel' : '')}>
    <input type="checkbox" aria-label="Select" checked={selIds.includes(x.id)} onChange={e => setSel(e.target.checked ? [...sel, x.id] : sel.filter(i => i !== x.id))} /><i className={'pr ' + x.pri} />
    <span className="aic"><Icon n={catIcon(x.cat)} s={16} /></span>
    <div className="ab" onClick={() => nav(x.go)}><div className="at"><b>{x.title}</b>{x.who && <span className="awho">{x.who}</span>}{x.sla && <span className="pill p-bad">{x.sla}</span>}</div><div className="small muted ell">{x.sub}</div></div>
    <span className={'age ' + x.pri}>{x.age}</span>
    <span className="aown" title="Owner">{x.owner ? <Avatar name={ownerName(x.owner)} size={26} /> : <span className="av un">?</span>}<em>{ownerName(x.owner)}</em></span>
    <div className="aq">{x.phone && <a className="iconbtn sm" href={`tel:${x.phone}`} title={'Call ' + x.phone} aria-label="Call"><Icon n="phone" s={15} /></a>}{x.wa && <button className="iconbtn sm" onClick={() => setWa(x)} title="WhatsApp" aria-label="WhatsApp"><Icon n="whatsapp" s={15} /></button>}
      <div style={{ position: 'relative' }} data-menu><button className="iconbtn sm" onClick={() => setMenu(menu === x.id ? '' : x.id)} aria-label="More"><Icon n="more" s={15} /></button>
        {menu === x.id && <div className="menuPop" style={{ minWidth: 200, right: 0 }}><button className="mi" onClick={() => markDone([x.id])}><Icon n="check" s={14} /> Mark done</button><button className="mi" onClick={() => snooze([x.id], 60)}><Icon n="clock" s={14} /> Snooze 1 hour</button><button className="mi" onClick={() => snooze([x.id], 'tom')}><Icon n="clock" s={14} /> Snooze until tomorrow</button>
          {teamOk && <><div className="mi muted small" style={{ cursor: 'default' }}>Assign to</div>{assignees.map(u => <button key={u.id} className="mi" onClick={() => assign([x.id], u.id)}>{u.name} <span className="muted small">{ROLE_LABEL[u.role]}</span></button>)}</>}</div>}</div>
      <button className={'btn sm ' + (x.pri === 'urgent' ? 'pri' : '')} onClick={() => run(x)}>{x.btn}</button></div></div>;
  const grp: [string, ActItem['pri']][] = [['Urgent', 'urgent'], ['High priority', 'high'], ['To do', 'normal']];
  const wp = wa ? waPerson(wa) : null;
  return <div>
    <div className="kgrid k5">
      <KpiCard l="Open actions" v={open.length} s={scope === 'mine' ? 'assigned to you' : 'whole team'} ic="action" />
      <KpiCard l="Urgent" v={urgent} s="do these first" ic="flag" onClick={() => set({ pri: 'urgent' })} />
      <KpiCard l="Late / overdue" v={overdue} s="past their time" ic="clock" onClick={() => set({ sort: 'old' })} />
      <KpiCard l="Done today" v={doneToday.length} s={snoozed.length + ' snoozed'} ic="check" />
      <div className="card kp progc"><div className="kph"><span>Today's progress</span></div><div className="ring" style={{ ['--p' as any]: prog }}><b>{prog}%</b></div><div className="small muted">{doneToday.length} done · {open.length} left</div></div>
    </div>
    <div className="card actbar">
      {teamOk && <div className="seg"><button className={scope === 'mine' ? 'on' : ''} onClick={() => set({ scope: 'mine' })}>My actions</button><button className={scope === 'team' ? 'on' : ''} onClick={() => set({ scope: 'team' })}>Whole team</button></div>}
      <div className="chipsel"><button className={A.cat === 'All' ? 'on' : ''} onClick={() => set({ cat: 'All' })}>All <b>{open.length}</b></button>{AC_CATS.filter(c => counts[c[0]] || A.cat === c[0]).map(([c, i]) => <button key={c} className={A.cat === c ? 'on' : ''} onClick={() => set({ cat: c })}><Icon n={i} s={14} />{c} <b>{counts[c] || 0}</b></button>)}</div>
      <div className="grow" />
      <div className="sfield" style={{ width: 230 }}><Icon n="search" s={16} /><input type="search" placeholder="Search name or task" value={A.q} onChange={e => set({ q: e.target.value })} aria-label="Search actions" /></div>
      <select value={A.pri} onChange={e => set({ pri: e.target.value })} aria-label="Priority" style={{ width: 'auto' }}><option value="">Any priority</option>{['urgent', 'high', 'normal'].map(p => <option key={p} value={p}>{p[0].toUpperCase() + p.slice(1)}</option>)}</select>
      {scope === 'team' && <select value={A.owner} onChange={e => set({ owner: e.target.value })} aria-label="Owner" style={{ width: 'auto' }}><option value="">Anyone</option><option value="none">Unassigned</option>{owners.map(o => <option key={o} value={o}>{ownerName(o)}</option>)}</select>}
      <select value={A.sort} onChange={e => set({ sort: e.target.value })} aria-label="Sort" style={{ width: 'auto' }}><option value="pri">Sort: priority</option><option value="old">Sort: oldest first</option><option value="new">Sort: newest first</option></select>
    </div>
    {selIds.length > 0 && <div className="bulk"><b>{selIds.length} selected</b><button className="btn sm" onClick={() => markDone(selIds)}><Icon n="check" />Mark done</button><button className="btn sm" onClick={() => snooze(selIds, 'tom')}><Icon n="clock" />Snooze until tomorrow</button>
      {teamOk && <select value="" onChange={e => e.target.value && assign(selIds, e.target.value)} style={{ width: 'auto' }} aria-label="Assign selected"><option value="">Assign to…</option>{assignees.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select>}<button className="lnk" onClick={() => setSel([])}>Clear</button></div>}
    {list.length ? grp.map(([n, k]) => { const g = list.filter(x => x.pri === k); return g.length ? <div key={k} className="agrp"><div className="agh"><i className={'pr ' + k} />{n}<span>{g.length}</span><button className="lnk" style={{ marginLeft: 'auto' }} onClick={() => setSel([...new Set([...sel, ...g.map(x => x.id)])])}>Select all</button></div><div className="card flush">{g.map(row)}</div></div> : null; })
      : <div className="card empty"><Icon n="check" s={30} /><h2 style={{ marginTop: 8 }}>Nothing left here</h2><p>{open.length ? 'No actions match these filters.' : 'All caught up. New items appear automatically when leads arrive, patients check in or tasks fall due.'}</p></div>}
    {(doneToday.length > 0 || snoozed.length > 0) && <details className="card adone"><summary>Done today ({doneToday.length}) · Snoozed ({snoozed.length})</summary>
      {doneToday.map(x => <div key={x.id} className="ai done"><i className={'pr ' + x.pri} /><span className="aic"><Icon n="check" s={16} /></span><div className="ab"><div className="at"><b>{x.title}</b><span className="awho">{x.who}</span></div><div className="small muted">Done {new Date(x.done!.t).toTimeString().slice(0, 5)} by {x.done!.by}</div></div><button className="btn sm ghost" onClick={() => undo(x.id)}>Undo</button></div>)}
      {snoozed.map(x => <div key={x.id} className="ai done"><i className={'pr ' + x.pri} /><span className="aic"><Icon n="clock" s={16} /></span><div className="ab"><div className="at"><b>{x.title}</b><span className="awho">{x.who}</span></div><div className="small muted">Snoozed until {fdt(x.snoozed!)}</div></div><button className="btn sm ghost" onClick={() => undo(x.id)}>Wake now</button></div>)}
    </details>}
    {wa && wp && <WaModal name={wp.name} phone={wp.phone} onClose={() => setWa(null)} />}
  </div>;
}
