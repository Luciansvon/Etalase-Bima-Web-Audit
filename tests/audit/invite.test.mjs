import { it } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { onRequestPost as submit } from '../../functions/api/audit/submit.js';
import { onRequestGet as inbox } from '../../functions/api/audit/batches.js';
import { createFakeD1 } from './helpers/fake-d1.js';

it('accepts a single defensive report via invite, rejects wrong project and admin access', async () => {
  const env = { AUDIT_DB: await createFakeD1(), IP_HASH_SALT: 'fixture', AI_SUBMIT_PASS_PREV: 'fixture-secondary-token-not-production' };
  const nonce = '338ac52d615deee020e14ef403e37fa0';
  const now = Math.floor(Date.now() / 1000);
  const issue = e => 'v1.'+e+'.'+nonce+'.'+createHmac('sha256',env.AI_SUBMIT_PASS_PREV).update('etalase-bima/task-submit/v1:'+e+':'+nonce).digest('hex');
  const token = issue(now+200);
  const payload = {project:'etalase-bima',audit_round:1,findings:[{title:'Fixture',severity:'P3',category:'ui',location:'fixture',expected:'sample',actual:'sample',evidence:'fictional fixture'}]};
  const req = (body, key=token) => submit({ env, request:new Request('https://example.test/api/audit/submit',{method:'POST',headers:{'X-Audit-Task-Invite':key},body:JSON.stringify(body)}) });
  assert.equal((await req({...payload,project:'elsewhere'})).status,400);
  assert.equal((await req(payload,issue(now-1))).status,401);
  assert.equal((await req(payload,token.slice(0,-1)+(token.endsWith('0')?'1':'0'))).status,401);
  assert.equal((await inbox({env,request:new Request('https://example.test/api/audit/batches',{headers:{Authorization:'Bearer '+token}})})).status,401);
  const sent=await req(payload);
  assert.equal(sent.status,201);
  const receipt=(await sent.json()).receipt_id;
  assert.match(receipt,/^AUD-\d{8}-[A-F0-9]{32}$/);
  const repeat=await req(payload);
  assert.equal(repeat.status,409);
  assert.equal((await repeat.json()).receipt_id,receipt);
});
