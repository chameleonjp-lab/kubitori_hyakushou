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
