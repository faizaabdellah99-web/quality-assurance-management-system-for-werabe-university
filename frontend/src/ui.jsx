import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Paperclip, Upload, X, Inbox, Loader2 } from 'lucide-react';
import { api } from './api';

export const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);

export const ROLE_LABEL = { TEACHER: 'Teacher', HOD: 'Head of Department', DEAN: 'College Dean', QA_COMMITTEE: 'College QA Committee', QA_DIRECTORATE: 'QA Directorate', SYSTEM_ADMIN: 'System Administrator' };
export const STATUS_LABEL = {
  DRAFT: 'Draft', UNDER_HOD: 'Under HoD review', UNDER_DEAN: 'Under Dean review', UNDER_QA: 'Under QA review', APPROVED: 'Approved', RETURNED: 'Returned', REJECTED: 'Rejected',
  RECORDED: 'Recorded', VALIDATED: 'Validated', ASSIGNED: 'Assigned', CLOSED: 'Closed', DISMISSED: 'Dismissed',
  OPEN: 'Open', IN_PROGRESS: 'In progress', SUBMITTED: 'Awaiting verification', VERIFIED: 'Verified',
  MINOR: 'Minor', MAJOR: 'Major', CRITICAL: 'Critical', ACTIVE: 'Active', LOCKED: 'Locked', DEACTIVATED: 'Deactivated',
  APPROVE: 'Approved', RETURN: 'Returned', REJECT: 'Rejected',
};
const TONE = {
  emerald: ['APPROVED', 'APPROVE', 'VERIFIED', 'CLOSED', 'ACTIVE'], amber: ['RETURNED', 'RETURN', 'MAJOR', 'SUBMITTED', 'LOCKED', 'RECORDED'],
  rose: ['REJECTED', 'REJECT', 'CRITICAL', 'DEACTIVATED'], sky: ['UNDER_HOD', 'UNDER_DEAN', 'UNDER_QA', 'IN_PROGRESS', 'ASSIGNED', 'VALIDATED'],
};
const TONE_CLASS = { emerald: 'bg-emerald-100 text-emerald-800', amber: 'bg-amber-100 text-amber-800', rose: 'bg-rose-100 text-rose-800', sky: 'bg-sky-100 text-sky-800', slate: 'bg-slate-100 text-slate-700' };
export const Badge = ({ value, label }) => {
  const tone = Object.keys(TONE).find((k) => TONE[k].includes(value)) || 'slate';
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${TONE_CLASS[tone]}`}>{label || STATUS_LABEL[value] || value}</span>;
};

// Dates are shown in East Africa Time.
const zone = { timeZone: 'Africa/Addis_Ababa' };
export const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-GB', { ...zone, day: 'numeric', month: 'short', year: 'numeric' }) : '—');
export const fmtTime = (d) => (d ? new Date(d).toLocaleString('en-GB', { ...zone, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');
export const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export const termName = (t) => (t ? `${t.year} · Sem ${t.semester}` : '—');

export function useFetch(path) {
  const [state, setState] = useState({ data: null, error: '', loading: Boolean(path) });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!path) return undefined;
    let live = true;
    setState((s) => ({ ...s, loading: true, error: '' }));
    api.get(path).then((data) => live && setState({ data, error: '', loading: false }))
      .catch((e) => live && setState({ data: null, error: e.message, loading: false }));
    return () => { live = false; };
  }, [path, tick]);
  return { ...state, reload: useCallback(() => setTick((t) => t + 1), []) };
}

/** Run an action, show the result as a toast. Returns true on success. */
export function useAction() {
  const { toast } = useApp();
  const [busy, setBusy] = useState(false);
  const run = async (fn, success) => {
    setBusy(true);
    try { await fn(); if (success) toast(success); return true; } catch (e) { toast(e.message, 'error'); return false; } finally { setBusy(false); }
  };
  return [run, busy];
}

export const Page = ({ title, subtitle, actions, children }) => (
  <div className="mx-auto max-w-6xl space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3 print:hidden">
      <div><h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>{subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}</div>
      <div className="flex flex-wrap items-center gap-2">{actions}</div>
    </div>
    {children}
  </div>
);
export const Loading = () => <div className="flex justify-center p-10 text-brand-600"><Loader2 className="animate-spin" aria-label="Loading" /></div>;
export const ErrorBox = ({ children }) => <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{children}</div>;
export const Empty = ({ children = 'Nothing here yet.' }) => <div className="flex flex-col items-center gap-2 p-8 text-center text-sm text-slate-400"><Inbox size={28} />{children}</div>;

export function Table({ head, rows, empty }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <table className="min-w-full divide-y divide-slate-200">
        <thead className="bg-slate-50"><tr>{head.map((h, i) => <th key={i} className="th">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-slate-100">{rows.map((r) => <tr key={r.key} className="hover:bg-slate-50">{r.cells.map((c, i) => <td key={i} className="td">{c}</td>)}</tr>)}</tbody>
      </table>
      {!rows.length && <Empty>{empty}</Empty>}
    </div>
  );
}

export const Field = ({ label, children, wide }) => <label className={`block ${wide ? 'sm:col-span-2' : ''}`}><span className="label">{label}</span>{children}</label>;
export const Select = ({ value, onChange, options, placeholder = 'Select…', ...rest }) => (
  <select className="input" value={value ?? ''} onChange={(e) => onChange(e.target.value)} {...rest}>
    <option value="">{placeholder}</option>
    {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
  </select>
);

export function Modal({ title, onClose, children }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-40 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4 sm:p-10">
      <div role="dialog" aria-modal="true" aria-label={title} className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between"><h2 className="text-lg font-bold">{title}</h2><button type="button" onClick={onClose} aria-label="Close" className="cursor-pointer text-slate-400 hover:text-slate-700"><X /></button></div>
        {children}
      </div>
    </div>
  );
}

/** Form in a modal. fields: [{name,label,type,options,wide,required}] */
export function FormModal({ title, fields, initial = {}, onSubmit, onClose, submitLabel = 'Save' }) {
  const [values, setValues] = useState(initial);
  const [run, busy] = useAction();
  const set = (k, v) => setValues((s) => ({ ...s, [k]: v }));
  return (
    <Modal title={title} onClose={onClose}>
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={async (e) => { e.preventDefault(); if (await run(() => onSubmit(values), 'Saved')) onClose(); }}>
        {fields.filter((f) => !f.show || f.show(values)).map((f) => (
          <Field key={f.name} label={f.label} wide={f.wide || f.type === 'textarea'}>
            {f.type === 'select' ? <Select value={values[f.name]} onChange={(v) => set(f.name, v)} options={typeof f.options === 'function' ? f.options(values) : f.options} required={f.required !== false} />
              : f.type === 'textarea' ? <textarea className="input" rows={4} required={f.required !== false} value={values[f.name] || ''} onChange={(e) => set(f.name, e.target.value)} />
                : <input className="input" type={f.type || 'text'} required={f.required !== false} value={values[f.name] ?? ''} onChange={(e) => set(f.name, e.target.value)} />}
          </Field>
        ))}
        <div className="flex justify-end gap-2 sm:col-span-2"><button type="button" className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" disabled={busy}>{submitLabel}</button></div>
      </form>
    </Modal>
  );
}

export function Files({ files = [], onUpload, onRemove }) {
  const [run, busy] = useAction();
  return (
    <div className="space-y-2">
      {files.map((f) => (
        <div key={f._id} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm">
          <Paperclip size={15} className="shrink-0 text-slate-400" />
          <button type="button" className="link truncate cursor-pointer text-left" onClick={() => run(() => api.download(`/files/${f._id}`, f.name))}>{f.name}</button>
          <span className="ml-auto shrink-0 text-xs text-slate-400">{Math.max(1, Math.round(f.size / 1024))} KB</span>
          {onRemove && <button type="button" aria-label={`Remove ${f.name}`} className="cursor-pointer text-slate-400 hover:text-rose-600" onClick={() => onRemove(f)}><X size={15} /></button>}
        </div>
      ))}
      {!files.length && !onUpload && <p className="text-sm text-slate-400">No files.</p>}
      {onUpload && (
        <label className="btn-secondary border-dashed">
          <Upload size={15} />{busy ? 'Uploading…' : 'Attach file'}
          <input type="file" className="sr-only" accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png" disabled={busy}
            onChange={(e) => { const file = e.target.files[0]; e.target.value = ''; if (file) run(() => onUpload(file), 'File uploaded'); }} />
        </label>
      )}
    </div>
  );
}
