// Unit tests of the business rules; no database needed.
import { test } from '@jest/globals';
import assert from 'node:assert/strict';
import { nextOnSubmit, nextOnDecision, findConflict, checkPassword, checkFile, formProblems, cleanForm } from '../src/lib/rules.js';

test('BR-03 approval goes HoD, Dean, QA Directorate', () => {
  let doc = { status: 'DRAFT' };
  doc = { ...doc, ...nextOnSubmit(doc) };
  const seen = [doc.status];
  for (let i = 0; i < 3; i += 1) { doc = { ...doc, ...nextOnDecision(doc, 'APPROVE') }; seen.push(doc.status); }
  assert.deepEqual(seen, ['UNDER_HOD', 'UNDER_DEAN', 'UNDER_QA', 'APPROVED']);
});
test('a returned document goes back to the level that returned it', () => {
  const returned = { status: 'UNDER_DEAN', currentLevel: 'DEAN', ...nextOnDecision({ status: 'UNDER_DEAN', currentLevel: 'DEAN' }, 'RETURN', 'fix') };
  assert.equal(nextOnSubmit(returned).status, 'UNDER_DEAN');
});
test('TC-08 / BR-13 reject and return need a comment', () => {
  for (const d of ['RETURN', 'REJECT']) assert.throws(() => nextOnDecision({ status: 'UNDER_HOD', currentLevel: 'HOD' }, d, '  '), /comment/i);
});
test('TC-09 approved documents cannot be resubmitted', () => assert.throws(() => nextOnSubmit({ status: 'APPROVED' })));
test('BR-10 timetable conflicts', () => {
  const slots = [{ day: 'MON', teacherId: 't1', room: 'Lab 2', startTime: 500, endTime: 600 }];
  assert.ok(findConflict(slots, { day: 'MON', teacherId: 't2', room: 'lab 2', startTime: 590, endTime: 650 }));
  assert.ok(findConflict(slots, { day: 'MON', teacherId: 't1', room: 'B1', startTime: 450, endTime: 501 }));
  assert.equal(findConflict(slots, { day: 'MON', teacherId: 't1', room: 'Lab 2', startTime: 600, endTime: 700 }), null);
  assert.equal(findConflict(slots, { day: 'TUE', teacherId: 't1', room: 'Lab 2', startTime: 500, endTime: 600 }), null);
});
test('password policy', () => {
  assert.throws(() => checkPassword('abc'));
  assert.doesNotThrow(() => checkPassword('Qams@2026'));
});
test('TC-10 executables are rejected, even when renamed', () => {
  assert.throws(() => checkFile('virus.exe', Buffer.from('MZ....')));
  assert.throws(() => checkFile('virus.pdf', Buffer.from('MZ....')));
  assert.equal(checkFile('plan.pdf', Buffer.from('%PDF-1.7')), 'application/pdf');
});

test('university course plan form: required parts and 100% weights', () => {
  const plan = {
    ects: '5', targetGroup: 'IT 2nd Year', office: '407', phone: '0900', email: 'a@b.et', materials: 'LCD', methods: 'Lecture', references: 'Book',
    weeks: [{ weeks: '1 and 2', title: 'Chapter 1' }],
    assessments: [['Quiz', 5], ['Mid', 25], ['Project', 20], ['Final', 50]].map(([type, weight]) => ({ type, weight, date: '2026-10-30' })),
  };
  assert.deepEqual(formProblems('COURSE_PLAN', plan), []);
  plan.assessments.pop();
  assert.match(formProblems('COURSE_PLAN', plan)[0], /total 100/);
});
test('coverage report form', () => {
  const report = { year: '2nd', totalChapters: '7', deliveredChapters: '6', status: 'PLANNED', assessments: [{ type: 'Mid', planned: '25', carried: '25' }, { type: 'Final', planned: '75' }] };
  assert.deepEqual(formProblems('PROGRESS_REPORT', report), []);
  assert.ok(formProblems('PROGRESS_REPORT', { ...report, deliveredChapters: '8' }).length);
});
test('form data is reduced to plain values', () => {
  assert.deepEqual(cleanForm({ a: 1, $where: 'x', list: [{ b: null }] }), { a: '1', list: [{ b: '' }] });
});
