import { Link, useNavigate } from 'react-router-dom';
import { Clock, FileCheck2, AlertTriangle, TimerOff } from 'lucide-react';
import { api } from '../api';
import { useApp, useFetch, useAction, Page, Loading, ErrorBox, Empty, Badge, STATUS_LABEL, fmtDate, fmtTime, termName } from '../ui';

const sum = (o) => Object.values(o || {}).reduce((a, b) => a + b, 0);
const COLORS = { DRAFT: 'bg-slate-300', UNDER_HOD: 'bg-sky-300', UNDER_DEAN: 'bg-sky-500', UNDER_QA: 'bg-indigo-500', APPROVED: 'bg-emerald-500', RETURNED: 'bg-amber-400', REJECTED: 'bg-rose-500', OPEN: 'bg-slate-400', IN_PROGRESS: 'bg-sky-500', SUBMITTED: 'bg-amber-400', VERIFIED: 'bg-emerald-500' };

function Bars({ title, data }) {
  const total = sum(data);
  return (
    <div className="card">
      <div className="mb-3 flex justify-between"><h2 className="font-bold">{title}</h2><span className="text-sm text-slate-400">{total} total</span></div>
      {!total && <Empty>No records.</Empty>}
      <div className="space-y-2.5">
        {Object.keys(COLORS).filter((k) => data[k]).map((k) => (
          <div key={k}>
            <div className="mb-1 flex justify-between text-xs"><span>{STATUS_LABEL[k]}</span><span className="font-semibold">{data[k]}</span></div>
            <div className="h-2 rounded-full bg-slate-100"><div className={`h-2 rounded-full ${COLORS[k]}`} style={{ width: `${(data[k] / total) * 100}%` }} /></div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Dashboard() {
  const { user } = useApp();
  const { data: d, error } = useFetch('/dashboard');
  if (error) return <ErrorBox>{error}</ErrorBox>;
  if (!d) return <Loading />;
  const teacher = user.role === 'TEACHER';
  const openFindings = sum(d.findings) - (d.findings.CLOSED || 0) - (d.findings.DISMISSED || 0);
  const stats = [
    teacher ? ['Returned to me', (d.plans.RETURNED || 0) + (d.reports.RETURNED || 0), Clock, 'text-amber-600 bg-amber-50', '/documents/course-plans?status=RETURNED']
      : ['Waiting for my review', d.pending, Clock, 'text-sky-600 bg-sky-50', '/documents/course-plans?pending=true'],
    ['Approved documents', (d.plans.APPROVED || 0) + (d.reports.APPROVED || 0), FileCheck2, 'text-emerald-600 bg-emerald-50', '/documents/course-plans?status=APPROVED'],
    ['Open findings', openFindings, AlertTriangle, 'text-rose-600 bg-rose-50', '/findings'],
    ['Overdue actions', d.overdue, TimerOff, 'text-orange-600 bg-orange-50', '/actions?overdue=true'],
  ].filter((s) => !(user.role === 'QA_COMMITTEE' && s[4].startsWith('/documents')));
  const deadlines = d.terms.flatMap((t) => [['Course plans due', t.planDeadline], ['Mid reports due', t.midDeadline], ['End reports due', t.reportDeadline]].filter((x) => x[1] && new Date(x[1]) > Date.now() - 864e5).map(([l, date]) => ({ l, date, t })));

  return (
    <Page title={`Welcome, ${user.name.split(' ')[0]}`} subtitle="Pending work, deadlines and alerts.">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {stats.map(([label, value, Icon, tone, to]) => (
          <Link key={label} to={to} className="card transition hover:-translate-y-0.5 hover:shadow-md">
            <div className={`mb-3 inline-block rounded-lg p-2 ${tone}`}><Icon size={20} /></div>
            <div className="text-3xl font-bold">{value}</div><div className="text-sm text-slate-500">{label}</div>
          </Link>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        {user.role !== 'QA_COMMITTEE' && <Bars title="Course plans" data={d.plans} />}
        {user.role !== 'QA_COMMITTEE' && <Bars title="Progress reports" data={d.reports} />}
        <Bars title="Corrective actions" data={d.actions} />
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {d.waiting.length > 0 && (
          <div className="card">
            <h2 className="mb-2 font-bold">Review queue</h2>
            {d.waiting.map((w) => (
              <Link key={w._id} to={`/documents/course-plans/${w._id}`} className="flex items-center justify-between gap-3 border-t border-slate-100 py-2.5 text-sm hover:bg-slate-50">
                <span><b>{w.courseId?.code}</b> {w.courseId?.title}<span className="block text-xs text-slate-400">{w.teacherId?.name} · since {fmtDate(w.levelSince)}</span></span><Badge value={w.status} />
              </Link>
            ))}
          </div>
        )}
        <div className="card">
          <h2 className="mb-2 font-bold">Upcoming corrective actions</h2>
          {!d.upcoming.length && <Empty>No open actions.</Empty>}
          {d.upcoming.map((a) => (
            <Link key={a._id} to={`/actions/${a._id}`} className="flex items-center justify-between gap-3 border-t border-slate-100 py-2.5 text-sm hover:bg-slate-50">
              <span className="min-w-0"><span className="block truncate">{a.task}</span><span className="text-xs text-slate-400">{a.assigneeId?.name} · {a.findingId?.title}</span></span>
              <Badge value={new Date(a.deadline) < new Date() ? 'CRITICAL' : 'x'} label={fmtDate(a.deadline)} />
            </Link>
          ))}
        </div>
        <div className="card">
          <h2 className="mb-2 font-bold">Deadlines</h2>
          {!deadlines.length && <Empty>No upcoming deadlines.</Empty>}
          {deadlines.map((x) => <div key={x.l + x.t._id} className="flex justify-between border-t border-slate-100 py-2.5 text-sm"><span>{x.l} <span className="text-slate-400">({termName(x.t)})</span></span><b>{fmtDate(x.date)}</b></div>)}
        </div>
        <div className="card">
          <div className="mb-2 flex justify-between"><h2 className="font-bold">Recent alerts</h2><Link to="/notifications" className="link text-sm">View all</Link></div>
          {!d.recent.length && <Empty>No notifications.</Empty>}
          {d.recent.map((n) => <Link key={n._id} to={n.link || '/notifications'} className="block border-t border-slate-100 py-2.5 text-sm hover:bg-slate-50">{n.message}<span className="block text-xs text-slate-400">{fmtTime(n.createdAt)}</span></Link>)}
        </div>
      </div>
    </Page>
  );
}

export function Notifications() {
  const { data, reload, error } = useFetch('/notifications');
  const { refreshUnread } = useApp();
  const [run] = useAction();
  const navigate = useNavigate();
  const open = async (n) => { await run(() => api.post(`/notifications/${n._id}/read`)); refreshUnread(); if (n.link) navigate(n.link); else reload(); };
  return (
    <Page title="Notifications" actions={<button type="button" className="btn-secondary" onClick={() => run(async () => { await api.post('/notifications/read-all'); reload(); refreshUnread(); })}>Mark all as read</button>}>
      {error && <ErrorBox>{error}</ErrorBox>}
      <div className="card divide-y divide-slate-100 p-0">
        {data?.items.map((n) => (
          <button type="button" key={n._id} onClick={() => open(n)} className={`block w-full cursor-pointer px-5 py-3 text-left text-sm hover:bg-slate-50 ${n.read ? 'text-slate-500' : 'border-l-4 border-l-brand-500 font-medium'}`}>
            {n.message}<span className="block text-xs font-normal text-slate-400">{fmtTime(n.createdAt)}</span>
          </button>
        ))}
        {data && !data.items.length && <Empty>No notifications.</Empty>}
      </div>
    </Page>
  );
}
