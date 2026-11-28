import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../lib/app';
import { NAV, ROLE_LABEL, type NavItem } from '../lib/nav';
import { Icon } from './ui';
import { initials } from '../lib/format';
import { GlobalSearch } from './GlobalSearch';
import { t } from '../lib/i18n';

export function Layout() {
  const { me, can, signOut, lang, setLang } = useApp(); const T = (x: string) => t(lang, x);
  const loc = useLocation(); const nav = useNavigate();
  const [open, setOpen] = useState(false); const [menu, setMenu] = useState(false);
  const groups: { sec: string; items: NavItem[] }[] = [];
  NAV.forEach(n => { if ('sec' in n) groups.push({ sec: n.sec, items: [] }); else if (can(n.id) && !n.hide) groups[groups.length - 1].items.push(n); });
  const cur = (NAV.filter(n => 'id' in n) as NavItem[]).find(n => n.path !== '/' ? loc.pathname.startsWith(n.path) : loc.pathname === '/');
  const sec = (() => { let s = ''; for (const n of NAV) { if ('sec' in n) s = n.sec; else if (n === cur) return s; } return ''; })();
  return <div className="app">
    <aside className={'side ' + (open ? 'open' : '')} id="side">
      <div className="logo"><img src="/logo.png" alt="Ahmed El Masry" /><span>{T('Clinic management system')}</span></div>
      <nav className="nav" aria-label="Main">
        {groups.filter(g => g.items.length).map(g => <div className="ngrp" key={g.sec}><div className="ngh"><span>{T(g.sec)}</span></div><div className="ngi">
          {g.items.map(n => <NavLink key={n.id} to={n.path} end={n.path === '/'} className={({ isActive }) => isActive ? 'on' : ''} onClick={() => setOpen(false)}><Icon n={n.icon} /><span>{T(n.label)}</span></NavLink>)}
        </div></div>)}
      </nav>
      <div className="foot"><div>{me?.name}</div><div style={{ color: 'rgba(255,255,255,.4)' }}>{me ? ROLE_LABEL[me.role] : ''}</div></div>
    </aside>
    <div className="main">
      <header className="top">
        <button className="iconbtn menuBtn" onClick={() => setOpen(!open)} aria-label="Menu"><Icon n="menu" /></button>
        <div className="title"><nav className="bc" aria-label="Breadcrumb"><span>{T(sec)}</span></nav><h1>{T(cur?.label || '')}</h1></div>
        <div className="grow" />
        <GlobalSearch />
        <button className="iconbtn" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')} title={lang === 'ar' ? 'English' : 'عربي'} aria-label="Switch language"><Icon n="globe" /></button>
        <div style={{ position: 'relative' }}>
          <button className="avatar" onClick={() => setMenu(!menu)} aria-label="Account">{initials(me?.name || '')}</button>
          {menu && <div className="menu" style={{ right: 0, top: 44, position: 'absolute', minWidth: 200 }} onMouseLeave={() => setMenu(false)}>
            <div style={{ padding: '8px 12px' }}><b>{me?.name}</b><div className="small muted">{me?.email}</div></div>
            <button onClick={async () => { await signOut(); nav('/'); }}><Icon n="logout" s={15} /> {T('Sign out')}</button>
          </div>}
        </div>
      </header>
      <main className="view"><Outlet /></main>
    </div>
  </div>;
}
