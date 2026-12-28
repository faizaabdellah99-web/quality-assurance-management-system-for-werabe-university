// Encrypted (AES-256-GCM), compressed backup of every collection including GridFS files.
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import mongoose from 'mongoose';
import config from '../config.js';
import { fail } from './rules.js';

const { EJSON } = mongoose.mongo.BSON;
const keyFrom = (salt) => {
  if (!config.backupKey) fail(400, 'NO_BACKUP_KEY', 'Set BACKUP_KEY in the server configuration');
  return crypto.scryptSync(config.backupKey, salt, 32);
};

export async function listBackups() {
  const names = await fs.readdir(config.backupDir).catch(() => []);
  const files = await Promise.all(names.filter((n) => n.endsWith('.qbk')).map(async (name) => {
    const s = await fs.stat(path.join(config.backupDir, name));
    return { name, size: s.size, createdAt: s.mtime };
  }));
  return files.sort((a, b) => b.createdAt - a.createdAt);
}

// Suitable for the project's scale: the dump is built in memory, one JSON line per document.
export async function runBackup() {
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', keyFrom(salt), iv);
  const gzip = zlib.createGzip();
  const chunks = [];
  const done = new Promise((resolve, reject) => {
    cipher.on('data', (c) => chunks.push(c)).on('end', resolve).on('error', reject);
    gzip.on('error', reject);
  });
  gzip.pipe(cipher);
  const db = mongoose.connection.db;
  for (const { name } of await db.listCollections({ type: 'collection' }).toArray()) {
    if (name.startsWith('system.')) continue;
    for await (const d of db.collection(name).find()) {
      if (!gzip.write(`${EJSON.stringify({ c: name, d }, { relaxed: false })}\n`)) await new Promise((res) => gzip.once('drain', res));
    }
  }
  gzip.end();
  await done;
  await fs.mkdir(config.backupDir, { recursive: true });
  const name = `qams-${new Date().toISOString().replace(/[:.]/g, '-')}.qbk`;
  await fs.writeFile(path.join(config.backupDir, name), Buffer.concat([salt, iv, cipher.getAuthTag(), ...chunks]), { mode: 0o600 });
  const limit = Date.now() - config.retentionDays * 864e5;
  for (const f of await listBackups()) if (f.createdAt < limit) await fs.unlink(path.join(config.backupDir, f.name));
  return name;
}

export async function restoreBackup(file) {
  const raw = await fs.readFile(file);
  const decipher = crypto.createDecipheriv('aes-256-gcm', keyFrom(raw.subarray(0, 16)), raw.subarray(16, 28));
  decipher.setAuthTag(raw.subarray(28, 44));
  const lines = zlib.gunzipSync(Buffer.concat([decipher.update(raw.subarray(44)), decipher.final()])).toString('utf8').split('\n').filter(Boolean);
  const groups = new Map();
  for (const line of lines) {
    const { c, d } = EJSON.parse(line, { relaxed: false });
    if (!groups.has(c)) groups.set(c, []);
    groups.get(c).push(d);
  }
  const db = mongoose.connection.db;
  for (const [name, docs] of groups) {
    await db.collection(name).deleteMany({});
    for (let i = 0; i < docs.length; i += 500) await db.collection(name).insertMany(docs.slice(i, i + 500));
  }
  return lines.length;
}
