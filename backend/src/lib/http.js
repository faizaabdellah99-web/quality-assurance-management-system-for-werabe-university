import jwt from 'jsonwebtoken';
import multer from 'multer';
import mongoose from 'mongoose';
import config from '../config.js';
import { User, Department } from '../models.js';
import { fail, MAX_FILE } from './rules.js';
import { audit } from './services.js';
import { getSettings } from './settings.js';

export const h = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
export const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_FILE, files: 1 } }).single('file');

export const sign = (user) => jwt.sign({ id: user._id, v: user.tokenVersion }, config.jwtSecret, { expiresIn: config.jwtExpires });

/** Account status is re-read on every request so deactivation takes effect at once. */
export const authenticate = h(async (req, res, next) => {
  const token = (req.headers.authorization || '').replace(/^Bearer /, '');
  let payload;
  try { payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] }); } catch { fail(401, 'UNAUTHENTICATED', 'Please log in again'); }
  const user = await User.findById(payload.id);
  if (!user || user.status === 'DEACTIVATED' || user.tokenVersion !== payload.v) fail(401, 'UNAUTHENTICATED', 'Please log in again');
  if (user.mustChangePassword && !req.originalUrl.startsWith('/api/v1/auth/')) fail(403, 'PASSWORD_CHANGE_REQUIRED', 'Change your temporary password first');
  if (!user.mfaEnabled && ['SYSTEM_ADMIN', 'QA_DIRECTORATE'].includes(user.role) && !req.originalUrl.startsWith('/api/v1/auth/') && (await getSettings()).requireMfa) {
    fail(403, 'MFA_SETUP_REQUIRED', 'Set up multi-factor authentication first');
  }
  req.user = user;
  next();
});

export async function deny(user, what) {
  await audit(user, 'ACCESS_DENIED', 'ROUTE', '', what);
  fail(403, 'FORBIDDEN', 'You do not have permission to do this');
}

export const allow = (...roles) => h(async (req, res, next) => {
  if (!roles.includes(req.user.role)) await deny(req.user, `${req.method} ${req.originalUrl}`);
  next();
});

export const isDirector = (u) => u.role === 'QA_DIRECTORATE' && u.qaLevel === 'DIRECTOR';

export const oid = (value) => {
  if (!mongoose.isValidObjectId(value)) fail(400, 'BAD_ID', 'Invalid identifier');
  return new mongoose.Types.ObjectId(String(value));
};
/** Query-string values must be plain strings (blocks operator injection). */
export const str = (v) => (typeof v === 'string' && v ? v : undefined);

export function paging(req) {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
  return { page, limit, skip: (page - 1) * limit };
}

/** BR-14: the department/college limits of a user. null means university-wide. */
export function unitFilter(user) {
  if (user.role === 'QA_DIRECTORATE') return {};
  if (user.role === 'DEAN' || user.role === 'QA_COMMITTEE') return { collegeId: user.collegeId || null };
  if (user.role === 'HOD' || user.role === 'TEACHER') return { departmentId: user.departmentId || null };
  return { _id: null };
}

export async function departmentIdsFor(user) {
  if (user.role === 'QA_DIRECTORATE') return (await Department.find().distinct('_id'));
  if (user.role === 'DEAN' || user.role === 'QA_COMMITTEE') return Department.find({ collegeId: user.collegeId }).distinct('_id');
  return user.departmentId ? [user.departmentId] : [];
}
