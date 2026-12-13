/** Offline integrity and packaging checks. No npm installation required. */
import assert from 'node:assert/strict';
import {readFileSync,existsSync,mkdtempSync,rmSync,readdirSync} from 'node:fs';
import {dirname,resolve,join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..','site');
const read=p=>readFileSync(join(root,p));
const src=p=>read(p).toString('utf8');
let modules=0,models=0;
for(const f of readdirSync(join(root,'src')).filter(p=>p.endsWith('.js'))){
  execFileSync(process.execPath,['--check',join(root,'src',f)]);
  modules++;
}
const index=src('index.html'), controls=src('src/controls.js'), main=src('src/main.js');
const ids=Array.from(index.matchAll(/\bid="([^"]+)"/g),m=>m[1]);
assert.equal(ids.length,new Set(ids).size,'Duplicate controls');
for(const [,id] of main.matchAll(/\$\('([^']+)'\)/g))assert(ids.includes(id),id);
const views=Array.from(index.matchAll(/<option value="(\w+)"/g),m=>m[1]);
assert.equal(new Set(views).size,11);
for(const name of views){
  assert(controls.includes('\n  '+name+': {'),name);
  assert(controls.includes("goToViewpoint('"+name+"')"),name);
}
assert(!/\b(?:src|href)=["']https?:\/\/[^"']*(?:\.js|\.css|\.webp|\.jpg|\.hdr|\.png)["']/i.test(index));
for(const f of readdirSync(join(root,'assets','models')).filter(p=>p.endsWith('.glb')&&!['officer.glb','speedgate.glb'].includes(p))){
  const file=read('assets/models/'+f);
  assert.equal(file.subarray(0,4).toString(),'glTF',f);
  assert.equal(file.readUInt32LE(4),2,f);
  assert.equal(file.readUInt32LE(8),file.length,f);
  const meta=JSON.parse(file.subarray(20,20+file.readUInt32LE(12)).toString());
  assert(meta.meshes?.length>0,f);
  assert(!meta.buffers.some(b=>b.uri&&/^https?:/.test(b.uri)),f);
  models++;
}
for(const [file,hash] of Object.entries({
  'hdri/turning_area_1k.hdr':'19eb9fb839976de4ac4370afadc30c31cbd32d26115992e6552d8a518fd262de',
  'textures/snow_01_diff_1k.jpg':'bf71d93b7e47fe29bfb6ae11626439535b647da041b979ba5303ce8b0a862d53',
  'textures/snow_01_nor_gl_1k.jpg':'ce806bc45cae729a211b16c94239018d58570b9a796a8cc890cf8cbce2c8f050',
  'textures/snow_01_rough_1k.jpg':'c008cd329bda1127d8c6ff2ed8772e563419fbfb836648b2f05e07ab893be1aa'
}))assert.equal(createHash('sha256').update(read('assets/'+file)).digest('hex'),hash,file);
assert.equal(JSON.parse(src('package-lock.json')).name,JSON.parse(src('package.json')).name);
const dir=mkdtempSync(join(tmpdir(),'uralsk-test-'));
try{
  const file=join(dir,'model.html');
  execFileSync(process.execPath,[join(root,'..','tools','standalone.mjs'),file]);
  assert(existsSync(file));
  const html=readFileSync(file,'utf8');
  assert(html.includes("import('uralsk/src/main.js')"));
  assert(html.includes('three.module.js'));
  assert(!html.includes('src="./')&&!html.includes('href="./'));
  assert(html.includes('third-party-licenses'));
}finally{
  rmSync(dir,{recursive:true,force:true});
}
console.log('OK:',modules,'source modules,',models,'GLBs,',views.length,'views,',ids.length,'interface IDs, asset digests and portable build.');
