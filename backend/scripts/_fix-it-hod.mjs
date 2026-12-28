import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import config from '../src/config.js';
import { User, Department } from '../src/models.js';

await mongoose.connect(config.mongoUri);

const IT = await Department.findOne({ name: /information technology/i });

// 1. Demote Ziyad Ahmed (current IT HoD) → TEACHER
const ziyad = await User.findOne({ name: /ziyad/i });
if (ziyad) {
  await User.updateOne({ _id: ziyad._id }, { $set: { role: 'TEACHER' } });
  console.log(`✅ ${ziyad.name} changed to TEACHER`);
}

// 2. Create Zebib Siraj as IT HoD
const existing = await User.findOne({ name: /zebib siraj/i });
if (existing) {
  await User.updateOne({ _id: existing._id }, { $set: { role: 'HOD', departmentId: IT._id, collegeId: IT.collegeId } });
  console.log(`🔄 ${existing.name} updated to HoD (IT)`);
} else {
  const hash = await bcrypt.hash('abc123456', 12);
  await User.create({
    name: 'Zebib Siraj',
    email: 'zebib.siraj@wru.edu.et',
    role: 'HOD',
    departmentId: IT._id,
    collegeId: IT.collegeId,
    passwordHash: hash,
    mustChangePassword: false,
    status: 'ACTIVE',
  });
  console.log(`✅ Created HoD (IT): Zebib Siraj <zebib.siraj@wru.edu.et>`);
}

await mongoose.disconnect();
