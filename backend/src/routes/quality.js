// Classroom observations, audit findings, corrective actions and file download.
import { Router } from 'express';
import { Observation, Finding, Action, Course, Department, User, Assignment, EvidenceFile } from '../models.js';
import { h, allow, oid, str, paging, upload, deny, isDirector, unitFilter } from '../lib/http.js';
import { fail } from '../lib/rules.js';
import { audit, notify, storeFile, readFile } from '../lib/services.js';
import { DOCS, visibleFilter } from './documents.js';

const r = Router();
const recorders = allow('QA_COMMITTEE', 'QA_DIRECTORATE');
const directorate = allow('QA_DIRECTORATE');
const anyQA = allow('TEACHER', 'HOD', 'DEAN', 'QA_COMMITTEE', 'QA_DIRECTORATE');
const inUnit = (user, rec) => user.role === 'QA_DIRECTORATE' || String(rec.collegeId) === String(user.collegeId);

r.get('/observations', recorders, h(async (req, res) => res.json(await Observation.find(unitFilter(req.user))
  .populate('courseId', 'code title').populate('observerId teacherId', 'name').sort({ date: -1 }).limit(200))));

r.post('/observations', recorders, h(async (req, res) => {
  const course = await Course.findById(oid(req.body.courseId));
  const dep = course && await Department.findById(course.departmentId);
  if (!dep || !inUnit(req.user, dep)) fail(403, 'FORBIDDEN', 'Course is outside your college');
  let teacherId;
  if (req.body.teacherId) {
    if (!await Assignment.exists({ courseId: course._id, teacherId: oid(req.body.teacherId) })) fail(400, 'INVALID', 'That teacher is not assigned to this course');
    teacherId = oid(req.body.teacherId);
  }
  const checklist = (req.body.checklist || []).filter((c) => c.criterion && c.rating);
  if (!checklist.length) fail(400, 'INVALID', 'Rate at least one criterion');
  const o = await Observation.create({ courseId: course._id, teacherId, observerId: req.user._id, departmentId: dep._id, collegeId: dep.collegeId, date: req.body.date, checklist, notes: req.body.notes });
  await audit(req.user, 'OBSERVATION_CREATE', 'OBSERVATION', o._id, course.code);
  res.status(201).json(o);
}));

/** Who may see a finding (BR-14); teachers only when an action is assigned to them. */
async function findingScope(user) {
  if (user.role === 'TEACHER') return { _id: { $in: await Action.find({ assigneeId: user._id }).distinct('findingId') } };
  if (user.role === 'HOD') return { departmentId: user.departmentId };
  return unitFilter(user);
}
async function actionScope(user) {
  if (user.role === 'QA_DIRECTORATE') return {};
  if (user.role === 'TEACHER') return { assigneeId: user._id };
  const findings = await Finding.find(await findingScope(user)).distinct('_id');
  return { $or: [{ findingId: { $in: findings } }, { assigneeId: user._id }] };
}

r.get('/findings', anyQA, h(async (req, res) => {
  const { page, limit, skip } = paging(req);
  const filter = { $and: [await findingScope(req.user), { archived: req.query.archived === 'true' }] };
  for (const k of ['status', 'severity']) if (str(req.query[k])) filter.$and.push({ [k]: req.query[k] });
  if (str(req.query.q)) {
    filter.$and.push({ title: { $regex: req.query.q, $options: 'i' } });
  }
  const [rawItems, total] = await Promise.all([
    Finding.find(filter).populate('departmentId', 'name code').sort({ date: -1 }).skip(skip).limit(limit),
    Finding.countDocuments(filter),
  ]);
  // attach action count to each finding
  const ids = rawItems.map((x) => x._id);
  const counts = await Action.aggregate([
    { $match: { findingId: { $in: ids } } },
    { $group: { _id: '$findingId', count: { $sum: 1 } } },
  ]);
  const countMap = Object.fromEntries(counts.map((c) => [String(c._id), c.count]));
  const items = rawItems.map((x) => ({ ...x.toObject(), actionCount: countMap[String(x._id)] || 0 }));
  res.json({ items, total, page, limit });
}));

r.post('/findings', recorders, h(async (req, res) => {
  const dep = await Department.findById(oid(req.body.departmentId));
  if (!dep || !inUnit(req.user, dep)) fail(403, 'FORBIDDEN', 'Department is outside your college');
  const { title, description, severity, date } = req.body;
  if (!title?.trim() || !description?.trim() || !severity || !date) fail(400, 'INVALID', 'Title, description, severity and date are required');
  let observationId;
  if (req.body.observationId) {
    const o = await Observation.findOne({ _id: oid(req.body.observationId), departmentId: dep._id });
    if (!o) fail(400, 'INVALID', 'Observation does not match this department');
    observationId = o._id;
  }
  const f = await Finding.create({ title, description, severity, date, departmentId: dep._id, collegeId: dep.collegeId, observationId, recordedBy: req.user._id });
  await audit(req.user, 'FINDING_RECORD', 'FINDING', f._id, title);
  await notify(await User.find({ role: 'QA_DIRECTORATE' }).distinct('_id'), 'actions', `New ${severity.toLowerCase()} finding needs validation: ${title}`, `/findings/${f._id}`);
  res.status(201).json(f);
}));

async function loadFinding(req) {
  const f = await Finding.findOne({ $and: [{ _id: oid(req.params.id) }, await findingScope(req.user)] });
  if (!f) await deny(req.user, `finding ${req.params.id}`);
  return f;
}

r.get('/findings/:id', anyQA, h(async (req, res) => {
  const f = await loadFinding(req);
  await f.populate([{ path: 'departmentId', select: 'name' }, { path: 'recordedBy', select: 'name' }, { path: 'observationId' }]);
  const [files, actions] = await Promise.all([
    EvidenceFile.find({ ownerType: 'FINDING', ownerId: f._id }).select('name size mimeType createdAt'),
    Action.find({ findingId: f._id, ...(req.user.role === 'TEACHER' && { assigneeId: req.user._id }) }).populate('assigneeId', 'name role'),
  ]);
  const assignees = isDirector(req.user) && ['VALIDATED', 'ASSIGNED'].includes(f.status)
    ? await User.find({ status: { $ne: 'DEACTIVATED' }, $or: [{ role: { $in: ['TEACHER', 'HOD'] }, departmentId: f.departmentId }, { role: 'DEAN', collegeId: f.collegeId }] }).select('name role') : [];
  res.json({ ...f.toObject(), files, actions, assignees });
}));

// The Directorate may correct a finding before it is validated.
r.patch('/findings/:id', directorate, h(async (req, res) => {
  const { title, description, severity } = req.body;
  const f = await Finding.findOne({ _id: oid(req.params.id), status: 'RECORDED' });
  if (!f) fail(409, 'INVALID_STATE', 'Only a recorded finding can be edited');
  if (!title?.trim() || !description?.trim()) fail(400, 'INVALID', 'Title and description are required');
  f.set({ title, description, severity });
  await f.save();
  await audit(req.user, 'FINDING_UPDATE', 'FINDING', f._id, title);
  res.json(f);
}));

r.post('/findings/:id/files', recorders, upload, h(async (req, res) => {
  const f = await loadFinding(req);
  if (['CLOSED', 'DISMISSED'].includes(f.status)) fail(409, 'INVALID_STATE', 'This finding is closed');
  res.status(201).json(await storeFile(req.user, req.file, 'FINDING', f._id));
}));

r.post('/findings/:id/validation', directorate, h(async (req, res) => {
  const valid = req.body.valid === true;
  const reason = String(req.body.reason || '').trim();
  if (!valid && !reason) fail(400, 'REASON_REQUIRED', 'Give a reason for dismissing the finding');
  const f = await Finding.findOneAndUpdate({ _id: oid(req.params.id), status: 'RECORDED' }, { status: valid ? 'VALIDATED' : 'DISMISSED', statusReason: reason, validatedBy: req.user._id }, { returnDocument: 'after' });
  if (!f) fail(409, 'INVALID_STATE', 'Only a recorded finding can be validated or dismissed');
  await audit(req.user, valid ? 'FINDING_VALIDATE' : 'FINDING_DISMISS', 'FINDING', f._id, reason);
  await notify(f.recordedBy, 'actions', `Finding "${f.title}" was ${valid ? 'validated' : 'dismissed'}.`, `/findings/${f._id}`);
  res.json(f);
}));

r.post('/findings/:id/actions', directorate, h(async (req, res) => {
  if (!isDirector(req.user)) await deny(req.user, 'assign corrective action');
  const f = await Finding.findById(oid(req.params.id));
  if (!f || !['VALIDATED', 'ASSIGNED'].includes(f.status)) fail(409, 'INVALID_STATE', 'Validate the finding first');
  const who = await User.findById(oid(req.body.assigneeId));
  const fits = who && who.status !== 'DEACTIVATED' && ((['TEACHER', 'HOD'].includes(who.role) && String(who.departmentId) === String(f.departmentId)) || (who.role === 'DEAN' && String(who.collegeId) === String(f.collegeId)));
  if (!fits) fail(400, 'INVALID', 'Choose a teacher, HoD or dean of the unit concerned');
  const deadline = new Date(`${req.body.deadline}T23:59:59`);
  if (!req.body.task?.trim() || !(deadline > new Date())) fail(400, 'INVALID', 'Describe the action and choose a future deadline');
  const a = await Action.create({ findingId: f._id, assigneeId: who._id, task: req.body.task, deadline });
  f.status = 'ASSIGNED';
  await f.save();
  await audit(req.user, 'ACTION_ASSIGN', 'ACTION', a._id, `to ${who.email}`);
  await notify(who._id, 'actions', `Corrective action assigned to you, due ${req.body.deadline}: ${a.task.slice(0, 200)}`, `/actions/${a._id}`);
  res.status(201).json(a);
}));

r.get('/actions', anyQA, h(async (req, res) => {
  const filter = { $and: [await actionScope(req.user)] };
  if (str(req.query.status)) filter.$and.push({ status: req.query.status });
  if (str(req.query.findingId)) filter.$and.push({ findingId: oid(req.query.findingId) });
  if (req.query.overdue === 'true') filter.$and.push({ status: { $in: ['OPEN', 'IN_PROGRESS'] }, deadline: { $lt: new Date() } });
  if (str(req.query.q)) filter.$and.push({ task: { $regex: req.query.q, $options: 'i' } });
  res.json(await Action.find(filter).populate('assigneeId', 'name role').populate('findingId', 'title severity').sort({ deadline: 1 }).limit(300));
}));

async function loadAction(req) {
  const a = await Action.findOne({ $and: [{ _id: oid(req.params.id) }, await actionScope(req.user)] });
  if (!a) await deny(req.user, `action ${req.params.id}`);
  return a;
}
const mustBeAssignee = async (req, a) => {
  if (String(a.assigneeId) !== String(req.user._id)) await deny(req.user, `update action ${a._id}`);
  if (!['OPEN', 'IN_PROGRESS'].includes(a.status)) fail(409, 'INVALID_STATE', 'This action can no longer be updated');
};

r.get('/actions/:id', anyQA, h(async (req, res) => {
  const a = await loadAction(req);
  await a.populate([{ path: 'assigneeId verifiedBy', select: 'name role' }, { path: 'findingId', select: 'title description severity status' }, { path: 'progressNotes.author', select: 'name' }]);
  res.json({ ...a.toObject(), files: await EvidenceFile.find({ ownerType: 'ACTION', ownerId: a._id }).select('name size mimeType createdAt') });
}));

r.patch('/actions/:id', anyQA, h(async (req, res) => {
  const a = await loadAction(req);
  await mustBeAssignee(req, a);
  const note = String(req.body.note || '').trim();
  if (note) a.progressNotes.push({ note, author: req.user._id });
  a.status = 'IN_PROGRESS';
  if (req.body.submit) {
    // BR-15
    if (!a.progressNotes.length && !await EvidenceFile.exists({ ownerType: 'ACTION', ownerId: a._id })) fail(400, 'EVIDENCE_REQUIRED', 'Add a progress note or evidence first');
    a.status = 'SUBMITTED';
  }
  await a.save();
  await audit(req.user, req.body.submit ? 'ACTION_SUBMIT' : 'ACTION_PROGRESS', 'ACTION', a._id);
  if (req.body.submit) await notify(await User.find({ role: 'QA_DIRECTORATE' }).distinct('_id'), 'actions', `A corrective action by ${req.user.name} is ready for verification.`, `/actions/${a._id}`);
  res.json(a);
}));

r.post('/actions/:id/files', anyQA, upload, h(async (req, res) => {
  const a = await loadAction(req);
  await mustBeAssignee(req, a);
  res.status(201).json(await storeFile(req.user, req.file, 'ACTION', a._id));
}));

r.post('/actions/:id/verification', directorate, h(async (req, res) => {
  const accepted = req.body.accepted === true;
  const result = String(req.body.result || '').trim();
  if (!result) fail(400, 'REASON_REQUIRED', accepted ? 'Record the verification result' : 'Give a reason for reopening');
  const a = await Action.findOneAndUpdate({ _id: oid(req.params.id), status: 'SUBMITTED' },
    { status: accepted ? 'VERIFIED' : 'IN_PROGRESS', verificationResult: result, verifiedBy: accepted ? req.user._id : null }, { returnDocument: 'after' });
  if (!a) fail(409, 'INVALID_STATE', 'Only a submitted action can be verified');
  if (accepted && !await Action.exists({ findingId: a.findingId, status: { $ne: 'VERIFIED' } })) { // BR-06
    await Finding.updateOne({ _id: a.findingId }, { status: 'CLOSED' });
    await audit(req.user, 'FINDING_CLOSE', 'FINDING', a.findingId);
  }
  await audit(req.user, accepted ? 'ACTION_VERIFY' : 'ACTION_REOPEN', 'ACTION', a._id, result);
  await notify(a.assigneeId, 'actions', accepted ? 'Your corrective action was verified.' : `Your corrective action was reopened: ${result.slice(0, 200)}`, `/actions/${a._id}`);
  res.json(a);
}));

// Download only after a permission check on the owning record (TC-11, TC-14).
r.get('/files/:id', h(async (req, res) => {
  const file = await EvidenceFile.findById(oid(req.params.id));
  if (!file) fail(404, 'NOT_FOUND', 'File not found');
  let ok = false;
  const id = file.ownerId;
  if (file.ownerType === 'FINDING' && req.user.role !== 'SYSTEM_ADMIN') ok = await Finding.exists({ $and: [{ _id: id }, await findingScope(req.user)] });
  if (file.ownerType === 'ACTION' && req.user.role !== 'SYSTEM_ADMIN') ok = await Action.exists({ $and: [{ _id: id }, await actionScope(req.user)] });
  const doc = Object.values(DOCS).find((d) => d.type === file.ownerType);
  if (doc) ok = await doc.Model.exists({ $and: [{ _id: id }, await visibleFilter(req.user)] });
  if (!ok) await deny(req.user, `file ${file._id}`);
  await audit(req.user, 'FILE_DOWNLOAD', file.ownerType, id, file.name);
  const data = await readFile(file.fileId);
  res.attachment(file.name);
  res.set({ 'Content-Type': file.mimeType, 'X-Content-Type-Options': 'nosniff' });
  res.send(data);
}));
export default r;
