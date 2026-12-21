import { useQuery, useQueryClient, QueryClient } from '@tanstack/react-query';
import { supabase } from './supabase';

export const qc = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: false, retry: 1 } } });

export type Filter = [string, 'eq'|'neq'|'gt'|'gte'|'lt'|'lte'|'in'|'ilike'|'is'|'contains', any];
export interface Q { select?: string; filters?: Filter[]; order?: [string, boolean?][]; limit?: number; or?: string }

export async function fetchRows<T = any>(table: string, q: Q = {}): Promise<T[]> {
  let b: any = supabase.from(table).select(q.select || '*');
  for (const [c, op, v] of q.filters || []) b = op === 'in' ? b.in(c, v) : op === 'is' ? b.is(c, v) : b[op](c, v);
  if (q.or) b = b.or(q.or);
  for (const [c, asc] of q.order || []) b = b.order(c, { ascending: asc !== false });
  if (q.limit) b = b.limit(q.limit);
  const { data, error } = await b;
  if (error) throw new Error(error.message);
  return data as T[];
}
export function useRows<T = any>(table: string, q: Q = {}, enabled = true) {
  return useQuery({ queryKey: [table, q], queryFn: () => fetchRows<T>(table, q), enabled });
}
export function useInvalidate() { const c = useQueryClient(); return (...tables: string[]) => tables.forEach(t => c.invalidateQueries({ queryKey: [t] })); }

export async function insert<T = any>(table: string, row: any): Promise<T> {
  const { data, error } = await supabase.from(table).insert(row).select().single();
  if (error) throw new Error(error.message); return data as T;
}
export async function insertMany(table: string, rows: any[]) { if (!rows.length) return; const { error } = await supabase.from(table).insert(rows); if (error) throw new Error(error.message); }
export async function update(table: string, id: string | number, patch: any, col = 'id') {
  const { error } = await supabase.from(table).update(patch).eq(col, id); if (error) throw new Error(error.message);
}
export async function remove(table: string, id: string | number) { const { error } = await supabase.from(table).delete().eq('id', id); if (error) throw new Error(error.message); }
export async function audit(user: string, action: string, target: string) { await supabase.from('audit_log').insert({ user_name: user, action, target }); }
export const newId = (p: string) => p + Date.now().toString(36).slice(-5).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase();
