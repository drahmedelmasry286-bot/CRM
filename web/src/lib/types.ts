export type Role = 'admin'|'subadmin'|'doctor'|'drassist'|'nurse'|'nurseassist'|'reception'|'agent'|'supervisor'|'accountant'|'marketing'|'forms';
export interface Staff { id: string; name: string; role: Role; email: string|null; phone: string|null; doctor_id: string|null; active: boolean; auth_user_id: string|null; shift_from?: string|null; shift_to?: string|null; departments?: string[] }
export interface Doctor { id: string; name: string; specs: string[]; start_hour: number; end_hour: number; week: Record<string, [number, number] | null>; schedule?: Schedule | null; active: boolean; branches?: string[]; services?: string[] }
export interface KindSched { slot: number; days: Record<string, [number, number] | null> }
export type Schedule = Partial<Record<'appt' | 'session' | 'surgery', KindSched>>;
export interface Room { id: string; name: string; type: string; doctor_id: string|null; branch_id?: string|null; services?: string[]; doctors?: string[] }
export interface Branch { id: string; name: string; address?: string|null; phone?: string|null; active: boolean; sort?: number|null }
export interface Hospital { id: string; name: string; address?: string|null; active: boolean }
export interface Specialty { id: string; name: string; slot_minutes: number }
export interface Service { id: string; name: string; spec: string|null; price: number; type: string; session_count: number; active: boolean }
export interface LabTest { id: string; panel: string; name: string; unit: string; lo: number|null; hi: number|null; lo_f: number|null; hi_f: number|null; sort: number }
export interface Lead { id: string; name: string; phone: string; source: string|null; campaign: string|null; ad: string|null; form: Record<string, string>; status: string; agent_id: string|null; scheduled_at: string|null; patient_id: string|null; created_at: string }
export interface Patient { id: string; file_no: string|null; name: string; phone: string; national_id: string|null; dob: string|null; gender: string|null; address: string|null; source: string|null; lead_id: string|null; doctor_id: string|null; medical: Record<string, any>; questionnaire: Record<string, any>; intake: Record<string, any>; stage?: string|null; created_at: string }
export interface Appointment { id: string; date: string; time: string; doctor_id: string|null; spec: string|null; patient_id: string|null; lead_id: string|null; name: string; phone: string|null; status: string; type: string; room_id: string|null; package_id: string|null; branch_id?: string|null; service_id?: string|null; hospital_id?: string|null; created_at?: string }
export interface Invoice { id: string; patient_id: string; item: string; doctor_id: string|null; price: number; discount: number; discount_status: string; date: string; paid?: number; refunded?: number; net?: number; balance?: number }
export interface Payment { id: string; invoice_id: string; date: string; amount: number; method: string|null; bank: string|null; ref: string|null; by_name: string|null }
export interface Installment { id: number; invoice_id: string; k: number; due: string; amount: number; paid_part: number; paid_on: string|null }
export interface Refund { id: string; date: string; patient_id: string; invoice_id: string|null; method: string|null; amount: number; reason: string|null; by_name: string|null }
export interface Task { id: string; patient_id: string; type: string; due: string; status: string; owner_id: string|null; note: string|null; done_at: string|null; outcome: string|null }
export interface Pkg { id: string; patient_id: string; service_id: string|null; type: string|null; spec: string|null; doctor_id: string|null; session_count: number; price: number; invoice_id: string|null; created: string; status: string; approval: string; checks: Record<string, boolean> }
