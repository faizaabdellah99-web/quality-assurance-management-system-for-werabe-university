// Demo data. Every account uses the password below; names are fictitious.
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import config from '../src/config.js';
import { User, College, Department, Course, Term, Assignment, Slot } from '../src/models.js';

export const DEMO_PASSWORD = 'Qams@2026';

export async function seed() {
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  const college = await College.create({ name: 'College of Technology and Digital Convergence', code: 'CTDC' });
  const it = await Department.create({ name: 'Information Technology', code: 'IT', collegeId: college._id });
  const cs = await Department.create({ name: 'Computer Science', code: 'CS', collegeId: college._id });
  const courses = await Course.create([
    { code: 'ITEC2041', title: 'Fundamentals of Programming II', creditHours: 3, departmentId: it._id },
    { code: 'ITEC3102', title: 'Database Administration', creditHours: 3, departmentId: it._id },
    { code: 'COSC2041', title: 'Data Structures', creditHours: 4, departmentId: cs._id },
  ]);
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);
  const user = (name, email, role, extra = {}) => User.create({ name, email: `${email}@werabe.edu.et`, role, passwordHash, ...extra });
  const dept = { departmentId: it._id, collegeId: college._id };
  await user('System Administrator', 'admin', 'SYSTEM_ADMIN');
  const teacher = await user('Hana Mohammed', 'teacher', 'TEACHER', dept);
  await user('Ahmed Kedir', 'hod', 'HOD', dept);
  await user('Sara Tesfaye', 'dean', 'DEAN', { collegeId: college._id });
  await user('Dawit Alemu', 'committee', 'QA_COMMITTEE', { collegeId: college._id });
  await user('Fatuma Ali', 'director', 'QA_DIRECTORATE', { qaLevel: 'DIRECTOR' });
  await user('Yonas Bekele', 'officer', 'QA_DIRECTORATE', { qaLevel: 'OFFICER' });

  const now = Date.now();
  const day = 864e5;
  const term = await Term.create({ year: '2026/27', semester: 1, start: new Date(now - 30 * day), end: new Date(now + 100 * day), planDeadline: new Date(now + 10 * day), midDeadline: new Date(now + 40 * day), reportDeadline: new Date(now + 100 * day) });
  const [a1, a2] = await Assignment.create([0, 1].map((i) => ({ courseId: courses[i]._id, teacherId: teacher._id, termId: term._id })));
  await Slot.create([
    { assignmentId: a1._id, teacherId: teacher._id, termId: term._id, day: 'MON', startTime: 510, endTime: 620, room: 'Lab 2' },
    { assignmentId: a2._id, teacherId: teacher._id, termId: term._id, day: 'WED', startTime: 840, endTime: 950, room: 'B-104' },
  ]);
}

if (process.argv[1]?.endsWith('seed.js')) {
  await mongoose.connect(config.mongoUri);
  if (await User.estimatedDocumentCount()) console.log('Database already has users; seed skipped.');
  else { await seed(); console.log(`Demo data created. Password for all demo accounts: ${DEMO_PASSWORD}`); }
  await mongoose.disconnect();
}
