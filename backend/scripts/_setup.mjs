import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import config from '../src/config.js';
import { User, Department, College } from '../src/models.js';

await mongoose.connect(config.mongoUri);

// ── 1. Reset all existing users password ──────────────────────────────────────
const hash = await bcrypt.hash('abc123456', 12);
const r = await User.updateMany({}, {
  $set: { passwordHash: hash, mustChangePassword: false, failedAttempts: 0, lockedUntil: null, status: 'ACTIVE' }
});
console.log(`✅ Password reset: ${r.modifiedCount} users → abc123456`);

// ── 2. Show departments ───────────────────────────────────────────────────────
const deps = await Department.find().select('name _id collegeId');
console.log('\nDepartments:');
deps.forEach(d => console.log(`  ${d._id}  ${d.name}`));

await mongoose.disconnect();
