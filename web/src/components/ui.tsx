import { useEffect, type ReactNode } from 'react';
import ICONS from '../lib/icons.json';
import { initials } from '../lib/format';

const EXTRA: Record<string, string> = {
  users: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1"/>',
  audit: '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  pill: '<path d="M10.5 20.5 3.5 13.5a5 5 0 0 1 7-7l7 7a5 5 0 0 1-7 7z"/><path d="M8.5 8.5l7 7"/>',
  chevron: '<path d="M6 9l6 6 6-6"/>', chevR: '<path d="M9 6l6 6-6 6"/>', chevL: '<path d="M15 6l-6 6 6 6"/>',
  surgeries: '<path d="M14.5 4.5l5 5L9 20H4v-5z"/><path d="M12 7l5 5"/>',
  sessions: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>',
};
const ALL: Record<string, string> = { ...(ICONS as Record<string, string>), ...EXTRA };
export function Icon({ n, s }: { n: string; s?: number }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" style={s ? { width: s, height: s } : undefined} aria-hidden="true" dangerouslySetInnerHTML={{ __html: ALL[n] || ALL.dot || '' }} />;
}
const HUES = ['blue', 'violet', 'teal', 'amber', 'green', 'red'];
export function Avatar({ name, size = 32 }: { name: string; size?: number }) {
  let h = 0; for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 997;
  return <span className={`av tone-${HUES[h % HUES.length]}`} style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}>{initials(name)}</span>;
}
const AP: Record<string, string> = { Booked: 'p-info', Confirmed: 'p-good', Arrived: 'p-acc', 'With doctor': 'p-acc', Done: '', 'No-show': 'p-bad', Cancelled: 'p-bad', Rescheduled: 'p-warn' };
export const ApptPill = ({ s }: { s: string }) => <span className={'pill ' + (AP[s] || '')}>{s}</span>;
export const Pill = ({ c, children }: { c?: string; children: ReactNode }) => <span className={'pill ' + (c || '')}>{children}</span>;

export function Modal({ title, onClose, children, footer, wide }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; document.addEventListener('keydown', k); return () => document.removeEventListener('keydown', k); }, [onClose]);
  return <div className="modalBg" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className={'modal ' + (wide ? 'wide' : '')} role="dialog" aria-modal="true" aria-label={title}>
      <div className="mh"><h2>{title}</h2><button className="iconbtn" onClick={onClose} aria-label="Close"><Icon n="x" /></button></div>
      <div className="mb">{children}</div>
      {footer && <div className="mf">{footer}</div>}
    </div></div>;
}
export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return <div className="field"><label>{label}{hint && <span className="muted"> {hint}</span>}</label>{children}</div>;
}
export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: [T, string, number?][]; value: T; onChange: (v: T) => void }) {
  return <div className="perseg rs-seg">{tabs.map(([k, n, c]) => <button key={k} className={value === k ? 'on' : ''} onClick={() => onChange(k)}>{n}{c != null && <> <span className="tcount">{c}</span></>}</button>)}</div>;
}
export function CountTabs<T extends string>({ tabs, value, onChange }: { tabs: [T, string, number, string?][]; value: T; onChange: (v: T) => void }) {
  return <div className="fu2-tabs">{tabs.map(([k, n, c, cl]) => <button key={k} className={(value === k ? 'on ' : '') + (cl || '')} onClick={() => onChange(k)}><b>{c}</b><span>{n}</span></button>)}</div>;
}
export function Empty({ icon, title, text, children }: { icon?: string; title: string; text?: string; children?: ReactNode }) {
  return <div className="card empty">{icon && <Icon n={icon} s={26} />}<h2 style={{ margin: '8px 0 2px' }}>{title}</h2>{text && <p>{text}</p>}{children}</div>;
}
export function Search({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return <div className="fu2-s"><Icon n="search" s={15} /><input type="search" value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} /></div>;
}
export function Loading() { return <div className="card empty"><p>Loading…</p></div>; }
export function Kpis({ items }: { items: { l: string; v: ReactNode; s?: ReactNode; cls?: string; onClick?: () => void }[] }) {
  return <div className="kstrip">{items.map((k, i) => <button key={i} className={'ks ' + (k.cls || '')} onClick={k.onClick} disabled={!k.onClick}><span>{k.l}</span><b>{k.v}</b>{k.s && <em>{k.s}</em>}</button>)}</div>;
}
