import { it } from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost as manage } from '../../functions/api/audit/task-links.js';
import { onRequestPost as submit } from '../../functions/api/audit/submit.js';
import { onRequestGet as inbox } from '../../functions/api/audit/batches.js';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
function createSqliteD1() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(readFileSync(new URL('../../migrations/0001_init_audit_bridge.sql',import.meta.url),'utf8'));
  return {
    prepare(sql) {
      const stmt = sqlite.prepare(sql);
      const bound = (...p) => ({
        first: async () => stmt.get(...p),
        all: async () => ({results:stmt.all(...p)}),
        run: async () => stmt.run(...p)
      });
      return {...bound(),bind:bound};
    },
    async batch(stmts) {
      sqlite.exec('BEGIN');
      try { const results=[]; for (const s of stmts) results.push(await s.run()); sqlite.exec('COMMIT'); return results; }
      catch(e){sqlite.exec('ROLLBACK');throw e;}
    },
  };
}
it('keeps repeated authorized use working, and rejects admin access and revoked or replaced keys', async () => {
 const key = 'local-fixture-admin-password-strong';
 const env = { AUDIT_DB: createSqliteD1(), ADMIN_PASS: key, IP_HASH_SALT: 'fixture' };
 const op=(action,token=key)=>manage({env,request:new Request('https://e.invalid/api/audit/task-links',{method:'POST',headers:{Authorization:'Bearer '+token},body:JSON.stringify({action})})});
 const send=(token,title,project='etalase-bima')=>submit({env,request:new Request('https://e.invalid/api/audit/submit',{method:'POST',headers:{'X-Audit-Task-Invite':token},body:JSON.stringify({project,audit_round:1,findings:[{title,category:'ui',severity:'P3',location:'x',expected:'A',actual:'B',evidence:'Fixture only'}]})})});
 assert.equal((await send('p1.'+'2'.repeat(64),'Fixture')).status,401);
 assert.equal((await op('status')).status,200);
 const first = await op('create');
 assert.equal(first.status,201);
 const token = (await first.json()).token;
 assert.match(token,/^p1\.[a-f0-9]{64}$/);
 assert.equal((await op('create',token)).status,401);
 assert.equal((await inbox({env,request:new Request('https://e.invalid/api/audit/batches',{headers:{Authorization:'Bearer '+token}})})).status,401);
 assert.equal((await send(token,'Different project','another')).status,400);
 const sent = await send(token,'First fixture');
 assert.equal(sent.status,201);
 const replay = await send(token,'First fixture');
 assert.equal(replay.status,409);
 assert.equal((await replay.json()).receipt_id,(await sent.json()).receipt_id);
 assert.equal((await send(token,'Second fixture')).status,201);
 const second = (await (await op('create')).json()).token;
 assert.notEqual(second,token);
 assert.equal((await send(token,'Replaced fixture')).status,401);
 assert.equal((await send(second,'After rotation')).status,201);
 assert.equal((await op('revoke')).status,200);
 assert.equal((await send(second,'After revoke')).status,401);
 assert.deepEqual(await (await op('status')).json(),{active:false});
});
