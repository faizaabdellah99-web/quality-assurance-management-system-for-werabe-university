// End-to-end test cases TC-01..TC-17 against a REAL MongoDB.
// Run:  TEST_MONGO_URI="mongodb://127.0.0.1:27017/qams_test?replicaSet=rs0" npm test
// WARNING: the database named in TEST_MONGO_URI is emptied.
import { describe, test, beforeAll, afterAll } from '@jest/globals';
import request from 'supertest';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const uri = process.env.TEST_MONGO_URI;
const suite = uri ? describe : describe.skip; // set TEST_MONGO_URI to run

suite('API scenarios', () => {
  let mongoose; let app; let restoreBackup; let runBackup; let file; let url; let content; let pdf;
  const tok = {};
  const call = async (token, method, path_, body) => {
    let req = request(app)[method.toLowerCase()](`/api/v1${path_}`);
    if (token) req = req.set('Authorization', `Bearer ${token}`);
    if (body?.upload) req = req.attach('file', Buffer.from(body.upload), body.name);
    else if (body) req = req.send(body);
    const res = await req.buffer(true);
    return { status: res.status, body: res.body };
  };
  let DEMO_PASSWORD;
  const login = (who, password = DEMO_PASSWORD) => call(null, 'POST', '/auth/login', { email: `${who}@wru.edu.et`, password });
  beforeAll(async () => {
    assert.match(new URL(uri).pathname, /test/, 'the test database name must contain "test"');
    process.env.BACKUP_KEY = 'test-key';
    process.env.BACKUP_DIR = await fs.mkdtemp(path.join(os.tmpdir(), 'qams-'));
    ({ default: mongoose } = await import('mongoose'));
    ({ default: app } = await import('../src/app.js'));
    ({ runBackup, restoreBackup } = await import('../src/lib/backup.js'));
    const { seed, DEMO_PASSWORD: password } = await import('../scripts/seed.js');
    DEMO_PASSWORD = password;
    await mongoose.connect(uri);
    await mongoose.connection.db.dropDatabase();
    await seed();
    for (const who of ['admin', 'teacher', 'hod', 'dean', 'committee', 'director', 'officer']) {
      const res = await login(who);
      assert.equal(res.status, 200, `TC-01 ${who}`);
      tok[who] = res.body.token;
    }
    const [assignment] = (await call(tok.teacher, 'GET', '/assignments')).body;
    const plan = (await call(tok.teacher, 'POST', '/course-plans', { assignmentId: assignment._id })).body;
    url = `/course-plans/${plan._id}`;
    content = {
      ects: '5', targetGroup: 'IT 2nd Year', office: '407', phone: '0900000000', email: 't@wru.edu.et', materials: 'LCD', methods: 'Lecture', references: 'Book',
      weeks: [{ weeks: '1', title: 'Chapter 1', subtopics: '1.1 Arrays' }], assessments: [{ type: 'Final Exam', amount: '1', weight: '100', date: '2027-01-13' }],
    };
    pdf = () => ({ upload: '%PDF-1.4 test', name: 'plan.pdf' });
    await call(tok.teacher, 'PATCH', url, { content });
    file = (await call(tok.teacher, 'POST', `${url}/files`, pdf())).body;
  }, 60000);
  afterAll(async () => { await mongoose?.disconnect(); });

  test('TC-04 submit', async () => assert.equal((await call(tok.teacher, 'POST', `${url}/submit`)).body.status, 'UNDER_HOD'));
  test('TC-08 reject needs comment', async () => assert.equal((await call(tok.hod, 'POST', `${url}/decisions`, { decision: 'REJECT' })).status, 400));
  test('TC-05/06 return and resubmit keeps versions', async () => {
    assert.equal((await call(tok.hod, 'POST', `${url}/decisions`, { decision: 'RETURN', comment: 'Add weights' })).body.status, 'RETURNED');
    const again = (await call(tok.teacher, 'POST', `${url}/submit`)).body;
    assert.deepEqual([again.status, again.versionNo], ['UNDER_HOD', 2]);
  });
  test('TC-07/09 approval order then locked', async () => {
    assert.equal((await call(tok.dean, 'POST', `${url}/decisions`, { decision: 'APPROVE' })).status, 403);
    for (const who of ['hod', 'dean', 'director']) assert.equal((await call(tok[who], 'POST', `${url}/decisions`, { decision: 'APPROVE' })).status, 200);
    assert.equal((await call(tok.dean, 'GET', url)).body.status, 'APPROVED');
    assert.equal((await call(tok.teacher, 'PATCH', url, { content })).status, 409);
  });
  test('TC-10 executable rejected', async () => {
    const other = (await call(tok.teacher, 'GET', '/assignments')).body[1];
    const draft = (await call(tok.teacher, 'POST', '/course-plans', { assignmentId: other._id })).body;
    assert.equal((await call(tok.teacher, 'POST', `/course-plans/${draft._id}/files`, { upload: 'MZ', name: 'a.exe' })).status, 415);
  });
  test('TC-03/11/14 restricted access', async () => {
    assert.equal((await call(tok.teacher, 'GET', '/reports/approval')).status, 403);
    assert.equal((await call(tok.committee, 'GET', `/files/${file._id}`)).status, 403);
    assert.equal((await call(tok.admin, 'GET', url)).status, 403);
    assert.equal((await call(tok.hod, 'GET', `/files/${file._id}`)).status, 200);
  });
  test('TC-12/13 finding, action, verification', async () => {
    const dep = (await call(tok.committee, 'GET', '/departments')).body.find((d) => d.code === 'IT');
    const finding = (await call(tok.committee, 'POST', '/findings', { title: 'Missed classes', description: 'd', severity: 'MAJOR', date: new Date(), departmentId: dep._id })).body;
    await call(tok.officer, 'POST', `/findings/${finding._id}/validation`, { valid: true });
    const who = (await call(tok.director, 'GET', `/findings/${finding._id}`)).body.assignees.find((a) => a.role === 'HOD');
    const action = (await call(tok.director, 'POST', `/findings/${finding._id}/actions`, { assigneeId: who._id, task: 'Plan make-up classes', deadline: '2099-01-01' })).body;
    assert.equal((await call(tok.hod, 'PATCH', `/actions/${action._id}`, { submit: true })).status, 400);
    assert.equal((await call(tok.hod, 'PATCH', `/actions/${action._id}`, { note: 'Done', submit: true })).body.status, 'SUBMITTED');
    assert.equal((await call(tok.director, 'GET', `/findings/${finding._id}`)).body.status, 'ASSIGNED');
    await call(tok.officer, 'POST', `/actions/${action._id}/verification`, { accepted: true, result: 'Checked' });
    assert.equal((await call(tok.director, 'GET', `/findings/${finding._id}`)).body.status, 'CLOSED');
  });
  test('TC-15 audit trail is unchangeable and intact', async () => {
    await assert.rejects(async () => mongoose.models.AuditLog.updateOne({}, { action: 'X' }));
    assert.equal((await call(tok.director, 'GET', '/audit-logs/verify')).body.valid, true);
  });
  test('TC-16 report exports', async () => {
    for (const format of ['pdf', 'xlsx']) assert.equal((await call(tok.dean, 'GET', `/reports/compliance?format=${format}`)).status, 200);
  });
  test('TC-17 backup and restore', async () => {
    const before = await mongoose.models.User.countDocuments();
    const name = await runBackup();
    await mongoose.models.User.deleteMany({});
    await restoreBackup(path.join(process.env.BACKUP_DIR, name));
    assert.equal(await mongoose.models.User.countDocuments(), before);
  });
  test('TC-02 lockout', async () => {
    let last;
    for (let i = 0; i < 5; i += 1) last = await login('teacher', 'wrong');
    assert.equal(last.status, 423);
  });
});
