import { useEffect, useState } from 'react';
import { useApp } from '../lib/app';
import { fetchRows, insert } from '../lib/db';
import { Field, Icon, Modal } from './ui';

export function WaModal({ name, phone, vars = {}, onClose }: { name: string; phone: string; vars?: Record<string, string>; onClose: () => void }) {
  const { toast, log } = useApp();
  const [tpls, setTpls] = useState<any[]>([]); const [tid, setTid] = useState(''); const [text, setText] = useState('');
  useEffect(() => { fetchRows('wa_templates', { order: [['name']] }).then(t => setTpls(t.filter((x: any) => x.status !== 'Rejected'))); }, []);
  const fill = (body: string) => body.replace(/\{\{(\w+)\}\}/g, (_, k) => k === 'name' ? name.split(' ')[0] : vars[k] ?? `{{${k}}}`);
  const pick = (id: string) => { setTid(id); const t = tpls.find(x => x.id === id); setText(t ? fill(t.body || '') : ''); };
  const intl = '2' + phone.replace(/\D/g, '').replace(/^2/, '');
  const send = async () => { await insert('wa_log', { to_name: name, template: tpls.find(x => x.id === tid)?.name || 'Free text', status: 'Opened in WhatsApp' }).catch(() => {}); log('WhatsApp message', name); window.open(`https://wa.me/${intl}?text=${encodeURIComponent(text)}`, '_blank'); toast('WhatsApp opened'); onClose(); };
  return <Modal title={`WhatsApp · ${name}`} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn pri" onClick={send}><Icon n="whatsapp" />Open WhatsApp</button></>}>
    <Field label="Template"><select value={tid} onChange={e => pick(e.target.value)}><option value="">Write my own message</option>{tpls.map(t => <option key={t.id} value={t.id}>{t.title || t.name}</option>)}</select></Field>
    <Field label="Message"><textarea rows={5} value={text} onChange={e => setText(e.target.value)} placeholder="Type the message" /></Field>
    <p className="small muted">Opens WhatsApp on this device with the message ready, and records it in the patient's log. Sending automatically through the WhatsApp API comes in the next phase.</p>
  </Modal>;
}
