import {activeRange} from './upload.mjs'
import {attackRanges} from './ranges.mjs?v=field3'
import {barrage} from './barrage.mjs?v=field6'
import {volley,laneAt} from '../core/front.mjs'
import {fieldMaterials,lacquer} from './lighting.mjs?v=field4'
import {mobilize,openingLength,charge} from './opening.mjs?v=field6'
import * as T from '../../vendor/three/three.mjs'
import {farmer} from '../models/farmer.mjs'
import {warrior,batchBody} from '../models/warrior.mjs?v=field6'
import {horse} from '../models/horse.mjs'
import {katana} from '../models/hands.mjs'
import {sockets,fieldBlade} from '../models/sword.mjs'
import {dt,earth,keyed,edge,clamp,mix,motion} from '../core/sim.mjs?v=field3'
import {V,mesh,line,connect,skyLight,ground,crows,landmarks,groupTimber} from './land.mjs?v=field6'

const {PI,sin,cos,abs,hypot}=Math
const vector=([x,y,d])=>V(x,y,-d)
const shadows=(g,on=true)=>g.traverse(o=>{if(o.isMesh)o.castShadow=o.receiveShadow=on})
function shadeMap(){
 const n=64,data=new Uint8Array(n*n*4)
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const u=(i-32)/32,v=(j-32)/32
  data.set([4,2,1,Math.floor(176*(Math.max(0,1-u*u-v*v)**1.32))],4*(j*n+i))
 }
 const tex=new T.DataTexture(data,n,n);tex.needsUpdate=true;tex.magFilter=T.LinearFilter
 return tex
}
// A pose with many soldiers uses the normal instanced path. On a narrow
// screen most visible poses have just ONE soldier each. Draw those together
// using the same vertices, signed curve bytes, phase weights and transforms.
// Two banks per motion keep the uniform count within WebGL 2's minimum.
function singles(scene,poses){
 const geometry=new T.BufferGeometry(),transforms=[],mixes=[],slices=[]
 const material=poses[0].material.clone()
 material.defines.JOINT_COUNT=poses.length
 material.defines.SINGLE_POSES=1
 material.uniforms.joints={value:transforms}
 material.uniforms.phases={value:mixes}
 let vertices=0,indices=0
 for(const {geometry:g} of poses){
  vertices+=g.attributes.position.count
  indices+=g.index.count
 }
 const joint=new T.Uint8BufferAttribute(new Uint8Array(vertices),1)
 for(const [key,attr] of Object.entries(poses[0].geometry.attributes)){
  if(key==='phaseMix')continue
  const dst=new attr.array.constructor(vertices*attr.itemSize)
  let at=0
  for(const pose of poses){
   const data=pose.geometry.attributes[key].array
   dst.set(data,at);at+=data.length
  }
  geometry.setAttribute(key,new T.BufferAttribute(dst,attr.itemSize,attr.normalized))
 }
 const Index=vertices>=65535?Uint32Array:Uint16Array
 geometry.setAttribute('joint',joint)
 geometry.setIndex(new T.BufferAttribute(new Index(indices),1).setUsage(T.DynamicDrawUsage))
 let vertex=0
 for(const [i,pose] of poses.entries()){
  const {attributes,index}=pose.geometry
  const src=new Index(index.count)
  for(let j=0;j<src.length;j++)src[j]=index.array[j]+vertex
  slices.push(src)
  joint.array.fill(i,vertex,vertex+attributes.position.count)
  vertex+=attributes.position.count
  transforms.push(new T.Matrix4())
  mixes.push(new T.Vector2())
 }
 const mesh=new T.Mesh(geometry,material)
 mesh.frustumCulled=mesh.visible=false
 scene.add(mesh)
 let mask=-1
 return (prime=false)=>{
  let visible=0
  for(let i=0;i<poses.length;i++){
   const pose=poses[i]
   if(!prime&&pose.count!==1)continue
   visible|=1<<i
   if(!prime)pose.visible=false
   transforms[i].fromArray(pose.instanceMatrix.array)
   const mix=pose.geometry.attributes.phaseMix
   mixes[i].set(mix.getX(0),mix.itemSize===2?mix.getY(0):0)
  }
  mesh.visible=visible!==0
  if(!visible||visible===mask)return
  mask=visible
  let offset=0
  for(let i=0;i<poses.length;i++)if(mask&(1<<i)){
   geometry.index.array.set(slices[i],offset)
   offset+=slices[i].length
  }
  geometry.setDrawRange(0,offset)
  activeRange(geometry.index,offset)
 }
}

// A shared pose library for distant regiments. Each instance has real depth and an independent phase.
export function battalion(scene,combine=false){
 const lib=[],midpoints=[]
 const sampleVector=new T.Vector3(),sampleNormal=new T.Matrix3()
 // Sample half a stride interval with the same rig and weapon.
 function ordinaryMidpoint(actor,phase,weapon){
  actor.pose({time:0,phase,step:.94,advance:1,charge:1,lean:.21,weapon,strike:.04});actor.updateMatrixWorld()
  const p=[],n=[]
  actor.traverseVisible(o=>{
   if(!o.isMesh)return
   const from=o.geometry.attributes.position,normal=o.geometry.attributes.normal
   sampleNormal.getNormalMatrix(o.matrixWorld)
   for(let k=0;k<from.count;k++){
    sampleVector.fromBufferAttribute(from,k).applyMatrix4(o.matrixWorld)
    p.push(Math.fround(sampleVector.x),Math.fround(sampleVector.y),Math.fround(sampleVector.z))
    sampleVector.fromBufferAttribute(normal,k).applyNormalMatrix(sampleNormal)
    n.push(Math.fround(sampleVector.x),Math.fround(sampleVector.y),Math.fround(sampleVector.z))
   }
  })
  return {p,n}
 }
 function curveAttribute(a,b,mid,scale){
  const buffer=new Int8Array(a.length)
  if(!mid||b.length!==a.length||mid.length!==a.length)return new T.Int8BufferAttribute(buffer,3,true)
  for(let i=0;i<a.length;i++){
   const v=(mid[i]-(a[i]+b[i])*.5)/scale
   // Another wardrobe may exceed our diagnostic range; then keep the
   // existing linear interpolation for this attribute, without clipping.
   if(!Number.isFinite(v)||Math.abs(v)>1){buffer.fill(0);break}
   buffer[i]=Math.round(v*127)
  }
  return new T.Int8BufferAttribute(buffer,3,true)
 }
 const still=lacquer(false,T.DoubleSide),mat=still.clone()
 mat.defines.POSE_BLEND=1
 // Ordinary distant infantry walking only. Reuse geometry and existing ready pose.
 const entering=mat.clone();entering.defines.READY_PRESENTATION=1;entering.defines.CURVE_PRESENTATION=1
 // Keep straw hats and spear carriers distinct from plated swordsmen
 // at the cut to articulated joints. Keep both ends of the bow draw in one batch.
 const kinds=3,cycle=8,march=kinds*cycle,bow=march*2,wait=bow+2,perSide=wait+kinds
 for(let team=0;team<2;team++){
  const soldier=warrior({team,crowd:true,detail:0}),archer=warrior({team,crowd:true,detail:0,peasant:true})
  for(let j=0;j<perSide;j++){
   const type=j>=wait?j-wait:Math.floor(j%march/cycle)
   const actor=type===2||(j>=bow&&j<wait)?archer:soldier
   const phase=(j%cycle)*2*PI/cycle
   const weapon=type?'spear':'katana'
   actor.pose(j>=wait?{time:0,step:0,phase:0,weapon,charge:1}:j>=bow?{time:0,phase:0,weapon:'bow',step:0,strike:j-bow}:
    j>=march?{time:0,phase,step:.94,advance:1,charge:1,lean:.21,weapon,strike:.04}:
    {time:0,phase,step:.78,strike:clamp(sin(phase)*1.25),block:clamp(-sin(phase)),weapon})
   if(j===bow+1){
    // The released shaft has left the hands. Keep a degenerate copy
    // at the nock so the vertex order matches the drawn pose exactly.
    const tip=actor.getObjectByName('arrow')
    tip.visible=true;tip.scale.setScalar(.00001)
   }
   actor.updateMatrixWorld()
   const g=new T.BufferGeometry(),p=[],c=[],n=[],ix=[]
   actor.traverseVisible(o=>{
    if(!o.isMesh)return
    const geometry=o.geometry.clone().applyMatrix4(o.matrixWorld)
    let offset=p.length/3
    for(let k of geometry.index.array)ix.push(k+offset)
    p.push(...geometry.attributes.position.array)
    c.push(...geometry.attributes.color.array)
    n.push(...geometry.attributes.normal.array)
    geometry.dispose()
   })
   for(const [name,arr] of [['position',p],['normal',n],['color',c]])g.setAttribute(name,new T.Float32BufferAttribute(arr,3))
   g.setIndex(ix)
   const inst=new T.InstancedMesh(g,j<=bow?mat:still,96);inst.count=0;inst.frustumCulled=false
   scene.add(inst);lib.push(inst)
   if(j>=march&&j<bow)midpoints[lib.length-1]=ordinaryMidpoint(actor,phase+PI/cycle,weapon)
  }
 }
 // Share adjacent poses. Marching instances carry a second weight
 // for blending out of the ready stance.
 for(let i=0;i<lib.length;i++){
  const pose=i%perSide,mesh=lib[i],geo=mesh.geometry
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  if(pose>bow)continue
  const ordinaryMarch=pose>=march&&pose<bow
  if(ordinaryMarch){
   mesh.material=entering
   const base=i-pose,readyGeo=lib[base+wait+Math.floor((pose-march)/cycle)].geometry
   geo.setAttribute('readyPosition',readyGeo.attributes.position)
   geo.setAttribute('readyNormal',readyGeo.attributes.normal)
  }
  const next=lib[(pose+1)%cycle||pose===bow?i+1:i+1-cycle].geometry
  geo.setAttribute('nextPosition',next.attributes.position)
  geo.setAttribute('nextNormal',next.attributes.normal)
  if(ordinaryMarch){
   const middle=midpoints[i]
   geo.setAttribute('curvePosition',curveAttribute(geo.attributes.position.array,next.attributes.position.array,middle?.p,.04))
   geo.setAttribute('curveNormal',curveAttribute(geo.attributes.normal.array,next.attributes.normal.array,middle?.n,.25))
  }
  const width=ordinaryMarch?2:1
  geo.setAttribute('phaseMix',new T.InstancedBufferAttribute(new Float32Array(mesh.instanceMatrix.count*width),width).setUsage(T.DynamicDrawUsage))
 }
 // One conservative local envelope covers both interpolated poses, the
 // ready stance and the maximum curved stride displacement. Test it after
 // the actor's final rotation, just before writing an instance.
 const bounds=lib.map(({geometry:g})=>{
  const a=g.attributes,box=new T.Box3(),scratch=new T.Box3()
  for(const attr of [a.position,a.nextPosition,a.readyPosition]){
   if(attr)box.union(scratch.setFromBufferAttribute(attr))
  }
  return box.expandByScalar(a.curvePosition ? .041 : .001)
 })
 const grouped=[]
 if(combine)for(const material of [mat,entering]){
  const poses=lib.filter(o=>o.material===material)
  for(let i=0;i<poses.length;i+=25)grouped.push(singles(scene,poses.slice(i,i+25)))
 }
 const box=new T.Box3()
 midpoints.length=0
 const dummy=new T.Object3D()
 return {
  reset(){for(let o of lib)o.count=0},
  // Each pose has its own vertex buffers. Touch all of them under the
  // title scissor so a new stride cannot trigger its first upload at speed.
  prepare(){
   dummy.matrix.makeTranslation(0,0,-1)
   for(const o of lib){o.visible=true;o.count=1;o.setMatrixAt(0,dummy.matrix);activeRange(o.instanceMatrix,1)}
   for(const draw of grouped)draw(true)
  },
  use(a,displayPhase=a.phase,frustum){
   const type=a.weapon==='spear'?(a.peasant?2:1):0
   const ready=a.charge>.3&&!(a.advance>.08)
   const phase=displayPhase*cycle/(2*PI),frame=Math.floor(phase)
   const pose=a.archer?bow:ready?wait+type:
    (a.charge>.3?march:0)+type*cycle+((frame%cycle+cycle)%cycle)
   const index=a.team*perSide+pose,b=lib[index]
   if(b.count>=b.instanceMatrix.count)return
   dummy.position.set(a.x,earth(a.x,a.d),-a.d)
   const enteringWalk=b.material===entering
   const u=enteringWalk?clamp((a.advance-.08)/.08):1
   const stride=u*u*(3-2*u)
   dummy.rotation.y=a.yaw+((ready?1:enteringWalk?1-stride:0)*.019*sin(a.phase*.24))
   dummy.updateMatrix()
   if(frustum&&!frustum.intersectsBox(box.copy(bounds[index]).applyMatrix4(dummy.matrix)))return
   if(enteringWalk)b.geometry.attributes.phaseMix.setXY(b.count,phase-frame,stride)
   else if(pose<=bow)b.geometry.attributes.phaseMix.setX(b.count,pose===bow?clamp(a.strike||0):phase-frame)
   b.setMatrixAt(b.count++,dummy.matrix)
  },
  flush(){
   for(const o of lib)o.visible=!!o.count
   for(const draw of grouped)draw()
   for(let o of lib){
    if(!o.visible)continue
    activeRange(o.instanceMatrix,o.count)
    if(o.material===mat||o.material===entering)activeRange(o.geometry.attributes.phaseMix,o.count)
   }
  }
 }
}
// Keep the fixed simulation and all world transforms untouched. In the
// ordinary formation the display phase is linear in the source clock.
// Use its fractional render time only for the shared walking visuals.
export function walkingPhase(a,r,remainder){
  if(!remainder||!(a.advance>.08)||!(a.charge>.3)||
   a.archer||a.edge||a.finisher||a.incoming||a.rear||!(a.strike<=.041)||a.block||a.recoil||
   !Number.isSafeInteger(a.id)||!Number.isFinite(a.phase)||!r.squads?.includes(a))return a.phase
  const u=clamp((a.advance-.08)/.08)
  return a.phase+u*u*(3-2*u)*remainder*(6.9+.79*sin(a.id*1.61))
}
export function theater(canvas,imgs){
 const gpu=new T.WebGLRenderer({canvas,antialias:false,alpha:false,powerPreference:'high-performance',preserveDrawingBuffer:false})
 gpu.shadowMap.enabled=true;gpu.shadowMap.type=T.PCFShadowMap
 const gl=gpu.getContext(),dbg=gl.getExtension('WEBGL_debug_renderer_info')
 const adapter=dbg?gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL):''
 const economy=/llvmpipe|swiftshader|software|softpipe/i.test(adapter)
 const front=new T.Scene(),cam=new T.PerspectiveCamera(57,1,.07,117)
 const dirt=new T.Texture(imgs[2]),sky=new T.Texture(imgs[4]);dirt.colorSpace=sky.colorSpace=economy?T.NoColorSpace:T.SRGBColorSpace
 const light=skyLight(front,sky)
 const land=ground(front,dirt),flock=crows(front),scenery=landmarks(front),rain=barrage(front)
 const crowd=battalion(front,true)
 const shadowMat=new T.MeshBasicMaterial({map:shadeMap(),transparent:true,depthWrite:false})
 const plane=new T.PlaneGeometry(1,1);plane.rotateX(-PI/2)
 const pads=new T.InstancedMesh(plane,shadowMat,144);pads.frustumCulled=false;front.add(pads)
 const dmy=new T.Object3D()
 function pad(x,d,w=1.13,l=.84){
  if(pads.count===144)return
  dmy.position.set(x,earth(x,d)+.054,-d)
  dmy.rotation.set((earth(x,d+.1)-earth(x,d-.1))*5,0,(earth(x+.1,d)-earth(x-.1,d))*5)
  dmy.scale.set(w,1,l);dmy.updateMatrix();pads.setMatrixAt(pads.count++,dmy.matrix)
 }
 const footWorld=V()
 function soles(actor,width=.37,length=.46){
  for(const point of actor.contacts){
   footWorld.copy(point).applyQuaternion(actor.quaternion).add(actor.position)
   if(footWorld.y-earth(footWorld.x,-footWorld.z)>.235)continue
   pad(footWorld.x,-footWorld.z,width,length)
  }
 }
 let ridersBatched=false
 const hero=farmer();front.add(hero);shadows(hero)
 const opening=mobilize(front,hero)
 groupTimber(front)
 const captain=horse({coat:'grey'}),outrider=warrior({team:1,detail:1});captain.add(outrider);front.add(captain);shadows(captain)
 const earthMeshes=[]
 front.traverse(item=>{if(item.userData.fast)earthMeshes.push(item)})
 const mount=horse(),sam=warrior({team:0,detail:1});mount.add(sam);front.add(mount);shadows(mount)
 const quality=[fieldMaterials(hero),fieldMaterials(mount),fieldMaterials(captain)]
 // The enemy commander and his two guards are in view before the
 // threshold. They never add a new hit box or a final input prompt.
 const retinue=[-1,0,1].map(side=>{
  const actor=warrior({team:0,chief:!side,detail:side?1:2})
  const x=side*1.45,d=edge+(side?2.48:3.05)
  actor.position.set(x,earth(x,d),-d)
  actor.visible=false;front.add(actor);shadows(actor)
  quality.push(fieldMaterials(actor))
  return {actor,side,x,d}
 })
 const fighters=new Map(),viewVolume=new T.Frustum(),projection=new T.Matrix4()
 let batch=false
 function next(team,peasant,detail){
  let key=team+':'+!!peasant+':'+detail
  if(!fighters.has(key))fighters.set(key,[])
  let pool=fighters.get(key),o=pool.find(o=>!o.visible)
  if(!o){
   o=warrior({team,peasant,detail})
   pool.push(o);front.add(o)
   const q=detail?null:fieldMaterials(o)
   if(q)quality.push(q)
   if(batch){
    q?.(true)
    batchBody(o,viewVolume,true,true)
   }
   q?.(lo)
  }
  o.visible=true;return o
 }
 const silver=new T.MeshStandardMaterial({color:0xf0f7fe,metalness:.19,roughness:.18,emissive:0x494546})
 const sword=katana(economy);front.add(sword)
 const lance=new T.Group();front.add(lance)
 line(lance,V(0,-.8),V(0,1.83),.026,new T.MeshLambertMaterial({color:0x623a20}))
 mesh(lance,new T.ConeGeometry(.064,.34,6),silver,0,1.99)
 for(let i=0;i<5;i++)line(lance,V(0,1.65+i*.035),V(0,1.665+i*.035),.034,new T.MeshLambertMaterial({color:i%2?0xe1b369:0x992516}))
 const crossSword=katana(economy),crossLance=lance.clone()
 // The second attacker starts slightly later, so the tips light independently.
 crossLance.children[1].material=silver.clone()
 const rearSword=katana(economy);rearSword.name='追手の刀';front.add(rearSword)
 front.add(crossSword,crossLance)
 // The low-poly sword uses the same grip, reach and glint. Share its
 // immutable buffers for both attackers and the pursuer.
 const fullBlade=sword.children.map(o=>o.geometry)
 const smallBlade=economy?fullBlade:katana(true).children.map(o=>o.geometry)
 function bladeQuality(small){
  const geometry=small?smallBlade:fullBlade
  for(const weapon of [sword,crossSword,rearSword]){
   for(let i=0;i<geometry.length;i++)weapon.children[i].geometry=geometry[i]
  }
 }
 const range=attackRanges(front)
 const blast=mesh(front,new T.SphereGeometry(.206,14,9),new T.MeshStandardMaterial({color:0x302e30}))

 const plume=new T.InstancedMesh(new T.IcosahedronGeometry(1,1),new T.MeshLambertMaterial({color:0xb8946c,transparent:true,opacity:.27,depthWrite:false}),75)
 plume.frustumCulled=false;front.add(plume)
 const groundBounds=new T.Sphere(V(),Math.SQRT1_2),smokeBounds=new T.Sphere(V(),1)
 const bounds=new T.Sphere(),transform=new T.Matrix4()
 function clipInstances(mesh,frustum,local){
  let n=0
  const data=mesh.instanceMatrix.array
  for(let i=0;i<mesh.count;i++){
   transform.fromArray(data,i*16)
   if(!frustum.intersectsSphere(bounds.copy(local).applyMatrix4(transform)))continue
   if(n!==i)data.copyWithin(n*16,i*16,i*16+16)
   n++
  }
  mesh.count=n
 }
 function dust(x,y,z,s){
  if(plume.count>=75)return
  dmy.position.set(x,y,z);dmy.scale.set(s,s*.7,s*.9);dmy.updateMatrix();plume.setMatrixAt(plume.count++,dmy.matrix)
 }
 const gentle=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
 let W=0,H=0,lo=false,limited=false
 function resize(w,h,low=false,tight=false){
  W=w;H=h;lo=low;limited=lo&&tight
  bladeQuality(limited)
  // Some WebKit builds mask the adapter. The measured low setting
  // must select the same pixel and rig budget as a known slow adapter.
  const scale=Math.min(low?1:1.56,Math.max(1,devicePixelRatio),(limited?480:low?584:1380)/Math.max(w,h))
  const width=Math.max(1,Math.round(w*scale)),height=Math.max(1,Math.round(h*scale))
  if(canvas.width!==width||canvas.height!==height)gpu.setSize(width,height,false)
  cam.aspect=w/h;cam.fov=w<h?67:53;cam.updateProjectionMatrix()
  gpu.shadowMap.enabled=!low;for(let q of quality)q(low);for(let m of earthMeshes)m.material=low?m.userData.fast:m.userData.lit
 }
 // A bounded set of sort keys and payloads survives between frames.
 const sceneUnits=[],sorted=[],slots=[]
 const compare=(a,b)=>a.dis-b.dis
 function battle(r,time,start,poseFraction=0,play=true){
  const remainder=!start&&Number.isFinite(poseFraction)?clamp(poseFraction,0,dt):0
  let {x,d,heading:q}=r,t=r.time,y=earth(x,d)
  const bank=clamp(q*.62,-.5,.5),sx=sin(bank),sz=cos(bank)
  const back=W<H?3.87:3.74,offset=W<H?.215:.47
  cam.position.set(x-back*sx+offset*sz,y+(W<H?3.05:2.86)+.015*cos(r.phase*2),-d+back*sz+offset*sx)
  cam.rotation.order='YXZ';cam.rotation.z=0;cam.rotation.y=-bank+(W<H?.006:-.044);cam.rotation.x=-(W<H?.255:.34)
  // On short landscape screens the result sits on the right. Slide
  // the lens so the card cannot cover the two faces at the finish.
  if(r.entry!=null&&W>H&&H<=560)cam.setViewOffset(W,H,W*.25*r.entry,0,W,H)
  else if(cam.view?.enabled)cam.clearViewOffset()
  if(r.entry!=null){
   // Move inside the uprights at shoulder height. Keep the runner on
   // the left and the commander just over his unarmed right shoulder.
   const u=r.entry,pan=gentle?.35*u:u
   const side=W<H?1.09:1.58
   cam.position.x=mix(cam.position.x,x+side,pan)
   cam.position.y=mix(cam.position.y,y+(W<H?1.47:1.54),pan)
   cam.position.z=mix(cam.position.z,-d+(W<H?1.90:2.36),pan)
   const look=Math.atan2(side-.07,(W<H?1.9:2.36)+.68)
   cam.rotation.y=mix(cam.rotation.y,look,pan)
   cam.rotation.x=mix(cam.rotation.x,W<H?-.18:-.17,pan)
  }
  const death=r.defeated
  if(death){
   const {f,post}=death
   const pan=clamp(f.age/(f.wind+.41)),aim=pan*pan*(3-2*pan)
   const focus=clamp((post-.14)/1.17),sink=focus*focus*(3-2*focus)
   const angle=gentle?bank:bank+aim*clamp(f.theta-f.side*PI/2-bank,-.89,.89)
   const stepIn=gentle?0:aim*(.31+sink*.95)
   const distance=back-stepIn
   const shoulder=mix(offset,f.side*(f.sword?.38:.64)*(1-sink),aim)
   const height=mix(W<H?3.05:2.86,gentle?2.62:1.75-.35*sink,aim)
   cam.position.set(x-distance*sin(angle)+shoulder*cos(angle),y+height,-d+distance*cos(angle)+shoulder*sin(angle))
   cam.rotation.y=-angle+mix(W<H?.006:-.044,0,aim)
   cam.rotation.x=mix(cam.rotation.x,-Math.atan2(height-(1.03-.66*sink),distance),aim)
   if(!gentle&&f.impact){
    const jolt=clamp(1-post/.25)
    cam.rotation.z=f.side*.023*jolt*sin(35*post)
    cam.position.y+=.048*jolt*sin(post*53)
   }
  }
  if(!start){
   opening.hide(d,t)
   const impact=r.shake||0
   if(impact&&!gentle){cam.position.y+=.051*sin(t*74)*impact;cam.rotation.z+=.014*sin(t*59)*impact}
  }
  land.scroll(d,lo);scenery(d,r.course);flock(r,start)
  pads.count=0;plume.count=0
  hero.visible=true;hero.position.set(x,y,-d);hero.rotation.y=-q;if(!start){
   const c=cos(q),s=sin(q)
   hero.pose({...(death?.pose??motion(r)),form:r.form,ground:(u,v)=>earth(x+c*u-s*v,d-s*u-c*v)-y})
  }
  if(death){
   // Frame the live joint positions, not the original standing root.
   // A sideways landing can span almost the entire width on a phone.
   const {f,post}=death
   const easeIn=clamp(f.age/.31),follow=clamp(post/1.1)
   const right=V(1,0,0).applyQuaternion(cam.quaternion)
   cam.updateMatrixWorld()
   const local=V(),inv=cam.matrixWorldInverse
   let left=Infinity,rightmost=-Infinity
   const bounds=[]
   for(const part of hero.children){
    local.copy(part.position).applyQuaternion(hero.quaternion).add(hero.position).applyMatrix4(inv)
    const extent=part.name==='鉢巻'?.235:.19
    bounds.push([local.x,local.y,-local.z,extent])
    left=Math.min(left,local.x-extent);rightmost=Math.max(rightmost,local.x+extent)
   }
   const enemy=r.units.find(a=>a.finisher)
   local.set(enemy.x,earth(enemy.x,enemy.d)+1.05,-enemy.d).applyMatrix4(inv)
   const weight=(1-follow)**2
   const mid=(left+rightmost)/2
   const shift=easeIn*mix(mid,local.x,.38*weight)
   const halfHeight=1/cam.projectionMatrix.elements[5],halfWidth=halfHeight*cam.aspect
   let retreat=0
   for(const [X,Y,Z,pad] of bounds){
    retreat=Math.max(retreat,(abs(X-shift)+pad)/(.93*halfWidth)-Z,(abs(Y)+pad)/(.89*halfHeight)-Z)
   }
   retreat=Math.max(retreat,weight*((abs(local.x-shift)+.24)/(.96*halfWidth)+local.z))
   cam.position.addScaledVector(right,shift)
   cam.translateZ(retreat*easeIn)
   const lower=clamp(death.post/.95)
   pad(x,d,1.05+.67*lower,.86+.61*lower)
   for(const o of hero.children)if(o.position.y<.32&&['鉢巻','藍の小袖','袖','股引'].includes(o.name)){
    const v=footWorld.copy(o.position).applyQuaternion(hero.quaternion).add(hero.position)
    pad(v.x,-v.z,.73,.6)
   }
   for(const beat of [.71,1.26]){
    const age=death.post-beat
    if(age<=0||age>=.5)continue
    for(let i=0;i<12;i++){
     const radius=.075+age*(.6+keyed(i))
     const X=x-death.f.side*.26+radius*sin(11*i),D=d+(death.f.obstacle?-.2:.49)+radius*cos(i*11)
     dust(X,earth(X,D)+.04+age*.38,-D,(.08+.2*age)*(1-age*2))
    }
   }
  }else pad(x,d,1.05,.86)
  if(!death&&lo&&r.a!==0&&r.a!==1)pad(x+.49,d-.31,1.6,.79)
  if(hero.visible&&(!start||time>6.58))soles(hero)
  for(let pool of fighters.values())for(let a of pool)a.visible=false
  crowd.reset()
  rearSword.visible=crossSword.visible=crossLance.visible=sword.visible=lance.visible=false
  sceneUnits.length=0
  if(start)opening.show(time,r,cam,W<H,a=>sceneUnits.push(a))
  front.fog.density=start?.022+.01*clamp((time-4)/3):.029+.006*(.5+.5*sin(d*.017))
  const ember=laneAt(d)===5||laneAt(d)===7
  front.fog.color.setHex(ember?0xcea17c:0xe3bd98)
  light(start?0:x+sx*3,start?13:d+sz*3,cam,lo&&play&&!start&&!death&&r.entry==null)
  cam.updateMatrixWorld()
  viewVolume.setFromProjectionMatrix(projection.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))
  const crowdView=lo&&play?viewVolume:null
  const m=cam.matrixWorldInverse.elements,fovY=1/cam.projectionMatrix.elements[5],fovX=fovY*cam.aspect
  function inView(X,D,radius=1.25){
   const side=m[0]*X-m[8]*D+m[4]+m[12],depth=-m[2]*X+m[10]*D-m[6]-m[14]
   return depth>-radius&&abs(side)<fovX*Math.max(0,depth)+radius*(1+fovX)
  }
  for(let item of land.flags){item.group.visible=item.d>d-6&&item.d-d<(lo?27:48)&&
    (start||!lo||inView(item.x,item.d,3.6))
   if(item.d<33&&start){
    const u=clamp((time-charge-keyed(item.d)*.18)/3.54),f=u*u*(3-2*u)
    const D=mix(item.d<13?-.89:27.3,item.d,f)
    item.group.position.set(item.x,earth(item.x,D),-D)
   }else item.group.position.set(item.x,item.y,-item.d)
   if(item.group.visible&&abs(item.d-d)<23){
    const wind=start?time-openingLength:t
    const interval=lo&&abs(item.d-d)>10?1/18:1/49
    if(item.wind===undefined||abs(wind-item.wind)>=interval){item.fn(wind);item.wind=wind}
   }}

  // A mounted captain waits with the near line and accelerates onto its left wing.
  const gallop=Math.max(0,(start?time:openingLength+t)-charge),travel=7.1*(gallop-.33*(1-Math.exp(-gallop/.33)))
  const turn=Math.min(1.18,.207+.075*travel)
  const arc=Math.min(travel,(1.18-.207)/.075)
  const X=1.32-(cos(.207)-cos(turn))/.075-sin(turn)*(travel-arc)
  const D=3.43+(sin(turn)-sin(.207))/.075+cos(turn)*(travel-arc)
  captain.visible=start&&inView(X,D,2.05)
  if(captain.visible){
   captain.position.set(X,earth(X,D),-D);captain.rotation.y=PI+turn
   const curvature=.075*clamp(((1.18-.207)/.075-travel)/.6)
   outrider.position.copy(captain.pose(travel/7.1,7.1,clamp(gallop/.46),time,earth,curvature));outrider.position.y-=.88
   outrider.pose({time,saddle:captain.saddlePhase,riding:true,weapon:'none'})
   pad(X,D,1.39+sin(turn),2.18-.85*sin(turn));soles(captain,.43,.54)
  }
  sorted.length=0
  // Only shorten the distant background under sustained load. All live
  // attacks (including the second blade) are inside 15m. Keep their rigs
  // independent of the background budget.
  const reach=start?39:limited?17:lo?25:43
  for(const a of start?sceneUnits:r.units){
   const dx=a.x-x,dz=a.d-d
   if(dz<=-6||dz>reach||abs(dx)>=14+Math.max(0,dz)*.78)continue
   const dist2=dx*dx+dz*dz
   if(dist2>reach*reach||!a.finisher&&!inView(a.x,a.d,a.edge?.k===1?2.8:1.25))continue
   const slot=slots[sorted.length]??={unit:null,dis:0}
   slot.unit=a;slot.dis=Math.sqrt(dist2);sorted.push(slot)
  }
  // Empty sort slots must not pin departed squads or a previous defeat.
  for(let i=sorted.length;i<slots.length;i++)slots[i].unit=null
  sorted.sort(compare)
  let n=0
  for(let {unit:a,dis} of sorted){
   if(!a.finisher&&death){
    const along=(a.x-x)*sin(-cam.rotation.y)+(a.d-d)*cos(-cam.rotation.y)
    const across=(a.x-x)*cos(-cam.rotation.y)-(a.d-d)*sin(-cam.rotation.y)
    if(along<-.20&&abs(across)<1.36+.19*abs(along))continue
   }
   if(!start&&!a.rear&&!a.finisher&&a.d<d-2.55)continue
   if(dis<(lo?16:21)){
    pad(a.x,a.d)
    if(lo&&dis<10)pad(a.x+.42,a.d-.29,1.41,.91)
   }
   if(!start&&!a.rear&&!a.finisher&&a.d<d&&abs(a.x-x)<1.15+.34*(d-a.d)&&dis>1.35)continue
   // From the hill the human silhouettes are a few dozen pixels tall.
   // Group those poses while the camera is still well above both armies.
   if(lo&&start&&W<H&&!a.edge){
    const cameraRange=hypot(a.x-cam.position.x,cam.position.y-1,a.d+cam.position.z)
    if(cameraRange>8.2){crowd.use(a,a.phase,crowdView);continue}
   }
   if(a.archer&&dis>(limited?4:lo?5.2:7.4)){crowd.use(a,a.phase,crowdView);continue}
   if(!a.finisher&&!a.archer&&(dis>15||!a.edge&&(dis>(limited?4.5:lo?6:10.3)||n>=(limited?2:lo?3:10)))){crowd.use(a,walkingPhase(a,r,remainder),crowdView);continue}
   const swordAttack=a.finisher||a.edge&&dis<(limited?2.8:lo?3.8:5.7)
   let o=next(a.team,a.peasant,swordAttack?2:!a.archer&&dis<(lo?5.15:7.8)?1:0);n++
   o.position.set(a.x,earth(a.x,a.d),-a.d);o.rotation.y=a.yaw
   if(a.edge){
    const {k,base,tip,live}=a.edge,obj=a.rear?rearSword:k===3?(a.edge.second?crossSword:sword):(a.edge.second?crossLance:lance)
    const pt=vector(base),axis=vector(tip).sub(pt),len=axis.length();axis.normalize()
    obj.visible=true;obj.position.copy(pt);obj.quaternion.setFromUnitVectors(V(0,1),axis)
    obj.scale.y=len/(k===3?.81:2.14)
    let bladeFrame=null
    if(k===3){
     // The cutting edge travels towards the camera on both flanks.
     obj.quaternion.copy(fieldBlade(axis,-a.yaw,a.rear))
     bladeFrame=new T.Quaternion().setFromAxisAngle(V(0,1),-a.yaw).multiply(obj.quaternion)
    }
    const grip=(k===3?sockets:[-.146,.14]).map(s=>pt.clone().addScaledVector(axis,s).sub(o.position).applyAxisAngle(V(0,1),-a.yaw))
    o.pose({...a,time:t,grip,weapon:'none',bladeFrame})
    const glint=live?0xffdfa3:0x535e65
    if(k===3)obj.children[0].material.emissive.setHex(glint)
    else obj.children[1].material.emissive.setHex(glint)
   }else{
    // Keep ordinary individual walking on the same presentation clock as
    // the distant batches. No world transform or simulation state changes.
    o.pose({...a,phase:walkingPhase(a,r,remainder),time:start?time-openingLength:t,lean:(a.advance||0)*.21})
   }
   if(dis<6.3)soles(o)
   if(a.recoil>.28)dust(a.x,o.position.y+.105,-a.d,.37)
  }
  for(const {actor,side,x:X,d:D} of retinue){
   actor.visible=!start&&d>edge-39
   if(!actor.visible)continue
   const braced=clamp((d-edge+6)/7)
   actor.rotation.y=side?-side*(.21+.39*braced):Math.atan2(x-X,D-d)
   actor.pose({time:t,phase:t*2+side,step:0,weapon:side?'spear':'none',
    block:.10+.32*braced,strike:0,lean:braced*(side?.054:-.064)})
   pad(X,D,1.2,.84);soles(actor)
  }
  mount.visible=false
  for(let h of r.mounts)if(!start&&abs(x-h.x)<19&&inView(h.x,h.d,2.05)){
   mount.visible=true;mount.position.set(h.x,earth(h.x,h.d),-h.d);mount.rotation.y=h.yaw
   sam.position.copy(mount.pose(t,h.v,1,t,earth));sam.position.y-=.88
   sam.pose({time:t,saddle:mount.saddlePhase,riding:true,weapon:'none'})
   pad(h.x,h.d,2.16,1.21);soles(mount,.41,.49)
   for(let j=0;j<7;j++)dust(h.x-j*.19*Math.sign(h.yaw),.12+mount.position.y+keyed(j)*.09,-h.d+.1*sin(j),.08+.025*j)
  }
  blast.visible=false
  rain(r,dust,start,lo?inView:null,crowdView)
  for(let e of r.shots)if(e.arrows&&e.age<e.flight+1.17){
   for(let j=0;j<(volley(e.k)?6:3);j++){
    const a=e.arrows[Math.floor((j+.5)*e.arrows.length/(volley(e.k)?6:3))]
    const u={team:0,x:a.fromX+e.side*Math.max(0,e.age-.43)*1.6,d:a.fromD,yaw:Math.atan2(a.x-a.fromX,a.fromD-a.d),archer:true,phase:t*5,strike:e.age<0?0:clamp(e.age/.08)}
    if(inView(u.x,u.d))crowd.use(u,u.phase,crowdView)
   }
  }
  crowd.flush()
  for(let e of r.shots){
   let {x,d,age:u}=e,Y=earth(x,d)
   if(e.k===2&&u>=0){
    blast.visible=u<e.flight;let l=clamp(u/e.flight)
    blast.position.set(mix(e.from.x,x,l),mix(earth(e.from.x,e.from.d)+.86,Y+.19,l)+13*l*(1-l),-mix(e.from.d,d,l))
    for(let j=0;j<15;j++){
     let v=u<e.flight?u:u-e.flight
     const X=u<e.flight?e.from.x-.78:x,D=u<e.flight?e.from.d:d
     dust(X+sin(j*3.6)*v*2,Y+.31+v*(1+keyed(j)*1.7),-D+cos(j*3.6)*v*2,(u<e.flight?.17:.25)+v*.48)
    }
   }

  }
  // Smoke from other batteries is kept off the impact area.
  if(!start)for(let j=0;j<4;j++){
   const z=(Math.floor(d/11)+j)*11+3
   const X=(keyed(z)>.5?1:-1)*(5+8*keyed(z+1))
   if(z<d-2||z>edge)continue
   for(let i=0;i<8;i++){
    const age=(t*.42+i*.116+keyed(z+8))%1
    dust(X+age*2+.54*sin(z+i),earth(X,z)+age*(2+keyed(z)*3.4),-z+.51*cos(i),.22+.83*age)
   }
  }

  return cam
 }
 // The battlefield has an identity root. Only update active subtrees,
 // especially while all 1 km of reserve props and the HQ are hidden.
 front.matrixWorldAutoUpdate=false
 function draw(t,r,b,view='play',start=false,guides=true,poseFraction=0){
  let camera=battle(r,t,start,view==='play'?poseFraction:0,view==='play'),scene=front
  range(r,!start&&guides)
  if(view!=='play'){
   const side=view==='side'
   camera=new T.PerspectiveCamera(49,W/H,.04,115)
   const at=V(r.x,earth(r.x,r.d)+.83,-r.d)
   if(side)camera.position.copy(at).add(V(5.3,.66,0))
   else{camera.up.set(0,0,-1);camera.position.copy(at).add(V(0,15,0))}
   camera.lookAt(at);light(r.x,r.d,camera)
  }
  camera.updateMatrixWorld()
  land.clip(camera,lo)
  if(camera!==cam)viewVolume.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
  if(lo){
   // Instance batches bypass Three's normal mesh frustum tests. Reject
   // only whole footprints and smoke puffs outside all six view planes.
   clipInstances(pads,viewVolume,groundBounds)
   clipInstances(plume,viewVolume,smokeBounds)
  }
  activeRange(pads.instanceMatrix,pads.count)
  activeRange(plume.instanceMatrix,plume.count)
  for(const child of scene.children)if(child.visible){
   child.updateMatrixWorld()
   child.selectBody?.(false,lo)
  }
  // Riders belong to the horse, so their joint matrices become current
  // only after the parent has moved and posed.
  if(mount.visible)sam.selectBody?.(false,lo)
  if(captain.visible)outrider.selectBody?.(false,lo)
  gpu.render(scene,camera)
  // Submit the completed low-power pass before the HUD updates. No fence
  // or readback in play. Animation and input still use the browser clock.
  if(lo&&!start&&view==='play')gl.flush()
 }
 // Upload common rig/weapon families once on the final quality setting.
 // Share the actual pool, never attach these soldiers to the simulation.
 function prepareRigs(line){
  // The low-cost pass is also prepared on fast devices before input.
  if(lo&&!batch){
   batch=true
   for(const pool of fighters.values())for(const actor of pool)batchBody(actor,viewVolume,true,true)
  }
  if(lo&&!ridersBatched){
   ridersBatched=true
   for(const actor of [sam,outrider,...retinue.map(o=>o.actor)])batchBody(actor,viewVolume,true,true)
  }
  const camera=battle(line,0,false)
  activeRange(pads.instanceMatrix,pads.count);activeRange(plume.instanceMatrix,plume.count)
  flock({d:130,cp:125,time:0},false)
  for(const pool of fighters.values())for(const actor of pool)actor.visible=false
  for(const peasant of [false,true]){
   // The opening camera may cull the allied front row on a narrow
   // screen. Bake both teams' lightweight clothing before the first charge.
   for(const detail of [0,1]){
    const count=detail===0?1:lo||peasant?2:3
    for(let i=0;i<count;i++){
     const ally=next(1,peasant,detail)
     ally.position.set(0,0,-1)
     ally.pose({time:0,weapon:peasant?'spear':'katana'})
    }
   }
   for(const detail of [0,1,2]){
    // At 240 m the shuffled route can bring a fifth peasant into view.
    // Keep these slots live until the scissored pass. These are warm
    // reservations for each camera budget, never visibility limits.
    const reserve=detail===2?2:detail===1?(lo?5:10):(lo?4:peasant?6:5)
    for(let i=0;i<reserve;i++){
     const actor=next(0,peasant,detail)
     actor.position.set(0,0,-1)
     actor.pose({time:0,weapon:i===1?'katana':i===2?'bow':'spear'})
    }
   }
  }
  // The two sides have independent blade materials. Submit both under
  // the title, including the second attacker's first metal highlight.
  mount.visible=sword.visible=crossSword.visible=rearSword.visible=lance.visible=crossLance.visible=true
  blast.visible=true
  blast.position.set(0,.3,-1)
  mount.position.set(0,0,-2)
  mount.pose(0,0,0,0,earth)
  // Each streaming tile has its own cloth geometry. Upload it with the
  // rigs so the first turn past a banner cannot allocate its four buffers.
  const restore=[]
  // Include the instanced curtains and supports so the approach to the
  // headquarters doesn't need a new textured shader or instance buffers.
  for(const {actor,side} of retinue)actor.pose({time:0,step:0,weapon:side?'spear':'none'})
  for(const group of [...scenery.groups,captain,...retinue.map(o=>o.actor),...land.flags.map(item=>item.group)]){
   const previous=group.visible
   group.visible=true
   restore.push(()=>{group.visible=previous})
   group.traverse(o=>{
    if(!o.isMesh||!o.frustumCulled)return
    o.frustumCulled=false
    restore.push(()=>{o.frustumCulled=true})
   })
  }
  // Opening flags and the two gate flags are outside the streaming
  // tiles. The title camera would otherwise miss their first uploads.
  front.traverse(o=>{
   if(o.userData.banner&&o.frustumCulled){
    o.frustumCulled=false
    restore.push(()=>{o.frustumCulled=true})
   }
  })
  // Each clipped actor owns an index buffer. Include the last reserve
  // even if that slot has never been on camera before the title.
  for(const pool of fighters.values())for(const actor of pool){
   if(actor.visible||!actor.selectBody)continue
   actor.visible=true
   restore.push(()=>{actor.visible=false})
  }
  for(const child of front.children)if(child.visible){
   child.updateMatrixWorld()
   child.selectBody?.(true,lo)
  }
  sam.selectBody?.(true,lo)
  outrider.selectBody?.(true,lo)
  rain.prepare()
  crowd.prepare()
  gpu.setScissor(0,0,1,1)
  gpu.setScissorTest(true)
  try{
   gpu.render(front,camera)
   if(lo&&smallBlade!==fullBlade){
    // Upload both copies under the menu. No compilation on a downshift.
    bladeQuality(!limited)
    gpu.render(front,camera)
   }
  }finally{
   bladeQuality(limited)
   gpu.setScissorTest(false)
   for(const undo of restore)undo()
  }
 }
 async function prepared(){
  const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve))
  const sync=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
  if(!sync)throw Error('Unable to prepare graphics')
  gl.flush()
  try{
   // Poll without blocking the UI thread or the browser compositor.
   let state=gl.TIMEOUT_EXPIRED,frames=0
   while(state===gl.TIMEOUT_EXPIRED){
    await tick()
    if(gl.isContextLost()||++frames>300)throw Error('Graphics preparation interrupted')
    state=gl.clientWaitSync(sync,0,0)
    if(state===gl.WAIT_FAILED)throw Error('Graphics preparation failed')
   }
  }finally{gl.deleteSync(sync)}
 }
 return {resize,draw,gpu,economy,prepared,prepareRigs,relocate:d=>land.relocate(d,lo)}
}
