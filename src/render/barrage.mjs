import {activeRange} from './upload.mjs'
// Instance every shaft and its fletching, including arrows left in the earth.
import * as T from '../../vendor/three/three.mjs'
import {arrows} from './opening.mjs?v=field6'
import {arrowPose,clamp} from '../core/sim.mjs?v=field3'
import {V} from './land.mjs?v=field6'
const up=V(0,1,0)
const {sin}=Math
export function barrage(scene){
 const flight=arrows(scene,512)
 const sparks=new T.InstancedMesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial({color:0xff7721}),512)
 const glow=new T.InstancedMesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial({color:0xffdc77}),512)
 for(let m of [sparks,glow]){m.frustumCulled=false;scene.add(m)}
 const lines=new T.BufferGeometry(),points=new T.BufferAttribute(new Float32Array(512*6),3)
 lines.setAttribute('position',points)
 const trails=new T.LineSegments(lines,new T.LineBasicMaterial({color:0xffedb8,transparent:true,opacity:.46,depthWrite:false}))
 trails.frustumCulled=false;scene.add(trails)
 const obj=new T.Object3D(),v=V(),p=new Float64Array(6)
 // Fire arrows have a second pair of instanced meshes. Prime those
 // pipelines in the same scissored pass as the ordinary arrow shafts.
 const envelope=new T.Sphere()
 function draw(r,dust,start,inView,frustum){
  let streaks=0
  flight.count=sparks.count=glow.count=0
  if(!start)for(const e of r.shots){
   if(!e.arrows||e.age<0)continue
   for(let i=0;i<e.arrows.length;i++){
    const a=e.arrows[i]
    // A landed rain shaft is fixed. Skip the pose, transforms and fire
    // particles once its entire length is outside the chase camera.
    if(a.rain&&e.age>=a.arrival&&inView&&!inView(a.x,a.d,1.8))continue
    if(flight.count>=512||!arrowPose(a,e.age,p))continue
    const dx=p[3]-p[0],dy=p[4]-p[1],dz=p[5]-p[2]
    const air=e.age<a.arrival,age=e.age-a.arrival
    // Bound the whole arrow from its tip through the end of its trail.
    // Preserve impact dust independently of the clipped shaft.
    const tail=air?(a.rain?1.38:1.92):0
    if(!air&&a.rain&&age<.27&&i%4===0)dust(a.x,a.ground+.06+age*.54,-a.d,.056+age*.48)
    if(frustum){
     const along=(1+tail)*.5
     envelope.center.set(p[0]+along*dx,p[1]+along*dy,-p[2]-along*dz)
     // 1.04m segment plus the tip, fletching and tallest flame.
     envelope.radius=1.04*along+.5
     if(!frustum.intersectsSphere(envelope))continue
    }
    // Shorten only embedded shafts between the tracking camera and
    // the fallen farmer. Flying arrows still use the original trajectory.
    const clear=r.defeated&&!air&&p[2]<r.d+.38&&Math.abs(p[0]-r.x)<1.78
     ?1-.85*clamp(r.defeated.f.age/.44):1
    const length=air?1.16:clear*(1-.24*clamp(age*6))
    obj.position.set(p[0]+.45*clear*dx,p[1]+.45*clear*dy,-p[2]-.45*clear*dz)
    obj.quaternion.setFromUnitVectors(up,v.set(-dx,-dy,dz).normalize())
    obj.scale.set(1.38,length,1.38);obj.updateMatrix();flight.setMatrixAt(flight.count++,obj.matrix)
    if(air){
     points.setXYZ(streaks++,p[3],p[4],-p[5])
     points.setXYZ(streaks++,p[3]+tail*dx,p[4]+tail*dy,-p[5]-tail*dz)
    }
    if(e.k===13&&(air||age<1.6)){
     const s=(air?.061:.084)*(1+.27*sin(i*12.55+r.time*34))*(1-clamp((age-1.2)*2.5))
     if(!air)obj.rotation.set(0,0,sin(i+r.time*5)*.15)
     obj.position.set(p[0]+dx*.09,p[1]+dy*.09,-p[2]-dz*.09)
     obj.scale.set(s,s*3.7,s);obj.updateMatrix();sparks.setMatrixAt(sparks.count++,obj.matrix)
     obj.scale.set(.74*s,2.2*s,.74*s);obj.position.y+=s*.78;obj.updateMatrix();glow.setMatrixAt(glow.count++,obj.matrix)
    }
   }
  }
  for(const m of [flight,sparks,glow]){
   m.visible=m.count>0
   if(m.visible)activeRange(m.instanceMatrix,m.count)
  }
  lines.setDrawRange(0,streaks);trails.visible=streaks>0;activeRange(points,streaks)
 }
 draw.prepare=()=>{
  obj.position.set(0,0,-1)
  obj.scale.setScalar(.01)
  obj.updateMatrix()
  for(const m of [sparks,glow]){
   m.visible=true;m.count=1;m.setMatrixAt(0,obj.matrix)
   activeRange(m.instanceMatrix,1)
  }
 }
 return draw
}
