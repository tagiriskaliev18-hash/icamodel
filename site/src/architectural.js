/*
 * UMG Uralsk • street-facing elevations.
 * Reconstructed from the two public exterior views linked in SOURCES.md.
 * These are visually fitted dimensions in the original model's local metres,
 * not a survey, a construction plan or coordinates for a real facility.
 */
import * as THREE from 'three';
import { DEG, LAYOUT, PODIUM, polar } from './core.js';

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

function curtainWall(b, M, start, end, radius, base, top, count, floors, panel) {
  const delta = (end-start) * DEG / count, paneWidth = 2 * radius * Math.sin(delta/2);
  const faceRadius = radius*Math.cos(delta/2);
  for(let i=0; i<count; i++) {
    const am=start*DEG+(i+.5)*delta, ry=Math.PI-am;
    const cell=(m,y,h,depth,offset=0,w=paneWidth+.007)=>{
      const p=polar(am,faceRadius+offset);
      b.box(m,w,h,depth,p.x,y,p.z,ry);
    };
    const p=polar(am,faceRadius);
    // Single pane, not a transparent solid that blends every face twice.
    b.plane(panel,paneWidth+.005,top-base,p.x,(base+top)/2,p.z,ry);
    for (let k=0; k<=floors; k++) {
      const y=base+(top-base)*k/floors;
      if (k>0 && k<floors) {
        cell(M.enamel, y-.02, .58, .036,.003);
        cell(M.sash, y-.31, .06, .105,.014);
        cell(M.sash, y+.28, .06, .105,.014);
      } else cell(M.sash, y, .09, .14, .015);
      if(k<floors) {
        const h=(top-base)/floors;
        cell(M.sash, y+h*.705, .048,.095,.02);
        cell(M.sash,y+h*(floors>1?.27:.384),.044,.09,.022);
      }
    }
  }
  for(let i=0; i<=count; i++) {
    const a=start*DEG+i*delta, p=polar(a,radius+.015);
    b.box(M.sash, i%3===0 ? .079 : .049, top-base+.05, .105,p.x,(top+base)/2,p.z,Math.PI-a);
  }
}

// Fluted shaft with subtle entasis, mouldings and twin scrolls seen in the
// reference. Same architectural language on the drum and arched window bays.
function column(b,M,x,z,base,top,r,ry=0) {
  const y0=base+r*1.5, y1=top-r*1.75;
  const shaft=new THREE.CylinderGeometry(.92*r,r,y1-y0,80,4,true);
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

/** Paired, genuinely arched bronze lights; the wall above is cut to the
 * crown instead of leaving a square void or a straight lintel through it. */
function archedPair(b, M, x, width, base, top) {
  const r=width*.364, spring=top-r;
  const h=spring-base;
  for (const side of [-1,1]) {
    b.box(M.limestone,width*.5-r,top-base+.02,.36,x+side*(width*.5+r)/2,(top+base)/2,-.065);
    b.box(M.sash,.105,h,.16,x+side*(r-.028),base+h/2,.17);
  }
  const crown=new THREE.Shape();
  crown.moveTo(-r,0);crown.absarc(0,0,r,Math.PI,0,true);
  crown.lineTo(r,r);crown.lineTo(-r,r);crown.closePath();
  b.add(new THREE.ExtrudeGeometry(crown,{depth:.40,bevelEnabled:false,curveSegments:16}),M.limestone,origin(x,spring,-.22));
  const opening=new THREE.Shape();
  opening.moveTo(-r,0); opening.lineTo(-r,h);
  opening.absarc(0,h,r,Math.PI,0,true); opening.lineTo(r,0);opening.closePath();
  b.add(new THREE.ShapeGeometry(opening,20),M.glassBronze,origin(x,base,.09));
  for(const [mat,rad,thick,z] of [[M.sash,r-.025,.055,.145],[M.limestone,r+.106,.082,.225],[M.limestone,r+.236,.055,.175]]) {
    b.add(new THREE.TorusGeometry(rad,thick,8,32,Math.PI),mat,origin(x,spring,z));
  }
  for(const side of [-1,1]){
    const u=r*.34, full=h+Math.sqrt(r*r-u*u);
    b.box(M.sash,.053,full,.09,x+side*u,base+full/2,.155);
  }
  for (let n=0;n<=5;n++) b.box(M.sash,2*r,.06,.11,x,base+n*h/5,.155);
  b.box(M.limestone,2*r+.18,.16,.33,x,base-.05,.19);
}

export function streetElevation(batch,M,f,mirror=false){
  const panelCount=8, w=f.len/panelCount, H=14.4;
  const matrix=origin(f.x0,0,f.z0).multiply(new THREE.Matrix4().makeRotationY(Math.atan2(-f.uz,f.ux)));
  const prev=batch.parent;
  batch.setParent(matrix);
  const firstArch=mirror ? 4 : 2, lastArch=firstArch+1;
  const slab=(m,x,y,width,height,front=0,depth=.33)=>{
    if(width>.001 && height>.001)batch.box(m,width,height,depth,x,y,front-depth/2);
  };
  const trim=(x,y,w,h,depth,front)=>slab(M.limestone,x,y,w,h,front,depth);
  function opening(i,lv){
    const x=(i+.5)*w, y=lv*3.6;
    const winW=lv===0?1.29:1.47, winH=lv===0?1.85:lv===3?1.66:2.02;
    const sill=lv===0?.80:lv===3?.83:.78;
    const mat=lv===0 ? M.limestone:M.plaster;
    const j=(w-winW)/2;
    for(const s of [-1,1])slab(mat,x+s*(winW+j)/2,y+1.8,j+.001,3.6);
    slab(mat,x,y+sill/2,winW,sill);
    slab(mat,x,y+(3.6+sill+winH)/2,winW,3.6-sill-winH);
    // Deep reveals, dark casements and slim copper-coloured spacers.
    const mid=y+sill+winH/2;
    const type=Math.abs(Math.floor(Math.sin(x*19.2+lv*5.51+f.x0)*28.25))%4;
    batch.plane(M['officePane'+type],winW,winH,x,mid,-.137);
    for(const s of [-1,1]){
      slab(M.sash,x+s*(winW/2-.04),mid,.085,winH,-.051,.14);
      slab(M.sash,x,y+sill+(s<0?.04:winH-.04),winW,.084,-.05,.14);
      if(lv>0) {
        trim(x+s*(winW/2+.092),mid,.18,winH+.28,.13,.11);
        trim(x+s*(winW/2+.181),mid,.034,winH+.3,.056,.145);
      }
    }
    slab(M.sash,x+winW*.11,mid,.042,winH,-.046,.095);
    slab(M.sash,x,mid+winH*.26,winW,.055,-.047,.09);
    trim(x,y+sill-.062,winW+.54,.125,.33,.245);
    if(lv) {
      trim(x,y+sill+winH+.078,winW+.5,.156,.16,.145);
      trim(x,y+sill+winH+.175,winW+.58,.063,.205,.185);
    }
    if(lv===1){
      trim(x,7.18,winW+.36,1.52,.081,.063);
      trim(x,7.18,winW-.07,1.15,.055,.110);
      trim(x,7.18,winW-.21,1.02,.044,.134);
    }
    if(!lv) for(let n=1;n<7;n++){
      const cut=n*.515;
      if(cut>sill&&cut<sill+winH) {
        for(const s of [-1,1])slab(M.reveal,x+s*(j+winW)/2,y+cut,j,.019,.004,.015);
      } else slab(M.reveal,x,y+cut,w,.019,.004,.015);
    }
  }
  for(let i=0;i<panelCount;i++){
    opening(i,0);
    if(i===firstArch||i===lastArch){
      const x=(i+.5)*w;
      const btm=4.08,top=13.74;
      archedPair(batch,M,x,w,btm,top);
      slab(M.limestone,x,(top+H)/2,w,H-top,.18,.50);
      slab(M.limestone,x,(btm+3.6)/2,w,btm-3.6,.18,.5);
    }else{
      for(let lv=1;lv<4;lv++)opening(i,lv);
    }
  }
  const mid=f.len/2;
  // Continuous basement, belt mouldings and overhanging roof with shadow gaps.
  slab(M.graniteDark,mid,.1,f.len+.06,.2,.13,.21);
  for(const [y,h,d] of [[3.25,.075,.10],[3.36,.12,.16],[3.53,.22,.22],[3.69,.075,.31],[3.75,.047,.25],[13.85,.075,.21],[14.02,.21,.28],[14.19,.085,.36],[14.47,.48,.3],[14.75,.09,.4],[14.86,.12,.47],[14.96,.07,.56]]){
    trim(mid,y,f.len+.15,h,d+.32,d);
  }
  for(const [x,width] of [[firstArch*w/2,firstArch*w],[f.len-(panelCount-lastArch-1)*w/2,(panelCount-lastArch-1)*w]]){
    for(const [y,h,d] of [[10.45,.075,.105],[10.63,.27,.165],[10.82,.095,.25],[10.93,.055,.22]])trim(x,y,width,h,d+.025,d);
  }
  const archCenter=(firstArch+1)*w;
  for (let n=-1;n<=1;n++) column(batch,M,archCenter+n*w,.30,3.77,14.02,.211);
  for(const [y,h,d] of [[3.57,.11,.53],[3.75,.08,.66],[14.2,.27,.59],[14.71,.75,.44],[15.1,.09,.52],[15.21,.14,.67],[15.34,.09,.79]])trim(archCenter,y,2*w+.95,h,d+.4,d);
  for(const u of [.20,f.len-.20]){
    trim(u,8.76,.4,10.03,.17,.12);
    trim(u,13.69,.53,.21,.23,.184);
  }
  batch.setParent(prev);
}

/** Front to rear: the portico has two PAIRS, not four equidistant posts.
 *  The opposite side is a continuous, four-storey bronze-glazed curve. */
export function drum(batch,M){
  const r=LAYOUT.rotunda.r,H=14.4;
  const back0=303, back1=370, bayR=13.12;
  const front0=119,front1=229;
  const arc=(mat,r0,r1,y0,y1,a0=0,a1=360)=>arcBand(batch,mat,r0,r1,y0,y1,a0,a1,a1-a0>120?104:38);
  // Continuous facade at the street corner, with spandrels flush behind the mullions.
  curtainWall(batch,M,back0,back1,bayR,.07,H,18,4,M.cornerGlass);
  arc(M.graniteDark,8.4,bayR+.07,-PODIUM,.07,back0,back1);
  for(let i=0;i<4;i++){
    const y=i*3.6;
    arc(M.enamel,8.43,bayR-.085,y-.14,y+.035,back0,back1);
  }
  // Bay entablature projects beyond both adjoining walls.
  for(const [bottom,top,extra] of [[14.34,14.46,.09],[14.46,14.58,.24],[14.58,14.75,.39],[14.75,15.57,.33],[15.57,15.7,.48],[15.7,15.79,.57],[15.79,15.95,.44],[15.95,16.085,.66]]){
    arc(M.limestone,8.4,bayR+extra,bottom,top,back0,back1);
  }
  arc(M.roof,8.4,bayR+.54,16.088,16.11,back0,back1);
  // The glazed stair lobby is set back under the portico.
  const sill = LAYOUT.gallery.h+.12;
  curtainWall(batch,M,front0,front1,r-.1,sill,H,20,3,M.glassBronze);
  // Ends of side corridors are inside the wings. Short chamfered rims on
  // the external shoulders avoid hiding the windows of the adjoining wings.
  for(const [s,e] of [[10,28],[57,front0],[front1,252],[288,back0]]){
    arc(M.plaster,r-.36,r-.03,0,H,s,e);
    if(e-s>10){
      for(let a=s+6;a<e-3;a+=13){
        const theta=a*DEG,ry=Math.PI-theta;
        function light(m,w,h,y,off){
          const p=polar(theta,r+off);
          batch.box(m,w,h,.05,p.x,y,p.z,ry);
        }
        for(let lv=0;lv<4;lv++){
          const y=lv*3.6+1.73;
          light(M.limestone,1.40,2.12,y,.002);
          light(M.sash,1.2,1.95,y,.048);
          light(M.glassTint,1.08,1.83,y,.082);
          light(M.sash,.046,1.88,y,.119);
          light(M.sash,1.12,.052,y+.47,.119);
        }
      }
    }
    for(const y of [3.54,10.71])arc(M.limestone,r-.11,r+.12,y-.07,y+.11,s,e);
  }
  arc(M.limestone,8.4,r+.06,H-.13,H+.02);
  arc(M.limestone,8.4,r+.21,H+.02,H+.12);
  arc(M.limestone,8.4,r+.28,H+.12,H+.74);
  arc(M.limestone,8.4,r+.34,H+.74,H+.88);
  arc(M.limestone,8.4,r+.43,H+.88,H+.97);
  arc(M.limestone,8.4,r+.32,H+.97,H+1.1);
  arc(M.limestone,8.4,r+.44,H+1.1,H+1.22);
  arc(M.limestone,8.4,r+.56,H+1.22,H+1.29);
  batch.cyl(M.roof,r+.02,r+.02,.20,96,0,H+1.085,0);
  const extent=38;
  for(const theta of [180-29,180-21,180+21,180+29]){
    const p=polar(theta*DEG,12.15);
    column(batch,M,p.x,p.z,sill+0.04,14.54,.306,(180-theta)*DEG);
  }
  // White moulded cornice photographed without the old unverified blue band.
  for(const [bottom,top,outer] of [[14.48,14.56,13.12],[14.56,14.67,13.33],[14.67,14.89,13.23],[14.89,15.49,13.2],[15.49,15.58,13.32],[15.58,15.75,13.41],[15.75,15.82,13.52],[15.82,15.94,13.44],[15.94,16.01,13.58]]){
    arc(M.limestone,10.32,outer,bottom,top,180-extent,180+extent);
  }
  // A clean roof deck and seated plinth, no levitating mechanical boxes.
  arc(M.roof,10.35,13.18,16.012,16.036,180-extent,180+extent);
}

// The original pie wedges spanned the entire footprint of the ground floor.
// The lobby is narrower in both directions; this is one watertight curved bay.
export function vestibuleShell(b,M){
  const {a0,a1,r1,h}=LAYOUT.gallery;
  const gamma=(180-a0)*DEG, x=r1*Math.sin(gamma), z=r1*Math.cos(gamma);
  const z0=Math.sqrt(Math.max(0,LAYOUT.rotunda.r**2-x**2))-.06;
  const toe=2.65, halfAngle=Math.asin(toe/(r1-.08))/DEG;
  const cover=(m,inR,outR,lo,hi)=>arcBand(b,m,inR,outR,lo,hi,a0,a1,52);
  // A front strip bridges the stair tread and the recessed outer frame.
  const bottom=(mat,y0,y1)=>{
    const shape=new THREE.Shape();
    shape.moveTo(-x,-z0);
    shape.lineTo(x,-z0);
    for(let i=0;i<=52;i++){
      const p=polar((a0+(a1-a0)*i/52)*DEG,r1);
      shape.lineTo(p.x,-p.z);
    }
    shape.closePath();
    const g=new THREE.ExtrudeGeometry(shape,{depth:y1-y0,bevelEnabled:false});
    g.rotateX(-Math.PI/2);
    b.add(g,mat,origin(0,y0,0));
  };
  bottom(M.graniteDark,-PODIUM,-.12);
  bottom(M.marbleFloor,-.115,.0);
  bottom(M.limestone,h-.24,h+.06);
  cover(M.limestone,9.22,r1+.06,h+.056,h+.16);
  for(const [off,lo,hi] of [[.12,-.26,-.15],[.19,-.15,-.07],[.085,-.07,.128],[.24,.128,.196],[.32,.196,.24]]){
    cover(M.limestone,r1-.05,r1+off,h+lo,h+hi);
  }
  for(const side of [-1,1]){
    const start=side<0?180+halfAngle:a0, end=side<0?a1:180-halfAngle;
    curtainWall(b,M,start,end,r1-.08,.075,h-.25,6,1,M.glassBronze);
    const deep=z-z0;
    b.plane(M.glassBronze,deep,h-.28,side*x,(h-.24)/2,(z0+z)/2,side*Math.PI/2);
    b.box(M.limestone,.38,.49,deep,side*x,h-.005,(z0+z)/2);
    for(let i=0;i<=6;i++) b.box(M.sash,.12,h-.24,.079,side*x,(h-.24)/2,z0+deep*i/6);
    b.box(M.sash,.10,.07,deep,side*x,(h-.26)*.705,(z0+z)/2);
    b.box(M.sash,.095,.13,deep,side*x,.065,(z0+z)/2);
  }
}

/** Ground-bearing stair with granite nosings, separate slope and fixed handrails. */
export function porch(b,M,colliders){
  const {width,steps}=LAYOUT.entry, radius=LAYOUT.gallery.r1;
  const run=.40, rise=(PODIUM-.10)/steps, half=width/2;
  for(let i=0;i<steps;i++){
    const y=PODIUM-rise*i,z=radius+run*(i+.5);
    b.box(M.graniteDark,width,y-.07,run+.006,0,(y-.07)/2,z);
    b.box(M.granite,width+.015,.068,run+.028,0,y-.034,z+.010);
    b.box(M.reveal,width-.08,.009,.025,0,y+.004,z+run*.31);
  }
  const headerZ=Math.sqrt(radius**2-half**2)-.055;
  b.box(M.graniteDark,width,PODIUM-.08,radius-headerZ,0,(PODIUM-.08)/2,(radius+headerZ)/2);
  b.box(M.granite,width,.074,radius-headerZ,0,PODIUM-.037,(radius+headerZ)/2);
  const rail=(x,z,runTotal,y0,y1)=>{
    const v=(t,h)=>new THREE.Vector3(x,y0+(y1-y0)*t+h,z+t*runTotal);
    for(const level of [.33,.62,.94]){
      stroke(b,M.chrome,v(0,level),v(1,level),level>.9?.032:.018,10);
      stroke(b,M.chrome,v(0,level),v(0,level).add(new THREE.Vector3(0,0,-.31)),level>.9?.032:.018);
    }
    for(let i=0;i<=4;i++){
      const foot=v(i/4,0);
      stroke(b,M.chrome,v(i/4,-.07),v(i/4,.94),.027,12);
      b.cyl(M.chrome,.066,.071,.052,14,x,foot.y+.026,foot.z);
    }
  };
  for(const x of [-half+.11,-2.11,2.11,half-.11])rail(x,radius,steps*run,PODIUM,.10);
  colliders.push({type:'ramp',az:Math.PI,r0:radius,r1:radius+run*steps,width,y0:.10,y1:PODIUM});
  colliders.push({type:'floorRect',x0:-half,x1:half,z0:headerZ,z1:radius+.03,y:PODIUM});
  const rampW=1.52, x=-half-rampW*.5-.03,len=8.0, a=Math.atan2(PODIUM-.1,len);
  b.box(M.granite,rampW,.145,Math.hypot(len,PODIUM-.1),x,(PODIUM+.1)/2-.072,radius+len/2,0,a);
  b.box(M.graniteDark,rampW+.07,PODIUM,2.18,x,PODIUM/2,radius-1.09);
  for(const d of [-1,1]){
    rail(x+d*(rampW/2-.07),radius,len,PODIUM,.10);
    const xx=x+d*(rampW/2-.035);
    b.box(M.graniteDark,.075,.19,Math.hypot(len,PODIUM-.1),xx,(PODIUM+.1)/2,radius+len/2,0,a);
  }
  colliders.push({type:'ramp',az:Math.PI,r0:radius,r1:radius+len,width:rampW,sideOffset:-x,y0:.1,y1:PODIUM});
  colliders.push({type:'floorRect',x0:x-rampW/2,x1:-half+.1,z0:radius-2.18,z1:radius+.03,y:PODIUM});
}
