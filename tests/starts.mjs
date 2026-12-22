import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {setupStarts} from '../src/core/starts.mjs'
const tick=()=>new Promise(setImmediate)
function make(){
 const events={}, storage={getItem(k){return this[k]},setItem(k,v){this[k]=v},removeItem(k){delete this[k]}}
 return {location:new URL('https://chameleonjp.com/kubitori_hyakushou/'),events,
  addEventListener:(name,fn)=>events[name]=fn,localStorage:storage,crypto:{randomUUID},
  navigator:{onLine:true},setTimeout(fn){events.retry=fn},clearTimeout(){}}
}
const w=make(), calls=[]
let accepted=false
const receive=async()=>({recordPlayStart:(slug,options)=>{calls.push({slug,...options});return accepted}})
const start=setupStarts(w,receive)
await tick()
assert.equal(calls.length,0)
start()
start()
await tick()
// A failed handoff can be retried by a later start. There are just two UUIDs.
const unique=[...new Map(calls.map(c=>[c.id,c])).values()]
assert.equal(unique.length,2)
assert.equal(calls[0].slug,'kubitori_hyakushou')
assert.deepEqual(Object.keys(calls[0]),['slug','id','startedAt'])
calls.length=0
accepted=true
setupStarts(w,receive)
await tick()
assert.deepEqual(calls,unique)
w.events.pageshow()
assert.equal(calls.length,2)
const off=make()
off.navigator.onLine=false
setupStarts(off,receive)()
assert.equal(calls.length,2)
off.navigator.onLine=true
off.events.online()
await tick()
assert.equal(calls.length,3)
const preview=make()
preview.location=new URL('http://localhost/kubitori_hyakushou/')
setupStarts(preview,receive)()
await tick()
assert.equal(calls.length,3)
const retry=make()
let imports=0
setupStarts(retry,async()=>{if(!imports++)throw Error('offline');return receive()})()
await tick()
assert.equal(calls.length,3)
retry.events.retry()
await tick()
assert.equal(calls.length,4)
