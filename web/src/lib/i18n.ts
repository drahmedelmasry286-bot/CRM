export const AR: Record<string, string> = {
  'Overview': 'نظرة عامة', 'Leads & marketing': 'العملاء المحتملين والتسويق', 'Patients': 'المرضى', 'Clinic operations': 'تشغيل العيادة', 'Finance': 'الماليات', 'Administration': 'الإدارة',
  'Dashboard': 'لوحة التحكم', 'Action center': 'المطلوب مني', 'Reports': 'التقارير', 'Leads & calls': 'العملاء والمكالمات', 'Lead operations': 'توزيع العملاء', 'WhatsApp': 'واتساب',
  'Patient files': 'ملفات المرضى', 'Follow-up': 'المتابعة', 'Appointments': 'المواعيد', 'Doctor schedules': 'مواعيد الدكاترة', 'Users & permissions': 'المستخدمين والصلاحيات', 'WhatsApp templates': 'قوالب واتساب', 'Reports & analytics': 'التقارير والتحليلات', 'Reception': 'الاستقبال', 'Doctor queue': 'دور الدكتور', 'Sessions': 'الجلسات', 'Surgeries': 'العمليات',
  'Invoices & payments': 'الفواتير والمدفوعات', 'Accounting': 'الحسابات', 'Users': 'المستخدمين', 'Clinic settings': 'إعدادات العيادة', 'Audit log': 'سجل العمليات',
  'Sign out': 'تسجيل الخروج', 'Search patients or leads': 'ابحث عن مريض أو عميل', 'Clinic management system': 'نظام إدارة العيادة',
};
export const t = (lang: string, s: string) => lang === 'ar' ? AR[s] || s : s;
