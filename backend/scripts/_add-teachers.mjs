import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import config from '../src/config.js';
import { User, Department } from '../src/models.js';

await mongoose.connect(config.mongoUri);

const hash = await bcrypt.hash('abc123456', 12);
const collegeId = '6b303598c06f9342ec87e923';

const IT_ID = '6b303598c06f9342ec87e924';
const CS_ID = '6b303598c06f9342ec87e925';

// Create Information System department if not exists
let isDoc = await Department.findOne({ name: /information system/i });
if (!isDoc) {
  isDoc = await Department.create({ name: 'Information System', code: 'IS', collegeId });
  console.log('✅ Created department: Information System', isDoc._id);
} else {
  console.log('ℹ️  Information System dept already exists:', isDoc._id);
}
const IS_ID = isDoc._id;

const teachers = [
  // Information Technology
  { name: 'Ali M',          email: 'ali.m@wru.edu.et',         departmentId: IT_ID },
  { name: 'Kheyru Amza',    email: 'kheyru.amza@wru.edu.et',   departmentId: IT_ID },
  { name: 'Muhammed Kemal', email: 'muhammed.kemal@wru.edu.et', departmentId: IT_ID },
  { name: 'Akmel A',        email: 'akmel.a@wru.edu.et',        departmentId: IT_ID },
  { name: 'Jemila Delsebo', email: 'jemila.delsebo@wru.edu.et', departmentId: IT_ID },
  // Computer Science
  { name: 'Yonatal',        email: 'yonatal@wru.edu.et',        departmentId: CS_ID },
  { name: 'Seyfedin',       email: 'seyfedin@wru.edu.et',       departmentId: CS_ID },
  { name: 'Temesgen',       email: 'temesgen@wru.edu.et',       departmentId: CS_ID },
  // Information System
  { name: 'Solomon',        email: 'solomon@wru.edu.et',        departmentId: IS_ID },
  { name: 'Negash K',       email: 'negash.k@wru.edu.et',       departmentId: IS_ID },
  { name: 'Abdellah',       email: 'abdellah@wru.edu.et',       departmentId: IS_ID },
];

let created = 0, skipped = 0;
for (const t of teachers) {
  const exists = await User.exists({ email: t.email });
  if (exists) {
    console.log(`⏭️  Skipped (exists): ${t.name}`);
    skipped++;
    continue;
  }
  await User.create({
    name: t.name,
    email: t.email,
    role: 'TEACHER',
    departmentId: t.departmentId,
    collegeId,
    passwordHash: hash,
    mustChangePassword: false,
    status: 'ACTIVE',
  });
  console.log(`✅ Created: ${t.name} <${t.email}>`);
  created++;
}

console.log(`\nDone — ${created} created, ${skipped} skipped.`);
await mongoose.disconnect();
