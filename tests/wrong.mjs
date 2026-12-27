// Each fork starts on a successful path. Wrong inputs must never
// grant this attack, even when a retreat postpones the strike.
import assert from 'node:assert/strict'
import {runner,threat,press,release,step} from '../src/core/sim.mjs'
import {total,interval} from '../src/core/front.mjs'
for(const start of [{},{shuffleSeed:4080320985}]){
 const r=runner(start)
 let n=0,checks=0,contact=0
 for(let j=0;j<110000&&!r.entered;j++){
  const e=threat(r)
  if(e&&n===r.next&&e.eta<=interval(e.k)){
   for(let a=0;a<3;a++)if(a!==e.action){
    const v=structuredClone(r)
    press(v,a,j);release(v,j)
    for(let z=0;z<520&&!v.hit&&v.next===n;z++)step(v)
    assert.equal(v.hit?.id,n,'incorrect action '+a+' at '+n)
    assert.equal(v.next,n)
    if(!v.hit.wrong)contact++
    checks++
   }
   press(r,e.action,j);release(r,j);n++
  }
  step(r);assert(!r.hit)
 }
 assert(r.entered&&checks===2*total)
 console.log({...start,checks,contact,incorrectPose:checks-contact,passed:r.next})
}
