import assert from 'node:assert/strict';

const base = new URL(process.env.AUDIT_SMOKE_BASE || 'http://127.0.0.1:4184');
if (!['localhost', '127.0.0.1'].includes(base.hostname)) throw new Error('Use a local test database only');
const admin = {'Authorization': 'Bearer ' + process.env.ADMIN_PASS};
const json = {'Content-Type': 'application/json'};
const send = (path, options) => fetch(new URL(path, base), options);
for (const path of ['/', '/plugin-versions.json', '/audit-drop/', '/audit-inbox/']) {
  const r = await send(path);
  assert.equal(r.status, 200, path);
  if (path.startsWith('/audit-')) {
    assert.match(r.headers.get('X-Robots-Tag') || '', /noindex/);
    assert.match(r.headers.get('Content-Security-Policy') || '', /script-src 'self'/);
  }
}
assert.equal((await send('/api/audit/batches')).status, 401);
assert.equal((await send('/api/audit/export', {headers: {'Authorization': 'Bearer ' + process.env.AI_SUBMIT_PASS}})).status, 401);
const project = 'smoke-' + Date.now().toString(36);
const fixture = {
  project,
  audit_round: 1,
  findings: [{title: 'Synthetic display check', severity: 'P2', category: 'ui',
    location: 'fixture', expected: 'Visible sample', actual: 'Synthetic sample',
    evidence: 'Fictional QA data', confidence: 'high'}]
};
const submit = await send('/api/audit/submit', {
  method: 'POST', headers: {...json, 'X-Audit-Passcode': process.env.AI_SUBMIT_PASS}, body: JSON.stringify(fixture)
});
assert.equal(submit.status, 201, await submit.clone().text());
assert.match((await submit.json()).receipt_id, /^AUD-/);
const inbox = await send('/api/audit/batches?project=' + project, {headers: admin});
assert.equal(inbox.status, 200);
const {findings} = await inbox.json();
assert.equal(findings.length, 1);
assert.equal(findings[0].title, fixture.findings[0].title);
const patch = await send('/api/audit/findings', {
  method: 'PATCH', headers: {...json, ...admin}, body: JSON.stringify({id: findings[0].id, status: 'verified'})
});
assert.equal(patch.status, 200);
const exp = await send('/api/audit/export?format=json&project=' + project, {headers: admin});
assert.equal(exp.status, 200);
assert.equal((await exp.json()).findings[0].status, 'verified');
console.log('PASS: homepage, catalog, headers, both audit pages, separated credentials, receipt, inbox, triage, export.');
