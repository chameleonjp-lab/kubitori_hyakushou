// Ticks between two paints must preserve the exact contact timelines. Compare
// against a fully presented reference, including failed inputs, retreats,
// early presses, a fresh random route and a half-way restart.
import assert from 'node:assert/strict'
import {runner,step,threat,dangerRange,press,release} from '../src/core/sim.mjs'

function compare(initial,failAt=-1,hold=false,early=false){
 const ref=runner(initial),batch=runner(initial)
 const events=[[],[]]
 const hooks=events.map(log=>(key,e)=>log.push([key,e?.id]))
 let prev=-1,draw=0
 for(let i=0;i<30000&&!ref.hit&&!ref.entered;i++){
  const g=threat(ref)
  if(hold&&i===1){
   for(const r of [ref,batch])press(r,2,5)
  }else if(!hold&&g&&(g.now||early&&dangerRange(ref))&&prev!==ref.next){
   prev=ref.next
   for(const r of [ref,batch]){
    press(r,(g.action+Number(prev===failAt))%3,prev)
    release(r,prev)
   }
  }
  const paint=i===draw
  if(paint)draw+=1+(i*7+3)%12
  step(ref,hooks[0])
  step(batch,hooks[1],paint)
  for(const k of ['d','x','heading','a','t','cp','next','entered','time','phase','form','backTicks'])assert.equal(batch[k],ref[k],k)
  assert.deepEqual(batch.hit,ref.hit)
  if(paint||ref.hit||ref.entered){
   assert.deepEqual(batch.units,ref.units)
   assert.deepEqual(batch.shots,ref.shots)
   assert.deepEqual(batch.mounts,ref.mounts)
  }
 }
 assert.deepEqual(events[0],events[1])
 if(failAt>=0||hold)assert(ref.hit)
 else assert.equal(batch.d,1000)
}
compare({})
compare({shuffleSeed:4080320985},-1,false,true)
compare({shuffleSeed:4080320985,cp:500,d:500,time:90,resumed:true})
compare({},1)
compare({},3)
compare({},-1,true)
