import { CLINICAL_ROLES, CLINICAL_WRITE, MONEY_ROLES, NAV, type NavItem } from './nav';
import type { Role } from './types';

export const CAPS: [string, string][] = [
  ['patients.create', 'Create patient files'], ['medical.view', 'See medical forms, labs, medications and doctor notes'], ['medical.edit', 'Fill and edit medical forms'],
  ['rx.write', 'Write prescriptions'], ['money.view', 'See prices, invoices and balances'], ['money.collect', 'Record payments'], ['discount.approve', 'Approve discounts and refunds'],
  ['phone.view', 'See full phone numbers'], ['leads.all', 'See all leads, not only their own'], ['leads.assign', 'Assign and reassign leads'], ['own.only', 'Limited to patients of their linked doctor'],
  ['print', 'Print forms and prescriptions'], ['export', 'Export data'], ['settings.edit', 'Change clinic settings'], ['users.manage', 'Manage users, roles and permissions'],
];
const ON: Record<string, string[]> = {
  admin: CAPS.map(c => c[0]).filter(k => k !== 'own.only'),
  subadmin: ['patients.create', 'medical.view', 'money.view', 'money.collect', 'discount.approve', 'phone.view', 'leads.all', 'leads.assign', 'print', 'export', 'settings.edit'],
  doctor: ['patients.create', 'medical.view', 'medical.edit', 'rx.write', 'phone.view', 'own.only', 'print'],
  drassist: ['patients.create', 'medical.view', 'medical.edit', 'phone.view', 'own.only', 'print'],
  nurse: ['medical.view', 'medical.edit', 'phone.view', 'print'], nurseassist: ['medical.view'],
  reception: ['patients.create', 'money.view', 'money.collect', 'phone.view', 'leads.all', 'leads.assign', 'print'], agent: ['phone.view'],
  supervisor: ['money.view', 'phone.view', 'leads.all', 'leads.assign', 'export'], accountant: ['money.view', 'money.collect', 'discount.approve', 'print', 'export'], marketing: ['leads.all', 'export'], forms: ['phone.view', 'print'], lab: ['medical.view', 'phone.view', 'print'], nutrition: ['medical.view', 'medical.edit', 'phone.view', 'print'],
};
export interface Perm { pages: Record<string, boolean>; caps: Record<string, boolean> }
export function permDefaults(r: Role): Perm {
  const pages: Record<string, boolean> = {}; (NAV.filter(n => 'id' in n) as NavItem[]).forEach(n => { pages[n.id] = r === 'admin' || n.roles.includes(r); });
  const caps: Record<string, boolean> = {}; CAPS.forEach(([k]) => { caps[k] = (ON[r] || []).includes(k); });
  // keep the database rules in step: these three follow the role lists the database also uses
  caps['money.view'] = MONEY_ROLES.includes(r); caps['medical.view'] = CLINICAL_ROLES.includes(r); caps['medical.edit'] = CLINICAL_WRITE.includes(r);
  return { pages, caps };
}
/** Saved overrides live in settings.role_perms; admin always has everything. */
export function permsFor(r: Role, saved?: Record<string, Perm>): Perm {
  const d = permDefaults(r); if (r === 'admin' || !saved?.[r]) return d;
  return { pages: { ...d.pages, ...saved[r].pages }, caps: { ...d.caps, ...saved[r].caps } };
}
