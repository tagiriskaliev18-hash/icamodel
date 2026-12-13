/** Modelling of the historical roof lettering visible in the reference
 * exterior. Vector contours authored here, not a photograph or external font. */
import * as THREE from 'three';

const contours={
  K:[.86,'M0 0 L0 1 L.225 1 L.225 .573 L.582 1 L.853 1 L.45 .54 L.86 0 L.57 0 L.225 .45 L.225 0 Z'],
  a:[.755,'M.55 .72 L.747 .72 L.747 0 L.55 0 L.55 .083 Q.472 -.015 .325 -.015 C.123 -.015 0 .137 0 .35 C0 .564 .141 .738 .346 .738 Q.476 .738 .55 .65 Z','M.55 .362 C.55 .632 .2 .605 .2 .35 C.2 .113 .55 .098 .55 .362 Z'],
  z:[.643,'M.02 .72 L.64 .72 L.64 .606 L.296 .174 L.62 .174 L.62 0 L0 0 L0 .11 L.35 .545 L.02 .545 Z'],
  T:[.72,'M0 1 L.72 1 L.72 .8 L.475 .8 L.475 0 L.245 0 L.245 .8 L0 .8 Z'],
  r:[.452,'M0 0 L0 .72 L.194 .72 L.194 .626 Q.267 .764 .459 .73 L.435 .523 C.256 .558 .213 .462 .213 .336 L.213 0 Z'],
  n:[.70,'M0 0 L0 .72 L.204 .72 L.204 .648 Q.289 .74 .419 .74 C.61 .74 .696 .621 .696 .465 L.696 0 L.486 0 L.486 .425 C.486 .62 .21 .589 .21 .394 L.21 0 Z'],
  s:[.544,'M.54 .61 L.417 .493 Q.311 .589 .228 .551 C.159 .498 .241 .478 .343 .431 C.496 .364 .571 .299 .532 .15 C.501 -.019 .187 -.11 0 .104 L.126 .236 C.225 .143 .315 .15 .334 .188 C.375 .277 .131 .286 .049 .433 C-.064 .686 .28 .871 .54 .61 Z'],
  G:[1.04,'M1 .8 L.842 .66 C.621 .974 .229 .808 .229 .496 C.229 .117 .68 .058 .789 .375 L.53 .375 L.53 .551 L1.03 .551 C1.08 -.171 .014 -.22 0 .49 C-.007 1.034 .644 1.216 1 .8 Z']
};
function outline(d, hole=false) {
  const path=hole?new THREE.Path():new THREE.Shape();
  const words=d.match(/[MLQCZ]|-?(?:\d*\.)?\d+/g);
  const read=()=>Number(words.shift());
  while(words.length) {
    switch(words.shift()){
      case 'M':path.moveTo(read(),read());break;
      case 'L':path.lineTo(read(),read());break;
      case 'Q':path.quadraticCurveTo(read(),read(),read(),read());break;
      case 'C':path.bezierCurveTo(read(),read(),read(),read(),read(),read());break;
      case 'Z':path.closePath();break;
    }
  }
  return path;
}

export function roofLetters(b,M) {
  const root=b.parent;
  const blue = new THREE.MeshStandardMaterial({color:0x094b90,roughness:.38,metalness:.21,emissive:0x032052,emissiveIntensity:.26});
  const base=18.506,r=11.04;
  function place(s){
    const a=s/r;
    b.setParent(new THREE.Matrix4().makeRotationY(a).setPosition(r*Math.sin(a),base,r*Math.cos(a)));
  }
  const text='KazTransGas',letterSpace=.057;
  const factor=8.14/[...text].reduce((out,k)=>out+contours[k][0]+letterSpace,0);
  let u=-3.28;
  for (const k of text) {
    const [w,d,hole] = contours[k];
    place(u+factor*w*.5);
    const contour=outline(d);
    if(hole)contour.holes.push(outline(hole,true));
    const g=new THREE.ExtrudeGeometry(contour,{depth:.112,curveSegments:9,bevelEnabled:true,bevelSegments:1,bevelThickness:.008,bevelSize:.006});
    const p=g.attributes.position;
    for(let i=0;i<p.count;i++)p.setXYZ(i,factor*(p.getX(i)-w*.5)+.16*p.getY(i),.967*p.getY(i),p.getZ(i));
    g.computeVertexNormals();
    b.add(g,blue);
    b.box(M.metalDark,w*factor+.091,.035,.041,0,.098,-.083);
    b.box(M.metalDark,.041,1.03,.04,0,.258,-.111);
    b.box(M.metalDark,.041,.82,.04,0,.152,-.368,0,.617);
    u+=factor*(w+letterSpace);
  }
  place(-4.10);
  b.box(M.metalWhite,1.057,1.06,.063,0,.49,-.02);
  for(let row=0;row<11;row++)for(let col=0;col<11;col++){
    const x=(col-5)*.088,y=(row-5)*.088;
    const gap=Math.abs(x+.69*y-.032);
    if(gap<.18*(1-3.70*y*y))continue;
    const r=.023+.011*(x+y+.79);
    b.add(new THREE.CylinderGeometry(r,r,.024,9).rotateX(Math.PI/2),blue,new THREE.Matrix4().makeTranslation(x,.48+y,.023));
  }
  for(const x of [-.435,.435])b.box(M.metalDark,.044,1.27,.047,x,.377,-.11);
  b.setParent(root);
}
