// Compare actual visible buffers to a freshly built field after cancelling
// work at different stages, including partial overwrites of a recycled slot.
import assert from 'node:assert/strict'
import * as T from '../vendor/three/three.mjs'
import {ground} from '../src/render/land.mjs'
const noop=new Proxy({},{get:()=>()=>noop})
globalThis.document={createElement:()=>({getContext:()=>noop})}
function field(efficient){
 const scene=new T.Scene(),tex=new T.Texture()
 tex.colorSpace=efficient?T.NoColorSpace:T.SRGBColorSpace
 const land=ground(scene,tex)
 const tiles=scene.children.filter(o=>o.children.some(m=>m.userData.fast))
 assert.equal(tiles.length,3)
 return {land,tiles}
}
for(const cheap of [true,false]){
 const live=field(cheap)
 function check(d){
  live.land.scroll(d,cheap)
  const ref=field(cheap)
  ref.land.scroll(d,cheap)
  for(const [i,tile] of live.tiles.entries()){
   const fresh=ref.tiles[i]
   assert.equal(tile.visible,fresh.visible)
   if(!tile.visible)continue
   for(const [j,o] of tile.children.entries()){
    const obj=fresh.children[j]
    if(o.isInstancedMesh){
     assert.deepEqual(o.instanceMatrix.array,obj.instanceMatrix.array)
    }else if(o.geometry){
     const a=o.geometry,b=obj.geometry
     for(const [key,attr] of Object.entries(a.attributes)){
      const n=attr.count*attr.itemSize
      assert.equal(attr.count,b.attributes[key].count)
      assert.deepEqual(attr.array.subarray(0,n),b.attributes[key].array.subarray(0,n))
     }
     assert.deepEqual(a.index.array.subarray(0,a.index.count),b.index.array.subarray(0,b.index.count))
    }else{
     assert.deepEqual(o.position,obj.position)
     assert.equal(o.rotation.y,obj.rotation.y)
    }
   }
  }
 }
 for(const frames of [1,6,12,21,26,60]){
  for(let i=0;i<frames;i++)live.land.scroll(12+i*.15,cheap)
  check(4)
  for(let i=0;i<frames;i++)live.land.scroll(12+i*.15,cheap)
  check(32)
  check(500)
  check(0)
 }
}
