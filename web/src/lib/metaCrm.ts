// Meta form leads live in our own leads database (Supabase project of the Meta
// pipeline), not in this app's database. This file talks to that system's "crm"
// API. There is no second login: every request carries the clinic login of the
// person using this app (x-clinic-token), and the leads system checks it with
// this app's Supabase project (signed in + active staff member).
// Saving a status there fires the database triggers that send the lead stages to
// Meta (stage_2_reached, stage_3_interested, stage_4_booked with the amount).
// Nothing here reads or writes this app's own tables.
import { supabase } from './supabase';

const BASE = ((import.meta.env.VITE_META_CRM_URL as string) || 'https://gifudbonysggrbyqhbsz.supabase.co/functions/v1').replace(/\/$/, '');

export interface MetaLead {
  leadgen_id: string; full_name: string | null; phone: string | null; campaign_name: string | null;
  status: MetaStatus; amount: number | null; service: string | null; created_time: string | null; inserted_at: string | null;
  raw_fields: Record<string, unknown> | null; paid_at: string | null; status_updated_at: string | null;
  admin?: { ad_id?: string; ad_name?: string; adset_id?: string; adset_name?: string; campaign_id?: string; campaign_name?: string; form_id?: string; platform?: string; chat_url?: string };
}
export type MetaStatus = 'new' | 'contacted' | 'qualified' | 'converted' | 'junk' | 'archived';

export const META_STATUSES: MetaStatus[] = ['new', 'contacted', 'qualified', 'converted', 'junk'];
export const META_LABEL: Record<MetaStatus, string> = { new: 'New', contacted: 'Contacted', qualified: 'Interested', converted: 'Paid', junk: 'Junk', archived: 'Archived' };
// what Meta receives when each status is saved (shown to the agent after saving)
export const META_STAGE: Record<string, string> = { new: 'stage_1_new', contacted: 'stage_2_reached', qualified: 'stage_3_interested', converted: 'stage_4_booked' };

export class MetaAuthError extends Error {}

async function crm<T>(op: string, body: Record<string, unknown> = {}): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new MetaAuthError('Please sign in again');
  let r: Response;
  try { r = await fetch(BASE + '/crm', { method: 'POST', headers: { 'content-type': 'application/json', 'x-clinic-token': token }, body: JSON.stringify({ op, ...body }) }); }
  catch { throw new Error('Cannot reach the Meta leads system — check the internet connection'); }
  const j = await r.json().catch(() => ({ error: 'Server returned ' + r.status }));
  if (r.status === 401) throw new MetaAuthError(j.error === 'deactivated' ? 'Your account is deactivated' : 'Your login was not accepted by the Meta leads system');
  if (j.error) throw new Error(j.error);
  return j as T;
}

export const metaCounts = (from?: string, to?: string) => crm<{ counts: Partial<Record<MetaStatus, number>> }>('counts', { from, to });
export const metaList = (p: { status: MetaStatus; offset: number; q?: string; from?: string; to?: string }) =>
  crm<{ leads: MetaLead[]; has_more: boolean; searched: boolean; offset: number }>('list', p);
export const metaSave = (leadgen_id: string, status: MetaStatus, amount: number | null, service: string | null) =>
  crm<{ ok: true; synced: string[] }>('save', { leadgen_id, status, amount, service });
