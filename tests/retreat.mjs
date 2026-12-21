import assert from 'node:assert/strict'
import {runner,press,release,step,body,pointDist,dangerRange,threat,dt} from '../src/core/sim.mjs'
import {edge,sector,total,interval} from '../src/core/front.mjs'
const advance=(r,ticks,fx)=>{for(let i=0;i<ticks;i++)step(r,fx)}
const delay=Math.round(1/dt)
const events=[]
const record=name=>events.push(name)
function behind(r){
 const {edge:e,d}=r.rear
 assert(d<r.d)
 assert(e.live)
 assert(body(r).some(([p,radius])=>pointDist(p,e.base,e.tip)<radius))
 assert(r.hit?.rear)
}
// Holding at a checkpoint cannot freeze the game. None of the 32 spawn
// points may award progress, play the stroke twice, or leak it into a retry.
let spawns=0
for(let cp=0;cp<edge;cp+=sector){
 const r=runner({cp,d:cp})
 const next=r.next
 events.length=0;press(r,2,0);advance(r,delay-1,record)
 assert.equal(r.hit,null);assert.equal(r.backTicks,delay-1)
 assert(!r.rear.edge.live)
 const escape=structuredClone(r)
 release(escape,0);advance(escape,48+60)
 assert(!escape.hit&&!escape.rear);assert.equal(escape.backTicks,0)
 step(r,record);behind(r)
 assert.equal(r.d,cp);assert.equal(r.next,next);assert.equal(r.cp,cp)
 const stamp=r.time
 advance(r,150,record);assert.equal(r.time,stamp)
 assert.equal(events.filter(n=>n==='rearRush').length,1)
 spawns++
}
// Two taps separated by recovery and a short gap do not reset the clock.
// Only time moving backwards counts. The next tap finishes the second.
let r=runner()
for(let i=0;i<2;i++){
 press(r,2,i);release(r,i);advance(r,100)
 assert(!r.hit);assert.equal(r.backTicks,48*(i+1))
}
press(r,2,2);release(r,2);advance(r,23)
assert(!r.hit);assert.equal(r.backTicks,119)
step(r);behind(r)
r=runner()
for(let i=0;i<120;i++){
 if(i%15===0){press(r,2,i);release(r,i)}
 step(r);assert.equal(!!r.hit,i===119)
}
behind(r)
// Separate retreats after half a second of normal running are independent.
r=runner({cp:125,d:125})
press(r,2,1);release(r,1);advance(r,96+59);assert.equal(r.backTicks,48)
step(r);assert.equal(r.backTicks,0)
press(r,2,2);advance(r,119);assert.equal(r.hit,null)
step(r);behind(r)
// When the rain starts during a hold the protected gap must not
// generate a rear kill. A held button cannot keep auto-retreating.
r=runner()
while(r.d<3.75)step(r)
press(r,2,5);advance(r,140)
assert(!r.hit&&!r.rear&&r.backTicks===0&&r.a===-1)
release(r,5)
// Run with red controls held past 1 s. Branch off at each non-red attack
// to test abuse against a real weapon as well as open terrain.
r=runner()
let done=0,reds=0,rear=0,front=0
for(let n=0;n<110000&&!r.entered;n++){
 const e=threat(r)
 if(e&&r.next===done&&e.eta<=interval(e.k)){
  assert(dangerRange(r))
  if(e.action===2){
   const hold=structuredClone(r)
   press(hold,2,n);assert(hold.redStep)
   advance(hold,delay+3)
   assert(!hold.hit&&!hold.rear);assert.equal(hold.backTicks,0)
   assert.equal(hold.a,-1);release(hold,n);reds++
  }else{
   const stall=structuredClone(r)
   press(stall,2,n);advance(stall,delay)
   assert(stall.hit);assert.equal(stall.next,r.next)
   if(stall.hit.rear){behind(stall);rear++}else front++
  }
  press(r,e.action,n);release(r,n);done++
 }
 step(r);assert(!r.hit)
}
assert(r.entered&&r.next===total&&reds===22&&rear+front===44)
console.log({spawns,reds,rear,front,completed:r.next,seconds:delay*dt})
