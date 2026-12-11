import {randomUUID} from 'node:crypto';
import {renameSync,rmSync,writeFileSync} from 'node:fs';

export function versionManifest(items) {
  return JSON.stringify({schema:1,plugins:items.map(({id,status,version,downloadUrl})=>({id,status,version,downloadUrl}))},null,2)+'\n';
}

export function writeAtomically(path,content) {
  const tmp=path+'.'+randomUUID()+'.tmp';
  try {
    writeFileSync(tmp,content,{flag:'wx'});
    renameSync(tmp,path);
  } finally { rmSync(tmp,{force:true}); }
}
