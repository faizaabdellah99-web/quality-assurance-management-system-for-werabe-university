import mongoose from 'mongoose';
import config from '../src/config.js';
import { runBackup } from '../src/lib/backup.js';
await mongoose.connect(config.mongoUri);
console.log('Backup written:', await runBackup());
await mongoose.disconnect();
