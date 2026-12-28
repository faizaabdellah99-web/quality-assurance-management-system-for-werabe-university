import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Plus, Check, Undo2, Ban, Send, Save, Lock, Printer, Table2, Eye, Pencil, Trash2, FileDown, History, RotateCcw } from 'lucide-react';
import { api, qs } from '../api';
import { useApp, useFetch, useAction, Page, Loading, ErrorBox, Table, Badge, Select, Files, FormModal, Field, STATUS_LABEL, ROLE_LABEL, fmtDate, fmtTime, termName } from '../ui';
import UniversityForm, { startContent } from '../forms';

const TITLE = { 'course-plans': 'Course plans', 'progress-reports': 'Progress reports' };
const STATUSES = ['DRAFT', 'UNDER_HOD', 'UNDER_DEAN', 'UNDER_QA', 'APPROVED', 'RETURNED', 'REJECTED'];

const WORKFLOW_HINT = {
  UNDER_HOD:  'በDepartment Head እጅ ይጠበቃል',
  UNDER_DEAN: 'በDean እጅ ይጠበቃል',
  UNDER_QA:   'በQA Directorate እጅ ይጠበቃል',
  APPROVED:   'ሙሉ በሙሉ ፀድቋል',
  RETURNED:   'ለማስተካከያ ተመልሷል',
  REJECTED:   'ተቀባይነት አላገኘም',
};

// Label shown in the "Reviewer" column for each status
const REVIEWER_LABEL = {
  UNDER_HOD:  'HoD',
  UNDER_DEAN: 'Dean',
  UNDER_QA:   'QA Directorate',
  APPROVED:   '✓ Approved',
  RETURNED:   'Returned',
  REJECTED:   'Rejected',
  DRAFT:      '—',
};

export function Documents() {
  const { kind } = useParams();
  return <List key={kind} kind={kind} />;
}

function List({ kind }) {
  const { user } = useApp();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [f, setF] = useState({ q: '', status: searchParams.get('status') || '', termId: '', departmentId: '', collegeId: '', type: '', pending: searchParams.get('pending') === 'true', archived: false, page: 1 });
  const set = (k, v) => setF((s) => ({ ...s, [k]: v, page: k === 'page' ? v : 1 }));
  const reset = () => setF({ q: '', status: '', termId: '', departmentId: '', collegeId: '', type: '', pending: false, archived: false, page: 1 });
  const hasFilters = f.q || f.status || f.termId || f.departmentId || f.collegeId || f.type || f.pending || f.archived;
  const { data, error, loading, reload } = useFetch(`/${kind}${qs(f)}`);
  const terms = useFetch('/terms').data || [];
  const departments = useFetch('/departments').data || [];
  const colleges = useFetch('/colleges').data || [];
  const teacher = user.role === 'TEACHER';
  const assignments = useFetch(teacher ? '/assignments' : null).data || [];
  const [creating, setCreating] = useState(false);
  const report = kind === 'progress-reports';
  const [run] = useAction();

  const handleDelete = (d) => {
    if (!window.confirm(`Delete draft "${d.courseId?.code}"? This cannot be undone.`)) return;
    run(async () => { await api.del(`/${kind}/${d._id}`); reload(); }, 'Draft deleted');
  };

  // Version display: show "Draft" badge for unsubmitted, "v{n}" for submitted
  const versionLabel = (d) =>
    d.latestVersion === 0
      ? <Badge value="DRAFT" label="Draft" />
      : <span className="font-semibold text-slate-700">v{d.latestVersion}</span>;

  // Smart action buttons per row (teacher only)
  const rowActions = (d) => {
    const isDraft   = d.status === 'DRAFT';
    const isNew     = isDraft && d.latestVersion === 0;
    const returned  = d.status === 'RETURNED';
    const submitted = ['UNDER_HOD', 'UNDER_DEAN', 'UNDER_QA'].includes(d.status);
    const done      = ['APPROVED', 'REJECTED'].includes(d.status);
    return (
      <div className="flex items-center gap-1 flex-wrap">
        {/* Open — always visible */}
        <Link
          to={`/documents/${kind}/${d._id}`}
          className="btn-secondary py-1 px-2 text-xs flex items-center gap-1"
          title="Open"
        >
          <Eye size={13} />Open
        </Link>

        {/* Draft: Edit + Delete */}
        {isDraft && (
          <Link
            to={`/documents/${kind}/${d._id}`}
            className="btn-secondary py-1 px-2 text-xs flex items-center gap-1 text-brand-600"
            title="Edit draft"
          >
            <Pencil size={13} />Edit
          </Link>
        )}
        {isNew && (
          <button
            type="button"
            className="btn-secondary py-1 px-2 text-xs flex items-center gap-1 text-rose-600 hover:bg-rose-50"
            title="Delete draft"
            onClick={() => handleDelete(d)}
          >
            <Trash2 size={13} />Delete
          </button>
        )}

        {/* Returned: Revise */}
        {returned && (
          <Link
            to={`/documents/${kind}/${d._id}`}
            className="btn-secondary py-1 px-2 text-xs flex items-center gap-1 text-amber-600 hover:bg-amber-50"
            title="Revise and resubmit"
          >
            <RotateCcw size={13} />Revise
          </Link>
        )}

        {/* Submitted / done: Export PDF + History */}
        {(submitted || done) && (
          <>
            <button
              type="button"
              className="btn-secondary py-1 px-2 text-xs flex items-center gap-1"
              title="Export as PDF"
              onClick={() => window.open(`/documents/${kind}/${d._id}?print=1`, '_blank')}
            >
              <FileDown size={13} />Export
            </button>
            <Link
              to={`/documents/${kind}/${d._id}#history`}
              className="btn-secondary py-1 px-2 text-xs flex items-center gap-1 text-slate-500"
              title="View decision history"
            >
              <History size={13} />History
            </Link>
          </>
        )}
      </div>
    );
  };

  const tableHead = teacher
    ? ['Course', 'Term', 'Version', 'Status', 'Reviewer', 'Updated', 'Actions']
    : ['Course', 'Teacher', 'Term', 'Version', 'Status', 'Updated'];

  const tableRows = (data?.items || []).map((d) => {
    const courseName = <span className="font-medium">{d.courseId?.code} — {d.courseId?.title}{d.type && ` (${d.type === 'MID' ? 'Mid' : 'End'})`}</span>;
    const statusCell = (
      <div className="flex gap-1 items-center">
        <Badge value={d.status} />
        {d.isLate && <Badge value="CRITICAL" label="Late" />}
        {teacher && WORKFLOW_HINT[d.status] && (
          <span
            className="relative group cursor-default"
            aria-label={WORKFLOW_HINT[d.status]}
          >
            <span className="inline-flex size-4 items-center justify-center rounded-full bg-slate-200 text-slate-500 text-[10px] font-bold leading-none select-none">?</span>
            <span className="pointer-events-none absolute left-1/2 bottom-full mb-1.5 -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-800 px-2.5 py-1 text-xs text-white opacity-0 shadow-md transition-opacity group-hover:opacity-100 z-10">
              {WORKFLOW_HINT[d.status]}
            </span>
          </span>
        )}
      </div>
    );
    // Reviewer cell: show current level + department/college name where known
    const reviewerDept = d.departmentId?.name || d.collegeId?.name || '';
    const reviewerBase = REVIEWER_LABEL[d.status] || '—';
    const reviewerCell = (
      <span className="text-xs text-slate-500 whitespace-nowrap">
        {reviewerBase}
        {reviewerDept && ['UNDER_HOD', 'UNDER_DEAN', 'UNDER_QA'].includes(d.status) && (
          <span className="block text-slate-400">{reviewerDept}</span>
        )}
      </span>
    );

    if (teacher) {
      return { key: d._id, cells: [courseName, termName(d.termId), versionLabel(d), statusCell, reviewerCell, fmtDate(d.updatedAt), rowActions(d)] };
    }
    return { key: d._id, cells: [
      <Link className="link" to={`/documents/${kind}/${d._id}`}>{d.courseId?.code} — {d.courseId?.title}{d.type && ` (${d.type === 'MID' ? 'Mid' : 'End'})`}</Link>,
      d.teacherId?.name, termName(d.termId), versionLabel(d), statusCell, fmtDate(d.updatedAt),
    ]};
  });

  return (
    <Page title={TITLE[kind]} subtitle={teacher ? (report ? 'Track submitted reports and submit new ones.' : 'Prepare, submit and track your documents.') : 'Review and search documents within your unit.'}
      actions={teacher ? <button type="button" className="btn-primary" onClick={() => setCreating(true)}><Plus size={16} />New {report ? 'report' : 'course plan'}</button>
        : report && <Link className="btn-secondary" to="/coverage-summary"><Table2 size={16} />Coverage summary sheet</Link>}>

      {report && teacher && (
        <div className="rounded-lg border border-sky-200 bg-sky-50 px-4 py-2.5 text-xs text-sky-800">
          Progress reports follow the course plan for the same course and term.{' '}
          <Link className="font-semibold underline hover:text-sky-900" to="/documents/course-plans">View course plans →</Link>
        </div>
      )}

      {/* ---- Filters ---- */}
      <div className="card grid gap-3 p-3 sm:grid-cols-4">
        <input className="input" placeholder={teacher ? 'Search by course code or title…' : 'Search course or teacher…'} value={f.q} onChange={(e) => set('q', e.target.value)} />
        <Select value={f.status} onChange={(v) => set('status', v)} placeholder="All statuses" options={STATUSES.map((s) => [s, STATUS_LABEL[s]])} />
        <Select value={f.termId} onChange={(v) => set('termId', v)} placeholder="All terms" options={terms.map((t) => [t._id, termName(t)])} />
        {/* Teacher sees Report Type filter on progress reports, course filter on course plans; non-teachers see department */}
        {teacher ? (
          report ? (
            <Select
              value={f.type || ''}
              onChange={(v) => set('type', v)}
              placeholder="All types"
              options={[['MID', 'Mid-semester'], ['END', 'End of semester']]}
            />
          ) : (
            <Select
              value={f.courseId || ''}
              onChange={(v) => set('courseId', v)}
              placeholder="All my courses"
              options={assignments.map((a) => [a.courseId._id, `${a.courseId.code} ${a.courseId.title}`])}
            />
          )
        ) : (
          <Select value={f.departmentId} onChange={(v) => set('departmentId', v)} placeholder="All departments" options={departments.map((d) => [d._id, d.name])} />
        )}
        {user.role === 'QA_DIRECTORATE' && <Select value={f.collegeId} onChange={(v) => set('collegeId', v)} placeholder="All colleges" options={colleges.map((c) => [c._id, c.name])} />}
        <div className="flex flex-wrap gap-2 text-sm sm:col-span-4">
          {!teacher && (
            <button
              type="button"
              onClick={() => set('pending', !f.pending)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition ${f.pending ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'}`}
            >
              Waiting for my decision
            </button>
          )}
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
              className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-white px-3 py-1 text-xs font-medium text-rose-600 transition hover:bg-rose-50 ml-auto"
            >
              ✕ Reset filters
            </button>
          )}
        </div>
      </div>

      {error && <ErrorBox>{error}</ErrorBox>}
      {loading && !data ? <Loading /> : (
        <Table empty="No documents match." head={tableHead} rows={tableRows} />
      )}
      {data && data.total > data.limit && (
        <div className="flex items-center justify-end gap-3 text-sm">
          <button type="button" className="btn-secondary" disabled={f.page <= 1} onClick={() => set('page', f.page - 1)}>Previous</button>
          Page {f.page} of {Math.ceil(data.total / data.limit)}
          <button type="button" className="btn-secondary" disabled={f.page * data.limit >= data.total} onClick={() => set('page', f.page + 1)}>Next</button>
        </div>
      )}
      {creating && (
        <FormModal title={`New ${report ? 'progress report' : 'course plan'}`} submitLabel="Create draft" onClose={() => setCreating(false)} initial={{ type: 'MID' }}
          fields={[
            { name: 'assignmentId', label: 'Assigned course', type: 'select', wide: true, options: assignments.map((a) => [a._id, `${a.courseId.code} ${a.courseId.title} — ${termName(a.termId)}`]) },
            ...(report ? [{ name: 'type', label: 'Report type', type: 'select', options: [['MID', 'Mid-semester'], ['END', 'End of semester']] }] : []),
          ]}
          onSubmit={async (v) => { const doc = await api.post(`/${kind}`, v); navigate(`/documents/${kind}/${doc._id}`); }} />
      )}
    </Page>
  );
}

export function DocumentView() {
  const { kind, id } = useParams();
  const { data: doc, error, reload } = useFetch(`/${kind}/${id}`);
  if (error) return <ErrorBox>{error}</ErrorBox>;
  if (!doc || doc._id !== id) return <Loading />;
  const level = { HOD: 1, DEAN: 2, QA: 3 };
  const at = doc.status === 'APPROVED' ? 4 : doc.status === 'DRAFT' ? 0 : level[doc.currentLevel || doc.returnedByLevel] || 0;
  const stopped = ['RETURNED', 'REJECTED'].includes(doc.status);

  return (
    <Page title={`${doc.courseId.code} — ${doc.courseId.title}`} subtitle={`${doc.type ? `${doc.type === 'MID' ? 'Mid-semester' : 'End of semester'} progress report` : 'Course plan'} · ${doc.teacherId.name} · ${doc.departmentId.name} · ${termName(doc.termId)}`}
      actions={<><Badge value={doc.status} />{doc.isLate && <Badge value="CRITICAL" label="Submitted late" />}<button type="button" className="btn-secondary" onClick={() => window.print()}><Printer size={15} />Print / PDF</button></>}>
      <ol className="print:hidden card flex items-center gap-2 overflow-x-auto p-4 text-xs font-semibold">
        {['Teacher', 'HoD', 'Dean', 'QA Directorate', 'Approved'].map((s, i) => (
          <li key={s} className="flex flex-1 items-center gap-2 whitespace-nowrap">
            <span className={`flex size-6 items-center justify-center rounded-full ${i < at || at === 4 ? 'bg-brand-600 text-white' : i === at ? (stopped ? 'bg-amber-500 text-white' : 'bg-gold text-white') : 'bg-slate-200 text-slate-500'}`}>{i < at || at === 4 ? <Check size={14} /> : i + 1}</span>
            {s}{i < 4 && <span className="h-px min-w-4 flex-1 bg-slate-200" />}
          </li>
        ))}
      </ol>
      <div className="grid items-start gap-5 xl:grid-cols-4 print:block">
        <div className="min-w-0 space-y-5 xl:col-span-3">
          {doc.canEdit ? <Editor key={`${doc._id}-${doc.latestVersion}`} doc={doc} kind={kind} reload={reload} /> : <Content doc={doc} />}
          {doc.canDecide && <Decide doc={doc} kind={kind} reload={reload} />}
        </div>
        <div className="space-y-5 print:hidden">
          <div className="card">
            <h2 className="mb-3 font-bold">Decision history</h2>
            {!doc.approvals.length && <p className="text-sm text-slate-400">No decisions yet.</p>}
            {doc.approvals.map((a) => (
              <div key={a._id} className="mb-3 border-l-2 border-slate-200 pl-3 text-sm">
                <div className="flex flex-wrap items-center gap-2"><Badge value={a.decision} /><span className="text-xs text-slate-400">v{a.versionNo} · {fmtTime(a.createdAt)}</span></div>
                <div className="mt-1 font-medium">{a.reviewerId?.name} <span className="font-normal text-slate-400">({a.level}{a.onBehalfOf ? `, for ${a.onBehalfOf.name}` : ''})</span></div>
                {a.comment && <p className="mt-1 text-slate-600">{a.comment}</p>}
              </div>
            ))}
          </div>
          <div className="card">
            <h2 className="mb-3 font-bold">Versions</h2>
            {!doc.versions.length && <p className="text-sm text-slate-400">Not submitted yet.</p>}
            {doc.versions.map((v) => (
              <div key={v._id} className="border-t border-slate-100 py-2 text-sm">
                <div className="flex justify-between font-semibold"><span>Version {v.versionNo} <Badge value={(() => { const last = doc.approvals.filter((a) => a.versionNo === v.versionNo).at(-1); return v.locked ? 'APPROVED' : last && last.decision !== 'APPROVE' ? last.decision : v.versionNo === doc.latestVersion ? doc.status : 'x'; })()} label={!v.locked && v.versionNo !== doc.latestVersion && !doc.approvals.some((a) => a.versionNo === v.versionNo && a.decision !== 'APPROVE') ? 'Superseded' : undefined} /></span>{v.locked && <Lock size={14} aria-label="Locked" />}</div>
                <div className="text-xs text-slate-400">{v.authorId?.name} · {fmtTime(v.createdAt)}</div>
                {v.revisionReason && <p className="text-slate-600">{v.revisionReason}</p>}
              </div>
            ))}
          </div>
        </div>
      </div>
    </Page>
  );
}

function Extra({ fields = [], content, onChange }) {
  return fields.map((f) => (
    <div key={f.key}>
      <div className="label">{f.label}{onChange && f.required ? ' *' : ''}</div>
      {!onChange ? <p className="text-sm whitespace-pre-wrap">{content[f.key] || '—'}</p>
        : f.type === 'textarea' ? <textarea aria-label={f.label} className="input" rows={3} value={content[f.key] || ''} onChange={(e) => onChange({ ...content, [f.key]: e.target.value })} />
          : <input aria-label={f.label} className="input" type={f.type} value={content[f.key] || ''} onChange={(e) => onChange({ ...content, [f.key]: e.target.value })} />}
    </div>
  ));
}

function Content({ doc }) {
  const [no, setNo] = useState(doc.latestVersion);
  const version = doc.versions.find((v) => v.versionNo === no) || doc.versions[0];
  if (!version) return <div className="card text-sm text-slate-500">The teacher has not submitted this document yet.</div>;
  return (
    <div className="card space-y-4 print:border-0 print:p-0 print:shadow-none">
      <div className="flex items-center justify-between gap-3 print:hidden">
        <h2 className="font-bold">Document</h2>
        <select aria-label="Version" className="input w-auto" value={version.versionNo} onChange={(e) => setNo(Number(e.target.value))}>{doc.versions.map((v) => <option key={v._id} value={v.versionNo}>Version {v.versionNo}</option>)}</select>
      </div>
      <UniversityForm doc={doc} version={version} content={version.content || {}} />
      <Extra fields={version.templateFields} content={version.content || {}} />
      <div className="print:hidden"><div className="label">Attachments</div><Files files={version.fileIds} /></div>
    </div>
  );
}

function Editor({ doc, kind, reload }) {
  const [content, setContent] = useState(() => startContent(doc));
  const [reason, setReason] = useState(doc.draft.revisionReason || '');
  const [run, busy] = useAction();
  const save = () => api.patch(`/${kind}/${doc._id}`, { content, revisionReason: reason });
  return (
    <div className="card space-y-4">
      <h2 className="font-bold print:hidden">{doc.status === 'RETURNED' ? 'Revise and resubmit' : 'Fill in the university form'}</h2>
      {doc.status === 'RETURNED' && <div className="print:hidden"><ErrorBox>Returned: {doc.approvals.at(-1)?.comment}</ErrorBox></div>}
      <UniversityForm doc={doc} content={content} onChange={setContent} />
      <Extra fields={doc.template?.fields} content={content} onChange={setContent} />
      <div className="space-y-4 print:hidden">
        {doc.latestVersion > 0 && <Field label="What did you change?"><input className="input" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} /></Field>}
        <div><div className="label">Attachments (PDF, Word, Excel, images · max 20 MB)</div>
          <Files files={doc.draft.files} onUpload={async (file) => { await save(); await api.upload(`/${kind}/${doc._id}/files`, file); reload(); }}
            onRemove={(f) => run(async () => { await save(); await api.del(`/${kind}/${doc._id}/files/${f._id}`); reload(); })} />
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
          <button type="button" className="btn-secondary" disabled={busy} onClick={() => run(save, 'Draft saved')}><Save size={15} />Save draft</button>
          <button type="button" className="btn-primary" disabled={busy} onClick={() => window.confirm('Submit this document for review?') && run(async () => { await save(); await api.post(`/${kind}/${doc._id}/submit`); reload(); }, 'Submitted for review')}><Send size={15} />Submit</button>
        </div>
      </div>
    </div>
  );
}

function Decide({ doc, kind, reload }) {
  const { user } = useApp();
  const [comment, setComment] = useState('');
  const [run, busy] = useAction();
  const decide = (decision, verb) => {
    if (decision !== 'APPROVE' && !comment.trim()) return run(async () => { throw new Error('Write a comment first'); });
    if (!window.confirm(`${verb} version ${doc.latestVersion}?`)) return null;
    return run(async () => { await api.post(`/${kind}/${doc._id}/decisions`, { decision, comment }); setComment(''); reload(); }, 'Decision recorded');
  };
  return (
    <div className="card space-y-3 border-brand-500 print:hidden">
      <h2 className="font-bold">Your decision <span className="text-sm font-normal text-slate-400">as {ROLE_LABEL[user.role]}</span></h2>
      <textarea className="input" rows={3} placeholder="Comment (required to return or reject)" value={comment} onChange={(e) => setComment(e.target.value)} />
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className="btn-danger" disabled={busy} onClick={() => decide('REJECT', 'Reject')}><Ban size={15} />Reject</button>
        <button type="button" className="btn-warn" disabled={busy} onClick={() => decide('RETURN', 'Return')}><Undo2 size={15} />Return for revision</button>
        <button type="button" className="btn-primary" disabled={busy} onClick={() => decide('APPROVE', 'Approve')}><Check size={15} />Approve</button>
      </div>
    </div>
  );
}
