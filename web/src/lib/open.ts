// "Open what I just created": every create flow calls openCreated(), and the layout opens it right away.
export type Created = { kind: 'appt'; id: string } | { kind: 'surgery'; pkgId: string } | { kind: 'sessions'; pkgId: string; patientId: string } | { kind: 'patient'; id: string; tab?: string };
export const openCreated = (c: Created) => setTimeout(() => window.dispatchEvent(new CustomEvent('crm:open', { detail: c })), 0);
