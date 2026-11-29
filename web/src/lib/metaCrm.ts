// Meta form leads live in our own leads database (Supabase project of the Meta
// pipeline), not in this app's database. This file talks to that system's API:
//   crm-auth  - login with the leads-system username, password and access code
//   crm       - counts / list / save. Saving a status there fires the database
//               triggers that send the lead stages to Meta (stage_2_reached,
//               stage_3_interested, stage_4_booked with the amount).
// Nothing here reads or writes this app's own tables.

const BASE = ((import.meta.env.VITE_META_CRM_URL as string) || 'https://gifudbonysggrbyqhbsz.supabase.co/functions/v1').replace(/\/$/, '');
const TOKEN_KEY = 'meta_crm_token', USER_KEY = 'meta_crm_user', CODE_KEY = 'meta_crm_code';

export interface MetaUser { id: string; username: string; full_name: string; role: 'admin' | 'user'; active: boolean }
export interface MetaLead {
  leadgen_id: string; full_name: string | null; phone: string | null; campaign_name: string | null;
  status: MetaStatus; amount: number | null; service: string | null; created_time: string | null; inserted_at: string | null;
  raw_fields: Record<string, unknown> | null; paid_at: string | null; status_updated_at: string | null;
  admin?: { ad_id?: string; ad_name?: string; adset_id?: string; adset_name?: string; campaign_id?: string; campaign_name?: string; form_id?: string; platform?: string; chat_url?: string };
}
export type MetaStatus = 'new' | 'contacted' | 'qualified' | 'converted' | 'junk' | 'archived';

export const META_STATUSES: MetaStatus[] = ['new', 'contacted', 'qualified', 'converted', 'junk'];
export const META_LABEL: Record<MetaStatus, string> = { new: 'New', contacted: 'Contacted', qualified: 'Interested', converted: 'Paid', junk: 'Junk', archived: 'Archived' };
export const META_PILL: Record<MetaStatus, string> = { new: 'p-info', contacted: 'p-acc', qualified: 'p-warn', converted: 'p-good', junk: 'p-bad', archived: '' };
// what Meta receives when each status is saved (shown to the agent after saving)
export const META_STAGE: Record<string, string> = { new: 'stage_1_new', contacted: 'stage_2_reached', qualified: 'stage_3_interested', converted: 'stage_4_booked' };

const get = (k: string) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
const put = (k: string, v: string) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch { /* private window */ } };

export const metaSession = () => ({ token: get(TOKEN_KEY), user: (() => { try { return JSON.parse(get(USER_KEY) || 'null') as MetaUser | null; } catch { return null; } })(), code: get(CODE_KEY) });
export function metaLogout() { const t = get(TOKEN_KEY); if (t) authCall('logout', {}, t).catch(() => {}); put(TOKEN_KEY, ''); put(USER_KEY, ''); }

export class MetaAuthError extends Error {}

async function authCall(op: string, body: Record<string, unknown>, token = get(TOKEN_KEY)) {
  const r = await fetch(BASE + '/crm-auth', { method: 'POST', headers: { 'content-type': 'application/json', 'x-crm-token': token }, body: JSON.stringify({ op, ...body }) });
  const j = await r.json().catch(() => ({ error: 'Server returned ' + r.status }));
  if (r.status === 401 && op !== 'login') throw new MetaAuthError(j.error || 'login');
  if (j.error) throw new Error(j.error);
  return j;
}

export async function metaLogin(username: string, password: string, code: string) {
  const j = await authCall('login', { username: username.trim().toLowerCase(), password, code: code.trim() }, '');
  put(TOKEN_KEY, j.token); put(USER_KEY, JSON.stringify(j.user)); put(CODE_KEY, code.trim());
  return j.user as MetaUser;
}
export async function metaMe() { const j = await authCall('me', {}); put(USER_KEY, JSON.stringify(j.user)); return j.user as MetaUser; }

async function crm<T>(op: string, body: Record<string, unknown> = {}): Promise<T> {
  let r: Response;
  try { r = await fetch(BASE + '/crm', { method: 'POST', headers: { 'content-type': 'application/json', 'x-crm-token': get(TOKEN_KEY) }, body: JSON.stringify({ op, ...body }) }); }
  catch { throw new Error('Cannot reach the leads system — check the internet connection'); }
  const j = await r.json().catch(() => ({ error: 'Server returned ' + r.status }));
  if (r.status === 401) { put(TOKEN_KEY, ''); throw new MetaAuthError(j.error || 'login'); }
  if (j.error) throw new Error(j.error);
  return j as T;
}

export const metaCounts = (from?: string, to?: string) => crm<{ counts: Partial<Record<MetaStatus, number>> }>('counts', { from, to });
export const metaList = (p: { status: MetaStatus; offset: number; q?: string; from?: string; to?: string }) =>
  crm<{ leads: MetaLead[]; has_more: boolean; searched: boolean; offset: number }>('list', p);
export const metaSave = (leadgen_id: string, status: MetaStatus, amount: number | null, service: string | null) =>
  crm<{ ok: true; synced: string[] }>('save', { leadgen_id, status, amount, service });
