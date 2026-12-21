// A defeat is a presentation of an already decided hit. Never step the
// course, rescore a hazard, or edit a checkpoint while playing this shot.
import {body,clamp,earth,mix,motion,pointDist,sweepAt} from './sim.mjs'
import {obstacle,horseSlope} from './front.mjs'
const {abs,atan2,sin,cos,hypot,sign,max,min}=Math
const ease=x=>clamp(x)**2*(3-2*clamp(x))
const turn=(a,b,u)=>a+atan2(sin(b-a),cos(b-a))*u
function contactMan(r){
 if(r.hit.rear)return r.rear
 if(r.hit.wrong||!r.attacker)return null
 const parts=body(r)
 return [r.attacker,r.pincer].find(a=>a?.edge.live&&parts.some(([p,rad])=>
  pointDist(p,a.edge.base,a.edge.tip)<rad+.047))
}
function nearby(r){
 // Prefer the closest unobstructed enemy on either shoulder. Archers
 // retain their bows and the pursuing blue line never attacks the player.
 let man,best=Infinity
 for(const a of r.units){
  if(a.team!==0||a.edge||a.archer||!['spear','katana'].includes(a.weapon))continue
  const dx=a.x-r.x,dz=a.d-r.d
  const cost=hypot(dx,dz)+max(0,-dz)*.62+max(.75-abs(dx),0)*1.3
  if(cost<best){man=a;best=cost}
 }
 return man
}
export function defeat(r){
 const direct=contactMan(r),a=direct||nearby(r)
 const side=sign(a.x-r.x)||1
 const sword=a.edge?a.edge.k===3:a.weapon==='katana'
 const radius=sword?1.38:2.23
 const dx=a.x-r.x,dz=a.d-r.d
 const theta=direct?atan2(dx,dz):side*clamp(atan2(abs(dx),dz),.85,1.68)
 const x=r.x+radius*sin(theta),d=r.d+radius*cos(theta)
 const wind=direct?0:max(sword?.47:.42,min(.92,.28+hypot(x-a.x,d-a.d)/4.6),
  r.a===0?.96-r.t:r.a===1?.88-r.t:0)
 return {a,side,sword,x,d,theta,wind,rear:!!r.hit.rear,obstacle:obstacle(r.hit.k),
         age:0,impact:false,land:false,end:wind+1.76}
}
// Fire each cue on crossing its time, even at a low refresh rate.
export function advanceDefeat(f,delta,fx){
 f.age=min(f.end,f.age+delta)
 if(!f.impact&&f.age>=f.wind){
  f.impact=true;fx(f.rear?'rearHit':f.sword?'cut':'thrust',f.side)
 }
 if(!f.land&&f.age>=f.wind+1.26){f.land=true;fx('ground')}
 return f.age>=f.end
}
function followThrough(r,a,t){
 const edge=a.edge
 if(a.rear){
  const u=ease(t/.23),[x,y,d]=edge.base,pitch=-.86*u
  const base=[x,y-.15*u,d]
  const tip=[x+.81*sin(a.yaw)*cos(pitch),base[1]+.81*sin(pitch),d-.81*cos(a.yaw)*cos(pitch)]
  return {...a,phase:a.phase+t,edge:{...edge,base,tip,live:t<.055}}
 }
 const pass=mix(a.cut,1,1-(1-clamp(t/.23))**2)
 const arc=sweepAt(r.focus,edge.second,pass)
 return {...a,cut:pass,phase:a.phase+t,edge:{...arc,live:t<.055,second:edge.second}}
}
function closeIn(r,f,t){
 const {a,age,wind,side,sword}=f
 const approach=ease(age/wind),plant=ease(age/wind*1.15)
 const x=mix(a.x,f.x,approach),d=mix(a.d,f.d,approach)
 // Align the actual held weapon to the chest. The second hand stays
 // on its socket as the arms extend and the edge follows through.
 const aim=atan2(r.x-x,d-r.d)
 const draw=ease(age/(wind*.51)),cut=clamp((age-wind*.51)/(wind*.49))
 const follow=ease(t/.23)
 return {...a,x,d,yaw:turn(a.yaw,aim,plant),phase:a.phase+min(wind,age)*8,
  step:a.step*(1-plant),recoil:a.recoil*(1-draw),block:a.block*(1-draw),
  strike:mix(a.strike,.02,draw)+(sword?.77:.98)*cut**2-(sword?-.19:.64)*follow,
  finish:{weight:ease(cut),follow,sword,range:hypot(f.x-r.x,f.d-r.d),
          height:earth(r.x,r.d)+1.08-earth(f.x,f.d)},advance:0}
}
function catchBalance(r,f){
 const p=motion(r)
 if(!f.wind)return p
 const u=clamp(f.age/f.wind),stop=ease(u)
 const t=mix(p.t,r.a===0?.88:r.a===1?.86:r.a===2?.8:p.t,stop)
 return {...p,t,turn:r.turn*(1-stop),low:.28*stop,phase:p.phase+1.23*stop,
  jump:r.a===1?max(0,4.26*t-5*t*t):0,action:u===1?-1:r.a}
}
export function defeatView(r,f){
 const post=max(0,f.age-f.wind),t=post*.34
 const elapsed=min(f.age,f.wind)*.74+t
 const units=r.units.map(a=>{
  if(a===f.a)return {...(f.wind?closeIn(r,f,t):followThrough(r,a,t)),finisher:true}
  if(a.edge)return followThrough(r,a,elapsed)
  return {...a,phase:a.phase+elapsed*4.4,strike:a.strike*(1-ease(elapsed/.45))}
 })
 const shots=r.shots.map(s=>({...s,age:s.age+elapsed}))
 const mounts=shots.filter(s=>s.k===7).map(s=>{
  const l=(s.age-s.flight)*9.4
  return {x:s.x+s.side*l,d:s.d+l*horseSlope,yaw:s.side*(Math.PI/2+.159),v:9.52}
 })
 const pose=catchBalance(r,f)
 pose.time=r.time+elapsed
 pose.fall={u:clamp(post/1.5),side:f.side,barrier:f.obstacle}
 return {...r,time:pose.time,units,mounts,shots,shake:0,defeated:{pose,post,f}}
}
