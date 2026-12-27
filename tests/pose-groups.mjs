import assert from 'node:assert/strict'
import * as T from '../vendor/three/three.mjs'
import {battalion} from '../src/render/paint.mjs'

// Use the original pose buffers as the oracle. Each source pose and every
// interpolation endpoint must survive the switch between one and many.
const scene=new T.Scene(),crowd=battalion(scene,true)
const poses=scene.children.filter(o=>o.isInstancedMesh)
const banks=scene.children.filter(o=>!o.isInstancedMesh)
assert.equal(poses.length,106)
assert.equal(banks.length,4)
const samples=[]
for(const team of [0,1])for(const weapon of ['katana','spear','staff','bow']){
 for(const charge of weapon==='bow'?[0]:[0,1]){
  for(let frame=0;frame<(weapon==='bow'?1:8);frame++){
   const phase=(frame+.42)*Math.PI/4
   samples.push({team,weapon:weapon==='staff'?'spear':weapon,peasant:weapon==='staff',
    archer:weapon==='bow',strike:.38,phase,x:frame*.33,d:21,charge,advance:.115,yaw:phase*.4})
  }
 }
}
for(const copies of [1,2,1,0]){
 crowd.reset()
 for(const unit of samples)for(let i=0;i<copies;i++)crowd.use(unit)
 crowd.flush()
 assert.equal(poses.filter(o=>o.visible).length,copies===2?samples.length:0)
 for(const bank of banks){
  assert.equal(bank.visible,copies===1)
  if(!bank.visible)continue
  const {geometry:g,material:m}=bank
  const actors=poses.filter(o=>o.material.defines.POSE_BLEND&&
   !!o.material.defines.READY_PRESENTATION===!!m.defines.READY_PRESENTATION)
  const start=banks.slice(0,banks.indexOf(bank)).filter(o=>
   !!o.material.defines.READY_PRESENTATION===!!m.defines.READY_PRESENTATION
  ).reduce((s,o)=>s+o.material.defines.JOINT_COUNT,0)
  let vertex=0,index=0
  for(let i=0;i<m.defines.JOINT_COUNT;i++){
   const src=actors[start+i],a=src.geometry.attributes
   assert.equal(src.count,1)
   for(const [name,attr] of Object.entries(a)){
    if(name==='phaseMix')continue
    const b=g.attributes[name],offset=vertex*b.itemSize
    assert.equal(attr.normalized,b.normalized)
    assert.deepEqual(b.array.subarray(offset,offset+attr.array.length),attr.array)
   }
   assert.deepEqual(m.uniforms.joints.value[i].elements,Array.from(src.instanceMatrix.array.subarray(0,16)))
   assert.deepEqual(m.uniforms.phases.value[i].toArray().slice(0,a.phaseMix.itemSize),Array.from(a.phaseMix.array.subarray(0,a.phaseMix.itemSize)))
   for(const k of src.geometry.index.array){
    assert.equal(g.index.array[index++],k+vertex)
    assert.equal(g.attributes.joint.array[k+vertex],i)
   }
   vertex+=a.position.count
  }
  assert.equal(g.drawRange.count,index)
 }
}
crowd.reset()
crowd.use(samples.at(-1))
crowd.flush()
const [last]=banks.filter(o=>o.visible)
assert(last&&last.geometry.drawRange.count===poses.find(o=>o.count).geometry.index.count)
