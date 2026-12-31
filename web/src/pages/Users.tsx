import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../lib/app';
import { supabase } from '../lib/supabase';
import { insert, newId, update } from '../lib/db';
import { NAV, ROLE_LABEL, type NavItem } from '../lib/nav';
import { CAPS, permDefaults, permsFor, type Perm } from '../lib/perms';
import { Field, Icon, Modal } from '../components/ui';
import type { Role, Staff } from '../lib/types';

const ROLES = Object.keys(ROLE_LABEL) as Role[];
let TAB: 'users' | 'roles' | 'matrix' = 'users';

export default function Users() {
  const { ref, reloadRef, toast, log, me } = useApp(); const nav = useNavigate();
  const [tab, setTabS] = useState(TAB); const setTab = (t: typeof TAB) => { TAB = t; setTabS(t); };
  const [edit, setEdit] = useState<Partial<Staff> | null>(null);
  const saved: Record<string, Perm> = ref.settings.role_perms || {};
  const [pr, setPr] = useState<Role>('doctor'); const [draft, setDraft] = useState<Perm>(() => permsFor('doctor', saved));
  const pickRole = (r: Role) => { setPr(r); setDraft(permsFor(r, saved)); };
  const specName = (id: string) => ref.specs.find(s => s.id === id)?.name || id;
  const save = async () => { const s = edit!; if (!s.name?.trim() || !s.email?.trim() || !s.role) return toast('Name, email and role are required', 'err');
    try { const row = { name: s.name.trim(), email: s.email.trim().toLowerCase(), phone: s.phone || null, role: s.role, doctor_id: s.doctor_id || null, active: s.active !== false, shift_from: s.shift_from || null, shift_to: s.shift_to || null, departments: s.departments || [], desk: s.role === 'reception' ? (s.desk || null) : null };
      if (s.id) await update('staff', s.id, row); else await insert('staff', { id: newId('u'), ...row });
      log(s.id ? 'Edited user' : 'Added user', row.name); await reloadRef(); toast('Saved'); setEdit(null); } catch (e: any) { toast(e.message, 'err'); } };
  const toggle = async (u: Staff) => { if (u.id === me?.id) return toast("You can't disable your own account", 'err'); try { await update('staff', u.id, { active: !u.active }); log(u.active ? 'Disabled user' : 'Enabled user', u.name); await reloadRef(); toast(u.active ? `${u.name} can no longer sign in` : `${u.name} can sign in again`); } catch (e: any) { toast(e.message, 'err'); } };
  const writePerms = async (next: Record<string, Perm>, msg: string) => { const { error } = await supabase.from('settings').upsert({ key: 'role_perms', value: next }, { onConflict: 'key' }); if (error) return toast(error.message, 'err'); await reloadRef(); toast(msg); };
  const savePerms = () => { log('Changed permissions', ROLE_LABEL[pr]); writePerms({ ...saved, [pr]: draft }, 'Permissions saved for ' + ROLE_LABEL[pr]); };
  const resetPerms = () => { const n = { ...saved }; delete n[pr]; setDraft(permDefaults(pr)); log('Reset permissions', ROLE_LABEL[pr]); writePerms(n, 'Permissions reset to default'); };
  const secs: { t: string; items: NavItem[] }[] = []; NAV.forEach(n => { if ('sec' in n) secs.push({ t: n.sec, items: [] }); else secs[secs.length - 1].items.push(n as NavItem); });
  const locked = pr === 'admin';
  return <div>
    <div className="pagehead"><div className="phic"><Icon n="users" s={22} /></div><div><h2>Users, roles & permissions</h2><p>Each person has one role. The role decides which pages they see and what they can do inside them.</p></div>
      {tab === 'users' && <button className="btn pri" onClick={() => setEdit({ role: 'reception', active: true, shift_from: '10:00', shift_to: '18:00', departments: [] })}><Icon n="plus" />Add user</button>}</div>
    <div className="tabs"><button className={tab === 'users' ? 'on' : ''} onClick={() => setTab('users')}>Users <span className="tag">{ref.staff.length}</span></button><button className={tab === 'roles' ? 'on' : ''} onClick={() => setTab('roles')}>Roles & permissions <span className="tag">{ROLES.length}</span></button><button className={tab === 'matrix' ? 'on' : ''} onClick={() => setTab('matrix')}>Overview matrix</button></div>
    {tab === 'users' && <><div className="card flush"><div className="tablewrap"><table><thead><tr><th>Name</th><th>Role</th><th>Linked doctor</th><th>Departments</th><th>Mobile</th><th>Shift</th><th>Login</th><th>Status</th><th /></tr></thead><tbody>
      {ref.staff.map(u => <tr key={u.id}><td><b>{u.name}</b><div className="small muted">{u.email}</div></td><td>{ROLE_LABEL[u.role]}{(u as any).desk ? <div className="small muted">{({ consult: 'Consultations', followup: 'Follow-ups', capsule: 'Capsule' } as any)[(u as any).desk]} team</div> : null}</td><td className="small">{u.doctor_id ? ref.doctors.find(d => d.id === u.doctor_id)?.name : <span className="muted">—</span>}</td>
        <td>{(u.departments || []).length ? u.departments!.map(d => <span key={d} className="tag" style={{ marginRight: 4 }}>{specName(d)}</span>) : <span className="muted small">All</span>}</td>
        <td className="num small">{u.phone}</td><td className="num small">{u.shift_from ? `${u.shift_from.slice(0, 5)}–${(u.shift_to || '').slice(0, 5)}` : '—'}</td>
        <td><span className={'pill ' + (u.auth_user_id ? 'p-good' : 'p-warn')}>{u.auth_user_id ? 'Linked' : 'Not signed in yet'}</span></td><td><span className={'pill ' + (u.active ? 'p-good' : '')}>{u.active ? 'Active' : 'Disabled'}</span></td>
        <td><div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}><button className="btn sm" onClick={() => setEdit(u)}>Edit</button>{u.id !== me?.id && <button className={'btn sm ' + (u.active ? 'bad' : '')} onClick={() => toggle(u)}>{u.active ? 'Disable' : 'Enable'}</button>}</div></td></tr>)}
    </tbody></table></div></div>
      <p className="small muted" style={{ marginTop: 10 }}>After you add someone, create their login in Supabase (Authentication → Users → Invite user) with the same email. Their account links to this profile the first time they sign in. Disabled users are blocked by the database immediately.</p></>}
    {tab === 'roles' && <div className="grid" style={{ gridTemplateColumns: '220px minmax(0,1fr)' }}>
      <div className="card" style={{ padding: 8 }}>{ROLES.map(k => { const p = permsFor(k, saved); return <button key={k} className={'entry ' + (k === pr ? 'on' : '')} onClick={() => pickRole(k)}><b>{ROLE_LABEL[k]}</b><div className="small muted">{ref.staff.filter(u => u.role === k).length} users · {Object.values(p.pages).filter(Boolean).length} pages</div></button>; })}</div>
      <div className="card"><div className="card-h"><div><h2>{ROLE_LABEL[pr]}</h2><p className="small muted" style={{ margin: '2px 0 0' }}>{locked ? 'The Admin role always has full access.' : 'Tick what this role can open and do. Changes apply as soon as you save.'}</p></div>
        {!locked && <div className="row"><button className="btn sm" onClick={resetPerms}>Reset to default</button><button className="btn sm pri" onClick={savePerms}>Save permissions</button></div>}</div>
        <div className="grid g2">
          <section className="fsec"><h3>Pages they can open</h3>{secs.map(sc => <div key={sc.t}><div className="small muted" style={{ margin: '8px 0 4px', textTransform: 'uppercase', letterSpacing: '.05em' }}>{sc.t}</div><div className="opts">{sc.items.map(n => <label key={n.id} className="opt"><input type="checkbox" checked={!!draft.pages[n.id]} disabled={locked} onChange={e => setDraft({ ...draft, pages: { ...draft.pages, [n.id]: e.target.checked } })} />{n.label}</label>)}</div></div>)}</section>
          <section className="fsec"><h3>What they can do and see</h3><div className="stack" style={{ gap: 6 }}>{CAPS.map(([k, l]) => <label key={k} className="check"><input type="checkbox" checked={!!draft.caps[k]} disabled={locked} onChange={e => setDraft({ ...draft, caps: { ...draft.caps, [k]: e.target.checked } })} /> {l}</label>)}</div></section>
        </div>
        <p className="small muted" style={{ margin: '12px 0 0' }}>Inside the patient file: medical forms, labs and medications need "See medical forms"; prices and invoices need "See prices"; typing in forms needs "Fill and edit medical forms". The database also protects money and medical data by role, so turning one of those on for a role the database doesn't allow will show empty data rather than leak it.</p></div></div>}
    {tab === 'matrix' && <div className="card flush"><div className="tablewrap"><table className="matrix"><thead><tr><th>Permission</th>{ROLES.map(r => <th key={r}>{ROLE_LABEL[r]}</th>)}</tr></thead><tbody>
      <tr><td colSpan={ROLES.length + 1} style={{ background: 'var(--surface-2)' }}><b>Pages</b></td></tr>
      {(NAV.filter(n => 'id' in n) as NavItem[]).map(n => <tr key={n.id}><td>{n.label}</td>{ROLES.map(r => permsFor(r, saved).pages[n.id] ? <td key={r} className="yes">✓</td> : <td key={r} className="no">—</td>)}</tr>)}
      <tr><td colSpan={ROLES.length + 1} style={{ background: 'var(--surface-2)' }}><b>Actions and data</b></td></tr>
      {CAPS.map(([k, l]) => <tr key={k}><td>{l}</td>{ROLES.map(r => permsFor(r, saved).caps[k] ? <td key={r} className="yes">✓</td> : <td key={r} className="no">—</td>)}</tr>)}</tbody></table></div></div>}
    {edit && <Modal wide title={edit.id ? 'Edit user' : 'Add user'} onClose={() => setEdit(null)} footer={<><button className="btn" onClick={() => setEdit(null)}>Cancel</button><button className="btn pri" onClick={save}>Save</button></>}>
      <div className="grid2"><Field label="Full name"><input value={edit.name || ''} onChange={e => setEdit({ ...edit, name: e.target.value })} /></Field><Field label="Work email"><input type="email" value={edit.email || ''} onChange={e => setEdit({ ...edit, email: e.target.value })} placeholder="name@clinic.example" /></Field>
        <Field label="Mobile"><input value={edit.phone || ''} onChange={e => setEdit({ ...edit, phone: e.target.value })} /></Field><Field label="Role"><select value={edit.role} onChange={e => setEdit({ ...edit, role: e.target.value as Role })}>{ROLES.map(k => <option key={k} value={k}>{ROLE_LABEL[k]}</option>)}</select></Field>
        {edit.role === 'reception' && <Field label="Reception team" hint="they see only their team's patients"><select value={(edit as any).desk || ''} onChange={e => setEdit({ ...edit, desk: e.target.value || null } as any)}><option value="">All teams (head of reception)</option><option value="consult">Consultations (الكشف)</option><option value="followup">Follow-ups (المتابعة)</option><option value="capsule">Capsule (الكبسولة)</option></select></Field>}
        <Field label="Linked doctor" hint="for doctors and their assistants"><select value={edit.doctor_id || ''} onChange={e => setEdit({ ...edit, doctor_id: e.target.value })}><option value="">None</option>{ref.doctors.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</select></Field>
        <Field label="Status"><select value={edit.active === false ? 'no' : 'yes'} onChange={e => setEdit({ ...edit, active: e.target.value === 'yes' })}><option value="yes">Active</option><option value="no">Disabled</option></select></Field>
        <Field label="Shift starts"><input type="time" value={(edit.shift_from || '').slice(0, 5)} onChange={e => setEdit({ ...edit, shift_from: e.target.value })} /></Field><Field label="Shift ends"><input type="time" value={(edit.shift_to || '').slice(0, 5)} onChange={e => setEdit({ ...edit, shift_to: e.target.value })} /></Field></div>
      <Field label="Departments" hint="none ticked = all"><div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{ref.specs.map(s => { const on = (edit.departments || []).includes(s.id); return <button key={s.id} type="button" className={'chipf ' + (on ? 'on' : '')} onClick={() => setEdit({ ...edit, departments: on ? (edit.departments || []).filter(x => x !== s.id) : [...(edit.departments || []), s.id] })}>{s.name}</button>; })}</div></Field>
    </Modal>}
    <span hidden>{String(nav)}</span>
  </div>;
}
