import { useRows } from '../lib/db';
export default function Audit() {
  const { data = [] } = useRows<any>('audit_log', { order: [['t', false]], limit: 300 });
  return <div className="card flush"><div className="tablewrap"><table className="tbl-clean"><thead><tr><th>When</th><th>Who</th><th>Action</th><th>On</th></tr></thead><tbody>
    {data.map(a => <tr key={a.id}><td className="small">{new Date(a.t).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</td><td>{a.user_name}</td><td><b>{a.action}</b></td><td className="small">{a.target}</td></tr>)}
    {!data.length && <tr><td colSpan={4}><div className="empty">Nothing logged yet</div></td></tr>}</tbody></table></div></div>;
}
