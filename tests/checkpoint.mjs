import assert from 'node:assert/strict'
import {checkpoint,checkpointKey} from '../src/core/checkpoint.mjs'
import {runner,step,threat,press,release,dt} from '../src/core/sim.mjs'
import {interval} from '../src/core/front.mjs'
import {campText} from '../src/i18n/checkpoint.mjs'
import {languages} from '../src/i18n/catalog.mjs'
import {setLocale} from '../src/i18n/index.mjs'
import {message} from '../src/ui/share.mjs'

function runTo(r,target){
 let next=r.next
 for(let i=0;r.d<target&&i<20000;i++){
  const e=threat(r)
  if(e&&r.next===next&&e.eta<=interval(e.k)){
   press(r,e.action,next);release(r,next++)
  }
  step(r)
  assert(!r.hit)
 }
 assert(r.d>=target)
}
const store=new Map()
const storage=()=>({getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)})
const slot=checkpoint(storage),r=runner()
assert.equal(slot.resume(),null)
runTo(r,499.8)
assert(!slot.save(r))
runTo(r,500)
assert(slot.save(r))
const ticks=Math.round(r.time/dt)
assert.equal(store.get(checkpointKey),String(ticks))
const saved=checkpoint(storage).resume()
assert.equal(saved.d,500)
assert.equal(saved.next,30)
assert.equal(saved.time,ticks*dt)
assert.equal(saved.focus,null)
assert.equal(saved.resumed,true)
assert(!slot.save(saved))
runTo(saved,1000)
assert(saved.entered)
assert.equal(saved.next,66)
assert(saved.time>150)
assert.equal(slot.resume().next,30)
slot.clear()
assert(!checkpoint(storage).available())
for(const {locale} of languages){
 setLocale(locale)
 const {resume,note}=campText(locale)
 assert(resume.includes('500')&&note.includes('500'))
 const result={won:true,evades:66,distance:'1000 m',dodges:'66',time:'2:52',title:'Farmer'}
 assert(!message(result).includes(note))
 assert(message({...result,resumed:true}).includes(note))
}

// Reject partial records and unrelated data, including numbers in other formats.
for(const raw of ['0','-1','7499','1e4','10572.3','"10572"','NaN','[10572]','10x','{}','999999999999']){
 store.set(checkpointKey,raw)
 assert.equal(slot.resume(),null,raw)
}
store.clear()
assert(!slot.save({...r,d:499.99}))
assert(!slot.save({...r,d:600}))
assert(!slot.save({...r,hit:{rear:true}}))
assert(!slot.save({...r,next:29}))
assert(!slot.save({...r,next:31}))
assert(!slot.save({...r,time:NaN}))
assert(!slot.available())
for(const unavailable of [
 ()=>{throw Error('private')},
 ()=>({...storage(),setItem(){throw Error('full')}})
]){
 const local=checkpoint(unavailable)
 assert.equal(local.save(r),false)
 assert(local.available())
 assert.equal(local.resume().time,ticks*dt)
 local.clear()
 assert(!local.available())
}
assert(slot.save(r))
const other=checkpoint(storage)
assert(other.available())
const retry=other.resume()
while(!retry.hit&&retry.d<520)step(retry)
assert.equal(retry.hit.id,30)
assert.equal(slot.resume().time,ticks*dt)
other.clear()
assert(!slot.available())
