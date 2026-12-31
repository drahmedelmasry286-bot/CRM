import type { Role } from './types';
export interface NavItem { id: string; label: string; roles: Role[]; path: string; icon: string; hide?: boolean }
export const NAV: (NavItem | { sec: string })[] = [
  { sec: 'Today' },
  { id: 'reception', label: 'Reception desk', path: '/reception', icon: 'reception', roles: ['admin','subadmin','reception'] },
  { id: 'book', label: 'Book a visit', path: '/book', icon: 'calendar', roles: ['admin','subadmin','reception','agent','supervisor'] },
  { id: 'queue', label: "Doctor's room", path: '/queue', icon: 'queue', roles: ['admin','subadmin','doctor','drassist','nurse'] },
  { id: 'action', label: 'To-do & alerts', path: '/action', icon: 'action', roles: ['admin','subadmin','agent','supervisor','reception','doctor','drassist','nutrition','nurse','nurseassist','accountant','marketing','lab'] },
  { sec: 'Stations' },
  { id: 'st_lab', label: 'Labs', path: '/labs', icon: 'drop', roles: ['admin','subadmin','lab'] },
  { id: 'st_inbody', label: 'InBody', path: '/inbody', icon: 'scale', roles: ['admin','subadmin','drassist','nurse','nurseassist'] },
  { id: 'st_assistant', label: 'Assistant', path: '/assistant', icon: 'note', roles: ['admin','subadmin','drassist'] },
  { id: 'st_nutrition', label: 'Nutrition', path: '/nutrition', icon: 'pill', roles: ['admin','subadmin','nutrition'] },
  { id: 'stations', hide: true, label: 'Stations', path: '/stations', icon: 'activity', roles: ['admin','subadmin','drassist','nutrition','nurse','nurseassist','lab'] },
  { sec: 'Patients' },
  { id: 'patients', label: 'Patient files', path: '/patients', icon: 'patients', roles: ['admin','subadmin','reception','doctor','drassist','nutrition','nurse','nurseassist','lab'] },
  { id: 'progress', label: 'Patient progress', path: '/progress', icon: 'activity', roles: ['admin','subadmin','reception','doctor','drassist','supervisor'] },
  { id: 'due', label: 'Follow-ups due', path: '/due', icon: 'followups', roles: ['admin','subadmin','reception','agent','supervisor','doctor'] },
  { id: 'surgeries', label: 'Surgeries', path: '/surgeries', icon: 'surgeries', roles: ['admin','subadmin','reception','doctor','accountant'] },
  { id: 'diets', label: 'Diet plans', path: '/diets', icon: 'pill', roles: ['admin','subadmin','doctor','drassist','nutrition','nurse','nurseassist','reception'] },
  { id: 'forms', label: 'Online forms', path: '/form-submissions', icon: 'note', roles: ['admin','subadmin','reception','forms'] },
  { sec: 'Calendar' },
  { id: 'calendar', label: 'Bookings calendar', path: '/appointments', icon: 'calendar', roles: ['admin','subadmin','agent','supervisor','reception','doctor','drassist','nutrition'] },
  { id: 'schedules', label: 'Doctor schedules', path: '/schedules', icon: 'schedule', roles: ['admin','subadmin','reception','doctor','drassist','nutrition','supervisor','agent'] },
  { id: 'bookingslog', label: 'Bookings log', path: '/bookings-log', icon: 'audit', roles: ['admin','subadmin','reception','supervisor','agent'] },
  { sec: 'Money' },
  { id: 'payments', label: 'Payments', path: '/payments', icon: 'payments', roles: ['admin','subadmin','reception','accountant'] },
  { id: 'accounting', label: 'Accounting', path: '/accounting', icon: 'accounting', roles: ['admin','subadmin','accountant'] },
  { sec: 'Reports' },
  { id: 'dashboard', label: 'Dashboard', path: '/', icon: 'dashboard', roles: ['admin','subadmin','agent','supervisor','doctor','accountant','marketing'] },
  { id: 'reports', label: 'Reports & analytics', path: '/reports', icon: 'reports', roles: ['admin','subadmin','supervisor','marketing','accountant'] },
  { sec: 'Admin' },
  { id: 'users', label: 'Users & permissions', path: '/users', icon: 'users', roles: ['admin'] },
  { id: 'settings', label: 'Clinic settings', path: '/settings', icon: 'settings', roles: ['admin'] },
  { id: 'audit', label: 'Audit log', path: '/audit', icon: 'audit', roles: ['admin'] },
  // hidden for now (pages still work by link)
  { id: 'leads', hide: true, label: 'Leads & calls', path: '/leads', icon: 'leads', roles: ['admin','subadmin','agent','supervisor','marketing','reception'] },
  { id: 'leadops', hide: true, label: 'Lead operations', path: '/lead-ops', icon: 'leadops', roles: ['admin','subadmin','supervisor','agent','reception'] },
  { id: 'whatsapp', hide: true, label: 'WhatsApp templates', path: '/whatsapp', icon: 'whatsapp', roles: ['admin','subadmin','supervisor','marketing','reception'] },
  { id: 'followups', hide: true, label: 'Follow-up', path: '/followups', icon: 'followups', roles: ['admin','subadmin','agent','supervisor','doctor','reception'] },
  { id: 'sessions', hide: true, label: 'Sessions', path: '/sessions', icon: 'sessions', roles: ['admin','subadmin','reception','doctor','accountant','nurse'] },
];
export const pagesFor = (r: Role) => (NAV.filter(n => 'id' in n) as NavItem[]).filter(n => n.roles.includes(r));
export const MONEY_ROLES: Role[] = ['admin','subadmin','reception','accountant','supervisor'];
export const CLINICAL_ROLES: Role[] = ['admin','subadmin','doctor','drassist','nurse','nurseassist','lab','nutrition'];
export const CLINICAL_WRITE: Role[] = ['admin','subadmin','doctor','drassist','nurse','nutrition'];
export const ROLE_LABEL: Record<Role, string> = { admin: 'Admin', subadmin: 'Sub-admin', doctor: 'Doctor', drassist: 'Doctor assistant', nurse: 'Nurse', nurseassist: 'Nurse assistant', reception: 'Reception', agent: 'Call agent', supervisor: 'Supervisor', accountant: 'Accountant', marketing: 'Marketing', forms: 'Forms only', lab: 'Lab doctor', nutrition: 'Nutritionist' };
