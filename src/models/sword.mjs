// +Y runs along the tsuka toward the tip. +Z is the edge, +X a blade face.
// All positions in metres. Left and right refer to the wielder, not the camera.
import {Vector3,Quaternion,PerspectiveCamera,Euler,Matrix4} from '../../vendor/three/three.mjs'
const V=(...v)=>new Vector3(...v),sat=x=>Math.min(1,Math.max(0,x)),ease=x=>sat(x)**2*(3-2*sat(x)),mix=(a,b,t)=>a+(b-a)*t
const X=V(1,0,0),Y=V(0,1,0),Z=V(0,0,1)
// The two flanks swing in opposite directions. Keep +Z, the sharpened
// side, moving into the cut. The pursuer cuts downward from overhead.
export function fieldBlade(axis,yaw,rear){
 const edge=rear?V(0,-1,0).addScaledVector(axis,axis.y):V(axis.z,0,-axis.x).multiplyScalar(Math.sign(yaw))
 edge.normalize()
 return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(V().crossVectors(axis,edge),axis,edge))
}
export const sockets=[-.060,-.219]
export const arc=(pitch,bank=0)=>new Quaternion().setFromAxisAngle(Z,bank).multiply(new Quaternion().setFromAxisAngle(X,pitch))
const aim=(p,q,d)=>p.clone().addScaledVector(Y.clone().applyQuaternion(q),d)
export function duelPose(b,w,h){
 const t=b.t,i=b.i,fail=b.state==='miss',taken=b.state==='won'||b.state==='placed',end=b.state==='end'
 const diag=b.cut==='kesa',dir=b.dir||0
 const loss=fail?ease(b.anim/.12):0
 const p=fail?(b.lostRatio||0)*(1-loss):taken?mix(b.doneFrom??1,1,ease(b.anim/.096)):b.drawn??b.ratio??0
 const rest=1-ease((t+2.12)/1.12),rise=ease((t+1.63)/.85),wind=ease((t+1.39)/.76)
 // Accelerate the cut along the edge. Plant the leading foot with the descent.
 const strike=ease((t+.48)/.52),swing=strike,advance=ease((t+.55)/.59)
 const follow=fail?ease((b.anim-.03)/.38):0
 const active=sat(t/[.36,.32,.30,.28,.26][i])
 const release=end?1:taken?ease((b.anim-.135)/.795):0
 const open=end?1:.62*ease((p-.44)/.56)+(taken?.38*ease((b.anim-.08)/.086):0)
 const letGo=end?1:taken?ease((b.anim-.119)/.42):0
 const plane=diag?Math.atan(.29/.699)*wind:0
 const down=mix(strike,1,follow),sweep=mix(swing,1,follow)
 const bank=plane*(1-.21*p)
 const pitch=mix(mix(1.056,-.94,wind),1.063,sweep)+.157*active+.056*p+follow*(1.05-.18*active)
 const q=arc(pitch,bank)
 const lunge=advance*(1-letGo)
 const rootZ=-.31*rest-.085*(1-advance)-.14*letGo
 const x=diag?mix(-.183*rise,.107,down)+(.29/.699)*(.094*active+.145*p+.274*follow):0
 const y=mix(1.122+(.83-(diag?.036:0))*rise,1.217,down)-.094*active-.145*p-.274*follow
 const z=.502-.294*wind+.452*down+.134*p-.07*follow+.078*Math.sin(Math.PI*rise)
 const center=V(x+dir*.12*p,y,z+rootZ+.14*letGo)
 const grip=sockets.map(d=>aim(center,q,d))
 let point=q.clone()
 if(taken||end){
  // The guard stays in the fists until they have opened. Then pivot about
  // the caught blade, release it near the floor and settle it flat.
  const anchor=aim(center,q,b.along??.45)
  const dest=V(.315,.022+i*.009,1.18-i*.089)
  const lay=new Quaternion().setFromEuler(new Euler(Math.PI*.5,-Math.PI*.5,0,'YXZ'))
  const turn=end?1:ease((b.anim-.165)/.61)
  point.slerp(lay,turn).multiply(new Quaternion().setFromAxisAngle(Y,-Math.PI*.5*(end?1:ease((b.anim-.55)/.36))))
  anchor.lerp(aim(dest,lay,b.along??.45),release)
  center.copy(aim(anchor,point,-(b.along??.45)))
 }
 const forward=Y.clone().applyQuaternion(point),cross=X.clone().applyQuaternion(point)
 const cam=new PerspectiveCamera(w<h?61:51,w/h,.025,120)
 // Offset from the plane of the cut so the guard, both fists and the flat
 // remain distinguishable. Keep a stable horizon during the input window.
 const near=ease((t+.78)/.79)
 cam.position.set(.257-.133*rest-.16*release,1.485+.126*rise+.053*near,2.024+.55*rest+.36*rise*(1-near)+.216*p+.42*release)
 const middle=V(.107*(diag?1:0),1.217,.66).addScaledVector(Y.clone().applyQuaternion(arc(1.135,diag?Math.atan(.29/.699):0)),.46)
 const target=V(0,1.24+.49*rise,rootZ+.07).lerp(middle,near)
 target.y-=.203*p+.163*active+.22*follow
 target.z+=.13*p
 target.x+=dir*.11*p+(diag?.036*active+.063*p:0)
 target.lerp(V(0,.66,.68),release)
 cam.lookAt(target)
 cam.rotateX(near*(1-release)*Math.atan(.18*Math.tan(cam.fov*Math.PI/360)))
 cam.updateMatrixWorld(true)
 let hold=b.state==='hold'?ease(b.anim/.096):b.state==='pull'?1:taken?1-ease((b.anim-.575)/.225):0
 if(fail)hold=(b.lostHold||0)*(1-loss)
 const contact=aim(center,point,b.along??.46)
 const flat=point.clone().multiply(new Quaternion().setFromAxisAngle(X,-Math.PI/2))
 const hands=[-1,1].map(s=>{
  const span=Math.min(.279,(w<h?.234:.221)*w/h)
  const base=V(s*span*(1-.12*near+.3*loss),-.227+.016*near-.137*release-.069*loss,-.546-.11*release)
  base.applyQuaternion(cam.quaternion).add(cam.position)
  const pos=base.lerp(contact.clone().addScaledVector(cross,s*.00336),hold)
  // Approach from opposite sides even when the eye is off the cut plane.
  // Move out along the same normals before bringing the hands home.
  const gap=pos.clone().sub(contact).dot(cross)*s
  const clear=Math.max(0,.00336+(1-hold)*.118-gap)
  pos.addScaledVector(cross,s*clear*ease(hold/.43))
  const facing=cam.quaternion.clone().multiply(new Quaternion().setFromEuler(new Euler(-.22,s*.54,s*.21)))
  // Rotate clear of the blade before the last part of the closing motion.
  const orientation=facing.slerp(flat,ease(hold*1.45))
  return {pos,orientation,close:hold}
 })
 return {center,point,forward,cross,cam,hands,grip,frame:q,release,lunge,open,letGo,rootZ,
  body:{lift:rise*(1-strike),advance,rest,stepUp:Math.sin(Math.PI*advance),bank:plane,down,follow,letGo}}
}
export function blade(b,w,h){
 const {center,forward,cam}=duelPose(b,w,h)
 return [.22,.652].map(s=>{
  let p=center.clone().addScaledVector(forward,s).project(cam)
  return [(1+p.x)*w/2,(1-p.y)*h/2,p.z]
 })
}
export function along(b,x,y,w,h){
 const {center,forward,cam}=duelPose(b,w,h)
 const ray=V(2*x/w-1,1-2*y/h,.5).unproject(cam).sub(cam.position).normalize()
 const dc=cam.position.clone().sub(center),d=ray.dot(forward)
 return Math.max(.22,Math.min(.652,(dc.dot(forward)-d*dc.dot(ray))/Math.max(1e-8,1-d*d)))
}
// Never let the finger tolerance include the guard or the tsuka.
export function overGrip(b,x,y,w,h){
 const {center,forward,cam}=duelPose(b,w,h)
 const ray=V(2*x/w-1,1-2*y/h,.5).unproject(cam).sub(cam.position).normalize()
 const to=center.clone().sub(cam.position)
 if(to.clone().cross(ray).length()<.047)return true
 const f=ray.dot(forward)
 const offset=Math.min(0,Math.max(-.275,(f*to.dot(ray)-to.dot(forward))/Math.max(1e-8,1-f*f)))
 return to.addScaledVector(forward,offset).cross(ray).length()<.029
}
