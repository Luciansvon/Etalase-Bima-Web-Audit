import {readFileSync, existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve, dirname} from 'node:path';
import assert from 'node:assert/strict';
import {versionManifest,writeAtomically} from './catalog-output.mjs';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const at = (p) => resolve(root, p);
const read = (p) => readFileSync(at(p),'utf8');
const esc = (value) => String(value).replace(/[&<>"']/g,(c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const text = (value) => typeof value === 'string' && value.trim().length > 0;
const releaseAsset = /^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/releases\/download\/[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+\.rbz$/;
const idPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const imagePattern = /^[a-z0-9]+(?:-[a-z0-9]+)*\.webp$/;
function render(items, template) {
  assert(Array.isArray(items), 'catalog/plugins.json harus berisi array');
  const ids = new Set(Array.from(template.matchAll(/id="karya-([\w-]+)"/g),m => m[1]));
  const count = ids.size + items.length;
  const cards = items.map((p) => {
    assert(p && idPattern.test(p.id ?? '') && !ids.has(p.id), 'ID plugin invalid atau duplikat: '+p?.id);
    ids.add(p.id);
    assert(['name','version','platform','summary','details'].every((field) => text(p[field])), p.id+': lengkapi metadata wajib');
    assert(p.status === 'available' || p.status === 'held', p.id+': status tidak valid');
    const downloadable = p.status === 'available';
    if (downloadable) assert(releaseAsset.test(p.downloadUrl ?? '') && text(p.size),p.id+': butuh tautan GitHub release RBZ dan ukuran');
    else assert(p.downloadUrl === undefined,p.id+': plugin held tidak boleh menyertakan link unduh');
    if (p.image !== undefined) {
      assert(imagePattern.test(p.image) && text(p.imageAlt), p.id+': nama/alt gambar invalid');
      assert(existsSync(at('dist/assets/plugins/'+p.image)), p.id+': file gambar belum ada');
    }
    const keywords = [downloadable?'sketchup plugin rbz unduh download':'sketchup plugin',p.keywords].filter(Boolean).join(' ');
    const label = esc(p.name)+' v'+esc(p.version)+' untuk '+esc(p.platform);
    return [
      '          <li class="work-card'+(p.image?' has-work-preview':'')+'" id="karya-'+esc(p.id)+'" data-category="plugin" data-keywords="'+esc(keywords)+'">',
      '            <article>',
      p.image ? '              <div class="card-cover work-preview"><img src="assets/plugins/'+esc(p.image)+'" alt="'+esc(p.imageAlt)+'" width="720" height="360" loading="lazy" decoding="async"></div>' : '',
      '              <div class="card-body">',
      '                <p class="card-category">'+esc(p.platform)+' · v'+esc(p.version)+(downloadable?' · '+esc(p.size):'')+'</p>',
      '                <h3 class="card-title"><a href="#karya-'+esc(p.id)+'" class="card-title-link">'+esc(p.name)+'</a></h3>',
      '                <p class="card-summary">'+esc(p.summary)+'</p>',
      downloadable ? '                <a class="card-link catalog-download" href="'+esc(p.downloadUrl)+'" aria-label="Unduh '+label+'">Unduh RBZ</a>' : '                <p class="catalog-hold">Unduhan ditahan</p>',
      '              </div>',
      '              <template class="card-detail-data">',
      '                <p>'+esc(p.details)+'</p>',
      p.image ? '                <p class="preview-credit">Ilustrasi fungsi, bukan tangkapan layar plugin.</p>' : '',
      '              </template>',
      '            </article>',
      '          </li>',
    ].filter(Boolean).join('\n');
  }).join('\n');
  for (const key of ['PLUGIN_CARDS','WORK_COUNT']) assert(template.split('<!-- '+key+' -->').length===2,key+': marker tidak tunggal');
  return template.replace('<!-- WORK_COUNT -->',count+' karya').replace('<!-- PLUGIN_CARDS -->',() => cards);
}
const template=read('src/index.template.html');
const items=JSON.parse(read('catalog/plugins.json'));
const html=render(items,template);
if (process.argv.includes('--test')) {
  const example={id:'uji-tambah-plugin',name:'Uji <baru>',version:'1.0.0',platform:'Windows',summary:'Uji & contoh',details:'Teks',status:'held'};
  const next=render([...items,example],template);
  assert(next.includes('id="karya-uji-tambah-plugin"') && next.includes('Uji &lt;baru&gt;') && next.includes((items.length+Array.from(template.matchAll(/id="karya-([\w-]+)"/g)).length+1)+' karya'));
  assert(!next.includes('assets/plugins/undefined'));
  assert.equal([...next.matchAll(/data-category="plugin" data-keywords="[^"]*\bunduh\b[^"]*"/g)].length,items.filter(p=>p.status==='available').length);
  assert.throws(()=>render([...items,items[0]],template),/duplikat/);
  assert.throws(()=>render([...items,{...example,image:'hilang.webp',imageAlt:'contoh'}],template),/belum ada/);
  assert.throws(()=>render([...items,{...example,downloadUrl:items[0].downloadUrl}],template),/held/);
  assert.throws(()=>render([...items,{...example,status:'available',size:'1 KiB',downloadUrl:'https://bukan-github.test/a.rbz'}],template),/tautan/);
  console.log('Lulus: kartu baru, escaping, fallback, ID duplikat, aset hilang, hold, dan validasi tautan.');
}
const manifest=versionManifest(items);
if(process.argv.includes('--check')){
  assert.equal(read('dist/index.html'),html,'HTML belum sinkron; jalankan node scripts/build-catalog.mjs');
  assert.equal(read('dist/plugin-versions.json'),manifest,'Manifest versi belum sinkron; jalankan node scripts/build-catalog.mjs');
}else{
  writeAtomically(at('dist/index.html'),html);
  writeAtomically(at('dist/plugin-versions.json'),manifest);
}
console.log(items.length+' kartu / '+items.filter(p=>p.status==='available').length+' unduhan.');
