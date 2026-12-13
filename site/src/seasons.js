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
    mat.customProgramCacheKey=()=> 'ural-coating-v2-'+profile;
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
          float cover=0.;
          if(snowLevel>.01 && snowUp>.6) {
            float detail=texture2D(snowGrain,suv*.54).g;
            float field=texture2D(snowSlope,suv*.16).r - .5;
            float grit=(detail-.83)*.58+field*.97;
            float mask=1.;
            #if ${profile} == 1
              // A meandering cleared footpath leads to the steps. Irregular
              // edges come from the real snow roughness and height gradients.
              float track=abs(snowP.x+sin(snowP.z*.285)*1.1);
              float path=smoothstep(.55,1.78,track+grit*4.);
              mask=.07+path*.91;
            #elif ${profile} == 2
              float road=abs(fract((snowP.z+1.)*.29)-.5);
              mask=(.21+.51*smoothstep(.2,.4,road))+grit;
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
  mantle(M.grass,0); mantle(M.roof,0);
  mantle(M.paver,1); mantle(M.brick,1);
  mantle(M.asphalt,2); mantle(M.granite,3);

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
    bank(bed.x,bed.z,.11,3.15,3.13,.68+rng()*.31);
    bank(bed.x+.76,bed.z+1.32,.11,2.5,1.76,.35+rng()*.17);
  }
  for(const s of [-1,1]){
    bank(s*19.5,9.5,.11,11.5,1.9,.52);
    bank(s*29.6,26,.11,2.21,13.8,.64);
    bank(s*18.2,42.1,.11,12.92,1.71,.41);
  }
  const drifts=batch.build(scene,{cast:true,receive:true,name:'winter-drifts'});
  let season='summer';
  const apply=node=>{
    if(node.name==='Winter twigs')node.visible=season==='winter';
    if(!node.isInstancedMesh)return;
    if(node.name==='Summer canopy')node.visible=season!=='winter';
    if(node.name==='Spruce needles')node.material.color.setHex(season==='winter'?0xb1cce2:0x96b9db);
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
