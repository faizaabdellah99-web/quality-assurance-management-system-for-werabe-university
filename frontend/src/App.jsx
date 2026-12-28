import { useCallback, useEffect, useState } from 'react';
import { NavLink, Navigate, Route, Routes, useLocation, Link } from 'react-router-dom';
import { LayoutDashboard, FileText, BarChart3, CalendarDays, Eye, AlertTriangle, CheckSquare, Users, School, History, DatabaseBackup, LayoutTemplate, UserCheck, Bell, ShieldCheck, LogOut, Menu, FileBarChart } from 'lucide-react';
import { api, token } from './api';
import { Ctx, Loading, ROLE_LABEL } from './ui';
import { Login, ChangePassword, Profile, Mfa } from './pages/Auth';
import Dashboard, { Notifications } from './pages/Dashboard';
import { Documents, DocumentView } from './pages/Documents';
import CoverageSummary from './pages/Summary';
import Schedule from './pages/Schedule';
import { Observations, Findings, FindingView, Actions, ActionView } from './pages/Quality';
import { UsersPage, Academic, AuditTrail, Backups } from './pages/Admin';
import { Reports, Templates, Delegations } from './pages/Reports';
import Settings from './pages/Settings';

const director = (u) => u.role === 'QA_DIRECTORATE' && u.qaLevel === 'DIRECTOR';
const DOC_ROLES = ['TEACHER', 'HOD', 'DEAN', 'QA_DIRECTORATE'];
const QA = [...DOC_ROLES, 'QA_COMMITTEE'];
const has = (...roles) => (u) => roles.includes(u.role);

const NAV = [
  ['/', 'Dashboard', LayoutDashboard, has(...QA), Dashboard],
  ['/documents/course-plans', 'Course plans', FileText, has(...DOC_ROLES)],
  ['/documents/progress-reports', 'Progress reports', FileBarChart, has(...DOC_ROLES)],
  ['/schedule', 'Courses & schedule', CalendarDays, has(...QA), Schedule],
  ['/observations', 'Observations', Eye, has('QA_COMMITTEE', 'QA_DIRECTORATE'), Observations],
  ['/findings', 'Audit findings', AlertTriangle, has(...QA), Findings],
  ['/actions', 'Corrective actions', CheckSquare, has(...QA), Actions],
  ['/reports', 'Reports', BarChart3, has('HOD', 'DEAN', 'QA_COMMITTEE', 'QA_DIRECTORATE'), Reports],
  ['/templates', 'Templates & archive', LayoutTemplate, director, Templates],
  ['/delegations', 'Delegation', UserCheck, (u) => ['HOD', 'DEAN'].includes(u.role) || director(u), Delegations],
  ['/users', 'User management', Users, has('SYSTEM_ADMIN'), UsersPage],
  ['/academic', 'Academic setup', School, has('SYSTEM_ADMIN'), Academic],
  ['/audit', 'Audit trail', History, has('SYSTEM_ADMIN', 'QA_DIRECTORATE'), AuditTrail],
  ['/backups', 'Backups', DatabaseBackup, has('SYSTEM_ADMIN'), Backups],
  ['/settings', 'Security & settings', ShieldCheck, has('SYSTEM_ADMIN'), Settings],
];

function Shell({ user, logout, unread }) {
  const [open, setOpen] = useState(false);
  const location = useLocation();
  useEffect(() => setOpen(false), [location.pathname]);
  const items = NAV.filter((n) => n[3](user));
  return (
    <div className="min-h-screen lg:pl-64 print:pl-0">
      <aside className={`print:hidden fixed inset-y-0 left-0 z-30 flex w-64 flex-col bg-brand-900 text-brand-100 transition-transform lg:translate-x-0 ${open ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex items-center gap-3 px-5 py-5">
          <img src="/345d539f-87ce-4bc6-af09-d4a3d7b4a7e8 (1).webp" alt="Werabe University Logo" className="size-10 object-contain" />
          <div><div className="font-bold text-white">QAMS</div><div className="text-xs text-brand-100/70">Werabe University</div></div>
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3">
          {items.map(([to, label, Icon]) => (
            <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium ${isActive ? 'bg-white/15 text-white' : 'hover:bg-white/10'}`}>
              <Icon size={17} />{label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-white/10 p-3">
          <Link to="/profile" className="block rounded-lg px-3 py-2 hover:bg-white/10">
            <div className="truncate text-sm font-semibold text-white">{user.name}</div>
            <div className="truncate text-xs text-brand-100/70">{ROLE_LABEL[user.role]}{user.qaLevel ? ` · ${user.qaLevel === 'DIRECTOR' ? 'Director' : 'Officer'}` : ''}</div>
          </Link>
        </div>
      </aside>
      {open && <div className="fixed inset-0 z-20 bg-black/40 lg:hidden" onClick={() => setOpen(false)} />}
      <header className="print:hidden sticky top-0 z-10 flex h-14 items-center gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur">
        <button type="button" className="cursor-pointer lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><Menu /></button>
        <span className="truncate text-sm text-slate-500">{user.departmentId?.name || user.collegeId?.name || 'Quality Assurance Management System'}</span>
        <Link to="/notifications" className="relative ml-auto rounded-lg p-2 hover:bg-slate-100" aria-label={`Notifications, ${unread} unread`}>
          <Bell size={19} />
          {unread > 0 && <span className="absolute top-0.5 right-0.5 min-w-4 rounded-full bg-rose-600 px-1 text-center text-[10px] font-bold text-white">{unread > 99 ? '99+' : unread}</span>}
        </Link>
        <button type="button" className="btn-secondary" onClick={logout}><LogOut size={15} /><span className="hidden sm:inline">Log out</span></button>
      </header>
      <main className="p-4 sm:p-6 print:p-0">
        <Routes>
          {items.filter((n) => n[4]).map(([to, , , , C]) => <Route key={to} path={to} element={<C />} />)}
 {['HOD', 'DEAN', 'QA_DIRECTORATE'].includes(user.role) && <Route path="/coverage-summary" element={<CoverageSummary />} />}
          {DOC_ROLES.includes(user.role) && <Route path="/documents/:kind" element={<Documents />} />}
          {DOC_ROLES.includes(user.role) && <Route path="/documents/:kind/:id" element={<DocumentView />} />}
          {QA.includes(user.role) && <Route path="/findings/:id" element={<FindingView />} />}
          {QA.includes(user.role) && <Route path="/actions/:id" element={<ActionView />} />}
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="*" element={<Navigate to={user.role === 'SYSTEM_ADMIN' ? '/users' : '/'} replace />} />
        </Routes>
      </main>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(!token.get());
  const [toasts, setToasts] = useState([]);
  const [unread, setUnread] = useState(0);
  const location = useLocation();

  const toast = useCallback((message, type = 'ok') => {
    const id = Math.random();
    setToasts((t) => [...t, { id, message, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4500);
  }, []);
  const signIn = (data) => { token.set(data.token); setUser(data.user); };
  const logout = async () => { await api.post('/auth/logout').catch(() => {}); token.set(null); setUser(null); };
  const refreshUnread = useCallback(() => api.get('/notifications').then((d) => setUnread(d.unread)).catch(() => {}), []);

  useEffect(() => { if (token.get()) api.get('/auth/me').then(setUser).catch(() => token.set(null)).finally(() => setReady(true)); }, []);
  useEffect(() => { if (user && !user.mustChangePassword && !user.mfaSetupRequired) refreshUnread(); }, [user, location.pathname, refreshUnread]);

  // Sign out after 30 minutes without activity.
  useEffect(() => {
    if (!user) return undefined;
    let timer;
    const reset = () => { clearTimeout(timer); timer = setTimeout(logout, 30 * 60 * 1000); };
    const events = ['pointerdown', 'keydown', 'scroll'];
    events.forEach((e) => window.addEventListener(e, reset, true));
    reset();
    return () => { clearTimeout(timer); events.forEach((e) => window.removeEventListener(e, reset, true)); };
  }, [user]); // eslint-disable-line react-hooks/exhaustive-deps

  let view;
  if (!ready) view = <Loading />;
  else if (!user) view = <Login onLogin={signIn} />;
  else if (user.mustChangePassword) view = <ChangePassword onDone={signIn} forced logout={logout} />;
  else if (user.mfaSetupRequired) view = <div className="mx-auto mt-16 max-w-md space-y-3 p-4"><p className="text-sm">Your role must use two-step verification. Set it up to continue.</p><Mfa /><button type="button" className="btn-secondary" onClick={logout}>Log out</button></div>;
  else view = <Shell user={user} logout={logout} unread={unread} />;

  return (
    <Ctx.Provider value={{ user, setUser, signIn, toast, refreshUnread }}>
      {view}
      <div aria-live="polite" className="print:hidden fixed right-4 bottom-4 z-50 space-y-2">
        {toasts.map((t) => <div key={t.id} className={`max-w-sm rounded-lg px-4 py-3 text-sm font-medium text-white shadow-lg ${t.type === 'error' ? 'bg-rose-600' : 'bg-slate-900'}`}>{t.message}</div>)}
      </div>
    </Ctx.Provider>
  );
}
