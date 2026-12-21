// The patient's route through the clinic on one visit: e.g. Labs -> InBody -> Doctor.
// Each station (lab doctor, doctor's assistant, doctor) marks the patient In and Done,
// so reception always knows where the patient is.
import { supabase } from './supabase';
import { fetchRows, insert, insertMany, newId } from './db';
import type { Appointment } from './types';
import { kindOf, VISITS } from './visits';

export type Station = 'lab' | 'inbody' | 'assistant' | 'nutrition' | 'nurse' | 'doctor';
export const ORDER: Station[] = ['lab', 'inbody', 'assistant', 'nutrition', 'nurse', 'doctor'];
export const ST_INFO: Record<Station, { label: string; who: string; icon: string }> = {
  lab: { label: 'Labs', who: 'Lab doctor', icon: 'drop' },
  inbody: { label: 'InBody', who: 'InBody', icon: 'scale' },
  assistant: { label: 'Assistant', who: "Doctor's assistant", icon: 'note' },
  nutrition: { label: 'Nutrition', who: 'Nutritionist', icon: 'pill' },
  nurse: { label: 'Nurse', who: 'Nurse', icon: 'pill' },
  doctor: { label: 'Dr. Ahmed', who: 'Doctor', icon: 'patients' },
};
export interface Step { id: string; appointment_id: string; patient_id: string | null; date: string; station: Station; seq: number; status: 'Waiting' | 'In' | 'Done' | 'Skipped'; note: string | null; by_name: string | null; started_at: string | null; done_at: string | null; created_at?: string }

/** Station roles: which station a staff role works at by default. */
export const roleStation = (role?: string | null): Station => role === 'lab' ? 'lab' : role === 'drassist' ? 'assistant' : role === 'nutrition' ? 'nutrition' : role === 'nurse' || role === 'nurseassist' ? 'inbody' : 'doctor';

export const stepsOf = (all: Step[], apptId: string) => all.filter(s => s.appointment_id === apptId).sort((a, b) => a.seq - b.seq);
const open = (s: Step) => s.status === 'Waiting' || s.status === 'In';

/** Where the patient is right now, from their steps. */
export function whereIs(steps: Step[]): { step: Step | null; text: string; cls: string } {
  const cur = steps.find(open);
  if (!steps.length) return { step: null, text: '', cls: '' };
  if (!cur) return { step: null, text: 'All stations done', cls: 'done' };
  const L = ST_INFO[cur.station].label;
  return cur.status === 'In' ? { step: cur, text: `In ${L}`, cls: 'in' } : { step: cur, text: `Waiting for ${L}`, cls: 'wait' };
}
/** A step is ready for its station when all the steps before it are finished. */
export const isReady = (steps: Step[], s: Step) => steps.filter(x => x.seq < s.seq).every(x => !open(x));

/** Default route at check-in by visit type. */
export const defaultRoute = (a: Appointment): Station[] => { const k = kindOf(a); return k ? [...VISITS[k].route] : a.type === 'Surgery' ? [] : ['doctor']; };

export async function startRoute(a: Appointment, stations: Station[], by?: string | null) {
  const list = ORDER.filter(s => stations.includes(s));
  try {
    const { data: ex } = await supabase.from('visit_steps').select('id').eq('appointment_id', a.id);
    if (ex && ex.length) return;
    await insertMany('visit_steps', list.map((st, i) => ({ id: newId('VS'), appointment_id: a.id, patient_id: a.patient_id, date: a.date, station: st, seq: i + 1, status: 'Waiting', by_name: by || null })));
  } catch { /* table not created yet: the visit still works without the route */ }
}

/** Move one station of an appointment to In / Done / Skipped. Creates the step if the route had none. */
export async function stepTo(a: Appointment, station: Station, status: Step['status'], by?: string | null, note?: string) {
  try {
    const rows = await fetchRows<Step>('visit_steps', { filters: [['appointment_id', 'eq', a.id]] });
    const s = rows.find(r => r.station === station); const now = new Date().toISOString();
    const patch: any = { status, by_name: by || null, ...(status === 'In' ? { started_at: now } : {}), ...(status === 'Done' || status === 'Skipped' ? { done_at: now } : {}), ...(note != null ? { note } : {}) };
    if (s) { const { error } = await supabase.from('visit_steps').update(patch).eq('id', s.id); if (error) throw error; }
    else if (rows.length || station === 'doctor') await insert('visit_steps', { id: newId('VS'), appointment_id: a.id, patient_id: a.patient_id, date: a.date, station, seq: Math.max(0, ...rows.map(r => r.seq)) + 1, ...patch });
    // the doctor finishing closes any station still left open before him
    if (station === 'doctor' && status === 'Done') { const left = rows.filter(r => r.station !== 'doctor' && open(r)); for (const r of left) await supabase.from('visit_steps').update({ status: 'Skipped', done_at: now }).eq('id', r.id); }
  } catch { /* ignore if the table isn't there yet */ }
}

export const minsBetween = (a?: string | null, b?: string | null) => a ? Math.max(0, Math.round(((b ? Date.parse(b) : Date.now()) - Date.parse(a)) / 6e4)) : 0;
export const dur = (m: number) => m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60 ? (m % 60) + ' min' : ''}`.trim();

/** One room at a time: reception sends the patient to the next station. Any station still waiting is dropped. */
export async function sendTo(a: Appointment, station: Station, by?: string | null) {
  const rows = await fetchRows<Step>('visit_steps', { filters: [['appointment_id', 'eq', a.id]] });
  for (const r of rows.filter(r => r.status === 'Waiting' && r.station !== station)) await supabase.from('visit_steps').update({ status: 'Skipped', done_at: new Date().toISOString() }).eq('id', r.id);
  if (rows.some(r => r.station === station && r.status === 'Waiting')) return;
  await insert('visit_steps', { id: newId('VS'), appointment_id: a.id, patient_id: a.patient_id, date: a.date, station, seq: Math.max(0, ...rows.map(r => r.seq)) + 1, status: 'Waiting', by_name: by || null });
}
/** The station the patient should go to next, from the visit's usual route and what is already done. */
export function nextStation(a: Appointment, steps: Step[], labsOutside = false): Station | null {
  const done = new Set(steps.filter(s => s.status === 'Done' || (s.status === 'Skipped' && s.started_at)).map(s => s.station));
  return defaultRoute(a).filter(s => !(s === 'lab' && labsOutside)).find(s => !done.has(s)) || null;
}
