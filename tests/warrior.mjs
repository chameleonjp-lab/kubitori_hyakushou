import assert from 'node:assert/strict'
import {Vector3} from '../vendor/three/three.mjs'
import {warrior} from '../src/models/warrior.mjs'
import {fieldMaterials} from '../src/render/lighting.mjs'

const geometry=(actor,name)=>actor.getObjectByName(name).children[0].geometry
const checked=new Set()
function inspect(actor){
 let faces=0,meshes=0
 actor.pose()
 actor.traverseVisible(o=>{
  if(!o.isMesh)return
  const g=o.geometry,p=g.attributes.position
  meshes++
  faces+=g.index.count/3
  if(checked.has(g))return
  checked.add(g)
  for(const a of Object.values(g.attributes)){
   assert.equal(a.count,p.count,o.name)
   assert(a.array.every(Number.isFinite),o.name)
  }
  assert(g.index.array.every(i=>i<p.count))
  assert.equal(new Set(g.index.array).size,p.count)
  for(let i=0;i<g.index.count;i+=3){
   const [a,b,c]=[0,1,2].map(j=>new Vector3().fromBufferAttribute(p,g.index.getX(i+j)))
   assert(b.sub(a).cross(c.sub(a)).lengthSq()>1e-22,o.name)
  }
 })
 return {faces,meshes}
}

// The two concave crests have identical dimensions in the jointed
// lightweight and standard rigs. Locate their tips in model space.
function verifyCrests(actor,team){
 const head=geometry(actor,'head'),p=head.attributes.position
 const point=i=>new Vector3().fromBufferAttribute(p,i)
 const height=team?.298:.346,width=team?.214:.156
 for(const side of [-1,1]){
  let tip=-1
  for(let i=0;i<p.count;i++){
   if(Math.abs(p.getX(i)-side*width)<1e-6&&Math.abs(p.getY(i)-height)<1e-6&&
      Math.abs(p.getZ(i)-(team?.067:.077))<1e-6)tip=i
  }
  assert(tip>=2)
  const start=tip-2
  let front=0,back=0
  for(let i=0;i<head.index.count;i+=3){
   const tri=[0,1,2].map(j=>head.index.getX(i+j))
   if(!tri.every(k=>k>=start&&k<start+12))continue
   const [a,b,c]=tri.map(point)
   const z=b.sub(a).cross(c.sub(a)).z
   if(tri.every(k=>k<start+7)){front++;assert(z>0,'inverted crest front')}
   if(tri.every(k=>k>=start+7)){back++;assert(z<0,'inverted crest back')}
  }
  assert.deepEqual([front,back],[6,3])
 }
}

for(const team of [0,1])for(const peasant of [false,true]){
 const options={team,peasant,detail:0}
 // Exercise both construction orders and several actors sharing one wardrobe.
 const simple=()=>warrior({...options,crowd:true}),full=()=>warrior(options)
 const [far,near]=team?[simple(),full()]:[full(),simple()].reverse()
 const other=full(),before=inspect(far),after=inspect(near)
 assert.equal(before.meshes,after.meshes)
 assert(before.faces<=(peasant?536:678))
 assert(after.faces<=(peasant?1066:1335))
 assert(after.faces>before.faces)
 assert.notEqual(geometry(far,'body'),geometry(near,'body'))
 assert.equal(geometry(other,'body'),geometry(near,'body'))
 assert.equal(geometry(simple(),'head'),geometry(far,'head'))
 const medium=warrior({...options,detail:1})
 if(peasant){
  assert(geometry(near,'body').index.count>geometry(far,'body').index.count)
  assert(geometry(near,'shin').index.count>geometry(far,'shin').index.count)
  assert(geometry(medium,'head').attributes.polish.array.includes(11))
 }else{
  verifyCrests(near,team)
  verifyCrests(medium,team)
 }
 const switchQuality=fieldMaterials(near)
 const body=geometry(near,'body'),indices=body.index.array.slice()
 const stored=other.getObjectByName('palm1').position.clone()
 for(let i=0;i<48;i++){
  switchQuality(i%2===0)
  const pose={time:i/17,weapon:['spear','bow','katana'][i%3],step:.76,
   strike:(i%7)/6,block:(i%5)/4,charge:i%2,advance:(i%3)/2}
  for(const actor of [far,near]){
   actor.pose(pose)
   actor.updateMatrixWorld(true)
  }
  for(const key of ['body','head','palm1','palm-1','katana','spear','bow','arrow']){
   const a=far.getObjectByName(key),b=near.getObjectByName(key)
   assert.equal(a.visible,b.visible)
   assert.deepEqual(a.matrixWorld.elements,b.matrixWorld.elements)
   assert(b.matrixWorld.elements.every(Number.isFinite))
  }
 }
 assert.deepEqual(geometry(near,'body').index.array,indices)
 assert.deepEqual(other.getObjectByName('palm1').position,stored)
}
