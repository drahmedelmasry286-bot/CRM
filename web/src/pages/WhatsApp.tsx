import { useState } from 'react';
import { useApp } from '../lib/app';
import { insert, newId, update, useInvalidate, useRows } from '../lib/db';
import { Field, Icon, Modal, Tabs } from '../components/ui';

export default function WhatsApp() {
  const { toast, log } = useApp(); const inv = useInvalidate();
  const [tab, setTab] = useState<'tpl' | 'log'>('tpl'); const [ed, setEd] = useState<any>(null);
  const { data: tpls = [] } = useRows<any>('wa_templates', { order: [['name']] });
  const { data: logs = [] } = useRows<any>('wa_log', { order: [['t', false]], limit: 200 });
  const save = async () => { if (!ed.name?.trim() || !ed.body?.trim()) return toast('Name and message are required', 'err'); try { const row = { name: ed.name.trim().toLowerCase().replace(/\s+/g, '_'), title: ed.title || ed.name, body: ed.body, status: ed.status || 'Approved' }; if (ed.id) await update('wa_templates', ed.id, row); else await insert('wa_templates', { id: newId('t'), ...row }); log('WhatsApp template saved', row.name); inv('wa_templates'); toast('Saved'); setEd(null); } catch (e: any) { toast(e.message, 'err'); } };
  return <div>
    <div className="rs-top"><Tabs value={tab} onChange={setTab} tabs={[['tpl', 'Templates', tpls.length], ['log', 'Sent messages', logs.length]]} />{tab === 'tpl' && <button className="btn pri" onClick={() => setEd({ status: 'Approved' })}><Icon n="plus" />New template</button>}</div>
    {tab === 'tpl' && <div className="grid2">{tpls.map(t => <div key={t.id} className="card"><div className="card-h"><h2>{t.title || t.name}</h2><span className={'pill ' + (t.status === 'Approved' ? 'p-good' : t.status === 'Rejected' ? 'p-bad' : 'p-warn')}>{t.status}</span></div><p style={{ whiteSpace: 'pre-wrap', margin: '0 0 10px' }}>{t.body}</p><div className="row between"><code className="small muted">{t.name}</code><button className="btn sm" onClick={() => setEd(t)}>Edit</button></div></div>)}</div>}
    {tab === 'log' && <div className="card flush"><table className="tbl-clean"><thead><tr><th>When</th><th>To</th><th>Template</th><th>Status</th></tr></thead><tbody>{logs.map(l => <tr key={l.id}><td className="small">{new Date(l.t).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</td><td>{l.to_name}</td><td>{l.template}</td><td className="small">{l.status}</td></tr>)}{!logs.length && <tr><td colSpan={4}><div className="empty">Nothing sent yet</div></td></tr>}</tbody></table></div>}
    {ed && <Modal title={ed.id ? 'Edit template' : 'New template'} onClose={() => setEd(null)} footer={<><button className="btn" onClick={() => setEd(null)}>Cancel</button><button className="btn pri" onClick={save}>Save</button></>}>
      <div className="grid2"><Field label="Title"><input value={ed.title || ''} onChange={e => setEd({ ...ed, title: e.target.value })} /></Field><Field label="Template name (as in Meta)"><input value={ed.name || ''} onChange={e => setEd({ ...ed, name: e.target.value })} /></Field></div>
      <Field label="Message" hint="use {{name}} for the first name"><textarea rows={5} value={ed.body || ''} onChange={e => setEd({ ...ed, body: e.target.value })} /></Field>
      <Field label="Meta status"><select value={ed.status} onChange={e => setEd({ ...ed, status: e.target.value })}>{['Approved', 'Pending', 'Rejected'].map(s => <option key={s}>{s}</option>)}</select></Field></Modal>}
  </div>;
}
