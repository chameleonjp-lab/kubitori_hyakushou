// Inspect the actual vertices and stroke transforms emitted by the in-game
// renderer. Never infer geometry from the colour or the button being pressed.
import assert from 'node:assert/strict'
import * as T from '../vendor/three/three.mjs'
import {runner,step,threat,press,release,paired,sweepAt,earth} from '../src/core/sim.mjs'
import {interval,obstacle,volley,closeCombat,blastRadius,horseSlope,horseHalfWidth,timber,total} from '../src/core/front.mjs'
import {attackRanges} from '../src/render/ranges.mjs'
const scene=new T.Scene(),draw=attackRanges(scene),root=scene.getObjectByName('攻撃範囲')
const [rim,light,fill]=root.children,geo=fill.geometry
const {position:p,color:c}=geo.attributes
const shared=root.children.map(m=>[m.geometry,m.material])
const totals={arcs:0,arrows:0,rain:0,charges:0,shells:0,obstacles:0}
const shapes=new Set()
const near=(a,b)=>Math.abs(a-b)<.00035
function test(e){
 const count=geo.drawRange.count
 assert(c.itemSize===4&&count>0&&count<=p.count&&count<=c.count)
 const pts=Array.from({length:count},(_,i)=>[p.getX(i),p.getY(i),-p.getZ(i)])
 const present=(x,y,d)=>pts.some(a=>near(a[0],x)&&near(a[2],d)&&near(a[1],y))
 for(let i=0;i<count;i++){
  assert(pts[i].every(Number.isFinite))
  assert(c.getW(i)>=0&&c.getW(i)<=1)
 }
 if(closeCombat(e.k)){
  for(const second of paired(e)?[false,true]:[false]){
   for(let j=0;j<=4;j++){
    const {base,tip}=sweepAt(e,second,j/4)
    assert(present(...base)&&present(...tip),'tip misses arc '+e.id)
   }
   totals.arcs++
  }
 }else if(obstacle(e.k)){
  const heights=pts.filter(([x,y,d])=>near(x,0)&&Math.abs(d-e.d)<.25).map(([,y])=>y-earth(0,e.d))
  assert(near(Math.max(...heights),.418)&&near(Math.min(...heights),.045))
  const centers=Array.from({length:rim.count},(_,i)=>rim.instanceMatrix.array[i*16+12])
  assert(centers.some(x=>near(x,-timber.span+1))&&centers.some(x=>near(x,timber.span-1)))
  shapes.add([rim.count,light.count,heights.map(y=>y.toFixed(3)).join(',')].join('/'))
  totals.obstacles++
 }else if(e.k===2){
  let max=0
  for(const [x,,d] of pts)max=Math.max(max,Math.hypot(x-e.x,d-e.d))
  assert(near(max,blastRadius)&&present(e.x,earth(e.x,e.d)+.079,e.d));totals.shells++
 }else if(e.k===7){
  const offset=pts.map(([x,,d])=>d-e.d-e.side*horseSlope*(x-e.x))
  assert(near(Math.min(...offset),-horseHalfWidth)&&near(Math.max(...offset),horseHalfWidth))
  totals.charges++
 }else if(volley(e.k)){
  // Every actual impact must have a corresponding mark and be inside
  // each outward perimeter segment, including the outermost arrow rows.
  const t=rim.instanceMatrix.array,perimeter=[]
  for(let j=0;j<rim.count;j++){
   // Separate ground tangents from the steep descending arrow glints.
   const k=j*16
   if(Math.abs(t[k+9])<=.3*Math.hypot(t[k+8],t[k+10]))perimeter.push(k)
  }
  assert(perimeter.length>=30)
  for(const a of e.arrows){
   assert(present(a.x,a.ground+.078,a.d),'unmarked impact '+e.id)
   for(const k of perimeter){
    const x=t[k+12],d=-t[k+14]
    assert((a.d-d)*t[k+8]+(a.x-x)*t[k+10]>=-.0002,'impact outside contour '+e.id)
   }
   totals.rain++
  }
 }else{
  for(const a of e.arrows){
   assert(present(a.x,a.y1,a.d));totals.arrows++
  }
 }
}
const r=runner()
let fired=-1,seen=0,last=-1
for(let j=0;j<100000&&!r.entered;j++){
 const u=threat(r)
 draw(r)
 if(root.visible){
  if(last!==r.next){
   last=r.next;seen++
   test(r.focus)
  }
  for(const m of [rim,light])assert(m.count<=m.instanceMatrix.count)
  const version=p.version
  // Hiding then re-showing must not allocate another surface.
  draw(r,false);assert(!root.visible);draw(r);assert(root.visible)
  assert.equal(version,p.version)
 }
 if(u&&fired!==r.next&&u.eta<=interval(u.k)){press(r,u.action,j);release(r,j);fired=r.next}
 step(r);assert(!r.hit)
}
assert(r.entered&&seen===total&&shapes.size===3)
assert.equal(totals.arrows,9*6)
assert.equal(root.children.length,3)
root.children.forEach((o,i)=>{assert(o.geometry===shared[i][0]&&o.material===shared[i][1])})
console.log({seen,...totals,obstacleShapes:shapes.size})
