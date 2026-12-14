import {it} from 'node:test';
import assert from 'node:assert/strict';
import {publishGithub,parsePatch,patchFile,REPO,PATCH_MARKER} from '../../functions/api/audit/_lib/github-output.js';
const id='FND-00000abc0000', sha='a'.repeat(40), gitHub='https://github.com/'+REPO;
const finding={id,project:'etalase-bima',title:'Fix catalog typo',location:'README.md:1',expected:'Correct',actual:'Typo',evidence:'Tiny fixture'};
const patch={path:'README.md',base_sha:sha,before:'Cataloge',after:'Catalog'};
const mark=x=>PATCH_MARKER+'\n'+JSON.stringify(x);
it('routes plain report to one Issue in the bound repo',async()=>{
 let n=0;
 const out=await publishGithub(finding,'fixture',async(url,opt)=>{
   n++;assert.match(url,/\/issues$/);assert.equal(opt.method,'POST');assert.match(JSON.parse(opt.body).body,/FND-/);
   return Response.json({html_url:gitHub+'/issues/42'});
 });
 assert.equal(n,1);assert.deepEqual(out,{kind:'issue',url:gitHub+'/issues/42'});
 await assert.rejects(()=>publishGithub({...finding,project:'unapproved'},'fixture',()=>assert.fail('unapproved repo was called')));
});
it('opens a draft PR on a separate branch, without a default-branch write or merge',async()=>{
 const history=[];
 const out=await publishGithub({...finding,suggested_fix:mark(patch)},'fixture',async(url,opt)=>{
  const path=new URL(url).pathname.split('/').slice(4).join('/');
  const body=opt.body?JSON.parse(opt.body):null;
  history.push([opt.method,path,body]);
  const result={
    '':{full_name:REPO,default_branch:'main'},
    'git/ref/heads/main':{object:{sha}},
    'contents/README.md':{type:'file',sha,encoding:'base64',size:8,content:btoa('Cataloge')},
    ['git/commits/'+sha]:{tree:{sha}},
    'git/trees':{sha},'git/commits':{sha},'git/refs':{ref:body?.ref},'pulls':{html_url:gitHub+'/pull/12'},
  }[path];
  assert.ok(result,path);return Response.json(result);
 });
 assert.equal(out.kind,'draft_pr');
 assert.equal(history.at(-1)[2].draft,true);
 assert.match(history.find(x=>x[1]==='git/refs')[2].ref,/^refs\/heads\/audit-inbox\//);
 assert.equal(history.find(x=>x[1]==='git/trees')[2].tree[0].content,'Catalog');
 assert.equal(history.some(x=>x[0]==='PATCH'||x[0]==='PUT'||x[1].includes('merge')),false);
});
it('rejects disallowed files, active HTML, and non-unique source text',()=>{
 assert.throws(()=>parsePatch(mark({...patch,path:'.github/workflows/deploy.yml'})));
 assert.throws(()=>parsePatch(mark({...patch,path:'src/index.template.html',after:'<script>bad</script>'})));
 assert.throws(()=>patchFile('Cataloge Cataloge',patch));
 assert.throws(()=>patchFile('Different line',patch));
});
