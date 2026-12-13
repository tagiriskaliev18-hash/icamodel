/* Public streets around the administrative building. See DISTRICT.md for
 * source, licence and limits. All dimensions in metres. */
import * as THREE from 'three';
import { Batch, cachedMaterial, mulberry32, loadGLB, prepareModel, mergeAll } from './core.js';
import { blocks, streets } from './urban-footprints.js';

const angle = Math.atan2(.43537, .90025);
const c = Math.cos(angle), s = Math.sin(angle);
const world = ([u,v]) => [c*u + s*v, c*v - s*u];

// The longer axes of the city blocks are nearly parallel; plotting streets in
// their own basis keeps the small actual offsets and bends in public outlines.
function axis(points, vertical = false) {
  const i = vertical ? 1 : 0, j = 1-i;
  const chain = [...points].sort((a,b) => a[i]-b[i]);
  return x => {
    let a = chain[0], b = chain[1];
    for (let k=2; k<chain.length && b[i]<x; k++) { a=b; b=chain[k]; }
    return a[j] + (b[j]-a[j])*(x-a[i])/(b[i]-a[i]);
  };
}
const north = axis(streets.north), west = axis(streets.west,true);
const alley = axis(streets.alley);

export function buildDistrict(scene, M, colliders) {
  const district = new THREE.Group();
  district.name = 'Уральск • квартал и аллея';
  district.rotation.y = angle;
  scene.add(district);
  const deck = new Batch(), built = new Batch(), furniture = new Batch();
  const paint = cachedMaterial({color:0xe8e3d5,roughness:.86,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
  const rnd = mulberry32(771098);
  const trees = [];
  function plant(u,v,evergreen = false) {
    const [x,z] = world([u,v]);
    trees.push({x,z,h:evergreen ? 6.8+rnd()*2.9 : 8.3+rnd()*4.5,
      kind:evergreen ? 'spruce':'deciduous'});
  }
  // A strip is aligned to the actual segment rather than a constant city
  // bearing. Vertical offsets separate paving, asphalt, inset and paint.
  function strip(mat,x,z,X,Z,w,top,thick=.065){
    const len=Math.hypot(X-x,Z-z);
    if (len<.025) return;
    const yaw=Math.atan2(z-Z, X-x);
    if (thick===0) deck.plane(mat,len,w,(x+X)/2,top,(z+Z)/2,yaw,-Math.PI/2);
    else deck.box(mat,len+.02,thick,w,(x+X)/2,top-thick/2,(z+Z)/2,yaw);
  }
  function ribbon(mat,curve,vertical,knots,off,w,y,h) {
    const point=t=>vertical?[curve(t)+off,t]:[t,curve(t)+off];
    for(let j=1; j<knots.length; j++)
      strip(mat,...point(knots[j-1]),...point(knots[j]),w,y+j*.0001,h);
  }
  const e2w=[-223.6,-195.7,-114.2,-21.8,147.7,226];
  const n2s=[-234,-146.7,-37.9,53.2,232];
  const side=axis(streets.side,true), east=axis(streets.east,true);
  ribbon(M.asphalt,north,false,e2w,0,8.8,.048);
  ribbon(M.asphalt,west,true,n2s,0,17,.052);
  ribbon(M.asphalt,side,true,[52.9,71.1,229],0,7.2,.046);
  ribbon(M.asphalt,east,true,[-61.8,50.5,211],0,7.2,.044);
  // Public shop aprons and promenades. The carriageway on the west is
  // continuous: the footpaths stop at the kerb, not in the traffic lanes.
  const carPark=streets.parking;
  const [left,far]=carPark[0], [right]=carPark[2];
  strip(M.asphalt,left,far-3.8,right,far-3.8,7.6,.045);
  strip(M.concrete,left,far+.08,right,far+.08,.17,.137,.14);
  for(let i=0;i<=26;i++) {
    const u=left+1+i*2.7;
    strip(paint,u,57.42,u,62.44,.095,.071,0);
  }
  const roadBreaks = (sign) => sign>0 ?
    [[-218,left],[right,-27],[-17,138],[157,221]] :
    [[-218,-62],[-56,-1],[5,138],[157,221]];
  for (const sign of [-1,1]) {
    for(const [a,b] of roadBreaks(sign)) {
      const k=[a,...e2w.filter(t=>t>a&&t<b),b];
      ribbon(M.concrete,north,false,k,sign*4.5,.22,.14,.15);
      ribbon(M.paver,north,false,k,sign*5.8,2.5,.11,.12);
    }
    for(const [a,b] of [[-231,-43],[-31,48],[58,229]]){
      ribbon(M.concrete,west,true,[a,b],sign*8.56,.2,.14,.15);
      ribbon(M.paver,west,true,[a,b],sign*10.2,3.1,.11,.12);
    }
    ribbon(M.paver,side,true,[59,71.1,220],sign*4.85,2.4,.105,.11);
    for(let v=-227;v<226;v+=8) {
      if(Math.abs(v-51)<14 || Math.abs(v+39)<8) continue;
      ribbon(paint,west,true,[v,v+3.8],sign*4.3,.14,.061,0);
    }
  }
  for(let u=-214;u<220;u+=7){
    if(Math.abs(u-146)<16 || Math.abs(u+24)<9) continue;
    ribbon(paint,north,false,[u,u+3],0,.13,.057,0);
  }
  for(const [a,b] of [[-232,-42],[-32,45],[61,230]]){
    for (const off of [-.14,.14]) ribbon(paint,west,true,[a,b],off,.11,.06,0);
  }
  const crossing=(x,z,n,flip=false)=>{
    for(let k=0;k<n;k++){
      const d=(k-(n-1)*.5)*.94;
      deck.plane(paint,flip ? 3.8:.49,flip ? .49:3.8,x+(flip?0:d),.065,z+(flip?d:0),0,-Math.PI/2);
    }
  };
  crossing(134.7,north(134.7),9,true);
  crossing(west(45.6),45.6,17);
  crossing(west(60.8),60.8,17);
  crossing(west(-37.9),-37.9,17);
  crossing(2,north(2),9,true);
  function polyline(mat,points,width,y){
    for(let k=1;k<points.length;k++)
      strip(mat,...points[k-1],...points[k],width,y+k*.0004,y+.015);
  }
  polyline(M.paver,[...streets.sidewalk.slice(0,-2),[138,40.5]],2.4,.104);
  polyline(M.paver,[[157,39.8],[218,39]],2.4,.104);
  polyline(M.paver,[[-202.8,66.2],[-27,70.95]],2.35,.109);
  polyline(M.paver,[[-17.5,71.1],[138,71.68]],2.35,.109);
  polyline(M.brick,streets.bendLink,2.72,.115);
  polyline(M.brick,streets.westLink,2.7,.121);
  const retailApron=(u,v,U,V,mat=M.paving,y=.074)=>{
    strip(mat,u,(v+V)*.5,U,(v+V)*.5,V-v,y,y+.018);
  };
  retailApron(-202,63,-27,77);
  retailApron(-73.7,58,-27,63,M.brick,.076);
  retailApron(-17,59.5,138,77,M.paver,.077);
  retailApron(-136,-57,135,-46.1);
  retailApron(-204,-57,-136,-46.7);
  retailApron(-201,-23,-73,34.5,M.paving,.081);
  retailApron(40.1,-22.5,137,39.7,M.paver,.082);
  retailApron(29,28,41.2,36,M.paving,.078);
  retailApron(-18,67.8,136,69.5,M.brick,.083);
  retailApron(-62,32.38,-56,north(-59)-4.33,M.brick,.082);
  retailApron(-1,35.8,5,north(2)-4.28,M.paver,.088);
  // Two lines of planting punctuated by paved links between the kerbs.
  const cuts=[-138,-74,-41,0,38,66,116];
  for(const band of [[-218,-200.1,-94.9,135.5,138],[156,229]]) {
    ribbon(M.paver,alley,false,band,0,6.2,.106,.12);
    for(const d of [-1,1]) {
      ribbon(M.brick,alley,false,band,d*3.28,.46,.11,.12);
      ribbon(M.concrete,alley,false,band,d*3.56,.16,.123,.13);
    }
  }
  polyline(M.paving,streets.promenadeNorth,2.8,.099);
  polyline(M.paving,streets.promenadeSouth,3.3,.099);
  for(const u of cuts) {
    const v=alley(u);
    strip(M.paver,u,v-11.9,u,-24.65,u===0?5.8:3.8,.125,.13);
  }
  for(let u=-155,k=0;u<134;u+=10.2,k++){
    if(cuts.some(t=>Math.abs(u-t)<3.7)) continue;
    plant(u,alley(u)-6.05+rnd()*.75,k%7===1);
    plant(u+1.3,alley(u)+5.45+rnd()*.82,k%7===4);
  }
  for(let u=-146,k=0;u<134;u+=11.5,k++){
    if ((u>=-25 && u<=9) || Math.abs(u+59)<5) continue;
    plant(u,north(u)-10.1+rnd()*1.65,k%6===0);
  }
  for(const [u,v] of [[-42,65],[23,65],[104,65]]) plant(u,v,true);
  for(let k=0;k<7;k++){
    const u=42.1+rnd()*1.84, v=-19.3+k*6.73+rnd()*.63;
    plant(u,v);
    trees.at(-1).h=14.1+rnd()*3.87;
    deck.cyl(M.grass,2.03,2.23,.16,11,u,.065,v);
  }
  const slots=[0,1,3,4,5,8,10,14,15,17,18,19,22,24].map((i,k) =>
    [left+2.35+i*2.7,59.95+rnd()*.32,(k%4 ? 0:Math.PI)+rnd()*.047-.023,k]);
  publicParking(district,M,deck,slots);
  placeArchitecture(built, M, colliders);
  streetDetails(furniture,M);
  // Offset only the opaque road surfaces so height precision at the far end
  // of the aerial view cannot reveal stripes of terrain through the asphalt.
  for(const mesh of deck.build(district,{name:'Мощение и улицы',cast:false})) {
    if(mesh.material!==M.asphalt) continue;
    const paving=M.asphalt.clone();
    paving.onBeforeCompile=(shader,renderer)=>M.asphalt.onBeforeCompile(shader,renderer);
    paving.customProgramCacheKey=()=>M.asphalt.customProgramCacheKey()+'-quarter';
    paving.polygonOffset=true;
    paving.polygonOffsetFactor=-.18;
    paving.polygonOffsetUnits=-1;
    mesh.material=paving;
  }
  built.build(district,{name:'Уличные фасады',cast:false});
  furniture.build(district,{name:'Сквер'});
  return trees;
}

// Windows, shop glazing and dark lobby doors share two small atlases. A single
// opaque draw call avoids sorting every pane behind the main building's glass.
function glazing(M){
  const board=()=>{
    const c=document.createElement('canvas');
    c.width=c.height=768;
    return c.getContext('2d');
  };
  const a=board(), e=board(), rnd=mulberry32(23809);
  const rect=(ctx,x,y,w,h,col)=>{ctx.fillStyle=col;ctx.fillRect(x,y,w,h);};
  rect(e,0,0,768,768,'#000');
  for(let i=0;i<16;i++){
    const x=i%4*192,y=Math.floor(i/4)*192, shop=i>=8, door=i>=12;
    const framing=shop ? '#394650' : ['#e7ddcc','#f0ebdc','#d1c9bc','#ede9e1'][i%4];
    const lit=i===2 || i===5 || i===6 || (shop && i%4!==3);
    rect(a,x,y,192,192,'#726c62');
    rect(a,x+6,y+6,180,180,framing);
    const cols=door ? 2 : shop ? 3 : i%2+2;
    for(let p=0;p<cols;p++){
      const w=168/cols-5,l=x+14+p*(168/cols),t=y+14;
      const gradient=a.createLinearGradient(l,t,l+9,t+164);
      const blues=['#50697c','#81a0b4','#557288','#71909e','#5c7587','#7493a4'];
      gradient.addColorStop(0,blues[Math.floor(rnd()*blues.length)]);
      gradient.addColorStop(.56,'#49616f');
      gradient.addColorStop(1,shop ? '#253239' : '#32414b');
      rect(a,l,t,w,164,gradient);
      const wall=lit ? '#ffe7b9':'#22242b';
      rect(e,l,t,w,164,wall);
      if(!shop && rnd()<.44) {
        const b=12+rnd()*129;
        rect(a,l,t,w,b,'rgba(213,211,199,.59)');
        for(let d=0;d<b;d+=5) rect(a,l,t+d,w,1,'rgba(48,65,74,.36)');
        rect(e,l,t,w,b,lit ? '#745842':'#000');
      } else {
        rect(a,l+1,t+2,w*.14,162,'rgba(211,226,226,.12)');
        rect(a,l+w*.76,t+2,w*.12,162,'rgba(211,226,226,.08)');
      }
      if(shop||i===1||i===3){
        rect(a,l,t+37,w,4,framing);
        rect(e,l,t+37,w,4,'#000');
      }
      if(door) {
        const px=l+(p===0 ? w-9 : 5);
        rect(a,px,t+85,3,32,'#d6dbda');
        rect(e,px,t+85,3,32,'#000');
      }
      rect(a,l,t,w,5,'rgba(17,27,35,.3)');
    }
    rect(a,x+6,y+6,180,5,'rgba(25,30,35,.5)');
    rect(a,x+4,y+181,184,5,'#f3ede1');
  }
  const texture=ctx=>{
    const t=new THREE.CanvasTexture(ctx.canvas);
    t.colorSpace=THREE.SRGBColorSpace; t.anisotropy=4;
    return t;
  };
  const mat=new THREE.MeshStandardMaterial({map:texture(a),emissiveMap:texture(e),
    roughness:.43,metalness:.14,envMapIntensity:.25,emissive:0xffe3bf,emissiveIntensity:0});
  mat.onBeforeRender=()=>{mat.emissiveIntensity=(M.officePane0?.emissiveIntensity||0)*1.42;};
  return mat;
}


// Weathering, standing joints and repair seams belong to the roof surface,
// not to separate coplanar meshes. Keep the same seasonal shader as the site.
function roofFinish(M, type) {
  const tile=document.createElement('canvas');
  tile.width=tile.height=512;
  const ctx=tile.getContext('2d'),rnd=mulberry32(348+type);
  ctx.fillStyle=['#59626a','#686360','#64686c'][type];
  ctx.fillRect(0,0,512,512);
  const cols=[8,4,5][type],step=512/cols;
  for(let i=0;i<cols;i++){
    const x=i*step;
    ctx.fillStyle='rgba(28,37,47,'+(.03+rnd()*.105)+')';
    ctx.fillRect(x,0,step,512);
    ctx.fillStyle='rgba(20,30,42,.34)';ctx.fillRect(x,0,2.5,512);
    ctx.fillStyle='rgba(238,238,221,.24)';ctx.fillRect(x+3,0,1.8,512);
    const count=type===0?1:type===1?4:2;
    for(let j=0;j<count;j++){
      const y=512*(j+.5*(i%2))/count;
      ctx.fillStyle='rgba(34,33,32,.25)';ctx.fillRect(x,y,step,2);
      ctx.fillStyle='rgba(251,247,230,.14)';ctx.fillRect(x,y+2,step,1);
    }
  }
  for(let i=0;i<4700;i++){
    ctx.fillStyle=rnd()<.48?'rgba(33,36,39,.19)':'rgba(219,210,192,.075)';
    ctx.fillRect(rnd()*512,rnd()*512,1+rnd()*2,1+rnd()*4);
  }
  const map=new THREE.CanvasTexture(tile);
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  map.anisotropy=4;
  map.colorSpace=THREE.SRGBColorSpace;
  const mat=new THREE.MeshStandardMaterial({map,roughness:.84,metalness:.09});
  mat.customProgramCacheKey=()=>M.roof.customProgramCacheKey()+'-quarter';
  mat.onBeforeCompile=(shader,renderer)=>M.roof.onBeforeCompile(shader,renderer);
  mat.userData.groundScale=type===1?[7.6,12.8]:[8.4,11.4];
  return mat;
}

function placeArchitecture(B,M,colliders) {
  const covers=[0,1,2].map(k=>roofFinish(M,k));
  const glass=glazing(M), rnd=mulberry32(563928);
  const tint=(color)=>cachedMaterial({color,roughness:.85,map:M.limestone.map});
  const shadow = new THREE.MeshBasicMaterial({
    color:0x201914,transparent:true,opacity:.2,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2});
  const relief=new Map();
  // One repeatable plaster atlas. Longitudinal variation is kept subtle so
  // distant public elevations do not compete with the actual subject.
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=256;
  const ctx=canvas.getContext('2d');
  const light=ctx.createLinearGradient(0,0,0,256);
  for(const [t,tone] of [[0,'#bebcb6'],[.25,'#f9f8f6'],[.5,'#fafafa'],[.75,'#e4e2dc'],[1,'#aaa49a']])
    light.addColorStop(t,tone);
  ctx.fillStyle=light; ctx.fillRect(0,0,256,256);
  const grain=mulberry32(49201);
  for(let i=0;i<5000;i++) {
    ctx.fillStyle=grain()>.5?'rgba(255,255,255,.06)':'rgba(80,70,60,.044)';
    ctx.fillRect(grain()*256,grain()*256,1+grain()*2,1+grain()*2);
  }
  const stuccoMap=new THREE.CanvasTexture(canvas);
  stuccoMap.wrapS=THREE.RepeatWrapping;
  stuccoMap.colorSpace=THREE.SRGBColorSpace;
  const cream=tint(0xe6d9bf), peach=tint(0xce9b7d), ash=tint(0xadb6b7),
    biscuit=tint(0xd3b184), brick=tint(0x9e634d), sea=tint(0x397079),
    blue=tint(0x435565), slate=tint(0x655953), ivory=tint(0xeee7d8);
  const wallPalette={westCourt:peach,westInn:biscuit,arcade:cream,shops:ash,
    flats:peach,cream:cream,terrace:biscuit,annex:ash,northCorner:cream,
    northHall:biscuit,northShop:ash,eastBay:ivory,cornerKiosk:cream,
    longHall:cream,colonnade:biscuit};
  const detailPalette={westCourt:brick,westInn:slate,northHall:sea,
    northCorner:sea,cornerKiosk:slate,eastBay:blue,colonnade:brick,longHall:blue};
  const id=new THREE.Matrix4();
  for(const [style,floors,,outline] of blocks){
    const compact=style==='flats'||style==='eastBay';
    const step=compact ? 3.06 : 3.53, ground=style==='cornerKiosk'?3.1:3.92;
    const height=ground + step*(floors-1);
    const facade=wallPalette[style]||cream;
    const trim=detailPalette[style] || [brick,slate,blue][Math.floor(rnd()*3)];
    const area=outline.reduce((sum,[x,z],i)=>{
      const [X,Z]=outline[(i+1)%outline.length]; return sum+x*Z-z*X;
    },0);
    const poly=area>0?[...outline].reverse():outline;
    const shape=new THREE.Shape(poly.map(([x,z])=>new THREE.Vector2(x,-z)));
    // Open side walls plus a single cap: no coincident roof triangles at
    // street-to-drone near/far ratios. The gradient is a baked eave/plinth.
    if(!relief.has(facade)){
      const stucco=facade.clone();
      stucco.map=stuccoMap;
      relief.set(facade,stucco);
    }
    const roof=new THREE.ShapeGeometry(shape).rotateX(-Math.PI/2);
    const finish=(Math.floor(Math.abs(poly[0][0]*1.3+poly[0][1]))+floors)%3;
    B.add(roof,covers[finish],id.makeTranslation(0,height,0));
    colliders.push({type:'poly',pts:poly.map(world),y0:0,y1:height+.3});
    for(let k=0;k<poly.length;k++){
      const [x,z]=poly[k], [X,Z]=poly[(k+1)%poly.length];
      const len=Math.hypot(X-x,Z-z);
      if(len<.005) continue;
      const dx=(X-x)/len,dz=(Z-z)/len,yaw=Math.atan2(-dz,dx);
      const at=(t,y,o)=>[x+dx*t-dz*o,y,z+dz*t+dx*o];
      const bar=(m,w,h,d,t,y,o)=>B.box(m,w,h,d,...at(t,y,o),yaw);
      const mid=len/2;
      const range=Math.hypot((x+X)/2,(z+Z)/2);
      const near=range<125;
      const panel=new THREE.PlaneGeometry(len,height,1,4);
      const {position,uv}=panel.attributes;
      const rows=[height,height-.45,height*.5,.88,0];
      for(let i=0;i<position.count;i++){
        const row=i>>1;
        position.setY(i,rows[row]); uv.setX(i,uv.getX(i)*len*.225);
      }
      panel.rotateY(yaw).translate(...at(mid,0,0));
      B.add(panel,relief.get(facade));
      // A contiguous neutral perimeter walk, including the rear of the
      // outlying blocks. Identical world UVs keep each corner continuous.
      if (len>1.18) {
        const width=near?1.67:1.45;
        bar(M.paving,len+2.82,.118,width+.04,mid,.046,width/2-.02);
        if (len>3.2) bar(M.concrete,len+.06,.119,.11,mid,.055,width-.055);
      }
      if (near && len>1.6) {
        B.plane(shadow,len,.58,...at(mid,.119,.28),yaw,-Math.PI/2);
        bar(trim,len,.135,.15,mid,height-.27,.03);
      }
      bar(trim,len+.025,.31,.24,mid,height+.115,.008);
      if(near){
        bar(ivory,len+.1,.105,.36,mid,height+.32,.04);
        bar(slate,len,.45,.14,mid,.225,.02);
      }
      if(len<1.18) continue;
      const shop=style!=='annex' && style!=='flats' && len>5;
      const bay=style==='eastBay';
      const retailBlock=style==='colonnade'||style==='westInn'||style==='longHall';
      if(bay || (compact&&range<170)){
        for(let n=1;n<floors;n++){
          const h=ground+(n-1)*step;
          bar(bay?ivory:cream,len+.025,.145,.26,mid,h-.06,.062);
          if(bay) bar(trim,len,.22,.105,mid,h-.238,.027);
        }
      }
      if(near && len>4.3 && !compact) {
        for(const t of [.19,len-.19]) {
          bar(cream,.34,height-.45,.18,t,height*.5,.058);
          bar(ivory,.54,.24,.32,t,height-.34,.116);
          bar(slate,.48,.48,.28,t,.29,.097);
        }
      }
      if(shop){
        bar(trim,len,.52,.23,mid,ground-.44,.06);
        if(near) bar(ivory,len,.125,.63,mid,ground-.16,.24);
      }
      for(let level=0;level<floors;level++) {
        const retail=level===0 && shop;
        const num=Math.max(1,Math.round(len/(retail?3.88:3.25)));
        const span=len/num;
        const y=level===0 ? 0 : ground + step*(level-1);
        for(let j=0;j<num;j++) {
          const door=retail && j===Math.floor(num/2);
          const wide=style==='eastBay'&&len<3.8;
          const w=door?Math.min(2.15,span*.76):span*(retail?.88:wide?.89:bay?.75:compact?.58:.61);
          const h=door?2.88:retail?2.42:compact?1.62:1.96;
          const bottom=y+(door?.12:retail?.52:compact?.81:.84);
          const t=span*(j+.5);
          const index=door ? 12+j%4 : retail ? 8+j%4 : Math.floor(rnd()*8);
          const geo=new THREE.PlaneGeometry(w,h),uv=geo.attributes.uv;
          for(let a=0;a<uv.count;a++) {
            uv.setXY(a,(index%4+.018+uv.getX(a)*.964)/4,(3-Math.floor(index/4)+.018+uv.getY(a)*.964)/4);
          }
          geo.rotateY(yaw).translate(...at(t,bottom+h/2,.052));
          B.add(geo,glass);
          if (style==='flats' && level>0 && j%4===1 && len>10 && range<185) {
            const slab=span*.79;
            bar(cream,slab,.17,1.09,t,y+.12,.51);
            bar(ash,slab,.88,.1,t,y+.65,1);
            bar(trim,slab+.06,.08,.15,t,y+1.13,1);
            for(const edge of [-1,1]) bar(cream,.1,.86,1.01,t+edge*slab*.48,y+.64,.51);
          }
          if(!near) continue;
          if(bay && len>8 && level>0 && j%3===0)
            bar(blue,.29,step-.41,.17,t-span*.5+.17,y+step*.5,.06);
          if(retailBlock && level>0 && len>11 && j%2===0){
            bar(cream,.32,step-.32,.2,t-span*.5+.18,y+step*.5,.075);
            bar(ivory,.47,.19,.28,t-span*.5+.18,y+step-.31,.088);
          }
          if(door){
            bar(trim,w+.72,.14,1.19,t,3.06,.55);
            bar(M.concrete,w+.75,.16,1.28,t,.08,.58);
          } else if(!retail) bar(ivory,w+.12,.09,.22,t,bottom,.088);
          if(retail && j>0){
            bar(facade,.22,3.15,.32,t-span/2,1.73,.101);
            if(style==='colonnade'){
              bar(cream,.36,3.08,.56,t-span/2,1.71,.24);
              bar(ivory,.61,.22,.71,t-span/2,3.17,.32);
              bar(trim,.54,.36,.65,t-span/2,.31,.32);
            }
          }
        }
      }
    }
  }
}

function streetDetails(B,M) {
  const seat=cachedMaterial({color:0x9a613c,roughness:.73,map:M.walnutSlat.map});
  const post=M.metalDark, glow=M.lampGlow;
  const parkLight=(u,v)=>{
    B.cyl(post,.049,.09,3.62,8,u,1.85,v);
    B.cyl(post,.13,.16,.54,8,u,.3,v);
    B.cyl(post,.24,.12,.23,8,u,3.67,v);
    B.cyl(glow,.24,.23,.43,8,u,3.96,v);
    B.cyl(post,.05,.32,.17,8,u,4.23,v);
    B.cyl(post,.025,.062,.13,6,u,4.36,v);
  };
  function bench(u,v,d){
    B.box(M.paver,2.79,.14,1.48,u,.048,v-d*.13);
    for(const k of [-1,1]) {
      B.box(post,.11,.46,.48,u+k*.79,.331,v);
      B.box(post,.095,.54,.083,u+k*.79,.74,v+d*.236,0,d*.12);
    }
    for(let k=-1;k<=1;k++) {
      B.box(seat,2.07,.061,.137,u,.543,v+k*.157);
      B.box(seat,2.07,.111,.058,u,.822+k*.135,v+d*(.29+k*.016),0,d*.12);
    }
  }
  for(const u of [-151,-125,-108,-86,-62,-48,-27,-9,12,28,49,58,79,96,108,127]){
    const d=u>70?-1:1;
    parkLight(u,alley(u)+d*4.05);
    if(Math.abs(u)<123) bench(u+2.8,alley(u+2.8)+d*4.27,d);
  }
  for(const u of [-121,-78,-53,-16,14,36,73,113]){
    parkLight(u,alley(u)-4.02);
    if(u>-88) bench(u-2.7,alley(u-2.7)-4.21,-1);
  }
  function roadLight(u,v,d,h,perpendicular=false) {
    const x=perpendicular?d:0,z=perpendicular?0:d;
    B.cyl(M.concrete,.174,.23,.7,8,u,.41,v);
    B.cyl(post,.078,.131,h,8,u,.13+h/2,v);
    B.box(post,.086,.09,2.23,u+x,h+.18,v+z,perpendicular?Math.PI/2:0);
    B.box(post,.33,.123,1.05,u+x*1.89,h+.145,v+z*1.89,perpendicular?Math.PI/2:0);
    B.box(glow,.26,.052,.94,u+x*1.89,h+.073,v+z*1.89,perpendicular?Math.PI/2:0);
  }
  for(const u of [-184,-144,-112,-84,-47,-12,19,55,92,127,167,202]) {
    roadLight(u,north(u)-4.99,1,7.3);
    if(u>-53) roadLight(u+7,north(u+7)+4.99,-1,7.3);
  }
  for (let v=-148;v<175;v+=29) {
    if(Math.abs(v-52)<9||Math.abs(v+38)<8) continue;
    for(const d of [-1,1]) roadLight(west(v)+d*9.1,v,-d,8.8,true);
  }
}

// Public kerb parking. The already-bundled sedan/SUV models are reduced to
// one painted and one fixed-colour instanced mesh per silhouette.
function publicParking(district,M,deck,slots) {
  const colors=[0xedece6,0x36383b,0xe4e3df,0x314458,0x87939c,0x8e4034,0xcdd1d3];
  for(const [u,v,turn] of slots)
    deck.plane(M.aoShadow,3.35,6.35,u,.068,v,turn,-Math.PI/2);
  for (const [model,parity] of [['sedan',0],['suv',1]]) {
    const items=slots.filter((_,i)=>Number(i%3===0)===parity);
    loadGLB('./assets/models/car_'+model+'.glb').then(({scene})=>{
      const root=prepareModel(scene.clone(true),{
        groundY:.05,centerXZ:true,castShadow:false,cloneMaterials:true});
      const shell=[],parts=[],rgb=[];
      root.traverse(obj=>{
        if(!obj.isMesh) return;
        const geo=obj.geometry.index?obj.geometry.toNonIndexed():obj.geometry.clone();
        if(!geo.attributes.uv) geo.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count*2),2));
        geo.applyMatrix4(obj.matrixWorld);
        if(obj.material.name==='CarPaint') shell.push(geo);
        else{
          parts.push(geo);
          const {r,g,b}=obj.material.color;
          for(let i=0;i<geo.attributes.position.count;i++) rgb.push(r,g,b);
        }
      });
      const body=mergeAll(shell), accessories=mergeAll(parts);
      accessories.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
      for(const geo of [body,accessories]) {
        const painted=geo===body;
        const mat=new THREE.MeshStandardMaterial({vertexColors:!painted,roughness:painted?.3:.41,
          metalness:painted?.55:.22,envMapIntensity:.8});
        const mesh=new THREE.InstancedMesh(geo,mat,items.length);
        items.forEach(([x,z,yaw,col],i)=>{
          mesh.setMatrixAt(i,new THREE.Matrix4().makeRotationY(yaw).setPosition(x,0,z));
          if(painted) mesh.setColorAt(i,new THREE.Color(colors[col%colors.length]));
        });
        mesh.name='Уличная стоянка';
        mesh.receiveShadow=true;
        district.add(mesh);
      }
    }).catch(err=>console.warn('Уличная стоянка: модель машины не загружена',err));
  }
}
