/* Exterior study of the public forecourt. The main planting groups, paving,
 * lamp and flag lines are estimated from overlapping street-level views.
 * Dimensions, individual plants, parked vehicles and unseen paths are illustrative. */
import * as THREE from 'three';
import { Batch, LAYOUT, TEX, mulberry32, fbm, cachedMaterial, loadGLB, prepareModel, mergeAll } from './core.js';
import { buildGardens } from './gardens.js';
import { buildDistrict } from './district.js';

const S = LAYOUT.site;
const streetAngle=Math.atan2(.43537,.90025);
const cs=Math.cos(streetAngle), sn=Math.sin(streetAngle);
const street=(u,v)=>[cs*u+sn*v, -sn*u+cs*v];

function groundY(x,z) {
  // The ground of the entire mapped district is coplanar. Undulations belong
  // only on the distant terrain, outside buildings, roads and the boulevard.
  const edge=Math.max(0,Math.max(Math.abs(x),Math.abs(z))-260);
  return Math.min(6,edge*.046)*(.37+.8*fbm(x*.013,z*.013,4));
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
    const expand=v=>Math.sign(v)*Math.max(0,Math.abs(v)-247)**2*.48;
    const u=x+expand(x), v=z+expand(z);
    pos.setXYZ(i,u-(S.x0+S.x1)*.5,groundY(u,v),v-(S.z0+S.z1)*.5);
    g.attributes.uv.setXY(i,u/6.8,-v/6.8);
  }
  g.computeVertexNormals();
  // Six-metre repeats keep the turf fine at eye level instead of stretching
  // a single lawn texture across the whole district.
  M.grass.color.setRGB(2.10,1.56,.91);
  M.grass.bumpScale=.061;
  const mesh = new THREE.Mesh(g, M.grass);
  mesh.receiveShadow = true;
  mesh.position.set((S.x0 + S.x1) / 2, 0, (S.z0 + S.z1) / 2);
  scene.add(mesh);
  return mesh;
}


/* Rose-coloured interlocking pavers in a stretcher bond. The city walkways
 * retain their own grey fan paving. A shared relief map catches raking light. */
function pavingMaterial(M) {
  const random=mulberry32(914);
  const surface=document.createElement('canvas');
  surface.width=surface.height=512;
  const ctx=surface.getContext('2d');
  ctx.fillStyle='#967367';
  ctx.fillRect(0,0,512,512);
  for(let row=0;row<16;row++){
    for(let col=-1;col<8;col++){
      const x=col*64+(row%2)*32, y=row*32;
      const k=(random()-.5)*25;
      ctx.fillStyle='rgb('+(186+k)+','+(141+k)+','+(129+k)+')';
      ctx.fillRect(x+1,y+1,62,30);
      ctx.fillStyle='#ffe7c940';
      ctx.fillRect(x+1,y+1,62,1);
      ctx.fillStyle='#5a27252e';
      ctx.fillRect(x+1,y+30,62,1);
    }
  }
  const pixels=ctx.getImageData(0,0,512,512);
  for(let i=0;i<pixels.data.length;i+=4){
    const grain=(random()+random()-1)*18;
    for(let k=0;k<3;k++)pixels.data[i+k]+=grain;
  }
  ctx.putImageData(pixels,0,0);
  const map=new THREE.CanvasTexture(surface);
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.anisotropy=8;
  map.colorSpace=THREE.SRGBColorSpace;
  const relief=map.clone();
  relief.colorSpace=THREE.NoColorSpace;
  const m=new THREE.MeshStandardMaterial({
    map,bumpMap:relief,bumpScale:.012,roughness:.91,envMapIntensity:.42,
  });
  m.userData.groundScale=[1.84,1.84];
  M.courtPaver=m;
  return m;
}

function forecourt(scene,M) {
  const pavers=pavingMaterial(M);
  const b=new Batch(), trim=new Batch();
  const kerb=cachedMaterial({color:0xc9b4a4,roughness:.88,map:TEX.stone().map});
  const trimStone=cachedMaterial({color:0xb19483,roughness:.84,map:TEX.stone().map});
  const road=M.asphalt.clone();
  road.color.setRGB(2.64,2.72,3.07);
  road.normalScale.set(.32,.32);
  M.courtAsphalt=road;
  const line=cachedMaterial({color:0xded6c7,roughness:.95});
  function surface(points,mat,y){
    const shape=new THREE.Shape(points.map(([x,z])=>new THREE.Vector2(x,-z)));
    const g=new THREE.ShapeGeometry(shape).rotateX(-Math.PI/2);
    b.add(g,mat,new THREE.Matrix4().makeTranslation(0,y,0));
  }
  function edge(a,c,mat=kerb,width=.13,top=.123) {
    const dx=c[0]-a[0], dz=c[1]-a[1], len=Math.hypot(dx,dz), n=Math.ceil(len/1.2);
    const rot=Math.atan2(-dz,dx);
    for(let i=0;i<n;i++){
      const t=(i+.5)/n;
      trim.box(mat,len/n-.009,top,width,a[0]+dx*t,top/2,a[1]+dz*t,rot);
    }
  }
  function path(a,c,width,y=.063,rims=false){
    const dx=c[0]-a[0], dz=c[1]-a[1], d=Math.hypot(dx,dz);
    const shifted=(p,s)=>[p[0]-s*dz*width/(2*d),p[1]+s*dx*width/(2*d)];
    const pts=[shifted(a,1),shifted(c,1),shifted(c,-1),shifted(a,-1)];
    surface(pts,pavers,y);
    if(rims) for(const s of [-1,1])edge(shifted(a,s),shifted(c,s),kerb,.105,.095);
  }
  // A flared apron, side aisles along the spruce lines and two paths around
  // the rose bed. None of the previous one-piece plaza remains under the lawn.
  surface([[-10.2,11],[10.2,11],[11.6,17.2],[7.8,20.3],[4.5,21.4],[4.5,25.2],
    [-4.5,25.2],[-4.5,21.4],[-7.8,20.3],[-11.6,17.2]],pavers,.082);
  for(const s of [-1,1]){
    const pt=(x,z)=>[s*x,z];
    path(pt(8.2,17.2),pt(s>0?25.15:28.8,s>0?24.94:26.6),2.52,.068,true);
    path(pt(11.48,20.11),pt(13.15,30.86),1.18,.056,true);
    path(pt(3.55,24.4),pt(3.55,28.84),1.55,.073,true);
    edge(pt(4.5,21.4),pt(4.5,24.4));
    edge(pt(4.5,21.4),pt(7.8,20.3));
    edge(pt(2.74,25.21),pt(2.74,28.74),trimStone,.1,.115);
    // Narrow paved strip at the foot of each wing, continuing to the back.
    path(pt(8.7,11.17),pt(24.28,18.03),1.08,.042);
    path(pt(24.15,18.07),pt(29.85,5.46),1.26,.051);
    path(pt(29.5,5.4),pt(8,-4.16),1.38,.054);
    path(pt(8,-4.2),pt(5,-12.34),1.36,.041);
  }
  path([-5.55,-12.3],[5.55,-12.3],1.42,.056);
  path([-.6,-12.32],street(-.54,-25),2.6,.046);
  path([-12.84,29.18],[-4.02,28.73],1.05,.051);
  path([4.02,28.73],[12.82,29.18],1.05,.051);
  path([-4.27,28.63],[4.27,28.63],1.02,.059);
  edge([-2.72,25.22],[2.72,25.22],trimStone,.1,.115);
  edge([-2.72,28.09],[2.72,28.09],trimStone,.1,.115);

  // On the right the offset boundary of the block clips the end of the
  // side path. The street grid continues to the boulevard at the back.
  const world=(pts)=>pts.map(([u,v])=>street(u,v));
  surface(world([[-70,15.45],[-25.35,15.45],[-25.35,32.42],[-69.2,32.42],[-70,31.62]]),road,.035);
  for(const [a,c] of [[[-38.4,15.45],[-25.35,15.45]],[[-70,15.45],[-48,15.45]],
                      [[-25.35,15.45],[-25.35,21.1]],[[-25.35,22.8],[-25.35,32.42]],
                      [[-25.35,32.42],[-69.2,32.42]],[[-70,31.62],[-70,15.45]]])
    edge(street(...a),street(...c),trimStone,.145,.131);
  const tr=new THREE.Matrix4().makeRotationY(streetAngle);
  b.setParent(tr);
  for(let i=0;i<=15;i++){
    const u=-25.5-i*2.77;
    b.box(line,.072,.008,4.66,u,.041,29.9);
    if(i<6||i>9)b.box(line,.072,.008,4.6,u,.041,17.84);
  }
  b.setParent(null);
  // Indicative paving on the less documented sides; no service layouts.
  path(street(-36.59,15.5),street(-36.59,1.82),3.59,.044);
  path(street(-39.5,2.66),street(-39.5,-24.93),3.34,.044);
  path(street(-39.5,-14.8),street(-15.6,-14.8),3.3,.059);
  path(street(-39.5,1.8),street(-32,1.8),2.47,.052);
  path(street(-69,2.1),street(-40,2.1),2.47,.068);
  path(street(-55,2.3),street(-55,15.47),2.54,.054);
  path(street(27.9,-24.85),street(27.9,36.72),2.42,.046);
  path(street(22.8,14.72),street(28,14.72),2.42,.058);
  path(street(-59,32.4),street(-59,34.8),2.46,.068);
  path(street(1.9,25.6),street(1.9,36.17),1.76,.062);
  path([13.13,30.67],street(.18,36.25),1.18,.049);
  path([25.04,24.85],street(12.1,36.2),2.49,.054);
  path([-28.5,26.37],street(-36.8,11.31),2.49,.055);
  b.build(scene,{cast:false,receive:true,name:'forecourt-paving'});
  trim.build(scene,{cast:true,receive:true,name:'kerb-stones'});
}


// Low granite-clad forms on the far side of the forecourt. Only the visible
// stonework and the small pitched canopy are suggested here.
function stoneAccent(scene,M,colliders,ao){
  const b=new Batch();
  const granite=M.granite.clone();
  granite.color.setHex(0xb17869);
  granite.userData.groundScale=[1.94,1.94];
  const light=M.granite.clone();
  light.color.setHex(0xca9481);
  light.userData.groundScale=[1.94,1.94];
  const gold=cachedMaterial({color:0xb38a5b,metalness:.52,roughness:.35});
  const canopy=cachedMaterial({color:0x967963,roughness:.65,metalness:.18});
  const [x,z]=street(-41.67,7.67);
  b.setParent(new THREE.Matrix4().makeRotationY(streetAngle).setPosition(x,0,z));
  b.box(M.graniteDark,6.07,.12,4.37,0,.071,0);
  for(const s of [-1,1]){
    for(let i=0;i<7;i++){
      b.box(i%3?granite:light,.822,.693,.38,(i-3)*.829,.476,1.925*s);
    }
    for(let i=0;i<4;i++){
      b.box(i%2?granite:light,.38,.693,.864,2.71*s,.476,(i-1.5)*.873);
    }
    b.box(light,5.854,.042,.438,0,.842,s*1.925);
    b.box(light,.41,.042,3.43,s*2.71,.842,0);
  }
  b.box(granite,5.13,.55,3.66,0,.364,0);
  ao(x,z,9.64,7.8,.023,streetAngle);
  colliders.push({type:'obb',cx:x,cz:z,ux:cs,uz:-sn,halfW:3.04,halfD:2.19,y0:0,y1:.87});
  const yaw=streetAngle+Math.PI/2;
  const [cx,cz]=street(-31.87,2.46);
  b.setParent(new THREE.Matrix4().makeRotationY(yaw).setPosition(cx,0,cz));
  b.box(granite,3.46,.71,2.52,0,.372,0);
  b.box(light,3.54,.095,2.62,0,.766,0);
  for(const s of [-1,1]){
    for(const side of [-1,1]){
      b.box(gold,.082,1.12,.082,s*1.49,1.36,side*1.14);
      b.box(gold,1.68,.075,.069,s*.789,2.056,side*1.14,0,0,-s*.253);
      b.box(gold,.53,.064,.061,s*.526,2.054,side*1.14,0,0,s*.73);
    }
    b.box(gold,3.55,.072,.076,0,1.87,s*1.14);
    b.box(canopy,1.998,.077,2.96,s*.96,2.074,0,0,0,-s*.253);
    b.box(gold,.079,.38,.086,0,2.053,s*1.14);
  }
  ao(cx,cz,5.89,4.54,.031,yaw);
  colliders.push({type:'obb',cx,cz,ux:Math.cos(yaw),uz:-Math.sin(yaw),halfW:1.79,halfD:1.38,y0:0,y1:2.31});
  b.build(scene,{name:'stone-and-canopy'});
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
 * tier of very open branch cards, so overlap staggered crowns. Keep
 * scale/rotation identical across bark, foliage and the contact decal. */
function plant(scene, asset, positions, { fir=false, close=false }={}) {
  if(!positions.length)return;
  const root=asset.scene;
  root.updateMatrixWorld(true);
  const bounds=new THREE.Box3().setFromObject(root);
  const unitHeight=1 / Math.max(.01,bounds.max.y-bounds.min.y);
  const trs=new THREE.Object3D();
  root.traverse(node=>{
    if(!node.isMesh || !node.geometry)return;
    let geometry=node.geometry.clone().applyMatrix4(node.matrixWorld);
    const src=Array.isArray(node.material)?node.material[0]:node.material;
    const foliage=/foliage|leaf|needle|leaves/i.test(src.name)||!!src.transparent||!!src.alphaMap;
    if(fir&&foliage){
      // Flatten the lower swooping branch cards into separate boughs.
      // The adjustment is radial, so the source UVs stay continuous even
      // when the underlying Draco decoder emits a different vertex order.
      const p=geometry.attributes.position;
      for(let j=0;j<p.count;j++){
        const x=p.getX(j),z=p.getZ(j),y=p.getY(j);
        const r=Math.hypot(x,z),a=Math.atan2(z,x);
        const taper=Math.max(0,Math.min(1,(y-7.3)/4.73));
        const width=(1-.36*taper)*(1+.047*Math.sin(5*a+3*y));
        const sag=Math.min(1.86,r*(.333+.085*Math.cos(2*a+y*.37)))*(1-taper);
        const wind=(.22*Math.sin(a*3+y*1.11)+.13*Math.cos(a*7-y*.82))*Math.min(1,r);
        p.setXYZ(j,x*width,Math.max(.184,y-sag+wind),z*width);
      }
      geometry.computeBoundingSphere();
    }
    const branchTemplate=geometry;
    if(fir&&!foliage&&!close){
      // Short-lived distant detail costs more triangles than the entire
      // building. A single tapered stem is sufficient behind the needles.
      geometry=new THREE.CylinderGeometry(.038,.251,11.43,7,1,true).translate(0,5.61,0);
    }else if(!fir&&!foliage&&!close){
      // A low-cost skeleton under the distant deciduous canopy. Actual
      // branch tips from the original mesh guide the fork directions.
      const p=branchTemplate.attributes.position;
      const stem=new THREE.CylinderGeometry(.068,.181,9.48,7,2,true).translate(0,4.69,0);
      const ribs=[stem.toNonIndexed()], rays=new Map();
      for(let j=0;j<p.count;j++){
        const v=new THREE.Vector3().fromBufferAttribute(p,j);
        if(v.y<5.8)continue;
        const a=Math.round(Math.atan2(v.x,v.z)*1.38)+'/'+Math.floor(v.y/2.7);
        const old=rays.get(a);
        if(!old||v.x*v.x+v.z*v.z>old.x*old.x+old.z*old.z)rays.set(a,v);
      }
      const up=new THREE.Vector3(0,1,0);
      for(const v of rays.values()){
        const a=new THREE.Vector3(0,Math.max(3.8,v.y-1.63),0);
        const d=v.clone().sub(a);
        const g=new THREE.CylinderGeometry(.016,.067,d.length(),4,1,true);
        g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up,d.normalize()));
        const c=a.lerp(v,.5); g.translate(c.x,c.y,c.z);
        ribs.push(g.toNonIndexed());
      }
      geometry=mergeAll(ribs);
    }
    // Smooth alpha edges survive distant mip levels; avoid transparent sort artifacts.
    const mat=new THREE.MeshStandardMaterial({
      name:fir ? (foliage ? 'Spruce needles':'Spruce bark') : (foliage?'Summer canopy':'Birch bark'),
      map:src.map, normalMap:close ? src.normalMap : null,
      normalScale:new THREE.Vector2(.36,.36), alphaMap:src.alphaMap,
      alphaTest:foliage ? fir ? .108 : .26 : 0,
      side:foliage?THREE.DoubleSide:THREE.FrontSide,
      color:foliage ? fir?0xc2dcf3:0x9daf9f : 0xa9a299,
      roughness:.925, envMapIntensity:.35, flatShading:false,
    });
    if(foliage&&mat.map)mat.map.anisotropy=4;
    const needles={value:0};
    if(fir&&foliage){
      // The original needle texture is dark and saturated. Recover a glaucous,
      // slightly frosted blue-green surface while retaining the alpha silhouette.
      mat.emissive.setHex(0x29332d);
      mat.emissiveIntensity=.83;
      mat.customProgramCacheKey=()=> 'glaucous-spruce-v3';
      mat.onBeforeCompile=shader=>{
        shader.uniforms.needleSnow=needles;
        shader.fragmentShader='uniform float needleSnow;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
          #include <map_fragment>
          float leafL=dot(diffuseColor.rgb,vec3(.22,.69,.09));
          // Dark transparent margins in the original needle atlas bleed
          // into the mip chain. Recover the pigment at reduced resolution.
          float albedo=min(.31,.037+leafL*1.51/max(.19,diffuseColor.a));
          float lightTip=clamp(1.-vMapUv.y,0.,1.);
          diffuseColor.rgb=vec3(.81,1.00,.88)*albedo*(.78+.34*lightTip);
          // Frost collects on the brighter exposed tips, retaining the
          // original alpha silhouette and partially visible dark undersides.
          float rime=smoothstep(.038,.249,albedo)*needleSnow*.74;
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.74,.81,.9),rime);
        `).replace('#include <normal_fragment_maps>',`
          #include <normal_fragment_maps>
          // Blend in the crown normal: a cluster of needles receives sky
          // light even when the supporting card faces directly downward.
          vec3 softUp=(viewMatrix * vec4(0.,1.,0.,0.)).xyz;
          normal=normalize(normal-softUp*.6*dot(normal,softUp)+softUp*.26);
        `);
      };
    }
    const layers=foliage&&fir?(close?3:2):1;
    const obj=new THREE.InstancedMesh(geometry,mat,positions.length*layers);
    obj.castShadow=close;
    obj.receiveShadow=true;
    obj.name=mat.name;
    if(fir&&foliage)obj.userData.needles=needles;
    let i=0;
    const twigs=[];
    for(const tree of positions) {
      for(let level=0;level<layers;level++){
        const sc=unitHeight*tree.h;
        const sw=fir ? sc*(close?.817:.855)*(1-.113*level) : sc*(tree.h>12?1.68:1.28);
        const sh=sc*(1-.036*level);
        trs.position.set(tree.x,tree.y-bounds.min.y*sh-.07,tree.z);
        trs.rotation.set(0,tree.angle+level*2.384,0);
        trs.scale.set(sw,sh,sw);
        trs.updateMatrix();
        obj.setMatrixAt(i,trs.matrix);
        if(!fir&&!foliage)twigs.push({matrix:trs.matrix.clone(),angle:tree.angle,close:Math.hypot(tree.x,tree.z)<43});
        const tint=tree.tint*(level%2?.91:1);
        const colour=fir&&foliage ? (tree.blue ? new THREE.Color(1.21,1.27,1.36) : new THREE.Color(.956,1.11,.74)) : new THREE.Color(1,1,1);
        obj.setColorAt(i,colour.multiplyScalar(tint));
        ++i;
      }
    }
    if(twigs.length)winterTwigs(scene,branchTemplate,twigs);
    obj.instanceMatrix.needsUpdate=true;
    scene.add(obj);
  });
  window.dispatchEvent(new Event('model-ready'));
}


function trees(scene,colliders,urbanTrees,ao) {
  const rnd=mulberry32(412);
  const plot=(x,z,h,blue=false)=>({x,z,y:groundY(x,z),h,blue,tint:.84+rnd()*.24,angle:rnd()*2*Math.PI});
  // Two distinct ranks are visible from the lot. The four central trees
  // stand well forward of the wings, not immediately against the facade.
  const close=[
    [-26.41,20.21,7.01,true],[-23.56,19.56,7.92,true],[-18.9,17.61,7.02,true],
    [-14.15,16.04,4.77,false],[-9.96,13.62,5.47,true],
    [-7.5,24.24,6.52,false],[-5.86,26.69,6.3,true],
    [7.59,23.55,7.02,false],[6.0,26.23,6.2,true],
    [10.15,13.64,5.45,true],[14.1,16.07,5.8,false],[18.99,17.78,6.41,true],
    [23.54,19.53,7.32,true], [2.94,35.51,7.41,true],
  ].map(data=>plot(...data));
  const firs=[], birches=[];
  for(const tree of urbanTrees){
    if(tree.kind==='spruce')firs.push(plot(tree.x,tree.z,tree.h,rnd()<.45));
    else birches.push(plot(tree.x,tree.z,tree.h));
  }
  // Planting outside the photographed groups is approximate; the boulevard
  // is rendered separately with the adjoining buildings and street trees.
  for(const [u,v,h,isFir] of [
    [-34.2,-4.5,7.54],[-31,-11,9.2,1],[-27,-17.8,10.9],[-18,-18,9.5],[-9,-19.5,8.1,1],
    [12.4,-20.65,10.4],[17,-15.8,10.9],[24.7,-14,9.2,1],[23.5,-4.2,8.8],
    [31.5,4.1,15.4],[33.7,14.5,14.1],[36.8,-13.8,15.87],[32.9,-4.8,13.83],
    [38.35,7.89,16.2],[37.83,19.4,14.93],[29.4,24.8,11],[20.9,26.9,9.45],
    [4.3,30,8.32,1],[-2.2,30.4,7.72,1],[-47,7.8,8.21],[-49.7,10,8.3,1],
    [-61,9.17,11.33],[-67.6,7.5,8.51],[-65,-5.2,9.42],[-60,-12.9,8.2,1],
    [-53,-16.52,9.45],[-47.3,-16.55,8.12],[-46.7,-6.3,9.1,1],[-65.2,-19.6,10.8],
  ]){
    const [x,z]=street(u,v);
    (isFir?firs:birches).push(plot(x,z,h,isFir&&rnd()<.6));
  }
  for(const [x,z,h] of [[28.36,18.33,14.7],[31.3,20.2,15.52],[35.24,18.55,13.07],[39.75,16.4,15.94]])
    birches.push(plot(x,z,h));
  loadGLB('./assets/models/tree_spruce.glb').then(gltf=>{
    plant(scene,gltf,close,{fir:true,close:true});
    plant(scene,gltf,firs,{fir:true});
  }).catch(err=>console.warn('Spruce unavailable',err));
  loadGLB('./assets/models/tree_birch.glb').then(gltf=>plant(scene,gltf,birches))
    .catch(err=>console.warn('Birch unavailable',err));

  const b=new Batch();
  const soil=cachedMaterial({color:0x453528,roughness:1});
  for(const {x,z,h} of close){
    const r=h*.135;
    b.cyl(soil,r,r,.019,24,x,.01,z);
    ao(x,z,r*5.2,r*4.8,.027);
    colliders.push({type:'circle',x,z,r:.32,y0:0,y1:h});
  }
  for(const {x,z,h} of [...firs,...birches]){
    ao(x,z,h*.56,h*.52,.013);
    if(Math.hypot(x,z)<70)colliders.push({type:'circle',x,z,r:.24,y0:0,y1:h});
  }
  b.build(scene,{cast:false,receive:true,name:'spruce-roots'});
  return close;
}

// Contact shading also remains present in low-power mode, with shadows off.
function contactBatch(){
  const gradient=document.createElement('canvas');
  gradient.width=gradient.height=128;
  const ctx=gradient.getContext('2d');
  const ramp=ctx.createRadialGradient(64,64,0,64,64,64);
  ramp.addColorStop(0,'rgba(16,18,25,.65)');
  ramp.addColorStop(.4,'rgba(16,18,25,.36)');
  ramp.addColorStop(1,'rgba(20,20,24,0)');
  ctx.fillStyle=ramp;
  ctx.fillRect(0,0,128,128);
  const shade=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(gradient),transparent:true,depthWrite:false,toneMapped:false});
  const batch=new Batch();
  return {
    add:(x,z,w,d,y,ry=0)=>batch.plane(shade,w,d,x,y,z,ry,-Math.PI/2),
    build:scene=>batch.build(scene,{cast:false,receive:false,name:'courtyard-occlusion'}),
  };
}

// Extra trim around the existing two local models, batched by finish. No
// plates, brands, occupants or other identifying details are reproduced.
function carTrim(b,M,suv){
  const bright=M.chrome, ink=M.metalDark;
  const line=cachedMaterial({color:0x17191c,roughness:.33,metalness:.27});
  const ax=suv?.871:.841, roof=suv?.71:.68;
  const low=suv?.922:.8, high=suv?1.64:1.4;
  const f=suv?-1.02:-1.01, back=suv?1.95:1.56;
  const rise=high-low;
  for(const s of [-1,1]){
    const h=Math.hypot(ax-roof,rise);
    b.box(ink,.022,h,.092,s*(ax+roof)/2,(high+low)/2,.41,0,0,s*Math.atan2(ax-roof,rise));
    b.box(bright,.024,.023,back-f,s*ax,low,(back+f)/2);
    const flank=s*(suv?.947:.912);
    for(const z of [-.25,.89]){
      b.box(ink,.015,.027,.218,flank,low-.12,z);
      b.box(bright,.021,.019,.176,flank,low-.108,z);
    }
    b.box(line,.027,.057,2.11,flank,.264,0);
    if(suv)b.box(bright,.046,.038,1.59,s*.623,1.713,.67);
    for(const z of [-1.42,1.42]){
      const x=s*(suv?1.011:.978),y=suv?.37:.34;
      b.add(new THREE.CylinderGeometry(.068,.068,.018,10).rotateZ(Math.PI/2),bright,
        new THREE.Matrix4().makeTranslation(x,y,z));
      for(let j=0;j<5;j++)b.box(ink,.014,.346,.016,x,y,z,0,j*Math.PI/5);
    }
  }
  const stop=cachedMaterial({color:0xaf0912,emissive:0x720408,emissiveIntensity:.42,roughness:.23,metalness:.16});
  const rear=suv?2.319:2.296;
  for(const side of [-1,1]){
    b.box(stop,.33,.134,.025,side*.646,suv?.672:.6,rear+.017);
    b.box(stop,.108,.204,.046,side*.812,suv?.678:.606,rear-.006);
    b.box(bright,.188,.022,.016,side*.607,suv?.664:.593,rear+.03);
    b.box(line,.253,.034,.048,side*.663,suv?.428:.36,rear+.01);
  }
  b.box(ink,1.57,.089,.079,0,suv?.352:.315,rear-.001);
  b.box(bright,1.52,.018,.086,0,suv?.395:.36,rear+.002);
  for(let k=0;k<3;k++)b.box(bright,.89,.014,.016,0,(suv?.455:.4)+k*.044,suv?-2.324:-2.301);
}

function parking(scene,M,colliders,ao){
  const colors=[0x91959a,0x2a343c,0xd3d4d3,0xf2f1e8,0x39475f,0x351f20];
  const rnd=mulberry32(919);
  const group=new THREE.Group();
  group.name='cars';
  scene.add(group);
  // Leave gaps where the three photographic viewpoints look across the lot.
  const cars=[
    [1,0,false,true],[2,2,false,true],[3,3,true,false],
    [4,1,true,false],[5,3,false,true],[9,4,true,false],[10,0,false,false],
    [14,2,false,true],[15,1,false,false],[11,2,false,true,true],[13,5,true,false,true],
  ].map(([i,col,suv,reverse,other])=>{
    const [x,z]=street(-26.885-i*2.77+(rnd()-.5)*.14,(other?17.96:29.74)+(rnd()-.5)*.42);
    const ry=streetAngle+(reverse?Math.PI:0)+(rnd()-.5)*.055;
    ao(x,z,3.21,6.47,.048,ry);
    ao(x,z,2.82,5.83,.049,ry);
    colliders.push({type:'obb',cx:x,cz:z,ux:Math.cos(ry),uz:-Math.sin(ry),halfW:.93,halfD:2.31,y0:0,y1:suv?1.71:1.47});
    return {x,z,ry,col,suv};
  });
  Promise.all([loadGLB('./assets/models/car_sedan.glb'),loadGLB('./assets/models/car_suv.glb')])
    .then(assets=>{
      const b=new Batch(), finishes=new Map();
      const templates=assets.map(gltf=>prepareModel(gltf.scene.clone(true),{centerXZ:true,groundY:.037}));
      for(const {x,z,ry,col,suv} of cars){
        const tr=new THREE.Matrix4().makeRotationY(ry).setPosition(x,0,z);
        b.setParent(tr);
        templates[suv?1:0].traverse(obj=>{
          if(!obj.isMesh)return;
          const src=obj.material, key=src.name==='CarPaint'?'paint'+col:src.name;
          if(!finishes.has(key)){
            const mat=src.clone();
            if(src.name==='CarPaint'){
              mat.color.setHex(colors[col]);
              mat.metalness=.49; mat.roughness=.225; mat.envMapIntensity=1.33;
            } else if(src.name==='CarGlass'){
              mat.color.setHex(0x182633);
              mat.metalness=.48; mat.roughness=.082; mat.envMapIntensity=1.33;
              mat.transparent=false;mat.opacity=1;
            } else if(src.name==='CarRim'){
              mat.metalness=.66; mat.roughness=.26;
            } else if(src.name==='Headlight'||src.name==='Taillight'){
              mat.emissiveIntensity=.16;
            }
            finishes.set(key,mat);
          }
          b.add(obj.geometry,finishes.get(key),obj.matrixWorld);
        });
        b.setParent(tr.setPosition(x,.025,z));
        carTrim(b,M,suv);
      }
      b.setParent(null);
      b.build(group,{name:'parked-vehicles'});
      window.dispatchEvent(new Event('model-ready'));
    }).catch(err=>console.warn('Vehicle models unavailable',err));
}


// Painted approximations of the two historic white corporate banners.
// Table flags depend on this texture order, independent of the outdoor row.
function flags(scene,M,colliders,ao){
  const group=new THREE.Group();
  group.name='flagstaffs';
  const rk=new THREE.TextureLoader().load('./assets/flag-kz.svg');
  rk.colorSpace=THREE.SRGBColorSpace;
  rk.anisotropy=4;
  const corporate=(ica)=>{
    const canvas=document.createElement('canvas');
    canvas.width=768;canvas.height=384;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#f9fafb';
    ctx.fillRect(0,0,768,384);
    ctx.fillStyle='#174b96';
    ctx.textBaseline='middle';
    ctx.textAlign='center';
    if(ica){
      ctx.font='900 italic 198px Arial,sans-serif';
      ctx.fillText('ICA',384,188);
      ctx.fillStyle='#0084bb';
      ctx.fillRect(188,267,386,8);
    }else{
      ctx.font='bold italic 96px Arial,sans-serif';
      ctx.fillText('KazTransGas',436,193,602);
      for(let iy=0;iy<10;iy++) for(let ix=0;ix<10;ix++){
        ctx.beginPath();
        ctx.arc(42+8.8*ix,146+8.8*iy,1.8+Math.sin((ix+iy)*.32)*1.6,0,2*Math.PI);
        ctx.fill();
      }
    }
    const map=new THREE.CanvasTexture(canvas);
    map.colorSpace=THREE.SRGBColorSpace; map.anisotropy=4;
    return map;
  };
  const textures=[rk,corporate(false),corporate(true)];
  M.flagTextures=textures;
  const pole=new Batch();
  const poleMat=M.metalWhite;
  const height=6.49;
  for(let i=0;i<4;i++){
    const x=-4.83+i*.783, z=31.93+i*.119;
    pole.cyl(poleMat,.018,.044,height,12,x,height*.5,z);
    pole.cyl(poleMat,.049,.063,.92,12,x,.46,z);
    pole.cyl(M.chrome,.058,.073,.078,12,x,.042,z);
    pole.cyl(poleMat,.032,.021,.07,10,x,height+.035,z);
    ao(x,z,.75,.64,.011);
    colliders.push({type:'circle',x,z,r:.063,y0:0,y1:height});
    if(i===0)continue; // empty pole at the left edge of the row
    const mat=new THREE.MeshStandardMaterial({map:textures[3-i],side:THREE.DoubleSide,roughness:.87,envMapIntensity:.42});
    // Shared 2.6-wide rest domain for main.js's wind animation. Rotate the
    // hanging cloth away from the neighbouring pole and add a gravity fold.
    const geo=new THREE.PlaneGeometry(2.6,1.3,34,13);
    const pos=geo.attributes.position;
    for(let k=0;k<pos.count;k++){
      const u=(pos.getX(k)+1.3)/2.6, v=pos.getY(k)/1.3;
      pos.setY(k,pos.getY(k)-u*(.51+.25*Math.cos(i*.95))-.21*Math.sin(u*Math.PI)+.08*u*Math.cos(u*6+i));
      pos.setZ(k,u*.14*Math.sin(11*u+2.3*v+i)+.09*Math.sin(21*u+v)*Math.sqrt(u));
    }
    geo.computeVertexNormals();
    const flag=new THREE.Mesh(geo,mat);
    const angle=-1.51+i*.02, scale=i===3?.699:.641;
    flag.scale.setScalar(scale);
    flag.rotation.y=angle;
    flag.position.set(x+(1.3*scale+.026)*Math.cos(angle),height-.85,z-(1.3*scale+.026)*Math.sin(angle));
    flag.castShadow=true;
    flag.userData.wave=i*1.7;
    group.add(flag);
  }
  pole.build(group,{name:'white-flagstaffs'});
  scene.add(group);
  return group;
}

export function buildSite(scene,M,nightLights,colliders) {
  ground(scene,M);
  const urbanTrees=buildDistrict(scene,M,colliders)||[];
  forecourt(scene,M);
  const shade=contactBatch();
  stoneAccent(scene,M,colliders,shade.add);
  const spruceBeds=trees(scene,colliders,urbanTrees,shade.add);
  buildGardens(scene,M,nightLights,colliders,shade.add);
  parking(scene,M,colliders,shade.add);
  const flagGroup=flags(scene,M,colliders,shade.add);
  shade.build(scene);
  colliders.push({type:'floorRect',x0:-9.35,x1:9.35,z0:10,z1:18.85,y:.082});
  colliders.push({type:'floorRect',x0:-4.45,x1:4.45,z0:18.85,z1:25.16,y:.082});
  return {flagGroup,spruceBeds};
}
