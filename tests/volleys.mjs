// Independent trajectory reference for both halves. A restart may issue
// the first warning before a single precomputed row is available.
import assert from 'node:assert/strict'
import {runner,step,earth,keyed} from '../src/core/sim.mjs'
import {volley,attackHeight,cueLead} from '../src/core/front.mjs'

function verify(e){
 const rain=volley(e.k),cols=rain?e.wave+1:9
 assert.equal(e.arrows.length,cols*(rain?9:1))
 for(const [n,a] of e.arrows.entries()){
  const j=Math.floor(n/cols),i=n%cols,id=e.seed*109+n
  const x=e.x+(i-(cols-1)/2)*(rain?.43:.36)+(keyed(id)-.5)*(rain?.245:.083)
  const d=e.d+(rain?(j-4)*.64+(keyed(id+22)-.5)*.29:0)
  const fromX=rain?x+e.side*(2.3+keyed(id+1)*4.1):x+e.side*(e.k===11?2:10)
  const fromD=d+(rain?9.1+keyed(id+4)*5.7:e.k===11?14:3.8)
  const arrival=cueLead(e.k)+(rain?.125+.027*(j-4)+.072*keyed(id+5)+Math.abs(i-e.wave/2)*.022*(keyed(id+42)-.5):0)
  const top=rain?4.3+3.75*keyed(id+9):.12,ground=earth(x,d)
  assert.deepEqual(a,{x,d,fromX,fromD,arrival,top,ground,
   y0:earth(fromX,fromD)+1.42,y1:ground+(rain?.045:attackHeight(e.k)),rain})
 }
}
for(const shuffleSeed of [undefined,7,16441397]){
 const course=runner({shuffleSeed}).course
 for(const e of course){
  if(!volley(e.k)&&e.k!==5&&e.k!==11)continue
  const cp=e.d>=500?500:0
  const launches=[0,4,117].map(ticks=>{
   const r=runner({shuffleSeed,cp,d:cp})
   for(let i=0;i<ticks;i++)step(r)
   r.next=e.id;r.d=e.d-8;r.focus=null
   r.heading=.145;r.x=-1.36;r.units.length=0
   step(r)
   assert.equal(r.focus.id,e.id)
   verify(r.focus)
   return r.focus.arrows
  })
  assert.deepEqual(launches[0],launches[2])
  assert.notEqual(launches[0][0],launches[2][0])
 }
}
