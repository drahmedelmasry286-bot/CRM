// Simple Egyptian Arabic for the screens the clinic team uses every day.
// Anything not listed stays in English (names, numbers, medical terms).
export const AR_DICT: Record<string, string> = {
  // menu
  'Today': 'النهارده', 'Reception desk': 'الاستقبال', 'Book a visit': 'احجز زيارة', 'To-do & alerts': 'المطلوب والتنبيهات', 'Stations': 'الأوض',
  'Labs': 'التحاليل', 'InBody': 'الإن بادي', 'Assistant': 'المساعد', 'Nutrition': 'التغذية', 'Patients': 'المرضى', 'Patient files': 'ملفات المرضى',
  'Patient progress': 'متابعة تقدم المرضى', 'Follow-ups due': 'متابعات مستحقة', 'Surgeries': 'العمليات', 'Diet plans': 'الأنظمة الغذائية', 'Online forms': 'الاستمارات أونلاين',
  'Calendar': 'المواعيد', 'Bookings calendar': 'جدول الحجوزات', 'Doctor schedules': 'مواعيد الدكتور', 'Bookings log': 'سجل الحجوزات', 'Money': 'الفلوس', 'Payments': 'المدفوعات',
  'Accounting': 'الحسابات', 'Reports': 'التقارير', 'Dashboard': 'لوحة التحكم', 'Reports & analytics': 'التقارير والتحليلات', 'Admin': 'الإدارة', 'Users & permissions': 'المستخدمين والصلاحيات',
  'Clinic settings': 'إعدادات العيادة', 'Audit log': 'سجل العمليات', "Doctor's room": 'أوضة الدكتور', 'Sign out': 'خروج', 'Clinic management system': 'نظام إدارة العيادة',
  'Collapse menu': 'صغّر القائمة', 'Expand menu': 'كبّر القائمة', 'Switch language': 'تغيير اللغة', 'Notifications': 'الإشعارات', 'No notifications': 'مفيش إشعارات', 'Close': 'إغلاق',
  'Search or jump to…': 'ابحث أو روح لصفحة…', 'New': 'جديد', 'No matches': 'مفيش نتايج', 'Search': 'بحث',
  // roles
  'Sub-admin': 'مساعد إدارة', 'Doctor': 'الدكتور', 'Doctor assistant': 'مساعد الدكتور', 'Nurse': 'تمريض', 'Nurse assistant': 'مساعد تمريض', 'Reception': 'الاستقبال', 'Call agent': 'كول سنتر',
  'Supervisor': 'مشرف', 'Accountant': 'محاسب', 'Marketing': 'تسويق', 'Lab doctor': 'دكتور التحاليل', 'Nutritionist': 'أخصائي التغذية', "Doctor's assistant": 'مساعد الدكتور',
  // teams
  'All teams': 'كل الفرق', 'Consultations': 'الكشف', 'Follow-ups': 'المتابعة', 'Capsule': 'الكبسولة', "Only your team's patients are shown": 'بيظهرلك مرضى فريقك بس',
  // statuses
  'Booked': 'محجوز', 'Confirmed': 'مؤكد', 'Arrived': 'وصل', 'With doctor': 'مع الدكتور', 'Done': 'خلص', 'Cancelled': 'ملغي', 'Rescheduled': 'اتأجل', 'No-show': 'محضرش', 'Pending': 'مستني',
  'To arrive': 'لسه جاي', 'Late': 'متأخر', 'In the clinic': 'في العيادة', 'To pay': 'عليه فلوس', 'Finished': 'خلص', 'Did not come': 'محضرش', 'All': 'الكل',
  'At reception': 'في الاستقبال', 'At reception · send next': 'في الاستقبال · ابعته للي بعده', 'At a station': 'في أوضة', 'Waiting for doctor': 'مستني الدكتور', 'To settle': 'يدفع الباقي',
  'Waiting': 'مستني', 'Skipped': 'اتخطى', 'Inside now': 'جوه دلوقتي', 'Not yet': 'لسه', 'Done outside': 'اتعمل برة', 'Waiting at the door': 'مستني على الباب',
  // reception
  'All visits': 'كل الزيارات', 'More filters': 'فلاتر أكتر', 'All doctors': 'كل الدكاترة', 'All branches': 'كل الفروع', 'Anywhere': 'أي مكان', 'At Labs': 'في التحاليل', 'At InBody': 'في الإن بادي',
  'With the assistant': 'مع المساعد', 'At nutrition': 'في التغذية', 'With nurse': 'مع التمريض', 'All patients': 'كل المرضى', 'First visit': 'أول زيارة', 'Owes money': 'عليه فلوس', 'Has allergy': 'عنده حساسية',
  'Has doctor request': 'عليه طلب من الدكتور', 'Clear filters': 'امسح الفلاتر', 'Time': 'الوقت', 'Patient': 'المريض', 'Visit': 'الزيارة', 'Status': 'الحالة', 'Where now': 'فين دلوقتي',
  'Times & notes ›': 'الأوقات والملاحظات ›', 'Check in': 'تسجيل وصول', 'Book next follow-up': 'احجز المتابعة الجاية', 'Book the capsule day': 'احجز يوم الكبسولة', 'Decision': 'القرار',
  'Hide the map': 'اخفي الخريطة', 'Show the map of the clinic': 'اظهر خريطة العيادة', 'Allergy': 'حساسية', 'Doctor request': 'طلب الدكتور', 'Send to…': 'ابعته لـ…', 'Send to': 'ابعته لـ',
  'No patient matches these filters': 'مفيش مريض بالفلاتر دي', 'No bookings on this day': 'مفيش حجوزات اليوم ده', 'Find a patient by name or mobile': 'دوّر على مريض بالاسم أو الموبايل',
  'Branch': 'الفرع', 'Where': 'فين', 'Flag': 'علامة', 'More': 'المزيد', 'Book': 'احجز', 'Remind tomorrow': 'فكّر حجوزات بكرة',
  "See each station's times and notes": 'شوف أوقات وملاحظات كل أوضة', 'First visit, no doctor yet': 'أول زيارة',
  // map
  'Where the patients are now': 'المرضى فين دلوقتي', 'in the clinic': 'في العيادة', 'still to come': 'لسه جايين', 'inside the room': 'جوه الأوضة', 'waiting at the door': 'مستني على الباب',
  'Arrived · waiting to be sent': 'وصل · مستني يتبعت', 'Dr. Ahmed': 'د. أحمد', 'Pay': 'الدفع', 'Owes money ': 'عليه فلوس', 'Left the clinic': 'مشي من العيادة', 'Finished today': 'خلصوا النهارده',
  'Lab doctor ': 'دكتور التحاليل', 'Scan': 'الوزن والقياس', 'See the route, times and notes': 'شوف المسار والأوقات والملاحظات', 'more': 'كمان',
  // visits
  'New consultations': 'كشف جديد', 'Pre-op': 'قبل العملية', 'Post-op': 'بعد العملية', 'Follow-up + labs': 'متابعة + تحاليل', 'Capsule consultation': 'كشف الكبسولة', 'Take the capsule': 'أخد الكبسولة',
  'Capsule follow-up': 'متابعة الكبسولة', 'Consultation': 'كشف', 'Follow-up': 'متابعة', 'Surgery': 'عملية', 'Session': 'جلسة', 'Sessions': 'الجلسات',
  'New patient · first consultation': 'مريض جديد · أول كشف', 'New consultation': 'كشف جديد', 'Pre-op follow-up': 'متابعة قبل العملية', 'Post-op follow-up': 'متابعة بعد العملية',
  'Post-op follow-up + labs': 'متابعة بعد العملية + تحاليل', 'Nutrition follow-up': 'متابعة تغذية', 'Follow-up · nutrition only': 'متابعة · تغذية بس', 'Capsule · taking the capsule': 'الكبسولة · أخد الكبسولة',
  'Capsule · first visit (labs & medicines)': 'الكبسولة · أول زيارة (تحاليل وأدوية)', 'Before surgery: InBody, assistant, then Dr. Ahmed': 'قبل العملية: إن بادي، المساعد، وبعدين د. أحمد',
  'After the follow-up year: InBody and nutrition': 'بعد سنة المتابعة: إن بادي وتغذية', 'The patient comes to take the capsule with Dr. Ahmed': 'المريض بييجي ياخد الكبسولة مع د. أحمد',
  'After the capsule: InBody and nutrition': 'بعد الكبسولة: إن بادي وتغذية', 'Consultations & follow-ups': 'كشف ومتابعات',
  // book
  'Who is the patient?': 'مين المريض؟', 'Open file →': 'افتح الملف ←', 'Last visit': 'آخر زيارة', 'Next booking': 'الحجز الجاي', 'What visit?': 'زيارة إيه؟', 'Suggested': 'مقترح',
  'Book a surgery': 'احجز عملية', 'Doctor, hospital and date': 'الدكتور والمستشفى والميعاد', 'Branch and day': 'الفرع واليوم', 'Hour': 'الساعة', 'Free': 'فاضي', 'Chosen': 'اخترته', 'Booking': 'الحجز',
  'Route': 'المسار', 'Day': 'اليوم', 'Send the confirmation on WhatsApp': 'ابعت التأكيد على واتساب', 'Confirm booking': 'أكّد الحجز', 'Comes for': 'جاي علشان', 'Choose…': 'اختار…',
  'Female': 'أنثى', 'Male': 'ذكر', 'Yes': 'أيوه', 'No': 'لأ', 'Cancel': 'إلغاء', 'Open the file': 'افتح الملف', 'None yet': 'لسه مفيش', 'None': 'مفيش', 'Full': 'مليان', 'Choose': 'اختار',
  'Surgery consultation': 'كشف عملية', 'The capsule': 'الكبسولة', 'Follow-up after a surgery': 'متابعة بعد عملية', 'Surgery done *': 'العملية اللي اتعملت *', 'Surgery date *': 'تاريخ العملية *',
  'Full name *': 'الاسم بالكامل *', 'Mobile *': 'الموبايل *', 'Gender': 'النوع', 'Age': 'السن', 'Job': 'الشغل', 'Email': 'الإيميل', 'Heard about us from *': 'عرفنا منين *',
  'Operations before?': 'عمل عمليات قبل كده؟', 'Chronic diseases?': 'أمراض مزمنة؟', 'Which operations': 'عمليات إيه', 'Diseases and medicines': 'الأمراض والأدوية', 'New patient file': 'ملف مريض جديد',
  'Note (optional)': 'ملاحظة (اختياري)', 'Next follow-up in the plan:': 'المتابعة الجاية في الخطة:', 'This patient is followed by the': 'المريض ده تبع فريق', 'team.': '.',
  'Capsule · new': 'الكبسولة · جديد', 'Capsule · ready to take it': 'الكبسولة · جاهز ياخدها', 'Capsule taken': 'خد الكبسولة', 'Sun': 'الحد', 'Mon': 'الاتنين', 'Tue': 'التلات', 'Wed': 'الأربع', 'Thu': 'الخميس', 'Fri': 'الجمعة', 'Sat': 'السبت',
  'Friend': 'صاحب', 'Facebook': 'فيسبوك', 'Instagram': 'إنستجرام', 'Google search': 'جوجل', 'Other website': 'موقع تاني', 'Other doctor': 'دكتور تاني', 'TikTok': 'تيك توك', 'Call': 'مكالمة', 'Walk-in': 'جه من الشارع',
  // check-in & pay
  'Pay on arrival': 'الدفع أول ما يوصل', 'Total': 'الإجمالي', 'Paid now': 'دفع دلوقتي', "It stays on the patient's account to collect later": 'هتفضل على حسابه وتتحصل بعدين',
  'Send the patient to': 'ابعت المريض لـ', 'Next': 'التالي', 'Waiting area': 'الانتظار', 'Send later': 'ابعته بعدين', 'The patient did the labs outside and brought the results': 'المريض عمل التحاليل برة وجاب النتايج',
  'Consultation (swallowable gastric balloon)': 'الكبسولة', 'InBody scan': 'إن بادي', 'Follow-up visit': 'زيارة متابعة', 'Cash': 'كاش', 'Card': 'فيزا', 'Bank transfer': 'تحويل بنكي',
  'Station': 'الأوضة', 'Went in': 'دخل', 'Left': 'خرج', 'By': 'مين', 'Note': 'ملاحظة', 'No route for this visit.': 'مفيش مسار للزيارة دي.',
  // stations & doctor
  'Lab sheet': 'شيت التحاليل', 'Enter InBody': 'سجّل الإن بادي', 'Post-op visit': 'زيارة بعد العملية', 'Diet plan': 'النظام الغذائي', 'Needs Dr. Ahmed': 'محتاج د. أحمد', 'Call in': 'ادخّله',
  'Skip': 'تخطي', 'Take now': 'خده دلوقتي', 'Patient left': 'المريض خرج', 'With you now': 'معاك دلوقتي', 'Waiting for you, in turn': 'مستنيينك بالدور', 'Done today': 'خلصوا النهارده',
  'Save · patient left': 'حفظ · المريض خرج', 'Save': 'حفظ', 'Questionnaire': 'الاستبيان', 'Nutrition sheet': 'شيت التغذية', 'Hide': 'اخفي', 'Show': 'اظهر', 'Station note': 'ملاحظة الأوضة',
  'Show the others': 'اظهر الباقيين', 'Running late': 'متأخر', 'No patients today': 'مفيش مرضى النهارده', 'Call in now': 'ادخّله دلوقتي', 'Finish visit': 'خلّص الزيارة', 'Prescription': 'روشتة',
  'Ask / note to team': 'اطلب / ملاحظة للفريق', 'Full file': 'الملف كامل', 'From the team today': 'من الفريق النهارده', 'With you': 'معاك', 'Ready for you': 'جاهزين ليك', 'In the clinic, at another room': 'في العيادة، في أوضة تانية',
  'Not arrived yet': 'لسه موصلش', 'No one ready yet': 'لسه محدش جاهز', 'Room is free': 'الأوضة فاضية', 'Ask / note': 'اطلب / ملاحظة', 'Got it': 'تمام', 'Send': 'ابعت', 'Ask for': 'اطلب',
  'Today\'s visit': 'زيارة النهارده', "Assistant's questionnaire": 'استبيان المساعد', 'Not filled yet': 'لسه متملاش', 'No lab sheet yet': 'لسه مفيش تحاليل', 'Last nutrition visit': 'آخر زيارة تغذية',
  'Requests & team notes': 'الطلبات وملاحظات الفريق', 'All comments': 'كل التعليقات', 'Note to team': 'ملاحظة للفريق', 'Open patient': 'افتح المريض',
  // patient file
  'Summary': 'الملخص', 'Visits': 'الزيارات', 'Medical': 'الطبي', 'Notes & files': 'الملاحظات والملفات', 'WhatsApp': 'واتساب', 'Take a payment': 'استلم فلوس', 'Edit patient details': 'عدّل بيانات المريض',
  'From the team': 'من الفريق', 'Weight': 'الوزن', 'BMI': 'مؤشر الكتلة', 'Allergies': 'الحساسية', 'Chronic': 'مزمن', 'File': 'الملف', 'Patient not found.': 'المريض مش موجود.', 'Back to patients': 'ارجع للمرضى',
  'InBody & photos': 'الإن بادي والصور', 'Prescriptions & notes': 'الروشتات والملاحظات', 'Intake': 'استمارة التعارف', 'Weight sheet': 'شيت الوزن', 'Lab follow-up': 'متابعة التحاليل',
  // summary & progress
  'Surgery journey': 'رحلة العملية', 'Capsule journey': 'رحلة الكبسولة', 'done': 'خلص', 'Reached': 'وصل لحد', 'Next step': 'الخطوة الجاية', 'Follow-ups ': 'المتابعات', 'Not started': 'لسه مبدأش',
  'After the consultation': 'بعد الكشف', 'Surgery money': 'فلوس العملية', 'Missing or late': 'ناقص أو متأخر', 'Open the medical sheets': 'افتح الشيتات الطبية', 'Step': 'الخطوة', 'Date': 'التاريخ',
  'Booked / in progress': 'محجوز / شغال', 'Due now': 'مستحق دلوقتي', 'Missed': 'فاته', 'Missing': 'ناقص', 'Later': 'بعدين', 'Nothing left': 'مفيش حاجة باقية', 'Nothing': 'مفيش', 'Nothing booked': 'مفيش حجز',
  'Change': 'غيّر', 'Where they are': 'وصلوا لفين', 'Never came': 'مجاش خالص', 'No patients here': 'مفيش مرضى هنا', 'Missing something': 'ناقصهم حاجة', 'Deciding (3 months)': 'بيفكروا (3 شهور)',
  'Not regular': 'مش منتظم', 'Regular': 'منتظم', 'Stopped coming': 'بطّل ييجي', 'Name, phone or file number': 'الاسم أو التليفون أو رقم الملف', 'Start': 'البداية', 'File opened': 'اتفتح الملف',
  'Consultation with Dr. Ahmed': 'الكشف مع د. أحمد', 'First labs': 'أول تحاليل', 'Assistant questionnaire': 'استبيان المساعد', 'Surgery booked': 'العملية اتحجزت', 'Half of the surgery price': 'نص تمن العملية',
  'Surgery fully paid': 'العملية اتدفعت كلها', 'Pre-op visit': 'زيارة قبل العملية', 'Follow-ups after surgery': 'المتابعات بعد العملية', 'Medicines written': 'الأدوية اتكتبت', 'Capsule day booked': 'يوم الكبسولة اتحجز',
  'Follow-ups after the capsule': 'المتابعات بعد الكبسولة', 'Week 1': 'أسبوع 1', 'Week 2': 'أسبوع 2', 'Month 1': 'شهر 1', 'Month 2': 'شهر 2', 'Month 3': 'شهر 3', 'Month 4': 'شهر 4',
  'Month 6 + labs': 'شهر 6 + تحاليل', 'Month 9': 'شهر 9', 'Year 1 + labs': 'سنة + تحاليل', 'Thinking about it': 'بيفكر', 'Not decided yet': 'لسه مقررش', 'Chose surgery': 'اختار العملية', 'Chose the capsule': 'اختار الكبسولة',
  'Not doing it': 'مش هيعمل', '3 months passed': 'عدّت الـ 3 شهور', 'Fully paid': 'اتدفع كله', 'Half paid · rest on surgery day': 'دفع النص · الباقي يوم العملية', 'Deposit paid': 'دفع العربون', 'Part of the deposit': 'دفع جزء من العربون',
  'Nothing paid yet': 'لسه مدفعش', 'Interested, will tell us': 'مهتم، هيبلغنا', 'No answer yet': 'لسه مردّش', 'Prefers the capsule': 'عايز الكبسولة', 'Will not do it': 'مش هيعمل',
  'Regular · came to every follow-up': 'منتظم · جه كل المتابعات', 'Booked / in progress ': 'محجوز', 'with labs': 'مع تحاليل', 'booked': 'محجوز', 'missed': 'فاته', 'due now · not booked': 'مستحق · مش محجوز',
  'not booked': 'مش محجوز', 'no lab results in the file': 'مفيش نتايج تحاليل في الملف', 'at the consultation': 'في الكشف', 'no InBody yet': 'لسه مفيش إن بادي', 'not filled': 'متملاش',
  'no surgery date yet': 'لسه مفيش ميعاد عملية', 'after booking the surgery': 'بعد حجز العملية', 'before the surgery day': 'قبل يوم العملية', 'the rest on surgery day': 'الباقي يوم العملية', 'before the surgery': 'قبل العملية',
  'no pre-op visit': 'مفيش زيارة قبل العملية', 'chose surgery': 'اختار العملية', 'book the day to take the capsule': 'احجز يوم أخد الكبسولة', 'no prescription yet': 'لسه مفيش روشتة', 'by Dr. Ahmed at the consultation': 'د. أحمد في الكشف',
  'Capsule consultation ': 'كشف الكبسولة', 'Medicines': 'الأدوية', 'Not doing it ': 'مش هيعمل',
  // patients list
  'New patient': 'مريض جديد', 'Opened any time': 'أي وقت', 'Opened this month': 'الشهر ده', 'Last 30 days': 'آخر 30 يوم', 'Last 90 days': 'آخر 90 يوم', 'Balance': 'الرصيد', 'No patients match': 'مفيش مرضى',
  'Yesterday': 'امبارح', 'Tomorrow': 'بكرة', 'All files': 'كل الملفات', 'Need attention': 'محتاجين متابعة', 'With balance': 'عليهم فلوس', 'Stage': 'المرحلة', 'Next visit': 'الزيارة الجاية', 'Overdue': 'متأخر',
  'Name, phone, file number or national ID': 'الاسم أو التليفون أو رقم الملف أو الرقم القومي', 'Surgery booked ': 'العملية اتحجزت',
  // decision modal
  'Decision · ': 'القرار · ', 'Note ': 'ملاحظة',
  // misc
  'Loading…': 'بيحمّل…', 'Sign in': 'دخول', 'Password': 'كلمة السر', 'Signing in…': 'بيدخل…', 'Wrong email or password.': 'الإيميل أو كلمة السر غلط.', 'Previous day': 'اليوم اللي قبله', 'Next day': 'اليوم اللي بعده', 'Pick a date': 'اختار تاريخ',
  'Confirm': 'تأكيد', 'Reschedule': 'تأجيل', 'Cancel visit': 'إلغاء الزيارة', 'Send in': 'دخّله', 'When': 'إمتى', 'Room': 'الأوضة', 'History': 'السجل', 'Open patient file →': 'افتح ملف المريض ←', 'Recent patients': 'آخر المرضى',
  'Create a new file': 'افتح ملف جديد', 'Print': 'طباعة', 'Send on WhatsApp': 'ابعت على واتساب', 'Post': 'نشر', 'Delete': 'مسح', 'Save changes': 'حفظ التعديلات', 'Mobile': 'الموبايل', 'Full name': 'الاسم بالكامل',
  'Date of birth': 'تاريخ الميلاد', 'National ID': 'الرقم القومي', 'Address': 'العنوان', 'For': 'لـ', 'Everyone': 'الكل', 'Comment': 'تعليق', 'Plan': 'الخطة', 'Amount': 'المبلغ', 'Method': 'طريقة الدفع',
  'Due now & overdue': 'مستحق ومتأخر', 'Coming up': 'جاي قريب', 'Already booked': 'محجوز', 'Reminder': 'تذكير', 'Due date': 'الميعاد', 'Find a patient': 'دوّر على مريض', 'Sent': 'اتبعت', 'Month': 'الشهر',
  'Payment plan': 'طريقة الدفع', 'Deposit, then the rest': 'عربون وبعدين الباقي', 'Deposit, half, then the rest': 'عربون، نص، وبعدين الباقي', 'All at once': 'مرة واحدة', 'Deposit (EGP)': 'العربون (جنيه)',
  'Deposit now, the rest before the surgery': 'العربون دلوقتي والباقي قبل العملية', 'Deposit now, up to half before the surgery, the rest on the surgery day': 'العربون دلوقتي، لحد النص قبل العملية، والباقي يوم العملية',
  'The full price now': 'السعر كله دلوقتي', 'Deposit · now': 'العربون · دلوقتي', 'Up to half · before the surgery': 'لحد النص · قبل العملية', 'The rest · on the surgery day': 'الباقي · يوم العملية', 'The rest · before the surgery': 'الباقي · قبل العملية',
  'Paid in one go': 'اتدفع مرة واحدة', 'Half to be paid by': 'النص يتدفع قبل', 'Surgery team': 'فريق العملية', 'Pre-surgery checklist': 'قائمة قبل العملية', 'Discount': 'خصم', 'Hospital': 'المستشفى', 'Day & time': 'اليوم والوقت',
  'not recorded': 'مش متسجلة', 'years': 'سنة', 'kg': 'كجم', 'questionnaire, labs, nutrition, requests and notes': 'الاستبيان والتحاليل والتغذية والطلبات والملاحظات', 'Capsule patient': 'مريض كبسولة', 'plan: deposit → the rest before surgery': 'الخطة: عربون ← الباقي قبل العملية', 'plan: deposit → half → rest on surgery day': 'الخطة: عربون ← النص ← الباقي يوم العملية', 'plan: paid in one go': 'الخطة: مرة واحدة',
  'came': 'وصل', 'late': 'متأخر', 'next': 'التالي', 'Collect': 'حصّل', 'min': 'دقيقة', 'Remind tomorrow (': 'فكّر حجوزات بكرة (', 'Decision:': 'القرار:', 'Decision note:': 'ملاحظة القرار:', 'Consultations team': 'فريق الكشف', 'Follow-ups team': 'فريق المتابعة', 'Capsule team': 'فريق الكبسولة', 'Missing or late (': 'ناقص أو متأخر (', 'paid of': 'مدفوع من', 'deposit': 'العربون',
  'Reception team': 'فريق الاستقبال', 'All teams (head of reception)': 'كل الفرق (مسؤول الاستقبال)', 'Consultations (الكشف)': 'الكشف', 'Follow-ups (المتابعة)': 'المتابعة', 'Capsule (الكبسولة)': 'الكبسولة',
};

const WD: Record<string, string> = { Sun: 'الحد', Mon: 'الاتنين', Tue: 'التلات', Wed: 'الأربع', Thu: 'الخميس', Fri: 'الجمعة', Sat: 'السبت' };
const MO: Record<string, string> = { Jan: 'يناير', Feb: 'فبراير', Mar: 'مارس', Apr: 'أبريل', May: 'مايو', Jun: 'يونيو', Jul: 'يوليو', Aug: 'أغسطس', Sep: 'سبتمبر', Oct: 'أكتوبر', Nov: 'نوفمبر', Dec: 'ديسمبر' };
const one = (s: string) => AR_DICT[s] ?? AR_DICT[s + ' '];

/** Patterns for text built from pieces (names of rooms, numbers, dates). */
const RX: [RegExp, (m: RegExpMatchArray) => string | null][] = [
  [/^(Sun|Mon|Tue|Wed|Thu|Fri|Sat) (\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)( \d{4})?$/, m => `${WD[m[1]]} ${m[2]} ${MO[m[3]]}${m[4] || ''}`],
  [/^(\d{1,2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)$/, m => `${m[1]} ${MO[m[2]]}`],
  [/^\((?:(today)|(\d+) days ago)\)$/, m => m[1] ? '(النهارده)' : `(من ${m[2]} يوم)`],
  [/^(\d+) days ago$/, m => `من ${m[1]} يوم`], [/^(\d+) days left$/, m => `فاضل ${m[1]} يوم`], [/^until (.+)$/, m => `لحد ${tr(m[1]) ?? m[1]}`], [/^ended (.+)$/, m => `خلص ${tr(m[1]) ?? m[1]}`],
  [/^Send to (.+?)…$/, m => one(m[1]) ? `ابعته لـ ${one(m[1])}…` : null], [/^Check in & send to (.+)$/, m => one(m[1]) ? `تسجيل وصول وابعته لـ ${one(m[1])}` : null],
  [/^Back at reception · next (.+)$/, m => `رجع للاستقبال · التالي ${one(m[1]) ?? m[1]}`], [/^next ➜ (.+)$/, m => `التالي ➜ ${one(m[1]) ?? m[1]}`],
  [/^In (.+)$/, m => one(m[1]) ? `في ${one(m[1])}` : null], [/^Waiting for (.+)$/, m => one(m[1]) ? `مستني ${one(m[1])}` : null],
  [/^Your team: (.+)$/, m => `فريقك: ${one(m[1]) ?? m[1]}`], [/^(.+) team$/, m => one(m[1]) ? `فريق ${one(m[1])}` : null],
  [/^Collect (.+)$/, m => `حصّل ${m[1]}`], [/^In clinic (.+)$/, m => `في العيادة من ${m[1].replace('min', 'دقيقة').replace(' h', ' ساعة')}`], [/^Spent (.+)$/, m => `قعد ${m[1].replace('min', 'دقيقة').replace(' h', ' ساعة')}`],
  [/^came (\d\d:\d\d)$/, m => `وصل ${m[1]}`], [/^(\d+) free$/, m => `${m[1]} فاضي`], [/^Remind tomorrow \((\d+)\)$/, m => `فكّر حجوزات بكرة (${m[1]})`],
  [/^Deposit ([\d,]+) EGP$/, m => `العربون ${m[1]} جنيه`], [/^Post-op · day (\d+)$/, m => `بعد العملية · يوم ${m[1]}`],
  [/^(\d+) min$/, m => `${m[1]} دقيقة`], [/^(\d+) h(?: (\d+) min)?$/, m => `${m[1]} ساعة${m[2] ? ` و ${m[2]} دقيقة` : ''}`], [/^· (.+)$/, m => { const x = tr(m[1]); return x ? '· ' + x : null; }], [/^(\d+) items?$/, m => `${m[1]} حاجة`], [/^Missing or late \((\d+)\)$/, m => `ناقص أو متأخر (${m[1]})`],
];

/** Translate one piece of text; null when there is nothing for it. */
export function tr(raw: string): string | null {
  const s = raw.trim(); if (!s || !/[A-Za-z]/.test(s)) return null;
  const d = one(s); if (d) return d;
  for (const [re, f] of RX) { const m = s.match(re); if (m) { const r = f(m); if (r) return r; } }
  // a phrase with a tail mark: "Labs ›", "Notes:", "Book →"
  const t = s.match(/^(.*?)(\s*[:›→…*]+)$/); if (t && one(t[1])) return one(t[1]) + t[2].replace('→', '←');
  // parts joined with · or arrows
  for (const sep of [' · ', ' → ', ' ➜ ', ', ']) if (s.includes(sep)) { let any = false; const out = s.split(sep).map(p => { const x = tr(p); if (x) any = true; return x ?? p; }); if (any) return out.join(sep === ' → ' ? ' ← ' : sep); }
  return null;
}
