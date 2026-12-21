// Verify the actual terrain geometry is retained through short retreats.
import assert from 'node:assert/strict'
import * as T from '../vendor/three/three.mjs'
import {ground} from '../src/render/land.mjs'
const noop=new Proxy({},{get:()=>()=>noop})
globalThis.document={createElement:()=>({getContext:()=>noop})}
const scene=new T.Scene(),{scroll}=ground(scene,new T.Texture())
const tiles=[]
scene.traverse(o=>{if(o.userData.fast)tiles.push(o)})
assert.equal(tiles.length,3)
const storage=tiles.flatMap(o=>[o,o.parent.children.find(m=>m.isMesh&&m.geometry.attributes.color)])
 .map(mesh=>({mesh,geo:mesh.geometry,index:mesh.geometry.index.array,pos:mesh.geometry.attributes.position.array}))
let generations=0,old=tiles.map(o=>o.geometry.attributes.position.getZ(0))
for(let sector=0;sector<20;sector++){
 for(const local of [0,7,8,9,10,9,8,9,11,12,13,10,9,10,12,14,49]){
  const d=sector*50+local
  scroll(d,true)
  for(const {mesh,geo,index,pos} of storage){
   assert(mesh.parent&&mesh.geometry===geo&&geo.index.array===index&&geo.attributes.position.array===pos)
   assert(geo.index.count<=index.length)
  }
  const ids=tiles.map(o=>o.geometry.attributes.position.getZ(0))
  generations+=ids.filter((g,i)=>g!==old[i]).length
  old=ids
  const span=tiles.filter(o=>o.parent.visible).map(o=>-o.geometry.attributes.position.getZ(0))
  const upper=Math.max(...span)
  assert(upper>=d+57&&Math.min(...span)-50<d-4)
 }
}
assert.equal(generations,20)
console.log({generations,tiles:tiles.length})
