// The clinic's paper sheets as forms: every question is a Yes/No, a dropdown or a checklist,
// with a comment box on each part for anything that doesn't fit.
export type FT = 'yn' | 'sel' | 'multi' | 'text' | 'num' | 'area' | 'date' | 'table' | 'grid' | 'rate';
export interface F { k: string; t: FT; l: string; o?: string[]; u?: string; cols?: string[]; items?: [string, string][]; show?: (d: any) => boolean; req?: boolean; wide?: boolean; ph?: string }
export interface Sec { k: string; l: string; f: F[]; note?: string }
export type SheetKind = 'intake' | 'questionnaire' | 'nutrition';

const yes = (k: string) => (d: any) => d[k] === 'Yes';
export const PROCS = ['Sleeve gastrectomy', 'Gastric bypass', 'Mini gastric bypass', 'SASI', 'Gastric band (LAGB)', 'Gastric balloon', 'Revision surgery'];

export const QUESTIONNAIRE: Sec[] = [
  { k: 'personal', l: 'Personal', f: [
    { k: 'marital', t: 'sel', l: 'Marital status', o: ['Single', 'Married', 'Widowed', 'Divorced'] },
    { k: 'children', t: 'num', l: 'Number of children' },
    { k: 'occupation', t: 'text', l: 'Occupation' },
    { k: 'habits', t: 'multi', l: 'Habits', o: ['Smoking', 'Alcohol', 'Drugs', 'None'] },
    { k: 'smokeIndex', t: 'text', l: 'Smoking index', ph: 'e.g. 20 cigarettes/day × 10 years', show: d => (d.habits || []).includes('Smoking') },
  ] },
  { k: 'weight', l: 'Weight history', f: [
    { k: 'weight', t: 'num', l: 'Weight', u: 'kg' }, { k: 'height', t: 'num', l: 'Height', u: 'cm' },
    { k: 'obeseSince', t: 'sel', l: 'Obese since', o: ['Childhood', 'Adolescence', 'Adulthood'] },
    { k: 'knowsOthers', t: 'yn', l: 'Knows people who had obesity surgery' },
    { k: 'othersOk', t: 'yn', l: 'Were their operations successful?', show: yes('knowsOthers') },
  ] },
  { k: 'previous', l: 'Previous bariatric surgery or gastric balloon', f: [
    { k: 'prevSurgery', t: 'yn', l: 'Previous weight-loss surgery' },
    { k: 'prevOp', t: 'sel', l: 'Operation', o: PROCS, show: yes('prevSurgery') },
    { k: 'prevDate', t: 'date', l: 'Date', show: yes('prevSurgery') },
    { k: 'prevSurgeon', t: 'text', l: 'Surgeon name', show: yes('prevSurgery') },
    { k: 'prevPreW', t: 'num', l: 'Weight before surgery', u: 'kg', show: yes('prevSurgery') },
    { k: 'prevLowest', t: 'num', l: 'Lowest weight', u: 'kg', show: yes('prevSurgery') },
    { k: 'prevMonths', t: 'num', l: 'Lowest weight reached after', u: 'months', show: yes('prevSurgery') },
    { k: 'prevComp', t: 'text', l: 'Complications', show: yes('prevSurgery') },
    { k: 'balloon', t: 'yn', l: 'Gastric balloon before' },
    { k: 'balloonDate', t: 'date', l: 'Balloon date', show: yes('balloon') },
    { k: 'balloonOut', t: 'date', l: 'Removal date', show: yes('balloon') },
    { k: 'balloonBefore', t: 'num', l: 'Weight before balloon', u: 'kg', show: yes('balloon') },
    { k: 'balloonAfter', t: 'num', l: 'Weight after balloon', u: 'kg', show: yes('balloon') },
    { k: 'balloonComp', t: 'text', l: 'Balloon complications', show: yes('balloon') },
  ] },
  { k: 'attempts', l: 'Weight-loss attempts', f: [
    { k: 'attempts', t: 'yn', l: 'Tried to lose weight before' },
    { k: 'attemptAge', t: 'num', l: 'At what age', u: 'years', show: yes('attempts') },
    { k: 'program', t: 'multi', l: 'Program', o: ['Diet alone', 'Diet + exercise', 'Nutritionist program', 'Medication / injections', 'Fasting', 'Other'], show: yes('attempts') },
    { k: 'supervised', t: 'yn', l: 'Supervised by a doctor', show: yes('attempts') },
    { k: 'maxLoss', t: 'num', l: 'Most weight lost on any program', u: 'kg', show: yes('attempts') },
    { k: 'active', t: 'yn', l: 'Does physical activity' },
    { k: 'activity', t: 'text', l: 'Type and times per week', ph: 'e.g. Walking 3× a week', show: yes('active') },
  ] },
  { k: 'food', l: 'Food preference', f: [
    { k: 'sweets', t: 'yn', l: 'Sweet eater' }, { k: 'fastFood', t: 'yn', l: 'Fast food eater' }, { k: 'soda', t: 'yn', l: 'Soda / soft drinks' },
    { k: 'meals', t: 'sel', l: 'Meals a day', o: ['1', '2', '3', 'Frequent (grazing)'] },
    { k: 'quantity', t: 'sel', l: 'Quantity', o: ['Small', 'Medium', 'Large'] },
    { k: 'breakfast', t: 'text', l: 'Usual breakfast' }, { k: 'lunch', t: 'text', l: 'Usual lunch' }, { k: 'dinner', t: 'text', l: 'Usual dinner' },
  ] },
  { k: 'systems', l: 'Medical history (systems review)', f: [
    { k: 'cardiac', t: 'grid', l: 'Cardiac', items: [['angina', 'Angina (chest pain, pressure or tightness)'], ['mi', 'Myocardial infarction'], ['cardSurg', 'Previous cardiac surgery, PCI or stent'], ['htn', 'Hypertension'], ['arrhythmia', 'Arrhythmia (palpitation)'], ['chf', 'Congestive heart failure (LL oedema)']] },
    { k: 'chest', t: 'grid', l: 'Chest', items: [['cough', 'Cough'], ['asthma', 'Asthma'], ['sob', 'Shortness of breath'], ['nightSob', 'Wakes up short of breath'], ['apnea', 'Sleep apnoea']] },
    { k: 'neuro', t: 'grid', l: 'Neurological & mood', items: [['stroke', 'Stroke'], ['epilepsy', 'Epilepsy'], ['anxiety', 'Anxiety'], ['depression', 'Depression']] },
    { k: 'renal', t: 'grid', l: 'Renal & vascular', items: [['renal', 'Renal impairment'], ['dvt', 'DVT / bleeding tendency']] },
    { k: 'git', t: 'grid', l: 'GIT', items: [['gerd', 'GERD (heartburn)'], ['ulcer', 'Peptic ulcer'], ['hpylori', 'H. pylori'], ['ibs', 'IBS'], ['bowel', 'Constipation / diarrhoea'], ['endoscopy', 'Endoscopy done'], ['hepatitis', 'Hepatitis B / C'], ['hiatus', 'Hiatus hernia'], ['gallstones', 'Gallbladder stones']] },
    { k: 'msk', t: 'grid', l: 'Musculoskeletal', items: [['joints', 'Swelling of joints'], ['back', 'Low back pain'], ['hip', 'Hip pain'], ['knee', 'Knee pain'], ['ankle', 'Ankle pain'], ['foot', 'Foot pain']] },
    { k: 'functional', t: 'sel', l: 'Functional status', o: ['Climbs 3 floors without resting', 'Climbs 1 floor without resting', 'Climbs half a floor without resting', 'Needs a wheelchair / housebound'], wide: true },
    { k: 'otherSys', t: 'text', l: 'Other complaints', wide: true },
  ] },
  { k: 'endo', l: 'Diabetes, thyroid & allergy', f: [
    { k: 'diabetes', t: 'yn', l: 'Diabetes' },
    { k: 'dmType', t: 'sel', l: 'Type', o: ['Type 1', 'Type 2', 'Pre-diabetes'], show: yes('diabetes') },
    { k: 'dmYear', t: 'num', l: 'Since (year)', show: yes('diabetes') },
    { k: 'oral', t: 'yn', l: 'Oral medication', show: yes('diabetes') },
    { k: 'oralDose', t: 'text', l: 'Oral medication & dosage', show: yes('oral') },
    { k: 'insulin', t: 'yn', l: 'Uses insulin', show: yes('diabetes') },
    { k: 'insulinDose', t: 'text', l: 'Insulin dosage & duration', show: yes('insulin') },
    { k: 'thyroid', t: 'yn', l: 'Thyroid disorder' },
    { k: 'allergy', t: 'yn', l: 'Allergy' },
    { k: 'allergyWhat', t: 'text', l: 'Allergic to', show: yes('allergy') },
  ] },
  { k: 'history', l: 'Surgeries, hospital stays & medications', f: [
    { k: 'surgeries', t: 'table', l: 'Surgical history', cols: ['Operation', 'Year', 'Type of anaesthesia', 'Complications'], wide: true },
    { k: 'hospital', t: 'table', l: 'Hospitalisation', cols: ['Reason', 'Year'], wide: true },
    { k: 'meds', t: 'table', l: 'Current medications', cols: ['Name', 'Dose', 'Frequency', 'Reason'], wide: true },
  ] },
  { k: 'plan', l: 'Procedure & expectations', f: [
    { k: 'interest', t: 'multi', l: 'Procedure the patient is interested in', o: ['Sleeve gastrectomy', 'Gastric bypass', 'SASI', 'Gastric band (LAGB)', 'Not sure, needs more information', 'Undecided'], wide: true },
    { k: 'why', t: 'text', l: 'Reason for this choice', wide: true },
    { k: 'expectLoss', t: 'num', l: 'Expects to lose', u: 'kg' },
    { k: 'minLoss', t: 'num', l: 'Minimum loss worth the surgery', u: 'kg' },
    { k: 'goal', t: 'num', l: 'Goal weight', u: 'kg' },
    { k: 'media', t: 'yn', l: 'OK to share their story in media' },
  ] },
  { k: 'conclusion', l: "Assistant's conclusion for Dr. Ahmed", f: [
    { k: 'candidate', t: 'sel', l: 'Most likely candidate for', o: [...PROCS, 'Not a candidate now', 'Needs more work-up'], req: true },
    { k: 'interestLevel', t: 'sel', l: 'How interested is the patient', o: ['Very interested, wants to book', 'Interested, thinking about it', 'Just asking', 'Not interested'] },
    { k: 'conclusion', t: 'area', l: 'Conclusion', req: true, wide: true, ph: 'e.g. Fit for sleeve, GERD on PPI, needs endoscopy first' },
    { k: 'forDoctor', t: 'area', l: 'Comment for Dr. Ahmed', wide: true },
  ] },
];

export const NUTRITION: Sec[] = [
  { k: 'progress', l: 'Progress', f: [
    { k: 'weight', t: 'num', l: 'Weight today', u: 'kg' },
    { k: 'lost', t: 'num', l: 'Weight lost', u: 'kg' }, { k: 'weeks', t: 'num', l: 'Over', u: 'weeks' },
    { k: 'complaint', t: 'text', l: 'Specific complaint', wide: true },
  ] },
  { k: 'symptoms', l: 'Symptoms & intake', f: [
    { k: 'git', t: 'multi', l: 'GIT symptoms', o: ['None', 'Nausea', 'Vomiting', 'Reflux', 'Constipation', 'Diarrhoea', 'Dumping', 'Bloating', 'Food sticking'], wide: true },
    { k: 'intolerance', t: 'multi', l: 'Food intolerance', o: ['None', 'Meat', 'Chicken', 'Milk', 'Rice', 'Bread', 'Sweets', 'Fried food'], wide: true },
    { k: 'water', t: 'sel', l: 'Water intake', o: ['Less than 1 L', '1 – 1.5 L', '1.5 – 2 L', 'More than 2 L'] },
    { k: 'protein', t: 'num', l: 'Average daily protein (whey + food)', u: 'g' },
    { k: 'whey', t: 'sel', l: 'Whey protein', o: ['Daily', 'Sometimes', 'No'] },
    { k: 'prefs', t: 'text', l: 'Food preferences', wide: true },
  ] },
  { k: 'compliance', l: 'Compliance', f: [
    { k: 'cNutrition', t: 'rate', l: 'Nutrition' }, { k: 'cVitamins', t: 'rate', l: 'Vitamins' }, { k: 'cActivity', t: 'rate', l: 'Activity' },
  ] },
  { k: 'concerns', l: 'Concerns', f: [
    { k: 'deficiency', t: 'multi', l: 'Suspected deficiency', o: ['None', 'Iron', 'Vitamin B12', 'Vitamin D', 'Calcium', 'Protein', 'Zinc', 'Folate'], wide: true },
    { k: 'defSymptoms', t: 'text', l: 'With symptoms', ph: 'e.g. hair loss, fatigue, numbness', show: d => (d.deficiency || []).some((x: string) => x !== 'None') },
    { k: 'problem', t: 'text', l: 'Problem area with the patient or weight loss', wide: true },
    { k: 'hormonal', t: 'yn', l: 'Hormonal disturbance' }, { k: 'depression', t: 'yn', l: 'Depression' },
    { k: 'badHabits', t: 'multi', l: 'Bad habits', o: ['Grazing', 'Night eating', 'Emotional eating', 'Drinking with meals', 'Skipping meals', 'Sweets', 'Soda', 'Smoking'], wide: true },
    { k: 'slowing', t: 'text', l: 'Medical condition slowing weight loss', wide: true },
  ] },
  { k: 'plan', l: 'Plan', f: [
    { k: 'meds', t: 'text', l: 'Medication prescribed with dose', wide: true },
    { k: 'planGiven', t: 'sel', l: 'Nutritional plan given', o: ['Clear liquids', 'Full liquids', 'Pureed', 'Soft', 'Regular (post-op)', 'Weight-loss plan', 'Maintenance plan', 'No change'] },
    { k: 'attention', t: 'text', l: 'Habits that need attention', wide: true },
    { k: 'comment', t: 'area', l: 'Comment', wide: true },
    { k: 'surgical', t: 'area', l: 'Comments from the surgical team', wide: true },
  ] },
];

export const INTAKE_SHEET: Sec[] = [
  { k: 'who', l: 'Personal', f: [
    { k: 'age', t: 'num', l: 'Age', u: 'years' }, { k: 'job', t: 'text', l: 'Job' }, { k: 'email', t: 'text', l: 'Email' },
    { k: 'height', t: 'num', l: 'Height', u: 'cm' }, { k: 'weight', t: 'num', l: 'Weight', u: 'kg' },
  ] },
  { k: 'hist', l: 'Previous operations & medical history', f: [
    { k: 'prevOps', t: 'yn', l: 'Had operations before' },
    { k: 'ops', t: 'table', l: 'Operations', cols: ['Operation', 'Date'], show: yes('prevOps'), wide: true },
    { k: 'chronicYN', t: 'yn', l: 'Has chronic diseases' },
    { k: 'chronic', t: 'area', l: 'Diseases and medicines taken', show: yes('chronicYN'), wide: true },
  ] },
  { k: 'src', l: 'Heard about us from', f: [{ k: 'heard', t: 'multi', l: 'Heard about us from', o: ['Friend', 'Facebook', 'Instagram', 'Google search', 'Other website', 'Other doctor', 'TikTok'], wide: true }] },
];
export const SHEETS: Record<SheetKind, { title: string; secs: Sec[] }> = {
  intake: { title: 'Intake form (استمارة تعارف)', secs: INTAKE_SHEET },
  questionnaire: { title: 'Bariatric surgery questionnaire', secs: QUESTIONNAIRE },
  nutrition: { title: 'Nutrition follow-up', secs: NUTRITION },
};
export const RATE = ['Good', 'Fair', 'Poor'];

/** Show a stored answer as text. */
export function ans(f: F, v: any): string {
  if (v == null || v === '' || (Array.isArray(v) && !v.length)) return '';
  if (f.t === 'multi') return (v as string[]).join(', ');
  if (f.t === 'num') return `${v}${f.u ? ' ' + f.u : ''}`;
  if (f.t === 'table') return (v as string[][]).filter(r => r.some(Boolean)).map(r => r.filter(Boolean).join(' · ')).join('\n');
  return String(v);
}
export const missing = (secs: Sec[], d: any) => secs.flatMap(s => s.f).filter(f => f.req && (!f.show || f.show(d)) && !ans(f, d[f.k])).map(f => f.l);

// ---------- lab follow-up sheet ----------
export interface LabItem { k: string; l: string; u: string; lo?: number; hi?: number; loF?: number; hiF?: number; grp: string }
// Typical adult reference ranges, used only to colour results outside the range. The doctor can override with a comment.
export const LAB_ITEMS: LabItem[] = [
  { k: 'hgb', l: 'HGB', u: 'g/dL', lo: 13.5, hi: 17.5, loF: 12, hiF: 16, grp: 'Blood' },
  { k: 'iron', l: 'Iron', u: 'µg/dL', lo: 60, hi: 170, grp: 'Iron' },
  { k: 'transferrin', l: 'Transferrin', u: 'mg/dL', lo: 200, hi: 360, grp: 'Iron' },
  { k: 'ferritin', l: 'Ferritin', u: 'ng/mL', lo: 30, hi: 400, loF: 15, hiF: 150, grp: 'Iron' },
  { k: 'ca', l: 'Total Ca', u: 'mg/dL', lo: 8.5, hi: 10.5, grp: 'Bone' },
  { k: 'ica', l: 'Ionized Ca', u: 'mmol/L', lo: 1.12, hi: 1.32, grp: 'Bone' },
  { k: 'pth', l: 'PTH', u: 'pg/mL', lo: 15, hi: 65, grp: 'Bone' },
  { k: 'vitd', l: 'Vit D3', u: 'ng/mL', lo: 30, hi: 100, grp: 'Bone' },
  { k: 'mg', l: 'Mg', u: 'mg/dL', lo: 1.7, hi: 2.2, grp: 'Minerals & B12' },
  { k: 'zinc', l: 'Zinc', u: 'µg/dL', lo: 60, hi: 120, grp: 'Minerals & B12' },
  { k: 'b12', l: 'Vit B12', u: 'pg/mL', lo: 200, hi: 900, grp: 'Minerals & B12' },
  { k: 'albumin', l: 'Albumin', u: 'g/dL', lo: 3.5, hi: 5, grp: 'Protein' },
  { k: 'alt', l: 'Liver: ALT', u: 'U/L', lo: 7, hi: 56, grp: 'Liver & kidney' },
  { k: 'ast', l: 'Liver: AST', u: 'U/L', lo: 10, hi: 40, grp: 'Liver & kidney' },
  { k: 'creat', l: 'Kidney: Creatinine', u: 'mg/dL', lo: 0.6, hi: 1.3, grp: 'Liver & kidney' },
  { k: 'urea', l: 'Kidney: Urea', u: 'mg/dL', lo: 15, hi: 45, grp: 'Liver & kidney' },
  { k: 'hba1c', l: 'HbA1c', u: '%', lo: 4, hi: 5.6, grp: 'Sugar, thyroid & fats' },
  { k: 'tsh', l: 'TSH', u: 'mIU/L', lo: 0.4, hi: 4, grp: 'Sugar, thyroid & fats' },
  { k: 'chol', l: 'Cholesterol', u: 'mg/dL', hi: 200, grp: 'Sugar, thyroid & fats' },
  { k: 'ldl', l: 'LDL', u: 'mg/dL', hi: 100, grp: 'Sugar, thyroid & fats' },
];
export function labOut(it: LabItem, v: any, female?: boolean): '' | 'L' | 'H' {
  if (v === '' || v == null || isNaN(+v)) return '';
  const lo = female && it.loF != null ? it.loF : it.lo, hi = female && it.hiF != null ? it.hiF : it.hi;
  return lo != null && +v < lo ? 'L' : hi != null && +v > hi ? 'H' : '';
}
export const rangeTxt = (it: LabItem, female?: boolean) => { const lo = female && it.loF != null ? it.loF : it.lo, hi = female && it.hiF != null ? it.hiF : it.hi; return lo != null && hi != null ? `${lo} – ${hi}` : hi != null ? `< ${hi}` : lo != null ? `> ${lo}` : ''; };
