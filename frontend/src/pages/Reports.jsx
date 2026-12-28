import { useState } from 'react';
import { FileDown, Plus, Trash2, ArrowUp } from 'lucide-react';
import { api, qs } from '../api';
import { useApp, useFetch, useAction, Page, Loading, ErrorBox, Table, Badge, Select, FormModal, Field, fmtDate, termName } from '../ui';

const TYPES = [['submission', 'Course plan submission status'], ['approval', 'Approval status'], ['findings', 'Outstanding audit findings'], ['actions', 'Corrective action progress'], ['compliance', 'Departmental compliance'], ['progress', 'Progress report completion'], ['observations', 'Classroom observation summary']];

export function Reports() {
  const { user } = useApp();
  const types = user.role === 'QA_COMMITTEE' ? TYPES.filter((t) => ['findings', 'actions', 'observations'].includes(t[0])) : TYPES;
  const [type, setType] = useState(types[0][0]);
  const [f, setF] = useState({ termId: '', collegeId: '', departmentId: '' });
  const terms = useFetch('/terms').data || [];
  const colleges = useFetch('/colleges').data || [];
  const departments = (useFetch('/departments').data || []).filter((d) => !f.collegeId || d.collegeId?._id === f.collegeId);
  const { data, error, loading } = useFetch(`/reports/${type}${qs(f)}`);
  const [run, busy] = useAction();
  const exportAs = (format) => run(() => api.download(`/reports/${type}${qs({ ...f, format })}`, `${type}-report.${format}`));
  const wide = user.role === 'QA_DIRECTORATE';
  return (
    <Page title="QA reports" subtitle="Data is limited to your unit."
      actions={['pdf', 'xlsx'].map((x) => <button key={x} type="button" className="btn-secondary" disabled={busy} onClick={() => exportAs(x)}><FileDown size={15} />{x === 'pdf' ? 'PDF' : 'Excel'}</button>)}>
      <div className="card grid gap-3 p-4 sm:grid-cols-4">
        <Field label="Report"><select className="input" value={type} onChange={(e) => setType(e.target.value)}>{types.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
        <Field label="Academic term"><Select value={f.termId} onChange={(termId) => setF({ ...f, termId })} placeholder="All terms" options={terms.map((t) => [t._id, termName(t)])} /></Field>
        {wide && <Field label="College"><Select value={f.collegeId} onChange={(collegeId) => setF({ ...f, collegeId, departmentId: '' })} placeholder="All colleges" options={colleges.map((c) => [c._id, c.name])} /></Field>}
        {(wide || user.role === 'DEAN') && <Field label="Department"><Select value={f.departmentId} onChange={(departmentId) => setF({ ...f, departmentId })} placeholder="All departments" options={departments.filter((d) => wide || d.collegeId?._id === user.collegeId?._id).map((d) => [d._id, d.name])} /></Field>}
      </div>
      {error && <ErrorBox>{error}</ErrorBox>}
      {loading ? <Loading /> : data && <Table head={data.columns} empty="No data for these filters." rows={data.rows.map((r, i) => ({ key: i, cells: r }))} />}
    </Page>
  );
}

export function Templates() {
  const [docType, setDocType] = useState('COURSE_PLAN');
  const { data, reload } = useFetch(`/templates/${docType}`);
  return (
    <Page title="Templates & archive" subtitle="The university form is built in. Fields added here appear below it; submitted documents keep their version.">
      <div className="w-64"><select aria-label="Document type" className="input" value={docType} onChange={(e) => setDocType(e.target.value)}><option value="COURSE_PLAN">Course plan</option><option value="PROGRESS_REPORT">Progress report</option></select></div>
      {data !== undefined && (!data || data.docType === docType) ? <TemplateEditor key={`${docType}-${data?.version}`} docType={docType} template={data} reload={reload} /> : <Loading />}
      <Archive />
    </Page>
  );
}

function TemplateEditor({ docType, template, reload }) {
  const [fields, setFields] = useState(template?.fields || []);
  const [run, busy] = useAction();
  const set = (i, patch) => setFields(fields.map((f, j) => (j === i ? { ...f, ...patch } : f)));
  const up = (i) => { const next = [...fields]; [next[i - 1], next[i]] = [next[i], next[i - 1]]; setFields(next); };
  return (
    <div className="card space-y-3">
      <h2 className="font-bold">Additional fields <span className="text-sm font-normal text-slate-400">version {template?.version || 0}</span></h2>
      {fields.map((f, i) => (
        <div key={i} className="flex flex-wrap items-center gap-2">
          <input className="input min-w-48 flex-1" aria-label="Field label" value={f.label} onChange={(e) => set(i, { label: e.target.value })} />
          <select className="input w-36" aria-label="Field type" value={f.type} onChange={(e) => set(i, { type: e.target.value })}><option value="text">Short text</option><option value="textarea">Long text</option><option value="number">Number</option></select>
          <label className="flex items-center gap-1 text-sm"><input type="checkbox" className="accent-brand-600" checked={f.required} onChange={(e) => set(i, { required: e.target.checked })} />Required</label>
          <button type="button" aria-label="Move up" disabled={!i} className="cursor-pointer text-slate-400 disabled:opacity-30" onClick={() => up(i)}><ArrowUp size={16} /></button>
          <button type="button" aria-label="Remove field" className="cursor-pointer text-slate-400 hover:text-rose-600" onClick={() => setFields(fields.filter((_, j) => j !== i))}><Trash2 size={16} /></button>
        </div>
      ))}
      <div className="flex justify-between">
        <button type="button" className="btn-secondary" onClick={() => setFields([...fields, { label: '', type: 'textarea', required: true }])}><Plus size={15} />Add field</button>
        <button type="button" className="btn-primary" disabled={busy} onClick={() => run(async () => { await api.put(`/templates/${docType}`, { fields }); reload(); }, 'New template version saved')}>Save template</button>
      </div>
    </div>
  );
}

function Archive() {
  const terms = (useFetch('/terms').data || []).filter((t) => new Date(t.end) < new Date());
  const [termId, setTermId] = useState('');
  const [run] = useAction();
  const { toast } = useApp();
  const go = (restore) => run(async () => { const r = await api.post('/archive', { termId, restore }); toast(`${r.count} records ${restore ? 'restored' : 'archived'}`); });
  return (
    <div className="card space-y-3">
      <h2 className="font-bold">Archive a finished term</h2>
      <p className="text-sm text-slate-500">Approved, rejected and closed records move to the archive and remain searchable there.</p>
      <div className="flex flex-wrap gap-2"><div className="w-64"><Select value={termId} onChange={setTermId} options={terms.map((t) => [t._id, termName(t)])} placeholder={terms.length ? 'Select a term' : 'No finished term yet'} /></div>
        <button type="button" className="btn-primary" disabled={!termId} onClick={() => window.confirm('Archive this term?') && go(false)}>Archive</button>
        <button type="button" className="btn-secondary" disabled={!termId} onClick={() => go(true)}>Restore</button></div>
    </div>
  );
}

export function Delegations() {
  const { data, error, reload } = useFetch('/delegations');
  const [open, setOpen] = useState(false);
  const [run] = useAction();
  return (
    <Page title="Approval delegation" subtitle="Let a colleague review on your behalf while you are away. Every use is recorded."
      actions={<button type="button" className="btn-primary" onClick={() => setOpen(true)}><Plus size={16} />Delegate</button>}>
      {error && <ErrorBox>{error}</ErrorBox>}
      <Table head={['Delegate', 'Period', 'Reason', 'State', '']} empty="No delegations."
        rows={(data?.items || []).map((d) => { const over = new Date(d.end) < new Date(); return { key: d._id, cells: [d.toUserId?.name, `${fmtDate(d.start)} – ${fmtDate(d.end)}`, d.reason || '—',
          <Badge value={d.revoked || over ? 'x' : 'ACTIVE'} label={d.revoked ? 'Revoked' : over ? 'Ended' : 'Active'} />,
          !d.revoked && !over && <button type="button" className="link cursor-pointer" onClick={() => run(async () => { await api.del(`/delegations/${d._id}`); reload(); }, 'Revoked')}>Revoke</button>] }; })} />
      {open && <FormModal title="New delegation" onClose={() => setOpen(false)}
        fields={[{ name: 'toUserId', label: 'Delegate to', type: 'select', wide: true, options: (data?.candidates || []).map((u) => [u._id, u.name]) }, { name: 'start', label: 'From', type: 'date' }, { name: 'end', label: 'To', type: 'date' }, { name: 'reason', label: 'Reason', wide: true, required: false }]}
        onSubmit={async (v) => { await api.post('/delegations', v); reload(); }} />}
    </Page>
  );
}
