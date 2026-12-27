import {activeRange} from './upload.mjs'
import {fieldCulling} from './culling.mjs?v=field5'
import {plan,obstacle,laneAt,lowHeight,timber} from '../core/front.mjs'
import {haze} from './lighting.mjs?v=field4'
import * as T from '../../vendor/three/three.mjs'
import {earth,keyed as rand,clamp,edge} from '../core/sim.mjs?v=field3'
const {sin,cos,PI}=Math
export const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
const wood=new T.MeshLambertMaterial({color:0x71432a})
const bm=new T.MeshLambertMaterial({color:0x2a2221})
const bronze=new T.MeshStandardMaterial({color:0xa57945,roughness:.45,metalness:.36})
export function mesh(parent,geo,mat,x=0,y=0,z=0){
 const o=new T.Mesh(geo,mat)
 o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;parent.add(o)
 return o
}
const cylinder=new T.CylinderGeometry(1,1,1,8)
export function line(group,a,b,width,material=wood){
 const obj=mesh(group,cylinder,material)
 connect(obj,a,b,width)
 return obj
}
export function connect(obj,a,b,width){
 obj.position.copy(a).lerp(b,.5)
 obj.scale.set(width,a.distanceTo(b),width)
 obj.quaternion.setFromUnitVectors(V(0,1),b.clone().sub(a).normalize())
}
function surface(width,height,paint){
 const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height
 paint(canvas.getContext('2d'))
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace
 return map
}
const banners=new Map()
function mon(variant){
 if(banners.has(variant))return banners.get(variant)
 const tex=surface(160,448,c=>{
  c.fillStyle=['#a22b1b','#253037','#dfceb1'][variant];c.fillRect(0,0,160,448)
  c.strokeStyle=c.fillStyle=variant===2?'#302b28':'#f4dec3'
  c.lineWidth=7
  c.beginPath();c.arc(80,109,57,0,2*PI);c.stroke()
  for(let i=0;i<3;i++){
   c.beginPath();c.arc(80+sin(i*2.094)*26,109-cos(i*2.094)*26,21,0,2*PI);c.fill()
  }
  for(let j of [29,368,382])c.fillRect(0,j,160,6)
  for(let j=0;j<6500;j++){c.fillStyle='rgba(0,0,0,.13)';c.fillRect(rand(j)*160,rand(j+5)*448,1,2)}
 })
 const mat=new T.MeshLambertMaterial({map:tex,side:T.DoubleSide})
 banners.set(variant,mat)
 return mat
}
export function banner(g,x,y,z,kind,angle=0){
 const root=new T.Group();root.position.set(x,y,z);g.add(root)
 root.rotation.y=angle
 line(root,V(),V(0,3.91),.033);line(root,V(-.14,3.79),V(1.01,3.79),.023)
 const geo=new T.PlaneGeometry(.91,2.66,4,9)
 const cloth=mesh(root,geo,mon(kind),.48,2.39)
 cloth.userData.banner=true
 const base=geo.attributes.position.array.slice()
 return (t)=>{
  let attr=geo.attributes.position
  for(let j=0;j<attr.count;j++){
   let u=base[j*3],v=base[j*3+1],s=t*3.6+u*5.5+v*1.5+x
   attr.setXYZ(j,u+(1.33-v)*.024,v+.068*sin(s)*(.42+u),(.51+u)*(.13*sin(s)+.04*cos(v*6-t*2)))
  }
  attr.needsUpdate=true;geo.computeVertexNormals()
 }
}
// Every curtain is cut from the same pleated panel. Only its local
// transform varies. Banner cloth has its own animated geometry and UVs.
let curtain
function panel(){
 if(curtain)return curtain
 const geo=new T.PlaneGeometry(3,2.25,21,4)
 const attr=geo.attributes.position
 for(let i=0;i<attr.count;i++){
  const xx=attr.getX(i),v=attr.getY(i)
  attr.setXYZ(i,xx,v-.115*cos(xx*1.04),.066*sin(xx*10+v*.63)+.12*cos(xx*1.04))
 }
 geo.computeVertexNormals()
 const mat=mon(2).clone()
 mat.map=mon(2).map.clone();mat.map.offset.set(-.28,.046);mat.map.repeat.set(1.56,.55);mat.map.needsUpdate=true
 return curtain={geo,mat}
}
export function tent(g,x,y,z,rot){
 const o=new T.Group();o.position.set(x,y,z);o.rotation.y=rot;g.add(o)
 for(let u of [-3,3])line(o,V(u,0),V(u,2.68),.043)
 // Keep the central joint behind the cloth instead of over the commander's head.
 line(o,V(0,0,-.15),V(0,2.25,-.15),.036)
 const {geo,mat}=panel()
 for(let u of [-1.5,1.5])mesh(o,geo,mat,u,1.31,0)
}
export function camp(g){
 for(let j=-1;j<=1;j++)tent(g,j*6-1.42,0,-3.8,0)
 for(let i of [-1,1]){
  tent(g,i*5.55,0,-1.5,-i*PI*.43)
  banner(g,i*1.86,0,-1.3,i>0?0:1,.21*i)
  banner(g,i*2.85,0,-2.6,2,-.31*i)
 }
}
// Wheels of a given type have identical geometry, including the UV seam.
const cartWheel=new T.TorusGeometry(.61,.087,6,18)
const gunWheel=new T.TorusGeometry(.44,.062,6,18)
function barrier(parent,e){
 const g=new T.Group();parent.add(g)
 const pt=(x,h,z=0)=>V(x,earth(x,e.d)+h,z)
 g.position.z=-e.d
 for(let x=-timber.span;x<timber.span;x+=timber.pitch){
  const stump=e.k===8,axle=e.k===9
  const radius=stump?timber.logRadius:timber.railRadius,h=lowHeight-radius
  line(g,pt(x,h),pt(x+timber.pitch,h),radius)
  if(!stump&&!axle){
   line(g,pt(x,.091),pt(x+timber.pitch,.091),.063)
   line(g,pt(x,-.05,.16),pt(x+.05,lowHeight,-.16),.045)
   for(let j=1;j<=3;j++)line(g,pt(x+.04*j,h),pt(x+.04*j+.022,h),.119,bronze)
  }
  if(stump&&Math.abs(x)>2)line(g,pt(x,.16),pt(x+.38,lowHeight-.04,.19),.086)
  if(axle&&Math.abs(x)===timber.hub){
   let wheel=mesh(g,cartWheel,wood,x,earth(x,e.d)+h,0);wheel.rotation.y=PI*.5
   for(let k=0;k<5;k++)line(g,pt(x,h+.586*cos(k*PI/5),.586*sin(k*PI/5)),pt(x,h-.586*cos(k*PI/5),-.586*sin(k*PI/5)),.042)
  }
 }
 return g
}
export function gun(g,x,d){
 const o=new T.Group();g.add(o);o.position.set(x,earth(x,d),-d);o.rotation.y=x>0?-1.25:1.25
 line(o,V(0,.46,-.69),V(0,.89,.82),.19,bm)
 for(let t of [.23,.42,.93])line(o,V(0,.46+.43*t,-.69+t*1.51),V(0,.47+.43*t,-.64+t*1.51),.207,bronze)
 for(let i of [-1,1]){
  let wheel=mesh(o,gunWheel,wood,i*.37,.48,0);wheel.rotation.y=PI/2
  for(let j=0;j<5;j++){
   let a=j*PI/5
   line(o,V(i*.37,.48+sin(a)*.42,cos(a)*.42),V(i*.37,.48-sin(a)*.42,-cos(a)*.42),.024)
  }
  line(o,V(i*.24,.49,.43),V(i*.3,.09,-1.36),.12)
 }
 return o
}
// The illustrations are already encoded in display space. On software WebGL
// sample them directly and interpolate the fixed indirect lighting per vertex.
function landscape(tex,dome=false,field=false){
 return new T.ShaderMaterial({
  uniforms:{art:{value:tex},mist:{value:.032}},
  vertexColors:!dome,side:dome?T.BackSide:T.FrontSide,depthWrite:!dome,
  defines:{SKY:dome?1:0,FIELD:field?1:0},
  vertexShader:`
   uniform float mist;
   varying vec2 coord;
   varying vec4 wash;
   varying vec3 tint;
   void main(){
    vec4 pos=modelViewMatrix*vec4(position,1.);
    coord=uv;
    #if !SKY
     float fog=1.-exp(-mist*mist*pos.z*pos.z);
     wash=vec4(vec3(.892,.745,.60)*fog,1.);
     #if FIELD
      wash.w=1.-smoothstep(31.,57.,-pos.z);
     #endif
     tint=sqrt(max(vec3(0.),color))*(1.-fog);
    #endif
    gl_Position=projectionMatrix*pos;
   }`,
  fragmentShader:`
   uniform sampler2D art;
   varying vec2 coord;
   varying vec4 wash;
   varying vec3 tint;
   void main(){
    vec3 a=texture2D(art,coord).rgb;
    #if SKY
     gl_FragColor=vec4(a,1.);
    #else
     gl_FragColor=vec4(a*tint+wash.rgb,wash.a);
    #endif
   }`
 })
}
export function skyLight(scene,sky,duel=false){
 const hemi=new T.HemisphereLight(0xffebda,0xb79a85,1.34)
 scene.add(hemi)
 const fill=new T.DirectionalLight(0xd9ebff,.74);fill.position.set(5,4,2);scene.add(fill)
 const key=new T.DirectionalLight(0xffdda2,3.39)
 key.castShadow=true
 key.shadow.mapSize.set(768,768)
 const s=duel?3:10
 Object.assign(key.shadow.camera,{left:-s,right:s,top:s,bottom:-s,near:.4,far:52})
 key.shadow.bias=-.0004;key.shadow.normalBias=duel?.002:.012
 key.shadow.camera.updateProjectionMatrix()
 const sun=(x,d)=>{
  key.target.position.set(x,0,-d)
  key.position.set(x-11,14,-d+(duel?5:-8))
 }
 sun(0,0)
 scene.add(key,key.target)
 scene.fog=new T.FogExp2(0xe3bd98,duel?.052:.032)
 // Preserve the sky painting's angular proportions at every aspect ratio.
 const geom=new T.SphereGeometry(85,40,26)
 let dome=mesh(scene,geom,new T.MeshBasicMaterial({side:T.BackSide,map:sky,fog:false,depthWrite:false}))
 if(sky.colorSpace===T.NoColorSpace)dome.material=landscape(sky,true)
 dome.renderOrder=duel?9:-10;dome.castShadow=dome.receiveShadow=false
 const uv=geom.attributes.uv
 for(let i=0;i<uv.count;i++){
  let u=uv.getX(i),v=uv.getY(i);if(u<.245)u+=1
  uv.setXY(i,.52+(u-.75)*3.15,.205+(v-.5)*3.15)
 }
 sky.wrapS=T.MirroredRepeatWrapping;sky.needsUpdate=true
 // Rows of the panoramic sphere are indexed from the north pole down.
 // In the chase, skip rows completely below the opaque part of the ground.
 // A point at least 20m below the eye on the 85m sphere crosses ground
 // within 18m for a camera below 3.8m, even at the lowest terrain (-.307m).
 // The first two full rows below the equator stay for a conservative margin.
 const cutoff=40*3+14*40*6 // polar cap, then fourteen full rows
 return (x,d,cam,chase=false)=>{
  sun(x,d);dome.rotation.y=0;dome.position.copy(cam.position)
  const eye=cam.position
  const bounded=chase&&eye.y>.65&&eye.y<3.8&&Math.abs(eye.x)<20
  geom.setDrawRange(0,bounded?cutoff:geom.index.count)
 }
}
// Keep the three landscape buffers resident. Positions are reconstructed
// from local offsets so thousands of backtracks cannot accumulate drift.
function finish(job){
 let result
 do{result=job.next()}while(!result.done)
 return result.value
}
function* turf(x,d,width,depth,n,tex,flat=false,existing){
 const g=existing?.geometry??new T.PlaneGeometry(width,depth,n,Math.floor(n*depth/width))
 const p=g.attributes.position
 if(!existing){
  g.rotateX(-PI/2);g.translate(x,0,0)
  g.setAttribute('color',new T.BufferAttribute(new Float32Array(3*p.count),3))
  g.userData.rows=Float32Array.from({length:p.count},(_,i)=>p.getZ(i))
  g.userData.triangles=g.index.array.slice()
 }else{
  // The culler can reorder the live index buffer. Re-establish the full
  // plane before accumulating normals for the next section.
  g.index.array.set(g.userData.triangles)
  g.setDrawRange(0,g.index.count)
 }
 const c=g.attributes.color.array
 for(let j=0;j<p.count;j++){
  p.setZ(j,g.userData.rows[j]-d)
  const a=p.getX(j),z=-p.getZ(j)
  const v=(.69+.17*sin(a*1.44+z*.58)+.16*cos(a*.56-z*.66)+rand(j*1.58)*.12)*[1,.74,1.08,.98,.88,.65,.81,.91][laneAt(z)]
  p.setY(j,flat?0:earth(a,z))
  g.attributes.color.setXYZ(j,v,v*(.92+.22*sin(a*.34)),v*.85)
  g.attributes.uv.setXY(j,.203*a,-.203*z)
  if(j%384===383)yield
 }
 yield
 g.computeVertexNormals()
 yield
 // Bake soft indirect shading and directional light into the fixed relief.
 const normals=g.attributes.normal
 for(let i=0;i<c.length;i+=3){
  let n=i/3,brightness=.69+.44*normals.getY(n)-.64*normals.getX(n)-.4*normals.getZ(n)
  if(flat)brightness=1.06
  g.attributes.color.setXYZ(n,c[i]*brightness*1.04,c[i+1]*brightness*.911,c[i+2]*brightness*.824)
 }
 if(existing){
  g.boundingBox=g.boundingSphere=null
  p.needsUpdate=g.attributes.color.needsUpdate=g.attributes.uv.needsUpdate=true
  activeRange(g.index,g.index.count)
  return existing
 }
 if(tex.wrapS!==T.RepeatWrapping||tex.wrapT!==T.RepeatWrapping){tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=tex.colorSpace===T.NoColorSpace?1:2;tex.needsUpdate=true}
 const m=new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true,map:tex}))
 m.userData.fast=new T.MeshBasicMaterial({vertexColors:true,map:tex});m.userData.lit=m.material
 if(tex.colorSpace===T.NoColorSpace){
  const fast=landscape(tex,false,!flat)
  m.userData.fast=fast
  m.onBeforeRender=(gpu,scene)=>{fast.uniforms.mist.value=scene.fog.density}
  if(!flat){
   fast.blending=T.CustomBlending
   fast.blendSrc=T.SrcAlphaFactor;fast.blendDst=T.OneMinusSrcAlphaFactor
  }
 }else if(!flat)haze(m.userData.fast)
 if(!flat)haze(m.material)
 m.receiveShadow=true
 return m
}
function* meadow(root,seed,efficient,existing){
 // Curved individual blades in clumps, mixed with flattened stalks and debris.
 const geo=existing?.geometry??new T.BufferGeometry()
 if(!existing){
  const blades=1270*3
  for(const name of ['position','color'])
   geo.setAttribute(name,new T.BufferAttribute(new Float32Array(blades*12),3))
  geo.setIndex(new T.BufferAttribute(new Uint16Array(blades*6),1))
 }
 const {position:v,color:C}=geo.attributes,ix=geo.index.array
 let n=0,count=0
 for(let j=0;j<1270;j++){
  if(j&&j%96===0)yield
  let x=(rand(j*.355+seed)-.5)*52,d=rand(j+.6+seed)*54+seed-2
  let clear=sin(x*.68+d*.21)*cos(.77*d-x*.23)
  const h=(.051+rand(j)*.31)*(clear>.09?1:.27)*[1.16,.6,1.58,.86,.7,.42,1.31,.92][laneAt(seed+20)]
  if(efficient&&(Math.abs(x)>15||h<.068))continue
  for(let k=0;k<3;k++){
   let a=j*83+k*1.63,X=x+sin(a)*.23,z=-d+cos(a)*.192,y=earth(X,-z)-.022
   let r=.005+.012*rand(a),b=.31*sin(a+7.2)*h,T=h*(.7+rand(j+k)*.56)
   v.setXYZ(n,X-r,y,z);v.setXYZ(n+1,X+r,y,z)
   v.setXYZ(n+2,X+b,y+T*.65,z+.061);v.setXYZ(n+3,X+b*2+.05,y+T,z+.091)
   const col=.11+rand(j*5)*.17
   C.setXYZ(n,.12,.072,.024);C.setXYZ(n+1,.12,.077,.024)
   C.setXYZ(n+2,col,col*.78,.135);C.setXYZ(n+3,col*1.06,col*.89,.14)
   ix[count++]=n;ix[count++]=n+1;ix[count++]=n+2
   ix[count++]=n+2;ix[count++]=n+1;ix[count++]=n+3
   n+=4
  }
 }
 v.count=C.count=n;geo.index.count=count
 geo.setDrawRange(0,count)
 if(existing){
  geo.boundingBox=geo.boundingSphere=null
  activeRange(v,n);activeRange(C,n);activeRange(geo.index,count)
  return existing
 }
 let m=mesh(root,geo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}))
 m.castShadow=m.receiveShadow=false
 return m
}
export function ground(scene,tex,duel=false){
 if(duel){scene.add(finish(turf(0,0,36,36,8,tex,true)));camp(scene);return}
 const efficient=tex.colorSpace===T.NoColorSpace,tiles=[],flags=[]
 // Three overlapping ranges are enough for the chase and far fog. Recycle
 // buffers at 50 m boundaries rather than keep 1 km of grass on the phone.
 for(let index=0;index<3;index++){
  const chunk=new T.Group();scene.add(chunk)
  const rocks=new T.InstancedMesh(new T.IcosahedronGeometry(1,0),new T.MeshLambertMaterial({color:0x665043}),115)
  rocks.frustumCulled=false;chunk.add(rocks)
  const symbols=[]
  for(let j=0;j<13;j++){
   const group=new T.Group();chunk.add(group)
   const flag={group,fn:banner(group,0,0,0,j%4===0?2:0)}
   symbols.push(flag);flags.push(flag)
  }
  rocks.instanceMatrix.setUsage(T.DynamicDrawUsage)
  tiles.push({chunk,rocks,symbols,matrices:new Float32Array(115*16),selected:new Uint8Array(115)})
 }
 const dummy=new T.Object3D(),selection=fieldCulling()
 function* rebuild(tile,id,low){
  const {chunk,rocks,symbols}=tile,z=id*50
  const ground=yield* turf(0,z+25,84,50,efficient?56:84,tex,false,tile.ground)
  if(!tile.ground){chunk.add(ground);tile.ground=ground}
  selection.invalidate(ground.geometry)
  yield
  ground.geometry.computeBoundingSphere()
  yield
  if(low)selection.prepare(ground.geometry)
  yield
  tile.grass=yield* meadow(chunk,z,efficient,tile.grass)
  selection.invalidate(tile.grass.geometry)
  yield
  tile.grass.geometry.computeBoundingSphere()
  yield
  if(low)selection.prepare(tile.grass.geometry)
  yield
  for(let j=0;j<115;j++){
   const d=z+rand(j*15+id)*50,x=(rand(j+.1+id*121)-.5)*40,s=.037+.094*rand(j*.21)
   dummy.position.set(x,earth(x,d)-.014,-d);dummy.scale.set(s,s*.68,s*1.42)
   dummy.rotation.set(0,j,j*.57);dummy.updateMatrix();rocks.setMatrixAt(j,dummy.matrix)
  }
  tile.matrices.set(rocks.instanceMatrix.array)
  tile.selected.fill(1)
  rocks.count=115
  rocks.instanceMatrix.needsUpdate=true
  for(let j=0;j<symbols.length;j++){
   const item=symbols[j],k=id*17+j
   let x=(rand(k*3.4+7)-.5)*42,d=z+rand(k+25)*50
   if(Math.abs(x)<4.1)x+=Math.sign(x||1)*4.1
   item.wind=undefined
   item.x=x;item.d=d;item.y=earth(x,d);item.group.rotation.y=rand(k)*2.54-1.27
   item.group.position.set(x,item.y,-d)
  }
 }
 // Keep the same three tiles through a retreat. Rebuilding the first
 // tile at 9 m, then undoing and repeating that work cost three uploads.
 let first=null
 function assign(d,low){
  if(first===null||d<first*50+6||d>=(first+1)*50+12){
   first=Math.floor((d-9)/50)
   for(let id=first;id<first+3;id++){
    const tile=tiles[(id%3+3)%3]
    if(tile.id===id)continue
    // Supersede unfinished work when a retreat or restart changes the
    // window. Each job overwrites its own complete, fixed-capacity slot.
    tile.id=id
    tile.job=rebuild(tile,id,low)
   }
  }
 }
 // Reuse the same slots after a long jump. The caller can yield between
 // slices while the old menu is still visible and the run has no clock.
 function relocate(d,low){
  assign(d,low)
  if(!tiles.some(tile=>tile.job))return
  return (async()=>{
   let begin=performance.now()
   for(const tile of tiles)while(tile.job){
    if(tile.job.next().done)tile.job=null
    if(performance.now()-begin>=4){
     await new Promise(resolve=>requestAnimationFrame(resolve))
     begin=performance.now()
    }
   }
  })()
 }
 function scroll(d,low){
  assign(d,low)
  for(const tile of tiles){
   const dz=tile.id*50-d
   tile.chunk.visible=dz<70&&dz> -62
   // A forward handoff happens 88m ahead of the camera. Use the
   // invisible 18m before the 70m boundary to generate one slice per
   // paint. A jump to camp or a retreat may need the tile immediately.
   if(tile.job){
    if(tile.chunk.visible||!tile.grass){finish(tile.job);tile.job=null}
    else if(tile.job.next().done)tile.job=null
   }
   tile.grass.visible=dz<(low?33:51)
  }
 }
 scroll(0,false)
 for(let side of [-1,1]){
  tent(scene,6.6*side,earth(6.6*side,edge),-edge,0)
  banner(scene,3.3*side,earth(3.3*side,edge),-edge,0)
 }
 // Test the immutable source transforms, even while retreating. Reuse
 // the instance buffer until the visible set actually changes.
 const stone=new T.Sphere(V(),.23)
 function clipRocks({rocks,matrices,selected},low){
  if(!low&&rocks.count===selected.length)return
  let changed=false
  for(let i=0;i<selected.length;i++){
   stone.center.fromArray(matrices,16*i+12)
   const show=Number(!low||selection.intersects(stone))
   if(show!==selected[i]){selected[i]=show;changed=true}
  }
  if(!changed)return
  rocks.count=0
  for(let i=0;i<selected.length;i++){
   if(!selected[i])continue
   const dest=16*rocks.count++
   for(let j=0;j<16;j++)rocks.instanceMatrix.array[dest+j]=matrices[16*i+j]
  }
  activeRange(rocks.instanceMatrix,rocks.count)
 }
 function clip(camera,low){
  if(low)selection.begin(camera)
  for(const tile of tiles){
   const {chunk,ground,grass}=tile
   if(!chunk.visible)continue
   clipRocks(tile,low)
   selection.clip(ground.geometry,low)
   if(grass.visible)selection.clip(grass.geometry,low)
  }
 }
 return {flags,scroll,clip,relocate}
}
// The headquarters is rigid. Bake transforms in its local frame before
// placing it at the finish. Keep separate materials and the same shadows.
function groupCamp(hq){
 const batches=new Map()
 hq.updateMatrixWorld(true)
 hq.traverse(o=>{
  if(!o.isMesh||o.geometry!==cylinder&&o.geometry!==curtain.geo)return
  if(!batches.has(o.material))batches.set(o.material,[])
  batches.get(o.material).push(o)
 })
 for(const [material,parts] of batches){
  const group=new T.InstancedMesh(parts[0].geometry,material,parts.length)
  parts.forEach((part,i)=>{
   group.setMatrixAt(i,part.matrixWorld)
   part.removeFromParent()
  })
  group.castShadow=group.receiveShadow=true
  hq.add(group)
 }
}
export function landmarks(scene){
 const hq=new T.Group()
 camp(hq)
 for(let i of [-1,1]){
  // The runner passes between the two curtains before the final metre.
  tent(hq,i*4.54,0,1.48,-i*.08)
  line(hq,V(1.56*i,0,1.46),V(1.56*i,3.42,1.46),.077)
  for(let n=0;n<3;n++)line(hq,V(i*1.56,2.49+.115*n,1.46),V(i*1.56,2.54+.115*n,1.46),.09,bronze)
  tent(hq,i*10.5,0,.36,-i*.43)
  const standard=new T.Group()
  standard.position.set(i*4.6,0,-2.5);standard.scale.set(1.64,1.65,1.64)
  hq.add(standard);banner(standard,0,0,0,0,i*.22)
 }
 line(hq,V(-1.87,3.15,1.46),V(1.87,3.15,1.46),.063)
 groupCamp(hq)
 hq.position.set(0,earth(0,edge),-edge)
 scene.add(hq)
 const props=[{obj:hq,d:edge+1}],battery=[]
 let current=plan
 for(const e of plan){
  if(obstacle(e.k))props.push({d:e.d,obj:barrier(scene,e)})
  if(e.k===2)battery.push({d:e.d+10,obj:gun(scene,e.side*8,e.d+10)})
 }
 props.push(...battery)
 function show(d,course=plan){
  if(course!==current){
   let i=0
   for(const e of course)if(e.k===2){
    const mount=battery[i++],x=e.side*8
    mount.d=e.d+10
    mount.obj.position.set(x,earth(x,mount.d),-mount.d)
    mount.obj.rotation.y=x>0?-1.25:1.25
   }
   current=course
  }
  for(const {obj,d:z} of props)obj.visible=z-d> -4.7&&z-d<64
 }
 show.hq=hq
 show.groups=props.map(item=>item.obj)
 return show
}

// Rigid cannon spokes, rails and pegs share one cylinder. Keep separate batches
// for each local assembly so it can still move and be culled as a unit.
export function groupTimber(parent){
 const poles=new Map()
 for(let o of parent.children){
  if(o.geometry===cylinder){
   if(!poles.has(o.material))poles.set(o.material,[])
   poles.get(o.material).push(o)
  }else if(o.isGroup)groupTimber(o)
 }
 for(let [mat,items] of poles){
  if(items.length<4)continue
  let group=new T.InstancedMesh(cylinder,mat,items.length)
  items.forEach((o,i)=>{o.updateMatrix();group.setMatrixAt(i,o.matrix);parent.remove(o)})
  group.castShadow=group.receiveShadow=true
  parent.add(group)
 }
}

// A rising flock on the riverbank, above the broken carts and at the
// headquarters. Reuse one mesh for the entire flight. Keep the silhouettes
// high and well behind the coloured weapon guides.
export function crows(scene){
 const count=11,g=new T.BufferGeometry(),p=new T.BufferAttribute(new Float32Array(count*9*3),3)
 g.setAttribute('position',p.setUsage(T.DynamicDrawUsage))
 const triangles=[]
 for(let n=0;n<count;n++){
  const b=n*9
  for(const i of [0,1,2,1,3,2,1,4,3,3,4,5,1,6,2,1,7,6,6,7,8])triangles.push(b+i)
 }
 g.setIndex(triangles)
 const flock=mesh(scene,g,new T.MeshBasicMaterial({color:0x29201c,side:T.DoubleSide}))
 flock.frustumCulled=flock.castShadow=flock.receiveShadow=false
 return (r,start)=>{
  const {cp,d,time}=r
  const t=(d-cp)/6.25
  flock.visible=!start&&(cp===125||cp===500||cp===875)&&t>=0&&t<2.65
  if(!flock.visible)return
  const side=cp===500?-1:1
  for(let j=0;j<count;j++){
   const a=j*7.13,u=t-.46*rand(a)
   const x=side*(-9+u*9+4*rand(a+15)),z=-cp-19+rand(a+8)*6-u*2
   const y=4.85+1.42*rand(a+5)+1.08*u+.12*sin(4*u+a)
   const flight=time*(14+rand(a)*6)+a,up=.39*sin(flight),tip=up+.31*sin(flight-.83)
   const i=j*9
   p.setXYZ(i,x-.46*side,y+.03,z)
   p.setXYZ(i+1,x+.36*side,y+.04,z)
   p.setXYZ(i+2,x-.19*side,y-.08,z+.078)
   p.setXYZ(i+3,x-.28*side,y+up,z-.42)
   p.setXYZ(i+4,x+.14*side,y+up,z-.43)
   p.setXYZ(i+5,x-.38*side,y+tip,z-.77)
   p.setXYZ(i+6,x-.29*side,y+up,z+.43)
   p.setXYZ(i+7,x+.15*side,y+up,z+.44)
   p.setXYZ(i+8,x-.39*side,y+tip,z+.78)
  }
  p.needsUpdate=true
 }
}
