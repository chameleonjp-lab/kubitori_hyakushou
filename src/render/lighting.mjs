import * as T from '../../vendor/three/three.mjs'
// Vertex-lit materials for distant troops and machines with a tight frame budget.
// Hemispherical fill, a warm sun, cool sky bounce, and a metallic highlight.
const swatches=new Map()
export function lacquer(metal=false,facing=T.FrontSide){
 const id=Number(metal)+':'+facing
 if(swatches.has(id))return swatches.get(id)
 const m=new T.ShaderMaterial({
  vertexColors:true,side:facing,
  defines:{POLISHED:metal?1:0},
  vertexShader:`
  #ifdef JOINT_COUNT
   attribute float joint;
   uniform mat4 joints[JOINT_COUNT];
  #endif
  varying vec3 paint;
  #ifdef RIBBON
   uniform vec3 baseTint;
   varying vec3 backPaint;
  #endif
  #ifdef HOMESPUN
   varying vec2 textileUV;
  #endif
  #include <morphtarget_pars_vertex>
  #ifdef POSE_BLEND
   attribute vec3 nextPosition;
   attribute vec3 nextNormal;
   #ifdef SINGLE_POSES
    uniform vec2 phases[JOINT_COUNT];
   #endif
   #ifdef READY_PRESENTATION
    attribute vec3 readyPosition;
    attribute vec3 readyNormal;
    #ifndef SINGLE_POSES
     attribute vec2 phaseMix;
    #endif
    #ifdef CURVE_PRESENTATION
     attribute vec3 curvePosition;
     attribute vec3 curveNormal;
    #endif
   #else
    #ifndef SINGLE_POSES
     attribute float phaseMix;
    #endif
   #endif
  #endif
  vec3 shadeFace(vec3 n,vec3 point,vec3 tint,float fog){
    vec3 toEye=normalize(cameraPosition-point);
    vec3 light=vec3(-.564,.718,-.410);
    float diffuse=max(0.,dot(n,light));
    float glaze=max(0.,dot(n,normalize(toEye+light)));
    float fill=max(0.,dot(n,vec3(.646,.612,.45)));
    float edge=1.-abs(dot(toEye,n));
    vec3 ambient=mix(vec3(.243,.149,.115),vec3(.66,.687,.716),n.y*.5+.5);
    vec3 sun=vec3(1.45,1.029,.637);
    vec3 lum=ambient+vec3(.249,.28,.327)*fill+sun*diffuse;
    float rim=edge*edge*max(0.,dot(n,vec3(-.50,.85,-.15)));
    vec3 c=tint*lum;
    #if POLISHED
     c+=sun*(.46*pow(glaze,28.)+.074*rim)+vec3(.048,.052,.071)*pow(max(n.y,0.),6.);
    #else
     c+=sun*(.057*pow(glaze,21.)+.064*rim);
    #endif
    return mix(sqrt(max(c,vec3(0.))),vec3(.879,.717,.54),fog);
  }
  void main(){
    #ifdef JOINT_COUNT
     mat4 transform=joints[int(joint)];
    #else
     mat4 transform=modelMatrix;
    #endif
    #ifdef USE_INSTANCING
     transform=transform*instanceMatrix;
    #endif
    #ifdef HOMESPUN
     textileUV=uv*vec2(2.,2.7);
    #endif
    vec3 transformed=position, objectNormal=normal;
    #include <morphtarget_vertex>
    #include <morphnormal_vertex>
    #ifdef POSE_BLEND
     #ifdef READY_PRESENTATION
      #ifdef SINGLE_POSES
       vec2 phaseMix=phases[int(joint)];
      #endif
      transformed=mix(position,nextPosition,phaseMix.x);
      objectNormal=mix(normal,nextNormal,phaseMix.x);
      #ifdef CURVE_PRESENTATION
       float curve=4.*phaseMix.x*(1.-phaseMix.x);
       transformed+=curve*.04*curvePosition;
       objectNormal+=curve*.25*curveNormal;
      #endif
      if(phaseMix.y<1.0){
       transformed=mix(readyPosition,transformed,phaseMix.y);
       objectNormal=mix(readyNormal,objectNormal,phaseMix.y);
      }
     #else
      #ifdef SINGLE_POSES
       float phaseMix=phases[int(joint)].x;
      #endif
      transformed=mix(position,nextPosition,phaseMix);
      objectNormal=mix(normal,nextNormal,phaseMix);
     #endif
    #endif
    vec4 world=transform*vec4(transformed,1.);
    #ifdef FITTED_CLOTH
     // Nonuniform sleeve and tunic scale needs the inverse transpose.
     // Convert the view-space normal back to the world-space light frame.
     vec3 n=normalize((normalMatrix*objectNormal)*mat3(viewMatrix));
    #else
     vec3 n=normalize(mat3(transform)*objectNormal);
    #endif
    vec4 eye=viewMatrix*world;
    float fog=1.-exp(-.00085*eye.z*eye.z);
    #ifdef RIBBON
     paint=shadeFace(n,world.xyz,color*baseTint,fog);
     backPaint=shadeFace(-n,world.xyz,color*baseTint,fog);
    #else
     paint=shadeFace(n,world.xyz,color,fog);
    #endif
    gl_Position=projectionMatrix*eye;
  }`,
  fragmentShader:`
  varying vec3 paint;
  #ifdef HOMESPUN
   varying vec2 textileUV;
   uniform sampler2D cloth;
  #elif defined(RIBBON)
   varying vec3 backPaint;
  #endif
  void main(){
   #ifdef HOMESPUN
    gl_FragColor=vec4(paint*(.48+.61*texture2D(cloth,textileUV).rgb),1.);
   #else
    #ifdef RIBBON
     gl_FragColor=vec4(gl_FrontFacing?paint:backPaint,1.);
    #else
     gl_FragColor=vec4(paint,1.);
    #endif
   #endif
  }
  `})
 m.userData.jointPalette=true
 swatches.set(id,m)
 return m
}
export function fieldMaterials(actor){
 const list=[],maps=new Map()
 actor.traverse(m=>{
  if(!m.isMesh||!m.material.vertexColors||m.material.isShaderMaterial)return
  const original=m.material
  let quick=lacquer(original.metalness>.16,original.side)
  // Keep the actual weave and the garment's authored morphs on low
  // power devices. Share its texture, avoiding a light pass per fragment.
  if(original.userData.ribbon){
   quick=quick.clone()
   quick.defines.RIBBON=1
   quick.uniforms.baseTint={value:original.color}
  }else if(original.map){
   if(!original.map.isDataTexture)return
   if(!maps.has(original)){
    const cloth=quick.clone()
    cloth.defines.HOMESPUN=1
    if(original.isMeshLambertMaterial)cloth.defines.FITTED_CLOTH=1
    cloth.uniforms.cloth={value:original.map}
    maps.set(original,cloth)
   }
   quick=maps.get(original)
  }
  list.push([m,quick,original])
 })
 return function setQuality(fast){
  for(let [m,quick,lit] of list)m.material=fast?quick:lit
 }
}
export function haze(mat){
 // Blend the actual ground plane into the distant mountain panorama.
 mat.blending=T.CustomBlending
 mat.blendSrc=T.SrcAlphaFactor;mat.blendDst=T.OneMinusSrcAlphaFactor
 mat.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <fog_fragment>',`
   #include <fog_fragment>
   gl_FragColor.a=1.-smoothstep(31.,57.,vFogDepth);
  `)
 }
}
