import crypto from 'node:crypto';
import mongoose from 'mongoose';
import nodemailer from 'nodemailer';
import config from '../config.js';
import { AuditLog, Notification, User, EvidenceFile } from '../models.js';
import { checkFile, fail } from './rules.js';
import { scanForMalware, encryptFile, decryptFile } from './security.js';

const hashOf = (e) => crypto.createHash('sha256').update(JSON.stringify(
  [e.seq, String(e.userId || ''), e.actor, e.action, e.targetType, e.targetId, e.details, new Date(e.time).toISOString(), e.previousHash])).digest('hex');

// Entries are written one at a time so the hash chain stays linear (single API process).
let chain = Promise.resolve();
export function audit(user, action, targetType = '', targetId = '', details = '') {
  const write = async () => {
    const last = await AuditLog.findOne().sort({ seq: -1 }).lean();
    const entry = {
      seq: (last?.seq || 0) + 1, userId: user?._id, actor: user?.email || 'system', action, targetType,
      targetId: String(targetId || ''), details, time: new Date(), previousHash: last?.hash || '0'.repeat(64),
    };
    entry.hash = hashOf(entry);
    await AuditLog.create(entry);
  };
  const run = chain.then(write);
  chain = run.catch((err) => console.error('audit failed', err));
  return run;
}

export async function verifyAuditChain() {
  let previous = '0'.repeat(64);
  let count = 0;
  for await (const e of AuditLog.find().sort({ seq: 1 }).lean().cursor()) {
    count += 1;
    if (e.seq !== count || e.previousHash !== previous || e.hash !== hashOf(e)) return { valid: false, brokenAt: e.seq };
    previous = e.hash;
  }
  return { valid: true, count };
}

const mailer = config.smtpUrl ? nodemailer.createTransport(config.smtpUrl) : null;

/** In-app and optional e-mail, respecting each user's preferences. Never breaks the main request. */
export async function notify(userIds, category, message, link = '') {
  try {
    const ids = [...new Set([userIds].flat().filter(Boolean).map(String))];
    const users = await User.find({ _id: { $in: ids }, status: { $ne: 'DEACTIVATED' } });
    for (const u of users) {
      const pref = u.preferences?.[category];
      if (pref?.inApp !== false) await Notification.create({ userId: u._id, category, message, link });
      if (pref?.email && mailer) mailer.sendMail({ from: config.mailFrom, to: u.email, subject: 'QAMS notification', text: message }).catch((e) => console.error(e.message));
    }
  } catch (err) { console.error('notify failed', err); }
}

export const bucket = () => new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'files' });

export async function storeFile(user, file, ownerType, ownerId) {
  if (!file) fail(400, 'NO_FILE', 'Choose a file to upload');
  const name = Buffer.from(file.originalname, 'latin1').toString('utf8').slice(-200);
  const mimeType = checkFile(name, file.buffer);
  const checksum = crypto.createHash('sha256').update(file.buffer).digest('hex');
  if (await EvidenceFile.exists({ ownerType, ownerId, checksum })) fail(409, 'DUPLICATE_FILE', 'This file is already attached');
  if (config.clamHost) await scanForMalware(file.buffer, { host: config.clamHost, port: config.clamPort });
  const stream = bucket().openUploadStream(crypto.randomUUID());
  await new Promise((resolve, reject) => stream.once('finish', resolve).once('error', reject).end(encryptFile(file.buffer, config.fileKey)));
  const saved = await EvidenceFile.create({ fileId: stream.id, name, mimeType, size: file.size, checksum, ownerType, ownerId, uploadedBy: user._id });
  await audit(user, 'FILE_UPLOAD', ownerType, ownerId, name);
  return saved;
}

export async function readFile(fileId) {
  const chunks = [];
  for await (const c of bucket().openDownloadStream(fileId)) chunks.push(c);
  return decryptFile(Buffer.concat(chunks), config.fileKey);
}

export const mailEnabled = () => Boolean(mailer);
export const sendMail = (to, subject, text) => mailer?.sendMail({ from: config.mailFrom, to, subject, text });

/** Transaction when MongoDB runs as a replica set; plain writes otherwise. */
export async function atomically(work) {
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  if (!hello.setName && hello.msg !== 'isdbgrid') return work(null);
  const session = await mongoose.startSession();
  try { return await session.withTransaction(() => work(session)); } finally { await session.endSession(); }
}
