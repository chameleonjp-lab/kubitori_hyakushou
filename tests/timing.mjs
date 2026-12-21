// Sample the game's actual visible attack range with reaction delays and a coarse 30 Hz display.
import assert from 'node:assert/strict'
import {runner,step,press,release,threat,dangerRange} from '../src/core/sim.mjs'
import {total} from '../src/core/front.mjs'
for(const [period,latency] of [[1,0],[2,18],[4,22],[1,30],[1,36]]){
 let r=runner(),count=0,at=null
 for(let n=0;n<103000&&!r.entered;n++){
  if(n%period===0&&at===null&&count===r.next&&dangerRange(r))at=n+latency
  if(n===at){
   const e=threat(r)
   press(r,e.action,count);release(r,count++);at=null
  }
  step(r)
  assert(!r.hit,JSON.stringify({period,latency,hit:r.hit,n}))
 }
 assert(r.entered&&count===total)
 console.log('cue sampled at',120/period,'Hz, delay',latency/120,'seconds, passed',count)
}
