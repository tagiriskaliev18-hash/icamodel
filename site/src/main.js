/* UMG Uralsk: adaptive architectural viewer. Heavy interior furnishings, HDR
 * resources and postprocessing are only allocated when they are needed. */
import * as THREE from 'three';
import {
  TIME_MODES, createSky, sunDirection, makeMaterials, updateCachedMaterialsEnv, PODIUM, LAYOUT, loadHDR,
} from './core.js';
import { buildBuilding, buildInteriorShell } from './building.js';
import { buildInteriors } from './interior.js';
import { buildSite } from './site.js';
import { makeSeason } from './seasons.js';
import { buildCharacter } from './character.js';
import { createController, VIEWPOINTS } from './controls.js';

// The optional single-file build resolves only its embedded, local assets.
if(typeof globalThis.uralAssetURL==='function')
  THREE.DefaultLoadingManager.setURLModifier(globalThis.uralAssetURL);
const params = new URLSearchParams(location.search);
const requestedQuality = params.get('quality');
const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const touchDevice=()=>matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0;
let isMobile=touchDevice()||window.innerWidth<=640;

const canvas = document.getElementById('viewport');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true, // Native MSAA on economical tiers.
  powerPreference: 'high-performance',
});
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping ?? THREE.AgXToneMapping;
renderer.toneMappingExposure = 0.95;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;
renderer.info.autoReset = false;
let dirty=true;
const invalidate=()=>{dirty=true;};
let firstAssetsLoaded=false;
const loader = document.getElementById('loader');
const progress = loader?.querySelector('progress');
const earlyView = loader?.querySelector('button');
let previewRequested=false;
earlyView?.addEventListener('click',()=>{previewRequested=true;});
THREE.DefaultLoadingManager.onLoad=()=>{firstAssetsLoaded=true;renderer.shadowMap.needsUpdate=true;invalidate();};
THREE.DefaultLoadingManager.onProgress=(_url,loaded,total)=>{
  if(progress && !window.__ready && total>0)progress.value=Math.max(progress.value,loaded/total);
  invalidate();
};
window.addEventListener('model-ready',invalidate);
document.addEventListener('visibilitychange',invalidate);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xbcd0de, 0.0032);

const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.08, 2400);

/* --------------------------------------------------------------- sky & IBL */
const sky = createSky();
scene.add(sky.mesh);

const pmrem = new THREE.PMREMGenerator(renderer);
pmrem.compileCubemapShader();
const envScene = new THREE.Scene();
const envSky = createSky();
envScene.add(envSky.mesh);
let currentEnvRT = null;
let outdoorHdrRT = null;
let indoorHdrRT = null;

let lastIndoor = false;

let interior = null;
let interiorLights = [];
let interiorUpdate = null;

let aoPass = null;
let composer = null;
let postRequested = false;
let assetsReady = false;
const _wingSin = Math.sin(LAYOUT.wing.az);
const _wingCos = Math.cos(LAYOUT.wing.az);
function isCameraIndoors(pos) {
  if (!pos) return false;
  const { x, y, z } = pos;
  if (y < PODIUM - 0.5 || y > PODIUM + 16.5) return false;
  const r = Math.hypot(x, z);
  if (r <= LAYOUT.rotunda.r) return true;
  if (r <= LAYOUT.gallery.r1 && Math.abs(x)<5.86 && z > 5 && y <= PODIUM + LAYOUT.gallery.h) return true;
  const s = Math.abs(x) * _wingSin - z * _wingCos;
  const t = Math.abs(x) * _wingCos + z * _wingSin;
  const W = LAYOUT.wing;
  return s >= W.s0 - 0.2 && s <= W.s1 - 0.12 && Math.abs(t) <= W.half - .09;
}

function setMaterialsEnv(envTex) {
  scene.environment = envTex;
  for (const k of Object.keys(M)) {
    if (M[k] && (M[k].isMeshStandardMaterial || M[k].isMeshPhysicalMaterial)) {
      M[k].envMap = envTex;
    }
  }
  updateCachedMaterialsEnv(envTex);
}

function applyEnvironment() {
  invalidate();
  const indoor = isCameraIndoors(camera.position);
  lastIndoor = indoor;
  const mode = TIME_MODES[timeKey || 'day'];
  const isNight = !!mode.night;
  const isGolden = timeKey === 'golden';
  let envTex = currentEnvRT ? currentEnvRT.texture : null;
  if (indoor) {
    envTex = indoorHdrRT?.texture || envTex;
  } else if (timeKey === 'day' && outdoorHdrRT) {
    envTex = outdoorHdrRT.texture;
  }
  if ('environmentIntensity' in scene) {
    scene.environmentIntensity = indoor ? (isNight ? 0.48 : 0.74) : .8;
  }
  sunLight.intensity=indoor ? .095 :
    (timeKey==='day'&&season.get()==='winter'?2.62:mode.sunI);
  if(indoor){
    hemiLight.color.setHex(0xfff5eb);
    hemiLight.groundColor.setHex(0xd2cee0);
  }else{
    const pale=timeKey==='day'&&season.get()==='winter';
    hemiLight.color.setHex(pale?0xc4dcff:mode.amb);
    hemiLight.groundColor.setHex(pale?0xd4def4:mode.ground);
  }
  if (typeof hemiLight !== 'undefined') {
    hemiLight.intensity = indoor ? (isNight ? .84 : .94) : (timeKey==='day'&&season.get()==='winter'?1.23:mode.ambI);
  }
  if (aoPass) aoPass.configuration.intensity = indoor ? 2.1 : 1.6;
  if (envTex) setMaterialsEnv(envTex);
}

// Native direct lighting uses a small, fixed pool. Adding every interior bulb
// to every outdoor fragment is both physically misleading and expensive.
function tuneLights(){
  if (!interior) return;
  const bright=timeKey==='night'?12:10;
  for (const l of interiorLights) {
    l.intensity = bright*(l.userData.weight??.4);
    l.distance = l.userData.dist??18;
    l.decay = 1.6;
  }
}
// Neutral softboxes: a coloured lobby panorama cast a violet floor reflection
// onto every office. A small studio probe gives shared, balanced lighting.
function interiorRadiance(){
  const room=new THREE.Scene();
  room.background=new THREE.Color(.235,.226,.215);
  const box=new THREE.BoxGeometry();
  for(const [x,y,z,w,h,d,color,power] of [
    [0,4,0,5,.04,3,0xffeedb,2.24],[-6,.6,0,.05,3.2,5,0xdfecfa,1.65],
    [5,1,1,.05,2.8,2.1,0xfaf7ec,1.26],[0,-3,0,9,.12,8,0xb4a08a,.32],
    [-1,.7,5,3.5,2.7,.08,0xfaf5e9,1.4],[1,.4,-5,5.2,3.1,.11,0xb3c7d8,.82],
  ]){
    const m=new THREE.MeshBasicMaterial({color});
    m.color.multiplyScalar(power);
    const obj=new THREE.Mesh(box,m);
    obj.position.set(x,y,z);
    obj.scale.set(w,h,d);
    room.add(obj);
  }
  const probe=pmrem.fromScene(room,.035);
  room.children.forEach(obj=>obj.material.dispose());
  box.dispose();
  return probe;
}
function ensureInteriors() {
  if (interior) return;
  interior = buildInteriors(scene, M, colliders);
  interiorLights = interior.userData.lights || [];
  interiorUpdate = interior.update;
  const ev = interior.userData.elevator;
  if(ev)controller.setElevatorRef(ev.cabin,ev.doorParts,ev.levels);
  tuneLights();
  if(!indoorHdrRT)indoorHdrRT=interiorRadiance();
  renderer.shadowMap.needsUpdate=true;
}
function showInteriors(show){
  if(show)ensureInteriors();
  if(!interior)return;
  if(interior.visible!==show){
    interior.visible=show;
    renderer.shadowMap.needsUpdate=true;
  }
  for(const lamp of interiorLights)lamp.visible=false;
  if(!show)return;
  interiorLights.sort((a,b)=>a.position.distanceToSquared(camera.position)-b.position.distanceToSquared(camera.position));
  for(let i=0;i<Math.min(4,interiorLights.length);i++)interiorLights[i].visible=true;
}

function rebuildEnv(mode) {
  const sdir = sunDirection(mode);
  for (const s of [sky, envSky]) {
    s.uniforms.uZenith.value.setHex(mode.zenith);
    s.uniforms.uHorizon.value.setHex(mode.horizon);
    s.uniforms.uGround.value.setHex(mode.ground);
    s.uniforms.uSunColor.value.setHex(mode.sun);
    s.uniforms.uSunDir.value.copy(sdir);
    s.uniforms.uCloud.value = mode.cloud;
    s.uniforms.uHaze.value = mode.haze;
  }
  const nextRT = pmrem.fromScene(envScene, 0.04);
  if (currentEnvRT) currentEnvRT.dispose();
  currentEnvRT = nextRT;
  scene.environment = currentEnvRT.texture;
  return currentEnvRT.texture;
}

/* ------------------------------------------------------------------ lights */
const sunLight = new THREE.DirectionalLight(0xfff2dc, 3.4);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.near = 10;
sunLight.shadow.camera.far = 260;
const D = 53;
sunLight.shadow.camera.left = -D;
sunLight.shadow.camera.right = D;
sunLight.shadow.camera.top = D;
sunLight.shadow.camera.bottom = -D;
sunLight.shadow.bias = -0.00019;
sunLight.shadow.normalBias = 0.024;
scene.add(sunLight);

const hemiLight = new THREE.HemisphereLight(0x9fc0e0, 0x6b6458, 0.85);
scene.add(hemiLight);

// Architectural uplights
const nightLights = [];
for (const [x, y, z, col, dist] of [
  [0, PODIUM + 2.6, 17.2, 0xffe4b8, 24],
  [-11, PODIUM + 2.4, 13.5, 0xffe0aa, 22],
  [11, PODIUM + 2.4, 13.5, 0xffe0aa, 22],
  [0,PODIUM+4.5,22.2,0xffe5ce,11],
  [-4.4,PODIUM+6.6,14.85,0xffe1bc,23],
  [4.4,PODIUM+6.6,14.85,0xffe1bc,23],
  [-22.4,PODIUM+4.34,11.1,0xffe2bc,24],
  [20.1,PODIUM+5.1,-4.75,0xffedd7,24],
]) {
  const l = new THREE.PointLight(col, 0, dist, 1.8);
  l.position.set(x, y, z);
  scene.add(l);
  nightLights.push(l);
}

/* ------------------------------------------------------------------- world */
const initialEnv = rebuildEnv(TIME_MODES.day);
const M = makeMaterials(initialEnv);
const colliders = [];

buildBuilding(scene, M, colliders);
buildInteriorShell(scene, M);

const { flagGroup, spruceBeds } = buildSite(scene, M, nightLights, colliders);
const season=makeSeason(scene,M,spruceBeds);
season.set(params.get('season')==='winter' ? 'winter' : 'summer');

const character = buildCharacter();
character.root.visible = false;
scene.add(character.root);

/* Only the HD tier needs a second render target. Avoid giant allocations at a
 * high monitor DPR. STD and ECO use the same architecture and native MSAA. */
let quality = ['high','med','low'].includes(requestedQuality) ? requestedQuality :
  isMobile || navigator.deviceMemory<=4 ? 'low' : 'med';
let renderDPR=1;
async function initHD(){
  if(postRequested || composer) return;
  postRequested=true;
  try{
    const [{EffectComposer},{OutputPass},{SMAAPass},{N8AOPass}]=await Promise.all([
      import('three/addons/postprocessing/EffectComposer.js'),
      import('three/addons/postprocessing/OutputPass.js'),
      import('three/addons/postprocessing/SMAAPass.js'),
      import('../vendor/n8ao/N8AO.js')
    ]);
    if(quality!=='high')return;
    const rt=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType, samples:0});
    const pipe=new EffectComposer(renderer,rt);
    aoPass=new N8AOPass(scene,camera,window.innerWidth,window.innerHeight);
    const opts=aoPass.configuration;
    opts.aoRadius = .78;
    opts.distanceFalloff = .66;
    opts.intensity = lastIndoor?2.1:1.6;
    opts.halfRes = true;
    opts.aoSamples = 12;
    opts.denoiseSamples = 6;
    opts.denoiseRadius = 7;
    opts.gammaCorrection = false;
    pipe.addPass(aoPass);
    // Refine fine mullions and entablature edges after the off-screen AO pass.
    const aa=new SMAAPass(innerWidth,innerHeight);
    for(const t of [aa.areaTexture,aa.searchTexture]){
      t?.image?.addEventListener('load',invalidate,{once:true});
    }
    pipe.addPass(aa);
    pipe.addPass(new OutputPass());
    pipe.setPixelRatio(renderDPR);
    pipe.setSize(window.innerWidth,window.innerHeight);
    composer=pipe;
    invalidate();
  }catch(error){
    console.warn('HD postprocessing unavailable, retaining native MSAA.',error);
    setQuality('med');
  }finally{postRequested=false;}
}
function setQuality(q){
  if(!['high','med','low'].includes(q))return;
  quality=q;
  invalidate();
  const area=innerWidth*innerHeight;
  const budget=q==='high'?3400000:q==='med'?2100000:960000;
  const ceiling=q==='high'?1.8:q==='med'?1.45:1.2;
  renderDPR=Math.min(Math.max(window.devicePixelRatio||1,q==='high'?1.32:q==='med'?1.15:1),ceiling,Math.max(.58,Math.sqrt(budget/area)));
  renderer.setPixelRatio(renderDPR);
  renderer.setSize(innerWidth,innerHeight,false);
  if(q==='high'&&!composer)initHD();
  if(composer){
    composer.setPixelRatio(renderDPR);
    composer.setSize(innerWidth,innerHeight);
  }
  const res=q==='high'?3072:q==='med'?2048:1024;
  if(sunLight.shadow.mapSize.x!==res){
    sunLight.shadow.mapSize.set(res,res);
    sunLight.shadow.map?.dispose();
    sunLight.shadow.map=null;
  }
  renderer.shadowMap.needsUpdate=true;
  syncUI();
}

/* ------------------------------------------------------------- time of day */
let timeKey = null;
function setSeason(name) {
  if(!['summer','winter'].includes(name))return;
  season.set(name);
  setTime(timeKey||'day',true);
}
function setTime(key,force=false) {
  if(!Object.hasOwn(TIME_MODES,key))return;
  const winter=season.get()==='winter';
  const mode = key==='day' && winter ? {
    ...TIME_MODES.day,sunAz:315,sunEl:25,sunI:2.62,
    sun:0xfff1dc,ground:0xe9f1fd,amb:0xcedffd,ambI:1.23,
    zenith:0x134e98,horizon:0xb5cfe9,cloud:.25,haze:.8,exposure:1.08
  } : TIME_MODES[key];
  if (!mode) return;
  const skipEnv = (!winter&&!force&&timeKey===null&&key==='day'&&currentEnvRT);
  timeKey = key;
  if (!skipEnv) rebuildEnv(mode);
  const sdir = sunDirection(mode);
  sunLight.position.copy(sdir).multiplyScalar(135);
  sunLight.color.setHex(mode.sun);
  sunLight.intensity = mode.sunI;

  hemiLight.color.setHex(mode.amb);
  hemiLight.groundColor.setHex(mode.ground);
  hemiLight.intensity = mode.ambI;
  applyEnvironment();
  if(!lastIndoor)hemiLight.intensity=mode.ambI;

  scene.fog.color.setHex(mode.fog);
  scene.fog.density = mode.fogD;
  renderer.toneMappingExposure = mode.exposure;

  const isNight = !!mode.night;
  const isGolden = key === 'golden';
  const lampPower = isNight ? 38 : isGolden ? 6 : 0;
  for (const l of nightLights) {
    l.intensity = lampPower * (l.position.z>24 ? .58 : 1);
    l.visible = lampPower > 0;
  }

  tuneLights();
  renderer.shadowMap.needsUpdate=true;
  for(const key of ['glassTint','glassBronze','cornerGlass']){
    const mat=M[key];
    mat.emissive.setHex(0xffce8a);
    mat.emissiveIntensity=(key==='glassTint' ? .38 : .17)*(isNight ? .58 : isGolden ? .14 : 0);
  }
  for(let i=0;i<4;i++){
    const pane=M['officePane'+i];
    pane.emissive.setHex([0xffd199,0xd0dfeb,0xffcf92,0xeadbc7][i]);
    pane.emissiveIntensity=[.48,.083,.34,.018][i]*(isNight?1:isGolden?.21:0);
  }
  if (M.lampGlow) M.lampGlow.emissiveIntensity = isNight ? 1.85 : isGolden ? 1.25 : 0.95;
  if (M.parkLampGlobe) M.parkLampGlobe.emissiveIntensity = isNight ? 1.9 : isGolden ? 1.15 : 0.25;
  if (M.lampPanel) M.lampPanel.emissiveIntensity = isNight ? 1.55 : 1.12;
  syncUI();
}

/* ---------------------------------------------------------------------- UI */
const $ = (id) => document.getElementById(id);
const modeBtns = document.querySelectorAll('[data-mode]');
const timeBtns = document.querySelectorAll('[data-time]');
const views=$('views');
const modelInfo=$('model-info');
const seasonBtn=$('btn-season');
const setPressed=(btn,active)=>{
  btn.classList.toggle('active',active);
  btn.setAttribute('aria-pressed',String(!!active));
};
const tourBtn = $('btn-tour');
const qualBtn = $('btn-quality');
const helpBtn = $('btn-help');
const helpCard = $('help-card');
const helpText = $('help-text');
const mobilePad = $('mobile-pad');
const mobileActions = $('mobile-actions');
const mobileJumpBtn = $('btn-mobile-jump');
const mobileElevatorBtn = $('btn-mobile-elevator');

if (isMobile && helpCard) helpCard.classList.add('hidden');

let controller = null;
let capturePending=false;
function capture(){
  capturePending=true;
  $('capture-feedback').textContent='Подготовка снимка…';
  invalidate();
}
function saveFrame(){
  capturePending=false;
  const label=controller.getState().view||controller.getState().mode;
  const name=['UMG-Uralsk',label,season.get(),timeKey].join('-')+'.png';
  // Keep the source credit with exported images of the surrounding map.
  // The camera and controls are untouched and no pixels leave the browser.
  const shot=document.createElement('canvas');
  shot.width=canvas.width;shot.height=canvas.height;
  const ctx=shot.getContext('2d');
  ctx.drawImage(canvas,0,0);
  const labelSize=Math.min(18,Math.max(9,Math.round(shot.width/115)));
  ctx.font=labelSize+'px system-ui, sans-serif';
  const credit='© OpenStreetMap contributors · openstreetmap.org/copyright';
  const width=Math.min(ctx.measureText(credit).width+14,shot.width-8);
  ctx.fillStyle='rgba(15,29,36,.7)';
  ctx.fillRect(shot.width-width-4,shot.height-labelSize-12,width,labelSize+8);
  ctx.fillStyle='#f4fcff';ctx.textAlign='right';
  ctx.fillText(credit,shot.width-11,shot.height-10,width-14);
  shot.toBlob(blob=>{
    if(!blob){
      $('capture-feedback').textContent='Снимок недоступен.';
      return;
    }
    const href=URL.createObjectURL(blob);
    const a=document.createElement('a');
    a.download=name;
    a.href=href;
    a.click();
    setTimeout(()=>URL.revokeObjectURL(href),30000);
    $('capture-feedback').textContent='Кадр передан браузеру.';
  },'image/png');
}
$('btn-capture').addEventListener('click',capture);

function syncUI(passedState) {
  const st = passedState || (controller ? controller.getState() : null);
  if (!st) return;
  modeBtns.forEach(b=>setPressed(b,b.dataset.mode===st.mode&&!st.tour));
  timeBtns.forEach(b=>setPressed(b,b.dataset.time===timeKey));
  setPressed(tourBtn,st.tour&&st.mode==='drone');
  const winter=season.get()==='winter';
  $('snow-icon').style.display=winter?'':'none';
  $('leaf-icon').style.display=winter?'none':'';
  $('season-label').textContent=winter?'Зима':'Лето';
  seasonBtn.setAttribute('aria-label',winter?'Зима. Переключить на лето':'Лето. Переключить на зиму');
  seasonBtn.setAttribute('aria-pressed',String(winter));
  qualBtn.textContent={high:'HD',med:'STD',low:'ECO'}[quality];
  qualBtn.title='Качество: '+{high:'высокое',med:'стандартное',low:'экономное'}[quality]+'. Переключить';
  qualBtn.setAttribute('aria-label',qualBtn.title);
  const walking=st.mode==='human';
  const touch=touchDevice();
  views.value=st.view||'';
  $('view-label').textContent=st.tour?'Облёт':walking?'Прогулка':VIEWPOINTS[st.view]?.label||'Свободный полёт';
  $('view-scope').textContent=(lastIndoor||['lobby','lift','hall','exhibit','meeting'].includes(st.view))?'Интерьер · эскиз':st.view==='district'?'Контуры OpenStreetMap':'Реконструкция';
  helpText.textContent=touch
    ? 'Ведите пальцем по сцене для обзора. Двигайтесь джойстиком слева. '+(walking?'Справа расположены кнопки лифта и прыжка.':'Стрелки справа меняют высоту.')
    : walking?'WASD для ходьбы, Shift для ускорения, пробел для прыжка, E для лифта. Клик захватывает мышь, Esc освобождает её.':'Зажмите мышь для обзора, колесо для приближения. WASD для полёта, Q и E для изменения высоты, Shift для ускорения.';
  mobilePad.classList.toggle('visible',touch&&!st.tour);
  mobileActions.classList.toggle('visible',touch&&!st.tour);
  mobileJumpBtn.textContent=walking?'Прыжок':'↑';
  mobileElevatorBtn.textContent=walking?'Лифт':'↓';
  mobileJumpBtn.setAttribute('aria-label',walking?'Прыжок':'Подняться');
  mobileElevatorBtn.setAttribute('aria-label',walking?'Лифт':'Снизиться');
}

/* -------------------------------------------------------------- controller */
controller = createController(camera, canvas, colliders, character, {
  reducedMotion,
  onStateChange: (st) => syncUI(st),
});
modeBtns.forEach(b=>b.addEventListener('click',()=>{
  const state=controller.getState();
  if(state.tour)controller.setTour(false);
  if(state.mode!==b.dataset.mode)controller.setMode(b.dataset.mode);
}));
timeBtns.forEach(b=>b.addEventListener('click',()=>setTime(b.dataset.time)));
views.addEventListener('change',()=>{
  controller.goToViewpoint(views.value);
  views.blur();
});
seasonBtn.addEventListener('click',()=>setSeason(season.get()==='winter'?'summer':'winter'));
$('btn-model').addEventListener('click',()=>{
  if(document.pointerLockElement)document.exitPointerLock();
  window.dispatchEvent(new Event('blur'));
  modelInfo.showModal();
});
modelInfo.addEventListener('click',e=>{if(e.target===modelInfo)modelInfo.close();});
function clean(enabled){
  document.body.classList.toggle('clean',enabled);
  $('btn-restore').hidden=!enabled;
}
$('btn-clean').addEventListener('click',()=>clean(true));
$('btn-restore').addEventListener('click',()=>clean(false));
window.addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey||modelInfo.open||e.repeat)return;
  if(e.code==='KeyP')capture();
  if(e.code==='KeyH')clean(!document.body.classList.contains('clean'));
  if(e.code==='Escape'){
    clean(false);
    helpCard.classList.add('hidden');helpBtn.setAttribute('aria-expanded','false');
  }
});
if (tourBtn) tourBtn.addEventListener('click', () => controller.setTour(!controller.getState().tour));
if (qualBtn) qualBtn.addEventListener('click', () => {
  const order = ['high', 'med', 'low'];
  setQuality(order[(order.indexOf(quality) + 1) % order.length]);
});
if (helpBtn && helpCard) {
  helpBtn.addEventListener('click',()=>{
    helpBtn.setAttribute('aria-expanded',String(!helpCard.classList.toggle('hidden')));
  });
}

// Mobile virtual joystick
if (mobilePad) {
  const knob = mobilePad.querySelector('.pad-knob');
  let padTouch = null;
  let cx = 0, cy = 0;
  const maxR = 32;
  mobilePad.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    padTouch = e.pointerId;
    const r = mobilePad.getBoundingClientRect();
    cx = r.left + r.width / 2;
    cy = r.top + r.height / 2;
    mobilePad.setPointerCapture(e.pointerId);
  });
  mobilePad.addEventListener('pointermove', (e) => {
    if (e.pointerId !== padTouch) return;
    e.stopPropagation();
    const dx = Math.max(-maxR, Math.min(maxR, e.clientX - cx));
    const dy = Math.max(-maxR, Math.min(maxR, e.clientY - cy));
    if (knob) knob.style.transform = `translate(${dx}px, ${dy}px)`;
    controller.setMobileMove(dx / maxR, -dy / maxR);
  });
  const endPad = (e) => {
    if (e.pointerId !== padTouch) return;
    padTouch = null;
    if (knob) knob.style.transform = 'translate(0px, 0px)';
    controller.setMobileMove(0, 0);
  };
  mobilePad.addEventListener('pointerup', endPad);
  mobilePad.addEventListener('pointercancel', endPad);
  mobilePad.addEventListener('lostpointercapture',endPad);
}

for(const [button,sign] of [[mobileJumpBtn,1],[mobileElevatorBtn,-1]]){
  button.addEventListener('pointerdown',e=>{
    e.stopPropagation();e.preventDefault();
    button.setPointerCapture(e.pointerId);
    if(controller.getState().mode==='human'){
      if(sign>0)controller.jump();else controller.useElevator();
    }else controller.setMobileLift(sign);
  });
  for(const action of ['pointerup','pointercancel','lostpointercapture'])
    button.addEventListener(action,()=>controller.setMobileLift(0));
}

/* ------------------------------------------------------------------ resize */
function onResize() {
  isMobile=touchDevice()||innerWidth<=640;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  const view=controller.getState().view;
  if(view)controller.goToViewpoint(view,true);
  setQuality(quality);
}
window.addEventListener('resize', onResize);

setQuality(quality);
setTime(Object.hasOwn(TIME_MODES,params.get('time')) ? params.get('time') : 'day');
if(Object.hasOwn(VIEWPOINTS,params.get('view')))controller.goToViewpoint(params.get('view'),true);

// CC0 park HDR used only as reflected radiance, not as a literal view of Uralsk.
loadHDR('./assets/hdri/turning_area_1k.hdr',pmrem)
  .then(hdr=>{ outdoorHdrRT=hdr.renderTarget; applyEnvironment(); })
  .catch(()=>{})
  .finally(()=>{assetsReady=true;renderer.shadowMap.needsUpdate=true;});

/* -------------------------------------------------------------------- loop */
const flagMeshes = [];
if (flagGroup) {
  flagGroup.traverse((o) => {
    if (o.isMesh && o.userData.wave !== undefined) {
      o.userData.baseZ = Float32Array.from(o.geometry.attributes.position.array);
      flagMeshes.push(o);
    }
  });
}

const started = performance.now();
let lastT = started;
let elapsed = 0;
let lastDraw=-Infinity;
const lastView=new THREE.Matrix4(), lastProjection=new THREE.Matrix4();
let drawCount=0;

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.max(0, Math.min(0.05, (now - lastT) / 1000));
  lastT = now;
  elapsed += dt;
  // Avoid showing black PBR placeholders or an unplanted square on a cold
  // connection. Keep the photographed viewpoint on screen while data arrives.
  if(!drawCount && !(firstAssetsLoaded && assetsReady) && !previewRequested){
    if(earlyView && now-started>8000)earlyView.hidden=false;
    if(now-started<60000)return;
  }

  if(!modelInfo.open)controller.update(dt);

  const nowIndoor = isCameraIndoors(camera.position);
  const c=camera.position;
  scene.fog.density=TIME_MODES[timeKey].fogD*(1-.405*THREE.MathUtils.smoothstep(c.y,45,144));
  const nearDoors=Math.abs(c.x)<11.3&&c.z>3&&c.z<33&&c.y<6;
  showInteriors(nowIndoor || nearDoors);
  sky.mesh.position.copy(c);
  if(nowIndoor!==lastIndoor){
    applyEnvironment();
    syncUI();
  }

  // Interior update (pass player position for proximity interactions)
  if (interiorUpdate && interior?.visible) {
    const playerPos = controller.getState().mode==='human' ? controller.getPlayerPos() : null;
    if(interiorUpdate(dt, playerPos))invalidate();
  }

  // A still camera shouldn't run the GPU flat out. Keep controls responsive,
  // and only throttle a stationary scene with small ambient animations.
  camera.updateMatrix();
  const moved=!lastView.equals(camera.matrix)||!lastProjection.equals(camera.projectionMatrix);
  if(!dirty && !moved && !renderer.shadowMap.needsUpdate) {
    if(reducedMotion||lastIndoor||document.hidden||modelInfo.open)return;
    if(now-lastDraw < (interior?.visible ? 32 : 48)) return;
  }
  lastView.copy(camera.matrix);
  lastProjection.copy(camera.projectionMatrix);
  lastDraw=now;
  dirty=false;
  drawCount++;

  // Subtle cloth wave on flags
  if (!reducedMotion && flagMeshes.length) {
    for (const f of flagMeshes) {
      const pos = f.geometry.attributes.position;
      const base = f.userData.baseZ;
      const ph = f.userData.wave + elapsed * 3.1;
      for (let i = 0; i < pos.count; i++) {
        const u = (pos.getX(i) + 1.3) / 2.6;
        pos.setZ(i, base[i * 3 + 2] + Math.sin(u * 6.2 - ph) * 0.14 * u);
      }
      pos.needsUpdate = true;
      f.geometry.computeVertexNormals();
    }
  }

  renderer.info.reset();
  if(composer && quality==='high') composer.render(dt);
  else renderer.render(scene,camera);
  if(capturePending)saveFrame();
  if(!window.__ready) {
    window.__ready=true;
    if(loader){
      loader.classList.add('done');
      setTimeout(()=>loader.remove(),420);
    }
  }
}

// Expose automation & diagnostic API
window.__app = {
  setMode: (m, o) => controller.setMode(m, o),
  setTime: (k) => setTime(k),
  setSeason: (k) => setSeason(k),
  setQuality: (q) => setQuality(q),
  setTour: (v) => controller.setTour(v),
  goTo: (id, instant = true) => controller.goToViewpoint(id, instant),
  look: (px, py, pz, tx, ty, tz) => controller.lookAt(px, py, pz, tx, ty, tz),
  setHumanPose: (x, y, z, yaw, pitch, speed = 0) => controller.setHumanPose(x, y, z, yaw, pitch, speed),
  viewpoints: Object.keys(VIEWPOINTS),
  stats: () => ({
    assetsReady:assetsReady && firstAssetsLoaded, drawCount, postprocessing:!!composer&&quality==='high',
    view:controller.getState().view, tour:controller.getState().tour,
    camera:camera.position.toArray(), indoor:lastIndoor, insideModel:!!interior?.visible,
    calls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
    geometries: renderer.info.memory.geometries,
    textures: renderer.info.memory.textures,
    mode: controller.getState().mode,
    time: timeKey, season:season.get(),
    quality,
  }),
};

requestAnimationFrame(animate);
