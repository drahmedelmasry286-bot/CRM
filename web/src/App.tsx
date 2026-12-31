import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { qc } from './lib/db';
import { AppProvider, useApp } from './lib/app';
import { Layout } from './components/Layout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Leads from './pages/Leads';
import LeadDetail from './pages/LeadDetail';
import Patients from './pages/Patients';
import PatientFile from './pages/PatientFile';
import Appointments from './pages/Appointments';
import Stations from './pages/Stations';
import Diets from './pages/Diets';
import BookingsLog from './pages/BookingsLog';
import Book from './pages/Book';
import Due from './pages/Due';
import Progress from './pages/Progress';
import Reception from './pages/Reception';
import Queue from './pages/Queue';
import Sessions from './pages/Sessions';
import Surgeries from './pages/Surgeries';
import Followups from './pages/Followups';
import Payments from './pages/Payments';
import Accounting from './pages/Accounting';
import Users from './pages/Users';
import Settings from './pages/Settings';
import Audit from './pages/Audit';
import Reports from './pages/Reports';
import LeadOps from './pages/LeadOps';
import WhatsApp from './pages/WhatsApp';
import Action from './pages/Action';
import Materials from './pages/Materials';
import Schedules from './pages/Schedules';
import PublicForm from './pages/PublicForm';
import FormSubmissions from './pages/FormSubmissions';
import { Empty } from './components/ui';
import type { ReactElement } from 'react';

function Guard({ page, el }: { page: string; el: ReactElement }) {
  const { can } = useApp();
  return can(page) ? el : <Empty icon="shield" title="No access" text="Your role can't open this page." />;
}
const HOME: Record<string, string> = { agent: '/leads', supervisor: '/leads', reception: '/reception', doctor: '/queue', drassist: '/assistant', nurse: '/inbody', nurseassist: '/inbody', lab: '/labs', nutrition: '/nutrition', accountant: '/payments', marketing: '/reports', forms: '/form-submissions' };
function Shell() {
  const { ready, session, me, role } = useApp();
  if (!ready) return <div className="login"><p className="muted">Loading…</p></div>;
  if (!session) return <Login />;
  if (!me) return <div className="login"><div className="card"><h2>No staff profile</h2><p className="muted">Your login works, but it isn't linked to a staff member yet. Ask the admin to add you in Users.</p></div></div>;
  return <Routes>
    <Route element={<Layout />}>
      <Route index element={role && HOME[role] ? <Navigate to={HOME[role]} replace /> : <Guard page="dashboard" el={<Dashboard />} />} />
      <Route path="dashboard" element={<Guard page="dashboard" el={<Dashboard />} />} />
      <Route path="action" element={<Guard page="action" el={<Action />} />} />
      <Route path="lead-ops" element={<Guard page="leadops" el={<LeadOps />} />} />
      <Route path="whatsapp" element={<Guard page="whatsapp" el={<WhatsApp />} />} />
      <Route path="schedules" element={<Guard page="schedules" el={<Schedules />} />} />
      <Route path="materials" element={<Guard page="sessions" el={<Materials />} />} />
      <Route path="reports" element={<Guard page="reports" el={<Reports />} />} />
      <Route path="leads" element={<Guard page="leads" el={<Leads />} />} />
      <Route path="leads/:id" element={<Guard page="leads" el={<LeadDetail />} />} />
      <Route path="patients" element={<Guard page="patients" el={<Patients />} />} />
      <Route path="patients/:id" element={<Guard page="patients" el={<PatientFile />} />} />
      <Route path="followups" element={<Guard page="followups" el={<Followups />} />} />
      <Route path="appointments" element={<Guard page="calendar" el={<Appointments />} />} />
      <Route path="book" element={<Guard page="book" el={<Book />} />} />
      <Route path="due" element={<Guard page="due" el={<Due />} />} />
      <Route path="progress" element={<Guard page="progress" el={<Progress />} />} />
      <Route path="reception" element={<Guard page="reception" el={<Reception />} />} />
      <Route path="diets" element={<Guard page="diets" el={<Diets />} />} />
      <Route path="labs" element={<Guard page="st_lab" el={<Stations fixed="lab" key="lab" />} />} />
      <Route path="inbody" element={<Guard page="st_inbody" el={<Stations fixed="inbody" key="inbody" />} />} />
      <Route path="assistant" element={<Guard page="st_assistant" el={<Stations fixed="assistant" key="assistant" />} />} />
      <Route path="nutrition" element={<Guard page="st_nutrition" el={<Stations fixed="nutrition" key="nutrition" />} />} />
      <Route path="stations" element={<Guard page="stations" el={<Stations />} />} />
      <Route path="bookings-log" element={<Guard page="bookingslog" el={<BookingsLog />} />} />
      <Route path="queue" element={<Guard page="queue" el={<Queue />} />} />
      <Route path="sessions" element={<Guard page="sessions" el={<Sessions />} />} />
      <Route path="surgeries" element={<Guard page="surgeries" el={<Surgeries />} />} />
      <Route path="payments" element={<Guard page="payments" el={<Payments />} />} />
      <Route path="accounting" element={<Guard page="accounting" el={<Accounting />} />} />
      <Route path="users" element={<Guard page="users" el={<Users />} />} />
      <Route path="settings" element={<Guard page="settings" el={<Settings />} />} />
      <Route path="form-submissions" element={<Guard page="forms" el={<FormSubmissions />} />} />
      <Route path="audit" element={<Guard page="audit" el={<Audit />} />} />
      <Route path="*" element={<Empty icon="search" title="Page not found" />} />
    </Route>
  </Routes>;
}
export default function App() {
  // the patient intake form is public: no login, no staff app around it
  if (/^\/form\/?$/.test(window.location.pathname)) return <PublicForm />;
  return <QueryClientProvider client={qc}><BrowserRouter><AppProvider><Shell /></AppProvider></BrowserRouter></QueryClientProvider>;
}
