import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { api, qs } from '../api';
import { useApp, useFetch, useAction, Page, Loading, ErrorBox, Table, Badge, Select, Files, Modal, FormModal, Field, STATUS_LABEL, fmtDate, fmtTime } from '../ui';

const CRITERIA = ['Preparation and lesson objectives', 'Subject mastery and clarity', 'Student engagement', 'Time management and punctuality', 'Assessment and feedback'];
const canRecord = (u) => ['QA_COMMITTEE', 'QA_DIRECTORATE'].includes(u.role);
const opts = (list) => list.map((s) => [s, STATUS_LABEL[s]]);

function FindingForm({ initial = {}, onClose }) {
  const { user } = useApp();
  const navigate = useNavigate();
  const departments = (useFetch('/departments').data || []).filter((d) => user.role === 'QA_DIRECTORATE' || d.collegeId?._id === user.collegeId?._id);
  return (
    <FormModal title="Record audit finding" initial={{ date: new Date().toISOString().slice(0, 10), ...initial }} onClose={onClose}
      fields={[
        { name: 'title', label: 'Title', wide: true },
        { name: 'departmentId', label: 'Unit concerned', type: 'select', options: departments.map((d) => [d._id, d.name]) },
        { name: 'severity', label: 'Severity', type: 'select', options: opts(['MINOR', 'MAJOR', 'CRITICAL']) },
        { name: 'date', label: 'Date', type: 'date' },
        { name: 'description', label: 'Description', type: 'textarea' },
      ]}
      onSubmit={async (v) => { const f = await api.post('/findings', v); navigate(`/findings/${f._id}`); }} />
  );
}

export function Observations() {
  const { data, error, reload } = useFetch('/observations');
  const courses = useFetch('/courses').data || [];
  const assignments = useFetch('/assignments').data || [];
  const [open, setOpen] = useState(false);
  const [finding, setFinding] = useState(null);
  const [run, busy] = useAction();
  const blank = { courseId: '', teacherId: '', date: new Date().toISOString().slice(0, 10), notes: '', ratings: {} };
  const [v, setV] = useState(blank);
  const save = (e) => {
    e.preventDefault();
    run(async () => {
      await api.post('/observations', { ...v, checklist: CRITERIA.map((c) => ({ criterion: c, rating: v.ratings[c] })) });
      setOpen(false); setV(blank); reload();
    }, 'Observation saved');
  };
  const teachers = [...new Map(assignments.filter((a) => a.courseId._id === v.courseId).map((a) => [a.teacherId._id, a.teacherId.name]))];
  return (
    <Page title="Classroom observations" actions={<button type="button" className="btn-primary" onClick={() => setOpen(true)}><Plus size={16} />Record observation</button>}>
      {error && <ErrorBox>{error}</ErrorBox>}
      <Table head={['Date', 'Course', 'Teacher', 'Observer', 'Average', '']} empty="No observations recorded."
        rows={(data || []).map((o) => ({ key: o._id, cells: [
          fmtDate(o.date), `${o.courseId?.code} ${o.courseId?.title}`, o.teacherId?.name || '—', o.observerId?.name,
          `${(o.checklist.reduce((s, c) => s + c.rating, 0) / o.checklist.length).toFixed(1)} / 5`,
          <button type="button" className="link cursor-pointer" onClick={() => setFinding({ observationId: o._id, departmentId: o.departmentId, title: `Observation: ${o.courseId?.code}`, description: o.notes })}>Create finding</button>,
        ] }))} />
      {finding && <FindingForm initial={finding} onClose={() => setFinding(null)} />}
      {open && (
        <Modal title="Record observation" onClose={() => setOpen(false)}>
          <form onSubmit={save} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Course"><Select required value={v.courseId} onChange={(courseId) => setV({ ...v, courseId, teacherId: '' })} options={courses.map((c) => [c._id, `${c.code} ${c.title}`])} /></Field>
              <Field label="Teacher"><Select value={v.teacherId} onChange={(teacherId) => setV({ ...v, teacherId })} options={teachers} /></Field>
              <Field label="Date"><input type="date" className="input" required value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} /></Field>
            </div>
            {CRITERIA.map((c) => (
              <fieldset key={c} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2 text-sm">
                <legend className="sr-only">{c}</legend><span>{c}</span>
                <div className="flex gap-1">{[1, 2, 3, 4, 5].map((n) => (
                  <label key={n} className={`flex size-8 cursor-pointer items-center justify-center rounded-md border ${v.ratings[c] === n ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300'}`}>
                    <input type="radio" name={c} className="sr-only" onChange={() => setV({ ...v, ratings: { ...v.ratings, [c]: n } })} />{n}
                  </label>
                ))}</div>
              </fieldset>
            ))}
            <Field label="Notes"><textarea className="input" rows={3} value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} /></Field>
            <div className="flex justify-end"><button className="btn-primary" disabled={busy}>Save observation</button></div>
          </form>
        </Modal>
      )}
    </Page>
  );
}

export function Findings() {
  const { user } = useApp();
  const [f, setF] = useState({ q: '', status: '', severity: '', archived: false });
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));
  const reset = () => setF({ q: '', status: '', severity: '', archived: false });
  const hasFilters = f.q || f.status || f.severity || f.archived;
  const [open, setOpen] = useState(false);
  const { data, error } = useFetch(`/findings${qs({ ...f, limit: 100 })}`);
  return (
    <Page title="Audit findings" actions={canRecord(user) && <button type="button" className="btn-primary" onClick={() => setOpen(true)}><Plus size={16} />Record finding</button>}>
      <div className="card grid gap-3 p-3 sm:grid-cols-4">
        <input
          className="input sm:col-span-2"
          placeholder="Search finding or course…"
          value={f.q}
          onChange={(e) => set('q', e.target.value)}
        />
        <div><Select value={f.status} onChange={(v) => set('status', v)} placeholder="All statuses" options={opts(['RECORDED', 'VALIDATED', 'ASSIGNED', 'CLOSED', 'DISMISSED'])} /></div>
        <div><Select value={f.severity} onChange={(v) => set('severity', v)} placeholder="All severities" options={opts(['MINOR', 'MAJOR', 'CRITICAL'])} /></div>
        <div className="flex flex-wrap gap-2 sm:col-span-4">
          <button
            type="button"
            onClick={() => set('archived', !f.archived)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${f.archived ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'}`}
          >
            Archived
          </button>
          {hasFilters && (
            <button
              type="button"
              onClick={reset}
              className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-white px-3 py-1 text-xs font-medium text-rose-600 transition hover:bg-rose-50"
            >
              ✕ Reset filters
            </button>
          )}
        </div>
      </div>
      {error && <ErrorBox>{error}</ErrorBox>}
      {(() => {
        const items = data?.items || [];
        const deptName = user.departmentId?.name || user.collegeId?.name || null;
        if (!error && data && items.length === 0) {
          return (
            <div className="card flex flex-col items-center gap-4 py-10 text-center">
              <p className="text-sm text-slate-500 max-w-md">
                {hasFilters
                  ? `No audit findings match your current filters${deptName ? ` for ${deptName}` : ''}.`
                  : `No audit findings have been logged${deptName ? ` for ${deptName}` : ''} yet.`}
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                {hasFilters && (
                  <button type="button" className="btn-secondary text-xs" onClick={reset}>
                    Clear filters
                  </button>
                )}
                {canRecord(user) && (
                  <button type="button" className="btn-primary text-xs" onClick={() => setOpen(true)}>
                    <Plus size={14} />Log finding
                  </button>
                )}
                <Link className="btn-secondary text-xs" to="/actions">
                  View corrective actions →
                </Link>
              </div>
            </div>
          );
        }
        return (
          <Table
            head={['Finding', 'Department', 'Severity', 'Status', 'Date', 'Actions']}
            empty="No findings."
            rows={items.map((x) => ({ key: x._id, cells: [
              <Link className="link" to={`/findings/${x._id}`}>{x.title}</Link>,
              x.departmentId?.name,
              <Badge value={x.severity} />,
              <Badge value={x.status} />,
              fmtDate(x.date),
              <div className="flex items-center gap-1">
                <Link
                  to={`/findings/${x._id}`}
                  className="btn-secondary py-1 px-2 text-xs flex items-center gap-1"
                  title="View finding detail"
                >
                  View
                </Link>
                {x.actionCount > 0 && (
                  <Link
                    to={`/actions?findingId=${x._id}`}
                    className="btn-secondary py-1 px-2 text-xs flex items-center gap-1 text-brand-600"
                    title="View corrective actions"
                  >
                    Actions {x.actionCount > 0 && <span className="rounded-full bg-brand-100 px-1.5 text-[10px] font-bold text-brand-700">{x.actionCount}</span>}
                  </Link>
                )}
              </div>,
            ]}))}
          />
        );
      })()}
      {open && <FindingForm onClose={() => setOpen(false)} />}
    </Page>
  );
}

export function FindingView() {
  const { id } = useParams();
  const { user } = useApp();
  const { data: f, error, reload } = useFetch(`/findings/${id}`);
  const [reason, setReason] = useState('');
  const [assign, setAssign] = useState(false);
  const [editing, setEditing] = useState(false);
  const [run] = useAction();
  if (error) return <ErrorBox>{error}</ErrorBox>;
  if (!f) return <Loading />;
  const director = user.role === 'QA_DIRECTORATE' && user.qaLevel === 'DIRECTOR';
  const validate = (valid) => run(async () => { await api.post(`/findings/${id}/validation`, { valid, reason }); reload(); }, valid ? 'Finding validated' : 'Finding dismissed');
  return (
    <Page title={f.title} subtitle={`${f.departmentId?.name} · ${fmtDate(f.date)} · recorded by ${f.recordedBy?.name}`} actions={<><Badge value={f.severity} /><Badge value={f.status} />{f.status === 'RECORDED' && user.role === 'QA_DIRECTORATE' && <button type="button" className="btn-secondary" onClick={() => setEditing(true)}>Edit</button>}</>}>
      <div className="grid items-start gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <div className="card space-y-4">
            <div><div className="label">Description</div><p className="text-sm whitespace-pre-wrap">{f.description}</p></div>
            {f.statusReason && <div><div className="label">Directorate note</div><p className="text-sm">{f.statusReason}</p></div>}
            {f.observationId && <div><div className="label">From classroom observation ({fmtDate(f.observationId.date)})</div>{f.observationId.checklist.map((c) => <div key={c.criterion} className="flex justify-between text-sm"><span>{c.criterion}</span><b>{c.rating}/5</b></div>)}</div>}
            <div><div className="label">Evidence</div>
              <Files files={f.files} onUpload={canRecord(user) && !['CLOSED', 'DISMISSED'].includes(f.status) ? async (file) => { await api.upload(`/findings/${id}/files`, file); reload(); } : null} />
            </div>
          </div>
          {f.status === 'RECORDED' && user.role === 'QA_DIRECTORATE' && (
            <div className="card space-y-3 border-brand-500">
              <h2 className="font-bold">Validate this finding</h2>
              <textarea className="input" rows={2} placeholder="Reason (required to dismiss)" value={reason} onChange={(e) => setReason(e.target.value)} />
              <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={() => validate(false)}>Dismiss</button><button type="button" className="btn-primary" onClick={() => validate(true)}>Validate</button></div>
            </div>
          )}
        </div>
        <div className="card">
          <div className="mb-3 flex items-center justify-between"><h2 className="font-bold">Corrective actions</h2>
            {director && ['VALIDATED', 'ASSIGNED'].includes(f.status) && <button type="button" className="btn-primary" onClick={() => setAssign(true)}><Plus size={15} />Assign</button>}
          </div>
          {!f.actions.length && <p className="text-sm text-slate-400">None yet.</p>}
          {f.actions.map((a) => (
            <Link key={a._id} to={`/actions/${a._id}`} className="block border-t border-slate-100 py-2.5 text-sm hover:bg-slate-50">
              <div>{a.task}</div><div className="mt-1 flex items-center justify-between text-xs text-slate-400">{a.assigneeId?.name} · due {fmtDate(a.deadline)}<Badge value={a.status} /></div>
            </Link>
          ))}
        </div>
      </div>
      {editing && <FormModal title="Edit finding" initial={{ title: f.title, severity: f.severity, description: f.description }} onClose={() => setEditing(false)}
        fields={[{ name: 'title', label: 'Title', wide: true }, { name: 'severity', label: 'Severity', type: 'select', options: opts(['MINOR', 'MAJOR', 'CRITICAL']) }, { name: 'description', label: 'Description', type: 'textarea' }]}
        onSubmit={async (v) => { await api.patch(`/findings/${id}`, v); reload(); }} />}
      {assign && (
        <FormModal title="Assign corrective action" onClose={() => setAssign(false)}
          fields={[{ name: 'assigneeId', label: 'Responsible person', type: 'select', options: f.assignees.map((u) => [u._id, `${u.name} (${u.role})`]) }, { name: 'deadline', label: 'Deadline', type: 'date' }, { name: 'task', label: 'Required action', type: 'textarea' }]}
          onSubmit={async (v) => { await api.post(`/findings/${id}/actions`, v); reload(); }} />
      )}
    </Page>
  );
}

export function Actions() {
  const { user } = useApp();
  const [searchParams] = useSearchParams();
  const [f, setF] = useState({
    q: '',
    status: searchParams.get('status') || '',
    overdue: searchParams.get('overdue') === 'true',
    findingId: searchParams.get('findingId') || '',
  });
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));
  const reset = () => setF({ q: '', status: '', overdue: false, findingId: '' });
  const hasFilters = f.q || f.status || f.overdue || f.findingId;
  const { data, error } = useFetch(`/actions${qs(f)}`);
  const late = (a) => ['OPEN', 'IN_PROGRESS'].includes(a.status) && new Date(a.deadline) < new Date();

  // Days remaining / overdue badge for deadline cell
  const deadlineCell = (a) => {
    const days = Math.ceil((new Date(a.deadline) - new Date()) / 86400000);
    const active = ['OPEN', 'IN_PROGRESS'].includes(a.status);
    let badge = null;
    if (active && days < 0)
      badge = <span className="ml-1.5 inline-block rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">Overdue</span>;
    else if (active && days === 0)
      badge = <span className="ml-1.5 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-700">Today</span>;
    else if (active && days <= 3)
      badge = <span className="ml-1.5 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-700">{days}d left</span>;
    return <span className={active && days < 0 ? 'font-semibold text-rose-600' : ''}>{fmtDate(a.deadline)}{badge}</span>;
  };

  // Role-based action buttons per row
  const rowActions = (a) => {
    const mine = a.assigneeId?._id === user._id && ['OPEN', 'IN_PROGRESS'].includes(a.status);
    const canVerify = user.role === 'QA_DIRECTORATE' && a.status === 'SUBMITTED';
    return (
      <div className="flex items-center gap-1 flex-wrap">
        <Link
          to={`/actions/${a._id}`}
          className="btn-secondary py-1 px-2 text-xs flex items-center gap-1"
          title="View detail"
        >
          View
        </Link>
        {mine && (
          <Link
            to={`/actions/${a._id}`}
            className="btn-secondary py-1 px-2 text-xs flex items-center gap-1 text-brand-600"
            title="Update progress"
          >
            Update
          </Link>
        )}
        {canVerify && (
          <Link
            to={`/actions/${a._id}`}
            className="btn-secondary py-1 px-2 text-xs flex items-center gap-1 text-emerald-600 hover:bg-emerald-50"
            title="Verify and close"
          >
            Verify
          </Link>
        )}
      </div>
    );
  };
  return (
    <Page title="Corrective actions">
      <div className="card grid gap-3 p-3 sm:grid-cols-4">
        <input
          className="input sm:col-span-2"
          placeholder="Search action or finding…"
          value={f.q}
          onChange={(e) => set('q', e.target.value)}
        />
        <div className="sm:col-span-2">
          <Select value={f.status} onChange={(v) => set('status', v)} placeholder="All statuses" options={opts(['OPEN', 'IN_PROGRESS', 'SUBMITTED', 'VERIFIED'])} />
        </div>
        <div className="flex flex-wrap gap-2 sm:col-span-4">
          <button
            type="button"
            onClick={() => set('overdue', !f.overdue)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${f.overdue ? 'border-rose-500 bg-rose-500 text-white' : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'}`}
          >
            Overdue only
          </button>
          {hasFilters && (
            <button
              type="button"
              onClick={reset}
              className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-white px-3 py-1 text-xs font-medium text-rose-600 transition hover:bg-rose-50"
            >
              ✕ Reset filters
            </button>
          )}
        </div>
      </div>
      {error && <ErrorBox>{error}</ErrorBox>}
      {(() => {
        const items = data || [];
        const canAssign = ['QA_DIRECTORATE', 'QA_COMMITTEE', 'HOD', 'SYSTEM_ADMIN'].includes(user.role);
        const isTeacher = user.role === 'TEACHER';
        if (!error && data && items.length === 0) {
          return (
            <div className="card flex flex-col items-center gap-4 py-10 text-center">
              <p className="text-sm text-slate-500 max-w-md">
                {hasFilters
                  ? 'No corrective actions match your current filters.'
                  : isTeacher
                    ? 'No corrective actions are assigned to you yet. You will be notified when one is assigned.'
                    : 'No corrective actions have been recorded yet.'}
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                {hasFilters && (
                  <button type="button" className="btn-secondary text-xs" onClick={reset}>
                    Clear filters
                  </button>
                )}
                {canAssign && (
                  <Link className="btn-primary text-xs" to="/findings">
                    <Plus size={14} />Go to Audit findings
                  </Link>
                )}
                {!canAssign && (
                  <Link className="btn-secondary text-xs" to="/findings">
                    View audit findings →
                  </Link>
                )}
              </div>
            </div>
          );
        }
        return (
          <Table
            head={['Action', 'Finding', 'Responsible', 'Deadline', 'Status', 'Actions']}
            empty="No corrective actions."
            rows={items.map((a) => ({ key: a._id, cells: [
              <Link className="link" to={`/actions/${a._id}`}>{a.task}</Link>,
              a.findingId?.title,
              a.assigneeId?.name,
              deadlineCell(a),
              <Badge value={a.status} />,
              rowActions(a),
            ]}))}
          />
        );
      })()}
    </Page>
  );
}

export function ActionView() {
  const { id } = useParams();
  const { user } = useApp();
  const { data: a, error, reload } = useFetch(`/actions/${id}`);
  const [note, setNote] = useState('');
  const [result, setResult] = useState('');
  const [run, busy] = useAction();
  if (error) return <ErrorBox>{error}</ErrorBox>;
  if (!a) return <Loading />;
  const mine = a.assigneeId?._id === user._id && ['OPEN', 'IN_PROGRESS'].includes(a.status);
  const update = (submit) => run(async () => { await api.patch(`/actions/${id}`, { note, submit }); setNote(''); reload(); }, submit ? 'Sent for verification' : 'Progress saved');
  const verify = (accepted) => run(async () => { await api.post(`/actions/${id}/verification`, { accepted, result }); setResult(''); reload(); }, accepted ? 'Action verified' : 'Action reopened');
  return (
    <Page title="Corrective action" subtitle={`${a.assigneeId?.name} · due ${fmtDate(a.deadline)}`} actions={<Badge value={a.status} />}>
      <div className="card space-y-3">
        <div><div className="label">Finding</div><Link className="link text-sm" to={`/findings/${a.findingId?._id}`}>{a.findingId?.title}</Link> <Badge value={a.findingId?.severity} /></div>
        <div><div className="label">Required action</div><p className="text-sm">{a.task}</p></div>
        {a.verificationResult && <div><div className="label">Verification result</div><p className="text-sm">{a.verificationResult} {a.verifiedBy && <span className="text-slate-400">— {a.verifiedBy.name}</span>}</p></div>}
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="card space-y-3">
          <h2 className="font-bold">Progress notes</h2>
          {a.progressNotes.map((n) => <div key={n._id} className="border-l-2 border-brand-500 pl-3 text-sm">{n.note}<div className="text-xs text-slate-400">{n.author?.name} · {fmtTime(n.date)}</div></div>)}
          {!a.progressNotes.length && <p className="text-sm text-slate-400">No notes yet.</p>}
          {mine && <textarea className="input" rows={3} placeholder="What has been done?" value={note} onChange={(e) => setNote(e.target.value)} />}
        </div>
        <div className="card space-y-3">
          <h2 className="font-bold">Evidence</h2>
          <Files files={a.files} onUpload={mine ? async (file) => { await api.upload(`/actions/${id}/files`, file); reload(); } : null} />
        </div>
      </div>
      {mine && <div className="flex justify-end gap-2"><button type="button" className="btn-secondary" disabled={busy} onClick={() => update(false)}>Save progress</button><button type="button" className="btn-primary" disabled={busy} onClick={() => update(true)}>Submit for verification</button></div>}
      {a.status === 'SUBMITTED' && user.role === 'QA_DIRECTORATE' && (
        <div className="card space-y-3 border-brand-500">
          <h2 className="font-bold">Verification</h2>
          <textarea className="input" rows={2} placeholder="Verification result, or reason for reopening" value={result} onChange={(e) => setResult(e.target.value)} />
          <div className="flex justify-end gap-2"><button type="button" className="btn-warn" disabled={busy} onClick={() => verify(false)}>Reopen</button><button type="button" className="btn-primary" disabled={busy} onClick={() => verify(true)}>Verify and close</button></div>
        </div>
      )}
    </Page>
  );
}
