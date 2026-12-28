import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import config from '../src/config.js';
import { User, Department } from '../src/models.js';

await mongoose.connect(config.mongoUri);

// 1. Remove Sara Tesfayen from DEAN role → TEACHER
const sara = await User.findOne({ name: /sara tesfay/i });
if (sara) {
  await User.updateOne({ _id: sara._id }, { $set: { role: 'TEACHER' } });
  console.log(`✅ Sara Tesfayen role changed to TEACHER`);
} else {
  console.log('⚠️  Sara Tesfayen not found');
}

// 2. Find existing college (from any department)
const anyDept = await Department.findOne();
const collegeId = anyDept?.collegeId;

// 3. Create Ali as DEAN
const existing = await User.findOne({ name: /^ali$/i, role: 'DEAN' });
if (existing) {
  console.log('ℹ️  Ali already exists as DEAN');
} else {
  const hash = await bcrypt.hash('abc123456', 12);
  await User.create({
    name: 'Ali',
    email: 'ali.dean@wru.edu.et',
    role: 'DEAN',
    collegeId,
    passwordHash: hash,
    mustChangePassword: false,
    status: 'ACTIVE',
  });
  console.log(`✅ Created Dean: Ali <ali.dean@wru.edu.et>`);
}

await mongoose.disconnect();
