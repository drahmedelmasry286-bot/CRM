import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../lib/app';
import { NAV, ROLE_LABEL, type NavItem } from '../lib/nav';
import { Icon } from './ui';
import { initials } from '../lib/format';
import { TopActions, useNavCounts } from './TopBar';
import { OpenCreated } from './OpenCreated';
import { t } from '../lib/i18n';

export function Layout() {
  const { me, can, signOut, lang, setLang } = useApp(); const T = (x: string) => t(lang, x);
  const loc = useLocation(); const nav = useNavigate();
  const [open, setOpen] = useState(false); const [menu, setMenu] = useState(false);
  const [rail, setRail] = useState(() => { try { return localStorage.getItem('elm-rail') !== '0'; } catch { return true; } });
  const toggleRail = () => { const v = !rail; setRail(v); try { localStorage.setItem('elm-rail', v ? '1' : '0'); } catch {} };
  const counts = useNavCounts();
  const [tip, setTip] = useState<{ t: string; x: number; y: number } | null>(null);
  useEffect(() => setTip(null), [loc.pathname, rail]);
  const showTip = (e: React.MouseEvent, t: string) => { if (rail) return; const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); setTip({ t, x: r.right + 12, y: r.top + r.height / 2 }); };
  const groups: { sec: string; items: NavItem[] }[] = [];
  NAV.forEach(n => { if ('sec' in n) groups.push({ sec: n.sec, items: [] }); else if (can(n.id) && !n.hide) groups[groups.length - 1].items.push(n); });
  const cur = (NAV.filter(n => 'id' in n) as NavItem[]).find(n => n.path !== '/' ? loc.pathname.startsWith(n.path) : loc.pathname === '/');
  const sec = (() => { let s = ''; for (const n of NAV) { if ('sec' in n) s = n.sec; else if (n === cur) return s; } return ''; })();
  return <div className={'app' + (rail ? ' rail-open' : '')}>
    <aside className={'side ' + (open ? 'open' : '')} id="side">
      <div className="logo"><button className="railTog" onClick={toggleRail} aria-label={rail ? 'Collapse menu' : 'Expand menu'} aria-expanded={rail} onMouseEnter={e => showTip(e, 'Expand menu')} onMouseLeave={() => setTip(null)}><img src="/mark.png" alt="" /><span className="rlab"><b>Ahmed El Masry</b><small>{T('Clinic management system')}</small></span></button></div>
      <nav className="nav" aria-label="Main">
        {groups.filter(g => g.items.length).map(g => <div className="ngrp" key={g.sec}><div className="ngh"><span>{T(g.sec)}</span></div><div className="ngi">
          {g.items.map(n => <NavLink key={n.id} to={n.path} end={n.path === '/'} className={({ isActive }) => isActive ? 'on' : ''} onClick={() => setOpen(false)} aria-label={T(n.label)} onMouseEnter={e => showTip(e, T(n.label))} onMouseLeave={() => setTip(null)}><Icon n={n.icon} /><span>{T(n.label)}</span>{counts[n.id] > 0 && <span className="count">{counts[n.id]}</span>}</NavLink>)}
        </div></div>)}
      </nav>
      <div className="foot"><button className="rfb" aria-label={T('Sign out')} onMouseEnter={e => showTip(e, T('Sign out'))} onMouseLeave={() => setTip(null)} onClick={async () => { await signOut(); nav('/'); }}><Icon n="logout" /></button></div>
    </aside>
    <div className="main">
      <header className="top">
        <button className="iconbtn menuBtn" onClick={() => setOpen(!open)} aria-label="Menu"><Icon n="menu" /></button>
        <div className="title"><nav className="bc" aria-label="Breadcrumb"><span>{T(sec)}</span></nav><h1>{T(cur?.label || '')}</h1></div>
        <div className="grow" />
        <TopActions />
        <button className="btn langbtn" data-noar onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')} title={lang === 'ar' ? 'English' : 'عربي'} aria-label="Switch language"><Icon n="globe" s={15} />{lang === 'ar' ? 'English' : 'عربي'}</button>
        <div style={{ position: 'relative' }}>
          <button className="uchip" onClick={() => setMenu(!menu)} aria-label="Account"><span className="av">{initials(me?.name || '')}</span><span className="hide-sm"><b>{me?.name}</b><small>{me ? ROLE_LABEL[me.role] : ''}</small></span></button>
          {menu && <div className="menu" style={{ right: 0, top: 44, position: 'absolute', minWidth: 200 }} onMouseLeave={() => setMenu(false)}>
            <div style={{ padding: '8px 12px' }}><b>{me?.name}</b><div className="small muted">{me?.email}</div></div>
            <button onClick={async () => { await signOut(); nav('/'); }}><Icon n="logout" s={15} /> {T('Sign out')}</button>
          </div>}
        </div>
      </header>
      <main className="view"><Outlet /></main><OpenCreated />
    </div>
    {tip && <div id="railTip" style={{ left: tip.x, top: tip.y }}>{tip.t}</div>}
    {open && <div className="sideScrim" onClick={() => setOpen(false)} />}
  </div>;
}
