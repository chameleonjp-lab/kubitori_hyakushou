import assert from 'node:assert/strict'
import * as T from '../vendor/three/three.mjs'
import {warrior,batchBody} from '../src/models/warrior.mjs'
import {fieldMaterials} from '../src/render/lighting.mjs'

// A cast shadow can be inside the picture while the whole fighter is
// outside it. Compare both passes with the original individual joints.
const camera=new T.PerspectiveCamera(67,390/844,.07,117)
camera.position.set(0,1.2,0)
camera.updateMatrixWorld()
function volume(cam){
 return new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))
}
const view=volume(camera),sun=new T.OrthographicCamera(-2,2,2,-2,.1,32)
let onlyLight=0,onlyEye=0,partial=0
for(const team of [0,1])for(const peasant of [true,false])for(const detail of [0,1,2]){
 const actor=warrior({team,peasant,detail}),parts=[]
 const quality=fieldMaterials(actor)
 quality(true)
 for(const group of actor.children)if(!['katana','spear','bow'].includes(group.name)){
  group.traverse(obj=>{if(obj.isMesh)parts.push(obj)})
 }
 const batch=batchBody(actor,view,true,true)
 assert(batch)
 const geo=batch.geometry,indices=geo.index.array
 const expected=frustum=>{
  const data=[]
  let base=0
  for(const part of parts){
   if(frustum.intersectsObject(part))for(const index of part.geometry.index.array)data.push(index+base)
   base+=part.geometry.attributes.position.count
  }
  return data
 }
 const check=arr=>{
  assert.equal(geo.index.array,indices)
  const {start,count}=geo.drawRange
  assert.equal(count,arr.length)
  assert.deepEqual(Array.from(indices.subarray(start,start+count)),arr)
 }
 for(const [x,lightX] of [[4,4],[0,5],[1.2,2],[-1.3,0],[0,0],[0,0],[4,0],[0,-4]]){
  actor.position.set(x,0,-4)
  actor.pose({time:x+5,weapon:'spear',phase:x+.1,step:.39,strike:.65})
  actor.updateMatrixWorld()
  const eye=expected(view)
  quality(false)
  actor.selectBody(false,false)
  if(!detail){
   assert(!batch.visible&&!batch.castShadow&&parts.every(p=>p.visible))
   continue
  }
  assert(batch.visible&&batch.castShadow&&parts.every(p=>!p.visible))
  assert(actor.getObjectByName('spear').visible)
  check(eye)
  sun.position.set(lightX+1,8,1);sun.lookAt(lightX,1,-4);sun.updateMatrixWorld()
  const shadowVolume=volume(sun),lit=expected(shadowVolume)
  batch.onBeforeShadow(null,batch,camera,sun)
  check(lit)
  const matrices=batch.customDepthMaterial.uniforms.lightJoints.value
  for(const [i,p] of parts.entries())if(shadowVolume.intersectsObject(p)){
   assert.deepEqual(matrices[i].elements,new T.Matrix4().multiplyMatrices(sun.matrixWorldInverse,p.matrixWorld).elements)
  }
  if(!eye.length&&lit.length)onlyLight++
  if(!lit.length&&eye.length)onlyEye++
  if(eye.length&&eye.length!==lit.length)partial++
  batch.onAfterShadow()
  check(eye)
  quality(true)
  actor.selectBody(false,true)
  assert.equal(batch.visible,!!eye.length)
  assert.equal(batch.castShadow,false)
  if(batch.visible)check(eye)
 }
}
assert(onlyLight&&onlyEye&&partial)
console.log({onlyLight,onlyEye,partial})
