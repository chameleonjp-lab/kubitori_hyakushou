// Select a dodge using only the generated surface's height above the terrain.
// There is no lookup by attack ID, action, text or button style.
import assert from 'node:assert/strict'
import * as T from '../vendor/three/three.mjs'
import {runner,step,press,release,earth,arrowPose,dt,timeToCrossing} from '../src/core/sim.mjs'
import {attackHeight,guideLead,cueLead,edge,total} from '../src/core/front.mjs'
import {attackRanges} from '../src/render/ranges.mjs'
const scene=new T.Scene(),draw=attackRanges(scene),group=scene.getObjectByName('攻撃範囲')
const [rim,light,fill]=group.children
const geo=fill.geometry,pos=geo.attributes.position
const r=runner(),seen=new Set(),types=new Set(),counts=[0,0,0]
const close=(a,b)=>assert(Math.abs(a-b)<1e-5,a+' != '+b)
const heights=[.40,1.25,0,1.25,.40,1.25,0,0,.40,.40,1.25,1.25,1.25,0]
const palette=new Map()
let shaftChecks=0,bladeChecks=0
let fire=Infinity,choice=-1,converted=0,hidden=0,samples=0,maxVertices=0,maxLines=0
for(let tick=0;tick<100000&&!r.entered;tick++){
 draw(r)
 const e=r.focus,eta=e?timeToCrossing(r,e):Infinity
 if(!e||eta>guideLead(e.k))assert(!group.visible)
 if(group.visible){
  const h=heights[e.k]
  close(attackHeight(e.k),h)
  // The preview is level while the weapon is still drawn back.
  // Once live, each edge must be on its own preview's contact plane.
  for(const a of [r.attacker,r.pincer])if(a){
   const {base,tip,live,second}=a.edge
   const plane=earth(e.x,e.d+(second?.37:0))+h
   if(eta>cueLead(e.k)){
    assert(!live&&a.strike===0)
    assert(tip[1]>base[1])
    assert(Math.hypot(tip[0]-e.x,tip[2]-e.d)>.8,'premature reach '+e.id)
   }
   if(live){
    close(base[1],plane);close(tip[1],plane);bladeChecks++
   }
  }
  const count=geo.drawRange.count
  assert(count>0&&count<=pos.count&&count%3===0)
  assert(rim.count>0)
  for(const o of [rim,light]){
   assert(o.count<=o.instanceMatrix.count)
   if(tick%10===0)assert(o.instanceMatrix.array.subarray(0,o.count*16).every(Number.isFinite))
  }
  maxVertices=Math.max(maxVertices,count);maxLines=Math.max(maxLines,rim.count,light.count);samples++
  if(!seen.has(e.id)){
   assert(eta>=guideLead(e.k)-dt-.00001,'late '+e.id)
   const ink=rim.material.color.getHex()
   assert.equal(ink,h===1.25?0x00dafe:h===.40?0xffb109:0xff391c)
   if(palette.has(h))assert.equal(palette.get(h),ink)
   else palette.set(h,ink)
   if(e.k===5||e.k===11)for(const a of e.arrows){
    for(const offset of [-.22,-.16,-.08,0,.08,.15]){
     const ends=[]
     assert(arrowPose(a,a.arrival+offset,ends))
     close(ends[1]-a.ground,1.25);close(ends[4],ends[1]);shaftChecks++
    }
   }
   let maxHeight=-Infinity,minHeight=Infinity
   for(let i=0;i<count;i++){
    const h=pos.getY(i)-earth(pos.getX(i),-pos.getZ(i))
    assert(Number.isFinite(h));maxHeight=Math.max(maxHeight,h);minHeight=Math.min(minHeight,h)
   }
   if(h===1.25)assert(minHeight>.70,'high range must have air underneath')
   if(h===.40)assert(minHeight<.1&&maxHeight<.70,'low range must touch ground')
   if(!h)assert(maxHeight<.10)
   choice=maxHeight>.70?0:maxHeight>.15?1:2
   counts[choice]++
   if([1,5,11].includes(e.k)){assert.equal(choice,0);converted++}
   seen.add(e.id);types.add(e.k);fire=tick+20
   draw(r,false);assert(!group.visible);hidden++
   draw(r);assert(group.visible)
  }
 }
 if(tick===fire){press(r,choice,tick);release(r,tick)}
 step(r);assert(!r.hit,JSON.stringify({tick,choice,hit:r.hit}))
}
draw(r);assert(!group.visible)
assert(r.entered&&r.d===edge&&r.next===total)
assert.equal(seen.size,total);assert.equal(hidden,total);assert.equal(types.size,14)
assert.deepEqual(counts,[26,18,22]);assert.equal(converted,12)
assert.equal(new Set(palette.values()).size,3)
assert.equal(shaftChecks,6*9*6);assert(bladeChecks>0)
console.log({shaftChecks,bladeChecks,seen:seen.size,types:types.size,counts,converted,hidden,samples,maxVertices,maxLines,d:r.d})
