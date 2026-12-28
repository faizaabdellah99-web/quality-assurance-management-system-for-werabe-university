// Users, academic setup, audit trail and backups.
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { User, College, Department, Course, Term, AuditLog } from '../models.js';
import { h, allow, oid, str, paging } from '../lib/http.js';
import { fail, checkPassword, ROLES } from '../lib/rules.js';
import { audit, verifyAuditChain } from '../lib/services.js';
import { getSettings, LIMITS } from '../lib/settings.js';
import { Setting } from '../models.js';
import { runBackup, listBackups } from '../lib/backup.js';

const r = Router();
const admin = allow('SYSTEM_ADMIN');
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function unitFields(body) {
  const { role } = body;
  if (!ROLES.includes(role)) fail(400, 'INVALID', 'Choose a valid role');
  const out = { role, departmentId: null, collegeId: null, qaLevel: undefined };
  if (role === 'TEACHER' || role === 'HOD') {
    const dep = body.departmentId && await Department.findById(oid(body.departmentId));
    if (!dep) fail(400, 'INVALID', 'Department is required for this role');
    Object.assign(out, { departmentId: dep._id, collegeId: dep.collegeId });
  }
  if (role === 'DEAN' || role === 'QA_COMMITTEE') {
    const col = body.collegeId && await College.findById(oid(body.collegeId));
    if (!col) fail(400, 'INVALID', 'College is required for this role');
    out.collegeId = col._id;
  }
  if (role === 'QA_DIRECTORATE') out.qaLevel = body.qaLevel === 'DIRECTOR' ? 'DIRECTOR' : 'OFFICER';
  return out;
}

r.get('/users', admin, h(async (req, res) => {
  const { page, limit, skip } = paging(req);
  const q = str(req.query.q);
  const filter = {
    ...(str(req.query.role) && { role: str(req.query.role) }),
    ...(q && { $or: [{ name: new RegExp(escape(q), 'i') }, { email: new RegExp(escape(q), 'i') }] }),
  };
  const [items, total] = await Promise.all([
    User.find(filter).populate('departmentId collegeId', 'name code').sort({ name: 1 }).skip(skip).limit(limit),
    User.countDocuments(filter),
  ]);
  res.json({ items, total, page, limit });
}));

r.post('/users', admin, h(async (req, res) => {
  const { name, email, password } = req.body;
  if (!name?.trim() || !/^\S+@\S+\.\S+$/.test(email || '')) fail(400, 'INVALID', 'Name and a valid e-mail are required');
  checkPassword(password);
  if (await User.exists({ email: email.toLowerCase() })) fail(409, 'EMAIL_EXISTS', 'That e-mail is already used');
  const user = await User.create({ name, email, passwordHash: await bcrypt.hash(password, 12), mustChangePassword: true, ...await unitFields(req.body) });
  await audit(req.user, 'USER_CREATE', 'USER', user._id, `${user.email} (${user.role})`);
  res.status(201).json({ _id: user._id });
}));

r.patch('/users/:id', admin, h(async (req, res) => {
  const user = await User.findById(oid(req.params.id));
  if (!user) fail(404, 'NOT_FOUND', 'User not found');
  const { name, status, password, role } = req.body;
  if (String(user._id) === String(req.user._id) && (status === 'DEACTIVATED' || (role && role !== user.role))) fail(400, 'SELF', 'You cannot remove your own administrator access');
  if (name?.trim()) user.name = name;
  if (role) Object.assign(user, await unitFields(req.body));
  if (['ACTIVE', 'DEACTIVATED'].includes(status)) Object.assign(user, { status, failedAttempts: 0, lockedUntil: null });
  if (password) {
    checkPassword(password);
    Object.assign(user, { passwordHash: await bcrypt.hash(password, 12), mustChangePassword: true, status: 'ACTIVE', failedAttempts: 0, lockedUntil: null });
  }
  if (req.body.resetMfa === true) {
    user.mfaEnabled = false;
    await User.updateOne({ _id: user._id }, { $unset: { mfaSecret: 1 } });
  }
  user.tokenVersion += 1;
  await user.save();
  await audit(req.user, password ? 'USER_PASSWORD_RESET' : 'USER_UPDATE', 'USER', user._id, `${user.email} ${user.role} ${user.status}`);
  res.json({ ok: true });
}));

// Academic setup: readable by every signed-in user (needed for filters), writable by the administrator.
const academic = {
  colleges: [College, ['name', 'code', 'active'], '', { name: 1 }],
  departments: [Department, ['name', 'code', 'collegeId', 'active'], 'collegeId', { name: 1 }],
  courses: [Course, ['title', 'code', 'creditHours', 'departmentId', 'active'], 'departmentId', { code: 1 }],
  terms: [Term, ['year', 'semester', 'start', 'end', 'planDeadline', 'midDeadline', 'reportDeadline', 'active'], '', { year: -1, semester: -1 }],
};
for (const [path, [Model, fields, populate, sort]] of Object.entries(academic)) {
  const pick = (body) => Object.fromEntries(fields.filter((f) => body[f] !== undefined && body[f] !== '').map((f) => [f, body[f]]));
  const checkDates = (d) => { if (path === 'terms' && d.end <= d.start) fail(400, 'INVALID', 'End date must be after the start date'); };
  const save = async (doc) => {
    checkDates(doc);
    try { await doc.save(); } catch (e) { if (e.code === 11000) fail(409, 'DUPLICATE', 'A record with this code or term already exists'); throw e; }
  };
  r.get(`/${path}`, h(async (req, res) => {
    const query = Model.find().sort(sort);
    if (populate) query.populate(populate, 'name code');
    res.json(await query);
  }));
  r.post(`/${path}`, admin, h(async (req, res) => {
    const doc = new Model(pick(req.body));
    await save(doc);
    await audit(req.user, 'ACADEMIC_CREATE', path, doc._id);
    res.status(201).json(doc);
  }));
  r.patch(`/${path}/:id`, admin, h(async (req, res) => {
    const doc = await Model.findById(oid(req.params.id));
    if (!doc) fail(404, 'NOT_FOUND', 'Record not found');
    doc.set(pick(req.body));
    await save(doc);
    await audit(req.user, 'ACADEMIC_UPDATE', path, doc._id);
    res.json(doc);
  }));
}

r.get('/audit-logs', allow('QA_DIRECTORATE', 'SYSTEM_ADMIN'), h(async (req, res) => {
  const { page, limit, skip } = paging(req);
  const filter = {};
  if (str(req.query.actor)) filter.actor = new RegExp(escape(req.query.actor), 'i');
  if (str(req.query.action)) filter.action = new RegExp(escape(req.query.action), 'i');
  const range = {};
  if (str(req.query.from)) range.$gte = new Date(req.query.from);
  if (str(req.query.to)) range.$lte = new Date(`${req.query.to}T23:59:59.999Z`);
  if (Object.keys(range).length) filter.time = range;
  let [items, total] = await Promise.all([AuditLog.find(filter).sort({ seq: -1 }).skip(skip).limit(limit).lean(), AuditLog.countDocuments(filter)]);
  // The administrator sees technical information only, never QA content (file names, comments...).
  if (req.user.role === 'SYSTEM_ADMIN') items = items.map((e) => (/^(USER|ACADEMIC|BACKUP|LOGIN|LOGOUT|FAILED|ACCOUNT|PASSWORD|ACCESS)/.test(e.action) ? e : { ...e, details: '' }));
  res.json({ items, total, page, limit });
}));
r.get('/audit-logs/verify', allow('QA_DIRECTORATE', 'SYSTEM_ADMIN'), h(async (req, res) => res.json(await verifyAuditChain())));

r.get('/backups', admin, h(async (req, res) => res.json(await listBackups())));
r.post('/backups', admin, h(async (req, res) => {
  const file = await runBackup();
  await audit(req.user, 'BACKUP_CREATE', 'BACKUP', '', file);
  res.status(201).json({ file });
}));
r.get('/settings', admin, h(async (req, res) => res.json(await getSettings())));
r.put('/settings', admin, h(async (req, res) => {
  const values = await getSettings();
  for (const [key, [min, max]] of Object.entries(LIMITS)) {
    const n = Number(req.body[key]);
    if (!Number.isInteger(n) || n < min || n > max) fail(400, 'INVALID', `${key} must be between ${min} and ${max}`);
    values[key] = n;
  }
  values.allowDelegation = req.body.allowDelegation === true;
  values.requireMfa = req.body.requireMfa === true;
  await Setting.updateOne({ key: 'system' }, { values }, { upsert: true });
  await audit(req.user, 'ACADEMIC_SETTINGS_UPDATE', 'SETTINGS', '', JSON.stringify(values));
  res.json(values);
}));

// Monitoring of suspicious activity over the last 24 hours.
r.get('/security-summary', admin, h(async (req, res) => {
  const since = new Date(Date.now() - 864e5);
  const count = (action) => AuditLog.countDocuments({ action, time: { $gte: since } });
  const [failedLogins, lockouts, denied, locked, withoutMfa] = await Promise.all([
    count('FAILED_LOGIN'), count('ACCOUNT_LOCKED'), count('ACCESS_DENIED'),
    User.countDocuments({ status: 'LOCKED', lockedUntil: { $gt: new Date() } }),
    User.countDocuments({ role: { $in: ['SYSTEM_ADMIN', 'QA_DIRECTORATE'] }, status: 'ACTIVE', mfaEnabled: false }),
  ]);
  res.json({ failedLogins, lockouts, denied, locked, withoutMfa });
}));
export default r;
