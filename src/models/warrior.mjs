// Original articulated enemy models. All dimensions are metres, +Z is forward.
// Shape builders append indexed surfaces to one buffer per moving part.
import {activeRange} from '../render/upload.mjs'
import {arc,sockets,fieldBlade} from './sword.mjs'
import * as T from '../../vendor/three/three.mjs'
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
const {sin,cos,PI,abs,max,min,sqrt}=Math, tau=PI*2, mix=(a,b,t)=>a+(b-a)*t
const solid=new T.MeshStandardMaterial({vertexColors:true,roughness:.8,metalness:.09})
// Tile brushed steel, fine weave and edge nicks in object space so wear
// follows the joints. Mipmaps filter the weave away on distant ranks.
function wearMap(){
 const n=128,data=new Uint8Array(n*n*4)
 let seed=73918
 const next=()=>((seed=Math.imul(seed,1664525)+1013904223|0)>>>0)/4294967296
 const scratches=Array.from({length:n},()=>next()>.83?next():0)
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const k=4*(i+j*n),grain=next()-.5
  const tarnish=sin((i*3+j)*tau/n)*cos((j*5-i*2)*tau/n)
  const scratch=scratches[(j+(i>>3))%n]*max(0,cos((i+j*2)*tau/n))
  // Linked lozenges on the brocade. Keep the warp and weft at a finer
  // pitch than the motif, so mips retain its silhouette without aliasing.
  const a=abs((i%32)-16),b=abs((j%32)-16),r=abs(a+b-16)
  const stitch=r<=1||r===5&&min(a,b)>2||r>=13
  const peen=cos(.98*i+.19635*j)*sin(.34361*i-.73631*j)
  data[k]=127+grain*102+((i^j)&1?32:-32)+21*tarnish
  data[k+1]=126+grain*39+scratch*65+peen*20+tarnish*24
  data[k+2]=min(255,255*scratch+(next()>.991?151:0))
  data[k+3]=stitch?213+grain*43:98+grain*29
 }
 const tex=new T.DataTexture(data,n,n,T.RGBAFormat)
 tex.wrapS=tex.wrapT=T.RepeatWrapping
 tex.generateMipmaps=true
 tex.minFilter=T.LinearMipmapLinearFilter
 tex.magFilter=T.LinearFilter;tex.needsUpdate=true
 return tex
}
// Lacquer, oxidised iron and textiles share a common material across moving joints.
// Sun and sky highlights follow the curved plates even with shadow maps off.
const harness=new T.ShaderMaterial({
 vertexColors:true,side:T.DoubleSide,uniforms:{wear:{value:wearMap()}},
 vertexShader:`
  attribute float polish;
  #ifdef JOINT_COUNT
   attribute float joint;
   uniform mat4 joints[JOINT_COUNT];
  #endif
  varying vec3 pigment;
  varying vec3 surface;
  void main(){
    surface=vec3(position.xy*4.52+position.z*vec2(2.87,1.84),polish);
    #ifdef JOINT_COUNT
     mat4 transform=joints[int(joint)];
    #else
     mat4 transform=modelMatrix;
    #endif
    vec4 world=transform*vec4(position,1.);
    vec3 n=normalize(mat3(transform)*normal);
    vec3 eye=normalize(cameraPosition-world.xyz);
    vec3 sun=vec3(-.564,.718,-.410);
    float key=max(0.,dot(n,sun));
    float sky=max(0.,dot(n,vec3(.807,.509,.29)));
    float edge=1.-abs(dot(n,eye));
    float spec=max(0.,dot(n,normalize(eye+sun)));
    float sheen=max(0.,dot(n,normalize(eye+vec3(.83,.32,-.42))));
    vec3 fill=mix(vec3(.28,.204,.183),vec3(.655,.70,.79),n.y*.5+.5);
    vec3 c=color*(fill+vec3(1.33,.98,.645)*key+vec3(.295,.31,.365)*sky);
    // A cool strip of reflected sky balances the warm grazing key.
    float band=max(0.,1.-abs(2.*dot(n,eye)*n.y-eye.y-.36)*3.4);
    float fresnel=edge*edge;
    vec3 reflection=mix(vec3(.49,.71,1.),vec3(1.,.7,.32),max(0.,polish-.5)*2.);
    c+=reflection*polish*(.089*band*band+.115*fresnel*fresnel);
    c+=reflection*polish*.42*pow(sheen,32.);
    c+=vec3(1.,.78,.51)*(.012+.72*polish)*pow(spec,38.);
    vec4 view=viewMatrix*world;
    float haze=1.-exp(-.00085*view.z*view.z);
    pigment=mix(sqrt(max(c,vec3(0.))),vec3(.879,.717,.54),haze);
    gl_Position=projectionMatrix*view;
  }`,
 fragmentShader:`
  varying vec3 pigment;
  varying vec3 surface;
  uniform sampler2D wear;
  void main(){
   vec4 grit=texture2D(wear,surface.xy);
   float metal=clamp(surface.z*4.-.2,0.,1.);
   float cloth=min(1.,surface.z*24.)*(1.-metal);
   float grain=mix(grit.r,grit.g,metal)-.5;
   vec3 rubbed=vec3(.26,.19,.117)*grit.b*metal;
   vec3 weave=vec3(.112,.085,.057)*(grit.a-.5)*cloth;
   gl_FragColor=vec4(pigment*(1.+grain*(.16+.37*max(cloth,metal)))+rubbed+weave,1.);
  }
 `
})
// The body parts are rigid. Send their existing world matrices in one
// palette while retaining the original local positions, normals and wear UVs.
// Equipped objects remain independent because their visibility changes.
const suits=new WeakMap()
function suit(parts){
 const key=parts[0].geometry
 if(suits.has(key))return suits.get(key)
 const geo=new T.BufferGeometry(),indices=[],joint=[]
 const data={position:[],normal:[],color:[]}
 if(key.attributes.polish)data.polish=[]
 for(const [i,{geometry:g}] of parts.entries()){
  const base=joint.length
  for(const index of g.index.array)indices.push(base+index)
  for(const name in data)data[name].push(...g.attributes[name].array)
  for(let j=0;j<g.attributes.position.count;j++)joint.push(i)
 }
 geo.setIndex(indices)
 for(const name of ['position','normal','color'])geo.setAttribute(name,new T.Float32BufferAttribute(data[name],3))
 if(data.polish)geo.setAttribute('polish',new T.Uint8BufferAttribute(data.polish,1,true))
 geo.setAttribute('joint',new T.Uint8BufferAttribute(joint,1))
 suits.set(key,geo)
 return geo
}
export function batchBody(actor,frustum,clipJoints=false,cast=false){
 const parts=[]
 for(const child of actor.children){
  if(['katana','spear','bow'].includes(child.name))continue
  child.traverse(o=>{if(o.isMesh)parts.push(o)})
 }
 // The plainer articulated archers share the vertex-lit field shader.
 // Only combine meshes using the exact same shader and rigid local frame.
 const source=parts[0]?.material
 if(!source||parts.length>25||parts.some(m=>m.material!==source))return
 if(source!==harness&&!source.userData.jointPalette)return
 const material=new T.ShaderMaterial({
  defines:{...source.defines,JOINT_COUNT:parts.length},vertexColors:true,side:source.side,
  vertexShader:source.vertexShader,fragmentShader:source.fragmentShader,
  uniforms:{...source.uniforms,joints:{value:parts.map(o=>o.parent.matrixWorld)}}
 })
 const shared=suit(parts),full=shared.index.array
 // A soldier entering at the edge should not turn one draw into 20.
 // Share all immutable vertex attributes. Only this actor's joint index
 // list is private. Rewrite it when the conservative visibility mask changes.
 const fullQuality=cast&&clipJoints&&frustum&&source===harness
 let geometry=shared,mask=-1,mainCount=full.length
 const slices=[]
 if(clipJoints&&frustum){
  let offset=0
  for(const part of parts){
   const end=offset+part.geometry.index.count
   slices.push(full.subarray(offset,end))
   offset=end
  }
  geometry=new T.BufferGeometry()
  for(const name in shared.attributes)geometry.setAttribute(name,shared.attributes[name])
  geometry.setIndex(new T.BufferAttribute(fullQuality?new full.constructor(2*full.length):full.slice(),1).setUsage(T.DynamicDrawUsage))
 }
 function write(offset,bits){
  const dest=geometry.index.array
  let n=offset
  for(let i=0;i<slices.length;i++)if(bits&(1<<i)){
   dest.set(slices[i],n)
   n+=slices[i].length
  }
  return n-offset
 }
 function select(maskNow){
  if(maskNow===mask)return
  mask=maskNow
  mainCount=write(0,mask)
  geometry.setDrawRange(0,mainCount)
  activeRange(geometry.index,mainCount)
 }
 const body=new T.Mesh(geometry,material)
 // The sun can see a different set of joints than the main camera.
 // Preserve Three's per-part light-space matrices (including the CPU
 // multiply before float conversion) and its original RGBA depth packing.
 // One fixed index array keeps the two selections independent.
 if(fullQuality){
  const lightView=new T.Frustum(),vp=new T.Matrix4()
  const matrices=parts.map(()=>new T.Matrix4())
  const depth=new T.ShaderMaterial({
   uniforms:{lightJoints:{value:matrices}},
   defines:{JOINT_COUNT:parts.length,DEPTH_PACKING:T.RGBADepthPacking},
   vertexShader:`
    attribute float joint;
    uniform mat4 lightJoints[JOINT_COUNT];
    varying vec2 vHighPrecisionZW;
    void main(){
     vec4 mvPosition=lightJoints[int(joint)]*vec4(position,1.);
     gl_Position=projectionMatrix*mvPosition;
     vHighPrecisionZW=gl_Position.zw;
    }`,
   fragmentShader:T.ShaderLib.depth.fragmentShader
  })
  body.customDepthMaterial=depth
  let shadowMask=-1,shadowCount=0
  body.onBeforeShadow=(_gpu,_object,_camera,sun)=>{
   lightView.setFromProjectionMatrix(vp.multiplyMatrices(sun.projectionMatrix,sun.matrixWorldInverse))
   let bits=0
   for(let i=0;i<parts.length;i++)if(lightView.intersectsObject(parts[i])){
    bits|=1<<i
    matrices[i].multiplyMatrices(sun.matrixWorldInverse,parts[i].matrixWorld)
   }
   if(shadowMask!==bits){
    shadowMask=bits
    shadowCount=write(full.length,bits)
    if(shadowCount){
     geometry.index.addUpdateRange(full.length,shadowCount)
     geometry.index.needsUpdate=true
    }
   }
   geometry.setDrawRange(full.length,shadowCount)
  }
  body.onAfterShadow=()=>geometry.setDrawRange(0,mainCount)
 }
 // Geometry is in joint space. Use the actor selection in paint.mjs,
 // never a static bounding sphere around the local origins of all limbs.
 body.frustumCulled=false
 const sphere=new T.Sphere()
 const visible=mesh=>{
  sphere.copy(mesh.geometry.boundingSphere).applyMatrix4(mesh.parent.matrixWorld)
  return frustum.intersectsSphere(sphere)
 }
 for(const mesh of parts){
  if(!mesh.geometry.boundingSphere)mesh.geometry.computeBoundingSphere()
  mesh.visible=false
 }
 // Use the same conservative spheres as the separate meshes. Near the
 // screen edge let Three skip joints outside the frustum, including those
 // of a passing soldier between the camera and the farmer.
 if(frustum)actor.selectBody=(prime=false,enabled=true)=>{
  // Only the original lacquer shader supports this high-quality path.
  // Archers with a different lit material still use individual joints.
  body.castShadow=!!fullQuality&&!enabled
  if(!enabled&&!fullQuality){
   body.visible=false
   for(const mesh of parts)mesh.visible=true
   return
  }
  if(clipJoints){
   let next=0
   for(let i=0;i<parts.length;i++){
    if(prime||visible(parts[i]))next|=1<<i
    parts[i].visible=prime
   }
   body.visible=next!==0||body.castShadow
   if(body.visible)select(next)
   return
  }
  let count=0
  if(!prime)for(const mesh of parts)if(visible(mesh))count++
  // Prepare both paths before the chase. When even one joint is
  // outside the view, the individual meshes get their normal culling.
  body.visible=prime||count===parts.length
  for(const mesh of parts)mesh.visible=prime||count>0&&!body.visible
 }
 actor.add(body)
 return body
}

const colors=new Map(), libraries=new Map()
const black=0x191614,hair=0x251e19, hide=0x513524, iron=0x343a3d, gold=0xdfb769,brass=0x967046,
  hemp=0xbda27a,skin=0xc68e6b,flush=0xa4644d,shade=0x774838,ivory=0xe9d4a5
const sides=[-1,1]
class Surface {
 constructor(){this.p=[];this.c=[];this.i=[]}
 vertex(x,y,z,col,b=1){
  if(!colors.has(col))colors.set(col,new T.Color(col))
  let {r,g,b:blue}=colors.get(col)
  this.c.push(r*b,g*b,blue*b)
  this.p.push(x,y,z)
 }
 // Traverse a sequence of horizontal elliptical cross sections. Sections can
 // be incomplete (skirt panels, neck lames), tapered, creased or fluted.
 loft(col,n,rows,a0=-PI,a1=PI,form=null){
  const wrap=Math.abs(a1-a0-tau)<.0001,m=n+(wrap?0:1),base=this.p.length/3
  for(let j=0;j<rows.length;j++){
   const [y,w,d,z=0,x=0,b=1]=rows[j]
   for(let k=0;k<m;k++){
    const a=mix(a0,a1,k/n),s=sin(a),c=cos(a)
    let p=[x+s*w,y,z+c*d]
    if(form)p=form(p,a,j,k)
    this.vertex(p[0],p[1],p[2],col,b*(p[3]??1))
    if(j){
     const h=base+j*m+k,l=base+j*m+(k+1)%m
     if(k<n)this.i.push(h-m,l-m,h,l-m,l,h)
    }
   }
  }
 }
 oval(col,x,y,z,w,r,d,n=8,l=5){
  let rows=[]
  for(let j=0;j<=l;j++){
   const a=(j/l-.5)*PI
   rows.push([y+sin(a)*r,max(.00001,cos(a)*w),max(.00001,cos(a)*d),z,x,.89+.11*sin(a)])
  }
  this.loft(col,n,rows)
 }
 // Swept shaped tube with a parallel-transport frame, including tapered ends.
 line(col,r,pts,n=5){
  let prev=null
  const base=this.p.length/3
  for(let j=0;j<pts.length;j++){
   const p=pts[j],v=V(...pts[min(pts.length-1,j+1)]).sub(V(...pts[max(0,j-1)])).normalize()
   let a=prev??(abs(v.z)<.95?V(0,0,1):V(1,0,0))
   const x=V().crossVectors(v,a).normalize(),z=V().crossVectors(x,v).normalize()
   prev=z
   let t=r*(p[3]??1)
   for(let k=0;k<n;k++){
    const f=t*sin(k*tau/n),b=t*cos(k*tau/n)
    this.vertex(p[0]+x.x*f+z.x*b,p[1]+x.y*f+z.y*b,p[2]+x.z*f+z.z*b,col)
    const h=base+j*n+k,l=base+j*n+(k+1)%n
    if(j)this.i.push(h-n,l-n,h,l-n,l,h)
   }
  }
 }
 // Flat silk lacing follows the plate. A lighter bound edge gives a
 // direction to the threads without the cost of a separate cylindrical cord.
 braid(col,r,path){
  const base=this.p.length/3
  for(let j=0;j<path.length;j++){
   const [x,y,z]=path[j],k=r/Math.hypot(x,z)
   this.vertex(x-k*z,y,z+k*x,col,.62)
   this.vertex(x+k*z,y,z-k*x,col,1.23)
   const i=base+2*j
   if(j)this.i.push(i-2,i-1,i,i,i-1,i+1)
  }
 }
 // Convex front plate. Edge extrusion catches the same light on side views.
 plate(col,pts,d=.004){
  let n=pts.length,base=this.p.length/3
  for(let i=0;i<2;i++){
   for(let p of pts)this.vertex(p[0],p[1],p[2]-d*i,col,i?.54:1)
   for(let k=1;k<n-1;k++){
    let a=base+i*n
    if(i)this.i.push(a,a+k+1,a+k)
    else this.i.push(a,a+k,a+k+1)
   }
  }
  for(let k=0;k<n;k++){
   let a=base+k,b=base+(k+1)%n
   this.i.push(a,a+n,b,b,a+n,b+n)
  }
 }
 bake(){
  let geo=new T.BufferGeometry()
  geo.setIndex(this.i)
  geo.setAttribute('position',new T.Float32BufferAttribute(this.p,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(this.c,3))
  geo.computeVertexNormals()
  return geo
 }
}
function crestRidge(m,pts,s){
 // The near and lightweight helmets have the same ridged crest.
 const raw=s===1?pts.slice().reverse():pts,base=m.p.length/3
 const middle=(a,b,d)=>[mix(a[0],b[0],.5),mix(a[1],b[1],.5),mix(a[2],b[2],.5)+d]
 for(const q of pts)m.vertex(...q,gold)
 m.vertex(...middle(raw[0],raw[4],.006),gold)
 m.vertex(...middle(raw[1],raw[3],.014),gold)
 const f=k=>base+(k<5&&s===1?4-k:k)
 for(const tri of [[0,1,6],[0,6,5],[5,6,3],[5,3,4],[1,2,6],[6,2,3]]){
  if(s===1)m.i.push(f(tri[0]),f(tri[2]),f(tri[1]))
  else m.i.push(...tri.map(f))
 }
 const rear=base+7
 for(const q of pts)m.vertex(q[0],q[1],q[2]-.009,gold,.54)
 // The crescent is concave. A fan from its root folds a triangle
 // across the notch, facing out from the back. Split at the inner elbow
 // instead and mirror the *same* diagonals on both sides of the helmet.
 const back=k=>rear+(s===1?4-k:k)
 for(const [a,b,c] of [[0,1,4],[1,3,4],[1,2,3]]){
  if(s===1)m.i.push(back(a),back(b),back(c))
  else m.i.push(back(a),back(c),back(b))
 }
 for(let k=0;k<5;k++){
  const j=(k+1)%5;m.i.push(base+k,rear+k,base+j,base+j,rear+k,rear+j)
 }
}
// The original B farmer's neck is skin. Recover that linear pigment
// on the existing narrow A rings, without changing their baked shading.
function farmerNeckDelta(c,team){
 const cloth=new T.Color(team?0x5b6656:0x8b613c),neck=new T.Color(skin)
 const ratio=[neck.r/cloth.r,neck.g/cloth.g,neck.b/cloth.b],delta=new Array(c.length).fill(0)
 for(let i=4*7*3;i<6*7*3;i++)delta[i]=Math.fround(c[i]*ratio[i%3])-c[i]
 return delta
}
// Partition the actual torso instead of stacking nearly coplanar layers.
function distantPeasantCollar(geo,team){
 const p=geo.attributes.position.array,n=geo.attributes.normal.array,c=geo.attributes.color.array,i=geo.index.array
 const pos=[],norm=[],color=[],idx=[],base=p.length/3
 // Keep the original color in the exact vertex-order key and every
 // split. Carry only the display delta alongside it, then apply it
 // after the existing partition and conformation are complete.
 const neckDelta=farmerNeckDelta(c,team)
 // Reuse an index only when all nine GPU attribute floats match bit for bit.
 // In particular, keep distinct collar/cloth vertices along the colour seam.
 const ids=new Map(),raw=new Float32Array(9),bits=new Uint32Array(raw.buffer)
 const key=(xyz,no,col)=>{raw.set(xyz,0);raw.set(no,3);raw.set(col,6);return bits.join('/')}
 for(let j=0;j<base;j++)ids.set(key(p.subarray(3*j,3*j+3),n.subarray(3*j,3*j+3),c.subarray(3*j,3*j+3)),j)
 const vertex=(xyz,no,col,delta=[0,0,0])=>{
  const k=key(xyz,no,col),known=ids.get(k)
  if(known!==undefined)return known
  const at=base+pos.length/3
  ids.set(k,at);pos.push(...xyz);norm.push(...no);color.push(...col);neckDelta.push(...delta);return at
 }
 const cross=(a,b)=>a[0]*b[1]-a[1]*b[0],sub=(a,b)=>[a[0]-b[0],a[1]-b[1]]
 const area=poly=>poly.length<3?0:poly.reduce((s,a,k)=>s+cross(a,poly[(k+1)%poly.length]),0)/2
 const clean=poly=>{
  let out=poly.filter((x,k)=>Math.hypot(...sub(x,poly[(k+poly.length-1)%poly.length]))>1e-10)
  // Remove collinear boundary points without changing the surface.
  for(let again=true;again&&out.length>=3;){
   again=false
   for(let k=0;k<out.length;k++){
    const u=sub(out[k],out[(k+out.length-1)%out.length]),v=sub(out[(k+1)%out.length],out[k])
    if(Math.abs(cross(u,v))<1e-12&&u[0]*v[0]+u[1]*v[1]>=0){out.splice(k,1);again=true;break}
   }
  }
  return out.length>=3?out:[]
 }
 const clip=(poly,a,b,side)=>{
  if(!poly.length)return []
  const edge=sub(b,a),out=[]
  let q=poly[poly.length-1],dq=side*cross(edge,sub(q,a))
  for(const r of poly){
   const dr=side*cross(edge,sub(r,a))
   if((dq>=-1e-12)!==(dr>=-1e-12)){const t=dq/(dq-dr);out.push([q[0]+(r[0]-q[0])*t,q[1]+(r[1]-q[1])*t])}
   if(dr>=-1e-12)out.push(r)
   q=r;dq=dr
  }
  return clean(out)
 }
 const partition=(poly,quad)=>{
  let inside=poly
  const outside=[]
  for(let j=0;j<4;j++){
   const a=quad[j],b=quad[(j+1)%4],q=clip(inside,a,b,-1)
   if(area(q)>1e-12)outside.push([q,false])
   inside=clip(inside,a,b,1)
   if(area(inside)<1e-12)return [[poly,false]] // no intersection
  }
  return [...outside,[inside,true]]
 }
 // Average linear RGB of the broad hemp collar in the middle-detail
 // wardrobe; constant across teams. Four quads form the crossed folds.
 const hempCollar=[.372849687623481,.264505031829079,.1424795735705023],w=.018,quads=[]
 for(const sign of sides){
  const centers=[[sign*.047,.520],[sign*.055,.480],[-sign*.055,.335]]
  for(let k=0;k<2;k++){
   const [top,bottom]=centers.slice(k,k+2)
   quads.push([[top[0]-w,top[1]],[bottom[0]-w,bottom[1]],[bottom[0]+w,bottom[1]],[top[0]+w,top[1]]])
  }
 }
 // Carry the two D1 rear leather diagonals from their existing shoulder
 // and hip anchors onto the original back cloth, without a second surface.
 const rearTint=new T.Color(hide).multiplyScalar(.92).toArray(),rearQuads=[]
 for(const s of sides){
  const top=[s*.113,.464],bottom=[-s*.133,.104]
  rearQuads.push([[top[0]-.019,top[1]],[bottom[0]-.019,bottom[1]],[bottom[0]+.019,bottom[1]],[top[0]+.019,top[1]]])
 }
 for(let f=0;f<i.length;f+=3){
  const sourceFace=[i[f],i[f+1],i[f+2]],rear=sourceFace.reduce((v,k)=>v+p[k*3+2],0)<0
  const face=rear?[sourceFace[0],sourceFace[2],sourceFace[1]]:sourceFace
  // First 42 vertices are original cloth rings; all other parts untouched.
  if(face.some(v=>v>=42)){idx.push(...sourceFace);continue}
  const tp=face.map(v=>[p[3*v],p[3*v+1],p[3*v+2]]),xy=tp.map(v=>v.slice(0,2)),u=sub(xy[1],xy[0]),v=sub(xy[2],xy[0]),den=cross(u,v)
  if(den<=1e-10||!rear&&tp.reduce((sum,z)=>sum+z[2],0)<=0){idx.push(...sourceFace);continue}
  let groups=[[xy,false]]
  for(const quad of rear?rearQuads:quads)groups=groups.flatMap(([poly,marked])=>marked?[[poly,true]]:partition(poly,quad))
  if(!groups.some(([,marked])=>marked)){idx.push(...sourceFace);continue}
  // Each convex piece lies on the original triangle's plane. No offset.
  for(const [poly,marked] of groups){
   const corners=[]
   for(const point of poly){
    const delta=sub(point,xy[0]),b1=cross(delta,v)/den,b2=cross(u,delta)/den,weights=[1-b1-b2,b1,b2],normal=[0,0,0],xyz=[0,0,0],tint=[0,0,0],displayDelta=[0,0,0]
    for(let a=0;a<3;a++)for(let d=0;d<3;d++){
     xyz[d]+=weights[a]*tp[a][d]
     normal[d]+=weights[a]*n[3*face[a]+d]
     tint[d]+=weights[a]*c[3*face[a]+d]
     displayDelta[d]+=weights[a]*neckDelta[3*face[a]+d]
    }
    const len=Math.hypot(...normal)
    corners.push(vertex(xyz,normal.map(x=>x/len),marked?(rear?rearTint:hempCollar):tint,marked?[0,0,0]:displayDelta))
   }
   for(let j=1;j<poly.length-1;j++)if(cross(sub(poly[j],poly[0]),sub(poly[j+1],poly[0]))*.5>1e-12)idx.push(corners[0],corners[rear?j+1:j],corners[rear?j:j+1])
  }
 }
 // Split both sides of every generated boundary. A mathematically collinear
 // T-junction can still leave a one-pixel hole after subpixel raster snapping.
 const W=Array.from(p).concat(pos).map(Math.fround),N=Array.from(n).concat(norm).map(Math.fround),C=Array.from(c).concat(color).map(Math.fround)
 const joints=new Map()
 for(let v=base;v<W.length/3;v++){const xyz=W.slice(3*v,3*v+3);joints.set(xyz.join('/'),xyz)}
 // Test only points that can lie on this edge. The same edge of a
 // shared triangle occurs many times during subdivision.
 const candidates=Array.from(joints.values())
 const repaired=[]
 function conform(a,b,c){
  const tri=[a,b,c]
  for(let edge=0;edge<3;edge++){
   const x=tri[edge],y=tri[(edge+1)%3],z=tri[(edge+2)%3],i=3*x,j=3*y
   const u=W[j]-W[i],v=W[j+1]-W[i+1],w=W[j+2]-W[i+2],len=u*u+v*v+w*w
   if(len<1e-14)continue
   const lo=min(W[i+1],W[j+1])-1e-7,hi=max(W[i+1],W[j+1])+1e-7
   for(const xyz of candidates){
    if(xyz[1]<lo||xyz[1]>hi)continue
    const dx=xyz[0]-W[i],dy=xyz[1]-W[i+1],dz=xyz[2]-W[i+2],t=(dx*u+dy*v+dz*w)/len
    if(t<=1e-5||t>=1-1e-5||(dx-t*u)**2+(dy-t*v)**2+(dz-t*w)**2>1e-14)continue
    const at=(buf)=>[0,1,2].map(k=>buf[i+k]+t*(buf[j+k]-buf[i+k]))
    const nn=at(N),length=Math.hypot(...nn),cc=at(C),normal=nn.map(y=>y/length)
    const id=vertex(xyz,normal,cc,at(neckDelta))
    if(3*id>=W.length){W.push(...xyz);N.push(...normal.map(Math.fround));C.push(...cc.map(Math.fround))}
    conform(x,id,z);conform(id,y,z);return
   }
  }
  repaired.push(a,b,c)
 }
 for(let off=0;off<idx.length;off+=3)conform(idx[off],idx[off+1],idx[off+2])
 geo.setAttribute('position',new T.Float32BufferAttribute([...p,...pos],3))
 geo.setAttribute('normal',new T.Float32BufferAttribute([...n,...norm],3))
 const displayColors=[...c,...color]
 for(let k=0;k<displayColors.length;k++)if(neckDelta[k])displayColors[k]+=neckDelta[k]
 geo.setAttribute('color',new T.Float32BufferAttribute(displayColors,3))
 geo.setIndex(repaired)
 return geo
}
// Only discard vertices with no index reference in the individual
// waist-knot body. Keep each referenced attribute and triangle order,
// and leave the pre-compaction culling bounds untouched.
function compactUnusedClothVertices(geo){
 if(!geo.index||Object.keys(geo.morphAttributes).length||Object.values(geo.attributes).some(a=>a.isInterleavedBufferAttribute))return geo
 const count=geo.attributes.position.count,used=new Uint8Array(count),remap=new Uint32Array(count)
 for(const i of geo.index.array)used[i]=1
 let n=0
 for(let i=0;i<count;i++)if(used[i])remap[i]=n++
 if(n===count)return geo
 const replace=(old,array)=>{
  const a=new old.constructor(array,old.itemSize,old.normalized)
  a.name=old.name;a.setUsage(old.usage);a.gpuType=old.gpuType
  return a
 }
 for(const [name,old] of Object.entries(geo.attributes)){
  const k=old.itemSize,array=new old.array.constructor(n*k)
  for(let i=0;i<count;i++)if(used[i])array.set(old.array.subarray(i*k,(i+1)*k),remap[i]*k)
  geo.setAttribute(name,replace(old,array))
 }
 const old=geo.index,index=new old.array.constructor(old.array.length)
 for(let i=0;i<index.length;i++)index[i]=remap[old.array[i]]
 geo.setIndex(replace(old,index))
 return geo
}
function distantFarmerWaistKnot(geo){
 const knot=new Surface()
 // Transfer the three existing D1 belt wraps and their loose end, at
 // their authored heights. Remove only the old low belt's two-ring faces.
 knot.loft(0x9d7649,7,[[.063,.185,.148],[.146,.185,.148]])
 for(let j=0;j<3;j++){
  const y=.068+j*.024
  knot.loft(j===1?0x765634:hemp,7,[[y,.183,.146],[y+.008,.19,.152],[y+.022,.181,.148]],-PI,PI,
   ([x,h,z],a)=>[x,h+.012*sin(a+.56*j)+.005*sin(6*a+j),z,1+.19*cos(16*a+j)])
 }
 knot.line(hemp,.016,[[.04,.11,.149],[.071,.114,.161],[.081,.07,.158],[.109,-.106,.175,.55]],5)
 // The same body-space cloth patina as the original low model.
 for(let i=0;i<knot.p.length;i+=3){
  const x=knot.p[i],y=knot.p[i+1],z=knot.p[i+2]
  const grain=sin(193*x+89*z+203*y)*cos(279*y-613*x+341*z),stain=cos(x*35+z*32+y*18)*sin(y*71+z*21)
  const shade=.92+.17*grain+.16*stain
  for(let j=0;j<3;j++)knot.c[i+j]*=shade
 }
 const g=knot.bake(),count=geo.attributes.position.count,idx=[]
 for(let j=0;j<geo.index.count;j+=3){
  const tri=Array.from(geo.index.array.subarray(j,j+3))
  if(tri.every(i=>i>=42&&i<56))continue
  idx.push(...tri)
 }
 idx.push(...Array.from(g.index.array,i=>i+count))
 for(const attr of ['position','color','normal'])geo.setAttribute(attr,new T.Float32BufferAttribute([...geo.attributes[attr].array,...g.attributes[attr].array],3))
 geo.setIndex(idx);geo.computeBoundingBox();geo.computeBoundingSphere();g.dispose();return compactUnusedClothVertices(geo)
}
const bodyProfile=(lo,hi,w,d,x=0,z=0)=>[[lo,.001,.001,z,x,.62],[lo+.006,w,d,z,x,.75],[hi-.004,w,d,z,x],[hi,.001,.001,z,x]]
const SODE_SECTIONS={
 '-1':[
  [[0.022205,-0.347745,0.051631],[0.049162,-0.333643,-0.042381],[-0.0,-0.329954,-0.066976],[-0.05915,-0.33481,-0.034603],[-0.05664,-0.343469,0.023124]],
  [[0.041051,-0.255465,0.089764],[0.038602,-0.228982,-0.086786],[-0.08459,-0.226289,-0.104737],[-0.132653,-0.243983,0.01322],[-0.055207,-0.2612,0.127997]],
  [[0.072602,-0.109313,0.022086],[0.059065,-0.096557,-0.062952],[-0.051,-0.08477,-0.141536],[-0.145007,-0.105965,-0.000235],[-0.050448,-0.126842,0.138945]],
  [[0.032224,-0.110188,0.094587],[0.05911,-0.086596,-0.06269],[-0.053039,-0.074787,-0.141423],[-0.145868,-0.095823,-0.001179],[-0.057948,-0.116486,0.136575]],
  [[0.04313,0.048067,0.099554],[0.066062,0.067666,-0.031106],[-0.027369,0.082975,-0.133169],[-0.105323,0.073903,-0.072689],[-0.086051,0.047528,0.103146]],
 ],
 '1':[
  [[0.022205,-0.347745,0.051631],[0.068714,-0.34,0.0],[-0.0,-0.329954,-0.066976],[-0.052205,-0.333226,-0.045159],[-0.050934,-0.34191,0.012736]],
  [[0.055609,-0.261175,0.127832],[0.132653,-0.243983,0.01322],[0.08459,-0.226289,-0.104737],[-0.038602,-0.228982,-0.086786],[-0.041051,-0.255465,0.089764]],
  [[0.058271,-0.126369,0.135796],[0.145001,-0.106034,0.000229],[0.051,-0.08477,-0.141536],[-0.062758,-0.096084,-0.066108],[-0.033226,-0.120705,0.098036]],
  [[0.058003,-0.11648,0.136536],[0.145839,-0.096172,0.001146],[0.053039,-0.074787,-0.141423],[-0.062759,-0.08613,-0.065802],[-0.033836,-0.110734,0.098223]],
  [[0.086051,0.047528,0.103146],[0.105323,0.073903,-0.072689],[0.027369,0.082975,-0.133169],[-0.066062,0.067666,-0.031106],[-0.04313,0.048067,0.099554]],
 ],
}
function wardrobe({team,chief,peasant,detail,dressed}){
 const armour=dressed&&!peasant,bindings=dressed&&peasant
 const simpleFarmerStraps=detail===0&&!dressed&&peasant&&!chief
 const rich=detail>1,med=detail>0,command=chief&&rich&&!peasant,n=command?14:[7,10,18][detail]
 const laq=chief?0x24262c:team?0x20374b:0x93291c,
       rim=chief?gold:team?0xb6a582:0xbf884d,
       braid=chief?0xb43520:team?0x91a7ad:0xbd5933,
       cloth=chief?0x343a48:peasant?(team?0x5b6656:0x8b613c):(team?0x313644:0x442a25),
       trousers=chief?0x252535:peasant?0x494739:team?0x292f3a:0x342729
 let library={}
 const piece=(name,fn)=>{
  if(armour&&name==='fore1'){library[name]=library['fore-1'];return}
  const o=new Surface(),m=med?new Surface():o
  const textile=name==='body'||name.startsWith('upper')||name==='skirt'||name==='thigh'||name.startsWith('apron')
  fn(o,m)
  // Bake patina, tarnish, dust, and broad ambient occlusion once in model
  // coordinates. Only the very fine grain is sampled from a shared map.
  for(const g of m===o?[o]:[o,m]){
   const metal=g===m&&med,dust=name==='foot'||name==='shin',hem=name.startsWith('apron')
   for(let i=0;i<g.p.length;i+=3){
    const x=g.p[i],y=g.p[i+1],z=g.p[i+2]
    const straw=g===o&&o.strawStart!==undefined&&i/3>=o.strawStart&&i/3<o.strawEnd
    const face=name==='head'&&!metal&&!straw
    const grain=sin(193*x+89*z+203*y)*cos(279*y-613*x+341*z)
    const stain=cos(x*35+z*32+y*18)*sin(y*71+z*21)
    let brightness=(metal?.96:.92)+(face?.061:.17)*grain+(face?.078:.16)*stain
    // Brow shade, warm cheekbone and cool beard shadow are painted in
    // head space. Do not put the cloth or metal pattern on the skin.
    if(face&&z>.035){
     const cheek=max(0,1-abs(y-.088)*40)*max(0,1-abs(abs(x)-.051)*36)
     brightness*=1.06+.14*cheek-.20*max(0,min(1,(y-.115)*35))
     g.c[i]*=1+.21*cheek
     if(y<.06&&!peasant)g.c[i]*=.83
    }
    if(textile&&(name==='body'||name==='thigh')){
     const occlusion=name==='thigh'?min(1,max(0,(y+.31)*7)):min(1,max(0,(y-.33)*9))
     brightness*=1-.27*occlusion
    }
    const soil=(dust?.047:hem?.033*max(0,-y*9-1):0)*(.69+.30*stain+.26*grain)
    // Burnished plate ridges against darker lacquer, with a cloth shadow
    // underneath the shoulder cap and the waist cord.
    if(metal&&(hem||name==='body'||name.startsWith('upper'))){
     const edge=hem?max(0,min(1,(-y-.132)*12)):0
     brightness*=.82+.16*cos(13*x+17*z)+.14*edge+.087*sin(y*89+9*z)
    }
    const wear=metal?max(0,grain-.58)*.21:0
    g.c[i]=g.c[i]*brightness+soil+wear
    g.c[i+1]=g.c[i+1]*brightness+soil*.58+wear*.69
    g.c[i+2]=g.c[i+2]*brightness+soil*.27+wear*.4
   }
  }
  if(med){
   const matte=o.p.length/3
   for(let i of m.i)o.i.push(i+matte)
   o.p.push(...m.p);o.c.push(...m.c)
   const geometry=o.bake()
   const polish=new Uint8Array(o.p.length/3)
   if(textile)polish.fill(11,0,matte)
   if(o.strawStart!==undefined)polish.fill(11,o.strawStart,o.strawEnd)
   for(let i=matte;i<polish.length;i++){
    // Warm inlaid metal reflects more strongly than black lacquer.
    const mask=command&&name==='head'&&o.p[3*i+1]<.105&&o.p[3*i+2]>.06
    polish[i]=mask?215:o.c[3*i]>.19&&o.c[3*i+1]>.074?222:command?117:96
   }
   geometry.setAttribute('polish',new T.Uint8BufferAttribute(polish,1,true))
   library[name]=geometry
   return
  }
  const geometry=o.bake()
  // Use skin on the neck rings of the simplified crowd as well.
  if(simpleFarmerStraps&&name==='body'){
   const c=geometry.attributes.color.array,delta=farmerNeckDelta(c,team)
   for(let k=4*7*3;k<6*7*3;k++)c[k]+=delta[k]
  }
  if(o.preparedNormals)geometry.setAttribute('normal',new T.Float32BufferAttribute(o.preparedNormals,3))
  library[name]=bindings&&name==='body'?
   distantFarmerWaistKnot(distantPeasantCollar(geometry,team)):geometry
 }
 const folds=(p,a,j,k)=>{
  const crease=sin(a*5-.63*j+.25*sin(a*3))
  const sway=.0041*crease+.0053*sin(a*4-j*.87)-.0037*max(0,cos(a*8+.3*j))**4
  p[0]+=sway*sin(a);p[2]+=sway*cos(a)
  return [...p,.84+.27*crease+.096*cos(a*2-j*.52)]
 }
 // Silhouettes used for the distant ranks. The same rig and hand placement
 // remain active, but stacked plates are represented by darkened lower edges.
 if(!med){
  piece('body',o=>{
   if(armour){
    // D1's four lamellae have a .293m span and curved lower lips.
    // Reuse the low hull's silhouette; cut the broad rows into that hull.
    const sections=[[-.032,.166,.132,.31],[.105,.18,.145,.65],[.35,.215,.166,1.08],[.465,.218,.12,1],[.525,.073,.073,.48],[.605,.067,.066,.56]]
    const gap=.293/4,rows=[]
    rows.push({y:-.032,col:laq,b:.31},{y:.083,col:laq,b:.65})
    for(let j=0;j<4;j++){
     const y=.115+gap*j-.023,bodyCol=j%2?laq:team?0x26272a:0x752821
     // An inset seam; one original-hull-shaped upper ring and a bright
     // lower lip give each broad lacquered plate its own dark edge.
     rows.push({y,col:team?0x252a30:0x50251b,b:.62,curve:true,inset:.0045})
     rows.push({y:y+.012,col:bodyCol,b:1.22,curve:true})
    }
    rows.push({y:.404,col:laq,b:.91,curve:true},{y:.465,col:laq,b:1},{y:.525,col:laq,b:.48},{y:.605,col:laq,b:.56})
    const start=o.p.length/3
    for(let j=0;j<rows.length;j++)for(let k=0;k<7;k++){
     const a=-PI+tau*k/7,angle=cos(a)
     const y=rows[j].y+(rows[j].curve?.023*(1-angle*angle):0)
     const upper=sections.findIndex(v=>v[0]>=y),from=sections[max(0,upper-1)],to=sections[upper],u=from===to?0:(y-from[0])/(to[0]-from[0])
     const inset=(rows[j].inset??0)*max(0,(angle*angle-.30)/.70),w=mix(from[1],to[1],u)-inset,d=mix(from[2],to[2],u)-inset
     o.vertex(w*sin(a),y,d*cos(a),rows[j].col,rows[j].b)
     if(j){const h=start+7*j+k,l=start+7*j+(k+1)%7;o.i.push(h-7,l-7,h,l-7,l,h)}
    }
   }else{
    o.loft(peasant?cloth:laq,7,[[-.032,.166,.132,0,0,.31],[.105,.18,.145,0,0,.65],[.35,.215,.166,0,0,1.08],[.465,.218,.12],[.525,.073,.073,0,0,.48],[.605,.067,.066,0,0,.56]])
   }
   o.loft(peasant?hemp:rim,7,[[.065,.184,.15,0,0,.48],[.103,.19,.153]])
   if(!armour&&!peasant)o.loft(iron,7,[[.334,.228,.171,0,0,.32],[.358,.227,.17,0,0,1.2]])
   if(simpleFarmerStraps){
    for(let s of sides)o.line(hemp,.024,[[s*.10,.51,-.065],[s*.085,.49,.123],[-s*.065,.32,.159+(s===1?.003:0)]],3)
    // The original D1 waist wrap's loose end, in its authored three
    // section locations. Flat taper for a distant cloth strip.
    const tail=[[.071,.114,.161,.014],[.081,.07,.158,.014],[.109,-.106,.175,.009]]
    const base=o.p.length/3
    for(let j=0;j<tail.length;j++){
     const [x,y,z,w]=tail[j]
     o.vertex(x-w,y,z,hemp,.77);o.vertex(x+w,y,z,hemp,1.0)
     if(j){const a=base+j*2,b=a+1;o.i.push(a-2,a,a-1,a-1,a,b)}
    }
   }else for(let s of sides)o.line(peasant?hide:braid,.019,[[s*.126,.49,-.084],[s*.147,.509,.054],[s*.105,.32,.157]],3)
  })
  piece('head',o=>{
   o.loft(skin,6,[[.001,.033,.049,.04,0,.46],[.075,.091,.106,.008],[.126,.092,.105,0,0,.5],[.188,.084,.101,0,0,.25]])
   const domeStart=o.p.length/3
   o.loft(peasant?hemp:iron,8,peasant?[[.134,.174,.215,0,0,.5],[.145,.2,.227],[.269,.017,.022]]:[[.137,.139,.188,0,0,.4],[.152,.144,.182],[.18,.13,.146],[.259,.095,.101],[.297,.017,.017]])
   if(!peasant&&!chief&&!armour){
    // Original D1 lacquered brow visor. Represent its forward edge in
    // the existing two bottom dome rings; keep the side/rear dome intact.
    const visor=new T.Color(laq)
    for(let row=0;row<2;row++)for(let k of [3,4,5]){
     const i=(domeStart+row*8+k)*3,a=-PI+tau*k/8
     o.p[i+2]=(row===0?.205:.208)*cos(a)+.006
     const b=row===0?.65:.96
     o.c[i]=visor.r*b;o.c[i+1]=visor.g*b;o.c[i+2]=visor.b*b
    }
   }
   if(armour){
    // D1's ornamental three neck-guard rows, sampled along the low
    // silhouette; keep the original head, face and dome.
    const rows=[[.005,laq,.45],[.014,rim,.95],[.025,laq,.85],
     [.055,iron,.55],[.064,braid,1.05],[.074,laq,.85],
     [.11,iron,.55],[.119,braid,1.05],[.129,iron,.85],
     [.169,iron,.66]]
    const base=o.p.length/3
    for(let j=0;j<rows.length;j++)for(let k=0;k<=6;k++){
     // Retain all three exact D0 section rings and interpolate between
     // them; the ornament changes the colour, not the supporting contour.
     const [y,col,b]=rows[j],a=mix(.91,tau-.91,k/6),u=max(0,(y-.025)/.144),v=min(1,(y-.005)/.02)
     o.vertex(mix(.16,.134,u)*sin(a),y,mix(-.01,-.012,u)+mix(mix(.166,.172,v),.14,u)*cos(a),col,b)
     if(j&&k<6){const h=base+j*7+k,l=h+1;o.i.push(h-7,l-7,h,l-7,l,h)}
    }
   }else o.loft(peasant?hair:laq,6,[[.005,peasant?.083:.16,peasant?.095:.166,-.01,0,.35],[.025,peasant?.086:.16,peasant?.1:.172,-.01],[.169,peasant?.099:.134,peasant?.107:.14,-.012,0,.48]],.91,tau-.91)
   for(let s of sides){
    o.line(hair,.006,[[.011*s,.114,.109],[.061*s,.12,.092]],3)
    if(armour){
     // Exact decorative crest polygon of the existing ordinary D1 helmet.
     const pts=team?[[0,.167,.174],[.082*s,.194,.16],[.214*s,.298,.067],[.136*s,.211,.138],[.043*s,.165,.182]]:
       [[0,.167,.174],[.068*s,.206,.16],[.156*s,.346,.077],[.138*s,.234,.142],[.043*s,.165,.182]]
     if(s===1)pts.reverse()
     crestRidge(o,pts,s)
    }else if(!peasant){
     if(chief)o.line(rim,.022,[[0,.157,.186],[s*.087,.195,.148],[s*.139,.297,.091,.05]],3)
     else{
      // The simple group crest keeps twelve triangles on each side of
      // the original line, using four boundary points of the existing D1.
      const pts=team?[[.082*s,.194,.16],[.214*s,.298,.067],[.136*s,.211,.138],[0,.167,.174]]:
       [[.068*s,.206,.16],[.156*s,.346,.077],[.138*s,.234,.142],[0,.167,.174]]
      // Fan starts at the inner corner; keep it fixed when reversing the loop.
      if(s===1)pts.splice(1,3,...pts.slice(1).reverse())
      o.plate(gold,pts,.009)
     }
    }
   }
  })
  piece('skirt',o=>o.loft(trousers,6,[[-.197,.243,.195,0,0,.52],[.071,.169,.138]]))
  for(let s of sides){
   if(!peasant)piece('apron'+s,o=>{
    for(let a of [-1,1]){
     let m=s*1.57+a*.77
     if(armour){
      // Read the three decorative rows of the existing D1 waist panels
      // on the unchanged low silhouette and its original broad panels.
      const shade=team?0x24272b:0x782119
      const rows=[[-.201,rim,.87],[-.189,shade,.74],
       [-.131,shade,.82],[-.119,iron,.85],[-.099,laq,.94],
       [-.045,laq,.82],[-.033,iron,.85],[-.013,shade,.9],[.061,laq,.53]]
      const base=o.p.length/3
      for(let j=0;j<rows.length;j++)for(let k=0;k<=3;k++){
       const [y,col,b]=rows[j],q=max(0,(y+.189)/.25),v=min(1,(y+.201)/.012),t=mix(m-.723,m+.723,k/3)
       const w=mix(mix(.294,.295,v),.201,q),d=mix(mix(.235,.238,v),.147,q)
       o.vertex(-s*.116+w*sin(t),y,d*cos(t),col,b)
       if(j&&k<3){const h=base+j*4+k,l=h+1;o.i.push(h-4,l-4,h,l-4,l,h)}
      }
     }else o.loft(laq,3,[[-.201,.294,.235,0,-s*.116,.48],[-.189,.295,.238,0,-s*.116],[.061,.201,.147,0,-s*.116,.53]],m-.723,m+.723)
    }
   })
   piece('upper'+s,o=>{
    if(armour){
     // Five actual oblique cross-sections of the public medium shoulder. Each
     // ring is the maximum-area five-vertex polygon through its convex hull.
     // Store source positions, not an independently guessed sleeve outline.
     const rows=SODE_SECTIONS[s]
     let last=0
     for(let row=0;row<4;row++){
      const start=o.p.length/3
      for(let t=0;t<2;t++)for(let k=0;k<5;k++){
       const [x,y,z]=rows[row+t][k],outer=x*s>-.015
       const col=!outer||row===0?(team?0x2e343e:0x403933):row===2?rim:laq
       o.vertex(x,y,z,col,row===2?(t?.95:.62):t?.91:.74)
      }
      for(let k=0;k<5;k++){
       const m=(k+1)%5,A=start+k,B=start+m,C=start+5+k,D=start+5+m
       o.i.push(A,B,C,B,D,C)
      }
      last=start+5
     }
     for(let k=1;k<4;k++)o.i.push(last,last+k,last+k+1)
     // D1's outer plates were sampled without the original low-LOD
     // under-sleeve. Keep the original inward cloth support:
     // a guard can flare out, but its lining must still meet the torso.
     const under=new Surface()
     under.loft(team?0x2e343e:0x403933,5,[[-.32,.06,.061,0,0,.43],[-.229,.099,.107],[-.051,.124,.123,0,s*.012],[.053,.096,.088],[.074,.006,.006]])
     const remap=new Map()
     for(let f=0;f<under.i.length;f+=3){
      const face=under.i.slice(f,f+3),inward=face.reduce((sum,j)=>sum+s*under.p[3*j],0)
      if(inward>0&&!face.some(j=>s*under.p[3*j]<-.01))continue
      for(let j of face){
       if(!remap.has(j)){
        remap.set(j,o.p.length/3);o.p.push(...under.p.slice(3*j,3*j+3));o.c.push(...under.c.slice(3*j,3*j+3))
       }
       o.i.push(remap.get(j))
      }
     }
    }else{
     o.loft(peasant?cloth:laq,5,[[-.32,.06,.061,0,0,.43],[-.229,.099,.107],[-.051,.124,.123,0,s*.012],[.053,.096,.088],[.074,.006,.006]])
     if(!peasant&&!chief){
      // Distinguish the existing B's dark inner padded sleeve from the
      // outer lacquer. Use the same source pigment family as the already
      // authored individual A shoulder, without a new material or face.
      const lining=new T.Color(team?0x2e343e:0x403933)
      for(let row=0;row<5;row++)for(let k=0;k<5;k++){
       const i=(row*5+k)*3
       if(row===0||o.p[i]*s<=-.015){
        const b=row===0?.43:row===4?.60:1
        o.c[i]=lining.r*b;o.c[i+1]=lining.g*b;o.c[i+2]=lining.b*b
       }
      }
      // The existing B shoulder is a sequence of flat outer plate faces.
      // Facet only the outer D0 sleeve wall while retaining the original
      // maximum side width, rim, inward cloth contact and end sections.
      for(let row of [1,2,3]){
       let outer=[]
       for(let k=0;k<5;k++){const i=(row*5+k)*3;if(o.p[i]*s>.025)outer.push(i)}
       const edge=Math.max(...outer.map(i=>o.p[i]*s))
       for(let i of outer)o.p[i]=edge*s
      }
     }
     if(bindings){
      // The existing D1 folded-back hemp cuff, sampled at low detail.
      // Its original sleeve support and the joint overlap stay in place.
      o.loft(hemp,5,[[-.312,.086,.093],[-.284,.095,.098],[-.272,.098,.099,0,0,.73],[-.249,.097,.094]],-PI,PI,folds)
      o.line(0x855d3d,.007,[[.091*s,-.24,.018],[.098*s,-.268,.012],[.101*s,-.258,.053],[.086*s,-.232,.075,.35]],3)
     }else if(!peasant)o.loft(rim,3,[[-.24,.1,.116],[-.216,.112,.12]],s*1.57-1.3,s*1.57+1.3)
   }
   })
   piece('fore'+s,o=>{
    const profile=[[-.294,.039,.038,.73],[-.091,.069,.072,1],[.012,.055,.056,.6]]
    if(!armour){o.loft(peasant?skin:iron,5,profile.map(([y,w,d,b])=>[y,w,d,0,0,b]));return}
    // D1 has two cloth bindings around the iron forearm at -.23 and -.125.
    // Widen each to 26mm for the low LOD, on the existing sleeve shape.
    const levels=[-.294,-.236,-.210,-.131,-.105,-.091,.012]
    const rows=levels.map(y=>{
     const i=y<=-.091?0:1,[ay,aw,ad,ab]=profile[i],[by,bw,bd,bb]=profile[i+1],u=(y-ay)/(by-ay)
     return [y,mix(aw,bw,u),mix(ad,bd,u),0,0,mix(ab,bb,u)]
    })
    // Compute one continuous hull normal field, then give adjacent strips
    // distinct pigments at shared positions. Shared edges never separate.
    const hull=new Surface();hull.loft(iron,5,rows)
    const temp=hull.bake(),pos=temp.attributes.position.array,norm=temp.attributes.normal.array
    const normals=new Map()
    for(let j=0;j<pos.length;j+=3)normals.set(Array.from(pos.slice(j,j+3)).join('/'),Array.from(norm.slice(j,j+3)))
    temp.dispose()
    const sections=[[iron,0,1],[team?0xb79563:0xbc7445,1,2],[iron,2,3],[braid,3,4],[iron,4,6]]
    for(const [color,lo,hi] of sections)o.loft(color,5,rows.slice(lo,hi+1))
    o.preparedNormals=[]
    for(let j=0;j<o.p.length;j+=3)o.preparedNormals.push(...normals.get(o.p.slice(j,j+3).map(Math.fround).join('/')))
   })
   piece('palm'+s,o=>o.oval(peasant?skin:hide,0,0,0,.056,.062,.053,4,2))
  }
  piece('thigh',o=>{
   o.loft(trousers,5,[[-.409,.069,.069,0,0,.41],[-.31,.114,.119],[-.216,.122,.112],[.02,.098,.106,0,0,.51]])
   if(armour){
    // Two decorative frontal rows and the lower cloth edge from D1,
    // sampled with the low polygon count while preserving the original
    // cloth support, hip and knee overlap.
    for(let j=0;j<2;j++)o.loft(laq,4,[[-.31+j*.063,.119,.146],[-.255+j*.063,.12,.136]],-1.25,1.25)
    o.loft(iron,5,[[-.407,.083,.091,.012],[-.38,.102,.11,.012],[-.365,.107,.11,.009]])
   }
  })
  piece('shin',o=>{
   const profile=[[-.433,.044,.054,0,.58],[-.13,.074,.081,-.008,1],[.025,.08,.078,0,.67]]
   if(armour){
    // Keep the existing low shin silhouette behind the decorative D1
    // front plate and its two cloth bindings. The upper edge is limited
    // to the original low shin's top height.
    o.loft(iron,5,profile.map(([y,w,d,z,b])=>[y,w,d,z,0,b]))
    o.loft(laq,5,[[-.359,.061,.071],[-.11,.082,.086],[.018,.088,.09],[.025,.064,.059]],-1.67,1.67)
    o.line(rim,.005,[[0,-.36,.071],[0,-.107,.087],[0,.02,.094]],3)
    for(let i=0;i<2;i++){
     const y=-.359+i*.248,r=.068+.024*i
     o.loft(braid,5,[[y,r,r],[y+.018,r,r]])
    }
    return
   }
   if(!bindings){
    o.loft(peasant?0x9d8462:iron,5,profile.map(([y,w,d,z,b])=>[y,w,d,z,0,b]))
    // Simple musha: use the existing front lacquer tone of D1 only on
    // the two front-facing profile vertices, without adding any geometry.
    if(!peasant&&!chief){
     const front=new T.Color(laq)
     for(let row=0;row<profile.length;row++)for(const k of [2,3]){
      const i=(row*5+k)*3,shade=profile[row][4]
      o.c[i]=front.r*shade;o.c[i+1]=front.g*shade;o.c[i+2]=front.b*shade
     }
    }
    return
   }
   // D1's four hemp leg bindings at its authored heights. Keep the low
   // silhouette and integrate broad shaded wraps into one cloth surface.
   const rows=[{y:-.433,c:0x9d8462,b:.58}]
   for(let j=0;j<4;j++){
    const y=-.359+j*.248/3
    rows.push({y:y-.004,c:0x775f43,b:.82},{y:y+.017,c:hemp,b:1.03,r:.004})
   }
   rows.push({y:.025,c:0x9d8462,b:.67})
   const start=o.p.length/3
   for(let j=0;j<rows.length;j++){
    const row=rows[j],i=row.y<=-.13?0:1,[ay,aw,ad,az]=profile[i],[by,bw,bd,bz]=profile[i+1],u=(row.y-ay)/(by-ay),w=mix(aw,bw,u)+(row.r??0),d=mix(ad,bd,u)+(row.r??0),z=mix(az,bz,u)
    for(let k=0;k<5;k++){
     const a=-PI+tau*k/5;o.vertex(w*sin(a),row.y,z+d*cos(a),row.c,row.b)
     if(j){const h=start+j*5+k,l=start+j*5+(k+1)%5;o.i.push(h-5,l-5,h,l-5,l,h)}
    }
   }
  })
  piece('foot',o=>o.loft(0x34291f,5,[[-.071,.058,.134,.05,0,.42],[-.024,.069,.137,.052],[.057,.043,.064]]))
  piece('katana',o=>{
   o.line(hide,.021,[[0,-.215,0],[0,.06,0]],3)
   o.loft(rim,5,[[.056,.042,.045],[.064,.042,.045]])
   o.loft(0xd1dae0,4,[[.061,.008,.02],[.816,.006,.016,-.011],[.87,.001,.001,-.031]])
  })
  piece('spear',o=>{
   o.line(0x674527,.023,[[0,-1.124,0],[0,1.44,0]],4)
   o.loft(0xd9e1dd,4,[[1.43,.029,.025],[1.758,.001,.001]])
  })
  piece('bow',o=>o.line(0x644323,.019,[[0,-.82,-.19],[0,-.33,.012],[0,.39,.014],[0,1.14,-.235]],3))
  piece('arrow',o=>o.line(0xccaf83,.006,[[0,0,0],[0,-.837,0]],3))
  piece('string',o=>o.line(hemp,.002,[[0,0,0],[0,-1,0]],3))
  return library
 }
 piece('body',(o,m)=>{
  if(command){
   // Hidden cloth continues only to the chest rim, keeping a shaped collar.
   o.loft(cloth,12,[[.302,.198,.12],[.439,.235,.132],[.502,.179,.104],[.53,.079,.073]],-PI,PI,folds)
  }else if(!peasant){
   // The inner shirt is visible only between the collar and the top lame.
   o.loft(cloth,n,[[.308,.196,.123],[.411,.235,.136],[.491,.194,.109],[.526,.079,.073]],-PI,PI,folds)
  }else o.loft(cloth,n,[[-.06,.17,.13],[.048,.183,.134],[.147,.151,.118],[.32,.201,.143,.005],[.431,.24,.133],[.491,.194,.109],[.526,.079,.073]],-PI,PI,folds)
  o.loft(skin,8,[[.445,.069,.07,.008],[.626,.069,.07,.008]])
  // Crossed kimono neck and folded collar.
  for(const s of sides){
   o.line(peasant?hemp:0x24242a,.023,[[.077*s,.53,-.07],[.089*s,.531,.053],[.064*s,.483,.112],[-.061*s,.332,.144]],med?6:3)
   if(med)o.line(peasant?0x564230:0xb3a787,.006,[[.071*s,.532,.054],[.043*s,.483,.128],[-.072*s,.33,.152]])
  }
  if(peasant){
   for(let s of sides)o.line(hide,.022,[[s*.151,.514,-.011],[s*.126,.446,.12],[-s*.09,.155,.112],[-s*.15,.129,0],[-s*.084,.172,-.115],[s*.101,.448,-.136],[s*.151,.514,-.011]])
   o.loft(0x9d7649,n,[[.063,.185,.148],[.146,.185,.148]])
   for(let j=0;j<3;j++){
    const y=.068+j*.024
    o.loft(j===1?0x765634:hemp,n,[[y,.183,.146],[y+.008,.19,.152],[y+.022,.181,.148]],-PI,PI,
     ([x,h,z],a)=>[x,h+.012*sin(a+.56*j)+.005*sin(6*a+j),z,1+.19*cos(16*a+j)])
   }
   o.loft(0x6a4d34,10,[[.298,.013,.005,.159],[.329,.026,.01,.156],[.353,.011,.005,.158]])
   for(const s of sides)o.braid(0xc79957,.008,[[s*.016,.301,.163],[-s*.019,.337,.167]])
   o.line(hemp,.016,[[.04,.11,.149],[.071,.114,.161],[.081,.07,.158],[.109,-.106,.175,.55]])
   return
  }
  // The rear fastening is visible to the player during the charge.
  // Two broad bound straps meet at the agemaki knot on the back plate.
  if(!command){
   const silk=team?0xb2a17d:0xd38d4c
   for(const s of sides){
    const tie=[[s*.133,.496,-.087],[s*.126,.412,-.142],[s*.083,.355,-.17],[s*.022,.318,-.18]]
    o.braid(black,.027,tie)
    o.braid(hide,.019,tie.map(([x,y,z])=>[x,y,z-.003]))
    o.braid(silk,.008,[[0,.32,-.188],[s*.071,.33,-.182],[s*.054,.286,-.184],[0,.315,-.19],[s*.032,.24,-.179],[s*.047,.18,-.166]])
    o.braid(braid,.015,[[s*.047,.19,-.17],[s*.054,.128,-.161]])
   }
   m.oval(rim,0,.318,-.19,.025,.023,.012,7,3)
  }
  if(!command&&rich){
   const gorget=([x,y,z],a)=>[x,y+.023*(1-cos(a)),z]
   for(let k=0;k<2;k++){
    const y=.441+.037*k,w=.121-.015*k,d=.142-.02*k
    m.loft(iron,10,[[y,w,d,0,0,.55],[y+.007,w+.005,d+.009],[y+.048,w-.012,d-.022,0,0,.49]],-1.36,1.36,gorget)
    m.loft(k===0?brass:braid,10,[[y+.004,w+.007,d+.01],[y+.011,w+.007,d+.01]],-1.36,1.36,gorget)
   }
  }
  if(command){
   // Three overlapping yodarekake lames splay out over the collar.
   for(let j=0;j<3;j++){
    let y=.484-j*.036,w=.086+.026*j,d=.108+.022*j
    m.loft(j===2?0x572421:0x28252b,10,[[y,w,d,0,0,.4],[y+.008,w+.008,d+.008],[y+.054,w-.014,d-.023,0,0,.62]],-1.48,1.48,([x,h,z],a)=>[x,h+.025*(1-cos(a)),z])
    m.loft(j===2?brass:0xa23522,10,[[y+.005,w+.008,d+.008],[y+.011,w+.008,d+.009]],-1.48,1.48,([x,h,z],a)=>[x,h+.025*(1-cos(a)),z])
   }
   for(let s of sides)for(let f of [.49,.87]){
    o.line(braid,.0045,[[s*.084*sin(f),.534,.098*cos(f)],[s*.12*sin(f),.462,.141*cos(f)],[s*.149*sin(f),.428,.164*cos(f)]],3)
   }
  }
  // Curved overlapping lamellae with raised lower edges, odoshi and studs.
  const layers=command?6:rich?7:4,gap=.293/layers
  for(let j=0;j<layers;j++){
   const y=.115+gap*j,w=.19+.036*sin(j/layers*PI*.61),d=.145+.026*sin(j/layers*PI*.6)
   const curve=([x,h,z],a,k)=>[x,h-.023*cos(a)*cos(a),z, [.39,1.28,.95,.6][k]]
   m.loft(j%2?laq:(team||chief?0x26272a:0x752821),n,[[y,w-.01,d-.01,0,0,.36],[y+.004,w+.004,d+.006],[y+.012,w,d],[y+gap+.015,w-.002,d-.003,0,0,.62]],-PI,PI,curve)
   if(med)m.loft(j%3===0?rim:iron,n,[[y+.001,w+.004,d+.005],[y+.006,w+.005,d+.007]],-PI,PI,curve)
   // Paired cords weave through the punched lip of each row.
   for(let side of sides)for(const u of command?[.44,.59,.98,1.13]:rich?[.38,.51,.82,.95,1.25,1.38]:[.5,1.08]){
    const a=side*u,x=(w+.006)*sin(a),z=(d+.009)*cos(a),h=y-.022*cos(a)**2
    const off=(j%2?1:-1)*side*.008
    if(command||!rich){
     // Two crossing strands bridge the seam. A dark lip prevents the gold
     // eyelet from blending into the gilt plate edge.
     const c=side*.011,v=-side*.007*sin(u)
     o.braid(j===1?0xc49c60:braid,.0068,[[x-c,h+.004,z-v],[x,h+gap*.5,z+.005],[x+c,h+gap,z+v]])
     o.braid(j===1?0xf3c98e:team?0x394360:0x802216,.006,[[x+c,h+.004,z+v],[x,h+gap*.52,z],[x-c,h+gap,z-v]])
     if(command&&(j===0||j===5))m.oval(brass,x,h+.006,z,.006,.005,.005,4,2)
     continue
    }
    const silk=j===5||j===1?0xd2af78:team?0x687890:0xb13b23
    o.braid(silk,.0068,[[x,h+.004,z],[x+off,h+gap*.57,z+.002],[x-.003,h+gap+.003,z]])
    if(rich){
     o.braid(u<.7?0xb6804d:0x49312a,.0045,[[x+off,h+.006,z],[x-off*.32,h+gap*.63,z+.004],[x+off*.5,h+gap+.002,z]])
     if(u<1.15)m.line(brass,.004,[[x,h+.009,z-.004],[x,h+.009,z+.004]],4)
    }
   }
  }
  for(let s of sides){
   o.line(black,.032,[[s*.155,.36,.106],[s*.145,.481,.079],[s*.139,.517,.015],[s*.139,.488,-.079],[s*.15,.342,-.12]],med?7:4)
   if(med)m.line(rim,.008,[[s*.122,.366,.14],[s*.123,.483,.103],[s*.131,.536,.019],[s*.127,.5,-.097]])
   if(rich){
    m.oval(gold,.137*s,.398,.141,.019,.019,.013,6,3)
    o.line(braid,.009,[[.137*s,.393,.151],[.125*s,.355,.158],[.14*s,.32,.149]])
    o.line(braid,.009,[[.137*s,.393,.151],[.152*s,.354,.145],[.166*s,.346,.131]])
   }
  }
  // Empty lacquered saya through the left sash. A dark recessed mouth
  // makes it clear that this is not a second weapon after disarmament.
  if(chief){
   const path=[[.232,.135,.217],[.232,.084,.028],[.245,.013,-.246],[.264,-.076,-.585]]
   o.line(0x211d1c,.024,path,10)
   m.line(brass,.0255,[[.232,.135,.217],[.232,.132,.204]],10)
   o.line(black,.0192,[[.232,.136,.217],[.232,.13,.199,.01]],10)
   m.line(iron,.024,[[.262,-.071,-.56],[.264,-.076,-.585],[.265,-.078,-.592,.08]],9)
   for(let k=0;k<6;k++){
    const z=.054+.009*k
    o.line(k===1||k===4?rim:hide,.026,[[.232,.078+z*.27,z],[.232,.08+z*.27,z+.008]],9)
   }
   o.line(hide,.008,[[.205,.115,.04],[.242,.106,.095],[.258,.065,.114],[.248,.024,.117],[.253,-.045,.113,.25]])
  }
  o.loft(black,n,[[.052,.202,.165],[.135,.202,.165]])
  if(command){
   // A broad woven sash wraps the waist, secured by a flattened knot.
   o.loft(0x66231e,n,[[.059,.208,.169,0,0,.44],[.067,.214,.174],[.086,.213,.175,0,0,.56],[.117,.211,.17]])
   for(let s of sides){
    o.line(0xb33e28,.009,[[s*.126,.109,.144],[s*.061,.106,.174],[s*.008,.087,.19],[s*.046,.063,.177],[s*.127,.074,.144]],4)
    o.line(0x933625,.014,[[s*.018,.087,.189],[s*.031,.05,.191],[s*.071,-.035,.204,.54]],4)
    m.line(brass,.009,[[s*.069,-.029,.202],[s*.073,-.041,.206]],4)
   }
  }
  if(!command)m.loft(rim,n,bodyProfile(.069,.099,.21,.168))
  if(rich&&!command){
   // Cross the woven tie above the skirt, with bound ends at the left hip.
   for(const s of sides){
    const points=[]
    for(let j=0;j<=16;j++){
     const a=-PI+tau*j/16
     points.push([.217*sin(a),.091+s*.012*cos(2*a),.18*cos(a)])
    }
    o.line(s===1?0x743928:0x482a22,.009,points,5)
    o.line(braid,.009,[[.131,.096,.145],[.163,.122,.147],[.168,.079,.153],[.146,.089,.148],[.152+.025*s,.024,.17],[.17+.028*s,-.021,.184,.55]],5)
   }
   // Scuffed lacquer at the edge of the cuirass, attached to the same plates.
   for(let j=0;j<19;j++){
    const a=1.49*sin(35.6*j),k=(j*5+2)%layers
    const w=.195+.036*sin(k/layers*PI*.61),d=.154+.026*sin(k/layers*PI*.6)
    const h=.121+gap*k-.023*cos(a)**2
    o.line(j%3?0x68412e:0xc1976e,.0028,[[w*sin(a),h,d*cos(a)],[w*sin(a+.041),h+.002,d*cos(a+.041),.17]],3)
   }
  }
  if(med){
   o.oval(hide,0,.084,.164,.048,.035,.019,6,3)
   m.oval(rim,0,.293,.174,.057,.058,.012,rich?12:6,rich?3:2)
   m.oval(black,0,.293,.18,.049,.05,.012,rich?12:6,rich?3:2)
   for(let j=0;j<3;j++)m.oval(gold,.025*sin(j*tau/3),.293+.025*cos(j*tau/3),.19,.016,.016,.005,rich?7:4,rich?3:2)
   if(rich)for(let s of sides){
    o.line(hide,.011,[[0,.085,.188],[s*.047,.106,.171],[s*.067,.087,.171],[s*.038,.077,.174],[0,.085,.188]],5)
    o.line(0x522d1d,.0085,[[s*.017,.086,.183],[s*.035,.023,.191],[s*.048,-.035,.201,.72]],4)
    m.line(brass,.004,[[s*.005,.412,.153],[s*.061,.42,.148],[s*.112,.445,.118]],4)
    for(let i=0;i<4;i++){
     const y=.41-i*.023
     m.line(iron,.004,[[s*.127,y,.135],[s*.154,y,.117]],4)
    }
   }
   for(const s of sides)o.line(0x21181a,.015,[[.16*s,.125,-.08],[.182*s,.232,-.091],[.128*s,.444,-.12]])
  }
 })
 piece('skirt',(o,m)=>{
  o.loft(trousers,n,[[-.205,.237,.21],[-.108,.228,.19],[.061,.171,.13]],-PI,PI,folds)
  })
 if(!peasant)for(let side of sides)piece('apron'+side,(o,m)=>{
  let panels=8,rows=command?4:rich?5:3
  for(let j=side===1?0:panels/2;j<(side===1?panels/2:panels);j++){
   let a=(j+.5)*tau/panels,d=tau/panels*.472
   // Stiff backing on the inside of each articulated hip guard.
   o.loft(0x392222,rich?3:2,[[.067,.181,.135],[-.205,.269,.215],[-.211,.3,.244]],a-d,a+d)
   for(let l=0;l<rows;l++){
    let h=.275/rows,y=.062-h*(l+1),w=.214-y*.35,z=.174-y*.275
    m.loft(l%2?laq:(team||chief?0x24272b:0x782119),command?3:rich?4:2,[[y,w-.013,z-.012,0,0,.34],[y+.004,w+.014,z+.013],[y+h+.016,w-h*.35,z-h*.275,0,0,.42]],a-d,a+d)
    if(rich&&!command){
     // Two visible rows of odoshi tied through the edges of each plate.
     for(let k=-2;k<=2;k++){
      const u=a+d*k*.417,side=k%2?1:-1
      const x=(w+.017)*sin(u),front=(z+.016)*cos(u)
      o.braid(l===rows-1?0xe4bc77:side>0?braid:team?0x596a81:0x872a1d,.0068,
       [[x,y+.006,front],[x+.007*side*cos(u)-.005*sin(u),y+.033,front-.007*side*sin(u)-.005*cos(u)]])
     }
    }
    if(med)m.loft(l===rows-1?rim:iron,command?3:rich?4:2,[[y+.001,w+.013,z+.012],[y+.008,w+.015,z+.014]],a-d,a+d)
   }
   if(!rich){
    // A narrow run of lacing survives at the middle distance.
    const cord=[]
    for(let k=0;k<=rows;k++){
     const y=.061-.273*k/rows,t=a+.033*(k%2?1:-1)
     cord.push([(.232-.35*y)*sin(t),y,(.193-.275*y)*cos(t)])
    }
    o.braid(braid,.008,cord)
   }else for(let s of sides){
    let A=a+s*d*.58
    if(command&&cos(A)>.05){
     for(let k=0;k<2;k++){
      let lace=[]
      for(let i=0;i<=4;i++){
       const h=.06-.068*i,u=A+.026*(k?1:-1)*(i%2?1:-1)
       lace.push([(.232-h*.35)*sin(u),h,(.193-h*.275)*cos(u)])
      }
      o.braid(k?0xc89d5d:braid,.0058,lace)
     }
     continue
    }
    const path=offset=>Array.from({length:rows+1},(_,i)=>{
     const y=.061-.273*i/rows,t=A+offset*(i%2?1:-1)
     return [(.233-.35*y)*sin(t),y,(.191-.275*y)*cos(t)]
    })
    o.braid(team?0x60768e:0xb33d22,.008,path(-.032))
    o.braid(s===-1?0xc39960:team?0xaab4b2:0x613224,.006,path(.032))
   }
  }
  for(const group of new Set([o,m]))for(let j=0;j<group.p.length;j+=3)group.p[j]-=side*.116
 })
 piece('head',(o,m)=>{
  // Jaw, mouth plane, zygoma, recessed eyes, forehead and crown. Each
  // facial feature samples the cheek section beneath it to follow its curve.
  const face=[
   [-.005,.024,.034,.054,0,.42],[.009,.049,.057,.045,0,.66],
   [.027,.071,.072,.034,0,.72],[.045,.076,.078,.031,0,.91],
   [.072,.084,.092,.016,0,.96],[.095,.088,.101,.009,0,1.03],
   [.113,.089,.094,.007,0,.64],[.124,.09,.098,.008,0,.67],
   [.134,.091,.105,.006,0,.84],[.147,.092,.106,.004,0,.56],
   [.18,.092,.106,-.002,0,.44],[.212,.081,.093,-.007,0,.56],
   [.242,.046,.054,-.008],[.249,.002,.002,-.008]
  ]
  const arc=(a,j)=>.0041*sin(2.5*a)**2*max(0,cos(a))*(j>=4&&j<=8?2.6:.76)
  const height=(x,y)=>{
   let j=1
   while(j<face.length-1&&face[j][0]<y)j++
   const z=i=>{
    let [,w,d,h]=face[i]
    let u=Math.min(.9999,Math.abs(x)/w)
    return h+d*sqrt(1-u*u)+arc(Math.asin(u),i)
   }
   return mix(z(j-1),z(j),(y-face[j-1][0])/(face[j][0]-face[j-1][0]))
  }
  // Under a full menpō only the brow, eyes and temples are uncovered.
  o.loft(skin,command?20:rich?28:12,command?face.slice(4,11):face.slice(0,11),-PI,PI,([x,y,z],a,j)=>{
   let h=arc(a,command?j+4:j)
   const cheek=sin(a*2)**2*max(0,cos(a)),lower=max(0,1-y/.09)
   return [x*(1-.07*lower),y,z+h,.72+.25*max(0,cos(a))+.2*cheek-.23*lower-.11*max(0,-sin(a))]
  })
  if(!command)o.loft(hair,n,[[.018,.078,.091,-.02],[.115,.097,.1,-.011],[.229,.079,.09,-.011],[.251,.021,.034,-.009]],.947,tau-.947)
  // Almond-shaped sockets and lids. Broader than the irises, with a
  // highlighted lower waterline and darkened corner below the helmet shade.
  for(const s of sides){
   if(!command)o.oval(flush,.088*s,.087,-.006,.016,.037,.021,6,3)
   if(rich&&!command)o.oval(shade,.098*s,.087,.002,.007,.024,.013,6,3)
   const along=(x,y,z=0,r=1)=>[s*x,y,height(x,y)+z,r]
   const band=(col,points,outer,inner)=>{
    const base=o.p.length/3
    for(let i=0;i<points.length;i++){
     let [x,y,w,z]=points[i]
     o.vertex(...along(x,y-w,z).slice(0,3),col,outer)
     o.vertex(...along(x,y+w,z).slice(0,3),col,inner)
     if(i){
      let a=base+i*2
      if(s===1)o.i.push(a-2,a,a-1,a-1,a,a+1)
      else o.i.push(a-2,a-1,a,a-1,a+1,a)
     }
    }
   }
   band(0x744130,[[.012,.115,.002,.003],[.026,.114,.009,.005],[.043,.115,.011,.005],[.057,.118,.005,.004],[.068,.12,.001,.002]],1.25,.51)
   band(command?0xe9dbc2:0xcebaa1,[[.017,.113,.0003,.006],[.025,.114,.0032,.007],[.034,.115,.0042,.0076],[.044,.116,.0037,.007],[.053,.118,.0003,.005]],.75,.61)
   band(0x2b2019,[[.028,.114,.0002,.008],[.031,.115,.004,.0084],[.036,.115,.0043,.0086],[.039,.115,.0004,.008]],1.7,.35)
   if(rich){
    o.oval(0x100e0c,...along(.033,.115,.0085).slice(0,3),.0034,.0037,.0014,6,3)
    o.oval(0xfff0d1,...along(.0315,.116,.0101).slice(0,3),.00105,.00095,.00076,4,2)
    o.line(0x3d231e,.00148,[along(.015,.113,.005,.45),along(.026,.118,.008),along(.038,.12,.008),along(.056,.118,.006,.54),along(.062,.119,.002,.1)],4)
    o.line(0x794336,.0012,[along(.016,.12,.003,.5),along(.033,.124,.004),along(.046,.125,.003),along(.06,.124,.003,.15)],3)
    o.line(0xae755a,.0025,[along(.021,.109,.006,.3),along(.032,.108,.005),along(.046,.11,.005,.73),along(.056,.114,.004,.2)],4)
    o.line(0x89553f,.001,[along(.021,.106,.002,.5),along(.037,.102,.002),along(.057,.107,.002,.13)],3)
    o.line(0x86513d,.0009,[along(.049,.111,.002,.1),along(.061,.114,.002),along(.068,.112,.002,.13)],3)
    o.line(0x8e533e,.0008,[along(.054,.116,.003,.3),along(.062,.117,.002),along(.071,.118,.002,.13)],3)
    if(!command)o.line(0xa0624a,.0023,[along(.018,.076,.003),along(.029,.062,.003),along(.034,.048,.003,.38),along(.036,.035,.002,.12)],4)
    o.line(0x8d5644,.0011,[along(.009,.128,.001),along(.007,.141,.002),along(.013,.151,.002,.12)],3)
    o.line(hair,.009,[along(.072,.149,.003),along(.076,.108,.005),along(.077,.069,.004,.38)],5)
   }
   band(0x30241d,[[.009,.126,.001,.005],[.018,.128,.0045,.006],[.032,.131,.0049,.006],[.049,.134,.004,.006],[.059,.135,.0028,.005],[.072,.131,.0003,.003]],.63,1.4)
   if(rich)for(let i=0;i<(command?4:8);i++){
    const x=.012+i*(command?.011:.0058),y=.125+i*(command?.0022:.0012)
    o.line(i%3?hair:0x584438,.0012,[along(x,y,.007,.22),along(x+.005,y+.005,.0075),along(x+.011,y+.006,.007,.12)],3)
   }
   if(!peasant){
    if(command)continue
    if(rich){
     // Short tapered whiskers trace the mandibular line into the beard.
     band(0x593e31,[[.022,.022,.002,.006],[.036,.023,.008,.005],[.053,.029,.011,.006],[.064,.041,.009,.006],[.073,.063,.003,.005]],.59,.86)
     for(let j=0;j<10;j++){
      const x=.033+j*.0037,y=.028+.032*(j/10)**2
      o.line(j%3===0?0x594333:hair,.0017,[along(x,y,.006,.23),along(x-.002,y-.01,.007),along(x-.005,y-.017,.008,.19)],3)
     }
    }
    band(0x38271f,[[.001,.061,.001,.006],[.011,.062,.005,.0054],[.023,.06,.0053,.0049],[.034,.055,.004,.004],[.045,.048,.0022,.005],[.049,.042,.0004,.006]],.46,1.25)
    if(rich)for(let j=0;j<8;j++){
     const x=.003+j*.004,y=.065-.006*(j/7)**2
     const len=.013+.004*cos(1+j*.66)
     o.line([hair,0x514135,0x392d24,0x231c17,0x66574a][j%5],.00152,[along(x,y,.006,.55),along(x+.009,y-.006,.007),along(x+.013,y-len,.007,.11)],3)
    }
   }
  }
  if(command){
   // Hand-hammered russet-iron half mask. The drawn cheeks turn back
   // toward the temples, leaving the sockets, brow and eyes exposed.
   const russet=0x69251c
   m.loft(0x451a19,14,[
    [-.023,.024,.019,.073,0,.34],[-.013,.046,.043,.069,0,.56],
    [.009,.061,.059,.062],[.027,.07,.056,.058,0,.49],
    [.045,.082,.067,.049,0,.66],[.067,.09,.078,.039],
    [.087,.093,.083,.029,0,.85],[.096,.094,.083,.02,0,.51]
   ],-1.72,1.72,([x,y,z],a,j)=>[x,y+(j>=5?.016*sin(a)**2:0),z+.014*sin(a*2.8)**2*max(0,cos(a))])
   // Folded bridge and raised nostrils.
   m.loft(0x69271c,8,[[.064,.011,.009,.12,0,.2],[.074,.021,.018,.123,0,.48],[.084,.018,.021,.124],[.096,.011,.014,.12,0,.86],[.12,.008,.011,.111,0,.65],[.13,.003,.004,.11]])
   m.loft(0x1f1514,8,[[.028,.004,.002,.118],[.032,.022,.005,.12],[.039,.031,.006,.119],[.048,.024,.005,.119],[.05,.004,.002,.119]],-1.58,1.58,([x,y,z],a)=>[x,y-.007*(1-cos(a)),z])
   for(let s of sides){
    m.oval(russet,s*.016,.076,.126,.01,.009,.009,6,3)
    o.oval(black,s*.015,.072,.134,.006,.003,.003,5,2)
    m.line(0xc3925c,.0021,[[s*.008,.117,.121],[s*.014,.097,.125],[s*.021,.084,.124,.14]],3)
    m.line(0xad6737,.0034,[[s*.022,.099,.11],[s*.043,.096,.107],[s*.065,.101,.087],[s*.087,.113,.053]],4)
    m.line(0x471916,.004,[[s*.023,.076,.127],[s*.044,.063,.112],[s*.051,.04,.105,.37]],3)
    m.line(0x863623,.006,[[s*.022,.083,.123],[s*.052,.071,.117],[s*.066,.061,.095,.25]],4)
    m.line(brass,.0023,[[s*.011,.024,.121],[s*.037,.03,.114],[s*.059,.039,.099],[s*.081,.058,.075]],3)
    m.oval(brass,s*.079,.066,.081,.007,.008,.006,5,2)
    // Discreet gold teeth and a horsehair moustache over the mouth slit.
    m.line(0x825d3b,.0024,[[s*.002,.044,.126],[s*.013,.043,.126],[s*.025,.038,.123,.61]],4)
    o.line(hair,.009,[[s*.001,.061,.127,.68],[s*.022,.058,.129],[s*.042,.051,.121],[s*.061,.053,.113,.15]],4)
    for(let j=0;j<6;j++){
     const x=.002+j*.004
     o.line([0x1d1717,0x887365,0x47382a][j%3],.0019,[[x*s,.065,.129],[s*(.019+x),.056-j*.001,.138-.001*j],[s*(.049+x),.047+.003*j,.12-.0016*j,.1]],3)
    }
   }
   m.line(0x361313,.006,[[-.029,.004,.113],[0,.001,.124],[.029,.004,.113]],4)
   m.line(0x7f5533,.0025,[[-.054,.022,.102],[-.035,.007,.117],[0,-.002,.124],[.035,.007,.117],[.054,.022,.102]],3)
  }else{
   // Nose has separate alae and nostrils; the underside is occluded.
   o.loft(0xbe8161,rich?12:7,[[.07,.005,.006,.108,0,.43],[.074,.013,.011,.111,0,.61],[.08,.015,.016,.114,0,.88],[.086,.011,.017,.114,0,1.18],[.103,.008,.011,.11],[.124,.006,.008,.106,0,.8],[.14,.003,.004,.107,0,.68]])
   if(rich)for(let s of sides){
    o.oval(0xaa6f55,.0125*s,.078,.114,.0078,.006,.0066,7,4)
    o.oval(0x462b21,.011*s,.0745,.12,.0047,.0019,.0018,5,3)
   }
   o.line(0x6b3d31,.0031,[[-.027,.045,.104,.25],[-.012,.047,.11],[0,.047,.113],[.014,.047,.11],[.028,.044,.104,.25]],4)
   if(rich){
    o.line(0xb77561,.0034,[[-.024,.043,.104,.12],[-.013,.042,.11],[0,.041,.111],[.012,.042,.11],[.026,.043,.104,.11]],5)
    o.line(0x40271d,.0011,[[-.028,.044,.104,.23],[-.01,.045,.113],[.01,.045,.113],[.028,.044,.104,.32]],3)
   }
   if(!peasant){
    o.loft(0x302621,rich?14:7,[[-.025,.009,.013,.082,0,.53],[-.005,.037,.027,.078],[.012,.047,.026,.079],[.023,.034,.018,.092],[.03,.014,.009,.102]])
    if(rich)for(let i=-9;i<=9;i++){
     const x=i*.00405,z=.11-.018*(i/9)**2
     const end=-.022+abs(x)*.58+.004*sin(i*1.81)
     o.line([hair,0x534435,0x3b2b21,0x261d17,0x4c3a2e][abs(i)%5],.002,[ [x,.02+.008*cos(i*.39),z,.5],[x*.98,.011,z+.001],[x*.68,end,z-.016,.08] ],3)
    }
   }
  }
  if(peasant){
   if(detail===1&&!chief)o.strawStart=o.p.length/3
   o.loft(hemp,n,[[.139,.185,.211,0,0,.39],[.145,.208,.225],[.207,.127,.138,0,0,.73],[.27,.024,.03],[.275,.001,.001]],-PI,PI,
    ([x,y,z],a,j)=>[x,y+(j<2?.007*cos(3*a+.21):0),z,.93+.25*sin(a*11+j)+.14*cos(a*5)])
   o.loft(0x6d4b30,n,[[.139,.206,.221,0,0,.51],[.15,.211,.227]],-PI,PI,
    ([x,y,z],a)=>[x,y+.007*cos(3*a+.21),z])
   o.loft(0x73502e,n,[[.222,.113,.121,0,0,.68],[.228,.106,.112]])
   o.loft(0x58432f,n,[[.158,.194,.213,0,0,.49],[.165,.187,.205]])
   // Woven brim and overlapping straw. Vary the cut ends, not the head.
   if(med)for(let j=0;j<(rich?32:14);j++){
    let a=j*tau/(rich?32:14)
    const fibre=j%3?0x9f733c:0xd5b077
    o.line(fibre,.0029,[[sin(a)*.211,.148,cos(a)*.227],[sin(a)*.127,.21,cos(a)*.14],[sin(a)*.025,.274,cos(a)*.03]],3)
    if(rich||j%2)o.line(fibre,.0024,[[sin(a)*.203,.15,cos(a)*.221],[sin(a+.032)*.218,.122+.017*cos(27*j),cos(a+.032)*.232,.16]],3)
   }
   if(rich)for(let n=0;n<4;n++){
    const ring=[]
    for(let j=0;j<=24;j++){
     const a=j*tau/24
     ring.push([sin(a)*(.202-.034*n),.157+.025*n+.002*sin(8*a),cos(a)*(.219-.036*n)])
    }
    o.line(n%2?0x9c773f:0x72502b,.0021,ring,3)
   }
   if(o.strawStart!==undefined)o.strawEnd=o.p.length/3
   for(let s of sides)o.line(hide,.006,[[s*.118,.15,.041],[s*.092,.038,.05],[s*.022,-.002,.099]])
   return
  }
  const guards=command?4:rich?5:3
  for(let j=0;j<guards;j++){
   let h=.175/guards,y=.153-(j+1)*h,w=.137+.052*(j+1)/guards
   m.loft(j%2?laq:iron,n,[[y,w-.014,w-.004,-.016,0,.42],[y+.005,w,w+.01,-.016],[y+h+.014,w-.012,w-.007,-.016,0,.76]],.845,tau-.845)
   if(med)m.loft(j===guards-1?rim:braid,n,[[y+.001,w,w+.01,-.016],[y+.007,w+.002,w+.012,-.016]],.845,tau-.845)
  }
  if(!rich)for(const s of sides){
   m.plate(laq,[[s*.113,.117,.112],[s*.162,.126,.101],[s*.181,.167,.087],[s*.119,.178,.114]],.009)
   m.braid(rim,.005,[[s*.16,.125,.104],[s*.181,.168,.089]])
   for(const side of [.98,1.34,2.63]){
    const path=Array.from({length:4},(_,j)=>{
     const a=s*(side+.028*(j%2)),w=.139+.052*j/guards
     return [w*sin(a),.156-.175*j/guards,(w+.014)*cos(a)-.016]
    })
    o.braid(side===.98?rim:braid,.006,path)
   }
  }
  m.loft(iron,command?20:rich?32:n,[[.155,.132,.148,0,0,.61],[.19,.132,.145],[.245,.108,.123],[.279,.071,.086],[.292,.032,.036],[.293,.002,.002]],-PI,PI,([x,y,z],a,j,k)=>[x,y,z,k%2?.74:1.18])
  if(rich)for(let j=0;j<(command?10:16);j++){
   let a=j*tau/(command?10:16),x=sin(a),z=cos(a)
   m.line(chief&&j%4===0?brass:0x625645,.0039,[[x*.135,.173,z*.148],[x*.127,.21,z*.14],[x*.109,.247,z*.124],[x*.075,.282,z*.089],[x*.013,.295,z*.025]],4)
  }
  m.loft(laq,n,bodyProfile(.145,.182,.14,.155))
  m.loft(rim,n,[[.162,.142,.157,0,0,.44],[.169,.142,.157,0,0,1.32]])
  if(rich){
   m.loft(brass,command?8:14,[[.284,.034,.038],[.29,.04,.043],[.297,.026,.027],[.301,.005,.006]])
   for(let i=-5;i<=5;i++){
    const a=i*.274
    m.oval(brass,.141*sin(a),.177,.157*cos(a),.0045,.0045,.0045,4,2)
   }
   for(const s of sides){
    // Turned-back fukigaeshi cheeks; bound edges and hammered gilt mounts.
    let cheek=[[s*.114,.124,.119],[s*.165,.131,.093],[s*.185,.163,.082],[s*.156,.183,.085],[s*.118,.169,.113]]
    if(s<0)cheek.reverse()
    m.plate(0x3b3029,cheek,.009)
    m.line(0x997142,.0038,[...cheek,cheek[0]],4)
    m.oval(brass,s*.149,.151,.107,.012,.013,.005,7,3)
    m.oval(iron,s*.149,.151,.111,.006,.007,.003,5,2)
    for(let j=0;j<3;j++){
     let chart=[]
     for(let k=0;k<=guards;k++){
      const a=s*(.923+j*.17+.024*(k%2)),w=.135+k*.052/guards
      chart.push([w*sin(a),.152-.175*k/guards,(w+.014)*cos(a)-.016])
     }
     if(command)o.braid(j===0?brass:braid,.005,chart)
     else o.line(j===0?brass:braid,.0048,chart,3)
    }
   }
  }
  m.loft(laq,n,[[.137,.136,.205,.006],[.146,.139,.208,.006],[.18,.127,.152,.006]],-1.14,1.14,([x,y,z],a)=>[x,y+.014*cos(a*2),z])
  if(med)for(let s of sides){
   o.line(braid,.008,[[s*.1,.167,.092],[s*.091,.074,.076],[s*.068,.014,.077],[s*.014,-.011,.085]])
   m.line(gold,.0028,[[s*.124,.13,.094],[s*.085,.143,.17],[0,.153,.212]])
  }
  // Forged crescent maedate. Each face is thick and visible in profile.
  for(let s of sides){
   let pts=chief?[[0,.165,.182],[.093*s,.198,.166],[.192*s,.263,.123],[.271*s,.407,.037],[.219*s,.267,.121],[.166*s,.204,.154],[.041*s,.143,.194]]:
    team?[[0,.167,.174],[.082*s,.194,.16],[.214*s,.298,.067],[.136*s,.211,.138],[.043*s,.165,.182]]:
    [[0,.167,.174],[.068*s,.206,.16],[.156*s,.346,.077],[.138*s,.234,.142],[.043*s,.165,.182]]
   if(s===1)pts.reverse()
   if(!rich&&chief)m.plate(gold,pts,.009)
   else if(!rich)crestRidge(m,pts,s)
   if(rich&&chief){
    // Sweep a gently fluted, gilt ridge through the centre of the crest.
    const inner=[[.021,.158,.196],[.093,.198,.168],[.192,.263,.127],[.271,.407,.038]]
    const outer=[[.041,.143,.195],[.166,.204,.157],[.219,.267,.124],[.271,.407,.038]]
    const path=u=>inner.map(([x,y,z],j)=>[mix(x,outer[j][0],u)*s,mix(y,outer[j][1],u),mix(z,outer[j][2],u)+.018*sin(u*PI)*(j===3?0:1),j===3?.18:1])
    for(let j=0;j<3;j++){
     const A=path(0),B=path(1)
     const strip=[A[j],B[j],B[j+1],A[j+1]].slice(0,j===2?3:4)
     m.plate(0xa77c3c,s>0?strip:strip.reverse(),.008)
    }
    const base=m.p.length/3
    for(let i=0;i<=6;i++){
     const line=path(i/6)
     for(let j=0;j<4;j++){
      const [x,y,z]=line[j]
      m.vertex(x,y,z, i===0||i===6?brass:gold,[.65,1,.8,1.48,.73,.92,.52][i])
      if(i&&j){
       const t=base+4*i+j
       if(s>0)m.i.push(t-5,t-1,t,t-5,t,t-4)
       else m.i.push(t-5,t,t-1,t-5,t-4,t)
      }
     }
    }
    m.line(0xf2d396,.0026,path(.49),4)
    m.line(0xb48e52,.0028,path(1),4)
    m.line(0x9d713e,.0026,path(0),4)
   }else if(rich){
    // The ridged brass kuwagata is one continuously folded sheet. Both the
    // broad cheek and the cutting edge taper into the same swept-back tip.
    const sections=team?
     [[.013,.157,.206,.036],[.067,.169,.186,.043],[.134,.204,.142,.035],[.185,.256,.094,.018],[.221,.317,.041,.001]]:
     [[.012,.156,.206,.034],[.054,.172,.192,.054],[.109,.213,.153,.061],[.145,.293,.094,.034],[.163,.372,.037,.001]]
    const base=m.p.length/3
    for(let j=0;j<sections.length;j++){
     const [x,y,z,w]=sections[j],u=j/4
     for(const [rise,roll,tint] of [[-.52,0,.63],[-.38,.12,1.66],[-.22,.087,.78],[.09,.32,1.43],[.38,.053,.82],[.5,.04,1.28],[.5,-.12,.51],[-.52,-.12,.56]]){
      m.vertex(s*(x+w*rise*(.53+u*.47)),y-w*rise*(1-.81*u),z+w*roll,0xd8a553,tint)
     }
     if(j)for(let k=0;k<8;k++){
      const lo=base+j*8+k,hi=base+j*8+(k+1)%8
      if(s>0)m.i.push(lo-8,hi-8,lo,hi-8,hi,lo)
      else m.i.push(lo-8,lo,hi-8,hi-8,lo,hi)
     }
    }
   }
  }
  if(!chief){
   // Obverse medallion shares the three gold discs of the breastplate.
   const boss=([x,y,z])=>[x,.194-z,y]
   m.loft(0xd1a35f,rich?14:8,[[.169,.033,.035],[.198,.04,.041],[.21,.035,.036],[.211,.028,.029]],-PI,PI,boss)
   m.loft(black,rich?14:8,[[.211,.028,.029],[.214,.0001,.0001]],-PI,PI,boss)
   if(rich)for(let i=0;i<3;i++)m.oval(gold,.014*sin(i*tau/3),.194+.014*cos(i*tau/3),.214,.009,.009,.004,7,3)
  }else{
   m.oval(brass,0,.194,.182,.035,.039,.017,rich?12:6,rich?5:3)
   m.oval(0x352a22,0,.194,.196,.026,.028,.011,rich?10:6,rich?4:3)
  }
  if(rich&&chief)for(let i=0;i<3;i++)m.oval(gold,.011*sin(i*tau/3),.194+.011*cos(i*tau/3),.207,.008,.008,.003,6,3)
 })
 for(let s of sides){
  piece('upper'+s,(o,m)=>{
   if(command)o.loft(cloth,9,[[-.336,.069,.076],[-.278,.087,.084],[-.235,.081,.096],[-.093,.093,.1],[.047,.084,.079]],-PI,PI,folds)
   else if(!peasant){
    // Kote. The cord compresses the quilted sleeve just above the elbow.
    o.loft(team?0x2e343e:0x403933,rich?10:7,[
     [-.362,.034,.038,0,0,.48],[-.335,.084,.081],[-.311,.093,.098,0,0,.66],
     [-.294,.086,.089],[-.279,.1,.097,0,0,.76],[-.255,.091,.09,0,0,.5],[-.22,.075,.084]],-PI,PI,folds)
    const angle=s*PI*.5
    m.loft(iron,rich?9:6,[[-.351,.072,.068,0,s*.012,.56],[-.324,.094,.096,0,s*.009],[-.305,.098,.099,0,s*.008],[-.28,.094,.092,0,s*.007,.68]],angle-1.67,angle+1.67,
     ([x,y,z],u,j)=>[x,y+(j===0?.035*cos(u)**2:0),z,.72+.26*cos(u*8)])
    o.loft(braid,9,[[-.286,.103,.101],[-.272,.103,.1]],-PI,PI,folds)
    if(rich)for(const side of sides){
     m.line(brass,.0034,[[s*.097,-.347,0],[s*.09,-.337,.047*side],[s*.065,-.32,.083*side],[s*.032,-.311,.097*side]],4)
     m.oval(rim,s*.077,-.299,.071*side,.007,.007,.007,4,2)
    }
   }
   else o.loft(cloth,rich?13:7,[[-.34,.051,.061,0,0,.45],[-.315,.072,.076],[-.286,.092,.082],[-.264,.087,.086,0,0,.74],[-.201,.093,.094],[-.08,.112,.107],[-.02,.11,.103],[.05,.082,.082],[.068,.005,.005]],-PI,PI,folds)
   if(peasant){
    if(med){
     // Gathered sleeves, rolled cuff and a linen tie at the upper arm.
     for(let j=0;j<3;j++){
      const y=-.19+.024*j
      o.loft(j===1?0x604533:cloth,10,[[y,.108,.11,0,0,.61],[y+.009,.114,.116],[y+.017,.108,.11,0,0,.81]],-PI,PI,folds)
     }
     o.line(hemp,.007,[[.098*s,-.065,.018],[.12*s,-.143,.013],[.13*s,-.165,.045],[.14*s,-.237,.09,.18]],4)
    }
    o.loft(hemp,10,[[-.312,.086,.093],[-.284,.095,.098],[-.272,.098,.099,0,0,.73],[-.249,.097,.094]],-PI,PI,folds)
    o.line(0x855d3d,.007,[[.091*s,-.24,.018],[.098*s,-.268,.012],[.101*s,-.258,.053],[.086*s,-.232,.075,.35]],4)
    return
   }
   // Broad sode side armour with raised rims and textile lacing.
   let k=command?5:rich?6:3,a=s*PI*.5
   // Stuffed fabric and leather backing between each shoulder and its plates.
   if(command){
    // A tapered quilted sleeve meets the elbow under the outside sode.
    o.loft(0x292936,9,[[-.257,.055,.069,0,s*.012],[-.228,.086,.093,0,s*.01],[-.141,.093,.103,0,s*.009],[-.069,.091,.093],[-.011,.099,.107],[.041,.085,.094],[.071,.008,.008]],-PI,PI,folds)
    o.loft(0x251e22,9,[[-.27,.075,.078],[-.26,.085,.091],[-.246,.078,.086]])
    o.loft(0x784537,9,[[-.268,.077,.081],[-.263,.084,.09]])
   }else o.loft(cloth,rich?10:7,[[-.259,.045,.05],[-.235,.093,.111,0,s*.012],[-.151,.106,.119,0,s*.009],[-.052,.092,.112],[.038,.109,.111]],-PI,PI,folds)
   if(med&&!command){
    // The folded lining of the guard sits around the sleeve, with a
    // dark return and pale piping alongside a braided vermilion edge.
    o.loft(0x271e20,8,[[-.266,.092,.097],[-.259,.12,.152,0,s*.03],[-.227,.113,.144,0,s*.03]])
    o.loft(team?0x817155:0x9f3b25,8,[[-.26,.11,.141,0,s*.026],[-.25,.118,.15,0,s*.027]])
   }
   // A curled edge to each row. The lower plates flare out, with the
   // rear corner longer than the front, clear of the bent elbow.
   const flare=([x,y,z],u)=>[x+s*.011*cos(2*u+PI),y-.024*z/.16+.009*cos(2*u),z,.93+.19*cos(u*4)]
   for(let j=0;j<k;j++){
    let y=.056-(j+1)*.308/k,r=.115+j*.001
    m.loft(j%2?laq:chief?0x392c29:laq,rich?9:5,[[y,r-.009,.136,0,s*.035,.36],[y+.006,r+.004,.157,0,s*.035,1.24],[y+.31/k+.008,r-.008,.142,0,s*.033,.47]],a-1.49,a+1.49,flare)
    if(med)m.loft(j===k-1||j===0?rim:j===k-2?brass:iron,rich?9:5,[[y,r+.004,.156,0,s*.036,.45],[y+.008,r+.005,.159,0,s*.036,1.51]],a-1.49,a+1.49,flare)
   }
   if(!command&&rich){
    // Raised brass binding over the top of the curved shoulder plate.
    for(let q=0;q<2;q++){
     const edge=[]
     for(let i=0;i<=10;i++){
      const u=a-1.44+.288*i,z=.151*cos(u),r=.127-.008*q
      edge.push([r*sin(u)+.036*s+s*.011*cos(2*u+PI),.057+.009*q-.024*z/.16+.009*cos(2*u),z])
     }
     m.line(q?brass:rim,.005,edge,4)
    }
   }
   if(command){
    // Fold the bottom lamella inward over its padded leather lining.
    // The underside appears when the sword is high overhead.
    o.loft(0x3a2923,9,[[-.266,.075,.078],[-.251,.123,.156,0,s*.035]],a-1.49,a+1.49)
    // Ridged shoulder cap with copper piping. Short ties secure the corner.
    m.loft(0x343239,9,[[.016,.108,.116,0,s*.016],[.054,.117,.116,0,s*.022],[.083,.066,.093,0,s*.008],[.093,.013,.017]],-PI,PI,([x,y,z],a)=>[x,y,z,.9+.32*sin(a*4)])
    m.loft(0xc49b67,10,[[.049,.118,.117,0,s*.022],[.057,.119,.118,0,s*.022]])
    for(let end of [-1,1]){
     const u=a+1.44*end
     m.line(0xa37243,.0045,[[.142*sin(u)+.038*s,.055,.153*cos(u)],[.132*sin(u)+.038*s,-.133,.159*cos(u)],[.129*sin(u)+.036*s,-.247,.162*cos(u)]],4)
    }
   }else o.loft(hide,med?10:6,[[.002,.133,.129,0,s*.02],[.041,.136,.141,0,s*.027],[.076,.091,.098,0,s*.02],[.091,.008,.005,0,s*.03]])
   for(let i=-2;i<=2;i++){
    let u=i*.615+a,x=.128*sin(u)+.036*s+s*.011*cos(2*u+PI),z=.163*cos(u)
    const slant=-.024*z/.16+.009*cos(2*u)
    if(rich){
     const lace=(offset)=>Array.from({length:k+1},(_,j)=>{
      const v=offset*(j%2?1:-1)
      return [x+s*.001*j+v*cos(u),.056-.307*j/k+slant,z-v*sin(u)]
     })
     if(command){
      o.braid(braid,.006,lace(-.005))
      o.braid(i%2?0x742316:0xab8358,.005,lace(.005))
     }else{
      o.braid(team?0x729395:0xe56635,.009,lace(-.013))
      o.braid(i%2?0xe8bd7a:team?0x252331:0x5c251d,.007,lace(.013))
     }
     m.oval(gold,x,.042+slant,z,.008,.008,.008,4,2)
     if(!command&&i%2===0){
      const v=u+.021*s
      m.oval(rim,.13*sin(v)+.036*s+s*.011*cos(2*v+PI),-.236+slant,.166*cos(v),.0065,.0065,.0065,4,2)
     }
    }else{
     for(let side of sides){
      const laces=Array.from({length:k+1},(_,j)=>{
       const v=u+side*(j%2?.075:-.075)
       return [.128*sin(v)+.036*s+s*.011*cos(2*v+PI),.052-.301*j/k+slant,.163*cos(v)]
      })
      o.braid(side===1&&i%2?rim:braid,.007,laces)
     }
    }
   }
   for(const g of new Set([o,m]))for(let j=0;j<g.p.length;j+=3){
    // Taper both the silk and plates towards the flexed elbow.
    const t=min(1,max(0,-g.p[j+1]/.27))
    g.p[j]*=command?.857-.114*t:.88-.131*t
    g.p[j+2]*=command?.837-.089*t:.93-.095*t
   }
  })
  piece('fore'+s,(o,m)=>{
   if(peasant){
    // Warm sunburn, tendons at the wrist and earth caught below the ties.
    o.loft(skin,rich?12:8,[[-.294,.034,.033,0,0,.64],[-.23,.041,.043,0,0,.78],[-.135,.052,.058],[-.077,.062,.067],[.004,.056,.06,0,0,.68],[.046,.005,.003]],-PI,PI,
     ([x,h,z],a)=>[x+.004*sin(a)*sin(5*a+h*9),h,z+.004*cos(a)*sin(4*a-h*7),.82+.22*cos(a*4+h*12)])
    o.line(hide,.005,[[.051*s,-.147,.026],[.044*s,-.192,.038],[.032*s,-.223,.04]],4)
   }else{
    // Omit the hidden core inside the iron splints.
    o.loft(command?0x2a2934:hide,rich?9:7,[[-.294,.038,.035],[-.23,.042,.043],[-.074,.065,.066],[.001,.056,.06],[.045,.005,.006]])
   }
   if(!peasant){
    m.loft(iron,rich?12:8,[[-.263,.049,.053,0,0,.54],[-.247,.052,.056],[-.117,.07,.076],[-.066,.074,.078],[-.058,.063,.068,0,0,.51]],-PI,PI,([x,y,z],a,j,k)=>[x,y,z,k%2?.62:1.13])
   }
   if(med){
    for(let j=0;j<(rich?4:2);j++){
     let y=-.23+j*(rich?.048:.105),w=(peasant?.047:.064)+(y+.23)*(peasant?.156:.14)
     o.loft(peasant?j%2?0x634330:hemp:j%2?braid:team?0xb79563:0xbc7445,rich?10:8,[[y,w-.002,w+.003,0,0,.54],[y+.014,w,w+.004]],-PI,PI,
      ([x,h,z],u)=>[x,h+.009*sin(u+j*2.5),z])
    }
    if(!peasant&&rich){
     for(let i=0;i<8;i++){
      let a=i*tau/8
      m.line(command?0xab874c:i%2?0x967046:0x654735,.0037,[[.054*sin(a),-.25,.057*cos(a)],[.076*sin(a),-.061,.081*cos(a)]],3)
     }
     for(let y of [-.264,-.074]){
      let r=y<-.16?.054:.077
      m.loft(rim,n/2,[[y,r,r+.003],[y+.009,r,r+.003]])
     }
    }
   }
  })
  piece('palm'+s,(o,m)=>{
   if(!rich){
    // Preserve the grip silhouette on medium LOD without per-digit draws.
    o.oval(peasant?skin:hide,s*.035,-.002,-.006,.021,.052,.045,7,4)
    for(let k=0;k<4;k++){
     const y=(1.5-k)*.021
     o.line(k===0?skin:hide,k===3?.009:.011,[[s*.032,y,.026],[s*.003,y,.03],[-s*.023,y,.021],[-s*.026,y,-.008,.7]],5)
    }
    o.line(skin,.013,[[.032*s,.021,-.033],[.006*s,.032,-.032],[-.023*s,.024,-.019,.8]],6)
    return
   }
   o.loft(peasant?skin:hide,command?8:12,[[-.052,.003,.011,-.009,s*.046],[-.042,.023,.036,-.012,s*.045],[-.012,.0275,.043,-.003,s*.042],[.027,.0258,.046,.001,s*.041],[.043,.019,.035,-.002,s*.039],[.048,.003,.016,-.006,s*.035]])
   o.oval(peasant?skin:hide,s*.046,-.009,-.041,.033,.038,.031,command?6:8,command?3:5)
   if(!peasant){
    m.oval(iron,s*.058,-.001,-.01,.017,.042,.049,command?6:8,command?3:5)
    m.line(rim,.0024,[[.067*s,-.031,-.036],[.074*s,-.017,.007],[.066*s,.021,.021]])
   }
  })
  if(rich){
   for(let j=0;j<3;j++)piece('digits'+s+':'+j,(o,m)=>{
    for(let i=0;i<4;i++){
     let y=(1.5-i)*.0215,z=(j===2?[.027,.029,.026,.022][i]:[.031,.028][j])
     let r=(i===3?.009:.0105)-.0006*j
     o.line(skin,r,[[0,y,-.007,.5],[0,y,.001,1.055],[0,y,z*.68,.97],[0,y,z,.82],[0,y,z+.006,.2]],command?4:6)
     if(j===2)o.oval(0xd9a685,s*.008,y,z*.78,.002,.006,.008,command?4:5,command?2:3)
     if(!peasant&&j===0){
      o.line(hide,r*1.045,[[0,y,0],[0,y,.022]])
      m.oval(iron,s*.009,y,.007,.004,.01,.013,command?4:5,command?2:3)
     }
    }
   })
   piece('thumb'+s,(o)=>{
    o.line(skin,.016,[[0,0,0,1.14],[-.023*s,.011,-.003],[-.051*s,.006,-.002,.94],[-.067*s,-.004,.01,.8],[-.069*s,-.009,.024,.49]],6)
   })
  }
 }
 piece('thigh',(o,m)=>{
  const segments=command?8:rich?12:8
  o.loft(trousers,segments,[[-.427,.069,.067,.008],[-.393,.082,.086,.012],[-.358,.108,.109,.008],[-.31,.121,.123,-.01],[-.264,.099,.108,0,0,.66],[-.214,.119,.132,.009],[-.092,.117,.132],[.036,.097,.106]],-PI,PI,folds)
  if(med){
   o.loft(peasant?hide:iron,segments,[[-.407,.083,.091,.012],[-.38,.102,.11,.012],[-.365,.107,.11,.009]])
   if(!peasant)for(let j=0;j<2;j++)m.loft(laq,6,[[-.31+j*.063,.119,.146],[-.255+j*.063,.12,.136]],-1.25,1.25)
  }
 })
 piece('shin',(o,m)=>{
  o.loft(peasant?0x9d8462:iron,command?8:rich?12:med?8:6,[[-.437,.046,.051],[-.323,.055,.06,-.002],[-.19,.073,.084,-.017],[-.083,.073,.071,-.006],[-.005,.077,.078],[.04,.051,.063],[.054,.003,.004]])
  if(med){
   if(!peasant){
    m.loft(laq,8,[[-.359,.061,.071],[-.11,.082,.086],[.041,.088,.09],[.046,.064,.059]],-1.67,1.67)
    m.line(rim,.005,[[0,-.36,.071],[0,-.107,.087],[0,.02,.094]])
   }
   let num=peasant?4:2
   for(let i=0;i<num;i++){
    let y=-.359+i*.248/(num-1),r=.068+.024*i/(num-1)
    o.loft(peasant?hemp:braid,8,[[y,r,r],[y+.018,r,r]])
   }
  }
 })
 piece('foot',(o,m)=>{
  o.loft(0x261f1c,command?7:rich?9:7,[[-.056,.069,.126,.057],[-.038,.069,.135,.061],[-.004,.061,.131,.063],[.018,.059,.075,.008],[.068,.046,.057]])
  o.loft(peasant?hemp:hide,command?7:rich?9:7,[[-.072,.001,.001,.061],[-.071,.072,.138,.061],[-.052,.074,.137,.061]])
  if(med)for(let s of sides)o.line(hemp,.009,[[.065*s,-.046,.067],[.036*s,.004,.102],[0,.003,.148],[0,-.03,.17]])
 })
 piece('string',o=>o.line(hemp,.002,[[0,0,0],[0,-1,0]],3))
 piece('arrow',(o,m)=>{
  o.line(0xb18452,.005,[[0,0,0],[0,-.77,0]],5)
  m.line(iron,.011,[[0,-.77,0],[0,-.79,0],[0,-.838,0,.05]],4)
  o.plate(ivory,[[0,-.03,0],[.018,-.035,0],[.018,-.093,0],[0,-.152,0]])
 })
 for(const kind of ['katana','spear','bow'])piece(kind,(o,m)=>{
  if(kind==='bow'){
   o.line(0x59381e,.017,[[0,-.82,-.19,.43],[0,-.57,-.058],[0,-.37,.011],[0,.39,.013],[0,.71,-.055],[0,1.14,-.235,.49]],med?6:4)
  }else if(kind==='spear'){
   o.loft(0x57361f,med?7:4,bodyProfile(-1.126,1.443,.021,.021))
   m.loft(iron,med?8:4,bodyProfile(1.233,1.452,.024,.024))
   m.loft(0xe3e6dd,4,[[1.431,.015,.017],[1.473,.033,.023],[1.758,.001,.001]])
   if(med){
    m.loft(gold,7,bodyProfile(1.363,1.387,.026,.026))
    o.line(braid,.021,[[0,1.343,.016],[0,1.242,.067],[0,1.196,.094,.17]])
   }
  }else{
   o.loft(hide,med?8:5,bodyProfile(-.215,.058,.015,.018))
   for(let j=0;j<7;j++){
    let y=-.212+.038*j
    o.loft(black,6,[[y,.021,.022],[y+.025,.021,.023]],-PI,PI,
     ([x,h,z],a)=>[x,h+.011*sin(2*a+j),z])
   }
   m.loft(rim,med?12:7,bodyProfile(.056,.064,.042,.045))
   m.loft(0xd1dae0,4,[[.062,.005,.019],[.446,.004,.017,-.003],[.815,.003,.015,-.011],[.87,.001,.001,-.031]])
   m.line(0xf6f8fc,.0029,[[0,.084,.019],[0,.446,.014],[0,.815,.004],[0,.87,-.03,.14]],4)
  }
 })
 return library
}
const down=V(0,-1,0),up=V(0,1,0)
// All of these temporaries are consumed in-place. Pose results, hand sockets
// and contact points remain owned by the rig, never by the scratch space.
const boneAxis=V(),bendAxis=V(),basisX=V(),basisZ=V(),basis=new T.Matrix4()
const fingerQ=new T.Quaternion(),fingerRotation=new T.Euler()
function bend(a,b,u,v,pole){
 const dir=bendAxis.subVectors(b,a),d=max(.001,dir.length())
 dir.divideScalar(d)
 const l=min(u,(d*d+u*u-v*v)*.5/d)
 const h=sqrt(max(0,u*u-l*l))
 return pole.addScaledVector(dir,-dir.dot(pole)).normalize().multiplyScalar(h).addScaledVector(dir,l).add(a)
}
function bone(part,a,b,rest){
 const axis=boneAxis.subVectors(b,a)
 part.position.copy(a)
 part.scale.y=axis.length()/rest
 part.quaternion.setFromUnitVectors(down,axis.normalize())
}
function vector(out,p){return Array.isArray(p)?out.fromArray(p):out.copy(p)}
function handFrame(out,axis){
 const right=basisX.set(1,0,0).addScaledVector(axis,-axis.x)
 if(right.lengthSq()<.005)right.crossVectors(axis,up)
 right.normalize()
 return out.setFromRotationMatrix(basis.makeBasis(right,axis,basisZ.crossVectors(right,axis)))
}
// The batched ranks share 106 baked poses. Only allocate the extra
// armour and cloth on individually articulated soldiers.
export function warrior({team=0,peasant=false,chief=false,detail=1,crowd=false}={}){
 detail=Math.min(2,Math.max(0,detail|0))
 const dressed=detail===0&&!chief&&!crowd
 const key=[team,+peasant,+chief,detail,+dressed].join('/')
 if(!libraries.has(key))libraries.set(key,wardrobe({team,peasant,chief,detail,dressed}))
 const lib=libraries.get(key)
 const model=new T.Group()
 model.name=chief?'大将':peasant?'農民兵':'鎧武者'
 function part(name,parent=model){
  let g=new T.Group()
  parent.add(g);g.name=name
  const geo=lib[name]
  const mesh=new T.Mesh(geo,geo.attributes.polish?harness:solid)
  mesh.castShadow=true;mesh.receiveShadow=true;mesh.name=name
  g.add(mesh)
  return g
 }
 const body=part('body'),head=part('head',body),skirt=part('skirt')
 const arms=sides.map(s=>{
  const palm=part('palm'+s)
  let thumb,knuckles=[]
  if(detail===2){
   let last=palm
   for(let j=0;j<3;j++){
    last=part('digits'+s+':'+j,last)
    last.position.set(j===0?s*.035:0,0,[.024,.031,.028][j]);knuckles.push(last)
   }
   thumb=part('thumb'+s,palm);thumb.position.set(s*.041,.026,-.035)
  }
  return {s,palm,knuckles,thumb,apron:peasant?null:part('apron'+s),upper:part('upper'+s),fore:part('fore'+s),thigh:part('thigh'),shin:part('shin'),foot:part('foot')}
 })
 const equipped={katana:part('katana'),spear:part('spear'),bow:part('bow')}
 const bowLower=part('string',equipped.bow),bowUpper=part('string',equipped.bow),arrow=part('arrow',equipped.bow)
 const state={right:V(),left:V(),tip:V(),base:V()}
 model.contacts=arms.map(a=>a.foot.position)
 model.joints=state
 const hip=V(),R=V(),L=V(),axis=V(),socket=V(),winding=V(),delta=V(),offset=V(),nock=V()
 const thighTop=V(),liftedAnkle=V(),kneePole=V(),target=V(),vertical=V(),x=V(),z=V()
 const wrist=V(),shoulder=V(),elbowPole=V(),frame=new T.Quaternion()
 model.pose=function pose({time=0,phase=time*5,step=0,strike=0,block=0,recoil=0,weapon=peasant?'spear':'katana',kneel=0,raise=0,disarmed=false,riding=false,grip=null,open=0,lean=0,bladeFrame=null,stance=null,cut=null,gather=0,lowStrike=false,saddle=0,finish=null,charge=0,advance=0}={}){
  const swing=sin(phase),weight=sin(time*3.2)*.007
  const stride=step*(1-kneel)
  const field=!riding&&!grip&&!stance&&!kneel&&!raise
  const drive=field?stride*(1-.71*strike)*(1-.46*block):0
  const beat=drive*cos(phase),bounce=drive*cos(phase*2)
  hip.set(.034*stride*swing,.867+weight-.024*stride*abs(swing)-.056*strike-.035*block-.045*recoil-.383*kneel,.126*strike-.119*recoil)
  if(stance){
   hip.set(-.022*stance.advance,.856-.06*stance.advance+.016*stance.lift-.058*stance.follow,.095*stance.advance-.04*stance.letGo)
  }
  // Contact height comes from the weapon. Legs and trunk lower the
  // shoulders together, leaving both hands locked to the actual haft.
  const committed=cut!==null&&grip&&!stance&&!riding
  const sweep=committed?strike*min(1,max(-1,(grip[0].x-grip[1].x)*9)):0
  const sink=committed&&lowStrike?max(0,min(1,(.99-grip[0].y)/.56)):0
  if(committed){
   hip.y-=.049*(1-strike)+.067*strike+.224*sink
   hip.x+=.034*sweep
   hip.z+=.034*strike+.025*sin(PI*cut)-.056*gather
  }
  if(field){
   // Compress under the planted leg; the hips pass over the foot before
   // the breastplate and trail it through the return from a cut.
   hip.x=.042*beat-.034*strike
   hip.y+=.024*stride*abs(swing)-.033*drive-.024*bounce-.036*strike
   hip.z+=.031*drive+.041*strike-.026*block
  }
  if(riding)hip.set(0,.88,0)
  body.position.copy(hip);skirt.position.copy(hip)
  const twist=stance?(-.096+.14*stance.down+stance.bank*(-.18+.48*stance.down+.37*stance.follow))*(1-stance.letGo):grip?.length?-.06*sin(phase):.19-.454*strike+.215*block+.092*stride*swing
  body.rotation.set(.097+.21*strike+.117*block-.27*recoil+.142*kneel+lean,twist,-.053*block+.09*recoil+.022*swing*stride)
  if(stance){
   body.rotation.x=.106-.133*stance.lift+.149*stance.down+.203*stance.follow-.245*stance.letGo
   body.rotation.z=.064*stance.bank*(1-2*stance.down)
  }
  if(committed){
   body.rotation.x+=.115*strike+.393*sink+.088*sin(PI*cut)-.09*gather
   // A brief counter-wind raises the trailing shoulder, then rotates
   // through the cutting line. The two hand sockets stay on the weapon.
   const wind=.088*gather-.067*sin(PI*cut)
   body.rotation.y+=wind-(.28+.13*gather)*sweep
   body.rotation.z+=.06*sweep-.09*sink-.61*wind
  }
  if(field){
   body.rotation.x+=.023*bounce-.055*block+.051*strike
   body.rotation.x+=.012*(1-drive)*sin(time*3.2-.41)+.035*drive*sin(phase*2-.47)
   body.rotation.z-=.025*drive*swing
   body.rotation.y-=(.18*drive+.092*stride)*swing+.14*strike-.077*recoil
   body.rotation.z+=.053*beat+.081*sin(strike*PI)-.04*strike
  }
  if(riding){
   // As the horse gathers the rider folds from the hip, delaying the
   // recovery after the forefoot load. Retain a slight breathing sway at rest.
   body.rotation.x=.22+.099*sin(saddle-.54)-.024*sin(2*saddle-.18)+.011*sin(time*2.83)
   body.rotation.z=.027*cos(saddle-.52)
   body.rotation.y=.025*sin(saddle+.32)
  }
  skirt.rotation.y=body.rotation.y*.36;skirt.rotation.x=riding?-.28:-.23*kneel
  skirt.rotation.z=field?-.045*beat:0
  if(field){
   skirt.rotation.y=.081-.207*strike+.173*drive*swing+.104*block
   // Solve hip height against *both* contacts before solving the knees.
   // Each ankle rolls over the toe during push-off and leads with the
   // heel on landing. The shin never grows to reach a trailing foot.
   for(const {s,foot} of arms){
    const lift=max(0,-s*cos(phase)),travel=-s*swing
    const roll=drive*lift*(.33-.53*travel)
    const ankle=foot.position
    ankle.set(s*(.192-.058*drive+.037*strike),
     .072+.14*drive*lift*lift+sin(roll)*(roll>0?.199:-.084),
     travel*.284*drive-s*(.12*(1-drive)+.116*strike+.035*block))
    foot.rotation.set(roll,s*(.195-.136*drive+.082*strike),0)
    socket.set(.117*s,0,0).applyQuaternion(skirt.quaternion)
    const dx=hip.x+socket.x-ankle.x,dz=hip.z+socket.z-ankle.z
    hip.y=min(hip.y,ankle.y-socket.y+sqrt(max(0,.83*.83-dx*dx-dz*dz)))
   }
   body.position.copy(hip);skirt.position.copy(hip)
  }
  head.position.set(0,.54,.01)
  head.rotation.set(-body.rotation.x*.54+.08*block+.34*kneel,.034*sin(time*2.3)-twist*.67,.036*recoil)
  if(field){
   head.rotation.y+=.132*drive*swing+.063*stride*swing+.137*strike-.091*block
   // The head leads the weapon. Its nod damps the impact from the planted leg.
   head.rotation.x-=.031*drive*sin(phase*2-.78)+.017*block
   head.rotation.y+=.083*(1-drive)*sin(time*1.92+phase)-.068*sin(strike*PI)
   head.rotation.z-=.81*body.rotation.z
  }
  if(riding){
   // The horse moves the saddle. Absorb that movement through the spine
   // and keep the rider watching ahead without sliding the reins.
   head.rotation.y=-.68*body.rotation.y+.071*sin(time*1.63)
   head.rotation.x=-.178-.093*sin(saddle-.75)+.019*sin(2*saddle-.61)-.009*sin(time*2.83)
   head.rotation.z=-.71*body.rotation.z
  }
  if(committed){
   // Face the approaching farmer first; then let the torso overtake the gaze.
   head.rotation.y+=.11*sin(PI*cut)+.12*sweep
   head.rotation.x-=.175*sink+.036*sin(PI*cut)
   head.rotation.y+=.081*sin(PI*cut*2)*min(1,max(-1,(grip[1].x-grip[0].x)*9))
   head.rotation.z-=.47*body.rotation.z
  }
  if(disarmed||grip||kneel||raise)weapon='none'
  R.set(-.121,1.11,.398);L.set(.115,1.087,.371);axis.set(0,1,0)
  if(grip){
   vector(R,grip[0]);vector(L,grip[1]);axis.subVectors(R,L).normalize()
   if(axis.lengthSq()<.8)axis.set(0,1,0)
   // Transfer weight to the leading foot when the hilt pulls away.
   // This keeps the reach in the shoulders, without detaching the fists.
   const shift=stance?0:min(.143,max(0,(max(R.z,L.z)-hip.z-.632)*.77))
   hip.z+=shift
   body.position.copy(hip);skirt.position.copy(hip)
   body.rotation.x+=shift*.63
   head.rotation.x-=shift*.34
   if(chief){
    // Settle the shoulders as the sword descends. Keep the opponent's
    // gaze level while the body twists behind the leading sword hand.
    const overhead=max(0,min(1,(R.y-1.24)*2.6))
    body.rotation.y+=.132*overhead-.15*strike
    body.rotation.z+=.038*overhead-.042*strike
    head.rotation.y-=.103*overhead-.115*strike
    head.rotation.x+=.035*overhead-.035*strike
   }
  }else if(weapon==='spear'){
   R.set(-.154+.073*drive*swing,1.037-.045*recoil+.041*block+.013*bounce+.108*strike,.283+.264*strike+.027*beat)
   axis.set(.291-.319*strike+.054*swing,.138+.421*block-.11*strike+.112*charge+.044*beat,.93).normalize()
   L.copy(R).addScaledVector(axis,.302-.126*strike)
  }else if(weapon==='katana'){
   // Cut in the plane of the edge. Both hands use the same two sockets
   // in the distant pose library and the close articulated model.
   const flow=strike*strike*(3-2*strike)
   const carry=charge*(1-flow)
   bladeFrame=arc(-.72+2.64*flow+.44*block+carry*(1.16+.124*beat),.48-.27*carry+.07*drive*swing)
   axis.copy(up).applyQuaternion(bladeFrame)
   R.set(-.182+.331*flow+carry*(.075+.093*drive*swing),
    1.748-.683*flow+.023*swing-carry*(.424-.068*advance-.045*bounce),
    .317+.32*flow-.105*recoil+.082*sin(flow*PI)+carry*(.125+.052*beat))
   L.copy(R).addScaledVector(axis,sockets[1]-sockets[0])
  }else if(weapon==='bow'){
   axis.set(.04,1,.037).normalize()
   L.set(.122,1.405-.073*strike,.55-.05*strike)
   R.set(-.086-.064*strike,1.456-.037*strike,-.041-.071*strike)
  }else if(riding){
   L.set(.083,1.124,.42);R.set(-.083,1.124,.42)
  }else{
   for(let j of sides){
    const p=j===-1?R:L
    p.set(j*(.287+.105*raise),.829+.918*raise,.19+.119*raise+.132*kneel)
    p.y-=(.139+.223*raise)*kneel
   }
  }
  if(finish&&finish.weight){
   const {weight,range,height,sword,follow}=finish
   R.lerp(winding.set(sword?-.045:-.116,sword?1.22:1.14,(sword?.586:.527)-(sword?.048:.34)*follow),weight)
   const aim=winding.set(0,height,range).sub(R).normalize()
   if(sword){
    aim.applyAxisAngle(offset.set(1,0,0),.82*follow)
    bladeFrame.slerp(fieldBlade(aim,0,true),weight)
    axis.copy(up).applyQuaternion(bladeFrame)
    L.copy(R).addScaledVector(axis,sockets[1]-sockets[0])
   }else{
    axis.lerp(aim,weight).normalize()
    L.copy(R).addScaledVector(axis,.224)
   }
  }
  if(committed){
   // Fit the shoulder girdle to both wrists before solving either leg.
   // The haft, blade and grip points remain in the collision plane.
   const gripFrame=bladeFrame??handFrame(frame,axis)
   for(const s of sides){
    const target=s===-1?R:L
    delta.set(s*.047,-.022,-.054).applyQuaternion(gripFrame).multiplyScalar(detail===2?1:.47).add(target)
    delta.sub(offset.set(.216*s,.452,0).applyQuaternion(body.quaternion)).sub(hip)
    const reach=delta.length()
    if(reach>.666){
     // With the rear heel on the ground, lean rather than rising on tiptoe.
     const advance=delta.multiplyScalar((reach-.666)/reach)
     if(advance.y>0){advance.z+=.6*advance.y;advance.y=0}
     hip.add(advance)
    }
   }
   body.position.copy(hip);skirt.position.copy(hip)
  }
  state.right.copy(R);state.left.copy(L)
  for(let key in equipped){
   let prop=equipped[key];prop.visible=weapon===key
   if(!prop.visible)continue
   prop.position.copy(key==='bow'?L:R)
   if(key==='katana')prop.quaternion.copy(bladeFrame)
   else prop.quaternion.setFromUnitVectors(up,axis)
   if(key==='bow'){
    nock.subVectors(R,L).applyQuaternion(frame.copy(prop.quaternion).invert()).lerp(offset.set(0,.042,-.209),strike)
    bone(bowLower,offset.set(0,-.82,-.19),nock,1)
    bone(bowUpper,offset.set(0,1.14,-.235),nock,1)
    arrow.visible=strike<.16
    offset.set(-.017,.048,.011);bone(arrow,nock,offset,nock.distanceTo(offset))
   }
   state.base.copy(prop.position).addScaledVector(axis,key==='spear'?-1.13:.06)
   state.tip.copy(prop.position).addScaledVector(axis,key==='spear'?1.758:.87)
  }
  for(let arm of arms){
   const {s,palm,upper,fore,thigh,shin,foot,thumb,knuckles}=arm
   thighTop.set(.117*s,0,0).applyQuaternion(skirt.quaternion).add(hip)
   let swingLeg=step*max(0,s*cos(phase))
   const ankle=field?foot.position:liftedAnkle.set(.201*s+.025*strike*s,.072+.19*swingLeg,-s*(.137+.161*stride*swing+.037*strike))
   if(kneel)ankle.z=mix(ankle.z,s===-1?.33:-.475,kneel)
   if(stance){
    const rear=s===1,shift=stance.letGo
    const travel=1-stance.rest, footPhase=rear?Math.max(0,travel*2-1):Math.min(1,travel*2)
    const plant=(rear?-1:1)*.155*Math.min(travel,1-travel)*2
    // Cancel approach motion at the support foot. Only lift the foot
    // that is travelling, with a second plant during the recoil.
    ankle.set(.157*s,.072+(rear?0:.047*stance.stepUp)+.04*Math.sin(PI*shift)+.045*Math.sin(PI*footPhase),
     plant+(rear?-.126-.085*stance.advance+.14*shift:.054+.228*stance.advance-.062*shift))
   }
   if(committed){
    // Travel in two half steps. For each plant, the foot moves exactly
    // opposite the 0.9 m approach that moves the model in world space.
    const u=strike,lead=s===-1
    const stepU=lead?max(0,2*u-1):min(1,2*u)
    const plant=(lead?.195:-.195)-.9*u+.9*stepU
    const up=.112*sin(PI*stepU)
    ankle.z=plant+(lead?.069:-.083)*sink
    ankle.x=s*(.194+.084*sink+.014*strike)
    ankle.y=.072+up
    swingLeg=.55*sin(PI*stepU)
   }
   // The sole centre sits 61 mm forward of the ankle. Transform the actual
   // abumi footbed from saddle space before solving the raised knee. The horse
   // supplies roll, pitch and yaw, including banking and ground slope.
   const saddleFrame=riding&&model.parent?.saddleFrame
   if(saddleFrame){
    foot.quaternion.copy(saddleFrame.quaternion)
    foot.rotateY(.074*s)
    ankle.set(.381*s,.764,.09).applyMatrix4(saddleFrame.matrix).sub(model.position)
    ankle.sub(offset.set(0,-.072,.061).applyQuaternion(foot.quaternion))
   }else if(riding)ankle.set(.3765*s,.274,.101)
   const knee=bend(thighTop,ankle,.413,.423,kneePole.set(s*(riding?.628+.03*sin(saddle-.51):.193),-.06,1))
   if(kneel>.01&&s===1)knee.lerp(offset.set(.191,.094,.102),kneel)
   bone(thigh,thighTop,knee,.413);bone(shin,knee,ankle,.423)
   if(arm.apron){
    arm.apron.position.copy(thighTop)
    // Hanging guards lag behind the thighs at push-off and settle by gravity.
    arm.apron.quaternion.identity().slerp(thigh.quaternion,.84)
    if(field){
     arm.apron.rotateX(s*.077*beat-.038*drive+.044*drive*sin(2*phase-.72+s*.31))
     arm.apron.rotateZ(s*(.023+.065*drive*(1+s*swing)+.051*strike))
    }else if(riding){
     arm.apron.rotateX(.094*sin(saddle-.82)-.028*sin(2*saddle-.93))
     arm.apron.rotateZ(s*(.066+.024*cos(saddle-.47)))
    }
    if(committed){
     arm.apron.rotateZ(s*(.12*sink+.07*sin(PI*cut)))
     arm.apron.rotateX(.045*s*sin(2*PI*cut)-.028*sweep)
    }
   }
   foot.position.copy(ankle)
   if(!field&&!saddleFrame)foot.rotation.set((s===1?kneel*.39:0)+swingLeg*.34,.195*s,0)
   // Orient fingers around the real hilt rather than moving the weapon to fit a pose.
   target.copy(s===-1?R:L)
   const release=max(open,raise)
   vertical.copy(axis)
   if(!grip&&weapon==='none'&&!riding)vertical.set(-s*.2,1,.19).normalize()
   // Fingers close from the edge side. The thumb opposes them on
   // the spine side, with the index consistently nearest the guard.
   if(bladeFrame)frame.copy(bladeFrame);else handFrame(frame,vertical)
   if(stance)frame.slerp(fingerQ.setFromEuler(fingerRotation.set(-.12,.29*s,-.09*s)),stance.letGo)
   x.set(1,0,0).applyQuaternion(frame);z.set(0,0,1).applyQuaternion(frame)
   if(release>0&&grip)target.addScaledVector(x,s*.078*release**1.55).addScaledVector(z,-.046*release)
   palm.position.copy(target)
   palm.quaternion.copy(frame)
   if(raise&&!grip)palm.rotateX(-.85*raise)
   if(thumb){
    knuckles[0].rotation.y=-s*mix(1.402,.23,release)
    knuckles[1].rotation.y=-s*mix(.493,.14,Math.sqrt(release))
    knuckles[2].rotation.y=-s*mix(1.17,.09,Math.sqrt(release))
    thumb.rotation.y=-1.08*s*Math.sqrt(release)
   }
   shoulder.set(.216*s,.452,0).applyQuaternion(body.quaternion).add(hip)
   wrist.copy(target).addScaledVector(x,s*.047).addScaledVector(z,-.054).addScaledVector(offset.set(0,1,0).applyQuaternion(frame),-.022)
   if(!thumb)wrist.lerp(target,.53)
   // The clavicle pivots forward and up with the reaching arm.
   const extent=wrist.distanceTo(shoulder)
   if(extent>.59)shoulder.lerp(wrist,min(committed?.101:field?.086:.058,extent-.59)/extent)
   if(grip&&release>.1&&extent>.657){
    const amount=min(1,release*1.5)*(extent-.657)
    const back=offset.subVectors(shoulder,wrist).setLength(amount)
    wrist.add(back);palm.position.add(back)
   }
   if(committed&&extent<.20)shoulder.z-=min(.082,.20-extent)
   const turn=stance?.19*stance.lift:riding?.091*sin(saddle-.82):committed?.106*sin(PI*cut):0
   const elbow=bend(shoulder,wrist,.314,.285,elbowPole.set((.79+turn)*s,-1,-.16))
   bone(upper,shoulder,elbow,.314)
   bone(fore,elbow,wrist,.285)
   // Roll fabric and sode around the humerus without changing the
   // elbow or grip. On horseback the wrist follows the fixed reins.
   if(detail){
    const flux=field?.102*drive*cos(phase-.37):riding?.063*sin(saddle-.72):0
    upper.rotateY(s*(.076+.135*block-.12*strike)+flux)
    fore.rotateY(s*(.11+.18*strike-.16*block)-.61*flux)
   }
  }
  return model
 }
 model.pose()
 return model
}
