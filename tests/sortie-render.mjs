// A change of camera, tile or course must not strand a cannon, hide visible
// geometry or keep an old instance count when returning to full detail.
import assert from 'node:assert/strict'
import * as T from '../vendor/three/three.mjs'
import {landmarks,ground} from '../src/render/land.mjs'
import {barrage} from '../src/render/barrage.mjs'
import {order} from '../src/core/sortie.mjs'
import {plan} from '../src/core/front.mjs'
import {runner,step,earth} from '../src/core/sim.mjs'

const noop=new Proxy({},{get:()=>()=>noop})
globalThis.document={createElement:()=>({getContext:()=>noop})}
const scene=new T.Scene(),scenery=landmarks(scene)
const guns=scene.children.filter(o=>o.children.some(o=>o.geometry?.type==='TorusGeometry')&&Math.abs(o.position.x)===8)
assert.equal(guns.length,4)
for(const course of [order(867718),order(4),plan]){
 const shells=course.filter(e=>e.k===2)
 for(const [i,e] of shells.entries()){
  scenery(e.d-5,course)
  const x=8*e.side,d=e.d+10
  assert(guns[i].visible)
  assert.deepEqual(guns[i].position.toArray(),[x,earth(x,d),-d])
  assert.equal(guns[i].rotation.y,-e.side*1.25)
 }
}

const field=new T.Scene(),land=ground(field,new T.Texture())
const camera=new T.PerspectiveCamera(67,390/844,.07,117)
const stones=[]
field.traverse(o=>{if(o.isInstancedMesh&&o.geometry.type==='IcosahedronGeometry')stones.push(o)})
assert.equal(stones.length,3)
for(const d of [0,433,433.5,428,905,914,899,500,0]){
 camera.position.set(0,3,-d+3.87)
 camera.rotation.x=-.255
 camera.updateMatrixWorld()
 land.scroll(d,true)
 land.clip(camera,false)
 const before=stones.map(m=>m.instanceMatrix.array.slice())
 const frustum=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
 land.clip(camera,true)
 for(const [i,mesh] of stones.entries()){
  if(!mesh.parent.visible)continue
  const src=before[i],expected=[]
  for(let j=0;j<src.length;j+=16){
   const p=new T.Vector3().fromArray(src,j+12)
   if(frustum.intersectsSphere(new T.Sphere(p,.23)))expected.push(...src.slice(j,j+16))
  }
  assert.deepEqual(Array.from(mesh.instanceMatrix.array.slice(0,mesh.count*16)),expected)
 }
 land.clip(camera,false)
 for(const [i,mesh] of stones.entries()){
  if(!mesh.parent.visible)continue
  assert.equal(mesh.count,115)
  assert.deepEqual(mesh.instanceMatrix.array,before[i])
 }
}

const rain=new T.Scene(),render=barrage(rain),r=runner()
// The scissored warm-up must never leave flames in the opening or
// normal volleys. Reuse exactly the same buffers on a later fire volley.
const flames=rain.children.filter(m=>m.geometry?.type==='OctahedronGeometry')
assert.equal(flames.length,2)
const matrices=flames.map(m=>m.instanceMatrix)
render.prepare()
assert(flames.every(m=>m.visible&&m.count===1))
render(r,()=>{},true)
assert(flames.every(m=>!m.visible&&m.count===0))
for(let i=0;i<360&&!r.focus?.released;i++)step(r)
assert(r.focus?.released)
const e=r.shots[0],flight=rain.children[0]
e.age=.1
render(r,()=>{},false,()=>false)
assert.equal(flight.count,e.arrows.length)
e.age=1.6
render(r,()=>{},false,()=>false)
assert.equal(flight.count,0)
render(r,()=>{},false,()=>true)
assert.equal(flight.count,e.arrows.length)

assert(flames.every(m=>!m.visible&&m.count===0))
e.age=.1
const fire={...e,k:13}
render({...r,shots:[fire]},()=>{},false,()=>true)
for(const [i,m] of flames.entries()){
 assert(m.visible&&m.count===flight.count&&m.count>0)
 assert.equal(m.instanceMatrix,matrices[i])
}
render(r,()=>{},false,()=>true)
assert(flames.every(m=>!m.visible&&m.count===0))
