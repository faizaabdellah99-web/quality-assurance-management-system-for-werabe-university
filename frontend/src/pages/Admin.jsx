import { useState } from 'react';
import { Plus, DatabaseBackup, ShieldCheck } from 'lucide-react';
import { api, qs } from '../api';
import { useFetch, useAction, Page, ErrorBox, Table, Badge, Select, FormModal, ROLE_LABEL, fmtDate, fmtTime } from '../ui';

const Pager = ({ data, page, setPage }) => data && data.total > data.limit && (
  <div className="flex items-center justify-end gap-3 text-sm">
    <button type="button" className="btn-secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
    Page {page} of {Math.ceil(data.total / data.limit)}
    <button type="button" className="btn-secondary" disabled={page * data.limit >= data.total} onClick={() => setPage(page + 1)}>Next</button>
  </div>
);

export function UsersPage() {
  const [f, setF] = useState({ q: '', role: '', page: 1 });
  const { data, error, reload } = useFetch(`/users${qs(f)}`);
  const colleges = useFetch('/colleges').data || [];
  const departments = useFetch('/departments').data || [];
  const [modal, setModal] = useState(null);
  const [run] = useAction();
  const unitFields = [
    { name: 'role', label: 'Role', type: 'select', options: Object.entries(ROLE_LABEL) },
    { name: 'departmentId', label: 'Department', type: 'select', show: (v) => ['TEACHER', 'HOD'].includes(v.role), options: departments.map((d) => [d._id, d.name]) },
    { name: 'collegeId', label: 'College', type: 'select', show: (v) => ['DEAN', 'QA_COMMITTEE'].includes(v.role), options: colleges.map((c) => [c._id, c.name]) },
    { name: 'qaLevel', label: 'Permission level', type: 'select', show: (v) => v.role === 'QA_DIRECTORATE', options: [['DIRECTOR', 'Director'], ['OFFICER', 'Officer']] },
  ];
  const toggle = (u) => {
    const status = u.status === 'DEACTIVATED' || u.status === 'LOCKED' ? 'ACTIVE' : 'DEACTIVATED';
    if (window.confirm(`${status === 'ACTIVE' ? 'Activate' : 'Deactivate'} ${u.name}?`)) run(async () => { await api.patch(`/users/${u._id}`, { status }); reload(); }, 'Account updated');
  };
  return (
    <Page title="User management" subtitle="Accounts and roles. New and reset passwords are temporary." actions={<button type="button" className="btn-primary" onClick={() => setModal({ type: 'new' })}><Plus size={16} />Add user</button>}>
      <div className="flex flex-wrap gap-3">
        <input className="input w-64" placeholder="Search name or e-mail…" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value, page: 1 })} />
        <div className="w-56"><Select value={f.role} onChange={(role) => setF({ ...f, role, page: 1 })} placeholder="All roles" options={Object.entries(ROLE_LABEL)} /></div>
      </div>
      {error && <ErrorBox>{error}</ErrorBox>}
      <Table head={['Name', 'Role', 'Unit', 'Status', 'Actions']} empty="No users."
        rows={(data?.items || []).map((u) => ({ key: u._id, cells: [
          <div><b>{u.name}</b><div className="text-xs text-slate-500">{u.email}</div></div>,
          `${ROLE_LABEL[u.role]}${u.qaLevel ? ` (${u.qaLevel.toLowerCase()})` : ''}`, u.departmentId?.name || u.collegeId?.name || '—', <Badge value={u.status} />,
          <div className="flex gap-3">
            <button type="button" className="link cursor-pointer" onClick={() => setModal({ type: 'edit', u })}>Edit</button>
            <button type="button" className="link cursor-pointer" onClick={() => setModal({ type: 'reset', u })}>Reset password</button>
            {u.mfaEnabled && <button type="button" className="link cursor-pointer" onClick={() => window.confirm(`Turn off two-step verification for ${u.name}?`) && run(async () => { await api.patch(`/users/${u._id}`, { resetMfa: true }); reload(); }, 'Two-step verification reset')}>Reset 2-step</button>}
            <button type="button" className="link cursor-pointer" onClick={() => toggle(u)}>{u.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}</button>
          </div>,
        ] }))} />
      <Pager data={data} page={f.page} setPage={(page) => setF({ ...f, page })} />
      {modal?.type === 'new' && <FormModal title="Add user" onClose={() => setModal(null)} fields={[{ name: 'name', label: 'Full name' }, { name: 'email', label: 'E-mail', type: 'email' }, ...unitFields, { name: 'password', label: 'Temporary password', type: 'password' }]} onSubmit={async (v) => { await api.post('/users', v); reload(); }} />}
      {modal?.type === 'edit' && <FormModal title="Edit user" onClose={() => setModal(null)} initial={{ name: modal.u.name, role: modal.u.role, qaLevel: modal.u.qaLevel, departmentId: modal.u.departmentId?._id, collegeId: modal.u.collegeId?._id }} fields={[{ name: 'name', label: 'Full name' }, ...unitFields]} onSubmit={async (v) => { await api.patch(`/users/${modal.u._id}`, v); reload(); }} />}
      {modal?.type === 'reset' && <FormModal title={`Reset password: ${modal.u.name}`} onClose={() => setModal(null)} fields={[{ name: 'password', label: 'Temporary password', type: 'password' }]} onSubmit={async (v) => { await api.patch(`/users/${modal.u._id}`, v); reload(); }} />}
    </Page>
  );
}

const day = (d) => (d ? d.slice(0, 10) : '');
const TABS = {
  colleges: { label: 'Colleges', cols: [['Code', (x) => x.code], ['Name', (x) => x.name]], fields: () => [{ name: 'code', label: 'Code' }, { name: 'name', label: 'Name' }] },
  departments: { label: 'Departments', cols: [['Code', (x) => x.code], ['Name', (x) => x.name], ['College', (x) => x.collegeId?.name]], fields: (l) => [{ name: 'code', label: 'Code' }, { name: 'name', label: 'Name' }, { name: 'collegeId', label: 'College', type: 'select', options: l.colleges.map((c) => [c._id, c.name]) }] },
  courses: { label: 'Courses', cols: [['Code', (x) => x.code], ['Title', (x) => x.title], ['Credits', (x) => x.creditHours], ['Department', (x) => x.departmentId?.name]], fields: (l) => [{ name: 'code', label: 'Code' }, { name: 'title', label: 'Title' }, { name: 'creditHours', label: 'Credit hours', type: 'number' }, { name: 'departmentId', label: 'Department', type: 'select', options: l.departments.map((d) => [d._id, d.name]) }] },
  terms: { label: 'Academic terms', cols: [['Year', (x) => x.year], ['Semester', (x) => x.semester], ['Period', (x) => `${fmtDate(x.start)} – ${fmtDate(x.end)}`], ['Plan deadline', (x) => fmtDate(x.planDeadline)]], fields: () => [{ name: 'year', label: 'Academic year (e.g. 2026/27)' }, { name: 'semester', label: 'Semester', type: 'number' }, { name: 'start', label: 'Start', type: 'date' }, { name: 'end', label: 'End', type: 'date' }, { name: 'planDeadline', label: 'Course plan deadline', type: 'date', required: false }, { name: 'midDeadline', label: 'Mid report deadline', type: 'date', required: false }, { name: 'reportDeadline', label: 'End report deadline', type: 'date', required: false }] },
};

export function Academic() {
  const [tab, setTab] = useState('colleges');
  const { data, error, reload } = useFetch(`/${tab}`);
  const colleges = useFetch('/colleges');
  const departments = useFetch('/departments');
  const [edit, setEdit] = useState(null);
  const [run] = useAction();
  const t = TABS[tab];
  const refresh = () => { reload(); colleges.reload(); departments.reload(); };
  const initial = (x) => (x._id ? { ...x, collegeId: x.collegeId?._id, departmentId: x.departmentId?._id, start: day(x.start), end: day(x.end), planDeadline: day(x.planDeadline), midDeadline: day(x.midDeadline), reportDeadline: day(x.reportDeadline) } : {});
  return (
    <Page title="Academic setup" subtitle="Records in use are deactivated, not deleted." actions={<button type="button" className="btn-primary" onClick={() => setEdit({})}><Plus size={16} />Add</button>}>
      <div className="flex gap-1 overflow-x-auto border-b border-slate-200">
        {Object.entries(TABS).map(([k, v]) => <button key={k} type="button" onClick={() => setTab(k)} className={`cursor-pointer border-b-2 px-4 py-2 text-sm font-semibold whitespace-nowrap ${tab === k ? 'border-brand-600 text-brand-700' : 'border-transparent text-slate-500'}`}>{v.label}</button>)}
      </div>
      {error && <ErrorBox>{error}</ErrorBox>}
      <Table head={[...t.cols.map((c) => c[0]), 'State', '']}
        rows={(data || []).map((x) => ({ key: x._id, cells: [...t.cols.map((c) => c[1](x) ?? '—'), <Badge value={x.active ? 'ACTIVE' : 'x'} label={x.active ? 'Active' : 'Inactive'} />,
          <div className="flex gap-3"><button type="button" className="link cursor-pointer" onClick={() => setEdit(x)}>Edit</button><button type="button" className="link cursor-pointer" onClick={() => run(async () => { await api.patch(`/${tab}/${x._id}`, { active: !x.active }); refresh(); })}>{x.active ? 'Deactivate' : 'Activate'}</button></div>] }))} />
      {edit && <FormModal title={`${edit._id ? 'Edit' : 'Add'}: ${t.label}`} initial={initial(edit)} onClose={() => setEdit(null)} fields={t.fields({ colleges: colleges.data || [], departments: departments.data || [] })}
        onSubmit={async (v) => { await (edit._id ? api.patch(`/${tab}/${edit._id}`, v) : api.post(`/${tab}`, v)); refresh(); }} />}
    </Page>
  );
}

export function AuditTrail() {
  const [f, setF] = useState({ actor: '', action: '', from: '', to: '', page: 1 });
  const { data, error } = useFetch(`/audit-logs${qs({ ...f, limit: 30 })}`);
  const [check, setCheck] = useState(null);
  const [run] = useAction();
  const input = (k, props) => <input className="input w-48" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value, page: 1 })} {...props} />;
  return (
    <Page title="Audit trail" subtitle="Append-only, hash-linked record of activity." actions={<button type="button" className="btn-secondary" onClick={() => run(async () => setCheck(await api.get('/audit-logs/verify')))}><ShieldCheck size={16} />Check integrity</button>}>
      {check && (check.valid ? <div className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">Chain is intact: {check.count} entries verified.</div> : <ErrorBox>Chain is broken at entry {check.brokenAt}.</ErrorBox>)}
      <div className="flex flex-wrap gap-3">{input('actor', { placeholder: 'User e-mail' })}{input('action', { placeholder: 'Action' })}{input('from', { type: 'date', 'aria-label': 'From' })}{input('to', { type: 'date', 'aria-label': 'To' })}</div>
      {error && <ErrorBox>{error}</ErrorBox>}
      <Table head={['#', 'Time', 'User', 'Action', 'Record', 'Details']}
        rows={(data?.items || []).map((e) => ({ key: e._id, cells: [e.seq, fmtTime(e.time), e.actor, <code className="text-xs">{e.action}</code>, e.targetType, <span className="break-all text-slate-500">{e.details}</span>] }))} />
      <Pager data={data} page={f.page} setPage={(page) => setF({ ...f, page })} />
    </Page>
  );
}

export function Backups() {
  const { data, error, reload } = useFetch('/backups');
  const [run, busy] = useAction();
  return (
    <Page title="Backups" subtitle="Encrypted backups run daily. Restoring is done on the server with npm run restore."
      actions={<button type="button" className="btn-primary" disabled={busy} onClick={() => run(async () => { await api.post('/backups'); reload(); }, 'Backup created')}><DatabaseBackup size={16} />{busy ? 'Working…' : 'Back up now'}</button>}>
      {error && <ErrorBox>{error}</ErrorBox>}
      <Table head={['File', 'Size', 'Created']} empty="No backups yet." rows={(data || []).map((b) => ({ key: b.name, cells: [b.name, `${(b.size / 1024).toFixed(1)} KB`, fmtTime(b.createdAt)] }))} />
    </Page>
  );
}
