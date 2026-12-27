import {Box3,Frustum,Matrix4,Vector3,DynamicDrawUsage} from '../../vendor/three/three.mjs'
import {activeRange} from './upload.mjs'

// In a narrow viewport most of the field is outside the camera. Group whole
// triangles once. Keep the original vertices, normals, UVs and draw count.
// The terrain and grass are authored in world space, on identity roots.
// Each tile owns two fixed-capacity index buffers, not a growing
// collection of small arrays per visit. Overwrite the old sector map
// only after land has regenerated the complete, unculled indices.
function sectors(geo,state){
 const index=geo.index,src=index.array,p=geo.attributes.position
 if(!state){
  state={cells:new Map(),blocks:[],regions:[],eye:new Vector3(),vertex:new Vector3(),
   full:new src.constructor(src.length),grouped:new src.constructor(src.length)}
  index.setUsage(DynamicDrawUsage)
 }
 const {cells,blocks,regions,vertex,full,grouped}=state
 cells.clear()
 state.count=0
 // The field is 50m deep. Use tile-local Z keys so distant chunks
 // cannot alias the neighbouring column at a finer grid spacing.
 const origin=p.getZ(0)
 const key=i=>Math.floor(p.getX(i)/2.5)*64+Math.floor((p.getZ(i)-origin)/2.5)
 for(let i=0;i<index.count;i+=3){
  const id=key(src[i])
  let block=cells.get(id)
  if(!block){
   block=blocks[state.count++]??={box:new Box3(),margin:new Box3()}
   block.box.makeEmpty()
   block.size=0
   cells.set(id,block)
  }
  block.size+=3
  for(let j=i;j<i+3;j++){
   full[j]=src[j]
   block.box.expandByPoint(vertex.fromBufferAttribute(p,src[j]))
  }
 }
 let start=0
 for(let i=0;i<state.count;i++){
  const block=blocks[i]
  block.box.expandByScalar(.02)
  block.margin.copy(block.box).expandByScalar(.64)
  block.start=block.end=start
  start+=block.size
 }
 for(let i=0;i<index.count;i+=3){
  const b=cells.get(key(src[i]))
  grouped[b.end++]=src[i];grouped[b.end++]=src[i+1];grouped[b.end++]=src[i+2]
 }
 // Index 4 × 4 neighbouring cells in the same tile. This changes
 // lookup order only, never the draw order or the original cell boxes.
 cells.clear()
 state.regionCount=0
 for(let i=0;i<state.count;i++){
  const cell=blocks[i],corner=cell.box.min
  const id=Math.floor(corner.x/10)*64+Math.floor((corner.z-origin)/10)
  let region=cells.get(id)
  if(!region){
   region=regions[state.regionCount++]??={box:new Box3(),omitted:[]}
   cells.set(id,region)
  }
  cell.region=region
 }
 state.all=true
 state.stale=false
 return state
}

export function fieldCulling(){
 const frustum=new Frustum(),matrix=new Matrix4(),cache=new WeakMap()
 const position=new Vector3()
 function begin(cam){
  position.copy(cam.position)
  frustum.setFromProjectionMatrix(matrix.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))
 }
 function prepare(g){
  const state=cache.get(g)
  if(state&&!state.stale)return state
  const rebuilt=sectors(g,state)
  cache.set(g,rebuilt)
  return rebuilt
 }
 function clip(g,low){
  let state=cache.get(g)
  if(!low){
   if(state&&!state.stale&&!state.all){
    g.index.array.set(state.full.subarray(0,g.index.count))
    activeRange(g.index,g.index.count)
    g.setDrawRange(0,g.index.count)
    state.all=true
   }
   return
  }
  state=prepare(g)
  // A region encloses only the cells omitted on the last refresh.
  // If its union misses the view no member can enter it. Test every
  // member of a crossing region with the original, tighter box.
  if(!state.all){
   let refresh=state.eye.distanceToSquared(position)>25
   for(let i=0;!refresh&&i<state.regionCount;i++){
    const {box,omitted}=state.regions[i]
    if(!omitted.length||!frustum.intersectsBox(box))continue
    for(let j=0;j<omitted.length;j++){
     if(frustum.intersectsBox(omitted[j])){refresh=true;break}
    }
   }
   if(!refresh)return
  }
  state.eye.copy(position)
  state.all=false
  for(let i=0;i<state.regionCount;i++){
   const region=state.regions[i]
   region.box.makeEmpty()
   region.omitted.length=0
  }
  let n=0
  for(let i=0;i<state.count;i++){
   const cell=state.blocks[i]
   if(!frustum.intersectsBox(cell.margin)){
    cell.region.box.union(cell.box)
    cell.region.omitted.push(cell.box)
    continue
   }
   for(let j=cell.start;j<cell.end;j++)g.index.array[n++]=state.grouped[j]
  }
  g.setDrawRange(0,n)
  activeRange(g.index,n)
 }
 return {begin,clip,prepare,intersects:sphere=>frustum.intersectsSphere(sphere),invalidate(g){
  const state=cache.get(g)
  if(state)state.stale=true
 }}
}
