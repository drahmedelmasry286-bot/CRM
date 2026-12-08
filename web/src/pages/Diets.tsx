import { useState } from 'react';
import { Tabs } from '../components/ui';
import { ActivePlans, TemplatesGrid } from '../components/diet';

export default function Diets() {
  const [tab, setTab] = useState<'tpl' | 'active'>('tpl');
  return <div>
    <div className="rs-top"><Tabs value={tab} onChange={setTab} tabs={[['tpl', 'Diet templates'], ['active', 'Patients on a diet']]} /></div>
    {tab === 'tpl' ? <TemplatesGrid /> : <ActivePlans />}
  </div>;
}
