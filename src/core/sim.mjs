export const dt=1/120, speed=6.25, clamp=(x,a=0,b=1)=>Math.max(a,Math.min(x,b)),mix=(a,b,t)=>a+(b-a)*t
export const actions=['前転','ジャンプ','下がる']
import {order} from './sortie.mjs'
import {edge,sector,names,stages,keyAt as keyed,response,volley,obstacle,ranged,closeCombat,cueOpen,cueLead,guideLead,startAt,firstInSector,blastRadius,horseSlope,horseHalfLength,horseHalfWidth,attackHeight,barrierDepth} from './front.mjs'
export {names,stages,edge,keyed}
// 50 m squares. Index from the southwest; the entry point lies at northing 250 m.
const cols=edge/50
export const tiles=Array.from({length:cols*10},(_,n)=>{
 const x=(n%cols)*50,y=Math.floor(n/cols)*50,side=y>=250?1:-1
 const seed=Math.abs(Math.sin(n*84.139+18.19)*4121.7)%1
 const height=(Math.abs(y+25-250)/250)**2*(90+45*Math.cos(x/135)+seed*12)
 return {x,y,height,land:Math.floor((edge-25-x)/sector),troops:Math.floor(12+seed*102),side,camp:seed>.88||x===0&&Math.abs(y-250)<=50}
})
export const soldiers=['先鋒']
export const windows=[.36,.32,.30,.28,.26],limits=[.95,.9,.85,.8,.75]
const eps=1e-8
const ends=[.88,.88,.8]
const rearLimit=Math.round(1/dt),escapeTicks=Math.round(.5/dt)
function protectRetreat(r){
 // The red window is determined by the attack, independent of guide visibility.
 const e=r.focus
 if(!e||response[e.k]!==2||e.evaded)return
 const eta=timeToCrossing(r,e)
 if(eta>0&&eta<=cueLead(e.k)){
  r.redStep=true
  r.backTicks=r.runTicks=0
 }
}
const variations=[0,1,2,3,4, 2,4,1,3,0, 3,1,4,0,2, 1,3,0,2,4]
function begin(r,a,id){
 // A separate five-move cycle per control. Queuing or releasing never
 // consumes a variation. Only the rendered skeleton reads this selection.
 const cycle=r.performances[a]++
 r.form=variations[cycle%variations.length]
 r.a=a;r.t=0;r.held=id;r.q=null;r.redStep=false
 if(a===2)protectRetreat(r)
}
export function press(r,a,id){
 if(r.hit||r.entered||!Number.isInteger(a)||a<0||a>=actions.length||r.held===id)return
 if(r.early)return
 if(r.a===-1){
  // Reserve the player's choice during the added 200 ms. Launch it at
  // the old cue so a quick tap cannot finish before the projectile arrives.
  // Incorrect choices stay incorrect and no action is chosen automatically.
  const e=r.focus,eta=e?timeToCrossing(r,e):Infinity
  if(e&&eta>cueLead(e.k)&&eta<=guideLead(e.k))r.early={a,id}
  else begin(r,a,id)
 }
 else if(a===2&&r.a===2&&!r.redStep&&r.held==null&&!r.q){
  // Another deliberate tap continues the retreat, not a fresh grace period.
  begin(r,a,id)
 }
 else if(r.a!==a&&r.t>=ends[r.a]-.10-eps&&!r.q)r.q={a,id}
}
export function release(r,id){
 if(r.held===id)r.held=null
 // Taps buffered during recovery still play after the finger lifts.
 if(r.q?.id===id)r.q.id=null
 if(r.early?.id===id)r.early.id=null
}
export function pointDist(p,a,b){
 let x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],l=x*x+y*y+z*z
 const t=l?clamp(((p[0]-a[0])*x+(p[1]-a[1])*y+(p[2]-a[2])*z)/l):0
 return Math.hypot(p[0]-a[0]-x*t,p[1]-a[1]-y*t,p[2]-a[2]-z*t)
}
export function party(ids=[]){
 return soldiers.map((name,id)=>({name,id,alive:true,owner:ids.includes(id)?'ground':'enemy'}))
}
export function surrendered(team){
 return team.length===soldiers.length&&new Set(team.map(s=>s.id)).size===team.length&&team.every((s,i)=>i===s.id&&s.alive&&s.owner==='ground')
}
export function duel(i=0,side=1){
 return {i,cut:side<0?"kesa":"straight",dir:[0,-1,1,0,side][i],t:-[2.2,1.88,2.05,2.35,2.16][i],state:'ready',finger:null,ratio:0,wrong:0,msg:'',anim:0}
}
export function layout(w,h){
 let W=Math.min(w,h*1.12),need=clamp(W*.2,64,104),cy=Math.min(h*.59,h-need-28)
 return {W,need,radius:clamp(.09*W,32,52),cx:w/2,cy,unit:Math.min(h*.51,w*.87)}
}
export function fail(b,msg){b.lostRatio=b.drawn??b.ratio;b.lostHold=b.state==='pull'?1:b.state==='hold'?clamp(b.anim/.096)**2*(3-2*clamp(b.anim/.096)):0;b.state='miss';b.msg=msg;b.anim=0;b.finger=null;b.ratio=0}
export function touch(b,x,y,id,w,h){
 if(b.state!=='ready')return
 if(b.t < -eps)return fail(b,'早い')
 if(b.t>windows[b.i]+eps)return fail(b,'遅い')
 let {cy,radius,need}=layout(w,h),[a,c]=blade(b,w,h)
 if(overGrip(b,x,y,w,h)||y+need>=h-8)return fail(b,'刃を狙う')
 const dx=c[0]-a[0],dy=c[1]-a[1],u=clamp(((x-a[0])*dx+(y-a[1])*dy)/Math.max(1e-6,dx*dx+dy*dy))
 const contact=[a[0]+u*dx,a[1]+u*dy]
 if(Math.hypot(contact[0]-x,contact[1]-y)>radius||Math.abs(contact[1]-cy)>h*.13)return fail(b,'刃を狙う')
 Object.assign(b,{state:'hold',finger:id,x,y,px:x,py:y,anim:0,contact,along:along(b,...contact,w,h)})
}
export function move(b,x,y,id,w,h,up=false){
 if(b.finger!==id||!['hold','pull'].includes(b.state))return
 let dx=x-b.x,dy=y-b.y,len=Math.hypot(dx,dy)
 b.px=x;b.py=y
 if(b.state==='hold'){if(len>24||up)fail(b,'離さず引く');return}
 let dot=(dy+b.dir*dx)/(b.dir?Math.SQRT2:1)
 b.off=len>16&&dot<len*Math.cos(Math.PI/6)-eps
 if(!b.off)b.wrong=0
 b.ratio=b.off?0:clamp(dot/layout(w,h).need)
 if(b.ratio>=1-eps&&b.anim<=limits[b.i]+eps){b.doneFrom=b.drawn||0;b.state='won';b.anim=0;b.ratio=1}
 else if(up)fail(b,b.off?'逆方向':'離さず引く')
}
export function tick(b,fx=()=>{}){
 b.anim+=dt
 if(b.state==='ready'){
  b.t+=dt
  if(Math.abs(b.t)<dt/2)fx('ring')
  if(Math.abs(b.t+.45)<dt/2)fx('draw')
  if(b.t>windows[b.i]+eps)fail(b,'遅い')
 }else if(b.state==='hold'&&b.anim>=.1-eps){
  b.state='pull';b.drawn=0;b.anim=0;b.x=b.px;b.y=b.py;fx('grip')
 }else if(b.state==='pull'){
  b.drawn+=clamp(b.ratio-b.drawn,-dt*9,dt*9)
  if(b.off)b.wrong+=dt
  if(b.wrong>=.12-eps)fail(b,'逆方向')
  else if(b.anim>limits[b.i]+eps)fail(b,'離さず引く')
 }
}
import {blade,along,overGrip} from '../models/sword.mjs'
import {colliders,strideRate} from '../models/farmer.mjs'

const {sin,cos,abs,hypot,atan2,PI}=Math
export const earth=(x,d)=>.145*sin(x*.49+d*.177)+.107*sin(.32*d-.122*x)+.055*cos(x*.93-.3*d)+.007*abs(x)
const smooth=x=>clamp(x)**2*(3-2*clamp(x))
export function runner(initial={}){
 const r={time:0,x:0,d:0,dist:0,heading:0,turn:0,cp:0,best:0,a:-1,t:0,phase:0,held:null,q:null,hit:null,...initial}
 r.course=order(r.shuffleSeed)
 r.best=Math.max(r.d,r.best);r.next=startAt(r.cp);r.units=[];r.mounts=[];r.shots=[];r.squads=[];r.attacker=null;r.focus=null;r.passed=null
 r.nearMiss=0;r.shake=0;r.debris=[];r.tile=-1
 r.early=null;r.form=0;r.performances=[0,0,0]
 r.redStep=false;r.backTicks=0;r.runTicks=0;r.rear=null
 frame(r)
 return r
}
export function motion(r){
 return {time:r.time,action:r.a,phase:r.phase,t:r.t,turn:r.turn,jump:r.a===1?Math.max(0,4.26*r.t-5*r.t*r.t):0}
}
export function body(r){
 const c=cos(r.heading),s=sin(r.heading),g=earth(r.x,r.d)
 return colliders(motion(r)).map(([x,y,z,radius])=>[[r.x+c*x-s*z,g+y,r.d-s*x-c*z],radius])
}
// Enemy detachments occupy the field independently of the runner. No pairs
// duel in front of him. The blue line can only reach a position after he has.
function stream(r){
 const tile=Math.floor(r.d/16)
 if(tile===r.tile)return
 r.tile=tile
 r.squads=r.squads.filter(u=>u.tile>=tile-1&&u.tile<=tile+3)
 for(let i=tile-1;i<=tile+3;i++){
  if(i<0||i*16>edge-4||r.squads.some(u=>u.tile===i))continue
  // Staggered ranks cross the route obliquely. Their lateral position
  // comes from their own marching orders, not a cleared lane in the terrain.
  for(let row=0;row<5;row++){
   const base=311+i*191+row*31,jitter=keyed(base+20)-.5
   const dense=row!==4,side=keyed(base+17)<.5?-1:1
   const pitch=dense?1.38+keyed(base+13)*.37:3.56
   const count=dense?10:12
   for(let j=0;j<count;j++){
    const id=base+j,kind=keyed(id+602),weapon=!dense&&kind<.34?'bow':kind<.6?'spear':'katana'
    const X=(j-(count-1)/2)*pitch+2.2*jitter+(keyed(id+400)-.5)*.62
    const D=i*16+(dense?row*4+.9:7.1)+side*X*.27+keyed(id+73)*1.51
    if(D>edge-1.6||D<3.25)continue
    r.squads.push({tile:i,id,X,D,team:0,side,weapon,archer:weapon==='bow',peasant:weapon!=='katana'&&keyed(id+51)>.24,
     phaseRate:weapon==='bow'?2.8:6.9+.79*sin(id*1.61),beatRate:.58+.14*sin(id*7.2),
     pace:1.31+keyed(id+8)*1.69,drift:(.83+keyed(id+108)*2.6)*side,space:.87+keyed(id+36)*.31})
   }
  }
 }
}
// Formation runs at 120 Hz. Keep the following rank for the lifetime of
// its runner, separate from other runners, comparisons and defeat views.
const followers=new WeakMap()
// Physics needs steering positions and the locked passing side on every
// tick. Yaw, stance, and the pursuing blue line only exist for presentation.
// Even the fastest unit advances at most 3m. From 14m away it cannot
// enter the 10.5m steering interval on this tick.
function formation(r,present){
 stream(r)
 const {x,d,time:t,units}=r
 units.length=0
 for(let u of r.squads){
  const dz=u.D-d
  if(dz< -5||dz>(present?47:14))continue
  const seed=u.id,close=smooth((17-dz)/14)
  const approach=close*(u.archer?.5:u.pace)
  u.d=u.D-approach
  const gap=u.d-d
  if(gap< -4.2)continue
  // The leading ranks surge diagonally across one another. At shoulder
  // distance men turn to engage the following blue ranks at the flanks.
  let X=u.X+u.drift*smooth((19-dz)/15)+.245*sin(t*2.4+seed)
  if(gap>2.6||!u.flank)u.flank=X>x?1:-1
  const side=u.flank
  if(side*(X-x)<u.space){
   const part=smooth((3.35-gap)/2.62)
   X=mix(X,x+side*(u.space+.23*clamp(-gap)),part)
  }
  u.x=X
  if(!present){units.push(u);continue}
  const passing=smooth((1.4-gap)/2.45)
  u.yaw=mix(atan2(x-X,Math.max(1,u.d-d))*.8+u.side*.32*(1-close),side*.43,passing)
  // Fighters passing the runner engage the flanks. A bystander's
  // spear should never mimic a second, unannounced thrust at his chest.
  if(!u.archer&&gap<5&&abs(X-x)<2.6){
   const clear=smooth((5-gap)/3)*smooth((2.6-abs(X-x))/1.3)
   u.yaw=mix(u.yaw,side*.52,clear)
  }
  u.phase=seed+t*u.phaseRate
  u.charge=1-smooth((5-gap)/4);u.advance=u.archer?0:close
  u.step=u.archer?0:.27+close*.62
  // Separate the wind-up, short cut, recoil and return. A neighbour
  // can be bracing for a blow while the first fighter is following through.
  if(!u.archer&&gap>=4.8){
   u.strike=.04;u.block=u.recoil=0
   units.push(u)
   continue
  }
  const beat=(t*u.beatRate+seed*.173)%1,engage=smooth((4.8-gap)/3.46)
  const action=smooth((beat-.22)/.16)*smooth((.82-beat)/.41)
  u.strike=u.archer?smooth((beat-.39)/.12)*smooth((.84-beat)/.26):.04+.91*engage*action
  u.block=engage*(.17+.6*passing)*(1-action)*smooth((beat-.56)/.18)*smooth((1-beat)/.16)
  u.recoil=engage*.37*smooth((beat-.46)/.11)*smooth((.81-beat)/.18)
  units.push(u)
 }
 if(!present)return
 let rank=followers.get(r)
 if(!rank){
  rank=Array.from({length:16},(_,j)=>({team:1,weapon:j%3?'spear':'katana',peasant:j%3>0,
   x:0,d:0,phase:0,yaw:PI-(j%2?1:-1)*.33,step:.88,charge:1,advance:1,strike:0,block:0,recoil:0}))
  followers.set(r,rank)
 }
 for(let j=0;j<16;j++){
  const sign=j%2?1:-1,lag=.48+Math.floor(j/8)*1.36+.53*(1+sin(t*1.8+j))
  const xx=x+sign*(1.45+(j%8>>1)*1.62+sin(j*5+t)*.36)
  const beat=.5+.5*sin(t*6+j)
  const person=rank[j]
  person.x=xx;person.d=d-lag;person.phase=t*11+j
  person.strike=beat*.63;person.block=(1-beat)*.41
  units.push(person)
 }
}
function steering(r){
 const {x,d}=r
 if(edge-d<22)return clamp(atan2(-x,Math.max(.55,edge-d)*.56),-.62,.62)
 // Choose a gap from the actual positions of the approaching ranks.
 // Only bodies are considered here. The player must still clear the weapons.
 let bias=0
 for(const a of r.units){
  const gap=a.d-d,dx=a.x-x
  if(a.team||a.edge||a.incoming||gap<2.4||gap>10.5||abs(dx)>1.79)continue
  bias-=Math.sign(dx)*(1.79-abs(dx))*.248*sin(PI*(gap-2.4)/8.1)
 }
 return clamp(bias+clamp(-x*.045,-.21,.21)+.14*r.heading,-.46,.46)
}
function issue(r,a,fx){
 const x=r.x+clamp(r.heading*.86,-.27,.27),k=a.k
 const e={...a,x,age:0,released:false,from:{x:x+a.side*(k===11?3:8),d:a.d+(k===5?3:10)},danger:false}
 // A negative age is the warning period. Keep the original crossing
 // time while launching the shot only after the guide's 200 ms lead-in.
 if(ranged(k)){
  const crossing=Math.min(a.flight,Math.max(1,(a.d-r.d)/speed))
  e.flight=cueLead(k)
  e.age=e.flight-crossing
 }
 if(volley(k)||k===5||k===11)e.arrows=takeVolley(r,e)
 r.focus=e
 if(ranged(k))r.shots.push(e)
 fx('warn',e)
}
export const paired=e=>closeCombat(e.k)&&(e.k===12||e.k===10||e.id%3===1||e.region>=6)
const opposite=e=>({...e,side:-e.side,d:e.d+.37})
// The guide samples this same motion on the contact plane. The fighter
// stays in guard during the extra 200 ms, then takes two steps over 90 cm.
// The guide and both attackers use the same simulation clock, including
// during a retreat. A pause never advances it.
const arcLead=.21,arcEnd=.18,wingDelay=.37/speed
const sword=k=>k===3||k===12
const bearing=k=>sword(k)?PI/2:k===1?.78:.93
const reach=k=>sword(k)?1.10:k===1?2.41:2.32
export function sweepAt(e,second,phase){
 const strike=second?opposite(e):e
 return weapon(strike,arcLead-phase*(arcLead+arcEnd),0).edge
}
function weapon(e,eta,time){
 const {side:s,k,d,x,seed}=e
 const slash=sword(k),thrust=k===1,low=k===4
 const load=smooth((guideLead(k)-eta)/(guideLead(k)-cueLead(k)))
 const approach=smooth((cueLead(k)-eta)/(cueLead(k)-arcLead))
 const cut=clamp((arcLead-eta)/(arcLead+arcEnd))
 const drive=smooth((.24-eta)/.28)
 const power=.45*approach+.55*drive
 const wind=load*(1-approach)
 // Close on a diagonal for a point-first thrust. For a sweep the
 // point starts upfield and travels back towards the oncoming farmer.
 const yaw=-s*bearing(k)
 const range=reach(k)+.90*(1-power)
 const X=x-sin(yaw)*range,D=d+cos(yaw)*range
 const span=slash?(k===12?1.57:2.05):low?1.11:1.32
 const aim=yaw+s*(thrust?-.27*(1-approach):span*(smooth(cut)-.5))
 const level=earth(x,d)+attackHeight(k)
 const pitch=(1-approach)*((slash?(k===12?1.20:.77):low?.35:.48)+.16*wind)
 const extend=thrust?smooth((.19-eta)/.215)-.82*smooth((-.04-eta)/.14):drive
 const hands=mix(slash?.36:.25,slash?.59:thrust?.58:.49,extend)-.052*wind
 const base=[X+sin(yaw)*hands,mix(earth(X,D)+(slash?1.31:1.04)+.12*wind,level,approach),D-cos(yaw)*hands]
 const length=slash?.81:2.14
 const tip=[base[0]+sin(aim)*length*cos(pitch),base[1]+sin(pitch)*length,base[2]-cos(aim)*length*cos(pitch)]
 const live=eta<=arcLead&&eta>-(thrust?.04:arcEnd)
 // Only the blade, or the last 32 cm of steel on the spear, can hit.
 const heel=slash?base:base.map((p,i)=>mix(tip[i],p,.32/length))
 return {team:0,cut,gather:wind+.52*approach*(1-drive),lowStrike:low,x:X,d:D,
  phase:time*7+seed,step:0,yaw,strike:power,block:0,peasant:thrust||low,weapon:'none',
  edge:{k:slash?3:1,base,tip,heel,wind:power,live}}
}
export function followWeapon(r,a,seconds){
 const e=r.focus
 const strike=a.edge.second?opposite(e):e
 const eta=timeToCrossing(r,e)+(a.edge.second?wingDelay:0)-seconds
 const next=weapon(strike,eta,0)
 next.phase=a.phase+seconds
 next.edge.second=a.edge.second
 next.edge.live=a.edge.live&&seconds<.055
 return next
}
// An enemy closes from behind the right shoulder and cuts down towards
// the farmer's back. Use the same blade length and hand sockets as in front.
function pursuer(r){
 if(r.backTicks<=.4*rearLimit||r.a!==2)return null
 const elapsed=r.backTicks/rearLimit
 const withdraw=smooth((r.t-.4)/.36)
 const approach=smooth((elapsed-.4)/.60)*(1-withdraw)
 if(approach<=0)return null
 const strike=clamp((elapsed-.80)/.20)**2*(1-withdraw)
 const [tx,h,td]=body(r)[2][0]
 const angle=.69-r.heading*.62,ux=sin(angle),ud=-cos(angle)
 const range=1.51+1.29*(1-approach)+.42*(1-strike),yaw=atan2(-ux,ud)
 const x=tx+ux*range,d=td+ud*range
 const reach=.38+.18*strike
 const base=[x-ux*reach,h+.37*(1-strike),d-ud*reach]
 const pitch=1.09*(1-strike)
 const tip=[base[0]-ux*.81*cos(pitch),base[1]+.81*sin(pitch),base[2]-ud*.81*cos(pitch)]
 return {team:0,peasant:false,x,d,yaw,phase:r.time*9,step:1-strike,strike,weapon:'none',rear:true,
  edge:{k:3,base,tip,live:r.backTicks>=rearLimit}}
}
export function frame(r,present=true){
 formation(r,present)
 const e=r.focus
 // See the next attackers before they commit. A passed attacker stays
 // behind the farmer until the chase camera is clear of him.
 if(present)for(let n=r.next;n<r.next+4;n++){
  const a=r.course[n]
  if(!a||a.d>r.d+39)break
  if(a.id===e?.id||!closeCombat(a.k))continue
  const far=a.d-r.d,s=a.side,blade=sword(a.k),angle=bearing(a.k),guard=reach(a.k)+.9
  const lunge=smooth((far-10.45)/14),lateral=sin(angle)*guard+lunge*2.45
  const depth=cos(angle)*guard+.8*lunge
  for(let j=0;j<=(paired(a)?1:0);j++){
   const flank=j?-s:s
   r.units.push({x:r.x*(1-lunge)+clamp(r.heading*.72,-.19,.19)+flank*lateral,d:a.d+depth+.37*j,team:0,incoming:true,weapon:blade?'katana':'spear',phase:r.time*7+a.seed,step:.59,advance:.58,charge:1,yaw:-flank*mix(angle,.18*PI,lunge),peasant:a.k===1||a.k===4,strike:.015,block:0,recoil:0})
  }
 }
 if(r.passed){
  const a=r.passed
  if(r.d-a.d>5.1||r.time-a.when>1.3)r.passed=null
  else{
   const elapsed=r.time-a.when
   for(const man of a.fighters){
    const sign=man.edge.second?-a.side:a.side
    r.units.push({...man,x:man.x+sign*.86*elapsed,d:man.d-elapsed*.85,step:.63,phase:man.phase+7*elapsed,strike:clamp(1-2*elapsed),edge:null,weapon:man.edge.k===3?'katana':'spear'})
   }
  }
 }
 r.attacker=null;r.pincer=null
 if(e&&closeCombat(e.k)){
  // Before the commitment the attacker adjusts to the passing farmer.
  if(e.strikeEta==null&&e.d-r.d>speed*guideLead(e.k))e.x=r.x+clamp(r.heading*.72,-.19,.19)
  r.attacker=weapon(e,timeToCrossing(r,e),r.time);r.units.push(r.attacker)
  if(paired(e)){
   const wing=weapon(opposite(e),timeToCrossing(r,e)+wingDelay,r.time)
   wing.edge.second=true;r.pincer=wing;r.units.push(wing)
  }
 }
 r.rear=pursuer(r)
 if(r.rear)r.units.push(r.rear)
 r.mounts.length=0
 for(const shot of r.shots){
  if(shot.k!==7||shot.age<0)continue
  const l=(shot.age-shot.flight)*9.4
  r.mounts.push({x:shot.x+shot.side*l,d:shot.d+l*horseSlope,yaw:shot.side*PI/2+shot.side*.159,v:9.52})
 }
}
// Plan a half-course in firing order. Start the second half one tile
// before camp. One row per physics tick bounds work even for a fire shower.
// A new runner (including a camp restart) owns an independent schedule.
// Shooting consumes its entry, so no spent arrow data stays in the plan.
const schedules=new WeakMap()
function prepareVolley(r){
 let q=schedules.get(r)
 if(!q||q.course!==r.course){
  q={course:r.course,next:r.next,rows:new Map(),job:null,after:0}
  schedules.set(r,q)
 }
 if(r.d<q.after)return
 if(!q.job){
  const limit=r.d<edge/2-50?edge/2:edge
  while(q.next<r.course.length){
   const e=q.course[q.next]
   if(e.d>=limit){q.after=edge/2-50;return}
   q.next++
   if(e.id<r.next||!(volley(e.k)||e.k===5||e.k===11))continue
   q.job={e,row:0,arrows:[]}
   q.rows.set(e.id,q.job)
   break
  }
  if(!q.job){q.after=Infinity;return}
 }
 if(prepareRow(q.job))q.job=null
}
function prepareRow(job){
 const {e,arrows}=job,j=job.row++
 const rain=volley(e.k),spread=e.wave,cols=rain?spread+1:9
 for(let i=0;i<cols;i++){
  const id=e.seed*109+i+j*cols
  const x=(i-(cols-1)/2)*(rain?.43:.36)
  const offset=(keyed(id)-.5)*(rain?.245:.083)
  const d=e.d+(rain?(j-4)*.64+(keyed(id+22)-.5)*.29:0)
  const fromX=e.side*(rain?2.3+keyed(id+1)*4.1:e.k===11?2:10)
  const fromD=d+(rain?9.1+keyed(id+4)*5.7:e.k===11?14:3.8)
  const arrival=cueLead(e.k)+(rain?.125+.027*(j-4)+.072*keyed(id+5)+Math.abs(i-spread/2)*.022*(keyed(id+42)-.5):0)
  const top=rain?4.3+3.75*keyed(id+9):.12
  // Until aim is locked, y1 holds the lateral jitter separately to
  // retain the exact floating-point addition order of the collision model.
  arrows.push({x,d,fromX,fromD,arrival,top,ground:0,y0:0,y1:offset,rain})
 }
 return job.row===(rain?9:1)
}
// Lock the actual aim and ground heights at the original warning tick.
// Complete an unfinished row schedule synchronously on a jump in distance.
function takeVolley(r,e){
 const q=schedules.get(r),job=q.rows.get(e.id)??{e,row:0,arrows:[]}
 if(q.job===job)q.job=null
 q.rows.delete(e.id)
 const count=volley(e.k)?9:1
 while(job.row<count)prepareRow(job)
 const arrows=job.arrows
 for(const a of arrows){
  a.x=e.x+a.x+a.y1
  a.fromX+=a.x
  a.ground=earth(a.x,a.d)
  a.y0=earth(a.fromX,a.fromD)+1.42
  a.y1=a.ground+(a.rain?.045:attackHeight(e.k))
 }
 return arrows
}
export function arrowPose(a,age,out){
 let t=age/a.arrival
 if(t<0||(!a.rain&&t>1.26))return false
 if(a.rain)t=Math.min(t,1)
 const dx=a.x-a.fromX,dd=a.d-a.fromD,dy=a.y1-a.y0
 const x=a.fromX+t*dx,d=a.fromD+t*dd
 let y=a.y0+t*dy+4*a.top*t*(1-t),vy=dy+4*a.top*(1-2*t)
 // The last section of a direct shot crosses the same chest-high plane
 // as the blades. Blend into it with a continuous tangent, shaft included.
 if(!a.rain){
  const u=clamp((a.arrival-age-.22)/.55),weight=smooth(u)
  vy=vy*weight-(y-a.y1)*6*u*(1-u)*a.arrival/.55
  y=mix(a.y1,y,weight)
 }
 const scale=1.04/hypot(dx,dd,vy)
 out[0]=x;out[1]=y;out[2]=d;out[3]=x-dx*scale;out[4]=y-vy*scale;out[5]=d-dd*scale
 return true
}
const coords=new Float64Array(6)
export function edgeContact(edge,parts){
 return !!edge?.live&&parts.some(([p,rad])=>pointDist(p,edge.heel,edge.tip)<rad+.047)
}
function contact(r,e){
 const {k,d,x,age,flight}=e,delta=d-r.d,eta=flight-age
 if(obstacle(k)){
  if(abs(delta)>.98)return false
  const h=attackHeight(k)
  return body(r).some(([[,y,z],rad])=>abs(z-d)<barrierDepth+rad&&y-rad<earth(r.x,d)+h)
 }
 if(closeCombat(k)){
  const a=r.attacker.edge,b=r.pincer?.edge
  if(!a.live&&!b?.live)return false
  const parts=body(r)
  return edgeContact(a,parts)||edgeContact(b,parts)
 }
 if(k===2)return eta<=0&&eta>-.29&&hypot(x-r.x,delta)<blastRadius
 if(k===7){
  const h=r.mounts[0];if(!h)return false
  const dx=r.x-h.x,dz=r.d-h.d,slope=e.side*horseSlope
  return abs(dx+dz*slope)<horseHalfLength&&abs(dz-slope*dx)<horseHalfWidth
 }
 if(eta>.43||eta<-.5||abs(delta)>5.3)return false
 let parts
 const A=[0,0,0],B=[0,0,0]
 for(const a of e.arrows){
  if(age>a.arrival+(a.rain?.006:.38)||!arrowPose(a,age,coords))continue
  if(abs(coords[0]-r.x)>1.6||abs(coords[2]-r.d)>1.9||coords[1]>2.94)continue
  for(let j=0;j<3;j++){A[j]=coords[j];B[j]=coords[j+3]}
  parts??=body(r)
  if(parts.some(([p,rad])=>pointDist(p,A,B)<rad+.046))return true
 }
 return false
}
export const timeToCrossing=(r,e)=>ranged(e.k)?e.flight-e.age:e.strikeEta??(e.d-r.d)/speed
export function dangerRange(r){
 const e=r.focus
 if(!e)return null
 const eta=timeToCrossing(r,e),lead=guideLead(e.k)
 const linger=e.k===2?.29:volley(e.k)?.30:e.k===7?.19:paired(e)?arcEnd+wingDelay:closeCombat(e.k)?arcEnd:.17
 if(eta>lead||eta< -linger)return null
 return {e,eta,remaining:clamp(eta/lead)}
}
export function threat(r){
 const e=r.focus
 if(!e)return null
 const eta=timeToCrossing(r,e)
 if(eta<-.17)return null
 return {k:e.k,side:e.side,paired:paired(e),eta,dist:eta*speed,action:response[e.k],now:cueOpen(e.k,eta)}
}
// The final tick of a display frame produces a complete cast. A fatal
// tick or the finish can end a batch early and must also have a full cast.
export function step(r,fx=()=>{},present=true){
 if(r.hit||r.entered)return
 if(r.early&&r.focus&&timeToCrossing(r,r.focus)<=cueLead(r.focus.k)){
  begin(r,r.early.a,r.early.id)
  r.early=null
 }
 const {a,t,x,d}=r
 r.time+=dt;r.t+=dt
 let v=speed
 if(a===0&&t<.68-eps)v=8
 if(a===2){
  // A tap keeps the established 0.4 s step and recovery. Only deliberately
  // holding outside a red dodge extends the backwards portion.
  // An early press may overlap the actual dodge. Stop counting when
  // that happens, without extending its movement into another backstep.
  if(!r.redStep&&(t<.4-eps||r.held!=null))protectRetreat(r)
  const extend=!r.redStep&&r.held!=null&&t>=.4-eps
  if(extend)r.t=.4
  const backing=t<.4-eps||extend
  v=backing?-4:speed*clamp((t+dt/2-.6)/.2)
  if(backing&&!r.redStep){
   r.runTicks=0
   // Count backing attempts even at the sector boundary, where the
   // player would otherwise be able to wait indefinitely without moving.
   r.backTicks++
   if(r.backTicks===Math.round(.78*rearLimit))fx('rearRush')
  }
 }else if(r.backTicks&&++r.runTicks>=escapeTicks){
  r.runTicks=r.backTicks=0
 }
 if(a<0){
  const turn=clamp(((r.focus&&r.focus.d-r.d<5.2?0:steering(r))-r.heading)*7,-2.85,2.85)
  r.heading+=turn*dt;r.turn=mix(r.turn,turn*.3,.065)
 }
 r.x+=v*sin(r.heading)*dt;r.d+=v*cos(r.heading)*dt
 if(r.d<r.cp){r.x=x;r.d=d}
 let l=hypot(r.x-x,r.d-d,earth(x,d)-earth(r.x,r.d))
 r.phase+=Math.sign(v)*l*strideRate;r.dist+=l;r.best=Math.max(r.best,r.d)
 r.shake=Math.max(0,r.shake-dt*3);r.nearMiss=Math.max(0,r.nearMiss-dt*2.2)
 prepareVolley(r)
 const next=r.course[r.next]
 if(!r.focus&&next&&next.d-r.d<=(ranged(next.k)?next.flight*speed:10.45))issue(r,next,fx)
 for(let q of r.shots){
  q.age+=dt
  if(q.age>=q.flight&&!q.danger){
   q.danger=true
   if(q.k===2){fx('boom',q);r.shake=1}
   if(volley(q.k))fx('hail',q)
  }
  if(volley(q.k)&&q.age-dt<q.flight-.45&&q.age>=q.flight-.45)fx('whistle',q)
 }
 for(let i=r.shots.length-1;i>=0;i--){
  const shot=r.shots[i]
  if(shot.age>=shot.flight+(volley(shot.k)?2.26:1.44))r.shots.splice(i,1)
 }
 // Lock the aim at the first preview. A roll still closes the gap faster,
 // but stepping back cannot rewind either flank or replay the guide.
 const e=r.focus
 if(e&&closeCombat(e.k)){
  const eta=(e.d-r.d)/speed
  if(e.strikeEta!=null)e.strikeEta=Math.min(eta,e.strikeEta-dt)
  else if(eta<=guideLead(e.k))e.strikeEta=eta
 }
 present=present||r.d>=edge||r.backTicks>=rearLimit
 frame(r,present)
 if(r.backTicks>=rearLimit){
  r.hit={rear:true,id:r.next}
  return
 }
 if(e){
  const eta=timeToCrossing(r,e)
  if(!e.released&&!obstacle(e.k)&&(ranged(e.k)?e.age>=0:eta<=cueLead(e.k))){
   e.released=true
   fx('launch',e)
  }
  // Count only an actual evasive pose during this threat.
  if(a===response[e.k]&&eta<=.42&&eta>=-.08){
   if((a===0&&r.t>.075&&r.t<.68)||(a===1&&motion(r).jump>.27)||
      (a===2&&e.d-r.d>2.25&&r.t>.14))e.evaded=true
  }
  if(contact(r,e))r.hit={k:e.k,id:e.id}
  // A missed swing finishes even if the runner backed out of its reach.
  // An incorrect control still costs the attempt and never earns a dodge.
  else if(ranged(e.k)?e.age>e.flight+.51:
          r.d>e.d+1.13||(closeCombat(e.k)&&eta< -arcEnd-wingDelay)){
   if(!e.evaded){r.hit={k:e.k,id:e.id,wrong:true};if(!present)frame(r);return}
   if(r.attacker)r.passed={fighters:[r.attacker,r.pincer].filter(Boolean),side:e.side,d:e.d,when:r.time}
   r.next++;r.focus=null;r.nearMiss=1;fx('clear',e)
  }
 }
 if(r.hit&&!present)frame(r)
 if(!r.hit&&r.d>=r.cp+sector&&r.cp+sector<edge&&r.next>=firstInSector[r.cp/sector+1])r.cp+=sector
 if(a>=0&&r.t+eps>=ends[a]){r.a=-1;if(r.q)begin(r,r.q.a,r.q.id)}
 if(!r.hit&&r.d>=edge){r.entered=true;r.d=edge;r.cp=edge}
}
