/** Pure business rules (no database). */
export const ROLES = ['TEACHER', 'HOD', 'DEAN', 'QA_COMMITTEE', 'QA_DIRECTORATE', 'SYSTEM_ADMIN'];
export const DOC_STATUS = ['DRAFT', 'UNDER_HOD', 'UNDER_DEAN', 'UNDER_QA', 'APPROVED', 'RETURNED', 'REJECTED'];
export const LEVELS = ['HOD', 'DEAN', 'QA'];
export const LEVEL_ROLE = { HOD: 'HOD', DEAN: 'DEAN', QA: 'QA_DIRECTORATE' };
export const DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

export class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    Object.assign(this, { status, code, details });
  }
}
export const fail = (status, code, message, details) => { throw new AppError(status, code, message, details); };

/** Submit / resubmit: a returned document goes back to the level that returned it. */
export function nextOnSubmit(doc) {
  if (!['DRAFT', 'RETURNED'].includes(doc.status)) fail(409, 'INVALID_STATE', 'Only a draft or returned document can be submitted');
  const level = doc.status === 'RETURNED' && doc.returnedByLevel ? doc.returnedByLevel : 'HOD';
  return { status: `UNDER_${level}`, currentLevel: level };
}

/** BR-03 approval hierarchy and BR-13 mandatory comment. */
export function nextOnDecision(doc, decision, comment) {
  const level = doc.currentLevel;
  if (!level || doc.status !== `UNDER_${level}`) fail(409, 'INVALID_STATE', 'This document is not waiting for review');
  if (!['APPROVE', 'RETURN', 'REJECT'].includes(decision)) fail(400, 'BAD_DECISION', 'Decision must be APPROVE, RETURN or REJECT');
  if (decision !== 'APPROVE' && !String(comment || '').trim()) fail(400, 'COMMENT_REQUIRED', 'A comment is required to return or reject');
  if (decision === 'RETURN') return { status: 'RETURNED', currentLevel: null, returnedByLevel: level };
  if (decision === 'REJECT') return { status: 'REJECTED', currentLevel: null };
  const next = LEVELS[LEVELS.indexOf(level) + 1];
  return next ? { status: `UNDER_${next}`, currentLevel: next } : { status: 'APPROVED', currentLevel: null };
}

/** BR-10: same teacher or room cannot overlap on the same day. */
export function findConflict(slots, slot) {
  const room = (r) => String(r).trim().toLowerCase();
  return slots.find((s) => s.day === slot.day
    && (String(s.teacherId) === String(slot.teacherId) || room(s.room) === room(slot.room))
    && slot.startTime < s.endTime && s.startTime < slot.endTime) || null;
}

export function checkPassword(pw) {
  if (typeof pw !== 'string' || pw.length < 8 || pw.length > 72 || !/[a-z]/.test(pw) || !/[A-Z]/.test(pw) || !/\d/.test(pw)) {
    fail(400, 'WEAK_PASSWORD', 'Password needs 8+ characters with upper case, lower case and a number');
  }
}

/** BR-12: allowed files, checked by extension AND leading bytes. */
export const MAX_FILE = 20 * 1024 * 1024;
const OLE = [0xd0, 0xcf, 0x11, 0xe0];
const ZIP = [0x50, 0x4b, 0x03, 0x04];
const TYPES = {
  pdf: ['application/pdf', [0x25, 0x50, 0x44, 0x46]],
  doc: ['application/msword', OLE],
  xls: ['application/vnd.ms-excel', OLE],
  docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', ZIP],
  xlsx: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', ZIP],
  jpg: ['image/jpeg', [0xff, 0xd8, 0xff]],
  jpeg: ['image/jpeg', [0xff, 0xd8, 0xff]],
  png: ['image/png', [0x89, 0x50, 0x4e, 0x47]],
};
export function checkFile(name, buffer) {
  const type = TYPES[String(name).split('.').pop().toLowerCase()];
  if (!type || !type[1].every((b, i) => buffer[i] === b)) fail(415, 'FILE_TYPE', 'Only PDF, Word, Excel, JPEG and PNG files are accepted');
  if (buffer.length > MAX_FILE) fail(413, 'FILE_SIZE', 'File is larger than 20 MB');
  return type[0];
}

/** Keeps only plain strings, small arrays and small objects in submitted form data. */
export function cleanForm(value, depth = 0) {
  if (Array.isArray(value)) return depth > 3 ? [] : value.slice(0, 60).map((v) => cleanForm(v, depth + 1));
  if (value && typeof value === 'object') {
    if (depth > 3) return {};
    return Object.fromEntries(Object.entries(value).slice(0, 60).filter(([k]) => /^[\w-]{1,60}$/.test(k) && !['__proto__', 'constructor', 'prototype'].includes(k))
      .map(([k, v]) => [k, cleanForm(v, depth + 1)]));
  }
  return String(value ?? '').slice(0, 5000);
}

/** Checks the university course plan and coverage report forms. Returns a list of problems. */
export function formProblems(docType, c = {}) {
  const problems = [];
  const has = (v) => String(v ?? '').trim() !== '';
  const num = (v) => (has(v) ? Number(v) : NaN);
  const rows = (v) => (Array.isArray(v) ? v : []);
  const total = (list, key) => list.reduce((s, r) => s + (num(r[key]) || 0), 0);
  if (docType === 'COURSE_PLAN') {
    for (const [key, label] of [['ects', 'ECTS'], ['targetGroup', 'Target group'], ['office', 'Office'], ['phone', 'Phone'], ['email', 'E-mail'], ['materials', 'Materials'], ['methods', 'Methods'], ['references', 'References']]) {
      if (!has(c[key])) problems.push(`${label} is required`);
    }
    const weeks = rows(c.weeks);
    if (!weeks.length || weeks.some((w) => !has(w.weeks) || !has(w.title))) problems.push('Every time table row needs the weeks and a chapter or activity');
    const list = rows(c.assessments);
    if (!list.length || list.some((a) => !has(a.type) || !(num(a.weight) > 0) || !has(a.date))) problems.push('Every assessment needs a type, weight and delivery date');
    else if (Math.abs(total(list, 'weight') - 100) > 0.01) problems.push(`Assessment weights must total 100 (now ${total(list, 'weight')})`);
  } else {
    if (!has(c.year)) problems.push('Year is required');
    const all = num(c.totalChapters);
    const done = num(c.deliveredChapters);
    if (!(all > 0) || !(done >= 0) || done > all) problems.push('Enter total chapters, and delivered chapters not more than the total');
    if (!['DELAYED', 'PLANNED', 'AHEAD'].includes(c.status)) problems.push('Mark the status based on plan');
    const list = rows(c.assessments);
    if (!list.length || list.some((a) => !has(a.type) || !(num(a.planned) > 0) || !(num(a.carried || 0) >= 0) || num(a.carried || 0) > num(a.planned))) {
      problems.push('Each assessment needs a type and planned %, and carried out cannot exceed planned');
    } else if (Math.abs(total(list, 'planned') - 100) > 0.01) problems.push(`Planned assessments must total 100% (now ${total(list, 'planned')}%)`);
  }
  return problems;
}
