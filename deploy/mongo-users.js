// mongosh "mongodb://admin@localhost/admin" deploy/mongo-users.js
// The application account can only insert and read the audit log (Section 3.5.7).
const qams = db.getSiblingDB('qams');
const collections = ['users', 'colleges', 'departments', 'courses', 'academicterms', 'assignments', 'scheduleslots', 'courseplans', 'progressreports',
  'documentversions', 'approvals', 'templates', 'delegations', 'observations', 'findings', 'correctiveactions', 'evidencefiles', 'notifications', 'settings', 'files.files', 'files.chunks'];
qams.createRole({
  role: 'qamsApp', roles: [],
  privileges: [
    ...collections.map((c) => ({ resource: { db: 'qams', collection: c }, actions: ['find', 'insert', 'update', 'remove', 'createIndex', 'createCollection'] })),
    { resource: { db: 'qams', collection: 'auditlogs' }, actions: ['find', 'insert', 'createIndex', 'createCollection'] },
    { resource: { db: 'qams', collection: '' }, actions: ['listCollections'] },
  ],
});
qams.createUser({ user: 'qams', pwd: passwordPrompt(), roles: ['qamsApp'] });
// Restoring a backup rewrites every collection, so run restore with the database administrator account.
