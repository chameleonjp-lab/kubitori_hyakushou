// For each melee encounter, turn back during the warning, step or swing.
// Neither the guide nor the attack may rewind when the distance increases.
import assert from 'node:assert/strict'
import {runner,step,press,release,threat,dangerRange,timeToCrossing,body,edgeContact} from '../src/core/sim.mjs'
import {closeCombat,interval,plan} from '../src/core/front.mjs'
import {defeat,defeatView} from '../src/core/defeat.mjs'

const r=runner()
let n=0,cases=0,late=0
function reverse(state,wait,hold){
 const t=structuredClone(state),e=t.focus
 let launches=0,fade=false
 function count(name,event){
  if(name==='launch'){
   assert.equal(event.id,e.id)
   assert.equal(++launches,1)
  }
 }
 for(let i=0;i<wait&&!t.hit;i++)step(t,count)
 if(t.hit)return
 press(t,2,100);if(!hold)release(t,100)
 for(let j=0;j<240&&!t.hit;j++){
  const before=timeToCrossing(t,e),left=t.attacker,right=t.pincer
  step(t,count)
  assert.equal(t.next,e.id,'wrong dodge passed')
  assert.equal(e.x,state.focus.x,'attack retargeted')
  assert(timeToCrossing(t,e)<before,'attack clock stopped or reversed')
  if(!dangerRange(t))fade=true
  else assert(!fade,'duplicate guide')
  for(const [a,b] of [[left,t.attacker],[right,t.pincer]])if(a){
   assert(b.strike>=a.strike&&b.cut>=a.cut,'reversed motion')
   if(b.edge.live)assert.equal(launches,1)
  }
 }
 assert(t.hit&&t.hit.id===e.id)
 assert.equal(launches,1)
 const f=defeat(t)
 for(const age of [0,.05,.25,1]){
  f.age=age
  const finisher=defeatView(t,f).units.find(u=>u.finisher)
  assert([finisher.x,finisher.d,finisher.yaw,finisher.strike].every(Number.isFinite))
 }
 f.age=0
 if(!t.hit.wrong&&!t.hit.rear){
  assert(edgeContact(f.a.edge,body(t)))
  const view=defeatView(t,f)
  const finisher=view.units.find(u=>u.finisher)
  assert(Math.hypot(...finisher.edge.tip.map((x,i)=>x-f.a.edge.tip[i]))<1e-6)
  late++
 }
 cases++
}
let checked=-1
for(let i=0;i<30000&&!r.entered;i++){
 const g=threat(r)
 if(g&&r.next!==checked&&closeCombat(g.k)&&dangerRange(r)){
  checked=r.next
  for(const wait of [0,24,36,58,71,78,86])reverse(r,wait,false)
  reverse(r,36,true)
 }
 if(g&&r.next===n&&g.eta<=interval(g.k)){press(r,g.action,n);release(r,n++)}
 step(r)
 assert(!r.hit)
}
assert(r.entered&&n===plan.length&&cases>=180&&late>0)
console.log({cases,late})
