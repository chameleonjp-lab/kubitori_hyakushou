import assert from 'node:assert/strict'
import {warrior,batchBody} from '../src/models/warrior.mjs'
import * as T from '../vendor/three/three.mjs'
import {ground,landmarks,groupTimber} from '../src/render/land.mjs'

// Compare the exact rig, including articulated fingers and nested helmet.
// Neither the worn lacquer nor the blade socket may move between paths.
for(const team of [0,1])for(const peasant of [true,false])for(const detail of [1,2]){
 const options={team,peasant,detail},actor=warrior(options),ref=warrior(options)
 const suit=batchBody(actor),other=batchBody(warrior(options))
 assert.equal(suit.geometry,other.geometry)
 const palette=suit.material.uniforms.joints.value
 assert.notEqual(palette[0],other.material.uniforms.joints.value[0])
 const {attributes:a,index}=suit.geometry
 let vertex=0,offset=0,part=0
 const meshes=[]
 for(const child of ref.children)if(!['katana','spear','bow'].includes(child.name))child.traverse(m=>{
  if(!m.isMesh)return
  meshes.push(m)
  for(const key of ['position','normal','color','polish']){
   const src=m.geometry.attributes[key],start=vertex*src.itemSize
   assert.equal(src.normalized,a[key].normalized)
   assert.deepEqual(src.array,a[key].array.subarray(start,start+src.array.length))
  }
  for(const k of m.geometry.index.array)assert.equal(index.array[offset++],vertex+k)
  for(let j=0;j<m.geometry.attributes.position.count;j++)assert.equal(a.joint.array[vertex++],part)
  part++
 })
 assert.equal(vertex,a.position.count)
 assert.equal(offset,index.count)
 assert.equal(part,palette.length)
 for(const [i,weapon] of ['bow','katana','spear','none'].entries()){
  for(const model of [actor,ref]){
   model.position.set(-3,.12,-626)
   model.rotation.y=i+.07
   model.pose({time:i,weapon,step:.8,strike:i/3,charge:.72,advance:.46})
   model.updateMatrixWorld()
  }
  meshes.forEach((mesh,k)=>assert.deepEqual(palette[k].elements,mesh.matrixWorld.elements))
  for(const name of ['bow','spear','katana','arrow']){
   const x=ref.getObjectByName(name),y=actor.getObjectByName(name)
   assert.equal(x.visible,y.visible)
   assert.deepEqual(x.matrixWorld.elements,y.matrixWorld.elements)
  }
 }
}

// Jump to camp, change direction and revisit recycled turf. Compare
// every displayed triangle against a new field with no cached indices.
const noop=new Proxy({},{get:()=>()=>noop})
globalThis.document={createElement:()=>({getContext:()=>noop})}
const camera=new T.PerspectiveCamera(67,390/844,.07,117)
function field(){
 const scene=new T.Scene(),land=ground(scene,new T.Texture())
 const groups=scene.children.filter(o=>o.children.some(c=>c.userData.fast))
 return (d,low)=>{
  land.scroll(d,low);land.clip(camera,low)
  return groups.filter(g=>g.visible).flatMap(g=>g.children.filter(o=>o.visible&&o.geometry?.attributes.color)
   .map(o=>o.geometry.index.array.slice(0,o.geometry.drawRange.count)))
 }
}
const live=field()
for(const d of [0,140,290,448,626,500,449,290,912,909,1000,0]){
 camera.position.set(0,3,-d+3.87)
 camera.rotation.x=-.255
 camera.updateMatrixWorld()
 const fresh=field()
 for(const low of [false,true,false,true])assert.deepEqual(live(d,low),fresh(d,low),String(d))
}

// A single joint crossing a screen edge must restore the original limb
// meshes. Test re-entry and an entirely offscreen soldier, too.
const actor=warrior({detail:2}),uniform=batchBody(actor,new T.Frustum().setFromProjectionMatrix(
 new T.Matrix4().makeOrthographic(-1,1,3,-1,.1,50)
))
const head=actor.getObjectByName('head').children[0]
for(const [x,combined,individual] of [[0,true,false],[1,false,true],[12,false,false],[0,true,false]]){
 actor.position.set(x,0,-5)
 actor.updateMatrixWorld()
 actor.selectBody()
 assert.equal(uniform.visible,combined)
 assert.equal(head.visible,individual)
 assert(actor.getObjectByName('katana').visible)
}

// The 9 tents and the gate should share three rigid batches. Inspect the
// local and world frames before and after a retreat across the fog boundary.
const stage=new T.Scene(),show=landmarks(stage)
groupTimber(stage)
const hq=show.hq
const batches=hq.children.filter(o=>o.isInstancedMesh)
assert.deepEqual(batches.map(o=>o.count).sort((a,b)=>a-b),[6,18,42])
const panels=batches.find(o=>o.count===18)
assert(panels.castShadow&&panels.receiveShadow)
assert.deepEqual(panels.material.map.repeat.toArray(),[1.56,.55])
const matrix=new T.Matrix4()
panels.getMatrixAt(0,matrix)
assert(Math.abs(matrix.elements[12]+8.92)<1e-5)
assert(Math.abs(matrix.elements[13]-1.31)<1e-5)
assert(Math.abs(matrix.elements[14]+3.8)<1e-5)
for(const d of [0,937,938,947,999,936,500,940]){
 show(d)
 stage.updateMatrixWorld()
 assert.equal(hq.visible,d>937)
 assert.equal(panels.matrixWorld.elements[14],-1000)
}
