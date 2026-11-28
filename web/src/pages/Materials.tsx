import { useState } from 'react';
import { useApp } from '../lib/app';
import { insert, newId, update, useInvalidate, useRows } from '../lib/db';
import { fdateY, today } from '../lib/format';
import { Field, Icon, Modal, Tabs } from '../components/ui';

export default function Materials() {
  const { reloadRef, toast, log } = useApp(); const inv = useInvalidate();
  const [tab, setTab] = useState<'stock' | 'use'>('stock'); const [m, setM] = useState<any>(null);
  const { data: mats = [] } = useRows<any>('materials', { order: [['name']] });
  const { data: use = [] } = useRows<any>('material_use', { order: [['date', false]], limit: 200 });
  const save = async () => { try { const row = { name: m.name, unit: m.unit, stock: +m.stock, min_stock: +m.min_stock }; if (m.id) await update('materials', m.id, row); else await insert('materials', { id: newId('M'), ...row }); inv('materials'); await reloadRef(); toast('Saved'); setM(null); } catch (e: any) { toast(e.message, 'err'); } };
  const useIt = async () => { const it = mats.find(x => x.id === m.material_id); if (!it || !(+m.qty > 0)) return toast('Choose the item and quantity', 'err'); try { await insert('material_use', { id: newId('MU'), material_id: it.id, qty: +m.qty, date: today(), appointment_id: null }); await update('materials', it.id, { stock: +it.stock - +m.qty }); log('Used material', `${it.name} × ${m.qty}`); inv('materials', 'material_use'); toast('Recorded'); setM(null); } catch (e: any) { toast(e.message, 'err'); } };
  const nm = (id: string) => mats.find(x => x.id === id)?.name || id;
  return <div>
    <div className="rs-top"><Tabs value={tab} onChange={setTab} tabs={[['stock', 'Stock', mats.length], ['use', 'Used', use.length]]} /><div className="row" style={{ gap: 8 }}><button className="btn" onClick={() => setM({ k: 'use', material_id: mats[0]?.id, qty: 1 })}>Record use</button><button className="btn pri" onClick={() => setM({ k: 'item', unit: 'pcs', stock: 0, min_stock: 0 })}><Icon n="plus" />Add item</button></div></div>
    {tab === 'stock' && <div className="card flush"><table className="tbl-clean"><thead><tr><th>Item</th><th className="num">In stock</th><th className="num">Minimum</th><th /></tr></thead><tbody>{mats.map(x => <tr key={x.id}><td><b>{x.name}</b></td><td className="num"><b className={+x.stock <= +x.min_stock ? 'db' : ''}>{x.stock}</b> <span className="muted small">{x.unit}</span></td><td className="num">{x.min_stock}</td><td style={{ textAlign: 'right' }}><button className="btn sm" onClick={() => setM({ k: 'item', ...x })}>Edit</button></td></tr>)}</tbody></table></div>}
    {tab === 'use' && <div className="card flush"><table className="tbl-clean"><thead><tr><th>Date</th><th>Item</th><th className="num">Qty</th></tr></thead><tbody>{use.map(u => <tr key={u.id}><td className="small">{fdateY(u.date)}</td><td>{nm(u.material_id)}</td><td className="num">{u.qty}</td></tr>)}</tbody></table></div>}
    {m?.k === 'item' && <Modal title={m.id ? 'Edit item' : 'Add item'} onClose={() => setM(null)} footer={<><button className="btn" onClick={() => setM(null)}>Cancel</button><button className="btn pri" onClick={save}>Save</button></>}><div className="grid2"><Field label="Name"><input value={m.name || ''} onChange={e => setM({ ...m, name: e.target.value })} /></Field><Field label="Unit"><input value={m.unit} onChange={e => setM({ ...m, unit: e.target.value })} /></Field><Field label="In stock"><input type="number" value={m.stock} onChange={e => setM({ ...m, stock: e.target.value })} /></Field><Field label="Minimum"><input type="number" value={m.min_stock} onChange={e => setM({ ...m, min_stock: e.target.value })} /></Field></div></Modal>}
    {m?.k === 'use' && <Modal title="Record use" onClose={() => setM(null)} footer={<><button className="btn" onClick={() => setM(null)}>Cancel</button><button className="btn pri" onClick={useIt}>Save</button></>}><Field label="Item"><select value={m.material_id} onChange={e => setM({ ...m, material_id: e.target.value })}>{mats.map(x => <option key={x.id} value={x.id}>{x.name} ({x.stock} left)</option>)}</select></Field><Field label="Quantity"><input type="number" value={m.qty} onChange={e => setM({ ...m, qty: e.target.value })} /></Field></Modal>}
  </div>;
}
