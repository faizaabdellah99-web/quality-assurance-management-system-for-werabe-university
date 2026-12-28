import mongoose from 'mongoose';
import config from '../src/config.js';
import { User } from '../src/models.js';

await mongoose.connect(config.mongoUri);

const names = [/sara tesfay/i, /dawit alemu/i, /ahmed kedir/i, /fatuma ali/i];

for (const pattern of names) {
  const u = await User.findOne({ name: pattern });
  if (u) {
    await User.deleteOne({ _id: u._id });
    console.log(`🗑️  Deleted: ${u.name} <${u.email}>`);
  } else {
    console.log(`⚠️  Not found: ${pattern}`);
  }
}

await mongoose.disconnect();
