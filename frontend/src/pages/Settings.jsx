import { useEffect, useState } from 'react';
import { api } from '../api';
import { useFetch, useAction, Page, Loading, ErrorBox, Field } from '../ui';

const NUMBERS = [['reviewDays', 'Days allowed for a review'], ['escalateDays', 'Escalate after extra days (0 = off)'], ['lockAttempts', 'Wrong passwords before lock'], ['lockMinutes', 'Lock duration (minutes)'], ['retentionYears', 'Record retention (years)']];
const CHECKS = [['allowDelegation', 'Allow approval delegation'], ['requireMfa', 'Require two-step verification for Administrator and QA Directorate']];
const STATS = [['failedLogins', 'Failed sign-ins'], ['lockouts', 'Lockouts'], ['denied', 'Access denied'], ['locked', 'Accounts locked now'], ['withoutMfa', 'Privileged accounts without 2-step']];

export default function Settings() {
  const settings = useFetch('/settings');
  const summary = useFetch('/security-summary');
  const [v, setV] = useState(null);
  const [run, busy] = useAction();
  useEffect(() => { if (settings.data) setV(settings.data); }, [settings.data]);
  return (
    <Page title="Security & settings" subtitle="Activity in the last 24 hours, and system rules.">
      {(settings.error || summary.error) && <ErrorBox>{settings.error || summary.error}</ErrorBox>}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {STATS.map(([k, label]) => <div key={k} className="card"><div className="text-3xl font-bold">{summary.data?.[k] ?? '—'}</div><div className="text-sm text-slate-500">{label}</div></div>)}
      </div>
      {!v ? <Loading /> : (
        <form className="card max-w-2xl space-y-4" onSubmit={(e) => { e.preventDefault(); run(async () => setV(await api.put('/settings', Object.fromEntries(Object.entries(v).map(([k, x]) => [k, typeof x === 'boolean' ? x : Number(x)])))), 'Settings saved'); }}>
          <div className="grid gap-4 sm:grid-cols-2">{NUMBERS.map(([k, label]) => <Field key={k} label={label}><input className="input" type="number" required value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></Field>)}</div>
          {CHECKS.map(([k, label]) => <label key={k} className="flex items-center gap-2 text-sm"><input type="checkbox" className="size-4 accent-brand-600" checked={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.checked })} />{label}</label>)}
          <button className="btn-primary" disabled={busy}>Save settings</button>
        </form>
      )}
    </Page>
  );
}
