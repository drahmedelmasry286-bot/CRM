import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { useApp } from '../lib/app';
import { Icon } from './ui';

export function GlobalSearch() {
  const { can } = useApp(); const nav = useNavigate();
  const [q, setQ] = useState(''); const [res, setRes] = useState<{ k: string; id: string; name: string; sub: string }[]>([]);
  useEffect(() => {
    const t = setTimeout(async () => {
      const s = q.trim(); if (s.length < 2) { setRes([]); return; }
      const like = `%${s}%`; const out: any[] = [];
      if (can('patients')) { const { data } = await supabase.from('patients').select('id,name,phone,file_no').or(`name.ilike.${like},phone.ilike.${like},file_no.ilike.${like}`).limit(6); (data || []).forEach(p => out.push({ k: 'patient', id: p.id, name: p.name, sub: `File ${p.file_no || '—'} · ${p.phone}` })); }
      if (can('leads')) { const { data } = await supabase.from('leads').select('id,name,phone,status').or(`name.ilike.${like},phone.ilike.${like}`).limit(5); (data || []).forEach(l => out.push({ k: 'lead', id: l.id, name: l.name, sub: `Lead · ${l.status} · ${l.phone}` })); }
      setRes(out);
    }, 220); return () => clearTimeout(t);
  }, [q]);
  return <div style={{ position: 'relative' }}>
    <div className="cmdk" style={{ cursor: 'text' }}><Icon n="search" /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search patients or leads" style={{ border: 0, background: 'none', outline: 'none', boxShadow: 'none', padding: 0, width: 200 }} aria-label="Search" onBlur={() => setTimeout(() => setRes([]), 200)} /></div>
    {res.length > 0 && <div className="menu" style={{ position: 'absolute', top: 46, left: 0, width: 340, zIndex: 50 }}>
      {res.map(r => <button key={r.k + r.id} onMouseDown={() => { nav(r.k === 'patient' ? `/patients/${r.id}` : `/leads/${r.id}`); setQ(''); setRes([]); }}><div style={{ textAlign: 'left' }}><b>{r.name}</b><div className="small muted">{r.sub}</div></div></button>)}
    </div>}
  </div>;
}
