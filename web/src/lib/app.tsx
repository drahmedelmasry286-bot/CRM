import { arabicOn } from './autoAr';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { fetchRows, audit } from './db';
import type { Doctor, Room, Specialty, Service, Staff, LabTest, Role, Branch, Hospital } from './types';
import { permsFor } from './perms';

export interface Ref { doctors: Doctor[]; rooms: Room[]; specs: Specialty[]; services: Service[]; staff: Staff[]; labTests: LabTest[]; meds: any[]; methods: { name: string; enabled: boolean }[]; materials: any[]; settings: Record<string, any>; branches: Branch[]; hospitals: Hospital[] }
interface Ctx {
  session: Session | null; me: Staff | null; ready: boolean; ref: Ref; reloadRef: () => Promise<void>;
  can: (page: string) => boolean; cap: (k: string) => boolean; money: boolean; clinical: boolean; clinicalWrite: boolean; role: Role | null;
  doc: (id?: string | null) => Doctor; room: (id?: string | null) => Room | undefined; spec: (id?: string | null) => Specialty | undefined; staffName: (id?: string | null) => string;
  lang: string; setLang: (l: string) => void;
  log: (action: string, target: string) => void; toast: (msg: string, kind?: 'ok' | 'err') => void; signOut: () => Promise<void>;
}
const empty: Ref = { doctors: [], rooms: [], specs: [], services: [], staff: [], labTests: [], meds: [], methods: [], materials: [], settings: {}, branches: [], hospitals: [] };
const C = createContext<Ctx>(null as any);
export const useApp = () => useContext(C);

export function AppProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [me, setMe] = useState<Staff | null>(null);
  const [ref, setRef] = useState<Ref>(empty);
  const [ready, setReady] = useState(false);
  const [lang, setLangS] = useState(() => { try { return localStorage.getItem('lang') || 'en'; } catch { return 'en'; } });
  useEffect(() => { document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'; document.documentElement.lang = lang; arabicOn(lang === 'ar'); }, [lang]);
  const [toasts, setToasts] = useState<{ id: number; msg: string; kind: string }[]>([]);

  const reloadRef = async () => {
    const [doctors, rooms, specs, services, staff, labTests, meds, methods, materials, settingsRows] = await Promise.all([
      fetchRows<Doctor>('doctors', { order: [['name']] }), fetchRows<Room>('rooms', { order: [['name']] }), fetchRows<Specialty>('specialties'), fetchRows<Service>('services', { order: [['name']] }),
      fetchRows<Staff>('staff', { order: [['name']] }), fetchRows<LabTest>('lab_tests', { order: [['sort']] }), fetchRows('meds_catalog', { order: [['name']] }), fetchRows('payment_methods'), fetchRows('materials', { order: [['name']] }), fetchRows<{ key: string; value: any }>('settings')]);
    const [branches, hospitals] = await Promise.all([fetchRows<Branch>('branches', { order: [['sort'], ['name']] }).catch(() => [] as Branch[]), fetchRows<Hospital>('hospitals', { order: [['name']] }).catch(() => [] as Hospital[])]);
    setRef({ doctors, rooms, specs, services, staff, labTests, meds, methods, materials, settings: Object.fromEntries(settingsRows.map(s => [s.key, s.value])), branches, hospitals });
  };
  const load = async (s: Session | null) => {
    setSession(s);
    if (!s) { setMe(null); setReady(true); return; }
    let { data } = await supabase.from('staff').select('*').eq('auth_user_id', s.user.id).maybeSingle();
    if (!data) { await supabase.rpc('link_me'); ({ data } = await supabase.from('staff').select('*').eq('auth_user_id', s.user.id).maybeSingle()); }
    setMe(data as Staff | null);
    if (data) await reloadRef();
    setReady(true);
  };
  useEffect(() => {
    let uid: string | null | undefined;
    supabase.auth.getSession().then(({ data }) => { uid = data.session?.user.id ?? null; load(data.session); });
    // Never call Supabase directly inside this callback: it runs while the auth lock is held, so a query here
    // waits for itself and the whole app hangs (this happened when coming back from Print or another tab).
    // Supabase also fires SIGNED_IN again on every return to the tab, so only reload when the user really changed.
    const { data: sub } = supabase.auth.onAuthStateChange((ev, s) => {
      const id = s?.user.id ?? null;
      if (ev === 'SIGNED_OUT' || (ev === 'SIGNED_IN' && id !== uid)) { uid = id; setTimeout(() => load(s), 0); }
      else if (s) setSession(s);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const role = me?.role ?? null;
  const P = role ? permsFor(role, ref.settings.role_perms) : null;
  const toast = (msg: string, kind: 'ok' | 'err' = 'ok') => { const id = Date.now() + Math.random(); setToasts(t => [...t, { id, msg, kind }]); setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 4200); };
  const ctx: Ctx = {
    session, me, ready, ref, reloadRef, role, lang, setLang: (l: string) => { try { localStorage.setItem('lang', l); } catch { /* ignore */ } if (l === 'en' && lang === 'ar') { window.location.reload(); return; } setLangS(l); },
    can: p => !!P && (!!P.pages[p] || (p === 'action' && me?.role !== 'forms')), cap: k => !!P?.caps[k],
    money: !!P?.caps['money.view'], clinical: !!P?.caps['medical.view'], clinicalWrite: !!P?.caps['medical.edit'],
    doc: id => ref.doctors.find(d => d.id === id) || ({ id: '', name: '—', specs: [], start_hour: 10, end_hour: 18, week: {}, active: true } as Doctor),
    room: id => ref.rooms.find(r => r.id === id), spec: id => ref.specs.find(s => s.id === id),
    staffName: id => ref.staff.find(s => s.id === id)?.name || 'Unassigned',
    log: (a, t) => { audit(me?.name || '?', a, t).catch(() => {}); }, toast,
    signOut: async () => { await supabase.auth.signOut(); },
  };
  return <C.Provider value={ctx}>{children}<div className="toasts">{toasts.map(t => <div key={t.id} className={'toast ' + (t.kind === 'err' ? 'err' : '')} >{t.msg}</div>)}</div></C.Provider>;
}
