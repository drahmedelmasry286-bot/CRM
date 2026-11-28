import { useState } from 'react';
import { useApp } from '../lib/app';
import { insert, newId, update } from '../lib/db';
import { ROLE_LABEL } from '../lib/nav';
import { Field, Icon, Modal } from '../components/ui';
import type { Role, Staff } from '../lib/types';

export default function Users() {
  const { ref, reloadRef, toast, log } = useApp(); const [edit, setEdit] = useState<Partial<Staff> | null>(null);
  const save = async () => { const s = edit!; if (!s.name?.trim() || !s.email?.trim() || !s.role) return toast('Name, email and role are required', 'err');
    try { const row = { name: s.name.trim(), email: s.email.trim().toLowerCase(), phone: s.phone || null, role: s.role, doctor_id: s.role === 'doctor' ? s.doctor_id || null : null, active: s.active !== false };
      if (s.id) await update('staff', s.id, row); else await insert('staff', { id: newId('u'), ...row });
      log(s.id ? 'Edited user' : 'Added user', row.name); await reloadRef(); toast('Saved'); setEdit(null); } catch (e: any) { toast(e.message, 'err'); } };
  return <div>
    <div className="pagebar"><p className="muted" style={{ margin: 0, maxWidth: 640 }}>Each person signs in with their own email. After you add someone here, create their login in Supabase (Authentication → Users → Invite user) with the same email. Their account links to this profile the first time they sign in.</p><button className="btn pri" onClick={() => setEdit({ role: 'reception', active: true })}><Icon n="plus" />Add user</button></div>
    <div className="card flush"><div className="tablewrap"><table className="tbl-clean"><thead><tr><th>Name</th><th>Role</th><th>Email</th><th>Login</th><th>Status</th><th /></tr></thead><tbody>
      {ref.staff.map(s => <tr key={s.id}><td><b>{s.name}</b><div className="small muted">{s.phone}</div></td><td>{ROLE_LABEL[s.role]}{s.doctor_id && <div className="small muted">{ref.doctors.find(d => d.id === s.doctor_id)?.name}</div>}</td><td className="small">{s.email}</td><td><span className={'pill ' + (s.auth_user_id ? 'p-good' : 'p-warn')}>{s.auth_user_id ? 'Linked' : 'Not signed in yet'}</span></td><td><span className={'pill ' + (s.active ? 'p-good' : '')}>{s.active ? 'Active' : 'Disabled'}</span></td><td style={{ textAlign: 'right' }}><button className="btn sm" onClick={() => setEdit(s)}>Edit</button></td></tr>)}
    </tbody></table></div></div>
    {edit && <Modal title={edit.id ? 'Edit user' : 'Add user'} onClose={() => setEdit(null)} footer={<><button className="btn" onClick={() => setEdit(null)}>Cancel</button><button className="btn pri" onClick={save}>Save</button></>}>
      <div className="grid2"><Field label="Name"><input value={edit.name || ''} onChange={e => setEdit({ ...edit, name: e.target.value })} /></Field><Field label="Email"><input type="email" value={edit.email || ''} onChange={e => setEdit({ ...edit, email: e.target.value })} /></Field>
        <Field label="Phone"><input value={edit.phone || ''} onChange={e => setEdit({ ...edit, phone: e.target.value })} /></Field><Field label="Role"><select value={edit.role} onChange={e => setEdit({ ...edit, role: e.target.value as Role })}>{Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        {edit.role === 'doctor' && <Field label="Doctor schedule"><select value={edit.doctor_id || ''} onChange={e => setEdit({ ...edit, doctor_id: e.target.value })}><option value="">Choose…</option>{ref.doctors.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></Field>}
        <Field label="Status"><select value={edit.active === false ? 'no' : 'yes'} onChange={e => setEdit({ ...edit, active: e.target.value === 'yes' })}><option value="yes">Active</option><option value="no">Disabled</option></select></Field></div></Modal>}
  </div>;
}
