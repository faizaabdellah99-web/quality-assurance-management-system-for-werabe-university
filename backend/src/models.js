import mongoose from 'mongoose';
import { ROLES, DOC_STATUS, LEVELS, DAYS } from './lib/rules.js';

const { Schema, model } = mongoose;
const ref = (name, extra = {}) => ({ type: Schema.Types.ObjectId, ref: name, ...extra });
const req = (type, extra = {}) => ({ type, required: true, ...extra });
const text = (max, extra = {}) => ({ type: String, trim: true, maxlength: max, ...extra });
const make = (name, def, indexes = [], options = {}) => {
  const schema = new Schema(def, { timestamps: true, ...options });
  indexes.forEach(([keys, opts]) => schema.index(keys, opts));
  return model(name, schema);
};
const uniq = { unique: true };

const prefs = Object.fromEntries(['submissions', 'decisions', 'deadlines', 'actions', 'assignments']
  .map((k) => [k, { inApp: { type: Boolean, default: true }, email: { type: Boolean, default: false } }]));

export const User = make('User', {
  name: text(100, { required: true }),
  email: text(120, { required: true, unique: true, lowercase: true }),
  passwordHash: req(String, { select: false }),
  role: req(String, { enum: ROLES }),
  qaLevel: { type: String, enum: ['DIRECTOR', 'OFFICER'] },
  departmentId: ref('Department'),
  collegeId: ref('College'),
  status: { type: String, enum: ['ACTIVE', 'LOCKED', 'DEACTIVATED'], default: 'ACTIVE' },
  failedAttempts: { type: Number, default: 0 },
  lockedUntil: Date,
  tokenVersion: { type: Number, default: 0 },
  mustChangePassword: { type: Boolean, default: false },
  preferences: prefs,
  phone: text(30),
  mfaEnabled: { type: Boolean, default: false },
  mfaSecret: { type: String, select: false },
  resetHash: { type: String, select: false },
  resetExpires: { type: Date, select: false },
});

export const College = make('College', { name: text(150, { required: true }), code: text(20, { required: true, unique: true, uppercase: true }), active: { type: Boolean, default: true } });
export const Department = make('Department', { name: text(150, { required: true }), code: text(20, { required: true, unique: true, uppercase: true }), collegeId: ref('College', { required: true }), active: { type: Boolean, default: true } });
export const Course = make('Course', { title: text(150, { required: true }), code: text(20, { required: true, unique: true, uppercase: true }), creditHours: req(Number, { min: 1, max: 12 }), departmentId: ref('Department', { required: true }), active: { type: Boolean, default: true } });
export const Term = make('AcademicTerm', {
  year: text(9, { required: true }), semester: req(Number, { min: 1, max: 3 }),
  start: req(Date), end: req(Date), planDeadline: Date, reportDeadline: Date, midDeadline: Date,
  active: { type: Boolean, default: true },
}, [[{ year: 1, semester: 1 }, uniq]]);

export const Assignment = make('Assignment', {
  courseId: ref('Course', { required: true }), teacherId: ref('User', { required: true }), termId: ref('AcademicTerm', { required: true }),
}, [[{ courseId: 1, teacherId: 1, termId: 1 }, uniq]]);
export const Slot = make('ScheduleSlot', {
  assignmentId: ref('Assignment', { required: true }), teacherId: ref('User', { required: true }), termId: ref('AcademicTerm', { required: true }),
  day: req(String, { enum: DAYS }), startTime: req(Number), endTime: req(Number), room: text(30, { required: true }),
}, [[{ termId: 1, day: 1 }]]);

const docDef = () => ({
  courseId: ref('Course', { required: true }), teacherId: ref('User', { required: true }), termId: ref('AcademicTerm', { required: true }),
  departmentId: ref('Department', { required: true }), collegeId: ref('College', { required: true }),
  status: { type: String, enum: DOC_STATUS, default: 'DRAFT' },
  currentLevel: { type: String, enum: [...LEVELS, null] },
  returnedByLevel: { type: String, enum: [...LEVELS, null] },
  latestVersion: { type: Number, default: 0 },
  draft: { content: { type: Object, default: {} }, fileIds: [ref('EvidenceFile')], revisionReason: text(500) },
  isLate: { type: Boolean, default: false },
  current: { type: Boolean, default: true }, // false once rejected, so a new submission is possible
  archived: { type: Boolean, default: false },
  submittedAt: Date, levelSince: Date, remindedAt: Date,
});
const onlyCurrent = { unique: true, partialFilterExpression: { current: true } };
export const CoursePlan = make('CoursePlan', docDef(), [[{ courseId: 1, termId: 1 }, onlyCurrent], [{ status: 1 }]], { minimize: false });
export const ProgressReport = make('ProgressReport', { ...docDef(), type: req(String, { enum: ['MID', 'END'] }) },
  [[{ courseId: 1, termId: 1, type: 1 }, onlyCurrent], [{ status: 1 }]], { minimize: false });

export const Version = make('DocumentVersion', {
  documentId: req(Schema.Types.ObjectId), documentType: req(String, { enum: ['COURSE_PLAN', 'PROGRESS_REPORT'] }),
  versionNo: req(Number), content: Object, templateFields: Array, fileIds: [ref('EvidenceFile')],
  revisionReason: text(500), authorId: ref('User'), locked: { type: Boolean, default: false },
}, [[{ documentId: 1, versionNo: 1 }, uniq]], { minimize: false });
export const Approval = make('Approval', {
  versionId: ref('DocumentVersion', { required: true }), documentId: req(Schema.Types.ObjectId), versionNo: Number,
  reviewerId: ref('User', { required: true }), onBehalfOf: ref('User'),
  level: req(String, { enum: LEVELS }), decision: req(String, { enum: ['APPROVE', 'RETURN', 'REJECT'] }), comment: text(2000),
}, [[{ versionId: 1, level: 1 }, uniq], [{ documentId: 1 }]]);

export const Template = make('Template', {
  docType: req(String, { enum: ['COURSE_PLAN', 'PROGRESS_REPORT'] }), version: req(Number), active: { type: Boolean, default: true },
  fields: [{ _id: false, key: String, label: String, type: { type: String, enum: ['text', 'textarea', 'number'] }, required: Boolean }],
}, [[{ docType: 1, version: 1 }, uniq]]);

export const Delegation = make('Delegation', {
  fromUserId: ref('User', { required: true }), toUserId: ref('User', { required: true }),
  start: req(Date), end: req(Date), reason: text(300), revoked: { type: Boolean, default: false },
});

export const Observation = make('Observation', {
  courseId: ref('Course', { required: true }), observerId: ref('User', { required: true }), teacherId: ref('User'),
  departmentId: ref('Department'), collegeId: ref('College'), date: req(Date),
  checklist: [{ _id: false, criterion: text(200), rating: { type: Number, min: 1, max: 5 }, note: text(500) }],
  notes: text(2000),
});
export const Finding = make('Finding', {
  title: text(150, { required: true }), description: text(2000, { required: true }),
  severity: req(String, { enum: ['MINOR', 'MAJOR', 'CRITICAL'] }), date: req(Date),
  departmentId: ref('Department', { required: true }), collegeId: ref('College', { required: true }),
  observationId: ref('Observation'), recordedBy: ref('User'),
  status: { type: String, enum: ['RECORDED', 'VALIDATED', 'ASSIGNED', 'CLOSED', 'DISMISSED'], default: 'RECORDED' },
  statusReason: text(500), validatedBy: ref('User'), archived: { type: Boolean, default: false },
});
export const Action = make('CorrectiveAction', {
  findingId: ref('Finding', { required: true }), assigneeId: ref('User', { required: true }),
  task: text(1000, { required: true }), deadline: req(Date),
  status: { type: String, enum: ['OPEN', 'IN_PROGRESS', 'SUBMITTED', 'VERIFIED'], default: 'OPEN' },
  progressNotes: [{ note: text(1000), author: ref('User'), date: { type: Date, default: Date.now } }],
  verifiedBy: ref('User'), verificationResult: text(1000), remindedAt: Date,
}, [[{ status: 1, assigneeId: 1, deadline: 1 }]]);

export const EvidenceFile = make('EvidenceFile', {
  fileId: req(Schema.Types.ObjectId), name: text(200), mimeType: text(100), size: Number, checksum: String,
  ownerType: req(String, { enum: ['COURSE_PLAN', 'PROGRESS_REPORT', 'FINDING', 'ACTION'] }), ownerId: req(Schema.Types.ObjectId), uploadedBy: ref('User'),
}, [[{ ownerType: 1, ownerId: 1 }]]);
export const Notification = make('Notification', {
  userId: ref('User', { required: true }), category: String, message: text(500), link: String, read: { type: Boolean, default: false },
}, [[{ userId: 1, read: 1 }]]);

export const Setting = make('Setting', { key: req(String, { unique: true }), values: Object });

// BR-16: append-only, hash-linked.
const auditSchema = new Schema({
  seq: req(Number, { unique: true }), userId: ref('User'), actor: String, action: String,
  targetType: String, targetId: String, details: String, time: Date, previousHash: String, hash: String,
}, { versionKey: false });
const deny = () => { throw new Error('Audit log entries cannot be changed'); };
auditSchema.pre(['updateOne', 'updateMany', 'findOneAndUpdate', 'deleteOne', 'deleteMany', 'findOneAndDelete', 'replaceOne', 'findOneAndReplace'], deny);
auditSchema.pre('save', function () { if (!this.isNew) deny(); });
auditSchema.index({ time: -1, userId: 1 });
export const AuditLog = model('AuditLog', auditSchema);
