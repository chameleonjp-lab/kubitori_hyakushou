import assert from 'node:assert/strict'
import {plan,obstacle,volley,interval} from '../src/core/front.mjs'
import {runner,step,threat,press,release} from '../src/core/sim.mjs'
import {order} from '../src/core/sortie.mjs'
import {checkpoint,checkpointKey,randomKey} from '../src/core/checkpoint.mjs'
import {sortieText} from '../src/i18n/sortie.mjs'
import {languages} from '../src/i18n/catalog.mjs'

const kinds=list=>list.map(e=>e.k)
const normal=kinds(plan),mix=normal.slice().sort()
assert.equal(runner().course,plan)
const seen=new Set()
for(let i=1;i<=256;i++){
 const seed=Math.imul(i,0x9e3779b1)>>>0
 const course=order(seed)
 seen.add(kinds(course).join())
 assert.deepEqual(course,order(seed))
 assert.deepEqual(kinds(course).sort(),mix)
 for(const [j,e] of course.entries()){
  assert.equal(e.id,j)
  assert.equal(e.d,plan[j].d)
  if(obstacle(plan[j].k))assert.equal(e,plan[j])
  else{
   assert(!obstacle(e.k))
   assert.notEqual(e.k,course[j-1]?.k)
   assert(!(volley(e.k)&&volley(course[j-1]?.k)))
   assert.equal(e.wave,volley(e.k)?(e.k===13?16:14)+2*(e.region>>1):0)
  }
 }
}
assert.equal(seen.size,256)
assert.deepEqual(kinds(plan),normal)
for(const {locale} of languages){
 const words=sortieText(locale)
 assert.equal(Object.values(words).filter(Boolean).length,6)
 assert.notEqual(words.hideNext,words.showNext)
 assert.notEqual(words.random,words.normal)
 assert.doesNotMatch(words.help,/1[., ]?000/)
}
function run(r,to){
 let next=r.next
 for(let i=0;i<30000&&r.d<to;i++){
  const e=threat(r)
  if(e&&r.next===next&&e.eta<=interval(e.k)){
   press(r,e.action,next);release(r,next++)
  }
  step(r)
  assert(!r.hit,'attack '+r.next)
 }
 assert(r.d>=to)
}
const data=new Map([[checkpointKey,'10623']])
const store=()=>({getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)})
const red=checkpoint(store),black=checkpoint(store,true)
const r=runner({shuffleSeed:0xffffffff})
run(r,500)
assert(!red.save(r))
assert(black.save(r))
assert.equal(red.resume().shuffleSeed,undefined)
const saved=checkpoint(store,true).resume()
assert.equal(saved.d,500)
assert.equal(saved.next,30)
assert.deepEqual(saved.course,r.course)
run(saved,1000)
assert(saved.entered)
assert.equal(saved.next,66)
black.clear()
assert(!black.available())
assert.equal(data.get(checkpointKey),'10623')
for(const raw of ['10623','10623:','10623:0','10623:3:1','10623:01','10623:4294967296','7520:NaN','2:42','8000:1.1']){
 data.set(randomKey,raw)
 assert(!black.available())
}
