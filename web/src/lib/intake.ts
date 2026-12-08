// The patient intake form (digital "استمارة تعارف"). Shared by the public form patients fill
// and the staff "Form submissions" page that shows their answers.
export type Lang = 'ar' | 'en';
export type FType = 'text' | 'tel' | 'email' | 'date' | 'num' | 'radio' | 'select' | 'yn' | 'area' | 'multi' | 'ops';
export interface FDef { k: string; t: FType; en: string; ar: string; req?: boolean; o?: [string, string][]; ph?: string; full?: boolean; show?: (d: any) => boolean }
export interface SDef { k: string; en: string; ar: string; fields: FDef[] }

const YN: [string, string][] = [['No', 'لا'], ['Yes', 'نعم']];
export const INTAKE: SDef[] = [
  { k: 'personal', en: 'Personal details', ar: 'البيانات الشخصية', fields: [
    { k: 'name', t: 'text', en: 'Full name', ar: 'الاسم بالكامل', req: true, full: true },
    { k: 'phone', t: 'tel', en: 'Mobile number (WhatsApp)', ar: 'رقم الموبايل (واتساب)', req: true, ph: '01xxxxxxxxx' },
    { k: 'homePhone', t: 'tel', en: 'Home phone', ar: 'تليفون المنزل' },
    { k: 'gender', t: 'radio', en: 'Gender', ar: 'النوع', req: true, o: [['Female', 'أنثى'], ['Male', 'ذكر']] },
    { k: 'dob', t: 'date', en: 'Date of birth', ar: 'تاريخ الميلاد', req: true },
    { k: 'nationalId', t: 'text', en: 'National ID', ar: 'الرقم القومي', ph: '14 digits|14 رقم' },
    { k: 'occupation', t: 'text', en: 'Occupation', ar: 'الوظيفة' },
    { k: 'email', t: 'email', en: 'Email', ar: 'البريد الإلكتروني' },
    { k: 'address', t: 'text', en: 'Address / city', ar: 'العنوان / المدينة' },
    { k: 'marital', t: 'select', en: 'Marital status', ar: 'الحالة الاجتماعية', o: [['Single', 'أعزب / عزباء'], ['Married', 'متزوج / متزوجة'], ['Widowed', 'أرمل / أرملة'], ['Divorced', 'مطلق / مطلقة']] },
    { k: 'children', t: 'num', en: 'Number of children', ar: 'عدد الأولاد' },
  ] },
  { k: 'body', en: 'Weight & health', ar: 'الوزن والصحة', fields: [
    { k: 'height', t: 'num', en: 'Height (cm)', ar: 'الطول (سم)', req: true },
    { k: 'weight', t: 'num', en: 'Weight (kg)', ar: 'الوزن (كجم)', req: true },
    { k: 'blood', t: 'select', en: 'Blood type', ar: 'فصيلة الدم', o: [['', 'لا أعرف'], ...['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map(x => [x, x] as [string, string])] },
    { k: 'allergies', t: 'text', en: 'Allergies (medicine or food)', ar: 'حساسية من أدوية أو أكل', ph: 'None|لا يوجد' },
  ] },
  { k: 'ops', en: 'Previous operations', ar: 'العمليات السابقة', fields: [
    { k: 'prevOps', t: 'yn', en: 'Have you had any operation before?', ar: 'هل أجريت أي عملية قبل كده؟', req: true, o: YN, full: true },
    { k: 'ops', t: 'ops', en: 'Operations and year', ar: 'العمليات وسنة كل عملية', full: true, show: d => d.prevOps === 'Yes' },
  ] },
  { k: 'history', en: 'Medical history', ar: 'التاريخ المرضي', fields: [
    { k: 'chronicYN', t: 'yn', en: 'Do you have any chronic disease?', ar: 'هل عندك أي أمراض مزمنة؟', req: true, o: YN, full: true, ph: 'e.g. diabetes, blood pressure' },
    { k: 'chronic', t: 'area', en: 'Diseases and the medicines you take', ar: 'الأمراض والأدوية اللي بتاخدها', full: true, show: d => d.chronicYN === 'Yes' },
  ] },
  { k: 'heard', en: 'How did you hear about us?', ar: 'عرفت عننا منين؟', fields: [
    { k: 'heard', t: 'multi', en: '', ar: '', full: true, o: [['Friend', 'صديق / قريب'], ['Facebook', 'فيسبوك'], ['Instagram', 'إنستجرام'], ['TikTok', 'تيك توك'], ['Google search', 'بحث جوجل'], ['Other website', 'موقع آخر'], ['Another doctor', 'طبيب آخر']] },
  ] },
];

export const T = {
  title: { en: 'Patient intake form', ar: 'استمارة تعارف المريض' },
  intro: { en: 'Please fill this form before your first visit. It takes about 3 minutes and saves you time at the clinic.', ar: 'من فضلك املأ الاستمارة دي قبل أول زيارة. هتاخد حوالي 3 دقايق وهتوفر وقتك في العيادة.' },
  required: { en: 'Required', ar: 'مطلوب' },
  consent: { en: 'I confirm the information above is correct, and I agree that the clinic keeps it in my medical file.', ar: 'أقر بأن البيانات دي صحيحة، وموافق إن العيادة تحتفظ بيها في ملفي الطبي.' },
  submit: { en: 'Send form', ar: 'إرسال الاستمارة' },
  sending: { en: 'Sending…', ar: 'جاري الإرسال…' },
  doneT: { en: 'Thank you!', ar: 'شكراً لك!' },
  doneP: { en: 'Your form reached the clinic. The reception team will contact you to confirm your visit.', ar: 'الاستمارة وصلت العيادة. فريق الاستقبال هيتواصل معاك لتأكيد ميعاد الزيارة.' },
  another: { en: 'Fill another form', ar: 'ملء استمارة أخرى' },
  addOp: { en: 'Add operation', ar: 'إضافة عملية' },
  opName: { en: 'Operation', ar: 'العملية' },
  opYear: { en: 'Year', ar: 'السنة' },
  bmi: { en: 'BMI', ar: 'مؤشر كتلة الجسم' },
  errFix: { en: 'Please complete the highlighted fields.', ar: 'من فضلك كمّل الخانات المعلّمة باللون الأحمر.' },
  errPhone: { en: 'Enter a valid mobile number for the country you chose, e.g. 01012345678 for Egypt', ar: 'اكتب رقم موبايل صحيح للدولة اللي اخترتها، مثلاً 01012345678 لمصر' },
  site: { en: 'Visit our website', ar: 'زور موقعنا' },
  siteP: { en: 'Learn more about Dr. Ahmed El Masry, the operations and patient stories.', ar: 'اعرف أكتر عن د. أحمد المصري والعمليات وتجارب المرضى.' },
  errNid: { en: 'National ID must be 14 digits', ar: 'الرقم القومي لازم يكون 14 رقم' },
  errConsent: { en: 'Please tick the confirmation box', ar: 'من فضلك علّم على خانة الإقرار' },
  errSend: { en: 'Could not send. Check your internet and try again.', ar: 'معرفناش نبعت الاستمارة. اتأكد من الإنترنت وجرب تاني.' },
  privacy: { en: 'Your answers go only to the clinic team and are kept private.', ar: 'إجاباتك بتوصل لفريق العيادة بس، ومحفوظة بسرية.' },
  clinic: { en: 'Dr. Ahmed El Masry Clinic', ar: 'عيادة د. أحمد المصري' },
};

export const isEgMobile = (p: string) => /^01[0125]\d{8}$/.test((p || '').replace(/[\s-]/g, ''));
/** Country codes for the mobile field. Egypt first; the patient can pick any other. */
export const COUNTRIES: [string, string, string][] = [['+20', 'Egypt', 'مصر'], ['+966', 'Saudi Arabia', 'السعودية'], ['+971', 'UAE', 'الإمارات'], ['+965', 'Kuwait', 'الكويت'], ['+974', 'Qatar', 'قطر'], ['+973', 'Bahrain', 'البحرين'], ['+968', 'Oman', 'عُمان'],
  ['+962', 'Jordan', 'الأردن'], ['+961', 'Lebanon', 'لبنان'], ['+218', 'Libya', 'ليبيا'], ['+249', 'Sudan', 'السودان'], ['+964', 'Iraq', 'العراق'], ['+963', 'Syria', 'سوريا'], ['+970', 'Palestine', 'فلسطين'], ['+212', 'Morocco', 'المغرب'], ['+216', 'Tunisia', 'تونس'], ['+213', 'Algeria', 'الجزائر'],
  ['+44', 'United Kingdom', 'المملكة المتحدة'], ['+1', 'USA / Canada', 'أمريكا / كندا'], ['+49', 'Germany', 'ألمانيا'], ['+33', 'France', 'فرنسا'], ['+39', 'Italy', 'إيطاليا'], ['+90', 'Turkey', 'تركيا'], ['+61', 'Australia', 'أستراليا']];
/** The mobile as it is saved: Egyptian numbers as 01xxxxxxxxx, any other country as +<code><number>. '' if not valid. */
export function normPhone(cc: string | undefined, raw: string): string {
  const n = String(raw || '').replace(/[^\d+]/g, '');
  if (n.startsWith('+') || n.startsWith('00')) { const full = '+' + n.replace(/^\+|^00/, ''); if (full.startsWith('+20')) return normPhone('+20', full.slice(3)); return /^\+[1-9]\d{6,14}$/.test(full) ? full : ''; }
  const code = cc || '+20';
  if (code === '+20') { const local = n.startsWith('0') ? n : '0' + n; return isEgMobile(local) ? local : ''; }
  const full = code + n.replace(/^0+/, ''); return /^\+[1-9]\d{6,14}$/.test(full) ? full : '';
}
export const bmiOf = (d: any) => { const h = +d.height, w = +d.weight; return h > 50 && w > 20 ? +(w / Math.pow(h / 100, 2)).toFixed(1) : null; };

/** Missing / invalid fields (keys) for a filled form. */
export function validate(d: any): string[] {
  const bad: string[] = [];
  INTAKE.forEach(s => s.fields.forEach(f => {
    if (f.show && !f.show(d)) return;
    const v = d[f.k];
    if (f.req && (v == null || v === '' || (Array.isArray(v) && !v.length))) bad.push(f.k);
  }));
  if (d.phone && !normPhone(d.cc, d.phone)) bad.push('phone');
  if (d.nationalId && !/^\d{14}$/.test(String(d.nationalId).trim())) bad.push('nationalId');
  return [...new Set(bad)];
}

/** Text of an answer for the staff view (English). */
export function answer(f: FDef, d: any): string {
  const v = d?.[f.k];
  if (f.t === 'ops') return Array.isArray(v) && v.length ? v.map((r: any) => r.filter(Boolean).join(' · ')).join('\n') : '';
  if (Array.isArray(v)) return v.join(', ');
  return v == null ? '' : String(v);
}
