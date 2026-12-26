import assert from 'node:assert/strict'
import * as T from '../vendor/three/three.mjs'
import {batchBody,warrior} from '../src/models/warrior.mjs'
import {fieldMaterials} from '../src/render/lighting.mjs'
import {ground,landmarks} from '../src/render/land.mjs'
import {barrage} from '../src/render/barrage.mjs'
import {runner,step} from '../src/core/sim.mjs'

// A downshift must be reversible. Exercise the archers with real gear
// and several joint poses. Neither the bow nor the arrow may be baked in.
const view=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().makeOrthographic(-5,5,5,-5,.1,50))
for(const team of [0,1])for(const peasant of [true,false]){
 const actor=warrior({team,peasant,detail:0}),parts=[]
 const set=fieldMaterials(actor)
 for(const group of actor.children){
  if(!['katana','bow','spear'].includes(group.name))group.traverse(m=>{if(m.isMesh)parts.push(m)})
 }
 const full=parts[0].material
 assert.equal(batchBody(actor,view),undefined)
 set(true)
 const body=batchBody(actor,view)
 assert(body&&!body.geometry.attributes.polish)
 assert.equal(body.material.defines.POLISHED,0)
 assert.equal(body.material.defines.JOINT_COUNT,parts.length)
 let base=0
 for(const [i,m] of parts.entries()){
  const a=m.geometry.attributes
  for(const name of ['position','normal','color']){
   const data=a[name].array
   assert.deepEqual(body.geometry.attributes[name].array.subarray(base*3,base*3+data.length),data)
  }
  assert(body.geometry.attributes.joint.array.subarray(base,base+a.position.count).every(n=>n===i))
  base+=a.position.count
 }
 assert.equal(base,body.geometry.attributes.position.count)
 for(const low of [false,true,false,true]){
  set(low)
  for(const x of [0,12,0]){
   actor.position.set(x,0,-4)
   actor.pose({time:.4,weapon:'bow',strike:.25})
   actor.updateMatrixWorld()
   actor.selectBody(false,low)
   assert.equal(body.visible,low&&x===0)
   assert.equal(actor.getObjectByName('bow').visible,true)
   for(const [i,part] of parts.entries()){
    assert.equal(part.visible,!low)
    assert.equal(part.material===full,!low)
    assert.deepEqual(body.material.uniforms.joints.value[i].elements,part.matrixWorld.elements)
   }
  }
 }
}

// The entire trail can cross the edge even when its tip has left the frame.
// Compare every submitted instance with the original, unfiltered batch.
const scene=new T.Scene(),rain=barrage(scene),r=runner()
while(!r.focus?.released)step(r)
const e=r.shots[0],batch=scene.children[0],dust=[]
const collect=(...args)=>dust.push(args)
for(const age of [.12,.5,.8,.94,1.13]){
 e.age=age
 const fire={...r,shots:[{...e,k:13}]}
 dust.length=0;rain(fire,collect,false)
 const all=batch.count,original=batch.instanceMatrix.array.slice(0,16*all),impacts=dust.slice()
 const target=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().makeOrthographic(-1,1,12,-1,.1,55))
 dust.length=0;rain(fire,collect,false,null,target)
 assert.deepEqual(dust,impacts)
 assert(batch.count>0&&batch.count<all)
 let kept=0
 for(let i=0;i<all;i++){
  const x=original[i*16+12]
  const seen=kept<batch.count&&batch.instanceMatrix.array[kept*16+12]===x
  if(Math.abs(x)<=1)assert(seen)
  if(seen){
   assert.deepEqual(batch.instanceMatrix.array.subarray(kept*16,kept*16+16),original.subarray(i*16,i*16+16))
   kept++
  }
 }
 assert.equal(kept,batch.count)
}

const noop=new Proxy({},{get:()=>()=>noop})
globalThis.document={createElement:()=>({getContext:()=>noop})}
globalThis.requestAnimationFrame=cb=>setImmediate(cb)
for(const efficient of [true,false]){
 const field=new T.Scene(),tex=new T.Texture()
 tex.colorSpace=efficient?T.NoColorSpace:T.SRGBColorSpace
 const land=ground(field,tex)
 const slots=field.children.filter(group=>group.children.some(item=>item.userData.fast))
 assert.equal(slots.length,3)
 const pos=slots.map(g=>g.children.find(o=>o.userData.fast).geometry.attributes.position)
 for(const at of [500,0,500,500,0]){
  land.scroll(at?12:513,true)
  await land.relocate(at,true)
  assert.equal(land.relocate(at,true),undefined)
  land.scroll(at,true)
  assert.deepEqual(pos.map(a=>Math.round(-a.getZ(0))+0).sort((a,b)=>a-b),[at,at+50,at+100])
 }
}
const scenery=landmarks(new T.Scene())
assert(scenery.groups.includes(scenery.hq))
const wheels=new Set()
for(const group of scenery.groups)group.traverse(o=>{
 if(o.geometry?.type==='TorusGeometry')wheels.add(o.geometry)
})
assert.equal(wheels.size,2)
