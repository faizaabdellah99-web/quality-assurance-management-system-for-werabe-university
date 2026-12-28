// Course plans and progress reports: templates, drafts, versions, approval workflow, delegation.
import { Router } from 'express';
import { CoursePlan, ProgressReport, Version, Approval, Template, Delegation, Assignment, Course, Department, Term, User, EvidenceFile } from '../models.js';
import { h, allow, oid, str, paging, upload, deny, isDirector } from '../lib/http.js';
import { fail, nextOnSubmit, nextOnDecision, LEVEL_ROLE, cleanForm, formProblems } from '../lib/rules.js';
import { audit, notify, storeFile, atomically } from '../lib/services.js';
import { getSettings } from '../lib/settings.js';

export const DOCS = {
  'course-plans': { Model: CoursePlan, type: 'COURSE_PLAN', label: 'Course plan' },
  'progress-reports': { Model: ProgressReport, type: 'PROGRESS_REPORT', label: 'Progress report' },
};
const qaRoles = allow('TEACHER', 'HOD', 'DEAN', 'QA_DIRECTORATE');
const populate = [
  { path: 'courseId', select: 'code title creditHours' }, { path: 'teacherId', select: 'name email phone office' }, { path: 'collegeId', select: 'name code' },
  { path: 'termId', select: 'year semester planDeadline midDeadline reportDeadline start end' }, { path: 'departmentId', select: 'name code' },
];

/** The user's own reviewing authority plus any active delegation to them. */
export async function authorities(user) {
  const own = ['HOD', 'DEAN'].includes(user.role) || isDirector(user) ? [{ user, onBehalfOf: null }] : [];
  if (!(await getSettings()).allowDelegation) return own;
  const now = new Date();
  const list = await Delegation.find({ toUserId: user._id, revoked: false, start: { $lte: now }, end: { $gte: now } }).populate('fromUserId');
  const delegated = list.filter((d) => d.fromUserId && d.fromUserId.status !== 'DEACTIVATED').map((d) => ({ user: d.fromUserId, onBehalfOf: d.fromUserId._id }));
  return [...own, ...delegated];
}
const levelOf = (u) => ({ HOD: 'HOD', DEAN: 'DEAN', QA_DIRECTORATE: isDirector(u) ? 'QA' : null }[u.role]);
const coversUnit = (u, doc) => u.role === 'QA_DIRECTORATE'
  || (u.role === 'DEAN' && String(u.collegeId) === String(doc.collegeId?._id || doc.collegeId))
  || (u.role === 'HOD' && String(u.departmentId) === String(doc.departmentId?._id || doc.departmentId));

export const pendingFilter = (auths) => {
  const or = auths.filter((a) => levelOf(a.user)).map((a) => {
    const level = levelOf(a.user);
    return { status: `UNDER_${level}`, ...(level === 'HOD' && { departmentId: a.user.departmentId }), ...(level === 'DEAN' && { collegeId: a.user.collegeId }) };
  });
  return or.length ? { $or: or } : { _id: null };
};

export async function visibleFilter(user) {
  // A teacher may also hold a delegated review authority.
  if (user.role === 'TEACHER') return { $or: [{ teacherId: user._id }, pendingFilter(await authorities(user))] };
  if (!['HOD', 'DEAN', 'QA_DIRECTORATE'].includes(user.role)) return { _id: null };
  const unit = user.role === 'HOD' ? { departmentId: user.departmentId } : user.role === 'DEAN' ? { collegeId: user.collegeId } : {};
  // Unsubmitted drafts are private to the teacher.
  return { $or: [{ ...unit, latestVersion: { $gt: 0 } }, pendingFilter(await authorities(user))] };
}

export async function loadVisible(req, Model, id) {
  const doc = await Model.findOne({ $and: [{ _id: oid(id) }, await visibleFilter(req.user)] });
  if (!doc) await deny(req.user, `document ${id}`);
  return doc;
}

const templateFor = (docType) => Template.findOne({ docType, active: true }).sort({ version: -1 });

async function reviewers(doc, level) {
  const base = { role: LEVEL_ROLE[level], status: { $ne: 'DEACTIVATED' } };
  if (level === 'HOD') base.departmentId = doc.departmentId;
  if (level === 'DEAN') base.collegeId = doc.collegeId;
  if (level === 'QA') base.qaLevel = 'DIRECTOR';
  const users = await User.find(base).distinct('_id');
  const now = new Date();
  const delegates = (await getSettings()).allowDelegation ? await Delegation.find({ fromUserId: { $in: users }, revoked: false, start: { $lte: now }, end: { $gte: now } }).distinct('toUserId') : [];
  return [...users, ...delegates];
}

const r = Router();

// Department "summary of coverage status" sheet, built from submitted reports.
r.get('/coverage-summary', allow('HOD', 'DEAN', 'QA_DIRECTORATE'), h(async (req, res) => {
  const filter = { $and: [await visibleFilter(req.user), { termId: oid(req.query.termId), type: req.query.type === 'END' ? 'END' : 'MID', current: true, latestVersion: { $gt: 0 } }] };
  if (str(req.query.departmentId)) filter.$and.push({ departmentId: oid(req.query.departmentId) });
  const reports = await ProgressReport.find(filter).populate(populate);
  const versions = await Version.find({ $or: [{ documentId: null }, ...reports.map((d) => ({ documentId: d._id, versionNo: d.latestVersion }))] });
  res.json(reports.map((d) => ({
    _id: d._id, course: d.courseId.title, instructor: d.teacherId.name, department: d.departmentId.name, college: d.collegeId.name, status: d.status,
    content: versions.find((v) => String(v.documentId) === String(d._id))?.content || {},
  })));
}));

for (const [path, { Model, type, label }] of Object.entries(DOCS)) {
  r.get(`/${path}`, qaRoles, h(async (req, res) => {
    const { page, limit, skip } = paging(req);
    const and = [await visibleFilter(req.user), { archived: req.query.archived === 'true' }];
    for (const key of ['termId', 'departmentId', 'collegeId', 'teacherId', 'courseId']) if (str(req.query[key])) and.push({ [key]: oid(req.query[key]) });
    if (str(req.query.status)) and.push({ status: str(req.query.status) });
    if (req.query.pending === 'true') and.push(pendingFilter(await authorities(req.user)));
    if (str(req.query.q)) {
      const rx = new RegExp(req.query.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      const courses = await Course.find({ $or: [{ code: rx }, { title: rx }] }).distinct('_id');
      const teachers = await User.find({ name: rx }).distinct('_id');
      and.push({ $or: [{ courseId: { $in: courses } }, { teacherId: { $in: teachers } }] });
    }
    const filter = { $and: and };
    const [items, total] = await Promise.all([
      Model.find(filter).select('-draft').populate(populate).sort({ updatedAt: -1 }).skip(skip).limit(limit),
      Model.countDocuments(filter),
    ]);
    res.json({ items, total, page, limit });
  }));

  r.post(`/${path}`, allow('TEACHER'), h(async (req, res) => {
    const assignment = await Assignment.findOne({ _id: oid(req.body.assignmentId), teacherId: req.user._id });
    if (!assignment) fail(403, 'NOT_ASSIGNED', 'You are not assigned to this course');
    const course = await Course.findById(assignment.courseId);
    const department = await Department.findById(course.departmentId);
    const extra = type === 'PROGRESS_REPORT' ? { type: req.body.type === 'MID' ? 'MID' : 'END' } : {};
    if (await Model.exists({ courseId: course._id, termId: assignment.termId, current: true, ...extra })) fail(409, 'DUPLICATE', `A ${label.toLowerCase()} already exists for this course and term`);
    const doc = await Model.create({ courseId: course._id, teacherId: req.user._id, termId: assignment.termId, departmentId: department._id, collegeId: department.collegeId, ...extra });
    await audit(req.user, 'DOCUMENT_CREATE', type, doc._id, course.code);
    res.status(201).json(doc);
  }));

  r.get(`/${path}/:id`, qaRoles, h(async (req, res) => {
    const doc = await loadVisible(req, Model, req.params.id);
    await doc.populate(populate);
    const isOwner = String(doc.teacherId._id) === String(req.user._id);
    const [versions, approvals, template, auths] = await Promise.all([
      Version.find({ documentId: doc._id }).sort({ versionNo: -1 }).populate('fileIds', 'name size mimeType').populate('authorId', 'name'),
      Approval.find({ documentId: doc._id }).sort({ createdAt: 1 }).populate('reviewerId onBehalfOf', 'name role'),
      templateFor(type), authorities(req.user),
    ]);
    const out = doc.toObject();
    if (isOwner) out.draft.files = await EvidenceFile.find({ _id: { $in: doc.draft.fileIds } }).select('name size mimeType'); else delete out.draft;
    // A coverage report starts from the chapters and assessments of the course plan.
    let plan = null;
    if (type === 'PROGRESS_REPORT') {
      const own = await CoursePlan.findOne({ courseId: doc.courseId._id, termId: doc.termId._id, current: true, latestVersion: { $gt: 0 } });
      if (own) plan = (await Version.findOne({ documentId: own._id, versionNo: own.latestVersion }))?.content || null;
    }
    res.json({
      ...out, versions, approvals, template, plan,
      canEdit: isOwner && ['DRAFT', 'RETURNED'].includes(doc.status),
      canDecide: Boolean(!isOwner && doc.currentLevel && auths.some((a) => levelOf(a.user) === doc.currentLevel && coversUnit(a.user, doc))),
    });
  }));

  const editable = async (req) => {
    const doc = await Model.findOne({ _id: oid(req.params.id), teacherId: req.user._id });
    if (!doc) await deny(req.user, `document ${req.params.id}`);
    if (!['DRAFT', 'RETURNED'].includes(doc.status)) fail(409, 'LOCKED_VERSION', 'This document can no longer be edited'); // BR-11
    return doc;
  };

  r.patch(`/${path}/:id`, allow('TEACHER'), h(async (req, res) => {
    const doc = await editable(req);
    doc.draft.content = cleanForm(req.body.content || {});
    doc.draft.revisionReason = String(req.body.revisionReason || '').slice(0, 500);
    doc.markModified('draft.content');
    await doc.save();
    res.json({ ok: true });
  }));

  r.post(`/${path}/:id/files`, allow('TEACHER'), upload, h(async (req, res) => {
    const doc = await editable(req);
    if (doc.draft.fileIds.length >= 10) fail(400, 'TOO_MANY', 'At most 10 files per document');
    const file = await storeFile(req.user, req.file, type, doc._id);
    doc.draft.fileIds.push(file._id);
    await doc.save();
    res.status(201).json(file);
  }));

  // Removing from the draft never deletes the file: earlier versions may still use it.
  r.delete(`/${path}/:id/files/:fileId`, allow('TEACHER'), h(async (req, res) => {
    const doc = await editable(req);
    doc.draft.fileIds.pull(oid(req.params.fileId));
    await doc.save();
    res.json({ ok: true });
  }));

  // Delete an unsubmitted draft (latestVersion === 0 only).
  r.delete(`/${path}/:id`, allow('TEACHER'), h(async (req, res) => {
    const doc = await Model.findOne({ _id: oid(req.params.id), teacherId: req.user._id });
    if (!doc) await deny(req.user, `document ${req.params.id}`);
    if (doc.latestVersion > 0) fail(409, 'ALREADY_SUBMITTED', 'Only unsubmitted drafts can be deleted');
    await Model.deleteOne({ _id: doc._id });
    await audit(req.user, 'DOCUMENT_DELETE', type, doc._id);
    res.json({ ok: true });
  }));

  r.post(`/${path}/:id/submit`, allow('TEACHER'), h(async (req, res) => {
    const doc = await editable(req);
    if (!await Assignment.exists({ courseId: doc.courseId, teacherId: req.user._id, termId: doc.termId })) fail(403, 'NOT_ASSIGNED', 'You are not assigned to this course');
    const template = await templateFor(type);
    const content = doc.draft.content || {};
    const problems = formProblems(type, content);
    if (problems.length) fail(400, 'INCOMPLETE_FORM', problems.join('. '), problems);
    const missing = (template?.fields || []).filter((f) => f.required && !String(content[f.key] ?? '').trim()).map((f) => f.label);
    if (missing.length) fail(400, 'MISSING_FIELDS', `Please complete: ${missing.join(', ')}`, missing);
    const badNumber = (template?.fields || []).filter((f) => f.type === 'number' && content[f.key] && Number.isNaN(Number(content[f.key])));
    if (badNumber.length) fail(400, 'INVALID', `${badNumber[0].label} must be a number`);

    const next = nextOnSubmit(doc);
    const term = await Term.findById(doc.termId);
    const deadline = type === 'COURSE_PLAN' ? (term.planDeadline || term.start) : doc.type === 'MID' ? term.midDeadline : (term.reportDeadline || term.end);
    const late = doc.latestVersion === 0 && deadline ? Date.now() > new Date(deadline).getTime() + 864e5 : doc.isLate;
    const versionNo = doc.latestVersion + 1;
    await atomically(async (session) => {
      await Version.create([{ documentId: doc._id, documentType: type, versionNo, content, templateFields: template?.toObject().fields || [], fileIds: doc.draft.fileIds, revisionReason: doc.draft.revisionReason, authorId: req.user._id }], { session });
      const changed = await Model.updateOne({ _id: doc._id, status: doc.status, latestVersion: doc.latestVersion },
        { ...next, latestVersion: versionNo, isLate: late, submittedAt: new Date(), levelSince: new Date(), remindedAt: null, 'draft.revisionReason': '' }, { session });
      if (!changed.modifiedCount) fail(409, 'STALE', 'The document changed, please reload');
    });
    await audit(req.user, 'DOCUMENT_SUBMIT', type, doc._id, `version ${versionNo}`);
    const course = await Course.findById(doc.courseId);
    await notify(await reviewers(doc, next.currentLevel), 'submissions', `${label} for ${course.code} (version ${versionNo}) from ${req.user.name} is waiting for your review. Action: approve, return or reject within ${(await getSettings()).reviewDays} days.`, `/documents/${path}/${doc._id}`);
    if (late && versionNo === 1) {
      const also = await User.find({ $or: [{ role: 'HOD', departmentId: doc.departmentId }, { role: 'QA_DIRECTORATE' }] }).distinct('_id');
      await notify(also, 'deadlines', `${label} for ${course.code} was submitted after the deadline.`, `/documents/${path}/${doc._id}`);
    }
    res.json({ ok: true, ...next, versionNo, isLate: late });
  }));

  r.post(`/${path}/:id/decisions`, h(async (req, res) => {
    const doc = await Model.findById(oid(req.params.id));
    const auth = doc && (await authorities(req.user)).find((a) => levelOf(a.user) === doc.currentLevel && coversUnit(a.user, doc));
    if (!auth) await deny(req.user, `decision on ${req.params.id}`);
    if (String(doc.teacherId) === String(req.user._id)) fail(403, 'OWN_DOCUMENT', 'You cannot review your own document');
    const { decision } = req.body;
    const comment = String(req.body.comment || '').trim().slice(0, 2000);
    const next = nextOnDecision(doc, decision, comment);
    const version = await Version.findOne({ documentId: doc._id, versionNo: doc.latestVersion });
    await atomically(async (session) => {
      const changed = await Model.updateOne({ _id: doc._id, status: doc.status, latestVersion: doc.latestVersion },
        { ...next, levelSince: new Date(), remindedAt: null, ...(next.status === 'REJECTED' && { current: false }) }, { session });
      if (!changed.modifiedCount) fail(409, 'STALE', 'Someone already decided on this document');
      await Approval.create([{ versionId: version._id, documentId: doc._id, versionNo: version.versionNo, reviewerId: req.user._id, onBehalfOf: auth.onBehalfOf, level: doc.currentLevel, decision, comment }], { session });
      if (next.status === 'APPROVED') await Version.updateOne({ _id: version._id }, { locked: true }, { session });
    });
    await audit(req.user, `DOCUMENT_${decision}`, type, doc._id, `${doc.currentLevel}${auth.onBehalfOf ? ' (delegated)' : ''}`);
    const course = await Course.findById(doc.courseId);
    const words = { APPROVE: next.currentLevel ? `approved at ${doc.currentLevel} level` : 'finally approved', RETURN: 'returned for revision', REJECT: 'rejected' };
    await notify(doc.teacherId, 'decisions', `Your ${label.toLowerCase()} for ${course.code} was ${words[decision]}.${comment ? ` Comment: ${comment.slice(0, 200)}` : ''}`, `/documents/${path}/${doc._id}`);
    if (next.currentLevel) await notify(await reviewers(doc, next.currentLevel), 'submissions', `${label} for ${course.code} is waiting for your review. Action: approve, return or reject within ${(await getSettings()).reviewDays} days.`, `/documents/${path}/${doc._id}`);
    res.json({ ok: true, ...next });
  }));
}

// ----- Templates (FREQ-14) -----
r.get('/templates/:docType', qaRoles, h(async (req, res) => res.json(await templateFor(str(req.params.docType)))));
r.put('/templates/:docType', allow('QA_DIRECTORATE'), h(async (req, res) => {
  if (!isDirector(req.user)) await deny(req.user, 'edit template');
  const { docType } = req.params;
  if (!['COURSE_PLAN', 'PROGRESS_REPORT'].includes(docType)) fail(400, 'INVALID', 'Unknown template');
  const seen = new Set();
  const fields = (Array.isArray(req.body.fields) ? req.body.fields : []).map((f) => {
    const name = String(f.label || '').trim();
    if (!name) fail(400, 'INVALID', 'Every field needs a label');
    let key = String(f.key || name).toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 50) || 'field';
    while (seen.has(key)) key += '_2';
    seen.add(key);
    return { key, label: name, type: ['text', 'textarea', 'number'].includes(f.type) ? f.type : 'text', required: Boolean(f.required) };
  });
  const last = await Template.findOne({ docType }).sort({ version: -1 });
  await Template.updateMany({ docType }, { active: false });
  const saved = await Template.create({ docType, version: (last?.version || 0) + 1, fields });
  await audit(req.user, 'TEMPLATE_UPDATE', 'TEMPLATE', saved._id, `${docType} v${saved.version}`);
  res.json(saved);
}));

// ----- Delegation (FREQ-18) -----
const reviewer = h(async (req, res, next) => {
  if (!['HOD', 'DEAN'].includes(req.user.role) && !isDirector(req.user)) await deny(req.user, 'delegation');
  if (!(await getSettings()).allowDelegation) fail(403, 'DISABLED', 'Delegation is disabled by institutional policy');
  next();
});
r.get('/delegations', reviewer, h(async (req, res) => res.json({
  items: await Delegation.find({ fromUserId: req.user._id }).populate('toUserId', 'name role').sort({ createdAt: -1 }),
  candidates: await User.find({
    _id: { $ne: req.user._id }, status: 'ACTIVE',
    ...(req.user.role === 'HOD' ? { departmentId: req.user.departmentId, role: 'TEACHER' }
      : req.user.role === 'DEAN' ? { collegeId: req.user.collegeId, role: 'HOD' } : { role: 'QA_DIRECTORATE' }),
  }).select('name role'),
})));
r.post('/delegations', reviewer, h(async (req, res) => {
  const to = await User.findById(oid(req.body.toUserId));
  const start = new Date(req.body.start);
  const end = new Date(`${req.body.end}T23:59:59`);
  const ok = to && to.status === 'ACTIVE' && String(to._id) !== String(req.user._id) && (
    (req.user.role === 'HOD' && String(to.departmentId) === String(req.user.departmentId) && to.role === 'TEACHER')
    || (req.user.role === 'DEAN' && String(to.collegeId) === String(req.user.collegeId) && to.role === 'HOD')
    || (req.user.role === 'QA_DIRECTORATE' && to.role === 'QA_DIRECTORATE'));
  if (!ok) fail(400, 'INVALID', 'That person cannot receive your delegation');
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) fail(400, 'INVALID', 'Check the delegation dates');
  const d = await Delegation.create({ fromUserId: req.user._id, toUserId: to._id, start, end, reason: req.body.reason });
  await audit(req.user, 'DELEGATION_CREATE', 'DELEGATION', d._id, `to ${to.email}`);
  await notify(to._id, 'assignments', `${req.user.name} delegated review authority to you until ${req.body.end}.`, '/documents/course-plans');
  res.status(201).json(d);
}));
r.delete('/delegations/:id', reviewer, h(async (req, res) => {
  const d = await Delegation.findOneAndUpdate({ _id: oid(req.params.id), fromUserId: req.user._id }, { revoked: true });
  if (!d) fail(404, 'NOT_FOUND', 'Delegation not found');
  await audit(req.user, 'DELEGATION_REVOKE', 'DELEGATION', d._id);
  res.json({ ok: true });
}));
export default r;
