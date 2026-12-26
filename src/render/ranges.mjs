import {activeRange} from './upload.mjs'
// Positions stay in the simulation's [east, height, forward] frame until upload.
// Only the footprint of the current threat is retained, including on retries.
import * as T from '../../vendor/three/three.mjs'
import {controlColors,blastRadius,horseSlope,horseHalfWidth,horseHalfLength,lowHeight,highHeight,attackHeight,barrierDepth,obstacle,volley,timber as profileSpec} from '../core/front.mjs'
import {earth,dangerRange,paired,sweepAt,arrowPose,mix,clamp} from '../core/sim.mjs?v=sortie1'
const {sin,cos,PI,abs,hypot}=Math,tau=2*PI
const floor=(x,d,h=.066)=>[x,earth(x,d)+h,d]
const lerp=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)]
const up=(a,h)=>[a[0],a[1]+h,a[2]]
const color=h=>new T.Color(h)
const inks=controlColors.map((edge,i)=>({
 edge:color(edge),core:color([0xd1ffff,0xfff0ad,0xffdf93][i]),
 body:color([0x008dc1,0xf68b0a,0xe9230c][i]),dark:color([0x033e56,0x86410a,0x800e09][i])
}))

// The perimeter comes from the actual first/last hits on each flank, not
// a bounding rectangle. Expand only the individual outer strokes slightly.
function rainHull(arrows){
 const pts=arrows.slice().sort((a,b)=>a.x-b.x||a.d-b.d)
 const turn=(a,b,c)=>(b.x-a.x)*(c.d-a.d)-(b.d-a.d)*(c.x-a.x)
 function half(order){
  const h=[]
  for(const p of order){
   while(h.length>1&&turn(h[h.length-2],h.at(-1),p)<=0)h.pop()
   h.push(p)
  }
  h.pop();return h
 }
 const h=half(pts).concat(half(pts.reverse())),outline=[]
 for(let i=0;i<h.length;i++){
  const p=h[i],a=h[(i+h.length-1)%h.length],b=h[(i+1)%h.length]
  const start=Math.atan2(a.x-p.x,p.d-a.d)
  const span=(Math.atan2(p.x-b.x,b.d-p.d)-start+tau)%tau
  const steps=Math.max(1,Math.ceil(span/.36))
  for(let j=0;j<steps;j++){
   const u=start+span*j/steps
   outline.push([p.x+.125*cos(u),p.d+.125*sin(u)])
  }
  const u=start+span,segments=Math.max(1,Math.ceil(hypot(b.x-p.x,b.d-p.d)/.53))
  for(let j=0;j<segments;j++)outline.push([mix(p.x,b.x,j/segments)+.125*cos(u),mix(p.d,b.d,j/segments)+.125*sin(u)])
 }
 return outline
}

export function attackRanges(scene){
 const root=new T.Group()
 root.name='攻撃範囲';root.visible=false;scene.add(root)
 const work=new T.Object3D(),v=new T.Vector3(),axis=new T.Vector3(0,0,1)
 // Chamfered ends meet at bends without the square end blocks of a box.
 const profile=[[0,-.5],[.39,-.45],[.5,-.27],[.5,.27],[.39,.45],[0,.5]]
 const inkStroke=new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),6)
 inkStroke.rotateX(PI*.5)
 function strokes(name){
  const m=new T.InstancedMesh(inkStroke,new T.MeshBasicMaterial({fog:false,toneMapped:false}),256)
  m.name=name;m.count=0;m.instanceMatrix.setUsage(T.DynamicDrawUsage);m.frustumCulled=false
  root.add(m);return m
 }
 const rim=strokes('危険の縁'),light=strokes('動きの反射')
 const geo=new T.BufferGeometry(),budget=9216
 const pos=new T.BufferAttribute(new Float32Array(3*budget),3).setUsage(T.DynamicDrawUsage)
 const rgba=new T.BufferAttribute(new Float32Array(4*budget),4).setUsage(T.DynamicDrawUsage)
 geo.setAttribute('position',pos);geo.setAttribute('color',rgba)
 const fill=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,transparent:true,side:T.DoubleSide,depthWrite:false,fog:false,toneMapped:false}))
 fill.name='危険の広がり';fill.material.forceSinglePass=true
 fill.frustumCulled=false;fill.renderOrder=2;root.add(fill)
 let n=0,ink,cache=null,savedLines=0,savedLight=0
 function line(a,b,w,m=rim){
  v.set(b[0]-a[0],b[1]-a[1],a[2]-b[2])
  const len=v.length()
  if(len<.0001)return
  work.position.set((a[0]+b[0])/2,(a[1]+b[1])/2,-(a[2]+b[2])/2)
  work.quaternion.setFromUnitVectors(axis,v.normalize())
  work.scale.set(w,w,len+Math.min(w*.53,len*.33));work.updateMatrix();m.setMatrixAt(m.count++,work.matrix)
 }
 function vertex(a,c,alpha){
  pos.setXYZ(n,a[0],a[1],-a[2]);rgba.setXYZW(n++,c.r,c.g,c.b,alpha)
 }
 // Join two edges of a ribbon. Each side has its own tint and coverage.
 function strip(a,b,c,d,ca,aa,cb,ab){
  vertex(a,ca,aa);vertex(b,ca,aa);vertex(c,cb,ab)
  vertex(c,cb,ab);vertex(d,cb,ab);vertex(a,ca,aa)
 }
 // Taper a stroke to a fine point, with a transparent tail.
 function dart(a,b,w,paint,alpha,rise=0){
  const x=b[0]-a[0],z=b[2]-a[2],len=hypot(x,z)
  const at=lerp(a,b,.67),nx=-z*w/len,nz=x*w/len
  const left=[at[0]+nx,at[1]+rise,at[2]+nz],right=[at[0]-nx,at[1]-rise,at[2]-nz]
  vertex(a,paint,0);vertex(left,paint,alpha);vertex(right,paint,alpha)
  vertex(b,paint,alpha);vertex(left,paint,alpha);vertex(right,paint,alpha)
 }
 // Both hands and the tip travel during the lunge. Connect successive
 // pairs of endpoints so the preview follows the moving grip on each flank.
 function sweep(e,second){
  const low=e.k===4,blade=e.k===3||e.k===12,thrust=e.k===1
  const steps=blade?28:thrust?12:20
  const path=[]
  for(let j=0;j<=steps;j++)path.push(sweepAt(e,second,j/steps))
  for(let j=1;j<=steps;j++){
   const s=path[j-1],t=path[j],u=(j-.5)/steps
   const weight=Math.pow(sin(u*PI),.61)
   const a=s.tip,b=t.tip,c=lerp(t.base,b,.83),d=lerp(s.base,a,.83)
   strip(s.base,t.base,c,d,ink.body,.035,ink.edge,(thrust?.23:.46)*weight)
   strip(d,c,b,a,ink.edge,.38*weight,ink.edge,.93*weight)
   line(a,b,(blade?.078:.062)*(.33+.67*weight))
   if(!thrust&&u>.13&&u<.73)line(lerp(s.base,a,.875),lerp(t.base,b,.875),.023*weight,light)
   if(low){
    strip(a,b,floor(b[0],b[2]),floor(a[0],a[2]),ink.body,.48*weight,ink.body,0)
   }
  }
  if(low){
   const {base,tip}=path[0]
   // A warm reflection dies away under a low sweep. Keep the space
   // beneath the high spears completely clear.
   const a=up(base,-.085),b=up(tip,-.085)
   strip(base,tip,b,a,ink.edge,.92,ink.edge,.51)
   strip(a,b,floor(tip[0],tip[2]),floor(base[0],base[2]),ink.body,.44,ink.dark,0)
   line(base,tip,.054)
  }
  if(thrust){
   const {base}=path[0],{tip}=path[steps*2/3]
   // Enlarge the profile towards the point; the shaft stays thin.
   const neck=lerp(base,tip,.76)
   dart(base,tip,.139,ink.edge,.91)
   dart(lerp(base,tip,.28),tip,.006,ink.edge,.93,.082)
   line(lerp(base,tip,.07),neck,.054)
   line(neck,lerp(base,tip,.93),.026,light)
  }
  return path
 }
 function edgeLight(path,a,e,f){
  // Before contact the glint moves down the weapon. On release it stays
  // on the simulated blade, including the offset of a flanking attacker.
  const u=clamp(1-f),s=a?.edge??path[0]
  const pt=t=>up(lerp(s.base,s.tip,t),.039)
  // A short moving reflection leaves the real steel visible at impact.
  const end=clamp(.27+1.15*u)
  line(pt(end-(e.k===3||e.k===12?.24:.13)),pt(end),.027,light)
 }
 // Preserve the gaps between all nine shafts. The last part of each
 // trajectory is sampled from the same function that drives contact.
 function salvo(e){
  return e.arrows.map(a=>{
   const p=[],q=[]
   arrowPose(a,a.arrival-.216,p);arrowPose(a,a.arrival,q)
   const from=p.slice(0,3),tip=q.slice(0,3)
   // The crossing is seen almost edge-on from one flank. Show the
   // shaft thickness there too, with the head at the true crossing.
   const side=e.k===5
   const neck=lerp(from,tip,.73)
   if(side){
    // Do not merge the nearly edge-on arrowheads into a single bar.
    // The bright part is shorter than the gap to the neighbouring shot.
    const end=lerp(from,tip,.84)
    dart(from,end,.049,ink.body,.46,.026)
    dart(lerp(from,tip,.55),tip,.037,ink.edge,1,.083)
    line(up(end,.064),tip,.031)
    line(up(end,-.064),tip,.031)
    line(lerp(from,tip,.77),lerp(from,tip,.94),.024,light)
   }else{
    dart(from,neck,.069,ink.edge,.86)
    dart(lerp(from,tip,.51),tip,.119,ink.edge,.98)
    line(lerp(from,tip,.52),lerp(from,tip,.87),.037)
   }
   return [from,tip]
  })
 }
 // The visible cross-section of each obstruction follows its own timber.
 // The lower edge is translucent so the wood, posts and joinery show through.
 function timber(e){
  const log=e.k===8,axle=e.k===9
  const {span,pitch,hub,logRadius,railRadius}=profileSpec
  const h=attackHeight(e.k),r=log?logRadius:railRadius
  // The timber itself is straight between posts two metres apart.
  const at=(x,y,depth=0)=>{
   const left=pitch*Math.floor(x/pitch)
   return [x,mix(earth(left,e.d),earth(left+pitch,e.d),(x-left)/pitch)+y,e.d+depth]
  }
  const curve=(x,angle)=>at(x,h-r+(r+.018)*cos(angle),-(r+.018)*sin(angle))
  const turn=log?.46:.55
  const alpha=log?[1,.85,.54,.16,.07,.24]:[1,.83,.63,.23,.1,.32]
  for(let i=-span;i<span;i+=pitch){
   const a=at(i,h),b=at(i+pitch,h)
   // Wrap the warning round the visible side of the real cylinder.
   // Straight chords through a log disappear inside the opaque wood.
   for(let j=0;j<5;j++){
    const t=j*turn,u=t+turn
    strip(curve(i,t),curve(i+pitch,t),curve(i+pitch,u),curve(i,u),ink.edge,alpha[j],ink.edge,alpha[j+1])
   }
   const c=at(i,.045,-barrierDepth),d=at(i+pitch,.045,-barrierDepth)
   strip(curve(i,5*turn),curve(i+pitch,5*turn),d,c,ink.body,.21,ink.dark,.01)
   line(a,b,.065)
   if(log){
    // Follow the broken branch and the grain, leaving the centre clear.
    line(curve(i+.08,.58),curve(i+1.34,.65),.023,light)
    line(curve(i+.23,1.05),curve(i+.87,1.11),.026)
    line(curve(i,2.34),curve(i+pitch,2.34),.039)
    if(abs(i)>2)line(at(i,.16),at(i+.38,h-.04,-.19),.04)
   }else if(axle){
    line(at(i,h-r*2,-.04),at(i+pitch,h-r*2,-.04),.031)
    if(abs(i)===hub)for(const sign of [-1,1]){
     const x=i+sign*.13
     line(at(x,h),at(x,h-r,-r-.025),.047,light)
     line(at(x,h-r,-r-.025),at(x,h-2*r,-.03),.049,light)
    }
   }else{
    line(at(i,.133,-.065),at(i+pitch,.133,-.065),.043)
    line(at(i,.018,-.176),at(i+.05,h,.125),.061)
    for(let j=1;j<=3;j++){
     const x=i+.04*j
     line(curve(x,0),curve(x,.92),.025,light)
     line(curve(x,.92),curve(x+.022,2.31),.025,light)
    }
   }
  }
 }
 // Earth-following contours. A clear perimeter and a restrained centre keep
 // the real arrows, hooves and shell visible in front of the warning.
 function field(e,outline,rows){
  const at=(p,u)=>floor(mix(e.x,p[0],u),mix(e.d,p[1],u))
  for(let j=0;j<outline.length;j++){
   const a=outline[j],b=outline[(j+1)%outline.length]
   let p=at(a,0),q=p
   for(let k=1;k<=rows;k++){
    const u=.94*k/rows,c=at(b,u),d=at(a,u)
    const outer=.115+.24*(k/rows)**3
    if(k===1){
     vertex(p,ink.body,.115);vertex(c,ink.body,outer);vertex(d,ink.body,outer)
    }else strip(p,q,c,d,ink.body,.115+.24*((k-1)/rows)**3,ink.body,outer)
    p=d;q=c
   }
   const c=at(b,1),d=at(a,1)
   strip(p,q,c,d,ink.body,.34,ink.edge,.85)
   line(d,c,.055)
  }
 }
 function shell(e){
  const ring=Array.from({length:72},(_,j)=>[e.x+cos(tau*j/72)*blastRadius,e.d+sin(tau*j/72)*blastRadius])
  field(e,ring,4)
  const at=(a,r)=>floor(e.x+cos(a)*r,e.d+sin(a)*r,.079)
  // Ground zero and a small broken inner ring, concentric with the blast.
  for(let i=0;i<24;i++){
   const a=tau*i/24,b=tau*(i+1)/24
   vertex(at(0,0),ink.core,1);vertex(at(a,.51),ink.edge,.02);vertex(at(b,.51),ink.edge,.02)
   if(i%6<5)line(at(a,.31),at(b,.31),.043)
  }
  for(let j=0;j<4;j++){
   const a=j*PI/2
   dart(at(a,blastRadius-.55),at(a,blastRadius),.077,ink.core,1)
  }
  return at
 }
 function blastLight(at,f){
  const r=.08+(blastRadius-.08)*f
  if(r<.12)return
  for(let j=0;j<48;j++)if(j%12<10)line(at(tau*j/48,r),at(tau*(j+1)/48,r),.029,light)
 }
 function hail(e){
  field(e,rainHull(e.arrows),6)
  for(const a of e.arrows){
   const {x,d}=a,p=floor(x,d,.078)
   // Each tiny impact is centred on a real arrow. Draw a longer ember for fire.
   const l=e.k===13?.147:.089
   const corner=[[x-.052,d],[x,d+l],[x+.052,d],[x,d-.089]]
   for(let j=0;j<4;j++){
    vertex(p,e.k===13?ink.core:ink.edge,1)
    vertex(floor(...corner[j],.079),ink.edge,.35)
    vertex(floor(...corner[(j+1)%4],.079),ink.edge,.35)
   }
  }
 }
 function falling(e,f){
  // A narrow wave follows the actual order of arrival, then retires as
  // the shafts embed. This is a preview of direction, never a second volley.
  const age=e.flight-.013+.34*(1-f)
  for(const a of e.arrows){
   const lag=a.arrival-age
   if(lag<0||lag>.085||e.age>a.arrival)continue
   const p=floor(a.x,a.d,.082),t=clamp(lag/.085)
   const u=(e.k===13?.023:.015)*sin(PI*t)
   const q=[p[0]+u*(a.fromX-a.x),p[1]+.055+(e.k===13?.32:.23)*sin(PI*t),p[2]+u*(a.fromD-a.d)]
   line(p,q,.042)
   if(t<.5)line(p,lerp(p,q,.48),.027,light)
  }
 }
 // Invert the two dot products from the mounted collision test. The two
 // edges are perpendicular offsets from the true diagonal charge, including
 // the change of sign on the opposite flank.
 function charge(e){
  const sc=1/(1+horseSlope*horseSlope)
  const at=(lateral,along,h=.068)=>floor(e.x+e.side*(along-horseSlope*lateral)*sc,e.d+(along*horseSlope+lateral)*sc,h)
  const w=horseHalfWidth
  for(let i=-16;i<16;i++){
   const u=i*.5,v=u+.5
   for(let s of [-1,1]){
    const p=at(s*w,u),q=at(s*w,v),a=at(s*w*.82,u),b=at(s*w*.82,v)
    strip(p,q,b,a,ink.edge,.84,ink.body,.34)
    strip(a,b,at(0,v),at(0,u),ink.body,.34,ink.body,.08)
    line(p,q,.052)
    if(i%3===0)dart(at(s*.59,u-.43,.078),at(s*.59,v,.078),.053,ink.edge,.85)
   }
  }
  return at
 }
 function gallop(e,at,horse){
  if(!horse)return
  const center=e.side*(horse.x-e.x)+(horse.d-e.d)*horseSlope,front=center+horseHalfLength
  // Paired tapered hoof trails travel with the charging horse. Keep the
  // centre of the lane clear and the marks within the outer limits.
  for(let s of [-1,1]){
   const w=s*horseHalfWidth
   line(at(w,center-horseHalfLength),at(w,front),.085)
   line(at(w*.94,front-.86,.087),at(w*.94,front,.087),.043,light)
   line(at(w,front),at(w*.55,front),.067)
   line(at(w*.92,front,.092),at(w*.71,front,.092),.038,light)
   for(let i=0;i<6;i++){
    const u=front+1.67*i+(s===1?.31:0)
    if(u>7.9)break
    for(let j of [-1,1]){
     const t=u-.53+(j===1?.27:0),x=s*(j===1?.27:.42)
     line(at(x,t-.48,.081),at(x,t,.081),.048)
     line(at(x,t-.114,.093),at(x,t,.093),.031,light)
    }
   }
  }
 }
 function build(e){
  const h=attackHeight(e.k)
  ink=inks[h===highHeight?0:h===lowHeight?1:2]
  rim.material.color.copy(ink.edge);light.material.color.copy(ink.core)
  rim.count=light.count=n=0
  const state={e,x:e.x,d:e.d}
  if(e.k===2)state.at=shell(e)
  else if(volley(e.k))hail(e)
  else if(e.k===7)state.at=charge(e)
  else if(obstacle(e.k))timber(e)
  else if(e.arrows)state.lines=salvo(e)
  else{
   state.primary=sweep(e,false)
   if(paired(e))state.partner=sweep(e,true)
  }
  savedLines=rim.count;savedLight=light.count
  geo.setDrawRange(0,n);activeRange(pos,n);activeRange(rgba,n)
  return state
 }
 return function drawRange(r,enabled=true){
  const range=enabled&&!r.entered&&!r.hit&&dangerRange(r)
  root.visible=!!range
  if(!range){
   // A temporary guides-off toggle can reuse the current cue. Never pin
   // an expired volley (including all its arrow paths) between encounters.
   if(cache&&cache.e!==r.focus)cache=null
   return
  }
  const {e,remaining:f}=range
  // Rebuild only on a new threat or a corrected aim. No materials, meshes
  // or per-arrow draw calls are allocated inside the frame loop.
  const changed=cache?.e!==e||cache.x!==e.x||cache.d!==e.d
  if(changed)cache=build(e)
  rim.count=savedLines;light.count=savedLight
  if(e.k===2)blastLight(cache.at,f)
  else if(volley(e.k))falling(e,f)
  else if(e.k===7)gallop(e,cache.at,r.mounts[0])
  else if(cache.lines){
   for(const [a,b] of cache.lines)line(up(lerp(a,b,.72*(1-f)),.025),up(lerp(a,b,.83-.72*f),.025),.026,light)
  }else if(cache.primary){
   edgeLight(cache.primary,r.attacker,e,f)
   if(cache.partner)edgeLight(cache.partner,r.pincer,e,f)
  }
  fill.material.opacity=cache.primary?.90*clamp(f*3,.18,1):.88+.12*(1-f)
  if(changed||rim.count>savedLines)activeRange(rim.instanceMatrix,rim.count)
  if(changed||light.count>savedLight)activeRange(light.instanceMatrix,light.count)
 }
}
