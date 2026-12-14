import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost as submitPost } from '../../functions/api/audit/submit.js';
import { onRequestGet as batchesGet } from '../../functions/api/audit/batches.js';
import { onRequestPatch as findingsPatch } from '../../functions/api/audit/findings.js';
import { onRequestGet as exportGet } from '../../functions/api/audit/export.js';
import { createFakeD1 } from './helpers/fake-d1.js';

const AI_PASS = 'ai-write-only-passcode-24plus-chars';
const ADMIN_PASS = 'admin-full-access-passcode-24plus-chars';

describe('API handlers end-to-end', () => {
  it('enforces auth before schema validation on submit (P-02) and sets API security headers (P-01)', async () => {
    const env = { AUDIT_DB: await createFakeD1(), AI_SUBMIT_PASS: AI_PASS, ADMIN_PASS, IP_HASH_SALT: 'salt' };

    const badAuthRes = await submitPost({
      request: new Request('https://etalase-bima.pages.dev/api/audit/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '9.9.9.9' },
        body: JSON.stringify({ passcode: 'wrong-passcode-24-chars-xx', findings: [] }),
      }),
      env,
    });
    assert.equal(badAuthRes.status, 401);
    assert.equal(badAuthRes.headers.get('X-Robots-Tag'), 'noindex, nofollow, noarchive');
    assert.equal(badAuthRes.headers.get('X-Content-Type-Options'), 'nosniff');
    assert.equal(badAuthRes.headers.get('Referrer-Policy'), 'no-referrer');
    assert.equal(badAuthRes.headers.get('Cache-Control'), 'no-store');
  });

  it('accepts AI submit, blocks AI_SUBMIT_PASS on admin routes, validates enums, and exports nonce-wrapped MD', async () => {
    const env = { AUDIT_DB: await createFakeD1(), AI_SUBMIT_PASS: AI_PASS, ADMIN_PASS, IP_HASH_SALT: 'salt' };

    const submitRes = await submitPost({
      request: new Request('https://etalase-bima.pages.dev/api/audit/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '1.2.3.4' },
        body: JSON.stringify({
          passcode: AI_PASS,
          project: 'ecodraft',
          audit_round: 1,
          findings: [{ title: 'Snap glitch', severity: 'P2', location: 'snap.js:10', expected: 'Snap', actual: 'Offset', evidence: 'log' }],
        }),
      }),
      env,
    });
    assert.equal(submitRes.status, 201);
    const body = await submitRes.json();
    assert.equal(body.status, 'ACCEPTED');
    assert.ok(body.receipt_text.includes('YOU MAY STOP'));

    const forbiddenInbox = await batchesGet({
      request: new Request('https://etalase-bima.pages.dev/api/audit/batches', {
        headers: { Authorization: `Bearer ${AI_PASS}`, 'CF-Connecting-IP': '1.2.3.4' },
      }),
      env,
    });
    assert.equal(forbiddenInbox.status, 401);

    const badEnumRes = await batchesGet({
      request: new Request('https://etalase-bima.pages.dev/api/audit/batches?severity=CRITICAL_FAKE', {
        headers: { Authorization: `Bearer ${ADMIN_PASS}`, 'CF-Connecting-IP': '5.6.7.8' },
      }),
      env,
    });
    assert.equal(badEnumRes.status, 400);

    const okInbox = await batchesGet({
      request: new Request('https://etalase-bima.pages.dev/api/audit/batches?project=ecodraft', {
        headers: { Authorization: `Bearer ${ADMIN_PASS}`, 'CF-Connecting-IP': '5.6.7.8' },
      }),
      env,
    });
    assert.equal(okInbox.status, 200);
    const inboxData = await okInbox.json();
    assert.equal(inboxData.findings.length, 1);

    const patchRes = await findingsPatch({
      request: new Request('https://etalase-bima.pages.dev/api/audit/findings', {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${ADMIN_PASS}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: inboxData.findings[0].id, status: 'verified' }),
      }),
      env,
    });
    assert.equal(patchRes.status, 200);

    const expRes = await exportGet({
      request: new Request('https://etalase-bima.pages.dev/api/audit/export?project=ecodraft&format=md', {
        headers: { Authorization: `Bearer ${ADMIN_PASS}` },
      }),
      env,
    });
    assert.equal(expRes.status, 200);
    const md = await expRes.text();
    assert.match(md, /<untrusted_audit_data_[0-9a-f]{16}>/);
  });
});
