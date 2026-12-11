import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pose,scrollPhase} from '../dist/rak-motion.mjs';
import * as T from '../dist/assets/bangku/three.module.min.js';

const read=p=>fs.readFileSync(new URL(p,import.meta.url));
const parts=JSON.parse(read('../dist/assets/bangku/rak-parts.json'));
const motion=JSON.parse(read('../cad/rak-motion-samples.json'));
assert.equal(parts.length,7);
assert.equal(new Set(parts.map(x=>x.id)).size,7);
for(const {positions,triangles} of parts){
  assert.ok(positions.length>0&&triangles.length>0);
  assert.ok(positions.flat().every(Number.isFinite));
  assert.ok(triangles.flat().every(i=>Number.isInteger(i)&&i>=0&&i<positions.length));
}
assert.deepEqual(pose(0).parts,pose(3).parts);
assert.equal(JSON.stringify(motion),JSON.stringify(Array.from({length:61},(_,i)=>pose(i/20).parts)));
assert.deepEqual([0,500,1000,1500,2000,2500,3000,4500].map(y=>scrollPhase(y,[0,1000,2000,3000])),[0,.5,1,1.5,2,2.5,3,3]);

for(const [w,h] of [[1440,936],[1024,768],[834,1112],[390,844],[320,740]]){
  for(const p of [0,1,2]){
    const camera=new T.PerspectiveCamera(38,w/h,2,9500), isPhone=w<=848,s=pose(p);
    const look=new T.Vector3(...s.target);
    camera.position.set(...s.eye).sub(look).multiplyScalar(isPhone?Math.max(1.1,.92/(w/h)):1).add(look);
    camera.lookAt(look);camera.updateMatrixWorld();
    camera.projectionMatrix.elements[8]=isPhone?-.05:-.43+s.detail*.17;
    camera.projectionMatrix.elements[9]=isPhone?.29:-.045;
    if(p===2){
      const joinery=new T.Vector3(287,407,69).add(new T.Vector3(...s.parts[1])).project(camera);
      assert.ok(Math.abs(joinery.x)<.9&&Math.abs(joinery.y)<.9,'joint slot must remain in frame');
    }else{
      for(const [i,{positions}] of parts.entries()){
        for(const v of positions){
          const x=new T.Vector3(...v).add(new T.Vector3(...s.parts[i])).project(camera);
          assert.ok(Math.abs(x.x)<.96&&Math.abs(x.y)<.96,`rack cropped at ${w}×${h}, phase ${p}`);
        }
      }
    }
  }
}
const html=read('../dist/index.html').toString();
assert.ok(html.indexOf('class="scene-backdrop"')<html.indexOf('class="story-wrap"'));
assert.equal([...html.matchAll(/href="[^"]+\.rbz"/g)].length,8);
for(const p of ['utuh','urai','detail'])assert.equal(read(`../dist/assets/bangku/rak-${p}.webp`).toString('ascii',8,12),'WEBP');
console.log('PASS: 7 meshes, 61 shared motion samples, camera framing at 5 viewports, fallback assets and 8 plugin links.');
