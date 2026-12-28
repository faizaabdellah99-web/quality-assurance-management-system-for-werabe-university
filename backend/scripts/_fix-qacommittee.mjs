import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import config from '../src/config.js';
import { User, Department } from '../src/models.js';

await mongoose.connect(config.mongoUri);

// 1. Remove Dawit from QA_COMMITTEE → TEACHER
const dawit = await User.findOne({ name: /dawit/i });
if (dawit) {
  await User.updateOne({ _id: dawit._id }, { $set: { role: 'TEACHER' } });
  console.log(`✅ ${dawit.name} role changed to TEACHER`);
} else {
  console.log('⚠️  Dawit not found');
}

// 2. Create Firdews as QA_COMMITTEE
const existing = await User.findOne({ name: /firdews/i });
if (existing) {
  await User.updateOne({ _id: existing._id }, { $set: { role: 'QA_COMMITTEE' } });
  console.log(`🔄 ${existing.name} updated to QA_COMMITTEE`);
} else {
  const anyDept = await Department.findOne();
  const collegeId = anyDept?.collegeId;
  const hash = await bcrypt.hash('abc123456', 12);
  await User.create({
    name: 'Firdews',
    email: 'firdews@wru.edu.et',
    role: 'QA_COMMITTEE',
    collegeId,
    passwordHash: hash,
    mustChangePassword: false,
    status: 'ACTIVE',
  });
  console.log(`✅ Created QA Committee: Firdews <firdews@wru.edu.et>`);
}

await mongoose.disconnect();
