import { useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { COUNTRIES, INTAKE, T, bmiOf, normPhone, validate, type FDef, type Lang } from '../lib/intake';

// Public patient intake form: opened from a link the clinic sends (WhatsApp, Instagram, website).
// No login. Patients can only send a new submission; they never see anyone else's data.
export default function PublicForm() {
  const qs = new URLSearchParams(window.location.search);
  const [lang, setLang] = useState<Lang>(qs.get('lang') === 'en' ? 'en' : 'ar');
  const blank = () => ({ name: qs.get('name') || '', phone: qs.get('phone') || '', cc: '+20', gender: '', heard: [] as string[], ops: [['', '']] });
  const [d, setD] = useState<any>(blank);
  const [bad, setBad] = useState<string[]>([]); const [tried, setTried] = useState(false);
  const [ok, setOk] = useState(false); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const [done, setDone] = useState(false);
  const t = (x: { en: string; ar: string }) => x[lang];
  const set = (k: string, v: any) => setD((o: any) => ({ ...o, [k]: v }));
  useEffect(() => { document.title = T.title[lang] + ' · ' + T.clinic[lang]; document.documentElement.lang = lang; }, [lang]);
  useEffect(() => { if (tried) setBad(validate(d)); }, [d, tried]);
  const bmi = useMemo(() => bmiOf(d), [d.height, d.weight]);
  const src = (qs.get('src') || '').toLowerCase();
  const channel = 'Patient form link' + (src === 'whatsapp' ? ' (WhatsApp)' : src === 'instagram' ? ' (Instagram)' : src === 'website' ? ' (Website)' : '');

  async function send() {
    setTried(true); setErr('');
    const b = validate(d); setBad(b);
    if (b.length) { setErr(b.includes('phone') && d.phone ? t(T.errPhone) : b.includes('nationalId') && b.length === 1 ? t(T.errNid) : t(T.errFix)); document.querySelector('.pf-bad')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
    if (!ok) { setErr(t(T.errConsent)); return; }
    const data: any = { ...d, phone: normPhone(d.cc, d.phone), country: COUNTRIES.find(c => c[0] === d.cc)?.[1] || d.cc, name: d.name.trim() }; delete data.cc;
    data.ops = d.prevOps === 'Yes' ? (d.ops || []).filter((r: string[]) => r[0]?.trim()) : [];
    if (d.chronicYN !== 'Yes') data.chronic = '';
    if (!data.allergies?.trim()) data.allergies = 'None';
    setBusy(true);
    const { error } = await supabase.from('form_submissions').insert({ channel, status: 'new', lang, data });
    setBusy(false);
    if (error) { setErr(t(T.errSend)); return; }
    setDone(true); window.scrollTo({ top: 0 });
  }

  function input(f: FDef) {
    const v = d[f.k] ?? '';
    const attrs = { id: 'pf_' + f.k, 'aria-invalid': bad.includes(f.k) || undefined };
    switch (f.t) {
      case 'radio': case 'yn': return <div className="pf-seg" role="radiogroup">{f.o!.map(([val, ar]) => <button type="button" key={val} role="radio" aria-checked={v === val} className={v === val ? 'on' : ''} onClick={() => set(f.k, val)}>{lang === 'ar' ? ar : val}</button>)}</div>;
      case 'select': return <select {...attrs} value={v} onChange={e => set(f.k, e.target.value)}><option value="">{lang === 'ar' ? 'اختر' : 'Choose'}</option>{f.o!.filter(o => o[0]).map(([val, ar]) => <option key={val} value={val}>{lang === 'ar' ? ar : val}</option>)}{f.k === 'blood' && <option value="Unknown">{lang === 'ar' ? 'لا أعرف' : "Don't know"}</option>}</select>;
      case 'multi': return <div className="pf-chips">{f.o!.map(([val, ar]) => { const on = (d[f.k] || []).includes(val); return <button type="button" key={val} aria-pressed={on} className={on ? 'on' : ''} onClick={() => set(f.k, on ? d[f.k].filter((x: string) => x !== val) : [...(d[f.k] || []), val])}>{on ? '✓ ' : ''}{lang === 'ar' ? ar : val}</button>; })}</div>;
      case 'area': return <textarea {...attrs} rows={3} value={v} placeholder={lang === 'ar' ? 'مثلاً: ضغط · كونكور 5 مجم يومياً' : 'e.g. Blood pressure · Concor 5 mg daily'} onChange={e => set(f.k, e.target.value)} />;
      case 'ops': return <div className="pf-ops">{(d.ops || []).map((r: string[], i: number) => <div className="pf-oprow" key={i}>
          <input placeholder={t(T.opName)} value={r[0]} onChange={e => set('ops', d.ops.map((x: string[], j: number) => j === i ? [e.target.value, x[1]] : x))} />
          <input placeholder={t(T.opYear)} inputMode="numeric" maxLength={4} value={r[1]} onChange={e => set('ops', d.ops.map((x: string[], j: number) => j === i ? [x[0], e.target.value.replace(/\D/g, '')] : x))} />
          {d.ops.length > 1 && <button type="button" className="pf-x" aria-label="Remove" onClick={() => set('ops', d.ops.filter((_: any, j: number) => j !== i))}>×</button>}</div>)}
        <button type="button" className="pf-add" onClick={() => set('ops', [...(d.ops || []), ['', '']])}>+ {t(T.addOp)}</button></div>;
      case 'num': return <input {...attrs} inputMode="decimal" value={v} onChange={e => set(f.k, e.target.value.replace(/[^\d.]/g, ''))} />;
      case 'date': return <input {...attrs} type="date" max={new Date().toISOString().slice(0, 10)} value={v} onChange={e => set(f.k, e.target.value)} />;
      case 'tel': { if (f.k !== 'phone') return <input {...attrs} type="tel" inputMode="numeric" dir="ltr" value={v} onChange={e => set(f.k, e.target.value)} />; const eg = (d.cc || '+20') === '+20'; return <div className="pf-tel" dir="ltr"><select aria-label={lang === 'ar' ? 'كود الدولة' : 'Country code'} value={d.cc || '+20'} onChange={e => set('cc', e.target.value)}>{COUNTRIES.map(([c, en, ar]) => <option key={c} value={c}>{c} {lang === 'ar' ? ar : en}</option>)}</select>
          <input {...attrs} type="tel" inputMode="tel" dir="ltr" placeholder={eg ? '01xxxxxxxxx' : lang === 'ar' ? 'رقم الموبايل' : 'Mobile number'} value={v} onChange={e => set(f.k, e.target.value)} /></div>; }
      default: return <input {...attrs} type={f.t === 'email' ? 'email' : 'text'} inputMode={f.k === 'nationalId' ? 'numeric' : undefined} dir={f.t === 'email' || f.k === 'nationalId' ? 'ltr' : undefined} placeholder={f.ph?.includes('|') ? f.ph.split('|')[lang === 'ar' ? 1 : 0] : f.ph} value={v} onChange={e => set(f.k, e.target.value)} />;
    }
  }

  return <div className={'pf ' + lang} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
    <header className="pf-top">
      <div className="pf-brand"><img src="/mark.png" alt="" /><div><b>{t(T.clinic)}</b><span>{lang === 'ar' ? 'جراحات السمنة والمناظير' : 'Bariatric & metabolic surgery'}</span></div></div>
      <button type="button" className="pf-lang" onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}>{lang === 'ar' ? 'English' : 'عربي'}</button>
    </header>
    {done ? <main className="pf-card pf-done">
      <div className="pf-tick">✓</div><h1>{t(T.doneT)}</h1><p>{t(T.doneP)}</p>
      <a className="pf-site" href="https://www.doctorahmedelmasry.com/" target="_blank" rel="noopener"><img src="/mark.png" alt="" /><span><b>{t(T.site)}</b><em>{t(T.siteP)}</em><u>doctorahmedelmasry.com</u></span><i>{lang === 'ar' ? '←' : '→'}</i></a>
      <button type="button" className="pf-btn ghost" onClick={() => { setD(blank()); setOk(false); setTried(false); setBad([]); setDone(false); }}>{t(T.another)}</button>
    </main> : <main>
      <div className="pf-hero"><h1>{t(T.title)}</h1><p>{t(T.intro)}</p></div>
      {INTAKE.map((s, si) => <section className="pf-card" key={s.k}>
        <h2><span>{si + 1}</span>{t(s)}</h2>
        <div className="pf-grid">{s.fields.filter(f => !f.show || f.show(d)).map(f => <div key={f.k} className={'pf-f' + (f.full ? ' full' : '') + (bad.includes(f.k) ? ' pf-bad' : '')}>
          {(f.en || f.ar) && <label htmlFor={'pf_' + f.k}>{t(f)}{f.req && <em> *</em>}</label>}
          {input(f)}
          {f.k === 'weight' && bmi && <small className="pf-hint">{t(T.bmi)}: <b>{bmi}</b></small>}
          {bad.includes(f.k) && <small className="pf-err">{f.k === 'phone' && d.phone ? t(T.errPhone) : f.k === 'nationalId' && d.nationalId ? t(T.errNid) : t(T.required)}</small>}
        </div>)}</div>
      </section>)}
      <section className="pf-card pf-end">
        <label className="pf-consent"><input type="checkbox" checked={ok} onChange={e => setOk(e.target.checked)} /><span>{t(T.consent)}</span></label>
        {err && <div className="pf-alert" role="alert">{err}</div>}
        <button type="button" className="pf-btn" disabled={busy} onClick={send}>{busy ? t(T.sending) : t(T.submit)}</button>
        <p className="pf-priv">🔒 {t(T.privacy)}</p>
      </section>
    </main>}
  </div>;
}
