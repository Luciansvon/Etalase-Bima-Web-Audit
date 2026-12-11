import assert from 'node:assert/strict';
import fs from 'node:fs';
import {pose,scrollPhase} from '../dist/rak-motion.mjs';
import {applyCamera,cameraLayout} from '../dist/rak-camera.mjs';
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

const screens=[];
for(const w of [320,375,390,480,640,768,834,848,849,850,880,900,960,1024,1280,1440]){
  for(const h of [568,740,844,900,1100,1400])screens.push([w,h]);
}
for(const [w,h] of screens){
  for(const p of [...Array.from({length:21},(_,i)=>i/20),2,3]){
    const camera=new T.PerspectiveCamera(38,w/h,2,9500), s=pose(p), narrow=w<=848;
    applyCamera(T,camera,s,cameraLayout(w,h,narrow,s.detail));
    if(p===2){
      const joinery=new T.Vector3(287,407,69).add(new T.Vector3(...s.parts[1])).project(camera);
      assert.ok(Math.abs(joinery.x)<.9&&Math.abs(joinery.y)<.9,'joint slot must remain in frame');
    }else{
      const move=new T.Vector3(), x=new T.Vector3();
      for(const [i,{positions}] of parts.entries()){
        move.set(...s.parts[i]);
        for(const v of positions){
          x.set(...v).add(move).project(camera);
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
console.log('PASS: 7 meshes, 61 shared motion samples, camera framing at 96 viewports, fallback assets and 8 plugin links.');
