/* Public-facing architectural setting. Landscaping, cars and street furniture
 * are illustrative, not survey data. No surrounding buildings are inferred. */

import * as THREE from 'three';
import { Batch, LAYOUT, TEX, mulberry32, fbm, cachedMaterial, loadGLB, prepareModel } from './core.js';

const S = LAYOUT.site;

function groundY(x, z) {
  const d = Math.hypot(x, z - 10);
  const roll = Math.min(2,Math.max(0,d-74)*.018)+(fbm(x*.02+5,z*.02,3)-.5)*Math.min(4,Math.max(0,d-60)*.063);
  return roll - 0.06;
}

/* ---------------------------------------------------------------- ground */
function ground(scene, M) {
  const g = new THREE.PlaneGeometry(S.x1 - S.x0, S.z1 - S.z0, 96, 96);
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + (S.x0 + S.x1) / 2;
    const z = pos.getZ(i) + (S.z0 + S.z1) / 2;
    // Non-linear edge spacing leaves the plaza flat but carries the distant
    // terrain beyond the haze, even from a high aerial view.
    const expand=v=>Math.sign(v)*Math.max(0,Math.abs(v)-85)**2*.72;
    const u=x+expand(x), v=z+expand(z);
    pos.setXYZ(i,u-(S.x0+S.x1)*.5,groundY(u,v),v-(S.z0+S.z1)*.5);
    g.attributes.uv.setXY(i,u/(S.x1-S.x0),-v/(S.z1-S.z0));
  }
  g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, M.grass);
  mesh.receiveShadow = true;
  mesh.position.set((S.x0 + S.x1) / 2, 0, (S.z0 + S.z1) / 2);
  scene.add(mesh);
  return mesh;
}

/* ------------------------------------------------------------ forecourt */
function forecourt(batch, M) {
  // Terracotta-pink brick paved plaza (as in the photos)
  batch.box(M.paver, 62, 0.11, 34, 0, 0.04, 26);
  // Inner walkway with slightly different paver tone
  batch.box(M.brick, 16, 0.12, 26, 0, 0.045, 22);
  // Kerbs — dark granite
  for (const [x, z, w, d] of [[0, 43.5, 62, 0.5], [-31, 26, 0.5, 35], [31, 26, 0.5, 35]]) {
    batch.box(M.graniteDark, w, 0.26, d, x, 0.13, z);
  }
  // Drive and parking area
  batch.box(M.asphalt, 70, 0.08, 26, 42, 0.02, -46);
  batch.box(M.paver, 6, 0.09, 26, 6, 0.025, -46);
  // Parking bay markings
  for (let i = 0; i < 14; i++) {
    batch.box(M.stone, 0.12, 0.02, 5, 14 + i * 2.9, 0.07, -46);
  }
  // Street
  batch.box(M.asphalt, 260, 0.06, 14, 0, 0.0, 62);
  batch.box(M.paver, 260, 0.1, 3.2, 0, 0.04, 53.5);
  // Dashed centre line
  for (let i = -11; i <= 11; i++) batch.box(M.stone, 3.4, 0.02, 0.22, i * 11, 0.04, 62);
}

// Winter leaf loss exposed the coarse end points of the summer GLB.
// Grow the fine twig silhouette from its own highest outer branch samples.
function winterTwigs(scene,bark,transforms){
  const p=bark.attributes.position, samples=new Map(), coords=[];
  const rand=mulberry32(7289);
  for(let i=0;i<p.count;i++){
    const v=new THREE.Vector3().fromBufferAttribute(p,i);
    if(v.y<4.5)continue;
    const key=Math.floor((Math.atan2(v.x,v.z)+Math.PI)*2.4)+'/'+Math.floor(v.y/1.36);
    const prev=samples.get(key);
    if(!prev||Math.hypot(v.x,v.z)>Math.hypot(prev.x,prev.z))samples.set(key,v);
  }
  const tips=Array.from(samples.values()).filter(v=>v.x*v.x+v.z*v.z>.21||v.y>9.5);
  const branch=(a,az,len,depth)=>{
    const b=a.clone().add(new THREE.Vector3(Math.sin(az)*len*.79,(.32+rand()*.79)*len,Math.cos(az)*len*.79));
    coords.push(a.x,a.y,a.z,b.x,b.y,b.z);
    if(depth){
      branch(b,az+.15+rand()*.59,len*(.58+rand()*.18),depth-1);
      branch(b,az-.19-rand()*.63,len*(.55+rand()*.19),depth-1);
    }
  };
  for(const tree of transforms){
    for(const tip of tips){
      const start=tip.clone().applyMatrix4(tree.matrix);
      const bearing=Math.atan2(tip.x,tip.z)+tree.angle;
      branch(start,bearing,.52+rand()*.51,tree.close?3:1);
      if(tree.close)branch(start,bearing+.47,.42+rand()*.35,2);
    }
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(coords,3));
  const twigs=new THREE.LineSegments(g,new THREE.LineBasicMaterial({color:0x40362f,transparent:true,opacity:.65,depthWrite:false}));
  twigs.name='Winter twigs';
  scene.add(twigs);
}

/** Tree assets from the original project. The supplied spruce GLB only has one
 * tier of extremely open branch cards, so use a second rotated crown. Keep
 * scale/rotation identical across bark, foliage and the contact decal. */
function plant(scene, asset, positions, { fir=false, close=false }={}) {
  const root=asset.scene;
  root.updateMatrixWorld(true);
  const bounds=new THREE.Box3().setFromObject(root);
  const unitHeight=1 / Math.max(.01,bounds.max.y-bounds.min.y);
  const trs=new THREE.Object3D();
  root.traverse(node=>{
    if(!node.isMesh || !node.geometry)return;
    const geometry=node.geometry.clone().applyMatrix4(node.matrixWorld);
    const src=Array.isArray(node.material)?node.material[0]:node.material;
    const foliage=/foliage|leaf|needle|leaves/i.test(src.name)||!!src.transparent||!!src.alphaMap;
    // Smooth alpha edges survive distant mip levels; avoid transparent sort artifacts.
    const mat=new THREE.MeshStandardMaterial({
      name:fir ? (foliage ? 'Spruce needles':'Spruce bark') : (foliage?'Summer canopy':'Birch bark'),
      map:src.map, normalMap:close ? src.normalMap : null,
      normalScale:new THREE.Vector2(.36,.36), alphaMap:src.alphaMap,
      alphaTest:foliage ? fir ? .082 : .26 : 0,
      side:foliage?THREE.DoubleSide:THREE.FrontSide,
      color:foliage ? fir?0xc2dcf3:0xc6d4b4 : 0xa9a299,
      roughness:.925, envMapIntensity:.35, flatShading:false,
    });
    if(foliage&&mat.map)mat.map.anisotropy=4;
    if(fir&&foliage){
      // The original needle texture is dark and saturated. Recover a glaucous,
      // slightly frosted blue-green surface while retaining the alpha silhouette.
      mat.customProgramCacheKey=()=> 'glaucous-spruce';
      mat.onBeforeCompile=shader=>{
        shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
          #include <map_fragment>
          float leafL=dot(diffuseColor.rgb,vec3(.22,.69,.09));
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,1.05,1.21)*leafL,.58)*1.85+vec3(.009,.019,.026);
        `);
      };
    }
    const layers=foliage&&fir?(close?4:2):1;
    const obj=new THREE.InstancedMesh(geometry,mat,positions.length*layers);
    obj.castShadow=close;
    obj.receiveShadow=true;
    obj.name=mat.name;
    let i=0;
    const twigs=[];
    for(const tree of positions) {
      for(let level=0;level<layers;level++){
        const sc=unitHeight*tree.h;
        const sw=fir ? sc*(close?.66:.78)*(1-.069*level) : sc;
        const sh=sc*(1-.049*level);
        trs.position.set(tree.x,tree.y-bounds.min.y*sh-.07,tree.z);
        trs.rotation.set(0,tree.angle+level*2.384,0);
        trs.scale.set(sw,sh,sw);
        trs.updateMatrix();
        obj.setMatrixAt(i,trs.matrix);
        if(!fir&&!foliage)twigs.push({matrix:trs.matrix.clone(),angle:tree.angle,close:Math.hypot(tree.x,tree.z)<43});
        obj.setColorAt(i,new THREE.Color().setScalar(tree.tint*(level%2?.86:1)));
        ++i;
      }
    }
    if(twigs.length)winterTwigs(scene,geometry,twigs);
    obj.instanceMatrix.needsUpdate=true;
    scene.add(obj);
  });
  window.dispatchEvent(new Event('model-ready'));
}

/** Approximate landscaping, not a surveyed site plan. */
function trees(scene,M,colliders){
  const rnd=mulberry32(412);
  const plot=(x,z,h,y=groundY(x,z))=>({x,z,y,h,tint:.79+rnd()*.28,angle:rnd()*2*Math.PI});
  const close=[
    [-11.6,14.2,7.65],[-16.45,12.0,6.85],[-22.65,12.1,8.2],[-28.2,12.05,6.55],
    [11.7,14.2,7.5],[15.85,12.0,6.1],[20.6,12.05,8.35],[26.0,12.15,6.7],
    [-27.5,24.4,6.8],[27.5,24.4,7.7]
  ].map(([x,z,h])=>plot(x,z,h,.215));
  const firs=[], birches=[];
  for(let i=0;i<12;i++){
    const x=-57+i*9.9+rnd()*2;
    firs.push(plot(x,-65-rnd()*6,8+rnd()*4));
    birches.push(plot(x+3,-74+rnd()*4,9+rnd()*5));
  }
  for(const side of [-1,1]){
    for(let i=0;i<9;i++){
      const z=-44+i*10.15+rnd()*2;
      birches.push(plot(side*(49+rnd()*3),z,8.5+rnd()*5));
      if(i%2===0)firs.push(plot(side*(43+rnd()*3),z+4.8,7+rnd()*3.5));
    }
    for(let i=0;i<5;i++)birches.push(plot(side*(16+9.5*i),49+rnd(),6.8+rnd()*4.2));
  }
  // Isolated trunks frame the rear bay without a camera passing through leaves.
  for(const [x,z,h] of [[-31,-20,9.6],[-8,-26,9.1],[34,-8,10.4],[-37,34,9.2]])birches.push(plot(x,z,h));
  loadGLB('./assets/models/tree_spruce.glb').then(gltf=>{
    plant(scene,gltf,close,{fir:true,close:true});
    plant(scene,gltf,firs,{fir:true});
  }).catch(err=>console.warn('Spruce unavailable',err));
  loadGLB('./assets/models/tree_birch.glb').then(gltf=>plant(scene,gltf,birches))
    .catch(err=>console.warn('Birch unavailable',err));

  const b=new Batch();
  const soil=cachedMaterial({color:0x463029,roughness:1});
  const edging=cachedMaterial({color:0x89796f,roughness:.91});
  const gradient=document.createElement('canvas');
  gradient.width=gradient.height=128;
  const ctx=gradient.getContext('2d');
  const occlusion=ctx.createRadialGradient(64,64,0,64,64,64);
  occlusion.addColorStop(0,'rgba(15,18,24,.66)');
  occlusion.addColorStop(.4,'rgba(16,18,24,.27)');
  occlusion.addColorStop(1,'rgba(20,20,28,0)');
  ctx.fillStyle=occlusion;
  ctx.fillRect(0,0,128,128);
  const shade=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(gradient),transparent:true,depthWrite:false,toneMapped:false});
  const groundShadows=new Batch();
  for(const {x,z,h} of close){
    const r=h*.195;
    b.cyl(edging,r+.085,r+.105,.174,36,x,.16,z);
    b.cyl(soil,r,r,.18,36,x,.162,z);
    groundShadows.plane(shade,r*3.3,r*3.3,x,.111,z,0,-Math.PI/2);
    groundShadows.plane(shade,r*2,r*2,x,.255,z,0,-Math.PI/2);
    colliders.push({type:'circle',x,z,r:r*.67,y0:0,y1:h});
  }
  const wood=cachedMaterial({color:0x9a7354,map:TEX.wood().map,roughness:.66});
  for(const [x,z,angle] of [[-20,35,Math.PI],[18,35,Math.PI],[-25,25,Math.PI/2],[25,25,-Math.PI/2]]){
    const tr=new THREE.Matrix4().makeRotationY(angle).setPosition(x,.1,z);
    b.setParent(tr);
    for(let n=0;n<5;n++)b.box(wood,1.87,.044,.095,0,.434,n*.108-.216);
    for(let n=0;n<3;n++)b.box(wood,1.87,.103,.045,0,.61+n*.122,-.24-n*.021,0,-.177);
    for(const sign of [-1,1]){
      const u=sign*.69;
      b.box(M.metalDark,.072,.072,.51,u,.377,0);
      b.box(M.metalDark,.058,.616,.057,u,.653,-.293,0,-.177);
      for(const v of [-.178,.178]){
        b.box(M.metalDark,.068,.346,.073,u,.173,v);
        b.box(M.metalDark,.109,.018,.13,u,.018,v);
      }
    }
    b.setParent(null);
    groundShadows.plane(shade,2.65,1.48,x,.111,z,angle,-Math.PI/2);
    colliders.push({type:'circle',x,z,r:.7,y0:0,y1:.97});
  }
  groundShadows.build(scene,{cast:false,receive:false,name:'tree-and-seat-contact'});
  b.build(scene,{cast:true,receive:true,name:'landscaping'});
  return close;
}

/* ---------------------------------------------------------------- lamps */
/* Classic park lamps with white glass globe */
function lamps(scene, M, nightLights) {
  const pts = [[-16.3,25.8],[17.6,26.8],[-23,36],[23,38],[-8.8,43.8],[8.8,43.8]];
  pts.push([-34, 12], [34, 12], [-40, -20], [40, -20], [-40, -50], [40, -50]);

  const globeMat = M.parkLampGlobe || cachedMaterial({
    color: 0xfff8ee, emissive: 0xfff0d0, emissiveIntensity: 0.25,
    roughness: 0.3, transparent: true, opacity: 0.85,
  });
  if (!M.parkLampGlobe) M.parkLampGlobe = globeMat;

  const batch = new Batch();
  for (const [x, z] of pts) {
    batch.cyl(M.metalDark, 0.055, 0.1, 4.0, 8, x, 2.0, z);
    batch.cyl(M.metalDark, 0.22, 0.28, 0.3, 10, x, 0.15, z);
    batch.box(M.metalDark, 0.4, 0.08, 0.4, x, 0.04, z);
    batch.cyl(M.metalDark, 0.14, 0.18, 0.12, 8, x, 4.06, z);
    const sphere = new THREE.SphereGeometry(0.22, 12, 8);
    batch.add(sphere, globeMat, new THREE.Matrix4().makeTranslation(x, 4.28, z));
    batch.cyl(M.metalDark, 0.03, 0.06, 0.1, 6, x, 4.55, z);
  }
  batch.build(scene, { cast: true, receive: false, name: 'lamps' });

  for (let i = 0; i < 4; i++) {
    const [x, z] = pts[i];
    const l = new THREE.PointLight(0xffd9a0, 0, 18, 2);
    l.position.set(x, 4.2, z);
    scene.add(l);
    nightLights.push(l);
  }
}

/* ----------------------------------------------------------------- cars */
function parking(scene) {
  const colors = [0x242830, 0x9aa0a8, 0xc8ccd2, 0x1b2b3d, 0x5c1a1e, 0xebebe8, 0x26435e, 0x45494e];
  const rnd = mulberry32(9);
  const group = new THREE.Group();
  group.name = 'cars';
  scene.add(group);

  Promise.all([
    loadGLB('./assets/models/car_sedan.glb'),
    loadGLB('./assets/models/car_suv.glb'),
  ]).then(([sedanGltf, suvGltf]) => {
    for (let i = 0; i < 10; i++) {
      if (i === 5) continue; // leave one open stall naturally
      const isSUV = rnd() > 0.45;
      const gltf = isSUV ? suvGltf : sedanGltf;
      const col = colors[Math.floor(rnd() * colors.length)];
      const car = prepareModel(gltf.scene.clone(true), {
        groundY: 0.06,
        centerXZ: true,
        cloneMaterials: true,
        envMapIntensity: 1.15,
        onMesh(obj) {
          const mat = obj.material;
          if (!mat) return;
          if (mat.name === 'CarPaint') {
            mat.color.setHex(col);
            mat.metalness = 0.65;
            mat.roughness = 0.24;
            mat.envMapIntensity = 1.35;
          } else if (mat.name === 'CarGlass') {
            mat.color.setHex(0x18202a);
            mat.metalness = 0.25;
            mat.roughness = 0.06;
            mat.envMapIntensity = 1.5;
          } else if (mat.name === 'CarRim') {
            mat.metalness = 0.9;
            mat.roughness = 0.18;
            mat.envMapIntensity = 1.45;
          } else if (mat.name === 'Headlight' || mat.name === 'Taillight') {
            mat.emissiveIntensity = 0.25;
          }
        },
      });
      const x = 14 + i * 2.9 + 1.45;
      const z = -46 + (rnd() - 0.5) * 0.45;
      car.position.x = x;
      car.position.z = z;
      car.rotation.y = (rnd() > 0.25 ? 0 : Math.PI) + (rnd() - 0.5) * 0.06;
      group.add(car);
    }
  }).catch(() => {});

  return group;
}

/* --------------------------------------------------------------- flags */
function flags(scene, M) {
  const group = new THREE.Group();

  // 3 different flag textures: RK, QazaqGaz, ICA
  function makeFlagTex(drawFn) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 320;
    const x = c.getContext('2d');
    drawFn(x, c.width, c.height);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  const rkTex = new THREE.TextureLoader().load('./assets/flag-kz.svg');
  rkTex.colorSpace=THREE.SRGBColorSpace;
  rkTex.anisotropy=4;
  const qgTex = makeFlagTex((x, w, h) => {
    // QazaqGaz corporate flag
    x.fillStyle = '#004a8a'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = 'bold 56px Arial'; x.fillText('QazaqGaz', w / 2, h / 2);
  });

  const icaTex = makeFlagTex((x, w, h) => {
    // ICA corporate flag
    x.fillStyle = '#0066aa'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = 'bold 72px Arial'; x.fillText('ICA', w / 2, h / 2 - 10);
    x.font = '24px Arial'; x.fillText('Интергаз Центральная Азия', w / 2, h / 2 + 40);
  });

  const textures = [rkTex,qgTex,icaTex];
  // Use the same correct cloth on the table flags in the presentation rooms.
  M.flagTextures=textures;
  const poleMat = M.metalWhite;

  for (let i = 0; i < 3; i++) {
    const px = -30 + i * 5.4, pz = 39;
    const flagMat = new THREE.MeshStandardMaterial({ map: textures[i], side: THREE.DoubleSide, roughness: 0.85 });

    // Pole
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.07, 10, 10), poleMat);
    pole.position.set(px, 5, pz);
    pole.castShadow = true;
    group.add(pole);
    // Pole base
    const poleBase = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.4, 10), M.stone);
    poleBase.position.set(px, 0.2, pz);
    group.add(poleBase);
    // Pole finial (ball top)
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), M.chrome);
    finial.position.set(px, 10.08, pz);
    group.add(finial);

    // Flag cloth with gentle curl
    const geo = new THREE.PlaneGeometry(2.6, i===0?1.30:1.625, 22, 10);
    const p = geo.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const u = (p.getX(k) + 1.3) / 2.6;
      p.setZ(k, Math.sin(u * Math.PI * 2.2) * 0.16 * u);
    }
    geo.computeVertexNormals();
    const flag = new THREE.Mesh(geo, flagMat);
    flag.position.set(px + 1.32, 8.9, pz);
    flag.castShadow = true;
    flag.userData.wave = i * 1.7;
    group.add(flag);
  }
  scene.add(group);
  return group;
}

/* --------------------------------------------------------------- assemble */
export function buildSite(scene, M, nightLights, colliders) {
  ground(scene, M);
  const batch = new Batch();
  forecourt(batch, M);
  // Forecourt edges remain open and illustrative. No access-control layout.
  batch.build(scene, { cast: true, receive: true, name: 'site' });

  const spruceBeds=trees(scene,M,colliders);
  colliders.push({type:'floorRect',x0:-31,x1:31,z0:9,z1:43,y:.10});
  lamps(scene, M, nightLights);
  parking(scene, M);
  const flagGroup = flags(scene, M);

  return { flagGroup, spruceBeds };
}
