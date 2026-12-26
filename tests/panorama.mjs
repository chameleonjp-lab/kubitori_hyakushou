// Visible panorama rows must remain in both landscape and portrait.
// Terrain extends at least 42m to either side and the chase never looks
// behind itself. An omitted vertex has to fall below the lowest possible
// ground (-.307m) before the 31m fade starts, even at the highest eye.
import * as T from '../vendor/three/three.mjs'
import assert from 'node:assert/strict'
import {skyLight} from '../src/render/land.mjs'
const scene=new T.Scene()
const light=skyLight(scene,new T.Texture())
const dome=scene.children.find(o=>o.geometry?.type==='SphereGeometry')
const camera=new T.PerspectiveCamera(67,390/844,.07,117)
const geo=dome.geometry
for(const on of [false,true,false,true]){
 camera.position.set(19.99,3.799,-490)
 light(0,490,camera,on)
 const n=geo.drawRange.count
 if(!on){assert.equal(n,geo.index.count);continue}
 assert(n<geo.index.count)
 for(let i=n;i<geo.index.count;i++){
  const v=new T.Vector3().fromBufferAttribute(geo.attributes.position,geo.index.getX(i))
  assert(v.y<0)
  const contact=v.length()*(camera.position.y+.307)/-v.y
  assert(contact<18)
  assert(Math.abs(camera.position.x)+contact<42)
 }
}
for(const [x,y] of [[0,4.1],[20,3.1],[0,.5]]){
 camera.position.set(x,y,-490)
 light(0,490,camera,true)
 assert.equal(geo.drawRange.count,geo.index.count)
}
