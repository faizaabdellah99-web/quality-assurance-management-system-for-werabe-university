// TOTP (RFC 6238), ClamAV scanning and encryption of stored files. Node built-ins only.
import crypto from 'node:crypto';
import net from 'node:net';
import { fail } from './rules.js';

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const newSecret = () => Array.from(crypto.randomBytes(32), (b) => B32[b % 32]).join('');
const decode = (secret) => {
  const bits = [...secret].map((c) => B32.indexOf(c).toString(2).padStart(5, '0')).join('');
  return Buffer.from((bits.match(/.{8}/g) || []).map((b) => parseInt(b, 2)));
};
export function totp(secret, time = Date.now(), digits = 6) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(time / 30000)));
  const mac = crypto.createHmac('sha1', decode(secret)).update(counter).digest();
  const offset = mac[mac.length - 1] & 15;
  return String((mac.readUInt32BE(offset) & 0x7fffffff) % 10 ** digits).padStart(digits, '0');
}
export const verifyTotp = (secret, code, time = Date.now()) => [-30000, 0, 30000].some((d) => totp(secret, time + d) === String(code || '').trim());

/** Streams a buffer to clamd (INSTREAM). A configured but unreachable scanner refuses the upload. */
export function scanForMalware(buffer, { host, port }) {
  return new Promise((resolve, reject) => {
    const socket = net.connect({ host, port });
    let reply = '';
    const refuse = (status, code, message) => { socket.destroy(); try { fail(status, code, message); } catch (e) { reject(e); } };
    socket.setTimeout(30000, () => refuse(503, 'SCAN_UNAVAILABLE', 'The malware scanner did not answer'));
    socket.on('error', () => refuse(503, 'SCAN_UNAVAILABLE', 'The malware scanner is not reachable'));
    socket.on('connect', () => {
      socket.write('zINSTREAM\0');
      const size = Buffer.alloc(4);
      size.writeUInt32BE(buffer.length);
      socket.write(size);
      socket.write(buffer);
      socket.write(Buffer.alloc(4));
    });
    socket.on('data', (d) => { reply += d; });
    socket.on('end', () => {
      if (/stream: OK/.test(reply)) return resolve(true);
      if (/FOUND/.test(reply)) return refuse(422, 'MALWARE', 'The file was rejected by the malware scanner');
      return refuse(503, 'SCAN_UNAVAILABLE', 'The malware scan failed');
    });
  });
}

const MAGIC = Buffer.from('QENC1');
const keyOf = (secret) => crypto.scryptSync(secret, 'qams-files', 32);
export function encryptFile(buffer, secret) {
  if (!secret) return buffer;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', keyOf(secret), iv);
  const body = Buffer.concat([cipher.update(buffer), cipher.final()]);
  return Buffer.concat([MAGIC, iv, cipher.getAuthTag(), body]);
}
export function decryptFile(buffer, secret) {
  if (!buffer.subarray(0, 5).equals(MAGIC)) return buffer;
  const decipher = crypto.createDecipheriv('aes-256-gcm', keyOf(secret), buffer.subarray(5, 17));
  decipher.setAuthTag(buffer.subarray(17, 33));
  return Buffer.concat([decipher.update(buffer.subarray(33)), decipher.final()]);
}
