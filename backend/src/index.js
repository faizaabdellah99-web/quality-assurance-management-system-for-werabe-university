import mongoose from 'mongoose';
import config from './config.js';
import app from './app.js';
import { startJobs } from './jobs.js';

mongoose.set('sanitizeFilter', false);
await mongoose.connect(config.mongoUri);
await Promise.all(Object.values(mongoose.models).map((m) => m.init())); // build indexes
app.listen(config.port, () => console.log(`QAMS API on http://localhost:${config.port}`));
startJobs();
