import assert from 'node:assert/strict'
import {Scene} from '../vendor/three/three.mjs'
import {battalion,walkingPhase} from '../src/render/paint.mjs'
import {dt,runner,step} from '../src/core/sim.mjs'

// March poses must interpolate corresponding vertices. The bow, released
// arrow and combat poses use the existing single-weight path.
const scene=new Scene(),crowd=battalion(scene)
const all=scene.children,walking=all.filter(m=>m.material.defines.READY_PRESENTATION)
assert.equal(all.length,106)
assert.equal(walking.length,48)
for(const mesh of all){
 const a=mesh.geometry.attributes
 if(!a.readyPosition){
  if(a.phaseMix)assert.equal(a.phaseMix.itemSize,1)
  continue
 }
 for(const key of ['nextPosition','nextNormal','readyPosition','readyNormal','curvePosition','curveNormal']){
  assert.equal(a[key].count,a.position.count)
  assert(a[key].array.every(Number.isFinite))
 }
 for(const key of ['curvePosition','curveNormal']){
  assert(a[key].normalized&&a[key].array instanceof Int8Array)
  assert(a[key].array.some(x=>x!==0))
 }
 assert.equal(a.phaseMix.itemSize,2)
}
function draw(a,count=1){
 crowd.reset()
 for(let j=0;j<count;j++)crowd.use(a)
 crowd.flush()
 const used=all.filter(o=>o.visible)
 assert.equal(used.length,1)
 return used[0]
}
for(const team of [0,1])for(const type of [0,1,2]){
 const unit={team,x:0,d:12,yaw:0,charge:1,peasant:type===2,weapon:type?'spear':'katana'}
 for(const phase of [-.1,0,1.37,2*Math.PI-1e-6,2*Math.PI]){
  const unitAt=advance=>({...unit,phase,advance})
  const ready=draw(unitAt(.08))
  const first=draw(unitAt(.080001),96)
  const a=first.geometry.attributes
  assert.equal(a.readyPosition,ready.geometry.attributes.position)
  assert.equal(a.readyNormal,ready.geometry.attributes.normal)
  assert(a.phaseMix.getY(0)<1e-8)
  assert.equal(a.phaseMix.updateRanges[0].count,192)
  assert.equal(draw(unitAt(.12)),first)
  assert.equal(a.phaseMix.getY(0),.5)
  assert.equal(a.phaseMix.updateRanges[0].count,2)
  draw(unitAt(.16))
  assert.equal(a.phaseMix.getY(0),1)
  assert(a.phaseMix.getX(0)>=0&&a.phaseMix.getX(0)<=1)
 }
}
const r=runner()
const soldier=r.squads.find(u=>u.advance>.2&&u.charge>.85&&!u.archer&&u.strike===.04)
assert(soldier)
const start=soldier.phase,half=walkingPhase(soldier,r,dt/2)
assert(half>start)
assert.equal(soldier.phase,start)
assert.equal(walkingPhase(soldier,r,0),start)
assert.equal(walkingPhase({...soldier},r,dt/2),start)
for(const override of [{advance:.08},{charge:.3},{archer:true},{edge:{}},{strike:.09},
 {recoil:.3},{block:.2},{incoming:true},{rear:true},{finisher:true}]){
 const u={...soldier,...override}
 assert.equal(walkingPhase(u,{squads:[u]},dt/2),start)
}
step(r)
assert(Math.abs(half-(start+soldier.phase)/2)<1e-9)
