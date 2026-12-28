// Creates the first System Administrator on a real (non-demo) database.
// ADMIN_EMAIL=you@werabe.edu.et ADMIN_NAME="Your Name" ADMIN_PASSWORD='Temp#2026' npm run create-admin
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import config from '../src/config.js';
import { User } from '../src/models.js';
import { checkPassword } from '../src/lib/rules.js';

const { ADMIN_EMAIL: email, ADMIN_NAME: name, ADMIN_PASSWORD: password } = process.env;
if (!email || !name || !password) throw new Error('Set ADMIN_EMAIL, ADMIN_NAME and ADMIN_PASSWORD');
checkPassword(password);
await mongoose.connect(config.mongoUri);
if (await User.exists({ role: 'SYSTEM_ADMIN' })) console.log('A System Administrator already exists; nothing changed.');
else {
  await User.create({ name, email, role: 'SYSTEM_ADMIN', passwordHash: await bcrypt.hash(password, 12), mustChangePassword: true });
  console.log('Administrator created. The password must be changed at first sign-in.');
}
await mongoose.disconnect();
