import { useState } from 'react';
import QRCode from 'qrcode';
import { CheckCircle2 } from 'lucide-react';
import { api } from '../api';
import { useApp, useAction, ErrorBox, Field, Page, ROLE_LABEL } from '../ui';

export function Login({ onLogin }) {
  const [resetToken] = useState(() => new URLSearchParams(window.location.search).get('reset'));
  const [code, setCode] = useState('');
  const [needCode, setNeedCode] = useState(false);
  const [notice, setNotice] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      if (resetToken) {
        await api.post('/auth/reset', { token: resetToken, next: password });
        window.location.assign('/');
        return;
      }
      onLogin(await api.post('/auth/login', { email, password, code }));
    } catch (err) {
      if (/authenticator app/.test(err.message)) setNeedCode(true); else setError(err.message);
      setBusy(false);
    }
  };
  const forgot = async () => {
    setError(''); setNotice('');
    if (!email) { setError('Type your e-mail first'); return; }
    try { await api.post('/auth/forgot', { email }); setNotice('If that account exists, a reset link was sent to it.'); } catch (err) { setError(err.message); }
  };
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-brand-900 p-12 text-white lg:flex">
        <div className="absolute -top-24 -right-24 size-96 rounded-full bg-brand-600/40" />
        <div className="absolute -bottom-32 -left-20 size-96 rounded-full bg-gold/15" />
        <div className="relative flex items-center gap-3"><img src="/345d539f-87ce-4bc6-af09-d4a3d7b4a7e8 (1).webp" alt="Werabe University Logo" className="size-12 object-contain" /><span className="font-semibold">Werabe University</span></div>
        <div className="relative space-y-6">
          <h1 className="text-4xl leading-tight font-bold">Quality Assurance<br />Management System</h1>
          <ul className="space-y-3 text-brand-100">
            {['Course plans and progress reports with a clear approval path', 'Audit findings followed until verified and closed', 'Reports for departments, colleges and the Directorate'].map((t) => (
              <li key={t} className="flex gap-3"><CheckCircle2 className="shrink-0 text-gold" size={20} />{t}</li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-brand-100/60">Authorized university staff only. Activity is recorded.</p>
      </div>
      <div className="flex items-center justify-center p-6">
        <form onSubmit={submit} className="w-full max-w-sm space-y-4">
          <div><h2 className="text-2xl font-bold">{resetToken ? 'Set a new password' : 'Sign in'}</h2><p className="text-sm text-slate-500">Use your university account.</p></div>
          {error && <ErrorBox>{error}</ErrorBox>}
          {notice && <div role="status" className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</div>}
          {!resetToken && <Field label="E-mail"><input className="input" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@wru.edu.et" /></Field>}
          <Field label={resetToken ? 'New password' : 'Password'}><input className="input" type="password" autoComplete={resetToken ? 'new-password' : 'current-password'} required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
          {needCode && <Field label="Authentication code"><input className="input" inputMode="numeric" autoComplete="one-time-code" required autoFocus value={code} onChange={(e) => setCode(e.target.value)} /></Field>}
          <button className="btn-primary w-full" disabled={busy}>{busy ? 'Please wait…' : resetToken ? 'Save password' : 'Sign in'}</button>
          {!resetToken && <button type="button" className="link block w-full cursor-pointer text-center text-xs" onClick={forgot}>Forgot your password?</button>}
          <details className="rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-600">
            <summary className="cursor-pointer font-semibold">Quick guide</summary>
            <ul className="mt-2 list-disc space-y-1 pl-4">
              <li>Teacher: Course plans → New → fill in the form → Submit.</li>
              <li>HoD, Dean, Director: open “Waiting for my review” → Approve or Return.</li>
              <li>QA Committee: Observations or Audit findings → Record.</li>
              <li>Administrator: Academic setup first, then User management.</li>
            </ul>
          </details>
        </form>
      </div>
    </div>
  );
}

export function ChangePassword({ onDone, forced, logout }) {
  const [v, setV] = useState({ current: '', next: '', confirm: '' });
  const [run, busy] = useAction();
  const submit = (e) => {
    e.preventDefault();
    run(async () => {
      if (v.next !== v.confirm) throw new Error('The new passwords do not match');
      onDone(await api.post('/auth/password', v));
      setV({ current: '', next: '', confirm: '' });
    }, 'Password changed');
  };
  const input = (k, label) => <Field label={label}><input className="input" type="password" required value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></Field>;
  return (
    <form onSubmit={submit} className={forced ? 'card mx-auto mt-20 max-w-sm space-y-4' : 'card max-w-md space-y-4'}>
      <div><h2 className="font-bold">{forced ? 'Choose a new password' : 'Change password'}</h2><p className="text-xs text-slate-500">8+ characters with upper case, lower case and a number.</p></div>
      {input('current', 'Current password')}{input('next', 'New password')}{input('confirm', 'Repeat new password')}
      <div className="flex gap-2"><button className="btn-primary" disabled={busy}>Change password</button>{forced && <button type="button" className="btn-secondary" onClick={logout}>Log out</button>}</div>
    </form>
  );
}

const PREFS = [['submissions', 'Documents waiting for me'], ['decisions', 'Decisions on my documents'], ['deadlines', 'Deadlines and overdue items'], ['actions', 'Findings and corrective actions'], ['assignments', 'Course assignments and delegation']];

export function Profile() {
  const { user, setUser, signIn } = useApp();
  const [run] = useAction();
  const toggle = (key, channel, value) => run(async () => setUser(await api.patch('/auth/preferences', { [key]: { [channel]: value } })));
  return (
    <Page title="My profile" subtitle={`${user.email} · ${ROLE_LABEL[user.role]}`}>
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="card">
          <h2 className="mb-3 font-bold">Notification preferences</h2>
          <table className="w-full text-sm">
            <thead><tr className="text-xs text-slate-500"><th className="py-2 text-left">Notify me about</th><th>In app</th><th>E-mail</th></tr></thead>
            <tbody>{PREFS.map(([k, label]) => (
              <tr key={k} className="border-t border-slate-100"><td className="py-2">{label}</td>
                {['inApp', 'email'].map((c) => <td key={c} className="text-center"><input type="checkbox" className="size-4 accent-brand-600" aria-label={`${label} ${c}`} checked={user.preferences?.[k]?.[c] ?? c === 'inApp'} onChange={(e) => toggle(k, c, e.target.checked)} /></td>)}
              </tr>
            ))}</tbody>
          </table>
        </div>
        <div className="space-y-5"><Details /><ChangePassword onDone={signIn} /><Mfa /></div>
      </div>
    </Page>
  );
}

function Details() {
  const { user, setUser } = useApp();
  const [v, setV] = useState({ name: user.name, phone: user.phone || '', office: user.office || '' });
  const [run, busy] = useAction();
  return (
    <form className="card max-w-md space-y-3" onSubmit={(e) => { e.preventDefault(); run(async () => setUser(await api.patch('/auth/profile', v)), 'Profile saved'); }}>
      <h2 className="font-bold">My details</h2>
      <Field label="Full name"><input className="input" required value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></Field>
      <Field label="Phone"><input className="input" value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} /></Field>
      <Field label="Office"><input className="input" value={v.office} onChange={(e) => setV({ ...v, office: e.target.value })} /></Field>
      <button className="btn-primary" disabled={busy}>Save</button>
    </form>
  );
}

export function Mfa() {
  const { user, setUser } = useApp();
  const [setup, setSetup] = useState(null);
  const [code, setCode] = useState('');
  const [run, busy] = useAction();
  const start = () => run(async () => {
    const data = await api.post('/auth/mfa/setup');
    setSetup({ ...data, qr: await QRCode.toDataURL(data.uri, { margin: 1, width: 180 }) });
  });
  const confirm = (path, message) => run(async () => { setUser(await api.post(path, { code })); setCode(''); setSetup(null); }, message);
  return (
    <div className="card max-w-md space-y-3">
      <h2 className="font-bold">Two-step verification {user.mfaEnabled && <span className="text-sm font-normal text-emerald-700">· on</span>}</h2>
      <p className="text-sm text-slate-500">A 6-digit code from an authenticator app is asked for at sign-in.</p>
      {setup && <div className="space-y-2 text-sm"><img src={setup.qr} alt="QR code for the authenticator app" /><p>Or type this key: <code className="break-all">{setup.secret}</code></p></div>}
      {(setup || user.mfaEnabled) && <input aria-label="Authentication code" className="input" inputMode="numeric" placeholder="6-digit code" value={code} onChange={(e) => setCode(e.target.value)} />}
      {user.mfaEnabled ? <button type="button" className="btn-secondary" disabled={busy || !code} onClick={() => confirm('/auth/mfa/disable', 'Two-step verification turned off')}>Turn off</button>
        : setup ? <button type="button" className="btn-primary" disabled={busy || !code} onClick={() => confirm('/auth/mfa/enable', 'Two-step verification is on')}>Turn on</button>
          : <button type="button" className="btn-secondary" disabled={busy} onClick={start}>Set up</button>}
    </div>
  );
}
