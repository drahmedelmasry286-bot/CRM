// Day picker used on the daily pages (reception, doctor queue): ‹ Today › and a calendar to jump to any day.
import { addDays, today } from '../lib/format';
import { Icon } from './ui';

export function DayPick({ value, onChange }: { value: string; onChange: (d: string) => void }) {
  const t = today(); const d = new Date(value + 'T00:00');
  const label = value === t ? 'Today' : value === addDays(t, 1) ? 'Tomorrow' : value === addDays(t, -1) ? 'Yesterday' : d.toLocaleDateString('en-GB', { weekday: 'long' });
  return <div className="daypick">
    <button className="iconbtn sm" aria-label="Previous day" onClick={() => onChange(addDays(value, -1))}>‹</button>
    <div className="daypick-l"><b>{label}</b><span>{d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</span></div>
    <button className="iconbtn sm" aria-label="Next day" onClick={() => onChange(addDays(value, 1))}>›</button>
    <label className="iconbtn sm daypick-cal" title="Pick a date"><Icon n="calendar" s={15} /><input type="date" value={value} onChange={e => e.target.value && onChange(e.target.value)} aria-label="Pick a date" /></label>
    {value !== t && <button className="btn sm" onClick={() => onChange(t)}>Today</button>}
  </div>;
}
