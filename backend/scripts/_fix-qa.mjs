import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import config from '../src/config.js';
import { User, Department } from '../src/models.js';

await mongoose.connect(config.mongoUri);

// 1. Remove Fatuma and Yonasn from QA_DIRECTORATE → TEACHER
for (const pattern of [/fatuma/i, /yonas/i]) {
  const u = await User.findOne({ name: pattern });
  if (u) {
    await User.updateOne({ _id: u._id }, { $set: { role: 'TEACHER' } });
    console.log(`✅ ${u.name} role changed to TEACHER`);
  } else {
    console.log(`⚠️  User matching ${pattern} not found`);
  }
}

// 2. Create Solomon as QA_DIRECTORATE
const existing = await User.findOne({ name: /^solomon$/i, role: 'QA_DIRECTORATE' });
if (existing) {
  console.log('ℹ️  Solomon already exists as QA_DIRECTORATE');
} else {
  const anyDept = await Department.findOne();
  const collegeId = anyDept?.collegeId;
  const hash = await bcrypt.hash('abc123456', 12);
  await User.create({
    name: 'Solomon',
    email: 'solomon.qa@wru.edu.et',
    role: 'QA_DIRECTORATE',
    qaLevel: 'DIRECTOR',
    collegeId,
    passwordHash: hash,
    mustChangePassword: false,
    status: 'ACTIVE',
  });
  console.log(`✅ Created QA Director: Solomon <solomon.qa@wru.edu.et>`);
}

await mongoose.disconnect();
