// Creates backend/.env with random secrets the first time.
import fs from 'node:fs';
import crypto from 'node:crypto';

if (!fs.existsSync('backend/.env')) {
  const random = () => crypto.randomBytes(32).toString('hex');
  const text = fs.readFileSync('backend/.env.example', 'utf8')
    .replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${random()}`)
    .replace(/^BACKUP_KEY=.*$/m, `BACKUP_KEY=${random()}`)
    .replace(/^CLIENT_ORIGIN=.*$/m, 'CLIENT_ORIGIN=http://localhost:4000');
  fs.writeFileSync('backend/.env', text);
  console.log('Created backend/.env');
}
