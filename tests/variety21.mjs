// Input ordering, hit volumes, and independent rendered limb paths.
import assert from 'node:assert/strict'
import {runner,press,release,step,body,motion,threat} from '../src/core/sim.mjs'
import {interval} from '../src/core/front.mjs'
import {farmer} from '../src/models/farmer.mjs'
const hero=farmer(),r=runner(),seen=[[],[],[]]
for(let j=0;j<30000&&!r.entered;j++){
 const e=threat(r)
 if(e&&e.eta<=interval(e.k)&&r.next===seen.flat().length){
  press(r,e.action,j)
  seen[e.action].push(r.form)
  release(r,j)
 }
 step(r)
 assert(!r.hit)
}
assert(r.entered)
for(const [a,forms] of seen.entries()){
 for(let i=0;i+5<=forms.length;i+=5)assert.equal(new Set(forms.slice(i,i+5)).size,5)
 assert(forms.every((f,i)=>i===0||f!==forms[i-1]))
 const reference=runner()
 press(reference,a,7);release(reference,7)
 const paths=Array.from({length:5},()=>[])
 for(let j=0;j<93;j++){
  step(reference)
  assert.equal(reference.a,a)
  const hit=body(reference)
  for(let form=0;form<5;form++){
   const state={...reference,form}
   assert.deepEqual(body(state),hit)
   hero.pose({...motion(state),form});hero.updateMatrixWorld(true)
   hero.traverse(m=>{
    if(!m.isMesh)return
    const matrix=m.matrixWorld.elements
    assert(matrix.every(Number.isFinite))
    paths[form].push(...matrix.slice(12,15))
   })
  }
 }
 // Require visible translations, not just five different keys or rotations.
 let closest=Infinity
 for(const [i,p] of paths.entries())for(const q of paths.slice(i+1)){
  let max=0
  p.forEach((v,j)=>max=Math.max(max,Math.abs(v-q[j])))
  closest=Math.min(closest,max)
 }
 assert(closest>.06)
 console.log({a,forms:forms.join(''),closest})
}
