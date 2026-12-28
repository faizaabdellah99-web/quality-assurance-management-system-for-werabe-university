import mongoose from 'mongoose';
import config from '../src/config.js';
import { User } from '../src/models.js';

await mongoose.connect(config.mongoUri);

const result = await User.updateOne(
  { name: /ahmed kedir/i },
  { $set: { role: 'TEACHER' } }
);

if (result.modifiedCount > 0) {
  console.log('✅ Ahmed Kedir role changed to TEACHER');
} else {
  console.log('⚠️  User not found or already TEACHER');
}

await mongoose.disconnect();
