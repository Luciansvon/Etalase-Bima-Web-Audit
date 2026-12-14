import { jsonResponse, methodNotAllowed } from './_lib/http.js';
import { extractBearerToken, verifyPasscode, hashClientIp, isRateLimited, recordAuthFailure, clearAuthFailures, readBoundedText } from './_lib/security.js';
import { ensureLinkTable, replaceLink } from './_lib/reusable-key.js';

export async function onRequestPost({ request, env }) {
  const db = env?.AUDIT_DB;
  if (!db) return jsonResponse({ error: 'AUDIT_DB not configured' },500);
  const ip = await hashClientIp(request, env.IP_HASH_SALT || '');
  const blocked = await isRateLimited(db, ip, 'admin');
  if (blocked.blocked) return jsonResponse({ error: 'Too many attempts' },429,{'Retry-After':String(blocked.retryAfterSec)});
  if (!await verifyPasscode(extractBearerToken(request),[env.ADMIN_PASS])) {
    const fail = await recordAuthFailure(db,ip,'admin');
    return jsonResponse({ error: 'Admin authentication required' },fail.blocked ? 429 : 401);
  }
  await clearAuthFailures(db,ip,'admin');
  const read = await readBoundedText(request,1024);
  if (!read.ok) return jsonResponse({ error: read.error },read.status);
  let op;
  try { op = JSON.parse(read.text)?.action; } catch { return jsonResponse({ error: 'Invalid JSON' },400); }
  if (!['status','create','revoke'].includes(op)) return jsonResponse({ error: 'Invalid action' },400);
  await ensureLinkTable(db);
  if (op === 'status') return jsonResponse({ active: Boolean(await db.prepare('SELECT slot FROM audit_task_access WHERE slot=1').first()) },200);
  if (op === 'revoke') {
    await db.prepare('DELETE FROM audit_task_access WHERE slot=1').run();
    return jsonResponse({active:false},200);
  }
  return jsonResponse({active:true,token:await replaceLink(db)},201);
}
export async function onRequest() { return methodNotAllowed(['POST']); }
