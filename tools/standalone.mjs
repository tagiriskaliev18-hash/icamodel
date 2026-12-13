/**
 * Single-file, offline viewer for current desktop browsers. Node is needed
 * only to build a copy, not to open it. Does not fetch from a CDN.
 * Run: node tools/standalone.mjs /path/to/new/model.html
 */
import {readFileSync, writeFileSync, readdirSync, statSync} from 'node:fs';
import {dirname,join,extname,resolve,posix} from 'node:path';
import {fileURLToPath} from 'node:url';

const site=join(dirname(fileURLToPath(import.meta.url)),'..','site');
const dest=resolve(process.argv[2]||'UMG-Uralsk.html');
const read=file=>readFileSync(join(site,file));
const text=file=>read(file).toString('utf8');
const sources={}, assets={};
function include(file) {
  if(Object.hasOwn(sources,file))return;
  if(!file.endsWith('.js')||file.startsWith('../'))throw Error(file);
  sources[file]='';
  // Resolve modules to stable bare names; blob URLs have no relative base.
  const source=text(file).replace(/(\bfrom\s*|\bimport\s*\(\s*)(['"])(three(?:\/[^'"]*)?|\.{1,2}\/[^'"]+\.js)\2/g,(_,lead,quote,spec)=>{
    const dep=spec==='three'?'vendor/three/three.module.js':
      spec.startsWith('three/')?'vendor/'+spec:
      posix.normalize(posix.join(posix.dirname(file),spec));
    include(dep);
    return lead+quote+'uralsk/'+dep+quote;
  });
  sources[file]=source;
}
const types={'.hdr':'application/octet-stream','.jpg':'image/jpeg','.glb':'model/gltf-binary',
  '.svg':'image/svg+xml','.js':'text/javascript','.wasm':'application/wasm','.png':'image/png'};
function includeAsset(file){
  const type=types[extname(file)];
  if(!type||file.includes('..'))throw Error(file);
  assets[file]=[type,read(file).toString('base64')];
}
function addDirectory(folder,includeFile=()=>true){
  for(const file of readdirSync(join(site,folder)).sort()){
    const item=folder+'/'+file;
    if(statSync(join(site,item)).isFile()&&includeFile(file))includeAsset(item);
  }
}
include('src/main.js');
includeAsset('assets/flag-kz.svg');
includeAsset('assets/hdri/turning_area_1k.hdr');
addDirectory('assets/pbr',file=>!file.startsWith('bark_'));
addDirectory('assets/models',file=>file.endsWith('.glb')&&!['officer.glb','speedgate.glb'].includes(file));
addDirectory('assets/textures');
addDirectory('vendor/draco',file=>/\.(js|wasm)$/.test(file));
includeAsset('preview-day.png');

function install(modules,files){
  const imports={};
  for(const [name,body] of Object.entries(modules)){
    imports['uralsk/'+name]=URL.createObjectURL(new Blob([body],{type:'text/javascript'}));
  }
  const map=document.createElement('script');
  map.type='importmap';
  map.textContent=JSON.stringify({imports});
  document.head.appendChild(map);
  const urls=new Map();
  globalThis.uralAssetURL=url=>{
    if(url.startsWith('blob:')||url.startsWith('data:'))return url;
    const key=url.replace(/^\.\//,'');
    if(urls.has(key))return urls.get(key);
    if(!Object.hasOwn(files,key))throw new Error('Файл не включён: '+key);
    const [type,encoded]=files[key];
    const raw=atob(encoded);
    const bytes=new Uint8Array(raw.length);
    for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
    const ref=URL.createObjectURL(new Blob([bytes],{type}));
    urls.set(key,ref);
    delete files[key];
    return ref;
  };
}
const literal=v=>JSON.stringify(v).replaceAll('<','\\u003c');
const bootstrap='<script>('+install.toString()+')('+literal(sources)+','+literal(assets)+');</script>';
const logo='data:image/svg+xml;base64,'+read('assets/monogram.svg').toString('base64');
const licenses=['vendor/three/LICENSE.txt','vendor/draco/LICENSE.txt','vendor/n8ao/LICENSE.txt'].map(text);
const html=text('index.html')
 .replace('</body>',()=>'<script type="application/json" id="third-party-licenses">'+literal(licenses)+'</script>\n</body>')
 .replace(/<script type="importmap">[\s\S]*?<\/script>/,()=>bootstrap)
 .replace(/<link rel="stylesheet" [^>]+>/,()=>'<style>'+text('src/viewer.css')+'</style>')
 .replaceAll('./assets/monogram.svg',logo)
 .replace('src="./preview-day.png"','id="preview-file"')
 .replace('const fallback=()=>{',"const fallback=()=>{document.getElementById('preview-file').src=uralAssetURL('preview-day.png');")
 .replace("if(location.protocol==='file:')","if(!window.uralAssetURL && location.protocol==='file:')")
 .replace("import('./src/main.js')","import('uralsk/src/main.js')");
writeFileSync(dest,html,{flag:'wx'});
console.log('Standalone:',dest,Buffer.byteLength(html),'bytes,',Object.keys(sources).length,'modules,',Object.keys(assets).length,'assets');
