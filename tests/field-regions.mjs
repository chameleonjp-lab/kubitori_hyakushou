// Compare the region shortcut with exhaustive per-cell selection. A camera
// turn can reveal an omitted triangle even when the eye has not moved.
import assert from 'node:assert/strict'
import * as T from '../vendor/three/three.mjs'
import {fieldCulling} from '../src/render/culling.mjs'

const cam=new T.PerspectiveCamera(67,390/844,.07,117)
const field=fieldCulling(),g=new T.PlaneGeometry(72,50,95,79)
g.rotateX(-Math.PI/2)
const eye=new T.Vector3(),view=new T.Frustum(),vp=new T.Matrix4()
const original=g.index.array.slice(),result=new original.constructor(original.length)
let refreshes=0,reused=0
for(const distance of [0,50,500,0,950]){
 g.translate(0,0,-distance-50-g.attributes.position.getZ(0))
 g.index.array.set(original)
 g.setDrawRange(0,original.length)
 field.invalidate(g)
 const state=field.prepare(g),cells=state.blocks.slice(0,state.count)
 assert(state.regionCount>1&&state.regionCount<cells.length)
 let omitted=null,count=0
 for(let i=0;i<200;i++){
  const z=i<50?0:i<145?(i-50)*.27:25-(i-145)*.31
  cam.position.set(Math.sin(z),3,-distance+3-z)
  cam.rotation.set(-.25,Math.sin(Math.floor(i/4)*.062)*.89,0,'YXZ')
  cam.aspect=i%79<62?390/844:844/390
  cam.updateProjectionMatrix()
  cam.updateMatrixWorld()
  view.setFromProjectionMatrix(vp.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))
  field.begin(cam)
  const low=i%61!==60
  field.clip(g,low)
  if(!low){
   assert.deepEqual(g.index.array,original)
   assert.equal(g.drawRange.count,original.length)
   omitted=null
   continue
  }
  if(!omitted||eye.distanceToSquared(cam.position)>25||omitted.some(c=>view.intersectsBox(c.box))){
   refreshes++
   eye.copy(cam.position)
   omitted=[]
   count=0
   for(const cell of cells){
    if(!view.intersectsBox(cell.margin)){omitted.push(cell);continue}
    result.set(state.grouped.subarray(cell.start,cell.end),count)
    count+=cell.end-cell.start
   }
  }else reused++
  assert.equal(g.drawRange.count,count)
  assert.deepEqual(g.index.array.subarray(0,count),result.subarray(0,count))
 }
}
assert(refreshes>100&&reused>100)
console.log({refreshes,reused})
