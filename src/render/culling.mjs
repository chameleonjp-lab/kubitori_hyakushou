import {Box3,Frustum,Matrix4,Vector3,DynamicDrawUsage} from '../../vendor/three/three.mjs'
import {activeRange} from './upload.mjs'

// In a narrow viewport most of the field is outside the camera. Group whole
// triangles once. Keep the original vertices, normals, UVs and draw count.
// The terrain and grass are authored in world space, on identity roots.
function sectors(geo){
 const index=geo.index,src=index.array.subarray(0,index.count),p=geo.attributes.position
 const cells=new Map(),v=new Vector3()
 for(let i=0;i<src.length;i+=3){
  const first=src[i]
  const id=Math.floor(p.getX(first)/6)*128+Math.floor(p.getZ(first)/6)
  let block=cells.get(id)
  if(!block){
   block={box:new Box3(),data:[],show:false}
   cells.set(id,block)
  }
  for(let j=i;j<i+3;j++){
   block.data.push(src[j])
   block.box.expandByPoint(v.fromBufferAttribute(p,src[j]))
  }
 }
 const blocks=Array.from(cells.values())
 for(const b of blocks){
  b.data=new src.constructor(b.data)
  b.box.expandByScalar(.02)
  b.margin=b.box.clone().expandByScalar(1.8)
 }
 index.setUsage(DynamicDrawUsage)
 return {blocks,full:src.slice(),all:true,eye:new Vector3()}
}

export function fieldCulling(){
 const frustum=new Frustum(),matrix=new Matrix4(),cache=new WeakMap()
 const position=new Vector3()
 function begin(cam){
  position.copy(cam.position)
  frustum.setFromProjectionMatrix(matrix.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))
 }
 function clip(g,low){
  let state=cache.get(g)
  if(!low){
   if(state&&!state.all){
    g.index.array.set(state.full)
    activeRange(g.index,state.full.length)
    g.setDrawRange(0,state.full.length)
    state.all=true
   }
   return
  }
  if(!state){state=sectors(g);cache.set(g,state)}
  // Include a margin on refresh so small changes in the camera can
  // reuse the same index list. Check EVERY omitted box before reuse.
  if(!state.all){
   let refresh=state.eye.distanceToSquared(position)>25
   for(const cell of state.blocks){
    if(!cell.show&&frustum.intersectsBox(cell.box)){refresh=true;break}
   }
   if(!refresh)return
  }
  state.eye.copy(position)
  for(const cell of state.blocks)cell.show=frustum.intersectsBox(cell.margin)
  state.all=false
  let n=0
  for(const cell of state.blocks)if(cell.show){
   g.index.array.set(cell.data,n)
   n+=cell.data.length
  }
  g.setDrawRange(0,n)
  activeRange(g.index,n)
 }
 return {begin,clip,intersects:sphere=>frustum.intersectsSphere(sphere),invalidate:g=>cache.delete(g)}
}
