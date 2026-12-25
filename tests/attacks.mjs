// Exercise actual release events and missed dodges, including pincer attacks.
import assert from 'node:assert/strict'
import {runner,step,press,release,threat,dangerRange,dt,edgeContact,arrowPose,sweepAt,body} from '../src/core/sim.mjs'
import {interval,closeCombat,ranged,obstacle,plan,cueLead} from '../src/core/front.mjs'
import {defeat,defeatView} from '../src/core/defeat.mjs'

const r=runner(),guided=new Map(),launched=new Set()
const near=(a,b)=>assert(Math.abs(a-b)<1e-7,a+' vs '+b)
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]))
function fx(name,e){
 if(name!=='launch')return
 assert(!obstacle(e.k)&&!launched.has(e.id))
 const delay=r.time-guided.get(e.id)
 assert(delay>=.2-dt-1e-8&&delay<.22,'launch delay '+delay+' at '+e.id)
 launched.add(e.id)
}
let n=0,misses=0,wings=0
for(let tick=0;tick<30000&&!r.entered;tick++){
 const e=r.focus,g=threat(r)
 if(dangerRange(r)&&!guided.has(e.id))guided.set(e.id,r.time)
 if(g&&g.eta>cueLead(g.k)&&!obstacle(g.k)){
  assert(!launched.has(e.id))
  if(ranged(g.k)){
   assert(e.age<0)
   if(e.arrows)assert(!arrowPose(e.arrows[0],e.age,[]))
   if(e.k===7)assert.equal(r.mounts.length,0)
  }else for(const m of [r.attacker,r.pincer])if(m){
   assert(!m.edge.live&&m.strike===0)
  }
 }
 if(e&&closeCombat(e.k)){
  for(const m of [r.attacker,r.pincer])if(m?.edge.live){
   const {base,tip,heel,second}=m.edge
   assert(launched.has(e.id))
   const expected=sweepAt(e,second,m.cut)
   near(distance(expected.tip,tip),0);near(distance(expected.base,base),0)
   const blade=m.edge.k===3
   near(distance(base,tip),blade?.81:2.14)
   near(distance(heel,tip),blade?.81:.32)
   assert(edgeContact(m.edge,[[tip,.06]]))
   if(!blade)assert(!edgeContact(m.edge,[[base.map((v,i)=>(v+tip[i])/2),.16]]))
  }
 }
 if(g&&r.next===n&&g.eta<=interval(g.k)){
  if(closeCombat(g.k)){
   const fork=structuredClone(r)
   let prev
   for(let j=0;j<140&&!fork.hit;j++){
    prev=fork.attacker
    step(fork)
   }
   assert.deepEqual(fork.hit,{k:e.k,id:e.id})
   const f=defeat(fork)
   assert.equal(f.wind,0)
   assert(edgeContact(f.a.edge,body(fork)))
   const target=defeatView(fork,f).units.find(a=>a.finisher)
   near(distance(f.a.edge.tip,target.edge.tip),0)
   near(distance(f.a.edge.base,target.edge.base),0)
   if(!f.a.edge.second)assert(distance(prev.edge.tip,target.edge.tip)>.003,'stationary hit '+n)
   f.age=.25
   assert(distance(target.edge.tip,defeatView(fork,f).units.find(a=>a.finisher).edge.tip)>.035)
   if(fork.pincer)wings++
   misses++
  }
  press(r,g.action,n);release(r,n++)
 }
 step(r,fx)
 assert(!r.hit)
}
assert(r.entered&&r.next===plan.length)
assert.equal(launched.size,plan.filter(e=>!obstacle(e.k)).length)
assert.equal(guided.size,plan.length)
assert.equal(misses,27)
assert.equal(wings,20)
console.log({guides:guided.size,attacks:launched.size,misses,wings})
