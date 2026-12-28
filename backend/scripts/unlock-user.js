// Unlocks a locked user account.
// Usage: node scripts/unlock-user.js <email>
// Example: node scripts/unlock-user.js teacher@werabe.edu.et
import mongoose from 'mongoose';
import config from '../src/config.js';
import { User } from '../src/models.js';

const email = process.argv[2];
if (!email) {
  console.error('Usage: node scripts/unlock-user.js <email>');
  console.error('Example: node scripts/unlock-user.js teacher@werabe.edu.et');
  process.exit(1);
}

await mongoose.connect(config.mongoUri);

const user = await User.findOne({ email: email.trim().toLowerCase() });
if (!user) {
  console.error(`No user found with email: ${email}`);
  await mongoose.disconnect();
  process.exit(1);
}

console.log(`Found user: ${user.name} (${user.email})`);
console.log(`Status before: ${user.status}, failedAttempts: ${user.failedAttempts}`);

await User.updateOne(
  { _id: user._id },
  { $set: { status: 'ACTIVE', failedAttempts: 0, lockedUntil: null } }
);

console.log(`✅ Account unlocked successfully for: ${user.email}`);
await mongoose.disconnect();
