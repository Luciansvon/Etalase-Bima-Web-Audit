import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_BODY_BYTES,
  readBoundedText,
  verifyPasscode,
  isRateLimited,
  recordAuthFailure,
  clearAuthFailures,
} from '../../functions/api/audit/_lib/security.js';
import { createFakeD1 } from './helpers/fake-d1.js';

describe('security primitives', () => {
  it('aborts chunked stream exceeding 262144 bytes without Content-Length', async () => {
    const big = new ReadableStream({
      start(ctrl) {
        ctrl.enqueue(new Uint8Array(150000).fill(65));
        ctrl.enqueue(new Uint8Array(150000).fill(66));
        ctrl.close();
      },
    });
    const req = new Request('https://example.test/submit', { method: 'POST', body: big, duplex: 'half' });
    const res = await readBoundedText(req, MAX_BODY_BYTES);
    assert.deepEqual(res, { ok: false, status: 413, error: 'Payload exceeds 262144 bytes limit' });
  });

  it('verifies primary and previous passcodes with trim and rejects short secrets', async () => {
    const primary = 'primary-passcode-min-24-chars-aaa';
    const prev = 'previous-passcode-min-24-chars-bbb';
    assert.equal(await verifyPasscode(`  ${primary}\n`, [primary, prev]), true);
    assert.equal(await verifyPasscode(prev, [primary, prev]), true);
    assert.equal(await verifyPasscode('wrong-passcode-min-24-chars-ccc', [primary, prev]), false);
    assert.equal(await verifyPasscode('short', ['short']), false);
  });

  it('isolates submit and admin rate-limit buckets per ip_hash (P-02)', async () => {
    const db = await createFakeD1();
    const t0 = 1_700_000_000;
    for (let i = 0; i < 5; i++) {
      await recordAuthFailure(db, 'iphash-1', 'submit', t0 + i);
    }
    assert.equal((await isRateLimited(db, 'iphash-1', 'submit', t0 + 100)).blocked, true);
    assert.equal((await isRateLimited(db, 'iphash-1', 'admin', t0 + 100)).blocked, false);
    assert.equal((await isRateLimited(db, 'iphash-1', 'submit', t0 + 901)).blocked, false);
    await clearAuthFailures(db, 'iphash-1', 'submit');
    assert.equal((await isRateLimited(db, 'iphash-1', 'submit', t0 + 100)).blocked, false);
  });
});
