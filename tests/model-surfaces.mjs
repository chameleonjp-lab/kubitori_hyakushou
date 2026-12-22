import assert from 'node:assert/strict'
import * as T from '../vendor/three/three.mjs'
import {horse} from '../src/models/horse.mjs'
import {farmer} from '../src/models/farmer.mjs'
import {fieldMaterials} from '../src/render/lighting.mjs'

// The front seam is split in UV space only, including both twist targets.
const hero=farmer(),jacket=hero.getObjectByName('藍の小袖')
const g=jacket.geometry,{uv}=g.attributes
assert.equal(g.index.count,12210)
for(let j=0;j<3648;j+=3){
 const us=[0,1,2].map(k=>uv.getX(g.index.getX(j+k)))
 assert.equal(Math.max(...us)-Math.min(...us),1/32)
}
for(const a of [g.attributes.position,g.attributes.normal,g.attributes.color,...Object.values(g.morphAttributes).flat()]){
 assert.equal(a.count,uv.count)
 for(let row=0;row<20;row++){
  const old=16+32*row,copy=uv.count-20+row
  assert.equal(uv.getX(copy),1)
  assert.equal(uv.getY(copy),uv.getY(old))
  assert.deepEqual(a.array.subarray(copy*3,copy*3+3),a.array.subarray(old*3,old*3+3))
 }
}
const band=hero.getObjectByName('鉢巻').children.find(m=>m.isMesh&&m.material.userData.ribbon)
const tint=band.material,lit=jacket.material,set=fieldMaterials(hero)
set(true)
assert.equal(band.material.uniforms.baseTint.value.getHex(),0xe8cea3)
assert.equal(band.material.defines.RIBBON,1)
assert.equal(jacket.material.defines.FITTED_CLOTH,1)
const quick=band.material
set(false)
assert.equal(band.material,tint);assert.equal(jacket.material,lit)
set(true)
assert.equal(band.material,quick)

// Reference: independently accumulate all face normals with Three. Only
// compare the moving patches. Some neck normals are artist-adjusted.
const patches=[
 ['Poll, bridle, bit and mane',[[3064,3792]]],
 ['Tail',[[0,792]]],
 ['Kura • horse and saddle',[[906,1066],[1905,2053],[2263,2423],[3262,3410]]]
]
for(const coat of ['bay','grey']){
 const actor=horse({coat}),saddle=actor.getObjectByName(patches[2][0]).geometry
 const sphere=saddle.boundingSphere,point=new T.Vector3()
 const parts=patches.map(([name,spans])=>{
  const g=actor.getObjectByName(name).geometry
  const ref=new T.BufferGeometry().setIndex(g.index).setAttribute('position',g.attributes.position)
  return {g,ref,spans,normal:g.attributes.normal}
 })
 for(let frame=0;frame<=120;frame++){
  const t=frame/37
  actor.pose(t,7.1,Math.min(1,frame/30),t)
  const p=saddle.attributes.position
  for(let i=0;i<p.count;i++)assert(sphere.containsPoint(point.fromBufferAttribute(p,i)))
  if(frame%10!==0)continue
  for(const {g,ref,normal,spans} of parts){
   assert.equal(g.attributes.normal,normal)
   ref.computeVertexNormals()
   for(const [lo,hi] of spans){
    if(normal.updateRanges.length)assert(normal.updateRanges.some(({start,count})=>start<=lo*3&&start+count>=hi*3))
    for(let i=lo*3;i<hi*3;i++)assert(Math.abs(normal.array[i]-ref.attributes.normal.array[i])<1e-5)
   }
   normal.clearUpdateRanges()
  }
 }
}
