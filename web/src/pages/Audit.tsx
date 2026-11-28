import { useState } from 'react';
import { useRows } from '../lib/db';
import { Icon } from '../components/ui';

export default function Audit() {
  const [u, setU] = useState(''); const [q, setQ] = useState(''); const [lim, setLim] = useState(200);
  const { data = [] } = useRows<any>('audit_log', { order: [['t', false]], limit: 3000 });
  const users = [...new Set(data.map((a: any) => a.user_name).filter(Boolean))] as string[];
  const L = data.filter((a: any) => (!u || a.user_name === u) && (!q || (a.action + ' ' + a.target).toLowerCase().includes(q.toLowerCase())));
  return <div>
    <div className="pagehead"><div className="phic"><Icon n="audit" s={22} /></div><div><h2>Audit log</h2><p>Every view and change of patient data is recorded. Entries can't be edited or deleted.</p></div>
      <div className="row" style={{ gap: 8 }}><div className="sfield" style={{ width: 220 }}><Icon n="search" s={16} /><input type="search" placeholder="Search action or record" value={q} onChange={e => setQ(e.target.value)} /></div>
        <select value={u} onChange={e => setU(e.target.value)} style={{ width: 'auto' }} aria-label="User"><option value="">All users</option>{users.map(x => <option key={x}>{x}</option>)}</select></div></div>
    <div className="card flush"><div className="tablewrap"><table><thead><tr><th>Time</th><th>User</th><th>Action</th><th>Record</th></tr></thead><tbody>
      {L.slice(0, lim).map((a: any) => <tr key={a.id}><td className="small">{new Date(a.t).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</td><td>{a.user_name}</td><td>{a.action}</td><td className="small">{a.target}</td></tr>)}
      {!L.length && <tr><td colSpan={4}><div className="empty">Nothing logged yet</div></td></tr>}</tbody></table></div>
      {L.length > lim && <div style={{ textAlign: 'center', padding: 14 }}><button className="btn" onClick={() => setLim(lim + 300)}>Show more ({L.length - lim} left)</button></div>}</div>
  </div>;
}
