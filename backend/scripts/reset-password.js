// Resets a user's password directly in the database (bypasses validation).
// Usage: node scripts/reset-password.js <email> <newpassword>
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import config from '../src/config.js';
import { User } from '../src/models.js';

const email = process.argv[2];
const newPassword = process.argv[3];

if (!email || !newPassword) {
  console.error('Usage: node scripts/reset-password.js <email> <newpassword>');
  process.exit(1);
}

await mongoose.connect(config.mongoUri);

const hash = await bcrypt.hash(newPassword, 12);
const result = await User.updateOne(
  { email: email.trim().toLowerCase() },
  { $set: { passwordHash: hash, mustChangePassword: false, failedAttempts: 0, lockedUntil: null, status: 'ACTIVE' } }
);

if (result.modifiedCount === 0) {
  console.error(`No user found with email: ${email}`);
} else {
  console.log(`✅ Password reset successfully for: ${email}`);
  console.log(`   New password: ${newPassword}`);
}

await mongoose.disconnect();
