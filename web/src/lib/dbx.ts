export * from './db';
import { supabase } from './supabase';
export async function upsertClosing(row: any) { const { error } = await supabase.from('day_closings').upsert(row, { onConflict: 'date' }); if (error) throw new Error(error.message); }
