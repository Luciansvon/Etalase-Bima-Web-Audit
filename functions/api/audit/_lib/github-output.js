import { shaHex } from './reusable-key.js';

export const REPO = 'Luciansvon/Etalase-Bima-Web-Audit';
export const PROJECT = 'etalase-bima';
export const PATCH_MARKER = 'ETALASE_PATCH_V1';
const allowedPaths = new Set(['src/index.template.html','dist/style-v5.css','dist/rak.css','README.md','AUDIT.md']);
const base = 'https://api.github.com/repos/' + REPO;
const slug = id => String(id || '').toLowerCase();
const decodeUtf8 = value => new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(value.replace(/\s/g,'')), x=>x.charCodeAt(0)));

export function parsePatch(text) {
  if (!String(text || '').startsWith(PATCH_MARKER + '\n')) return null;
  let p;
  try {p=JSON.parse(text.slice(PATCH_MARKER.length+1));} catch {throw Error('Patch JSON is not valid');}
  if (!p || !allowedPaths.has(p.path) || !/^[a-f0-9]{40}$/.test(p.base_sha) ||
      typeof p.before !== 'string' || typeof p.after !== 'string' ||
      !p.before || !p.after || p.before === p.after || [p.before,p.after].some(x => x.length>1400 || /\u0000/.test(x))) {
    throw Error('Patch needs an approved file, its current Git blob SHA, and a small before/after edit');
  }
  if (p.path.endsWith('.html') && /<\s*(script|iframe|object|embed|form|input|base)\b|\bon[a-z]+\s*=|javascript\s*:/i.test(p.after)) throw Error('Executable HTML edits are not supported');
  if (p.path.endsWith('.css') && /@import\b|url\s*\(|expression\s*\(/i.test(p.after)) throw Error('External or executable CSS is not supported');
  return p;
}

export function patchFile(source,patch) {
  const i = source.indexOf(patch.before);
  if (i<0 || source.indexOf(patch.before,i+1)>=0) throw Error('Patch does not identify a unique current source block');
  return source.slice(0,i)+patch.after+source.slice(i+patch.before.length);
}

function safeText(s) {
  return String(s || '').replace(/@/g,'＠').replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g,'');
}
export function issueText(f, includeFix=true) {
  const fields = [
    ['Location',f.location],['Expected',f.expected],['Actual',f.actual],['Evidence',f.evidence],
    ...(includeFix ? [['Suggested fix',f.suggested_fix]] : []),
  ].filter(([,v])=>v);
  const blocks = fields.map(([label,value]) => '### '+label+'\n\n'+safeText(value).slice(0,2000).split('\n').map(line=>'    '+line).join('\n')).join('\n\n');
  return {title:safeText(f.title).replace(/\s+/g,' ').slice(0,140),body:'Audit Inbox finding: '+f.id+'\n\n'+blocks};
}

export async function publishGithub(f, token, webFetch=fetch) {
  if (f.project !== PROJECT || !/^fnd-[a-f0-9]{12}$/.test(slug(f.id))) throw Error('Finding is not configured for this repository');
  const patch = parsePatch(f.suggested_fix);
  const titleAndBody = issueText(f,!patch);
  const ref = await shaHex(JSON.stringify([f.id,patch||titleAndBody]));
  const branch = 'audit-inbox/' + slug(f.id) + '-' + ref.slice(0,12);
  const req=async(method,path,body)=>{
    const res=await webFetch(base+path,{
      method, redirect:'error', signal:AbortSignal.timeout(12000),
      headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','Content-Type':'application/json'},
      ...(body ? {body:JSON.stringify(body)} : {}),
    });
    if(!res.ok) throw new Error('GitHub rejected '+method+' (HTTP '+res.status+')');
    return res.json();
  };
  if (!patch) {
    const out=await req('POST','/issues',titleAndBody);
    return {kind:'issue',url:githubOutputUrl(out.html_url,'issues')};
  }
  const repo=await req('GET','');
  if(repo.full_name?.toLowerCase()!==REPO.toLowerCase() || !/^[a-zA-Z0-9._/-]+$/.test(repo.default_branch||'')) throw Error('Repository identity did not match');
  const defaultBranch=repo.default_branch;
  const anchor=await req('GET','/git/ref/heads/'+encodeURIComponent(defaultBranch));
  if(!/^[a-f0-9]{40}$/.test(anchor.object?.sha)) throw Error('Cannot verify base commit');
  const path=patch.path.split('/').map(encodeURIComponent).join('/');
  const latest=await req('GET','/contents/'+path+'?ref='+anchor.object.sha);
  if(latest.type!=='file' || latest.sha!==patch.base_sha || latest.encoding!=='base64' || latest.size>160000) throw Error('Base file changed; request a fresh patch');
  const updated=patchFile(decodeUtf8(latest.content),patch);
  const parent=await req('GET','/git/commits/'+anchor.object.sha);
  if(!/^[a-f0-9]{40}$/.test(parent.tree?.sha)) throw Error('Cannot verify base tree');
  const tree=await req('POST','/git/trees',{base_tree:parent.tree.sha,tree:[{path:patch.path,mode:'100644',type:'blob',content:updated}]});
  if(!/^[a-f0-9]{40}$/.test(tree.sha)) throw Error('GitHub did not return a tree');
  const commit=await req('POST','/git/commits',{message:'Audit Inbox: '+titleAndBody.title,tree:tree.sha,parents:[anchor.object.sha]});
  if(!/^[a-f0-9]{40}$/.test(commit.sha)) throw Error('GitHub did not return a commit');
  await req('POST','/git/refs',{ref:'refs/heads/'+branch,sha:commit.sha});
  const pr=await req('POST','/pulls',{...titleAndBody,head:branch,base:defaultBranch,draft:true});
  return {kind:'draft_pr',url:githubOutputUrl(pr.html_url,'pull')};
}
function githubOutputUrl(value,type) {
  let u;
  try {u=new URL(value);} catch {throw Error('Missing verified GitHub result URL');}
  const prefix='/'+REPO.toLowerCase()+'/'+type+'/';
  if (u.origin!=='https://github.com'||!u.pathname.toLowerCase().startsWith(prefix)||!/^\d+$/.test(u.pathname.slice(prefix.length))||u.search||u.hash) throw Error('Result URL did not match configured repository');
  return u.href;
}
