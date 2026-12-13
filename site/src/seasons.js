/* Seasonal study for the two reference views. Procedural coverage is not a
 * weather report: all three snow textures are CC0 material maps from Poly Haven.
 * World-space projection preserves the grain size from the kerb to the roof.
 */
import * as THREE from 'three';
import { Batch, mulberry32 } from './core.js';

export function makeSeason(scene,M,beds) {
  const loader=new THREE.TextureLoader();
  const read=(key,srgb=false)=>{
    const t=loader.load('./assets/textures/snow_01_'+key+'_1k.jpg');
    t.wrapS=t.wrapT=THREE.RepeatWrapping;
    t.anisotropy=4;
    if(srgb)t.colorSpace=THREE.SRGBColorSpace;
    return t;
  };
  const maps={map:read('diff',true),normalMap:read('nor_gl'),roughnessMap:read('rough')};
  const uniforms={
    snowLevel:{value:0},snowBase:{value:maps.map},snowSlope:{value:maps.normalMap},snowGrain:{value:maps.roughnessMap}
  };
  function mantle(mat,profile){
    mat.customProgramCacheKey=()=> 'ural-coating-v3-'+profile;
    mat.onBeforeCompile=(p)=>{
      Object.assign(p.uniforms,uniforms);
      p.vertexShader='varying vec3 snowP; varying float snowUp;\n'+
        p.vertexShader.replace('#include <project_vertex>',`
          snowP=(modelMatrix*vec4(transformed,1.)).xyz;
          snowUp=normalize(mat3(modelMatrix)*normal).y;
          #include <project_vertex>`);
      p.fragmentShader=`
        uniform float snowLevel;
        uniform sampler2D snowBase, snowSlope, snowGrain;
        varying vec3 snowP;
        varying float snowUp;
        `+p.fragmentShader.replace('#include <map_fragment>',`
          #include <map_fragment>
          vec2 suv=snowP.xz*vec2(.23,-.23);
          #if ${profile} == 4
            // Long, irregular changes in the grass colour break up the fine
            // repeating grain. Fade distant variation before it can shimmer.
            vec2 lawn=snowP.xz;
            float patchiness=sin(lawn.x*.42+sin(lawn.y*.24))*.12+
                             cos(dot(lawn,vec2(.25,.35)))*.16+
                             sin(dot(lawn,vec2(.073,.16)))*.11;
            float micro=texture2D(map,mat2(.89,-.28,.28,.89)*lawn).g;
            float imprint=1.+(micro-.112)*2.41;
            diffuseColor.rgb*=vec3(1.+patchiness,1.+patchiness*.64,1.+patchiness*.39)*imprint;
          #endif
          float cover=0.;
          if(snowLevel>.01 && snowUp>.6) {
            float detail=texture2D(snowGrain,suv*.54).g;
            float field=texture2D(snowSlope,suv*.16).r - .5;
            float grit=(detail-.83)*.58+field*.97;
            float mask=1.;
            #if ${profile} == 1
              // A meandering cleared footpath leads to the steps. Irregular
              // edges come from the real snow roughness and height gradients.
              float split=smoothstep(18.,26.,snowP.z);
              float track=abs(abs(snowP.x+sin(snowP.z*.285)*.42)-3.45*split);
              float path=smoothstep(.55,1.78,track+grit*4.);
              mask=.07+path*.91;
            #elif ${profile} == 2
              float road=abs(fract((dot(snowP.xz,vec2(.43537,.90025))+1.)*.29)-.5);
              mask=(.21+.51*smoothstep(.2,.4,road))+grit;
            #elif ${profile} == 5
              // Road bearings vary throughout the city. Wind and plough
              // residue have no periodic stripes across crossing streets.
              float patches=texture2D(snowGrain,mat2(.15,.104,-.104,.15)*suv).r;
              float crust=texture2D(snowSlope,suv*.083+vec2(.38,.19)).g;
              mask=.24+grit*.9+(patches-.82)*.29+(crust-.5)*.38;
            #elif ${profile} == 3
              mask=(.68+.24*smoothstep(1.,2.2,abs(snowP.x))+grit)*step(13.7,snowP.z)*step(snowP.y,1.26);
            #endif
            cover=clamp(mask,0.,1.)*snowLevel;
            vec2 farUV=mat2(.284,.184,-.184,.284)*suv+vec2(.63,.74);
            vec3 snowColor=mix(texture2D(snowBase,suv).rgb,texture2D(snowBase,farUV).rgb,.37);
            float fade=smoothstep(19.,134.,length(snowP.xz-cameraPosition.xz));
            snowColor=mix(snowColor,vec3(.818,.849,.88),fade*.84)*vec3(.962,.985,1.);
            diffuseColor.rgb=mix(diffuseColor.rgb,snowColor,cover);
          }`)
        .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
          if(cover>.001)roughnessFactor=mix(roughnessFactor,.925,cover);`)
        .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
          if(cover>.001){
            vec3 bump=texture2D(snowSlope,suv).xyz*2.-1.;
            vec3 snowN=normalize(mat3(viewMatrix)*vec3(bump.x,bump.z,-bump.y));
            float nearWeight=1.-.74*smoothstep(24.,117.,length(snowP.xz-cameraPosition.xz));
            normal=normalize(mix(normal,snowN,.51*cover*nearWeight));
          }`);
    };
    mat.needsUpdate=true;
  }
  mantle(M.grass,4); mantle(M.roof,0);
  mantle(M.courtPaver,1); mantle(M.courtAsphalt,2);
  mantle(M.paver,1); mantle(M.brick,1);
  mantle(M.asphalt,5); mantle(M.granite,3);

  // Low wind-shaped drifts are actual raised geometry resting on the forecourt;
  // no particle overlay, no flakes obstructing the perspective.
  const snow=new THREE.MeshStandardMaterial({...maps,roughness:.95,normalScale:new THREE.Vector2(.44,.44)});
  const rng=mulberry32(2306);
  const batch=new Batch();
  function bank(x,z,y,w,d,h){
    const g=new THREE.PlaneGeometry(w*2,d*2,20,14);
    g.rotateX(-Math.PI/2);
    const {position,uv}=g.attributes;
    for(let i=0;i<position.count;i++){
      const dx=position.getX(i), dz=position.getZ(i);
      const t=dx/w, v=dz/d;
      const form=Math.max(0,1-t*t-v*v);
      const rise=form*form*(1+Math.sin(t*4.9+v*1.14)*.12+Math.cos(v*4-t*1.43)*.085+.12*rng());
      position.setY(i,y-.065+rise*h);
      uv.setXY(i,(x+dx)*.23,-(z+dz)*.23);
    }
    g.computeVertexNormals();
    batch.add(g,snow,new THREE.Matrix4().makeTranslation(x,0,z));
  }
  for(const bed of beds){
    const w=Math.min(2.32,bed.h*.31);
    bank(bed.x,bed.z,.045,w,w*.91,.48+rng()*.28);
    bank(bed.x+.63,bed.z+.74,.042,w*.82,w*.65,.28+rng()*.13);
  }
  // Cap the clipped hedge and cover the exposed soil, not the footpaths.
  for(let i=-8;i<=8;i++)bank(.42+i*.793,29.79-i*.012,.79,1.02,.49,.168+rng()*.063);
  for(const [x,z,w,d] of [[-14.49,23.21,1.8,1.28],[-9.78,30.93,1.85,1.42],
                            [10.5,26.41,1.6,1.12],[0,26.68,3.62,2.06]])
    bank(x,z,.094,w,d,.24+rng()*.14);
  // The windrow follows the diagonal kerb of the lot. Leave a gap where
  // the footpath meets the paving so it never appears blocked.
  for(let i=0;i<10;i++){
    const u=-26.3-i*2.9, v=14.98;
    if(u<-38&&u>-48)continue;
    bank(.90025*u+.43537*v,-.43537*u+.90025*v,.036,2.18,1.74,.29+rng()*.18);
  }
  const drifts=batch.build(scene,{cast:true,receive:true,name:'winter-drifts'});
  let season='summer';
  const apply=node=>{
    if(node.name==='Winter twigs')node.visible=season==='winter';
    if(!node.isInstancedMesh)return;
    if(node.userData.summerGarden)node.visible=season!=='winter';
    if(node.name==='Clipped boxwood')node.material.color.setHex(season==='winter'?0xb0a895:0xffffff);
    if(node.name==='Summer canopy')node.visible=season!=='winter';
    if(node.name==='Spruce needles'){
      node.material.color.setHex(season==='winter'?0xe8f3ff:0xdae4ea);
      if(node.userData.needles)node.userData.needles.value=season==='winter'?1:0;
    }
  };
  const set=key=>{
    if(key!=='winter'&&key!=='summer')return;
    season=key;
    uniforms.snowLevel.value=key==='winter'?1:0;
    drifts.forEach(m=>m.visible=key==='winter');
    scene.traverse(apply);
  };
  window.addEventListener('model-ready',()=>scene.traverse(apply));
  set('summer');
  return {set,get:()=>season};
}
