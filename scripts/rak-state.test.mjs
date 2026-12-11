import test from 'node:test';
import assert from 'node:assert/strict';
import {choosePoster,createFrameGate} from '../dist/rak-state.mjs';

test('fallback tidak menunggu semua gambar dan punya jalur saat 404',()=>{
  const ready={complete:true,naturalWidth:760},missing={complete:true,naturalWidth:0},pending={complete:false,naturalWidth:0};
  assert.equal(choosePoster([pending,missing,pending],2),-1);
  assert.equal(choosePoster([ready,ready,missing],2),0);
  assert.equal(choosePoster([missing,ready,pending],2),1);
  assert.equal(choosePoster([ready,ready,ready],2),2);
});
test('scroll tidak merender ulang saat pose dan jarak katalog tetap',()=>{
  const gate=createFrameGate(), end=[3,1,940,790,false];
  assert.equal(gate(end),true);
  for(let i=0;i<10;i++) assert.equal(gate([...end]),false);
  assert.equal(gate([2.9,1,940,790,false]),true);
  assert.equal(gate(end),true);
  assert.equal(gate([3,1,945,790,false]),true);
});
