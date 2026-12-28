import { Router } from 'express';
import { Assignment, Slot, Course, User, Term } from '../models.js';
import { h, allow, oid, str, departmentIdsFor } from '../lib/http.js';
import { fail, findConflict, DAYS } from '../lib/rules.js';
import { audit, notify } from '../lib/services.js';

const r = Router();
const hod = allow('HOD');
const populate = [{ path: 'courseId', select: 'code title creditHours departmentId' }, { path: 'teacherId', select: 'name' }, { path: 'termId', select: 'year semester' }];

r.get('/teachers', allow('HOD', 'QA_COMMITTEE', 'QA_DIRECTORATE'), h(async (req, res) =>
  res.json(await User.find({ role: 'TEACHER', status: { $ne: 'DEACTIVATED' }, departmentId: { $in: await departmentIdsFor(req.user) } }).select('name departmentId').sort({ name: 1 }))));

r.get('/assignments', allow('TEACHER', 'HOD', 'DEAN', 'QA_COMMITTEE', 'QA_DIRECTORATE'), h(async (req, res) => {
  const filter = req.user.role === 'TEACHER' ? { teacherId: req.user._id }
    : { courseId: { $in: await Course.find({ departmentId: { $in: await departmentIdsFor(req.user) } }).distinct('_id') } };
  if (str(req.query.termId)) filter.termId = oid(req.query.termId);
  const items = await Assignment.find(filter).populate(populate).lean();
  const slots = await Slot.find({ assignmentId: { $in: items.map((a) => a._id) } }).sort({ startTime: 1 }).lean();
  res.json(items.map((a) => ({ ...a, slots: slots.filter((s) => String(s.assignmentId) === String(a._id)) })));
}));

r.post('/assignments', hod, h(async (req, res) => {
  const [course, teacher, term] = await Promise.all([Course.findById(oid(req.body.courseId)), User.findById(oid(req.body.teacherId)), Term.findById(oid(req.body.termId))]);
  if (!course || !teacher || !term) fail(400, 'INVALID', 'Choose a term, course and teacher');
  const mine = String(req.user.departmentId);
  if (String(course.departmentId) !== mine || teacher.role !== 'TEACHER' || String(teacher.departmentId) !== mine) fail(403, 'FORBIDDEN', 'Course and teacher must belong to your department');
  if (await Assignment.exists({ courseId: course._id, teacherId: teacher._id, termId: term._id })) fail(409, 'DUPLICATE', 'This assignment already exists');
  const a = await Assignment.create({ courseId: course._id, teacherId: teacher._id, termId: term._id });
  await audit(req.user, 'ASSIGNMENT_CREATE', 'ASSIGNMENT', a._id, `${course.code} -> ${teacher.name}`);
  await notify(teacher._id, 'assignments', `You were assigned to ${course.code} ${course.title} (${term.year} semester ${term.semester}).`, '/schedule');
  res.status(201).json(a);
}));

async function owned(req, id) {
  const a = await Assignment.findById(oid(id)).populate('courseId');
  if (!a || String(a.courseId.departmentId) !== String(req.user.departmentId)) fail(404, 'NOT_FOUND', 'Assignment not found');
  return a;
}

r.delete('/assignments/:id', hod, h(async (req, res) => {
  const a = await owned(req, req.params.id);
  await Slot.deleteMany({ assignmentId: a._id });
  await a.deleteOne();
  await audit(req.user, 'ASSIGNMENT_DELETE', 'ASSIGNMENT', a._id, a.courseId.code);
  res.json({ ok: true });
}));

const minutes = (v) => {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(v || '');
  if (!m) fail(400, 'INVALID', 'Time must be HH:MM');
  return Number(m[1]) * 60 + Number(m[2]);
};

// Slot writes are serialised so two requests cannot book the same room at once.
let queue = Promise.resolve();
r.post('/schedules', hod, h(async (req, res) => {
  const a = await owned(req, req.body.assignmentId);
  const slot = { assignmentId: a._id, teacherId: a.teacherId, termId: a.termId, day: req.body.day, startTime: minutes(req.body.start), endTime: minutes(req.body.end), room: String(req.body.room || '').trim() };
  if (!DAYS.includes(slot.day) || !slot.room) fail(400, 'INVALID', 'Day and room are required');
  if (slot.endTime <= slot.startTime) fail(400, 'INVALID', 'End time must be after start time');
  const job = queue.then(async () => {
    const clash = findConflict(await Slot.find({ termId: slot.termId, day: slot.day }).lean(), slot);
    if (clash) {
      const other = await Assignment.findById(clash.assignmentId).populate(populate);
      const t = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
      fail(409, 'CONFLICT', `Conflict with ${other?.courseId?.code} (${other?.teacherId?.name}) in room ${clash.room}, ${clash.day} ${t(clash.startTime)}-${t(clash.endTime)}`);
    }
    return Slot.create(slot);
  });
  queue = job.catch(() => {});
  const saved = await job;
  await audit(req.user, 'SCHEDULE_CREATE', 'SCHEDULE', saved._id);
  await notify(a.teacherId, 'assignments', `A class time was added for ${a.courseId.code}.`, '/schedule');
  res.status(201).json(saved);
}));

r.delete('/schedules/:id', hod, h(async (req, res) => {
  const slot = await Slot.findById(oid(req.params.id));
  if (!slot) fail(404, 'NOT_FOUND', 'Slot not found');
  await owned(req, slot.assignmentId);
  await slot.deleteOne();
  await audit(req.user, 'SCHEDULE_DELETE', 'SCHEDULE', slot._id);
  res.json({ ok: true });
}));
export default r;
