import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Created } from '../lib/open';
import { ApptModal } from './modals';
import { SurgeryPanel } from './surgery';

/** Listens for openCreated() and shows the new booking / surgery, or goes to the place of the new sessions or patient. */
export function OpenCreated() {
  const nav = useNavigate(); const [c, setC] = useState<Created | null>(null);
  useEffect(() => {
    const h = (e: Event) => { const d = (e as CustomEvent<Created>).detail;
      if (d.kind === 'sessions') nav(`/patients/${d.patientId}?tab=appts&pkg=${d.pkgId}`);
      else if (d.kind === 'patient') nav(`/patients/${d.id}${d.tab ? '?tab=' + d.tab : ''}`);
      else setC(d); };
    window.addEventListener('crm:open', h); return () => window.removeEventListener('crm:open', h);
  }, []);
  if (c?.kind === 'appt') return <ApptModal id={c.id} onClose={() => setC(null)} />;
  if (c?.kind === 'surgery') return <SurgeryPanel pkgId={c.pkgId} onClose={() => setC(null)} />;
  return null;
}
