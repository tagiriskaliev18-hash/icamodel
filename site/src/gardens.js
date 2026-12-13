/* Public-facing landscape elements. Sizes are visual estimates. Everything is
 * generated locally; no photography or external textures of individuals. */
import * as THREE from 'three';
import { Batch, TEX, cachedMaterial, mulberry32 } from './core.js';

const TAU=2*Math.PI;
const vec=(x,y,z)=>new THREE.Vector3(x,y,z);
const place=(x,y,z)=>new THREE.Matrix4().makeTranslation(x,y,z);

/** Keep the beds lightweight: one reusable, folded leaf; a rose with two
 * overlapping petal whorls; one batch each for stems, crowns and flowers. */
function collections(scene){
  const random=mulberry32(32524);
  const groups=[];
  function instances(name,geometry,material,summer,shadow){
    const transforms=[], colours=[];
    groups.push(()=>{
      if(!transforms.length)return;
      const mesh=new THREE.InstancedMesh(geometry,material,transforms.length);
      mesh.name=name;
      mesh.userData.summerGarden=summer;
      mesh.castShadow=shadow;
      mesh.receiveShadow=true;
      for(let i=0;i<transforms.length;i++){
        mesh.setMatrixAt(i,transforms[i]);
        mesh.setColorAt(i,colours[i]);
      }
      scene.add(mesh);
    });
    const obj=new THREE.Object3D();
    return (x,y,z,w,h,d,ry,rx,rz,colour,gain=1)=>{
      obj.position.set(x,y,z);
      obj.rotation.set(rx,ry,rz,'YXZ');
      obj.scale.set(w,h,d);
      obj.updateMatrix();
      transforms.push(obj.matrix.clone());
      colours.push(new THREE.Color(colour).multiplyScalar(gain));
    };
  }
  function shape(pts,faces){
    const geometry=new THREE.BufferGeometry();
    geometry.setAttribute('position',new THREE.Float32BufferAttribute(pts,3));
    geometry.setIndex(faces);
    geometry.computeVertexNormals();
    return geometry;
  }
  function rosette(){
    const vertices=[], indices=[];
    // Five outer cups and a tighter six-petal centre. A soft turned lip
    // gives the flowers self-shadow even in the middle of the day.
    for(let ring=0;ring<2;ring++){
      const n=5+ring, r=ring?.51:1, h=ring?.52:.18;
      for(let j=0;j<n;j++){
        const a=j*TAU/n+ring*.55, k=vertices.length/3;
        for(const [dr,dy,offset] of [[.14,-.53,0],[.78,.02,-.73],[.78,.04,.73],
                                     [.94,h,-.52],[1,h+.11,0],[.96,h,.52]]){
          vertices.push(r*dr*Math.cos(a+offset),dy,r*dr*Math.sin(a+offset));
        }
        for(const p of [0,2,1,1,2,4,1,4,3,4,2,5])indices.push(k+p);
      }
    }
    return shape(vertices,indices);
  }
  const foliage=new THREE.MeshStandardMaterial({roughness:.86,side:THREE.DoubleSide,envMapIntensity:.32});
  const roseMaterial=new THREE.MeshStandardMaterial({roughness:.8,side:THREE.DoubleSide,
    emissive:0x440407,emissiveIntensity:.28,envMapIntensity:.32});
  const leafShape=shape([0,0,0, -.32,-.08,.4, 0,.04,.51, .32,-.08,.4, 0,-.08,1],
    [0,1,2,0,2,3,1,4,2,2,4,3]);
  const leafy=instances('Rose and hedge leaves',leafShape,foliage,true,false);
  const bloom=instances('Crimson roses',rosette(),roseMaterial,true,true);
  const clump=instances('Clipped boxwood',new THREE.IcosahedronGeometry(1,0),
    new THREE.MeshStandardMaterial({roughness:.99,envMapIntensity:.22}),false,true);
  const twig=instances('Rose stems',new THREE.CylinderGeometry(.7,1,1,4,1,true),
    new THREE.MeshStandardMaterial({roughness:.96}),false,false);
  const reds=[0xb61324,0xa50923,0xe41e33,0xbf0e1c,0xda1d2b,0xd90c27,0xac0f1a,0xeb4145];
  const greens=[0x46602a,0x314e25,0x697438,0x39582d,0x4b5b2a,0x285331,0x647a37];
  const pick=palette=>palette[Math.floor(random()*palette.length)];
  function rose(x,z,h){
    for(let i=0;i<6;i++){
      const a=i*2.38+random()*.36;
      const r=.08+random()*.18;
      const top=h*(.67+random()*.3)+(i===0?.095:0);
      const dx=Math.sin(a)*r, dz=Math.cos(a)*r;
      const len=Math.hypot(r,top);
      twig(x+dx*.5,.032+top*.5,z+dz*.5,.009,len,.009,a,Math.atan2(r,top),0,0x65523a);
      for(let j=0;j<6;j++){
        const q=.16+j*.145, t=a+j*2.48;
        for(const side of [-1,1]){
          const s=.106+random()*.069;
          leafy(x+dx*q,.032+top*q,z+dz*q,s,s,s,t+side*.77,random()-.55,(random()-.5)*.8,
            pick(greens),.55+q*.64);
        }
      }
      if(random()<.79){
        const rad=.038+random()*.038;
        bloom(x+dx,.03+top,z+dz,rad,rad*1.12,rad,a,(random()-.5)*1.63,(random()-.5)*1.26,
          pick(reds),.85+random()*.51);
      }
    }
  }
  function hedge(x,z,length,width,angle){
    const along=Math.cos(angle), forward=-Math.sin(angle);
    const point=(d,e)=>[x+d*along-e*forward,z+d*forward+e*along];
    const n=Math.ceil(length/.22);
    for(let i=0;i<=n;i++){
      const d=length*(i/n-.5);
      const [tx,tz]=point(d,0);
      twig(tx,.24,tz,.027,.48,.03,0,0,.35*(random()-.5),0x60442d);
      for(let j=0;j<2;j++){
        const [x0,z0]=point(d,(j?1:-1)*.13);
        clump(x0,.483+random()*.068,z0,.31,.32,.286,angle,0,random()*.27,0x3f5122,.64+random()*.44);
        clump(x0,.695+random()*.03,z0,.29,.145,.31,angle,0,0,0x526127,.76+random()*.32);
      }
      for(let j=0;j<64;j++){
        const s=.079+random()*.072;
        const face=j%3, side=face===0?-1:1;
        const [px,pz]=point(d+random()*.21-.105,face===2?(random()-.5)*width:side*(width*.5-.06+random()*.095));
        const y=face===2?.798+random()*.056:.185+random()*.64;
        leafy(px,y,pz,s,s,s,face===2?random()*TAU:angle+(side===1?0:Math.PI)+random()*1.8-.9,
          random()*1.3-.65,random()*.9-.45,pick(greens),.51+y*.88);
      }
    }
  }
  return {rose,hedge,build:()=>groups.forEach(build=>build())};
}

// The stepped collar and frosted, ribbed bulb are visible at pedestrian scale.
function lanterns(b,M,scene,colliders,nightLights,ao){
  const iron=cachedMaterial({color:0x2c2927,roughness:.41,metalness:.67});
  const bronze=cachedMaterial({color:0x6f5b48,roughness:.44,metalness:.57});
  const globe=new THREE.SphereGeometry(.184,18,12);
  const glass=M.parkLampGlobe;
  glass.opacity=.44;
  glass.roughness=.16;
  glass.metalness=.12;
  glass.envMapIntensity=1.13;
  glass.depthWrite=false;
  const bulb=cachedMaterial({color:0xfff7e9,roughness:.52,emissive:0xffebd1,emissiveIntensity:.28});
  function lamp(x,y,z){
    b.cyl(iron,.108,.052,.066,12,x,y-.172,z);
    b.cyl(bronze,.094,.11,.018,16,x,y-.142,z);
    b.cyl(iron,.047,.063,.121,12,x,y-.083,z);
    b.cyl(bulb,.043,.051,.108,12,x,y+.015,z);
    for(let i=0;i<6;i++)b.cyl(bulb,.058,.058,.011,12,x,y-.031+i*.021,z);
    b.add(globe,glass,place(x,y,z));
  }
  function support(x,z,h,tall=false){
    const w=tall?1.24:.92;
    const profile=[[.148,0],[.148,.044],[.125,.061],[.115,.10],[.101,.15],
      [.069,.41],[.058,.48],[.091,.514],[.085,.54],[.049,.568],[.034,h-.134],
      [.066,h-.11],[.058,h-.073],[.038,h-.055],[.038,h]];
    const g=new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r*w,y)),12);
    b.add(g,iron,place(x,0,z));
    b.cyl(bronze,.074*w,.073*w,.017,12,x,h-.105,z);
    ao(x,z,1.04,1.04,.03);
    colliders.push({type:'circle',x,z,r:.12,y0:0,y1:h+.21});
  }
  function double(x,z,angle){
    const h=3.5;
    support(x,z,h,true);
    const tr=new THREE.Matrix4().makeRotationY(angle).setPosition(x,h,z);
    b.setParent(tr);
    for(const s of [-1,1]){
      const curve=new THREE.CatmullRomCurve3([
        vec(0,.014,0),vec(.109*s,.103,0),vec(.26*s,.015,0),vec(.403*s,.039,0),vec(.445*s,.17,0)]);
      b.add(new THREE.TubeGeometry(curve,14,.024,6,false),iron);
      b.add(new THREE.TorusGeometry(.063,.014,5,14),iron,place(.17*s,.009,0));
      lamp(s*.445,.351,0);
    }
    b.cyl(iron,.029,.055,.144,10,0,.087,0);
    b.add(new THREE.SphereGeometry(.062,10,7),iron,place(0,.182,0));
    b.setParent(null);
  }
  const short=[[-12.92,21.24],[12.95,21.32],[-2.37,26.37],[1.51,26.27]];
  for(const [x,z] of short){
    support(x,z,1.135);
    lamp(x,1.342,z);
  }
  double(-26.41,27.52,1.12);
  double(24.49,25.92,-1.08);
  double(31.49,7.02,-.44);
  for(const [x,y,z] of [[-26.41,3.92,27.52],[24.49,3.92,25.92],[-2.37,1.44,26.37],[1.51,1.44,26.27]]){
    const light=new THREE.PointLight(0xffdda8,0,y<2?6:12,2);
    light.position.set(x,y,z);
    scene.add(light);
    nightLights.push(light);
  }
}

function benches(b,M,colliders,ao){
  const wood=new THREE.MeshStandardMaterial({color:0xb78460,map:TEX.wood().map,roughness:.63});
  const support=cachedMaterial({color:0x915245,roughness:.61,metalness:.23});
  for(const s of [-1,1]){
    const x=s*6.71, z=20.08, angle=s*.17;
    b.setParent(new THREE.Matrix4().makeRotationY(angle).setPosition(x,.05,z));
    for(let i=0;i<4;i++)b.box(wood,1.91,.047,.09,0,.436,.103*(i-1.5));
    for(const side of [-1,1]){
      const u=.687*side;
      b.box(support,.104,.042,.404,u,.397,0);
      b.box(support,.22,.026,.393,u,.021,0);
      for(const t of [-1,1])b.box(support,.097,.392,.066,u,.205,.083*t,0,t*.36);
      for(const t of [-1,1])b.cyl(M.metalDark,.01,.01,.008,6,u,.461,t*.152);
    }
    b.setParent(null);
    ao(x,z,2.97,1.51,.091,angle);
    colliders.push({type:'obb',cx:x,cz:z,ux:Math.cos(angle),uz:-Math.sin(angle),halfW:.93,halfD:.196,y0:0,y1:.55});
  }
}

export function buildGardens(scene,M,nightLights,colliders,ao){
  const b=new Batch(), beds=collections(scene), rnd=mulberry32(1017);
  const soil=cachedMaterial({color:0x442e25,roughness:.99});
  b.box(soil,5.43,.067,2.84,0,.034,26.66);
  // Floribunda roses in the central bed and two small islands bordering the lot.
  for(let j=0;j<6;j++)for(let i=0;i<12;i++){
    const x=(i-5.5)*.416+(rnd()-.5)*.27,z=25.54+j*.414+(rnd()-.5)*.19;
    if(Math.hypot(x+2.37,z-26.37)<.218||Math.hypot(x-1.51,z-26.27)<.218)continue;
    beds.rose(x,z,.64+rnd()*.33);
  }
  for(const [x,z,w,d] of [[-14.49,23.21,1.48,.89],[-9.78,30.93,1.39,.91],[10.5,26.41,1.18,.74]]){
    const g=new THREE.CylinderGeometry(1,1,.031,20).scale(w,1,d);
    b.add(g,soil,place(x,.016,z));
    for(let j=0;j<17;j++){
      const a=j*2.397, t=.86*Math.sqrt(j/16);
      beds.rose(x+Math.sin(a)*w*t,z+Math.cos(a)*d*t,.71+rnd()*.4);
    }
    ao(x,z,w*3.78,d*4,.036);
  }
  beds.hedge(.42,29.79,13.41,.764,.015);
  for(let i=-6;i<=6;i++)ao(.42+i,29.79-i*.015,3.24,1.59,.031);
  beds.build();
  lanterns(b,M,scene,colliders,nightLights,ao);
  benches(b,M,colliders,ao);
  b.build(scene,{name:'lawn-furniture'});
}
