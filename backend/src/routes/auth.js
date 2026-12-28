import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { rateLimit } from 'express-rate-limit';
import { User } from '../models.js';
import { h, sign, authenticate } from '../lib/http.js';
import { fail, checkPassword } from '../lib/rules.js';
import { audit, sendMail, mailEnabled } from '../lib/services.js';
import { newSecret, verifyTotp } from '../lib/security.js';
import { getSettings } from '../lib/settings.js';
import config from '../config.js';
import crypto from 'node:crypto';

const r = Router();
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 100, standardHeaders: true, legacyHeaders: false });

export const publicUser = async (u) => {
  await u.populate([{ path: 'departmentId', select: 'name code' }, { path: 'collegeId', select: 'name code' }]);
  const { passwordHash, tokenVersion, failedAttempts, lockedUntil, mfaSecret, resetHash, resetExpires, ...rest } = u.toObject();
  const { requireMfa } = await getSettings();
  return { ...rest, mfaSetupRequired: requireMfa && !u.mfaEnabled && ['SYSTEM_ADMIN', 'QA_DIRECTORATE'].includes(u.role) };
};

r.post('/login', limiter, h(async (req, res) => {
  const { email, password } = req.body;
  if (typeof email !== 'string' || typeof password !== 'string') fail(400, 'INVALID', 'Enter e-mail and password');
  const user = await User.findOne({ email: email.trim().toLowerCase() }).select('+passwordHash +mfaSecret');
  if (!user || user.status === 'DEACTIVATED') {
    await audit(null, 'FAILED_LOGIN', 'USER', '', email.slice(0, 120));
    fail(401, 'BAD_CREDENTIALS', 'Wrong e-mail or password');
  }
  if (user.lockedUntil && user.lockedUntil > new Date()) fail(423, 'LOCKED', 'Account is temporarily locked. Try again later.');
  if (user.status === 'LOCKED') Object.assign(user, { status: 'ACTIVE', failedAttempts: 0, lockedUntil: null });
  const { lockAttempts, lockMinutes } = await getSettings();
  const passwordOk = await bcrypt.compare(password, user.passwordHash);
  if (passwordOk && user.mfaEnabled && !req.body.code) return res.status(401).json({ code: 'MFA_REQUIRED', message: 'Enter the code from your authenticator app' });
  if (!passwordOk || (user.mfaEnabled && !verifyTotp(user.mfaSecret, req.body.code))) {
    user.failedAttempts += 1;
    const lock = user.failedAttempts >= lockAttempts; // BR-08
    if (lock) Object.assign(user, { status: 'LOCKED', lockedUntil: new Date(Date.now() + lockMinutes * 60000) });
    await user.save();
    await audit(user, lock ? 'ACCOUNT_LOCKED' : 'FAILED_LOGIN', 'USER', user._id);
    if (lock) fail(423, 'LOCKED', 'Too many wrong attempts. The account is locked temporarily.');
    fail(401, 'BAD_CREDENTIALS', passwordOk ? 'Wrong authentication code' : 'Wrong e-mail or password');
  }
  Object.assign(user, { failedAttempts: 0, lockedUntil: null });
  await user.save();
  await audit(user, 'LOGIN', 'USER', user._id);
  const token = sign(user);
  res.json({ token, user: await publicUser(await User.findById(user._id)) });
}));

r.get('/me', authenticate, h(async (req, res) => res.json(await publicUser(req.user))));

r.post('/logout', authenticate, h(async (req, res) => {
  req.user.tokenVersion += 1;
  await req.user.save();
  await audit(req.user, 'LOGOUT', 'USER', req.user._id);
  res.json({ ok: true });
}));

r.post('/password', authenticate, h(async (req, res) => {
  const { current, next } = req.body;
  const user = await User.findById(req.user._id).select('+passwordHash');
  if (!await bcrypt.compare(String(current || ''), user.passwordHash)) fail(400, 'BAD_PASSWORD', 'Current password is wrong');
  checkPassword(next);
  if (next === current) fail(400, 'SAME_PASSWORD', 'Choose a different password');
  Object.assign(user, { passwordHash: await bcrypt.hash(next, 12), mustChangePassword: false, tokenVersion: user.tokenVersion + 1 });
  await user.save();
  await audit(user, 'PASSWORD_CHANGE', 'USER', user._id);
  res.json({ token: sign(user), user: await publicUser(await User.findById(user._id)) });
}));

r.patch('/preferences', authenticate, h(async (req, res) => {
  for (const key of ['submissions', 'decisions', 'deadlines', 'actions', 'assignments']) {
    for (const ch of ['inApp', 'email']) {
      const v = req.body?.[key]?.[ch];
      if (typeof v === 'boolean') req.user.set(`preferences.${key}.${ch}`, v);
    }
  }
  await req.user.save();
  res.json(await publicUser(req.user));
}));
r.patch('/profile', authenticate, h(async (req, res) => {
  const name = String(req.body.name || '').trim();
  if (!name) fail(400, 'INVALID', 'Name is required');
  req.user.set({ name, phone: String(req.body.phone || '').trim(), office: String(req.body.office || '').trim() });
  await req.user.save();
  await audit(req.user, 'USER_PROFILE_UPDATE', 'USER', req.user._id);
  res.json(await publicUser(req.user));
}));

// ----- Self-service password reset (needs SMTP) -----
const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');
r.post('/forgot', limiter, h(async (req, res) => {
  if (!mailEnabled()) fail(503, 'NO_MAIL', 'E-mail is not configured. Ask the System Administrator to reset your password.');
  const user = await User.findOne({ email: String(req.body.email || '').trim().toLowerCase(), status: { $ne: 'DEACTIVATED' } });
  if (user) {
    const token = crypto.randomBytes(32).toString('hex');
    await User.updateOne({ _id: user._id }, { resetHash: sha(token), resetExpires: new Date(Date.now() + 30 * 60000) });
    await sendMail(user.email, 'QAMS password reset', `Open this link within 30 minutes: ${config.clientOrigin}/?reset=${token}`);
    await audit(user, 'PASSWORD_RESET_REQUEST', 'USER', user._id);
  }
  res.json({ ok: true }); // same answer whether or not the account exists
}));
r.post('/reset', limiter, h(async (req, res) => {
  checkPassword(req.body.next);
  const user = await User.findOne({ resetHash: sha(String(req.body.token || '')), resetExpires: { $gt: new Date() } });
  if (!user) fail(400, 'BAD_TOKEN', 'The reset link is invalid or has expired');
  Object.assign(user, { passwordHash: await bcrypt.hash(req.body.next, 12), mustChangePassword: false, failedAttempts: 0, lockedUntil: null, status: 'ACTIVE', tokenVersion: user.tokenVersion + 1 });
  await user.save();
  await User.updateOne({ _id: user._id }, { $unset: { resetHash: 1, resetExpires: 1 } });
  await audit(user, 'PASSWORD_RESET', 'USER', user._id);
  res.json({ ok: true });
}));

// ----- Multi-factor authentication -----
r.post('/mfa/setup', authenticate, h(async (req, res) => {
  if (req.user.mfaEnabled) fail(409, 'ENABLED', 'MFA is already on');
  const secret = newSecret();
  await User.updateOne({ _id: req.user._id }, { mfaSecret: secret });
  res.json({ secret, uri: `otpauth://totp/QAMS:${encodeURIComponent(req.user.email)}?secret=${secret}&issuer=QAMS` });
}));
r.post('/mfa/enable', authenticate, h(async (req, res) => {
  const user = await User.findById(req.user._id).select('+mfaSecret');
  if (!user.mfaSecret || !verifyTotp(user.mfaSecret, req.body.code)) fail(400, 'BAD_CODE', 'Wrong authentication code');
  user.mfaEnabled = true;
  await user.save();
  await audit(user, 'PASSWORD_MFA_ENABLED', 'USER', user._id);
  res.json(await publicUser(await User.findById(user._id)));
}));
r.post('/mfa/disable', authenticate, h(async (req, res) => {
  const user = await User.findById(req.user._id).select('+mfaSecret');
  if (!verifyTotp(user.mfaSecret || '', req.body.code)) fail(400, 'BAD_CODE', 'Wrong authentication code');
  Object.assign(user, { mfaEnabled: false, mfaSecret: undefined });
  await user.save();
  await audit(user, 'PASSWORD_MFA_DISABLED', 'USER', user._id);
  res.json(await publicUser(await User.findById(user._id)));
}));
export default r;
