import { useNavigate } from 'react-router-dom';
import { useApp } from '../lib/app';
import { useRows } from '../lib/db';
import { ACTIVE } from '../lib/clinic';
import { addDays, ago, fdate, hm, nf, today } from '../lib/format';
import { Icon } from '../components/ui';

export default function Action() {
  const { role, me, can, money } = useApp(); const nav = useNavigate();
  const agent = role === 'agent';
  const { data: leads = [] } = useRows<any>('leads', { select: 'id,name,status,created_at,agent_id', filters: [['status', 'eq', 'New'], ...(agent ? [['agent_id', 'eq', me?.id] as any] : [])] }, can('leads'));
  const { data: calls = [] } = useRows<any>('lead_calls', { select: 'lead_id' }, can('leads'));
  const { data: cbs = [] } = useRows<any>('lead_callbacks', { filters: [['done', 'eq', false], ['t', 'lte', new Date().toISOString()], ...(agent ? [['agent_id', 'eq', me?.id] as any] : [])] }, can('leads'));
  const { data: tasks = [] } = useRows<any>('tasks', { filters: [['status', 'eq', 'open'], ['due', 'lt', today()]] }, can('followups'));
  const { data: tom = [] } = useRows<any>('appointments', { filters: [['date', 'eq', addDays(today(), 1)], ['status', 'eq', 'Booked']] }, can('calendar'));
  const { data: wait = [] } = useRows<any>('appointments', { filters: [['date', 'eq', today()], ['status', 'eq', 'Arrived']] }, can('reception') || can('queue'));
  const { data: disc = [] } = useRows<any>('invoices', { select: 'id,item,discount,patient_id', filters: [['discount_status', 'eq', 'Pending']] }, money);
  const { data: inst = [] } = useRows<any>('installments', { filters: [['paid_on', 'is', null], ['due', 'lt', today()]] }, money);
  const { data: appr = [] } = useRows<any>('packages', { filters: [['approval', 'eq', 'Pending']] }, ['admin', 'subadmin', 'doctor'].includes(role || ''));
  const { data: mats = [] } = useRows<any>('materials', {}, can('sessions'));
  const { data: pats = [] } = useRows<any>('patients', { select: 'id,name' });
  const pn = (id: string) => pats.find((p: any) => p.id === id)?.name || '';
  const notCalled = leads.filter((l: any) => !calls.some((c: any) => c.lead_id === l.id) && Date.now() - Date.parse(l.created_at) > 15 * 6e4);
  const low = mats.filter((m: any) => +m.stock <= +m.min_stock);
  const groups = [
    { t: 'New leads not called', n: notCalled.length, icon: 'leads', go: '/lead-ops', items: notCalled.slice(0, 6).map((l: any) => [l.name, `waiting ${ago(l.created_at)}`, `/leads/${l.id}`]) },
    { t: 'Missed callbacks', n: cbs.length, icon: 'phone', go: '/lead-ops', items: cbs.slice(0, 6).map((c: any) => [c.note || 'Callback', fdate(c.t) + ' ' + new Date(c.t).toTimeString().slice(0, 5), `/leads/${c.lead_id}`]) },
    { t: 'Follow-ups overdue', n: tasks.length, icon: 'followups', go: '/followups', items: tasks.slice(0, 6).map((t: any) => [pn(t.patient_id), `${t.type} · due ${fdate(t.due)}`, `/patients/${t.patient_id}?tab=appts`]) },
    { t: 'Waiting in clinic', n: wait.length, icon: 'reception', go: '/reception', items: wait.map((a: any) => [a.name, `${hm(a.time)} · ${a.type}`, '/reception']) },
    { t: 'Tomorrow, not confirmed', n: tom.length, icon: 'calendar', go: '/appointments', items: tom.slice(0, 6).map((a: any) => [a.name, `${hm(a.time)} · ${a.type}`, a.patient_id ? `/patients/${a.patient_id}?tab=appts` : '/appointments']) },
    { t: 'Discounts to approve', n: disc.length, icon: 'money', go: '/payments', items: disc.map((d: any) => [pn(d.patient_id), `${d.item} · ${nf(d.discount)} EGP`, '/payments']) },
    { t: 'Overdue installments', n: inst.length, icon: 'clock', go: '/payments', items: inst.slice(0, 6).map((i: any) => [i.invoice_id, `${nf(i.amount - i.paid_part)} EGP · due ${fdate(i.due)}`, '/payments']) },
    { t: 'Surgeries waiting approval', n: appr.length, icon: 'surgeries', go: '/sessions', items: appr.map((p: any) => [pn(p.patient_id), p.type, '/sessions']) },
    { t: 'Materials running low', n: low.length, icon: 'sessions', go: '/materials', items: low.map((m: any) => [m.name, `${m.stock} ${m.unit} left · minimum ${m.min_stock}`, '/materials']) },
  ].filter(g => g.n > 0);
  return <div>
    {!groups.length && <div className="card empty"><Icon n="check" s={26} /><h2 style={{ margin: '8px 0 2px' }}>All clear</h2><p>Nothing needs your attention right now.</p></div>}
    <div className="grid2" style={{ alignItems: 'start' }}>{groups.map(g => <div key={g.t} className="card flush"><div className="aps-h"><Icon n={g.icon} s={16} /><h2>{g.t}</h2><span className="tcount">{g.n}</span><div className="grow" /><button className="lnk" onClick={() => nav(g.go)}>Open →</button></div>
      {g.items.map(([a, b, link], i) => <button key={i} className="rsl-r" style={{ gridTemplateColumns: 'minmax(0,1fr) auto' }} onClick={() => nav(link)}><span className="rsl-n">{a}</span><span className="small muted">{b}</span></button>)}</div>)}</div>
    <span hidden>{ACTIVE.length}</span>
  </div>;
}
