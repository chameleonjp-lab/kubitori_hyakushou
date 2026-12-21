import assert from 'node:assert/strict'
import {runner,step,press,release,threat,dt,actions,arrowPose} from '../src/core/sim.mjs'
import {edge,sector,plan,total,volley,interval,names,startAt} from '../src/core/front.mjs'
assert.equal(edge,1000)
assert.equal(total,66)
assert.equal(new Set(plan.map(e=>e.k)).size,14)
assert.equal(plan.filter(e=>volley(e.k)).length,13)
assert(plan.every((e,i)=>e.id===i&&e.d<edge&&e.d-(plan[i-1]?.d||0)>9.6))
const r=runner(),omissions=[],cps=[],fired=[],arrows=[],sounds={},byType=Array(names.length).fill(0)
let maxMen=0,maxArrow=0,previous=0
let pairs=0
const fx=(name)=>{sounds[name]=(sounds[name]||0)+1}
for(let j=0;j<110000&&!r.entered;j++){
 const e=threat(r)
 if(e&&r.next===fired.length&&e.eta<=interval(e.k)){
  assert.equal(r.a,-1)
  assert(e.now)
  assert.equal(r.focus.id,r.next)
  if(e.paired)pairs++
  const id=r.next,copy=structuredClone(r)
  for(let n=0;n<400&&!copy.hit&&copy.next===id;n++)step(copy)
  assert.deepEqual(copy.hit,{id,k:e.k},'Free pass at '+id)
  omissions.push([id+1,names[e.k],plan[id].d.toFixed(2),actions[e.action],r.time.toFixed(3),copy.hit.id+1,copy.d.toFixed(2),r.focus.arrows?.length||0,e.paired?2:1])
  if(volley(e.k)){
   const shafts=r.focus.arrows
   arrows.push(shafts.length)
   for(const a of shafts){
    const ends=[]
    assert(arrowPose(a,a.arrival,ends))
    assert(Math.abs(a.ground+.045-ends[1])<1e-6)
    assert(Math.abs(Math.hypot(...ends.slice(0,3).map((c,i)=>c-ends[i+3]))-1.04)<1e-8)
   }
  }
  fired.push(id);byType[e.k]++
  press(r,e.action,id);release(r,id)
 }
 step(r,fx)
 assert(!r.hit,JSON.stringify(r.hit))
 assert(r.d>=r.cp&&r.d<=edge)
 if(previous!==r.cp){assert.equal(r.cp-previous,sector);cps.push(r.cp);previous=r.cp}
 assert(!r.units.some(u=>u.team===1&&u.d>=r.d),'ally ahead')
 assert(!r.entered||r.next===total)
 maxArrow=Math.max(maxArrow,r.shots.reduce((v,e)=>v+(e.arrows?.length||0),0))
 maxMen=Math.max(maxMen,r.squads.length)
}
assert(r.entered&&r.d===edge&&fired.length===total&&omissions.length===total)
assert.equal(cps.length,8)
assert.equal(sounds.hail,13)
assert.equal(sounds.whistle,13)
assert.equal(sounds.clear,total)
assert.equal(sounds.warn,total)
assert(maxArrow<=512&&maxMen<=260)
assert.equal(Math.min(...arrows),135)
assert.equal(Math.max(...arrows),207)
console.log(JSON.stringify({distance:r.d,seconds:r.time.toFixed(3),contacts:fired.length,omittedHit:omissions.length,pairs,byType:Object.fromEntries(names.map((k,i)=>[k,byType[i]])),sectors:cps.length,volleys:arrows.length,shafts:arrows.reduce((a,b)=>a+b),range:[Math.min(...arrows),Math.max(...arrows)],maxArrow,maxMen,sounds}))
if(process.argv.includes('--csv')){
 console.log('通番,攻撃,基準位置m,回避操作,操作時刻秒,省略して被弾した攻撃番号,被弾位置m,矢の本数,同時攻撃方向数')
 for(const row of omissions)console.log(row.join(','))
}
