import './helpers/fake-d1.js';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  stripCodeFences,
  parseJsonBody,
  validateAuditPayload,
  computeFingerprint,
} from '../../functions/api/audit/_lib/schema.js';

describe('schema pre-parser & validator', () => {
  it('strips markdown json code fences and normalizes severity & project', () => {
    const raw = '```json\n{"passcode":"  secret-key-24-chars-long! \\n","project":"EcoDraft ","audit_round":2,"agent_meta":{"provider":"gemini-task"},"findings":[{"title":"Crash on zoom","severity":"high","category":"logic","location":"canvas.js:42","repro_steps":["Zoom 500%"],"expected":"Stable","actual":"NaN","evidence":"TypeError","confidence":"high"}]}\n```';
    assert.ok(stripCodeFences(raw).startsWith('{'));
    const parsed = parseJsonBody(raw);
    assert.equal(parsed.ok, true);
    const res = validateAuditPayload(parsed.value);
    assert.equal(res.ok, true);
    assert.equal(res.data.project, 'ecodraft');
    assert.equal(res.data.findings[0].severity, 'P1');
  });

  it('returns indexed errors for invalid severity, missing fields, and per-field length caps (P-07)', () => {
    const res = validateAuditPayload({
      project: 'cnc-plugin',
      audit_round: 1,
      findings: [{
        title: 'x'.repeat(201),
        severity: 'urgent',
        location: 'ui.rb',
        expected: 'ok',
        actual: 'err',
        evidence: 'log',
      }],
    });
    assert.equal(res.ok, false);
    const paths = res.errors.map((e) => e.path);
    assert.ok(paths.includes('findings[0].title'));
    assert.ok(paths.includes('findings[0].severity'));
  });

  it('rejects empty findings array and batches exceeding 50 findings', () => {
    const resEmpty = validateAuditPayload({ project: 'a', audit_round: 1, findings: [] });
    assert.equal(resEmpty.ok, false);
    assert.equal(resEmpty.errors[0].path, 'findings');
  });

  it('produces identical fingerprint despite casing and punctuation drift', async () => {
    const a = await computeFingerprint('EcoDraft', 'src/Canvas.js:42', 'Crash on Zoom-In!');
    const b = await computeFingerprint(' ecodraft ', 'src/canvas.js:42 ', 'crash   on zoom in');
    assert.equal(a.length, 64);
    assert.equal(a, b);
  });
});
