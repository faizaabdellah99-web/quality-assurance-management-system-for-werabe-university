// Usage: npm run restore -- backups/<file>.qbk --yes   (replaces the data in MONGO_URI)
import mongoose from 'mongoose';
import config from '../src/config.js';
import { restoreBackup } from '../src/lib/backup.js';
const [file, confirm] = process.argv.slice(2);
if (!file || confirm !== '--yes') { console.error('Usage: npm run restore -- <file.qbk> --yes'); process.exit(1); }
await mongoose.connect(config.mongoUri);
console.log(`Restored ${await restoreBackup(file)} records`);
await mongoose.disconnect();
