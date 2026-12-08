import type { Role } from './types';
export interface NavItem { id: string; label: string; roles: Role[]; path: string; icon: string; hide?: boolean }
export const NAV: (NavItem | { sec: string })[] = [
  { sec: 'Overview' },
  { id: 'dashboard', label: 'Dashboard', path: '/', icon: 'dashboard', roles: ['admin','subadmin','agent','supervisor','reception','doctor','accountant','marketing'] },
  { id: 'action', label: 'Action center', path: '/action', icon: 'action', roles: ['admin','subadmin','agent','supervisor','reception','doctor','drassist','nurse','nurseassist','accountant','marketing','lab'] },
  { id: 'reports', label: 'Reports & analytics', path: '/reports', icon: 'reports', roles: ['admin','subadmin','supervisor','marketing','accountant'] },
  { sec: 'Leads & marketing' },
  { id: 'leads', label: 'Leads & calls', path: '/leads', icon: 'leads', roles: ['admin','subadmin','agent','supervisor','marketing','reception'] },
  { id: 'leadops', label: 'Lead operations', path: '/lead-ops', icon: 'leadops', roles: ['admin','subadmin','supervisor','agent','reception'] },
  { id: 'whatsapp', label: 'WhatsApp templates', path: '/whatsapp', icon: 'whatsapp', roles: ['admin','subadmin','supervisor','marketing','reception'] },
  { sec: 'Patients' },
  { id: 'patients', label: 'Patient files', path: '/patients', icon: 'patients', roles: ['admin','subadmin','reception','doctor','drassist','nurse','nurseassist','lab'] },
  { id: 'forms', label: 'Form submissions', path: '/form-submissions', icon: 'note', roles: ['admin','subadmin','reception','forms'] },
  { id: 'followups', hide: true, label: 'Follow-up', path: '/followups', icon: 'followups', roles: ['admin','subadmin','agent','supervisor','doctor','reception'] },
  { sec: 'Clinic operations' },
  { id: 'calendar', label: 'Appointments', path: '/appointments', icon: 'calendar', roles: ['admin','subadmin','agent','supervisor','reception','doctor','drassist'] },
  { id: 'sessions', label: 'Sessions', path: '/sessions', icon: 'sessions', roles: ['admin','subadmin','reception','doctor','accountant','nurse'] },
  { id: 'surgeries', label: 'Surgeries', path: '/surgeries', icon: 'surgeries', roles: ['admin','subadmin','reception','doctor','accountant'] },
  { id: 'diets', label: 'Diet plans', path: '/diets', icon: 'pill', roles: ['admin','subadmin','doctor','drassist','nurse','nurseassist','reception'] },
  { id: 'stations', label: 'Station queue', path: '/stations', icon: 'activity', roles: ['admin','subadmin','reception','doctor','drassist','nurse','nurseassist','lab'] },
  { id: 'bookingslog', label: 'Bookings log', path: '/bookings-log', icon: 'audit', roles: ['admin','subadmin','reception','supervisor','agent'] },
  { id: 'queue', label: 'Doctor queue', path: '/queue', icon: 'queue', roles: ['admin','subadmin','doctor','drassist','nurse'] },
  { id: 'schedules', label: 'Doctor schedules', path: '/schedules', icon: 'schedule', roles: ['admin','subadmin','reception','doctor','drassist','supervisor','agent'] },
  { id: 'reception', label: 'Reception', path: '/reception', icon: 'reception', roles: ['admin','subadmin','reception'] },
  { sec: 'Finance' },
  { id: 'payments', label: 'Invoices & payments', path: '/payments', icon: 'payments', roles: ['admin','subadmin','reception','accountant'] },
  { id: 'accounting', label: 'Accounting', path: '/accounting', icon: 'accounting', roles: ['admin','subadmin','accountant'] },
  { sec: 'Administration' },
  { id: 'users', label: 'Users & permissions', path: '/users', icon: 'users', roles: ['admin'] },
  { id: 'settings', label: 'Clinic settings', path: '/settings', icon: 'settings', roles: ['admin'] },
  { id: 'audit', label: 'Audit log', path: '/audit', icon: 'audit', roles: ['admin'] },
];
export const pagesFor = (r: Role) => (NAV.filter(n => 'id' in n) as NavItem[]).filter(n => n.roles.includes(r));
export const MONEY_ROLES: Role[] = ['admin','subadmin','reception','accountant','supervisor'];
export const CLINICAL_ROLES: Role[] = ['admin','subadmin','doctor','drassist','nurse','nurseassist','lab'];
export const CLINICAL_WRITE: Role[] = ['admin','subadmin','doctor','drassist','nurse'];
export const ROLE_LABEL: Record<Role, string> = { admin: 'Admin', subadmin: 'Sub-admin', doctor: 'Doctor', drassist: 'Doctor assistant', nurse: 'Nurse', nurseassist: 'Nurse assistant', reception: 'Reception', agent: 'Call agent', supervisor: 'Supervisor', accountant: 'Accountant', marketing: 'Marketing', forms: 'Forms only', lab: 'Lab doctor' };
