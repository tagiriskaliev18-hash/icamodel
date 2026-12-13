/*
 * Public elevations of the UMG administrative building, Uralsk.
 * Multi-view interpretation of exterior photographs, scaled visually.
 * All lengths are illustrative local units, not as-built measurements.
 */
import * as THREE from 'three';
import { DEG, LAYOUT, PODIUM, TILT, polar } from './core.js';
import { roofLetters } from './signage.js';

const C=Math.cos(TILT), S=Math.sin(TILT);
const R=LAYOUT.rotunda.r;
const W=LAYOUT.wing;
const arm=22.43, start=W.s1-arm, depth=2*W.half;
const frontX=C*start-S*W.half, frontZ=S*start+C*W.half;
const endX=C*W.s1-S*W.half, endZ=S*W.s1+C*W.half;
const rearArc=11.56;
const vector=(x,y,z)=>new THREE.Vector3(x,y,z);
const origin = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z);
const up = new THREE.Vector3(0, 1, 0);
const unit = new THREE.Vector3(1, 1, 1);

function stroke(b, mat, a, z, r = 0.028, n = 8) {
  const d = z.clone().sub(a);
  if (d.lengthSq() < 1e-8) return;
  const g = new THREE.CylinderGeometry(r, r, d.length(), n);
  const q = new THREE.Quaternion().setFromUnitVectors(up, d.normalize());
  b.add(g, mat, new THREE.Matrix4().compose(a.clone().lerp(z, .5), q, unit));
}

// A stepped arc is built from a continuous cylindrical fascia and flat rings:
// adjacent coplanar boxes would flicker on the curved soffits and leave cracks.
function arcBand(b, mat, r0, r1, y0, y1, a0, a1, seg = 48) {
  const start = (180 - a1) * DEG, span = (a1 - a0) * DEG;
  const cyl = new THREE.CylinderGeometry(r1, r1, y1-y0, seg, 1, true, start, span);
  b.add(cyl, mat, origin(0, (y0+y1)/2, 0));
  for (const top of [true,false]) {
    const ring = new THREE.RingGeometry(Math.max(0.001,r0), r1, seg, 1, (90 - a1) * DEG, span);
    ring.rotateX(-Math.PI/2);
    if (!top) {
      const ix = ring.index.array;
      for (let i = 0; i < ix.length; i+=3) [ix[i], ix[i+1]] = [ix[i+1],ix[i]];
      ring.computeVertexNormals();
    }
    b.add(ring, mat, origin(0, top ? y1 : y0, 0));
  }
  if (a1 - a0 < 359.9) {
    for (const a of [a0, a1]) {
      const p=polar(a*DEG, (r0+r1)/2);
      b.box(mat, .03, y1-y0, r1-r0, p.x, (y0+y1)/2, p.z, (180-a)*DEG);
    }
  }
}

// Fluted shaft with subtle entasis, mouldings and twin scrolls seen in the
// reference. Same architectural language on the drum and arched window bays.
function column(b,M,x,z,base,top,r,ry=0) {
  const y0=base+r*1.5, y1=top-r*1.75;
  const shaft=new THREE.CylinderGeometry(.92*r,r,y1-y0,80,3,true);
  const pos=shaft.attributes.position;
  for(let i=0;i<pos.count;i++){
    const a=Math.atan2(pos.getX(i),pos.getZ(i));
    const u=pos.getY(i)/(y1-y0)+.5;
    const k=1+.021*Math.sin(Math.PI*u)-.046*(.5+.5*Math.cos(a*20));
    pos.setXYZ(i,pos.getX(i)*k,pos.getY(i),pos.getZ(i)*k);
  }
  shaft.computeVertexNormals();
  b.add(shaft,M.limestone,origin(x,(y1+y0)/2,z));
  b.box(M.limestone,2.85*r,.38*r,2.85*r,x,base+.19*r,z,ry);
  for(const [h,rt,rb,dy] of [[.22,1.25,1.41,.47],[.24,1.14,1.24,.70],[.31,1.12,1.08,.965],[.19,1.23,1.2,1.20],[.25,.99,1.12,1.40]]) {
    b.cyl(M.limestone,rt*r,rb*r,h*r,28,x,base+dy*r,z);
  }
  for(const [h,rt,rb,dy] of [[.2,1.13,.97,1.69],[.48,1.10,1.04,1.4],[.22,1.26,1.1,1.05],[.47,1.42,1.2,.72]]) {
    b.cyl(M.limestone,rt*r,rb*r,h*r,28,x,top-dy*r,z);
  }
  b.box(M.limestone,3.22*r,.26*r,3.14*r,x,top-.37*r,z,ry);
  b.box(M.limestone,3.48*r,.24*r,3.44*r,x,top-.12*r,z,ry);
  const local=(u,v,y)=>new THREE.Vector3(x+Math.cos(ry)*u+Math.sin(ry)*v,y,z-Math.sin(ry)*u+Math.cos(ry)*v);
  for (const side of [-1,1]) {
    const p=local(side*1.06*r,r,top-.81*r);
    stroke(b,M.limestone,p,local(side*1.06*r,-r,top-.81*r),.45*r,20);
    const scroll=new THREE.TorusGeometry(.35*r,.087*r,6,18).rotateY(ry);
    b.add(scroll,M.limestone,origin(p.x,p.y,p.z));
  }
}


/** All four levels are built around openings with real reveals; the
 * fenestration is not a texture on an otherwise opaque façade. */
function windowBand(b,M,x0,x1,y0,y1,centre,mat,masonry,width,height,mid,variant,paired=false) {
  const w=width,h=height;
  const left=centre-w/2,right=centre+w/2;
  const lo=mid-h/2,hi=mid+h/2;
  const block=(x0,x1,y0,y1)=>{
    if(x1-x0<.001||y1-y0<.001)return;
    b.box(masonry,x1-x0,y1-y0,.355,(x0+x1)/2,(y0+y1)/2,-.1775);
  };
  block(x0,left,y0,y1);block(right,x1,y0,y1);
  block(left,right,y0,lo);block(left,right,hi,y1);
  const frame=(x,y,width,height,z=-.128,d=.10)=>b.box(M.sash,width,height,d,x,y,z);
  b.plane(mat,w,h,centre,mid,-.158);
  for(const side of [-1,1]){
    frame(centre+side*(w/2-.033),mid,.077,h);
    frame(centre,mid+side*(h/2-.034),w,.075);
  }
  frame(centre,hi-.386,w,.064);
  frame(centre+(variant%5===1?.092:0),mid-.19,.059,h-.38);
  if(y0<4.92){
    b.box(M.limestone,w+.1,.07,.182,centre,lo-.023,.022);
    for(let n=1;n<8;n++){
      const y=y0+n*(y1-y0)/8;
      const cut=(y>lo&&y<hi);
      const a=cut?left:x1, r=cut?right:x1;
      b.box(M.reveal,a-x0,.013,.015,(x0+a)/2,y,.001);
      if(x1-r>.001)b.box(M.reveal,x1-r,.013,.015,(x1+r)/2,y,.001);
    }
    return;
  }
  for(const side of [-1,1]) {
    b.box(M.limestone,.171,h+.113,.128,centre+side*(w/2+.079),mid,.051);
    b.box(M.limestone,.055,h+.104,.158,centre+side*(w/2+.025),mid,.068);
  }
  if(!paired){
    b.box(M.limestone,w+.388,.172,.187,centre,lo-.073,.055);
    b.box(M.limestone,w+.435,.085,.242,centre,lo+.014,.093);
    b.box(M.limestone,w+.437,.174,.223,centre,hi+.071,.079);
    b.box(M.limestone,w+.583,.084,.327,centre,hi+.190,.108);
    b.box(M.limestone,w+.505,.043,.283,centre,hi+.126,.091);
  }
}

function lightWell(b,M,x0,x1,c,base,top,r,low=false) {
  const rise=low?.42:.743,spring=top-rise;
  const h=spring-base;
  for(const side of [-1,1]){
    const a=side<0?x0:c+r,z=side<0?c-r:x1;
    if(z-a>.001)b.box(M.limestone,z-a,top-base,.407,(a+z)/2,(top+base)/2,-.142);
    b.box(M.sash,.093,h,.132,c+side*(r-.041),base+h/2,-.061);
  }
  const shape=new THREE.Shape();
  shape.moveTo(-r,0);
  shape.absellipse(0,0,r,rise,Math.PI,0,true,0);
  shape.lineTo(r,rise);shape.lineTo(-r,rise);shape.closePath();
  b.add(new THREE.ExtrudeGeometry(shape,{depth:.410,bevelEnabled:false,curveSegments:20}),M.limestone,origin(c,spring,-.342));
  const glass=new THREE.Shape();
  glass.moveTo(-r,0);glass.lineTo(-r,h);
  glass.absellipse(0,h,r,rise,Math.PI,0,true,0);
  glass.lineTo(r,0);glass.closePath();
  b.add(new THREE.ShapeGeometry(glass,18),M.glassBronze,origin(c,base,-.094));
  for(const [m,rr,rrise,t,z] of [[M.sash,r-.028,rise-.026,.048,-.015],[M.limestone,r+.059,rise+.061,.067,.106],[M.limestone,r+.151,rise+.143,.047,.083]]){
    const g = new THREE.TorusGeometry(1,t/r,6,32,Math.PI).scale(rr,rrise,rr);
    b.add(g,m,origin(c,spring,z));
  }
  const bars=low ? 3 : 4;
  for (let i=1;i<bars;i++){
    const u=r*(2*i/bars-1),size=h+rise*Math.sqrt(1-u*u/(r*r));
    b.box(M.sash,.053,size,.097,c+u,base+size/2,-.039);
  }
  const cuts=low?3:10;
  for(let i=0;i<=cuts;i++)b.box(M.sash,r*2,.059,.119,c,base+h*i/cuts,-.049);
  b.box(M.limestone,r*2+.175,.149,.303,c,base-.067,.027);
}

function elevation(b,M,len,centres,arches=[],group=[],end=false,rear=false) {
  const lower=1.55, belt=4.93, roof=16.194, archTop=14.49;
  const piers=centres.map((x,i)=>i===0?0:(x+centres[i-1])/2).concat(len);
  const left=arches.length?centres[arches[0]]-(end?1.64:1.43):0;
  const right=arches.length?centres[arches.at(-1)]+(end?1.64:1.43):0;
  if(arches.length){piers[arches[0]]=left;piers[arches.at(-1)+1]=right;}
  const trim=(x,y,width,height,z=.19,d=.255,mat=M.limestone)=>b.box(mat,width,height,d,x,y,z-d*.5);
  const sill=(a,w,y,h=.153)=>{
    trim(a,y,w,h,.162);
    trim(a,y+.065,w+.049,.053,.216);
    trim(a,y-.078,w-.023,.043,.132);
  };
  const crown=(a,w,y)=>{
    trim(a,y,w,.228,.192);
    trim(a,y+.091,w+.072,.072,.267);
    trim(a,y+.143,w+.201,.058,.349);
    trim(a,y+.192,w+.251,.052,.425);
  };

  // Rusticated ground storey and contrasting granite plinth.
  b.box(M.graniteDark,len,lower,.486,len/2,lower/2,-.164);
  trim(len/2,lower-.014,len,.075,.156,.241,M.granite);
  for(let i=0;i<centres.length;i++){
    const c=centres[i], x0=piers[i],x1=piers[i+1],single=arches.includes(i);
    if(i%2===0||single){
      trim(c,.552,1.079,.555,.105,.043,M.metalDark);
      trim(c,.571,.944,.394,.128,.02,M.enamel);
      trim(c,.273,1.123,.063,.186,.105,M.granite);
    }
    if(single && !end) {
      lightWell(b,M,x0,x1,c,lower+.067,4.332,.903,true);
      b.box(M.limestone,x1-x0,belt-4.332,.407,(x0+x1)/2,(belt+4.332)/2,-.142);
      b.box(M.limestone,x1-x0,.067,.407,(x0+x1)/2,lower+.0335,-.142);
    } else {
      windowBand(b,M,x0,x1,lower,belt,c,M['officePane'+(i%4)],M.limestone,single?2.11:1.143,single?2.576:1.79,single?2.99:3.228,i);
    }
    if(single){
      lightWell(b,M,x0,x1,c,belt+.09,archTop,end?1.097:1.027);
      b.box(M.limestone,x1-x0,roof-archTop,.413,(x0+x1)/2,(roof+archTop)/2,-.139);
      continue;
    }
    const paired=group.includes(i);
    const bands=[belt,8.299,11.916,roof];
    for(let k=0;k<3;k++){
      const q=(i*5+k*3+(end?2:0))%4;
      windowBand(b,M,x0,x1,bands[k],bands[k+1],c,M['officePane'+q],M.plaster,1.219,k===2?1.576:1.798,[6.586,10.07,13.52][k],i+k,paired);
    }
    if(paired) {
      trim(c,8.315,1.552,1.698,.113,.134);
      for(const side of [-1,1]){
        trim(c+side*.503,8.307,.055,1.284,.158,.062);
        trim(c,8.307+side*.626,1.051,.051,.156,.065);
      }
      trim(c,8.307,.917,1.108,.139,.047);
    }
  }
  for(const [lo,hi] of (arches.length?[[0,left],[right,len]]:[[0,len]])){
    const w=hi-lo, c=(hi+lo)/2;
    trim(c,11.948,w,.451,.138);
    trim(c,11.774,w,.073,.204);
    trim(c,12.11,w,.058,.235);
    trim(c,12.2,w,.098,.196);
    trim(c,12.26,w,.043,.276);
  }
  if(group.length) {
    const c=(centres[group[0]]+centres[group.at(-1)])/2,w=centres[group.at(-1)]-centres[group[0]]+1.65;
    for(const y of [5.612,12.661])sill(c,w,y);
    for(const y of [11.082,14.419])crown(c,w,y);
  }
  for(const [y,h,z] of [[4.633,.054,.163],[4.771,.212,.182],[4.894,.089,.243],[4.971,.086,.311],[5.039,.057,.366],[15.593,.053,.199],[15.738,.244,.234],[15.87,.062,.296],[15.97,.107,.381],[16.071,.071,.474],[16.134,.064,.523],[16.185,.036,.538]]) {
    trim(len/2,y,len+(end?.16:0),h,z,z+.026);
  }
  // Dressed corner quoins, with individual bed joints.
  for(const edge of (end||rear?[0,len]:[len])) {
    for(let row=0;row<21;row++){
      const y=5.075+.501*(row+.5);
      trim(edge===0?.485:len-.485,y,.969,.486,.119,.147);
    }
  }
  if(arches.length){
    const width=right-left, c=(right+left)/2;
    for(let i=0;i<=arches.length;i++){
      const x=left+i*width/arches.length;
      column(b,M,x,.235,5.049,15.049,end?.278:.245);
    }
    trim(c,15.582,width+.699,1.125,.566,.634);
    trim(c,15.117,width+.735,.167,.682,.776);
    trim(c,16.272,width+.758,.336,.634,.719);
    trim(c,16.487,width+.879,.139,.715,.828);
    trim(c,16.611,width+1.065,.124,.829,.963);
    trim(c,16.693,width+1.12,.062,.891,1.098);
  }
  // Low white roof edge. Gaps between uprights are modelled, not painted.
  const n=Math.ceil(len/2.32);
  for(let i=0;i<=n;i++)b.box(M.metalWhite,.030,.341,.032,i*len/n,16.255,-.624);
  b.box(M.metalWhite,len,.038,.038,len/2,16.421,-.624);
}

export function wings(b,M) {
  const root=b.parent;
  const bays=[1.499,4.144,6.423,8.70,12.262,15.116,18.737];
  const endBays=[2.807,6.18,9.287];
  const backStart=Math.sqrt(rearArc*rearArc-W.half*W.half);
  for(const side of [-1,1]){
    const a=side*TILT;
    const front=[side*frontX,frontZ], corner=[side*endX,endZ];
    const back=[side*(endX+depth*S),endZ-depth*C];
    const far=[side*(C*backStart+S*W.half),S*backStart-C*W.half];
    const frame=(ry,p)=>b.setParent(new THREE.Matrix4().makeRotationY(ry).setPosition(p[0],0,p[1]));
    frame(-a,side>0?front:corner);
    const X=side>0?bays:bays.map(x=>arm-x).reverse();
    elevation(b,M,arm,X,side>0?[4,5]:[1,2],side>0?[1,2,3]:[3,4,5]);
    b.box(M.roof,arm,.174,depth,arm/2,16.042,-W.half);
    // Generic rolled membrane, raised edge trims and low parapets.
    for(let k=1;k<=18;k++){
      b.box(M.roof,.029,.039,depth-.515,arm*k/19,16.133,-W.half);
    }
    for(const dir of [-1,1]) {
      b.box(M.limestone,arm,.133,.203,arm/2,16.18,-W.half+dir*(W.half-.14));
      b.box(M.roof,arm,.024,.23,arm/2,16.247,-W.half+dir*(W.half-.14));
    }
    b.box(M.limestone,.203,.13,depth-.482,side>0?arm-.14:.14,16.185,-W.half);
    b.box(M.graniteDark,arm,.159,depth,arm/2,PODIUM-.096,-W.half);
    frame(side*(Math.PI/2-TILT),side>0?corner:back);
    elevation(b,M,depth,endBays,[1],[],true);
    const backLength=W.s1-backStart;
    frame(Math.PI-a,side>0?back:far);
    elevation(b,M,backLength,Array.from({length:7},(_,i)=>(.5+i)*backLength/7),[],[],false,true);
    // Moulding returns at the convex outside corners.
    for(const p of [corner,back]){
      frame(-a,p);
      const z=p===corner?1:-1;
      for(const [y,h,d] of [[4.792,.255,.20],[4.971,.103,.304],[5.039,.056,.365],[11.97,.397,.14],[12.23,.071,.21],[15.77,.274,.223],[15.97,.119,.371],[16.09,.092,.456],[16.154,.087,.51]]){
        b.box(M.limestone,d,h,d,side*d/2,y,z*d/2);
      }
      for(let row=0;row<21;row++)b.box(M.limestone,.121,.486,.121,side*.057,5.075+.501*(row+.5),z*.055);
    }
  }
  b.setParent(root);
}

function curtain(b,M,a0,a1,r,y0,y1,n,panel,rows,door=false){
  const step=(a1-a0)*DEG/n, width=2*r*Math.sin(step/2),rad=r*Math.cos(step/2);
  for (let i=0;i<n;i++){
    const az=a0*DEG+(i+.5)*step,ry=Math.PI-az,p=polar(az,rad);
    const gap=door&&i>=(n/2-2)&&i<n/2+2;
    const base=gap?4.042:y0;
    b.plane(panel,width+.013,y1-base,p.x,(base+y1)/2,p.z,ry);
    for(const y of rows){
      if(y<base-.01)continue;
      const a=polar(az,rad+.025);
      b.box(M.sash,width+.03,.074,.091,a.x,y,a.z,ry);
    }
  }
  for(let i=0;i<=n;i++){
    const az=a0*DEG+step*i,p=polar(az,r+.025);
    const base=door&&Math.abs(i-n/2)<2?4.042:y0;
    b.box(M.sash,.064,y1-base,.107,p.x,(y1+base)/2,p.z,Math.PI-az);
  }
}

export function drum(b,M) {
  const angle=Math.atan2(frontX,frontZ)/DEG;
  const rearAngle=TILT/DEG+Math.acos(W.half/rearArc)/DEG;
  // The street-facing rotunda is narrower than the arc toward the boulevard.
  curtain(b,M,180-angle,180+angle,R,5.08,16.35,8,M.glassBronze,
    [5.125,5.613,7.443,8.329,9.272,11.035,11.906,12.756,14.492,15.408,16.282]);
  // Recessed shade cloth behind the high glazing.
  for(let i=0;i<73;i++){
    const a=(180-angle+(i+.5)*2*angle/73)*DEG;
    const p=polar(a,R-.221);
    for(const y of [6.53,10.16,13.64]){
      if(i%17>12||i<7||i>57)continue;
      b.box(M.reveal,.078,1.743,.016,p.x,y,p.z,Math.PI-a+.483);
    }
  }
  for(const side of [-1,1]){
    column(b,M,side*2.667,9.58,5.19,16.224,.262,side*.26);
    column(b,M,side*4.094,9.22,5.19,16.224,.262,side*.41);
  }
  // Layered projecting frieze, separated soffit, fillets and cornice.
  const bands=[
    [16.194,16.278,10.93],[16.278,16.352,11.046],[16.352,16.451,10.982],
    [16.451,16.527,10.891],[16.527,17.582,10.852],[17.582,17.658,10.964],
    [17.658,17.876,11.017],[17.876,17.966,11.136],[17.966,18.092,11.183],
    [18.092,18.173,11.283],[18.173,18.24,11.367],[18.24,18.276,11.39]
  ];
  for(const [y0,y1,r] of bands)arcBand(b,M.limestone,8.46,r,y0,y1,144.35,215.65,40);
  // Join roof, rear return and the tapered shoulders without a cylindrical
  // wall cutting through either wing.
  b.cyl(M.roof,8.916,8.916,.153,80,0,16.035,0);
  b.cyl(M.roof,8.53,8.53,.206,80,0,18.052,0);
  arcBand(b,M.limestone,8.23,8.652,18.138,18.284,0,360,82);
  arcBand(b,M.roof,8.22,8.675,18.284,18.308,0,360,82);
  b.cyl(M.limestone,8.566,8.566,2.046,80,0,17.155,0,0,true);
  b.cyl(M.graniteDark,R,R,.222,64,0,PODIUM-.127,0);
  roofLetters(b,M);

  // Continuous bronze bay on the boulevard side. The public winter view
  // shows full-height curtain glazing and a projecting white roof cornice,
  // not a masonry wall with a small central row of windows.
  arcBand(b,M.graniteDark,0,rearArc+.083,-.048,PODIUM-.035,-rearAngle,rearAngle,68);
  curtain(b,M,-rearAngle,rearAngle,rearArc,PODIUM-.033,16.21,35,M.cornerGlass,
    [1.57,2.17,4.17,4.95,5.621,7.525,8.377,9.23,11.05,11.897,12.81,14.523,15.44,16.17]);
  for(const y of [4.945,8.384,11.961,15.667]){
    arcBand(b,M.enamel,rearArc-.315,rearArc-.142,y-.34,y+.327,-rearAngle,rearAngle,50);
  }
  // Varying blind positions are decorative. They do not represent rooms.
  for(let i=0;i<35;i++){
    const angle=((i+.5)*2*rearAngle/35-rearAngle)*DEG;
    const p=polar(angle,rearArc-.361);
    for(let j=0;j<4;j++){
      const height=[.41,1.285,.79,1.87,.64][(i*11+j*3)%5];
      b.box(M.plasterWarm,.831,height,.024,p.x,[4.23,7.501,11.042,14.486][j]-height*.5,p.z,Math.PI-angle);
    }
  }
  for(const [lo,hi,radius] of [
    [16.102,16.19,11.874],[16.19,16.254,12.036],[16.254,16.356,12.101],
    [16.356,16.523,12.016],[16.523,16.602,11.916],[16.602,17.566,11.878],
    [17.566,17.645,11.989],[17.645,17.826,12.069],[17.826,17.933,12.152],
    [17.933,18.045,12.213],[18.045,18.155,12.348],[18.155,18.257,12.42]]){
    arcBand(b,M.limestone,8.434,radius,lo,hi,-rearAngle,rearAngle,54);
  }
  arcBand(b,M.roof,8.533,12.24,18.254,18.272,-rearAngle,rearAngle,54);
}

function vestibule(b,M) {
  const G=LAYOUT.gallery;
  curtain(b,M,G.a0,G.a1,G.r1,PODIUM,4.797,14,M.entryGlass,[1.585,4.049,4.735],true);
  const arch=G.r1*Math.sin(2*(G.a1-G.a0)*DEG/14);
  const zFront=G.r1*Math.cos(2*(G.a1-G.a0)*DEG/14);
  const point=(x,y,z)=>vector(x,y,z);
  for (const side of [-1,1]){
    const x=side*arch;
    b.box(M.sash,.102,2.515,.123,x,2.795,zFront);
    b.box(M.sash,.094,2.515,.122,x*.5,2.795,zFront);
    b.plane(M.entryGlass,arch/2-.043,2.36,.75*x,2.793,zFront-.004);
    for(const y of [1.599,4.032])b.box(M.sash,arch/2,.132,.131,x*.75,y,zFront);
    // The centre pair is displayed open, so a visitor can walk through it.
    for (const dx of [0,.809])b.box(M.sash,.066,2.495,.075,x/2,2.798,zFront-dx);
    for (const y of [1.619,3.995])b.box(M.sash,.072,.098,.827,x/2,y,zFront-.404);
    b.plane(M.entryGlass,.811,2.363,x*.5,2.799,zFront-.404,Math.PI/2);
    const u=x*.5-side*.135;
    stroke(b,M.chrome,point(u,2.505,zFront-.732),point(u,2.995,zFront-.732),.014);
    for(const yy of [2.505,2.995])stroke(b,M.chrome,point(u,yy,zFront-.732),point(.5*x,yy,zFront-.732),.014);
    // Satin plaques: intentionally no lettering, phone numbers or notices.
    const ry=side*.241;
    b.box(M.brushedSteel||M.chrome,.876,.631,.052,side*2.616,3.513,10.861,ry);
    b.box(M.signBlue,.231,.097,.025,side*2.627,3.696,10.903,ry);
    for(let k=0;k<5;k++)b.box(M.reveal,k===0?.583:.695,.014,.018,side*2.628,3.563-k*.064,10.907,ry);
  }
  b.box(M.sash,2*arch,.129,.132,0,4.047,zFront);
  for(const [r,lo,hi] of [[11.324,4.738,4.781],[11.412,4.781,4.853],[11.344,4.853,5.023],[11.471,5.023,5.086],[11.534,5.086,5.193]]){
    arcBand(b,M.limestone,7.979,r,lo,hi,146.66,213.34);
  }
  arcBand(b,M.limestone,7.98,11.016,4.706,4.738,146.66,213.34);
  for(const side of [-1,1]) {
    b.box(M.limestone,.126,3.266,.165,side*5.829,3.167,9.485);
  }
}

export function porch(b,M,colliders){
  vestibule(b,M);
  const width=LAYOUT.entry.width, count=LAYOUT.entry.steps;
  const grade=.099, top=11.324, run=.405, bottom=top+run*count;
  const rise=(PODIUM-grade)/count;
  // The landing backs on to a curved wall. The broad flight, two inclined
  // granite strips and the two smaller outside flights meet at one level.
  b.box(M.graniteDark,width,PODIUM-.043,top-8.385,0,(PODIUM-.043)/2,(top+8.385)/2);
  b.box(M.granite,width,.043,top-8.386,0,PODIUM-.0215,(top+8.386)/2);
  for(const [x,w] of [[0,10.38],[8.152,2.096],[-8.152,2.096]]){
    for(let i=0;i<count;i++){
      const y=PODIUM-i*rise,z=top+run*(i+.5);
      b.box(M.graniteDark,w,y-.037,run,x,(y-.037)/2,z);
      b.box(M.granite,w,.037,run+.024,x,y-.0185,z+.012);
      b.box(M.reveal,w-.028,.006,.026,x,y+.002,z+.179);
    }
  }
  const line=(x,h,z1,z2,r)=>{
    const y=z=>PODIUM+h-(z-top)*(PODIUM-grade)/(bottom-top);
    stroke(b,M.chrome,vector(x,y(z1),z1),vector(x,y(z2),z2),r,10);
  };
  for(const side of [-1,1]) {
    const rise=PODIUM-grade, length=bottom-top;
    const ramp=new THREE.Shape();
    ramp.moveTo(top,0);ramp.lineTo(bottom,0);ramp.lineTo(bottom,grade);
    ramp.lineTo(top,PODIUM);ramp.closePath();
    const g=new THREE.ExtrudeGeometry(ramp,{bevelEnabled:false,depth:1.927}).rotateY(-Math.PI/2);
    b.add(g,M.granite,origin(side*6.148+.9635,0,0));
    for(let i=0;i<36;i++){
      b.box(M.graniteDark,1.693,.006,.014,side*6.148,PODIUM-(i+.5)*rise/36+.003,top+(i+.5)*length/36,0,Math.atan2(rise,length));
    }
    for (const x of [side*5.17,side*7.115,side*9.105]){
      for(let i=0;i<=4;i++){
        const h=PODIUM-rise*i/4,z=top+length*i/4;
        b.cyl(M.chrome,.021,.024,1.042,10,x,h+.485,z);
        b.cyl(M.chrome,.055,.061,.031,14,x,h+.063,z);
      }
      for(const [h,r] of [[.998,.036],[.793,.012],[.626,.012],[.459,.012],[.292,.012]])line(x,h,top-.117,bottom+.088,r);
      colliders.push({type:'rect',x0:x-.026,x1:x+.026,z0:top,z1:bottom,y0:0,y1:PODIUM+1.03});
    }
  }
  colliders.push({type:'floorRect',x0:-width/2,x1:width/2,z0:8.37,z1:top,y:PODIUM});
  colliders.push({type:'ramp',az:Math.PI,r0:top,r1:bottom,width,y0:grade,y1:PODIUM});
}
