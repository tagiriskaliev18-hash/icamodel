/* UMG Uralsk | public architectural interpretation. See SOURCES.md.
 * The exterior and the illustrative interior share local display coordinates. */
import { drum, wings, porch } from './architectural.js';
import * as THREE from 'three';
import { Batch, DEG, LAYOUT, ROOF, PODIUM, TILT, polar, cachedMaterial, addRotundaRing } from './core.js';

const R = LAYOUT.rotunda;
const B = LAYOUT.block;
const W = LAYOUT.wing;
const G = LAYOUT.gallery;

function skylineAccent(batch) {
  const shades = [0xb54840,0xe0dfd9].map(color=>cachedMaterial({color,roughness:.63,metalness:.15}));
  const a = new THREE.Vector3(0,1,0);
  const line=(mat,p,q,r)=>{
    const d=q.clone().sub(p);
    batch.add(new THREE.CylinderGeometry(r,r,d.length(),6),mat,new THREE.Matrix4().compose(
      p.clone().lerp(q,.5),new THREE.Quaternion().setFromUnitVectors(a,d.normalize()),new THREE.Vector3(1,1,1)));
  };
  function point(n,i){
    const t=n/10,theta=i*2*Math.PI/3,rad=.524-.21*t;
    return new THREE.Vector3(-.44+rad*Math.sin(theta),18.04+t*12.25,5.26+rad*Math.cos(theta));
  }
  batch.cyl(shades[0],.591,.585,.198,12,-.44,30.27,5.26);
  for(let i=0;i<3;i++){
    line(shades[1],point(10,i),point(10,i).add(new THREE.Vector3(0,.871,0)),.028);
    for(let j=0;j<10;j++){
      const m=shades[Math.floor((9-j)/2)%2];
      line(m,point(j,i),point(j+1,i),.039);
      line(m,point(j+1,i),point(j+1,i+1),.028);
      line(m,point(j,i+(j%2)),point(j+1,i+1-j%2),.023);
    }
  }
}

export function buildBuilding(scene,M,colliders) {
  const group=new THREE.Group(),batch=new Batch();
  group.name='building';
  wings(batch,M);
  drum(batch,M);
  skylineAccent(batch);
  porch(batch,M,colliders);
  batch.build(group,{cast:true,receive:true,name:'facade'});
  scene.add(group);

  // Continuous ground at the threshold, no collision proxy in the centre.
  colliders.push({type:'floorCircle',x:0,z:0,r:R.r,y:PODIUM});
  colliders.push({type:'floorSector',r:G.r1+.04,a0:G.a0,a1:G.a1,y:PODIUM});
  const segs=28;
  for(let i=0;i<segs;i++) {
    const a=G.a0+(G.a1-G.a0)*(i+.5)/segs;
    if(Math.abs(a-180)<4.49)continue;
    const p=polar(a*DEG,G.r1);
    colliders.push({type:'circle',x:p.x,z:p.z,r:.217,y0:0,y1:4.773});
  }
  const rear=11.56, halfArc=TILT+Math.acos(W.half/rear);
  for(let i=0;i<54;i++) {
    const p=polar(-halfArc+2*halfArc*(i+.5)/54,rear-.084);
    colliders.push({type:'circle',x:p.x,z:p.z,r:.358,y0:0,y1:16.54});
  }
  // Mirror the bent arms, keeping clear openings to the central hall.
  const C=Math.cos(TILT),S=Math.sin(TILT);
  for(const side of [-1,1]){
    const wall=(s0,s1,t,d)=>{
      const s=(s0+s1)/2;
      colliders.push({type:'obb',cx:side*(C*s-S*t),cz:S*s+C*t,
        ux:side*C,uz:S,halfW:(s1-s0)/2,halfD:d,y0:0,y1:16.202});
    };
    wall(W.s1-22.43,W.s1,W.half-.09,.24);
    wall(Math.sqrt(rear*rear-W.half*W.half),W.s1,-W.half+.095,.24);
    wall(W.s1-.43,W.s1+.189,0,W.half+.081);
    colliders.push({type:'rect',x0:side*.84-.052,x1:side*.84+.052,z0:10.13,z1:11.022,y0:0,y1:4.214});
  }
  return group;
}

/* ------------------------------------------------------------ interiors shell */
export function buildInteriorShell(scene, M) {
  const group = new THREE.Group();
  group.name = 'interior-shell';
  group.position.y = PODIUM;
  const batch = new Batch();

  const leftBox=(...args)=>{
    const frame=batch.parent;
    batch.setParent(new THREE.Matrix4().makeRotationY(TILT));
    batch.box(...args);
    batch.setParent(frame);
  };
  const levels = [0, 3.6, 7.2, 10.8];
  const a = W.az, ax = Math.sin(a), az = -Math.cos(a);
  const wS0 = 8.4; // starts cleanly outside rotunda hall (8.55) without poking into atrium
  const wRy = Math.atan2(ax, az);

  for (let i = 0; i < levels.length; i++) {
    const y = levels[i];
    // 0.16m floor slabs: top flush at y, underside at y - 0.16 (safely ABOVE lower floor ceiling at y - 0.22!)
    // Block floor — warm light oak laminate
    leftBox(M.oakLaminate, B.x1 - B.x0 - .65, 0.16, B.z1 - B.z0 - .71, (B.x0 + B.x1) / 2, y - 0.08, (B.z0 + B.z1) / 2);

    if (i === 0) {
      // Ground floor rotunda — polished marble disc
      const disc = new THREE.CylinderGeometry(R.hall, R.hall, 0.16, 64);
      batch.add(disc, M.marbleFloor, new THREE.Matrix4().makeTranslation(0, y - 0.08, 0));
    } else {
      // Upper rotunda levels — annular marble gallery leaving elevator shaft & grand stairwells open
      addRotundaRing(batch, M.marbleFloor, R.core + 0.04, R.hall, y, false, i >= 1);
    }
    // Wing floor — warm light oak laminate
    batch.box(M.oakLaminate, W.half * 2 - 0.71, 0.16, W.s1 - wS0 - .65, ax * (wS0 + W.s1) / 2, y - 0.08, az * (wS0 + W.s1) / 2, wRy);
  }

  // Basement
  leftBox(M.concrete, B.x1 - B.x0, 0.3, B.z1 - B.z0, (B.x0 + B.x1) / 2, -3.3, (B.z0 + B.z1) / 2);
  batch.add(new THREE.CylinderGeometry(R.hall, R.hall, 0.3, 48), M.concrete, new THREE.Matrix4().makeTranslation(0, -3.3, 0));

  // Ceilings — bright white Armstrong ceiling panels on EVERY floor, placed at y + 3.38 (BELOW next floor slab at y + 3.44!)
  for (let i = 0; i < 4; i++) {
    const cy = levels[i] + 3.38;
    leftBox(M.ceiling, B.x1 - B.x0 - .65, 0.04, B.z1 - B.z0 - .71, (B.x0 + B.x1) / 2, cy, (B.z0 + B.z1) / 2);
    batch.box(M.ceiling, W.half * 2 - .71, 0.04, W.s1 - wS0 - .65, ax * (wS0 + W.s1) / 2, cy, az * (wS0 + W.s1) / 2, wRy);
    // Rotunda ceiling (white Armstrong ring on every floor, open above grand stairwells on levels 0, 1 & 2)
    addRotundaRing(batch, M.ceiling, R.core + 0.04, R.hall, cy, true, i < 3);
  }
  // Rotunda roof cap
  batch.add(new THREE.CylinderGeometry(R.hall, R.hall, 0.06, 64), M.ceiling, new THREE.Matrix4().makeTranslation(0, ROOF - 0.08, 0));

  // Solid interior white plaster lining for block west end wall (supports gallery video wall & Assembly Hall ICA banner)
  const wallMat = M.plasterWall;
  for (let lv = 0; lv < 3; lv++) {
    const y = levels[lv];
    leftBox(wallMat, 0.14, 3.42, B.z1 - B.z0 - 0.4, B.x0 + 0.30, y + 1.71, (B.z0 + B.z1) / 2);
  }

  batch.build(group, { cast: false, receive: true, name: 'shell' });
  scene.add(group);
  return group;
}
