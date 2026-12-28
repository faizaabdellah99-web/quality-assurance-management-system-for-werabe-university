import { test } from '@jest/globals';
import assert from 'node:assert/strict';
import net from 'node:net';
import { totp, verifyTotp, encryptFile, decryptFile, scanForMalware } from '../src/lib/security.js';

test('TOTP matches the RFC 6238 test vector', () => {
  const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ'; // "12345678901234567890"
  assert.equal(totp(secret, 59000, 8), '94287082');
  assert.equal(totp(secret, 1111111109000, 8), '07081804');
  assert.ok(verifyTotp(secret, totp(secret)));
  assert.ok(!verifyTotp(secret, 'abc'));
});

test('stored files are encrypted and tampering is detected', () => {
  const data = Buffer.from('%PDF secret');
  const enc = encryptFile(data, 'key');
  assert.ok(!enc.includes('secret'));
  assert.deepEqual(decryptFile(enc, 'key'), data);
  enc[enc.length - 1] ^= 1;
  assert.throws(() => decryptFile(enc, 'key'));
});

const fakeClam = async (answer, run) => {
  const server = net.createServer((s) => s.on('data', (d) => { if (d.subarray(-4).equals(Buffer.alloc(4))) s.end(answer); }));
  await new Promise((r) => server.listen(0, r));
  try { await run({ host: '127.0.0.1', port: server.address().port }); } finally { server.close(); }
};
test('malware scan accepts clean files and rejects infected ones (stand-in scanner)', async () => {
  await fakeClam('stream: OK\0', async (at) => assert.equal(await scanForMalware(Buffer.from('a'), at), true));
  await fakeClam('stream: Eicar FOUND\0', async (at) => assert.rejects(scanForMalware(Buffer.from('a'), at), /rejected/));
});
