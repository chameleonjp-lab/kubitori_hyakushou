import {lang} from '../i18n/index.mjs'
import {activeRange} from './upload.mjs'
// The two lines fire across the same ground as the chase. A clock local to
// the opening ends exactly at the first simulation pose of the skirmish.
import * as T from '../../vendor/three/three.mjs'
import {V,mesh,banner,gun,tent} from './land.mjs?v=muster1'
import {earth,keyed,clamp,mix} from '../core/sim.mjs?v=sortie1'
const {sin,cos,atan2,PI,abs,hypot}=Math,up=V(0,1,0)
const smooth=x=>clamp(x)**2*(3-2*clamp(x))
export const call=3.95,charge=4.98,openingLength=8.8
const launches=[.43,1.12,1.86,2.46],artillery=[1.45,2.23]
export function orderAt(t){
 if(t<artillery[0]||t>=charge)return 0
 return t<call-.32?1:2
}
const notes=[...launches.map((t,i)=>[t,'volley',i%2?1:-1]),...artillery.flatMap((t,i)=>[[t,'salvo',i?1:-1],[t+1.12,'boom']]),[call,'conch'],[charge,'march']]
export function cues(t,previous,fx){
 for(let [at,s,side] of notes)if(t>=at&&previous<at)fx(s,side)
 if(t>charge&&Math.floor(t*6)>Math.floor(previous*6))fx('charge',sin(t*5))
}
export function description(t){
 return lang.phases[t<.42?0:t<1.46?1:t<call?2:t<charge?3:t<7.9?4:5]
}
export function arrows(parent,capacity=88){
 const geom=new T.CylinderGeometry(.014,.015,1,4)
 geom.rotateX(0)
 const bits=[geom,new T.ConeGeometry(.042,.144,4).translate(0,.555,0),new T.CylinderGeometry(.029,.041,.16,3).translate(0,-.399,0)]
 const positions=[],colors=[],indices=[]
 for(let [j,g] of bits.entries()){
  const start=positions.length/3
  for(let i of g.index.array)indices.push(start+i)
  positions.push(...g.attributes.position.array)
  for(let i=0;i<g.attributes.position.count;i++)colors.push(...[[.125,.068,.03],[.88,.915,1],[.99,.77,.45]][j])
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 geo.setIndex(indices)
 const m=new T.InstancedMesh(geo,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}),capacity)
 m.frustumCulled=false;parent.add(m);return m
}
// All four volleys share one immutable buffer and one pipeline from the
// formation onward. The CPU advances one uniform, even on the first shot.
export function bowPaths(){
 const rows=[]
 for(const [i,when] of launches.entries())for(let j=0;j<20;j++){
  const side=i%2?-1:1
  rows.push([when+.15*keyed(j+31*i),(keyed(j*4+2)-.5)*20,side>0?2.6:23.8,
    (keyed(j+10)-.5)*7,4.36+2.85*keyed(j*8),side*(17+keyed(13+j)*5)])
 }
 return rows
}
function arrowFlight(root){
 const paths=bowPaths(),batch=arrows(root,paths.length)
 const a=[],b=[]
 for(const [when,x,z,dx,h,dz] of paths){a.push(when,x,z);b.push(dx,h,dz)}
 const geo=batch.geometry
 geo.setAttribute('launch',new T.InstancedBufferAttribute(new Float32Array(a),3))
 geo.setAttribute('arc',new T.InstancedBufferAttribute(new Float32Array(b),3))
 const elapsed={value:0}
 batch.material.dispose()
 batch.material=new T.ShaderMaterial({
  side:T.DoubleSide,vertexColors:true,uniforms:{elapsed},
  vertexShader:`
   attribute vec3 launch,arc;
   uniform float elapsed;
   varying vec3 paint;
   void main(){
    float q=(elapsed-launch.x)/1.29;
    if(q<0.||q>1.03){paint=vec3(0.);gl_Position=vec4(2.,2.,2.,1.);return;}
    vec3 p=vec3(launch.y+q*arc.x,1.59-1.43*q+4.*arc.y*q*(1.-q),-launch.z-q*arc.z);
    vec3 dir=normalize(vec3(arc.x,4.*arc.y*(1.-2.*q)-1.43,-arc.z));
    // Quaternion from local +Y onto the instantaneous tangent.
    vec4 rot=normalize(vec4(dir.z,0.,-dir.x,1.+dir.y));
    vec3 v=position*vec3(1.51,1.72,1.51);
    v+=2.*cross(rot.xyz,cross(rot.xyz,v)+rot.w*v);
    vec4 eye=modelViewMatrix*vec4(p+v,1.);
    float fog=1.-exp(-.000484*eye.z*eye.z);
    paint=mix(sqrt(color),vec3(.89,.741,.596),fog);
    gl_Position=projectionMatrix*eye;
   }`,
  fragmentShader:`varying vec3 paint; void main(){gl_FragColor=vec4(paint,1.);}`
 })
 return t=>{elapsed.value=t;batch.visible=t<4.05}
}
// Zero holds the string against the cheek. Snap to the bow on release,
// then leave time to re-nock and draw for the next shot.
export function looseAt(t,side){
 const first=side?0:1
 let loose=1
 for(let i=first;i<launches.length;i+=2){
  const dt=t-launches[i]
  if(dt<0)return Math.min(loose,smooth(-dt/(i===0?.41:.62)))
  loose=smooth(dt/.058)
 }
 return loose
}
function smokeMat(){
 const s=64,p=new Uint8Array(s*s*4)
 for(let i=0;i<s*s;i++){
  let x=(i%64-32)/32,y=((i>>6)-32)/32
  let w=clamp(1-x*x-y*y+.11*sin(12*y+cos(x*18))+.12*sin(14*x+y*3))
  p.set([170,156,139,Math.floor(81*w*w)],i*4)
 }
 const tex=new T.DataTexture(p,s,s);tex.magFilter=T.LinearFilter;tex.needsUpdate=true
 return new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,side:T.DoubleSide})
}
export function mobilize(scene,farmer){
 const root=new T.Group(),camp=new T.Group();scene.add(root,camp)
 const volley=arrowFlight(root),dummy=new T.Object3D(),cloth=[],cannons=[]
 const smoke=new T.InstancedMesh(new T.PlaneGeometry(),smokeMat(),96)
 smoke.material.forceSinglePass=true // a flat billboard has only one visible face
 smoke.frustumCulled=false;root.add(smoke)
 const shaft=new T.MeshBasicMaterial({color:0x382e25}),stripes=new T.MeshBasicMaterial({color:0xfee6c1})
 for(let team=0;team<2;team++){
  const forward=team?1:-1,d=team?-1.2:24.7
  for(let j of [-1,1]){
   const X=8.3*j,Z=d-forward*4.35,yaw=team?PI:0
   tent(camp,X,earth(X,Z),-Z,yaw)
   for(let u of [5.6,10.7,14.6]){
    const x=j*u,z=d-forward*(u===5.6?2.2:3.35)
    cloth.push(banner(camp,x,earth(x,z),-z,team,team?-.48:.32))
   }
  }
  const gx=team?4.1:3.3,gz=d+.57*forward
  const gunModel=gun(camp,gx,gz);gunModel.rotation.y=team?PI-.11:-.075
  const ball=mesh(root,new T.SphereGeometry(.158,12,8),shaft)
  const flare=mesh(root,new T.IcosahedronGeometry(1,1),stripes)
  const muzzle=V(gx,earth(gx,gz)+.895,-gz-forward*.82)
  cannons.push({time:artillery[team?0:1],muzzle,ball,flare,forward,
   landing:V(forward>0?gx+2.03:-3.93,0,-(team?21.43:5.27))})
 }
 let ranks,initial
 function form(r){
  initial=r
  ranks=[]
  for(let army=0;army<2;army++){
   let fighters=r.units.filter(a=>a.team===army&&abs(a.x)<24&&a.d<35&&a.d>-5)
   fighters.sort((a,b)=>a.x-b.x)
   const n=fighters.length
   for(let j=0;j<n;j++){
    let a=fighters[j],row=j%2,i=j>>1
    let x=(i-(Math.ceil(n/2)-1)/2)*1.52+row*.69+.24*(keyed(j+152)-.5)
    if(abs(x)<1.05)x+=x<0?-.8:.8
    let d=(army?-1.2:24.7)+(army?1:-1)*(.28*keyed(j)-1.44*row)
    if(abs(x-4)<.8&&row===0)x+=1.06
    let travel=clamp(hypot(a.x-x,a.d-d)/5.9,1.32,3.73)
    ranks.push({a,x,d,j,travel})
   }
  }
 }
 const aim=new T.Vector3(),at=new T.Vector3(),eye=new T.Vector3(),final=new T.Vector3()
 function camera(cam,t,portrait){
  // Camera tracks both standards from a flanking hill, then settles behind the farmer.
  const u=smooth((t-3.1)/5.6),turn=smooth((t-2.3)/4.42)
  const az=(portrait?.17:1.46)*(1-turn)
  const dist=mix(portrait?23:18.9,6.25,u)
  aim.set(0,mix(1.8,1.04,u),-mix(13.1,1.13,u))
  eye.set(sin(az)*dist+.5*cos(t*.7),mix(portrait?10.9:5.65,2.63,u),aim.z+cos(az)*dist)
  const end=smooth((t-6.2)/2.6),height=earth(0,0)
  eye.lerp(final.set(portrait?.215:.47,height+(portrait?2.36:2.18)+.015,portrait?3.87:3.74),end)
  aim.lerp(final.set(portrait?.19:.685,height+(portrait?1.655:1.374),0),end)
  if(portrait){
   // Follow the signal down from the hillside to the mounted officer.
   // He rides out of frame while the camera settles on the runner.
   const track=smooth((t-2.75)/1.88)*(1-smooth((t-5.1)/2.39))
   eye.lerp(final.set(6.28+.19*(t-4.63),1.99,-4.69),track)
   aim.lerp(final.set(1.28-.26*clamp(t-4.6),1.38,-3.64-1.35*clamp(t-4.82)),track)
  }
  cam.position.copy(eye);cam.lookAt(aim)
 }
 function show(t,r,cam,portrait,admit){
  if(initial!==r)form(r)
  root.visible=camp.visible=true;smoke.count=0;volley(t)
  camera(cam,t,portrait)
  for(let fn of cloth)fn(t)
  const finish=smooth((t-7.63)/1.17)
  farmer.pose({time:t-openingLength,phase:0,turn:0,low:0,action:-1,t:0,jump:0,standby:1-smooth((t-8.43)/.37)})
  // Stay in the two formations until the conch. At the end, each combatant
  // has the same transform as their unit in the play field.
  for(const {a,x,d,j,travel} of ranks){
   const q=clamp((t-charge-.085*keyed(j+11))/travel),u=q*q*(2-q)
   const run=clamp(Math.min(q*8,(1-q)*9)),fr=clamp((q-.8)*5)
   const facing=a.team?PI:0,goal=atan2(a.x-x,d-a.d)
   const turn=sin(goal-facing),dot=cos(goal-facing)
   const rot=facing+atan2(turn,dot)*smooth(q*5)
   let yaw=rot+atan2(sin(a.yaw-rot),cos(a.yaw-rot))*smooth(fr)
   let X=mix(x,a.x,u)+.074*sin(j+t*9)*run,D=mix(d,a.d,u)
   const fight=smooth(fr),strike=mix(.02+.04*sin(t*2+j),a.strike,fight)
   const v={...a,x:X,d:D,yaw,edge:finish>.87?a.edge:null,
    step:run*.94+a.step*fight,phase:mix(t*12.13+j*1.11,a.phase+Math.round((((charge+travel)*12.13+j*1.11)-a.phase)/(PI*2))*PI*2,fight),
    strike,block:a.block*fight,recoil:a.recoil*fight,advance:run,charge:1-fight}
   admit(v)
  }
  for(let j=0;j<6;j++){
   const side=j%2,sign=side?1:-1,x=-6+Math.floor(j/2)*2.81,d=side?2.7:23.7
   if(t>7.64)continue
   let u=clamp((t-charge)/2.61),phase=(t+.26*j)*10
   const loose=looseAt(t,side)
   admit({x:x-u*(17+j),d:d+u*sign*3,team:side,yaw:(side?PI:0)+smooth(u*5)*sign*1.26,weapon:'bow',step:u,phase,peasant:true,strike:loose,block:0,recoil:0,archer:true})
  }
  for(let {time,muzzle,ball,flare,forward,landing} of cannons){
   const age=t-time,q=age/1.12
   landing.y=earth(landing.x,-landing.z)+.1
   ball.visible=q>0&&q<1
   ball.position.lerpVectors(muzzle,landing,clamp(q));ball.position.y+=4*q*(1-q)*3.24
   flare.visible=age>0&&age<.15
   flare.position.copy(muzzle);flare.scale.setScalar(.52*Math.max(0,1-age/.15))
   for(let j=0;j<2;j++){
    const dt=age-j*1.12
    if(dt<0||dt>2.6)continue
    for(let k=0;k<18;k++){
     const r=keyed(k*5+3),a=k*2.399
     let s=(.52+dt*1.32)*(.62+r)*clamp((2.6-dt)/.99)
     dummy.position.copy(j?landing:muzzle).add(at.set(dt*(.57+cos(a)*r*1.59),dt*(.35+r*1.23),dt*(sin(a)*r-forward*.75)))
     dummy.scale.set(s,s*1.28,s);dummy.quaternion.copy(cam.quaternion);dummy.updateMatrix()
     smoke.setMatrixAt(smoke.count++,dummy.matrix)
    }
   }
  }
  activeRange(smoke.instanceMatrix,smoke.count)
 }
 return {show,hide(d,t){
  // Formation rows retain references to the original runner and its squad.
  // Recreate the rows on the next opening, keeping only reusable meshes.
  initial=ranks=null
  root.visible=false;camp.visible=d<32
  if(camp.visible)for(let fn of cloth)fn(t+openingLength)
 }}
}
