import { jsonResponse, methodNotAllowed } from './_lib/http.js';
import { extractBearerToken, verifyPasscode, hashClientIp, isRateLimited, recordAuthFailure, clearAuthFailures, readBoundedText } from './_lib/security.js';
import { shaHex } from './_lib/reusable-key.js';
import { PROJECT, REPO, parsePatch, publishGithub, issueText } from './_lib/github-output.js';

export async function onRequestPost({request,env}) {
  const db=env?.AUDIT_DB;
  if(!db) return jsonResponse({error:'AUDIT_DB not configured'},500);
  const ip=await hashClientIp(request,env.IP_HASH_SALT||'');
  const limit=await isRateLimited(db,ip,'admin');
  if(limit.blocked) return jsonResponse({error:'Too many attempts'},429,{'Retry-After':String(limit.retryAfterSec)});
  if(!await verifyPasscode(extractBearerToken(request),[env.ADMIN_PASS])){
    const bad=await recordAuthFailure(db,ip,'admin');
    return jsonResponse({error:'Admin authentication required'},bad.blocked?429:401);
  }
  await clearAuthFailures(db,ip,'admin');
  const read=await readBoundedText(request,1024);
  if(!read.ok) return jsonResponse({error:read.error},read.status);
  let pair;
  try{pair=JSON.parse(read.text);}catch{return jsonResponse({error:'Invalid JSON'},400);}
  const {id,action}=pair||{};
  if(!/^FND-[a-f0-9]{12}$/.test(id||'')||!['preview','publish'].includes(action)) return jsonResponse({error:'Invalid review action'},400);
  const f=await db.prepare('SELECT * FROM audit_findings WHERE id=?').bind(id).first();
  if(!f||f.project!==PROJECT)return jsonResponse({error:'Repository not approved for this finding'},404);
  let patch;
  try{patch=parsePatch(f.suggested_fix);}catch(e){return jsonResponse({error:e.message},400);}
  const kind=patch?'draft_pr':'issue';
  const titleBody=issueText(f,!patch);
  const review=await shaHex(JSON.stringify({id,kind,...titleBody,patch}));
  if(action==='preview')return jsonResponse({repo:REPO,kind,...titleBody,patch,review,connected:Boolean(env.ETALASE_GITHUB_TOKEN)},200);
  if(pair.kind!==kind || pair.review!==review) return jsonResponse({error:'Refresh the changed review before publishing'},409);
  if(!env.ETALASE_GITHUB_TOKEN)return jsonResponse({error:'GitHub is not connected. Configure the repository credential first.'},503);
  await db.prepare(`CREATE TABLE IF NOT EXISTS audit_github_outbox (
    finding_id TEXT PRIMARY KEY,
    kind TEXT NOT NULL,
    url TEXT
  )`).run();
  const add=await db.prepare('INSERT OR IGNORE INTO audit_github_outbox(finding_id,kind) VALUES(?,?)').bind(id,kind).run();
  if(!add.meta?.changes){
    const existing=await db.prepare('SELECT kind,url FROM audit_github_outbox WHERE finding_id=?').bind(id).first();
    if(existing?.url)return jsonResponse(existing,200);
    return jsonResponse({error:'Previous attempt is unconfirmed; check GitHub before retry.'},409);
  }
  try{
    const output=await publishGithub(f,env.ETALASE_GITHUB_TOKEN);
    await db.prepare('UPDATE audit_github_outbox SET url=? WHERE finding_id=?').bind(output.url,id).run();
    return jsonResponse(output,201);
  }catch(err){
    return jsonResponse({error:'GitHub not confirmed: '+err.message+' Check the repository before another attempt.'},502);
  }
}
export async function onRequest(){return methodNotAllowed(['POST']);}
