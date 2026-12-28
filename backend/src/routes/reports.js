// Dashboards, reports (PDF / Excel), notifications and archiving.
import { Router } from 'express';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { Department, Finding, Action, Notification, CoursePlan, ProgressReport, Assignment, Term, User, Observation } from '../models.js';
import { h, allow, oid, str, deny, departmentIdsFor, isDirector, unitFilter } from '../lib/http.js';
import { fail, DOC_STATUS } from '../lib/rules.js';
import { audit } from '../lib/services.js';
import { authorities, pendingFilter, visibleFilter } from './documents.js';

const r = Router();
const countBy = async (Model, filter, field) => Object.fromEntries((await Model.aggregate([{ $match: filter }, { $group: { _id: `$${field}`, n: { $sum: 1 } } }])).map((x) => [x._id, x.n]));

r.get('/dashboard', allow('TEACHER', 'HOD', 'DEAN', 'QA_COMMITTEE', 'QA_DIRECTORATE'), h(async (req, res) => {
  const u = req.user;
  const visible = { $and: [await visibleFilter(u), { archived: false }] };
  const pending = pendingFilter(await authorities(u));
  const departments = await departmentIdsFor(u);
  const findingFilter = u.role === 'TEACHER' ? { _id: { $in: await Action.find({ assigneeId: u._id }).distinct('findingId') } } : { departmentId: { $in: departments } };
  const findingIds = await Finding.find(findingFilter).distinct('_id');
  const actionFilter = u.role === 'TEACHER' ? { assigneeId: u._id } : { $or: [{ findingId: { $in: findingIds } }, { assigneeId: u._id }] };
  const open = { status: { $in: ['OPEN', 'IN_PROGRESS'] } };
  const [plans, reports, pPlans, pReports, findings, actions, overdue, upcoming, waiting, recent] = await Promise.all([
    countBy(CoursePlan, visible, 'status'), countBy(ProgressReport, visible, 'status'),
    CoursePlan.countDocuments(pending), ProgressReport.countDocuments(pending),
    countBy(Finding, { _id: { $in: findingIds } }, 'status'), countBy(Action, actionFilter, 'status'),
    Action.countDocuments({ $and: [actionFilter, open, { deadline: { $lt: new Date() } }] }),
    Action.find({ $and: [actionFilter, open] }).sort({ deadline: 1 }).limit(5).populate('findingId', 'title').populate('assigneeId', 'name'),
    CoursePlan.find(pending).sort({ levelSince: 1 }).limit(5).populate('courseId', 'code title').populate('teacherId', 'name'),
    Notification.find({ userId: u._id }).sort({ createdAt: -1 }).limit(5),
  ]);
  const terms = await Term.find({ active: true, end: { $gte: new Date() } }).sort({ start: 1 }).limit(2);
  res.json({ plans, reports, pending: pPlans + pReports, findings, actions, overdue, upcoming, waiting, recent, terms });
}));

export const REPORTS = {
  submission: 'Course plan submission status', approval: 'Course plan and progress report approval status',
  findings: 'Outstanding audit findings', actions: 'Corrective action progress', compliance: 'Departmental compliance',
  progress: 'Progress report completion', observations: 'Classroom observation summary',
};

async function buildReport(req) {
  const { type } = req.params;
  const user = req.user;
  if (!REPORTS[type]) fail(404, 'NOT_FOUND', 'Unknown report');
  // The committee has no access to course documents.
  if (user.role === 'QA_COMMITTEE' && !['findings', 'actions', 'observations'].includes(type)) await deny(user, `report ${type}`);
  let allowed = (await departmentIdsFor(user)).map(String);
  if (str(req.query.collegeId)) {
    const inCollege = (await Department.find({ collegeId: oid(req.query.collegeId) }).distinct('_id')).map(String);
    if (!inCollege.some((d) => allowed.includes(d))) await deny(user, 'report outside college');
    allowed = allowed.filter((d) => inCollege.includes(d));
  }
  if (str(req.query.departmentId)) {
    if (!allowed.includes(req.query.departmentId)) await deny(user, 'report outside department');
    allowed = [req.query.departmentId];
  }
  const terms = await Term.find({
    ...(str(req.query.termId) && { _id: oid(req.query.termId) }),
    ...(str(req.query.year) && { year: req.query.year }),
    ...(str(req.query.semester) && { semester: Number(req.query.semester) || 0 }),
  });
  const filtered = ['termId', 'year', 'semester'].some((k) => str(req.query[k]));
  const termIds = terms.map((t) => t._id);
  const departments = await Department.find({ _id: { $in: allowed } }).populate('collegeId', 'name').sort({ name: 1 });
  const ids = departments.map((d) => d._id);
  const docFilter = { departmentId: { $in: ids }, latestVersion: { $gt: 0 }, ...(filtered && { termId: { $in: termIds } }) };
  const period = filtered && terms.length ? { date: { $gte: new Date(Math.min(...terms.map((t) => t.start))), $lte: new Date(Math.max(...terms.map((t) => t.end))) } } : {};
  if (filtered && !terms.length) period._id = null;
  const findings = await Finding.find({ departmentId: { $in: ids }, ...period }).lean();
  const name = (id) => departments.find((d) => String(d._id) === String(id))?.name || '';

  if (type === 'submission' || type === 'compliance') {
    const assignments = await Assignment.find(filtered ? { termId: { $in: termIds } } : {}).populate('courseId', 'departmentId').lean();
    const expected = new Map(ids.map((d) => [String(d), new Set()]));
    for (const a of assignments) expected.get(String(a.courseId?.departmentId))?.add(`${a.courseId._id}:${a.termId}`);
    const plans = await CoursePlan.find({ ...docFilter, current: true }).lean();
    const actions = await Action.find({ findingId: { $in: findings.map((f) => f._id) } }).lean();
    const pct = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '-');
    const rows = departments.map((d) => {
      const mine = plans.filter((p) => String(p.departmentId) === String(d._id));
      const exp = expected.get(String(d._id)).size;
      const approved = mine.filter((p) => p.status === 'APPROVED').length;
      if (type === 'submission') return [d.collegeId?.name, d.name, exp, mine.length, Math.max(exp - mine.length, 0), mine.filter((p) => p.isLate).length, pct(mine.length, exp)];
      const fids = findings.filter((f) => String(f.departmentId) === String(d._id)).map((f) => String(f._id));
      const acts = actions.filter((a) => fids.includes(String(a.findingId)));
      const verified = acts.filter((a) => a.status === 'VERIFIED').length;
      return [d.collegeId?.name, d.name, pct(approved, exp), fids.length, acts.length, verified, pct(verified, acts.length)];
    });
    return {
      title: REPORTS[type], rows,
      columns: type === 'submission' ? ['College', 'Department', 'Expected', 'Submitted', 'Missing', 'Late', 'Submission rate']
        : ['College', 'Department', 'Approved plans', 'Findings', 'Actions', 'Verified', 'Action completion'],
    };
  }
  if (type === 'observations') {
    const list = await Observation.find({ departmentId: { $in: ids }, ...period }).populate('courseId', 'code title').populate('teacherId observerId', 'name').sort({ date: -1 }).lean();
    const rows = list.map((o) => [name(o.departmentId), `${o.courseId?.code} ${o.courseId?.title}`, o.teacherId?.name || '-', o.observerId?.name, o.date.toISOString().slice(0, 10), (o.checklist.reduce((s, c) => s + c.rating, 0) / o.checklist.length).toFixed(1)]);
    return { title: REPORTS[type], columns: ['Department', 'Course', 'Teacher', 'Observer', 'Date', 'Average (of 5)'], rows };
  }
  if (type === 'progress') {
    const assignments = await Assignment.find(filtered ? { termId: { $in: termIds } } : {}).populate('courseId', 'departmentId').lean();
    const reports = await ProgressReport.find({ ...docFilter, current: true }).lean();
    const rows = departments.flatMap((d) => {
      const expected = new Set(assignments.filter((a) => String(a.courseId?.departmentId) === String(d._id)).map((a) => `${a.courseId._id}:${a.termId}`)).size;
      return ['MID', 'END'].map((t) => {
        const mine = reports.filter((p) => p.type === t && String(p.departmentId) === String(d._id));
        return [d.name, t === 'MID' ? 'Mid' : 'End', expected, mine.length, mine.filter((p) => p.status === 'APPROVED').length, expected ? `${Math.round((mine.length / expected) * 100)}%` : '-'];
      });
    });
    return { title: REPORTS[type], columns: ['Department', 'Report', 'Expected', 'Submitted', 'Approved', 'Completion'], rows };
  }
  if (type === 'approval') {
    const [plans, reports] = await Promise.all([countBy(CoursePlan, docFilter, 'departmentId'), countBy(ProgressReport, docFilter, 'departmentId')]);
    const rows = [];
    for (const d of departments.filter((x) => plans[x._id] || reports[x._id])) {
      for (const [label, Model] of [['Course plan', CoursePlan], ['Progress report', ProgressReport]]) {
        const by = await countBy(Model, { ...docFilter, departmentId: d._id }, 'status');
        if (Object.keys(by).length) rows.push([d.name, label, ...DOC_STATUS.slice(1).map((s) => by[s] || 0)]);
      }
    }
    return { title: REPORTS[type], columns: ['Department', 'Document', 'At HoD', 'At Dean', 'At QA', 'Approved', 'Returned', 'Rejected'], rows };
  }
  if (type === 'findings') {
    const rows = findings.filter((f) => !['CLOSED', 'DISMISSED'].includes(f.status))
      .map((f) => [name(f.departmentId), f.title, f.severity, f.status, f.date.toISOString().slice(0, 10)]);
    return { title: REPORTS[type], columns: ['Department', 'Finding', 'Severity', 'Status', 'Date'], rows };
  }
  const actions = await Action.find({ findingId: { $in: findings.map((f) => f._id) } }).populate('assigneeId', 'name').sort({ deadline: 1 }).lean();
  const rows = actions.map((a) => {
    const f = findings.find((x) => String(x._id) === String(a.findingId));
    const overdue = ['OPEN', 'IN_PROGRESS'].includes(a.status) && a.deadline < new Date();
    return [name(f.departmentId), f.title, a.assigneeId?.name, a.deadline.toISOString().slice(0, 10), a.status, overdue ? 'Yes' : 'No'];
  });
  return { title: REPORTS[type], columns: ['Department', 'Finding', 'Responsible', 'Deadline', 'Status', 'Overdue'], rows };
}

r.get('/reports/:type', allow('HOD', 'DEAN', 'QA_COMMITTEE', 'QA_DIRECTORATE'), h(async (req, res) => {
  const report = await buildReport(req);
  const format = str(req.query.format);
  if (!format) return res.json(report);
  await audit(req.user, 'REPORT_EXPORT', 'REPORT', '', `${req.params.type} ${format}`);
  const stamp = `Werabe University - generated ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC by ${req.user.name}`;
  if (format === 'xlsx') {
    const book = new ExcelJS.Workbook();
    const sheet = book.addWorksheet('Report');
    sheet.addRows([[report.title], [stamp], [], report.columns, ...report.rows]);
    sheet.getRow(1).font = { bold: true, size: 14 };
    sheet.getRow(4).font = { bold: true };
    sheet.columns.forEach((c) => { c.width = 22; });
    res.attachment(`${req.params.type}-report.xlsx`);
    await book.xlsx.write(res);
    return res.end();
  }
  if (format !== 'pdf') fail(400, 'INVALID', 'Format must be pdf or xlsx');
  const pdf = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 40 });
  res.attachment(`${req.params.type}-report.pdf`);
  pdf.pipe(res);
  pdf.fontSize(16).text(report.title);
  pdf.fontSize(9).fillColor('#666').text(stamp).moveDown();
  const width = (pdf.page.width - 80) / report.columns.length;
  const line = (cells, bold) => {
    pdf.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(9).fillColor('#000');
    const height = Math.max(...cells.map((c) => pdf.heightOfString(String(c ?? ''), { width: width - 6 }))) + 8;
    if (pdf.y + height > pdf.page.height - 40) pdf.addPage();
    const y = pdf.y;
    cells.forEach((c, i) => pdf.text(String(c ?? ''), 40 + i * width, y + 4, { width: width - 6 }));
    pdf.moveTo(40, y + height).lineTo(pdf.page.width - 40, y + height).strokeColor('#ccc').stroke();
    pdf.x = 40;
    pdf.y = y + height;
  };
  line(report.columns, true);
  report.rows.forEach((row) => line(row));
  if (!report.rows.length) pdf.moveDown().text('No data for the selected filters.');
  return pdf.end();
}));

// ----- Notifications -----
r.get('/notifications', h(async (req, res) => res.json({
  items: await Notification.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(100),
  unread: await Notification.countDocuments({ userId: req.user._id, read: false }),
})));
r.post('/notifications/read-all', h(async (req, res) => { await Notification.updateMany({ userId: req.user._id }, { read: true }); res.json({ ok: true }); }));
r.post('/notifications/:id/read', h(async (req, res) => { await Notification.updateOne({ _id: oid(req.params.id), userId: req.user._id }, { read: true }); res.json({ ok: true }); }));

// ----- Archive (FREQ-31) -----
r.post('/archive', allow('QA_DIRECTORATE'), h(async (req, res) => {
  if (!isDirector(req.user)) await deny(req.user, 'archive');
  const term = await Term.findById(oid(req.body.termId));
  if (!term || term.end > new Date()) fail(400, 'INVALID', 'Only a finished term can be archived');
  const archived = req.body.restore !== true;
  const docs = { termId: term._id, status: { $in: ['APPROVED', 'REJECTED'] } };
  const results = await Promise.all([
    CoursePlan.updateMany(docs, { archived }), ProgressReport.updateMany(docs, { archived }),
    Finding.updateMany({ date: { $gte: term.start, $lte: term.end }, status: { $in: ['CLOSED', 'DISMISSED'] } }, { archived }),
  ]);
  const count = results.reduce((s, x) => s + x.modifiedCount, 0);
  await audit(req.user, archived ? 'ARCHIVE' : 'ARCHIVE_RESTORE', 'TERM', term._id, `${count} records`);
  res.json({ count });
}));
export default r;
