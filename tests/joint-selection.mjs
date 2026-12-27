import assert from 'node:assert/strict'
import * as T from '../vendor/three/three.mjs'
import {batchBody,warrior} from '../src/models/warrior.mjs'
import {fieldMaterials} from '../src/render/lighting.mjs'

// A partly visible warrior must submit exactly the same triangles as
// Three drawing the original joints, even while both screen edges move.
const view=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().makeOrthographic(-2,2,4,-2,.1,25))
for(const team of [0,1])for(const peasant of [true,false])for(const detail of [0,1,2]){
 const soldier=warrior({team,peasant,detail}),parts=[]
 for(const group of soldier.children){
  if(!['katana','spear','bow'].includes(group.name))group.traverse(m=>{if(m.isMesh)parts.push(m)})
 }
 const set=fieldMaterials(soldier)
 set(true)
 const body=batchBody(soldier,view,true)
 if(!body){assert.notEqual(detail,0);continue}
 let partial=false
 for(const x of [-4,-2.4,-2,-1.85,0,1.95,2.3,4,0]){
  soldier.position.set(x,0,-4)
  soldier.pose({time:x+5,weapon:'katana',strike:.45,phase:x+.1})
  soldier.updateMatrixWorld()
  const visible=parts.filter(o=>view.intersectsObject(o))
  let base=0
  const expected=[]
  for(const part of parts){
   if(visible.includes(part))for(const i of part.geometry.index.array)expected.push(base+i)
   base+=part.geometry.attributes.position.count
  }
  soldier.selectBody(false,true)
  assert.equal(body.visible,visible.length>0)
  if(body.visible){
   partial||=visible.length<parts.length
   const {index,drawRange}=body.geometry
   assert.equal(drawRange.count,expected.length)
   assert.deepEqual(Array.from(index.array.subarray(0,drawRange.count)),expected)
  }
  assert(parts.every(p=>!p.visible))
  soldier.selectBody(false,false)
  assert(parts.every(p=>p.visible)&&!body.visible)
 }
 assert(partial)
}
