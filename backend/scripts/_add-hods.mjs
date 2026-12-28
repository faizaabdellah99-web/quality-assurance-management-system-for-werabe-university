import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import config from '../src/config.js';
import { User, Department } from '../src/models.js';

await mongoose.connect(config.mongoUri);

const hash = await bcrypt.hash('abc123456', 12);

const IT = await Department.findOne({ name: /information technology/i });
const IS = await Department.findOne({ name: /information system/i });
const CS = await Department.findOne({ name: /computer science/i });

const hods = [
  { name: 'Ziyad Ahmed', email: 'ziyad.ahmed@wru.edu.et', departmentId: IT._id, collegeId: IT.collegeId },
  { name: 'Zebib',       email: 'zebib@wru.edu.et',        departmentId: IS._id, collegeId: IS.collegeId },
  { name: 'Kheyru',      email: 'kheyru.hod@wru.edu.et',   departmentId: CS._id, collegeId: CS.collegeId },
];

for (const h of hods) {
  const exists = await User.findOne({ email: h.email });
  if (exists) {
    // update role if already exists as teacher
    await User.updateOne({ email: h.email }, { $set: { role: 'HOD', departmentId: h.departmentId, collegeId: h.collegeId } });
    console.log(`🔄 Updated to HoD: ${h.name}`);
  } else {
    await User.create({ ...h, role: 'HOD', passwordHash: hash, mustChangePassword: false, status: 'ACTIVE' });
    console.log(`✅ Created HoD: ${h.name} <${h.email}>`);
  }
}

console.log('\nDone.');
await mongoose.disconnect();
