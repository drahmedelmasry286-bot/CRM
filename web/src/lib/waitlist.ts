// A waiting patient can ask for one exact time that is booked. The slot is "free again" when nothing active sits there any more.
import { toMin } from './format';
import { today } from './format';
const DEAD = ['Cancelled', 'Rescheduled', 'No-show'];
export const wantsExact = (w: any) => !!(w.want_time && w.from_date);
export const passed = (w: any) => wantsExact(w) && w.from_date < today();
export function slotFree(w: any, appts: any[]) {
  if (!wantsExact(w) || passed(w)) return false;
  const m = toMin(w.want_time);
  return !appts.some(a => a.doctor_id === w.doctor_id && a.date === w.from_date && !DEAD.includes(a.status) && Math.abs(toMin(a.time) - m) < 15);
}
