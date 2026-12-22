import * as T from '../../vendor/three/three.mjs'

// Model space in metres. Positive Z is behind the farmer. The same articulated
// skeleton drives the garment surfaces and the body volumes used by the game.
const PI=Math.PI, TAU=2*PI, sin=Math.sin,cos=Math.cos
const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
const q=(x=0,y=0,z=0)=>new T.Quaternion().setFromEuler(new T.Euler(x,y,z,'YXZ'))
const sat=x=>Math.max(0,Math.min(1,x)), mix=(a,b,u)=>a+(b-a)*u
function smooth(t){t=sat(t);return t*t*(3-2*t)}
const between=(a,b,t)=>a.clone().lerp(b,t)
// Metric stride. The supporting foot counters the distance travelled
// by the root. Return through a high heel, knee drive and a soft landing.
export const strideRate=2.08
function curve(x,rows){
 let j=1
 while(j<rows.length-1&&x>rows[j][0])j++
 const [a,b,c]=rows[j-1],[d,e,f]=rows[j],u=sat((x-a)/(d-a))
 return mix(b,e,u*u*(3-2*u))+(d-a)*u*(1-u)*(c*(1-u)-f*u)
}
const reachKeys=[[0,.38,2.26],[.21,.59,0],[.52,.07,-2.42],[.84,-.486,0],[1,-.38,2.26]]
const riseKeys=[[0,0,0],[.3,.394,0],[.70,.128,-.49],[1,0,0]]
const pitchKeys=[[0,.49,1.75],[.25,1.02,0],[.75,-.21,0],[1,-.10,.91]]
const spinKeys=[[0,0,0],[.17,.225,1.45],[.41,.555,1.42],[.66,.867,1.03],[.88,1,0]]
// Elbow/knee on a two-link chain. Resolve the bend in the plane chosen
// by the pose, without scaling the limbs when the target comes closer.
const reachAxis=v()
function hinge(root,joint,end,l1,l2,pole){
 const dir=reachAxis.subVectors(end,root)
 let d=Math.max(.00001,dir.length())
 dir.divideScalar(d)
 const reach=Math.min(l1+l2-.0005,Math.max(Math.abs(l1-l2)+.014,d))
 if(reach!==d)end.copy(root).addScaledVector(dir,reach)
 const along=(l1*l1-l2*l2+reach*reach)/(2*reach)
 pole.addScaledVector(dir,-dir.dot(pole)).normalize()
 joint.copy(root).addScaledVector(dir,along).addScaledVector(pole,Math.sqrt(Math.max(0,l1*l1-along*along)))
}
// Start in the actual hit pose, including mid-jump and mid-roll. Impulse
// leads with the ribs; the near knee folds first, then palm and shoulder
// take the weight. The pelvis advances as the trailing foot comes loose.
function collapse(s,{u,side,barrier}){
 const {hips,spine,headRot,hipRot,armBase,head,legs}=s
 const bend=smooth(u/.54),drop=smooth((u-.36)/.47)
 const hit=smooth(u/.17)*(1-smooth((u-.17)/.34))
 const roll=side*(barrier?1.47:.57),yaw=roll*smooth(u/.71)
 const rebound=.037*Math.sin(PI*sat((u-.83)/.17))
 const rotate=(x,y,z)=>v(x,y,z).applyQuaternion(q(0,yaw))
 const groundY=.184+rebound
 hips.lerp(rotate(0,mix(.544,groundY,drop),-.19-.19*drop),bend)
 hips.x-=side*(.064*hit+.108*bend)
 if(barrier)hips.z+=.26*bend
 const fold=smooth(u/.57)
 spine.slerp(q(-.56-1.012*drop,yaw,-side*(.14+.06*drop)),fold)
 spine.premultiply(q(.15*hit,side*.19*hit,side*.22*hit))
 hipRot.slerp(q(-.22-1.29*drop,yaw,-side*.11),bend)
 headRot.slerp(q(-.4-.97*drop,yaw+side*.26,-side*(.13+.96*drop)),fold)
 const local=(x,y,z)=>v(x,y,z).applyQuaternion(spine).add(hips)
 const anchor=smooth(u/.26)
 armBase.lerp(local(0,.496,-.006),anchor)
 head.lerp(local(.009*side,.652,-.041-.051*drop),anchor)
 for(const l of legs){
  const {i,socket,ankle,knee,shoulder,elbow,wrist}=l
  const near=i===-side
  const plant=smooth((u-(near?.015:.103))/.44)
  const trail=smooth((u-(near?.46:.36))/.47)
  const kneePole=knee.clone().sub(socket)
  socket.lerp(v(i*.099,0,0).applyQuaternion(hipRot).add(hips),anchor)
  const heel=rotate(i*(near?.19:.13),0,mix(.48,near?.74:.85,trail)).add(hips)
  heel.y=.094+.075*sin(PI*trail)
  ankle.lerp(heel,plant)
  kneePole.lerp(rotate(i*(.23+.85*trail),-.18-.08*trail,-1+trail),plant)
  hinge(socket,knee,ankle,.445,.444,kneePole)
  const catchHand=smooth((u-(near?.10:.21))/.44)
  const armPole=elbow.clone().sub(shoulder)
  shoulder.lerp(local(i*.196,.47,0),anchor)
  // One arm reaches ahead, the other folds beside the chest.
  const palm=rotate(i*(near?.385:.322),0,near?-.31:-.075).add(shoulder)
  palm.y=Math.max(.052,shoulder.y-.379+.14*hit)
  wrist.lerp(palm,catchHand)
  armPole.lerp(rotate(.71*i,-.36,.52),catchHand)
  hinge(shoulder,elbow,wrist,.297,.255,armPole)
  l.brace=catchHand
  l.sole=q(.04,yaw-i*1.34*trail,-i*1.15*trail)
  l.plant=plant
 }
 s.still=mix(s.still,1,anchor);s.tuck*=1-anchor;s.rollAngle*=1-anchor
 s.fallYaw=yaw
}
// Form zero is the reference dodge used by the simulation. All alternatives
// share its take-off, landing and recovery. Targets are in the torso's local
// frame. The final two-bone solve still fixes elbow and knee lengths.
const leaps=[
 null,
 // left knee leads, both knees up, arms spread, split stride
 [[.14,.32,-.24,.13, .19,.6,.09],[.13,.13,.39,.76, .18,.31,-.46]],
 [[.17,.37,-.25,.27, .42,.19,-.25],[.17,.37,-.25,.27, .42,.19,-.25]],
 [[.25,.17,.23,.74, .71,.5,-.02],[.25,.23,.09,.65, .71,.5,-.02]],
 [[.21,.22,.41,.93, .38,.78,-.37],[.17,.26,-.39,.02, .49,.23,.27]]
]
const guards=[
 null,
 [[.41,.68,-.31],[.19,.18,.32]],
 [[.18,.19,.32],[.44,.66,-.32]],
 [[.07,.69,-.31],[.13,.52,-.4]],
 [[.64,.29,.09],[.64,.29,.09]]
]
// Shoulder lead, axial bank, timing offset, ankle stagger, hand spread.
const rolls=[[1,.185,0,0,0],[-1,-.38,.031,.105,.032],
 [1,.50,-.032,-.114,.055],[0,0,.044,0,-.072],[-1,-.56,-.044,-.088,.08]]
function skeleton({time=0,form=0,phase=0,action=-1,t=0,low=0,jump=0,turn=0,standby=0,fall=null}={}){
 const rolling=action===0
 // At the shells' call the farmer braces on staggered feet. The same joints
 // interpolate into his first stride, with no change to the running clock.
 const still=standby?smooth(standby):0
 const breath=still?sin(3.07*time+.25):0
 const shift=still?sin(1.86*time-.72):0
 const tuck=rolling?smooth(t/.172)*smooth((.88-t)/.222):0
 const dive=rolling?smooth(t/.119)*smooth((.304-t)/.112):0
 const spring=action===1?smooth(t/.25)*smooth((.852-t)/.263):0
 const back=action===2?smooth(t/.075)*smooth((.8-t)/.22):0
 const bob=(.022-.041*cos(phase*2-.12))*(1-low)*(1-spring)
 const sway=sin(phase-.18)*.137
 const [lead,bank,delay,stagger,spread]=rolls[form]
 const rollAngle=rolling?-TAU*curve(t+delay*tuck,spinKeys):0
 const rot=q(rollAngle,form?bank*.48*tuck:0,bank*tuck*sin(rollAngle))
 const lean=-.254-low*.865+.46*back-.135*spring-.15*dive+.025*sin(2*phase-.38)
 const spine=q(lean,(sway-.08*turn)*(1-tuck),(.09*turn-.035*cos(phase))*(1-tuck))
 const hipRot=q(-.086-low*.24,-sway*.60*(1-tuck),.016*cos(phase))
 const hips=v(.029*cos(phase),.867+bob-.306*low-.098*back+jump,low*.145)
 const local=(x,y,z)=>v(x,y,z).applyQuaternion(spine).add(hips)
 if(still){
  hips.lerp(v(.011+.015*shift,.848+.005*breath+.004*shift,-.029+.024*shift),still)
  spine.slerp(q(-.159+.013*breath+.019*shift,.147+.021*shift,-.029+.011*breath),still)
  hipRot.slerp(q(-.086,-.128,.01*shift),still)
 }
 if(form&&spring){
  spine.multiply(q([0,-.1,-.21,.14,-.09][form]*spring,[0,.27,0,-.16,-.34][form]*spring,
   [0,.12,0,-.11,-.16][form]*spring))
 }
 if(form&&back){
  // Sidestep under the left/right arm, cover the face, or skid low.
  const side=form===1?1:form===2?-1:0
  const catchStep=back*smooth(t/.16)
  hips.x+=side*.064*catchStep
  hips.y-=(form===4?.128:form===3?.08:.042)*catchStep
  spine.multiply(q((form===4?-.42:form===3?-.25:-.12)*catchStep,
   side*.46*catchStep,-side*.19*catchStep))
  hipRot.multiply(q(0,-side*.15*catchStep,0))
 }
 const armBase=local(0,.496,-.006),head=local(0,.665,-.045)
 const legs=[]
 for(let i of [-1,1]){
  let ph=phase+(i<0?PI:0)
  // Stance follows ground speed. Swing starts by lifting the trailing heel.
  const cycle=Math.atan2(sin(ph),cos(ph)),plant=.38*strideRate
  const f=cycle< -plant?cycle+TAU:cycle
  const swing=sat((f-plant)/(TAU-2*plant))
  const z=(f<=plant?f/strideRate:curve(swing,reachKeys))*(1-.30*low-.29*back)
  const lift=curve(swing,riseKeys)*(1-.58*back-.57*low)
  let angle=(f<=plant?.49*smooth((f-.14)/.65)-.10*smooth((-f-.2)/.59):curve(swing,pitchKeys))*(1-.52*back)
  const heel=Math.max(0,.084*cos(angle)+Math.abs(sin(angle))*(angle>0?.191:.084)-.084)
  const ankle=v(i*(.098+.044*back+.02*lift),.084+heel+lift+jump,z+.034-.076*angle-.062*angle*angle)
  const leap=spring&&leaps[form]?.[i>0?1:0]
  if(leap){
   ankle.lerp(v(i*leap[0],.084+jump+leap[1],leap[2]),spring)
   angle=mix(angle,leap[3],spring)
  }else{
   ankle.lerp(v(i*.136,.084+jump+(i>0?.245:.151),i>0?-.165:.398),spring)
   angle=mix(angle,i>0?.15:.78,spring)
  }
  if(form===4)ankle.x+=i*.071*back
  if(still){
   ankle.lerp(v(i*.142,.084,i*.156+.017),still)
   angle*=1-still
  }
  const socket=v(i*.099,0,0).applyQuaternion(hipRot).add(hips)
  const knee=v()
  hinge(socket,knee,ankle,.445,.444,v(i*(.085+.45*low),0,-1))
  let shoulder=local(i*.201,.471,0)
  let armAngle=-i*sin(phase-.19)*(.94-.4*low)+.145-.12*low-.04*back
  let elbow=shoulder.clone().add(v(i*.066,-.293*cos(armAngle),.293*sin(armAngle)))
  let bend=armAngle-1.38+.22*sin(armAngle)+.33*low
  let wrist=elbow.clone().add(v(-i*.043,-.253*cos(bend),.253*sin(bend)))
  if(leap){
   elbow.lerp(local(i*.43,.23,leap[5]*.45),spring)
   wrist.lerp(local(i*leap[4],leap[5],leap[6]),spring)
  }else if(spring){
   elbow.lerp(local(.25*i,.32,i*.28),spring)
   wrist.lerp(local(.226*i,.35+.21*i,i*.28-.19),spring)
  }
  if(form&&back){
   const [x,y,z]=guards[form][i>0?1:0]
   const reach=back*smooth(t/.138)
   elbow.lerp(local(i*.39,.28,-.12),reach)
   wrist.lerp(local(i*x,y+.038*sin(phase)*i,z),reach)
  }
  elbow.lerp(local(i*.244,.339,-.24),dive)
  wrist.lerp(local(i*.246,.338,-.524),dive)
  if(still){
   let elbowPitch=.267-i*.288+.04*breath
   let forePitch=elbowPitch-.641-.08*i+.037*shift
   const joint=shoulder.clone().add(v(i*.071,-.29*cos(elbowPitch),.29*sin(elbowPitch)))
   elbow.lerp(joint,still)
   wrist.lerp(joint.add(v(-i*.036,-.249*cos(forePitch),.249*sin(forePitch))),still)
  }
  hinge(shoulder,elbow,wrist,.297,.255,elbow.clone().sub(shoulder).add(v(.045*i,-.06,.04)))
  legs.push({i,socket,knee,ankle,angle,shoulder,elbow,wrist})
 }
 const headRot=q(lean*.156-.046-.014*sin(phase*2-.79),-turn*.27-.034*sin(phase-.51),turn*.088)
 if(still)headRot.slerp(q(-.032+.021*breath,.055*shift-.024,-.019*shift),still)
 if(rolling){
  // Blend around the pelvis. Rotating about the ground throws the
  // upper body forward on entry and snaps it back on recovery.
  const pivot=hips.clone()
  hips.set(0,-.214*tuck,.097*tuck)
  const relative=(pt,target)=>pt.sub(pivot).lerp(target,tuck).add(hips)
  relative(armBase,v(.027*lead,.385,-.015))
  relative(head,v(.075*lead,.413,-.202))
  spine.slerp(q(-.061,.15*lead,-.104*lead),tuck)
  hipRot.slerp(q(.29),tuck)
  headRot.slerp(q(-1.02,.34*lead,.085*lead),tuck)
  for(const l of legs){
   const i=l.i
   relative(l.socket,v(i*.101,0,0))
   relative(l.ankle,v(i*(.145+.3*spread),-.102+.021*i*lead,-.173+i*stagger))
   l.angle=mix(l.angle,-1.04,tuck)
   relative(l.shoulder,v(i*.195,.372-.036*i*lead,-.01))
   relative(l.wrist,v(i*(.216+spread),.186+i*stagger,-.354).lerp(v(i*(.237+spread),.493-.038*i*lead,-.472+i*stagger*.45),dive))
   hinge(l.socket,l.knee,l.ankle,.445,.444,v(i*(.085+.19*tuck),.49*tuck,-1))
   const pole=l.elbow.clone().sub(pivot).add(hips).sub(l.shoulder)
   pole.lerp(v(i*.42,-.26+.86*dive,.03),tuck)
   hinge(l.shoulder,l.elbow,l.wrist,.297,.255,pole)
  }
  // Rotate the tucked silhouette around its centre, then correct for support.
  const points=[hips,armBase,head,...legs.flatMap(l=>[l.socket,l.knee,l.ankle,l.shoulder,l.elbow,l.wrist])]
  for(const p of points)p.applyQuaternion(rot)
  let minY=Math.min(hips.y-.144,head.y-.13,armBase.y-.155,...legs.flatMap(l=>[l.elbow.y-.061,l.wrist.y-.067,l.shoulder.y-.093,l.knee.y-.077,l.ankle.y-.09]))
  for(const l of legs){
   const a=rollAngle-l.angle
   const footY=-.084*cos(a)+.055*sin(a)-.142*Math.abs(sin(a))
   minY=Math.min(minY,l.ankle.y+footY)
  }
  const offset=-minY
  for(const p of points)p.y+=offset
  for(const a of [spine,hipRot,headRot])a.premultiply(rot)
 }
 const pose={hips,head,headRot,armBase,spine,hipRot,legs,tuck,turn,rollAngle,time,phase,still,low}
 if(fall?.u>0)collapse(pose,fall)
 return pose
}

export function colliders(p){
 const {head,hips,armBase,legs,tuck}=skeleton(p)
 const sphere=(a,r)=>[a.x,a.y,a.z,r]
 const parts=[sphere(head,.132),sphere(armBase,.145),sphere(between(hips,armBase,.6),.154),sphere(between(hips,armBase,.29),.143),sphere(hips,.142)]
 for(const {socket,knee,ankle,shoulder,elbow,wrist} of legs){
  parts.push(sphere(socket,.085),sphere(between(socket,knee,.55),.1),sphere(knee,.078),sphere(between(knee,ankle,.5),.061),sphere(ankle,.084),sphere(shoulder,.098),sphere(elbow,.058),sphere(wrist,.055))
 }
 return parts
}

// Ring lofts, bent cords and cloth edging share indexed geometry per body part.
const shirt=0x35495f,blue=0x47596b,hem=0x9f9984,pants=0x364955
const straw=0xad8959,rope=0x805d39,twine=0xd3b781
const skin=0x9e6847,lit=0xc18c68,dark=0x63382b,hair=0x191718
const palette=new Map(),scratchTone=new T.Color()
function tone(col,f){
 if(!palette.has(col))palette.set(col,new T.Color(col))
 return scratchTone.copy(palette.get(col)).multiplyScalar(f)
}
function geo(){
 let positions=[],indices=[],colors=[],uv=[],seed=217,strap,loop
 function noise(){seed=(seed*16807)%2147483647;return seed/2147483647}
 const add=(x,y,z,c,u=0,t=0)=>{
  positions.push(x,y,z)
  colors.push(c.r,c.g,c.b)
  uv.push(u,t)
 }
 function connect(prev,cur,n){
  for(let j=0;j<n;j++){
   let k=(j+1)%n
   indices.push(prev+j,prev+k,cur+j,prev+k,cur+k,cur+j)
  }
 }
 // Each row is [height,radiusX,radiusZ,centreZ,brightness,centreX]
 function loft(rows,col,n=12,wave){
  let prev,cap
  rows.forEach(([y,rx,rz,z=0,m=1,x=0],r)=>{
   let base=positions.length/3
   // Close pointed ends with one vertex and a fan.
   const tip=!wave&&rx+rz<1e-8
   for(let j=0;j<(tip?1:n);j++){
    let a=j*TAU/n
    let [dx,dy,dz,f]=wave?wave(a,r,j,y):[0,0,0,1]
    // Cylindrical seam goes under the front overlap, away from the follow camera.
    let thread=(j/n+.5)%1,c=tone(col,m*f*(.89+noise()*.206))
    if(col===skin||col===lit){
     // Earth, bruising and subtle sun-darkening around the joints.
     const patina=.072*cos(5*a+y*43)+.052*sin(3*a-24*y)+.071*(noise()-.5)
     const toneShift=.22*sin(2*a+11*y)+.081*cos(13*a-103*y)+patina*.86
     const dust=sat(1.39*sin(8*a+31*y)*cos(123*y-3*a)-.52)
     c.r*=1+toneShift-.31*dust;c.g*=1+.91*toneShift-.16*dust
     c.b*=1+.67*toneShift-.55*patina-.085*dust
    }
    if(col===shirt||col===blue||col===pants){
     // Dust collects on edges, sweat deepens the indigo under folds.
     let grit=sat((1-m)*.53+.61*noise()-.41+.16*sin(5*a+y*25))
     const mud=sat(.22+grit+sin(7*a+y*23)*.33)*sat(-y*6.4-.42)
     c.r+=grit*.042+mud*.126;c.g+=grit*.027+mud*.055;c.b*=1-.21*grit-.28*mud
    }
    add(x+rx*sin(a)+dx,y+dy,z+rz*cos(a)+dz,c,thread,y)
   }
   if(r){
    if(cap||tip)for(let j=0;j<n;j++){
     const k=(j+1)%n
     if(cap)indices.push(prev,base+k,base+j)
     else indices.push(prev+j,prev+k,base)
    }
    else connect(prev,base,n)
   }
   prev=base;cap=tip
  })
 }
 function bead(x,y,z,rx,ry,rz,c,n=8){
  const rings=[]
  const lines=n>8?5:n>6?4:3
  for(let j=0;j<=lines;j++){let a=j*PI/lines-PI/2;rings.push([y+ry*sin(a),rx*cos(a),rz*cos(a),z,.84+.18*cos(a),x])}
  loft(rings,c,n)
 }
 function cord(line,width,col,n=5){
  let path=line.map(p=>new T.Vector3(...p)),u,prev
  for(let i=0;i<path.length;i++){
   let p=path[i],d=path[Math.min(i+1,path.length-1)].clone().sub(path[Math.max(i-1,0)]).normalize()
   if(!u)u=Math.abs(d.y)<.85?v(0,1,0):v(1)
   let w=d.clone().cross(u).normalize()
   u=w.clone().cross(d).normalize()
   let base=positions.length/3
   for(let j=0;j<n;j++){
    let r=Array.isArray(width)?width[i]:width,a=j*TAU/n
    let pt=p.clone().addScaledVector(u,cos(a)*r).addScaledVector(w,sin(a)*r)
    add(pt.x,pt.y,pt.z,tone(col,.9+.2*noise()),j/n,i*.07)
   }
   if(i)connect(prev,base,n)
   prev=base
  }
 }
 // Flat tape stitched to the upper garment, with rounded edges where
 // the shoulder carries most of the load. The rear face follows the fold.
 function tape(path){
  for(let j=0;j<path.length;j++){
   const [x,y,z]=path[j],k=positions.length/3
   for(let h=-2;h<=2;h++){
    const t=h*.5
    const c=tone(h===-2?0x402e20:h===2?0xb29969:0x765338,.51+.48*noise()+.21*sin(j*3+t))
    add(x+.018*t,y-.014*t,z+.015-.006*t*t,c,.5+.074*t,y)
   }
   if(j)for(let i=k-5;i<k-1;i++)indices.push(i,i+5,i+1,i+1,i+5,i+6)
   strap=k+2 // centre of the last row bears the bag
  }
 }
 // Boro repair. Sample the actual cut of the back so the patched cloth,
 // seam and running stitches stay attached across the shoulder blades.
 function darn(){
  function surface(j,r,h){
   const k=3*(r*32+(j+32)%32)
   return [positions[k],positions[k+1],positions[k+2]+h]
  }
  for(let r=10;r<=13;r++){
   for(let j=-4;j<=-1;j++){
    const [x,y,z]=surface(j,r,.004)
    const k=positions.length/3
    add(x,y,z,tone(0x536774,.57+.51*noise()),x,y)
    if(r>10&&j>-4)indices.push(k-5,k-4,k-1,k-4,k,k-1)
   }
  }
  for(let j=-4;j<=-1;j++){
   let path=[]
   for(let r=10;r<=13;r++)path.push(surface(j,r,.006))
   if(j===-4||j===-1)cord(path,.0026,0x364552,3)
   for(let k=0;k<3;k++){
    const start=path[k],end=path[k+1]
    const thread=u=>start.map((p,h)=>mix(p,end[h],u))
    if(noise()>.14)cord([thread(.12),thread(.58)],.0022,0xb6aa87,3)
   }
  }
  // A row of heavier diagonal repairs crosses the worn vertical seam.
  for(let j=-4;j<-1;j++)for(const r of [11,12]){
   const a=surface(j,r,.007),b=surface(j+1,r,.007)
   cord([[a[0]+.005,a[1]-.004,a[2]],[b[0]-.005,b[1]+.005,b[2]]],.0024,0x9e9176,3)
  }
  for(let r of [10,13])cord([-4,-3,-2,-1].map(j=>surface(j,r,.006)),.003,0x576465,3)
  cord([8,9,10,11,12,13,14,15,16,17].map(r=>surface(0,r,.002)),.0034,0x243847,4)
  // A second, sun-bleached layer of linen patches the load-bearing
  // shoulder. The turned seam uses the same cut as the underlying cloth.
  for(let r=14;r<=17;r++)for(let j=-7;j<=7;j++){
   const [x,y,z]=surface(j,r,.005)
   const k=positions.length/3,f=Math.abs(j/7)
   add(x*(1+.036*f),y-.026*f*(17-r)/3,z,
    tone(r===14?0x5a6771:0x475e72,(.7+.5*noise())*(1-.35*f)*(j===0?.61:1)),x*1.5,y)
   if(r>14&&j>-7)indices.push(k-16,k-15,k-1,k-15,k,k-1)
  }
  const edge=j=>{
   const [x,y,z]=surface(j,14,.008),f=Math.abs(j/7)
   return [x*(1+.036*f),y-.026*f,z]
  }
  cord(Array.from({length:15},(_,j)=>edge(j-7)),.0043,0x2b3b48,4)
  for(let j=-7;j<7;j++){
   const a=edge(j),b=edge(j+1)
   const needle=t=>[mix(a[0],b[0],t),mix(a[1],b[1],t)+.005,mix(a[2],b[2],t)+.002]
   if(j!==1&&j!==2)cord([needle(.1),needle(.68)],.0019,j%3?0x998b73:0xc1af93,3)
  }
 }
 function keeper(){
  // Capture a centre vertex of the loop on the actual deforming belt.
  loop=positions.length/3
  bead(.121,.08,.117,.016,.015,.017,0x4c3628,6)
  cord([[.114,.117,.096],[.126,.086,.117],[.121,.065,.117],[.11,.043,.124]],.009,twine,5)
 }
 // Bind loose threads and a folded, undyed selvage to the actual torn
 // opening. The reverse edge lifts clear of the skin as the arm swings.
 function cuff(n,i){
  const ring=positions.length/3-12*n
  for(let j=0;j<n;j++){
   const p=3*(ring+j),x=positions[p],y=positions[p+1],z=positions[p+2]
   const start=positions.length/3
   const faded=.56+.15*sin(7*j)+.14*noise()
   add(1.011*x,y+.015,1.012*z,tone(0x6a726e,faded),j/n,y)
   add(1.021*x,y-.003,1.029*z,tone(0xb39b72,faded),j/n,y-.014)
   add(.967*x,y-.007,.967*z,tone(0x726049,faded),j/n,y-.016)
   const next=start+(j===n-1?3-3*n:3)
   for(let r=0;r<2;r++)indices.push(start+r,start+r+1,next+r,next+r,start+r+1,next+r+1)
  }
  for(let j=0;j<n;j+=2){
   const p=3*(ring+j),x=positions[p],y=positions[p+1],z=positions[p+2]
   const h=.011+.042*noise()
   cord([[x,y,z],[x*1.048,y-h*.38,z+.005],[x+.01*i,y-h,z+.016]],[.003,.002,.0001],j%4?0x958466:0x717570,3)
  }
 }
 function finish(mat){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(indices);g.computeVertexNormals()
  const m=new T.Mesh(g,mat)
  if(strap!==undefined)m.userData.strap=strap
  if(loop!==undefined)m.userData.loop=loop
  m.castShadow=true;m.receiveShadow=true
  return m
 }
 return {loft,bead,cord,finish,noise,darn,tape,keeper,cuff}
}
function fabric(a,i,j,y){
 // Bias dark creases to the troughs and thin highlights to their shoulders.
 const pleat=7*a+.82*sin(12*y)-.4*sin(5*a+24*y)
 const f=.008*sin(pleat)+.005*sin(11*a-7*y)+.0055*cos(41*y+3*a)
 return [sin(a)*f,.007*sin(a*3+y*8),cos(a)*f,.96+f*25-.21*sat(-cos(pleat)*2+.1)]
}
function weave(){
 const w=128,pixels=new Uint8Array(w*w*4)
 // Uneven indigo dye, ochre dust and short fibres on woven hemp.
 let seed=976431
 const grain=()=>((seed=seed*48271%2147483647)/2147483647)-.5
 const lattice=Float32Array.from({length:256},grain)
 const cell=(u,v)=>lattice[(u&15)+16*(v&15)]
 function cloud(x,y){
  const u=x|0,h=y|0,t=smooth(x-u)
  return mix(mix(cell(u,h),cell(u+1,h),t),mix(cell(u,h+1),cell(u+1,h+1),t),smooth(y-h))
 }
 for(let i=0;i<w*w;i++){
  let x=(i%w)*2,y=Math.floor(i/w)*2
  let stain=cloud(x/16,y/16)+.5*cloud(x/8,y/8)+.3*cloud(x/4,y/4)
  let dust=sat(stain+.39*grain()-.122)
  let fibre=grain()*59+grain()*33+((x%4<2)===(y%4<2)?12:-12)
  const thread=cloud(x/2,y/32)*33+cloud(x/32,y/2)*23
  let dye=193+stain*134+fibre+thread
  pixels[i*4]=Math.max(0,Math.min(255,dye+90*dust))
  pixels[i*4+1]=Math.max(0,Math.min(255,dye+16*dust))
  pixels[i*4+2]=Math.max(0,Math.min(255,dye-94*dust))
  pixels[i*4+3]=255
 }
 let tex=new T.DataTexture(pixels,w,w,T.RGBAFormat)
 tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(2,2.7)
 tex.generateMipmaps=true;tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;tex.needsUpdate=true
 return tex
}
const jacketSides=32,jacketLayers=[
 [-.054,.122,.089,.004,.54],[-.033,.184,.13,.004,.7],[.016,.179,.139,.005,.95],
 [.055,.164,.123,.006,.57],[.099,.156,.12,0,.65],[.135,.168,.129,.006,.89],
 [.153,.182,.132,.011,.87],[.178,.174,.121,.007,.75],[.209,.19,.128,.012,1],
 [.232,.176,.128,.011,.82],[.258,.178,.136,.008,1.04],[.311,.183,.14,.003,1.01],
 [.368,.199,.146,-.002,1.09],[.403,.214,.144,0,1.06],[.44,.227,.136,.004,1.1],
 [.472,.233,.119,.013,1.15],[.495,.216,.114,.011,1.13],[.531,.153,.104,.012,1.15],
 [.555,.109,.098,.008,.82],[.558,.075,.063,.005,.7]
]
function makeJacket(d){
 const {loft,cord,bead}=d
 loft(jacketLayers,shirt,jacketSides,(a,r,j,y)=>{
  const b=fabric(a,r,j,y)
  b[1]+=.016*sin(a*2+4*y)+.009*sin(16*y)*cos(5*a)
  if(r<=2)b[1]-=.018*(j%4)+.01*sin(7*j)
  if(r>5&&r<18){
   // Shoulder blades pull long diagonal folds down to the knotted belt.
   const dart=Math.abs(sin(a))*.12+y-.26
   const pull=.5+.5*cos(66*dart+2*sin(2*a))
   const crease=.007*cos(11*a+y*8)+.006*sin(27*y-4*a)+.008*pull
   b[2]+=crease*cos(a)
   b[3]=Math.max(.19,b[3]+crease*16-.26*(1-pull)-.13*sat(2*cos(a)-1))
  }
  // Scapular planes, sun-faded shoulder tops, and damp cloth at
  // the base of the neck, under the strap and at the small of the back.
  if(cos(a)>0){
   let edge=sat((y-.32)*4.9),scapula=sin(a*3.6)**2
   let shadow=Math.exp(-((.2*sin(a)+.263-y*.82)**2)*365)
   let back=sat(cos(a)*3)
   // Rounded scapulae with a pinched centre seam and worn yoke.
   b[2]+=(.022*scapula-.008*cos(a*8))*edge*back
   if(r>=14&&r<=17)b[3]*=1+.26*scapula
   b[3]*=1+back*(.31*edge+.42*scapula*edge-.56*shadow-.24*(1-edge))
   // Cloth gathers diagonally towards the right shoulder strap.
   const valley=sin(13*a-18*y+sin(4*a+25*y))
   const fold=back*sat((y-.12)*10)*sat((.55-y)*14)
   b[2]+=.009*valley*fold
   b[3]*=1+.38*valley*fold
   // Compression under the strap and along the shoulder seam.
   const seam=Math.exp(-((Math.abs(sin(a))-.759)**2)*126)*edge
   const strap=Math.exp(-((sin(a)*.21-y*.894+.296)**2)*530)
   b[2]-=back*(.012*seam+.009*strap)
   b[3]*=1-back*(.36*seam+.48*strap)
  }
  return b
 })
 d.darn()
 // Folded collar and overlap of the kosode
 loft([[.521,.109,.091,.002,.82],[.543,.119,.111,.006,.67],[.552,.108,.113,.007,.89],[.584,.098,.091,.011,1.2],[.593,.077,.086,0,.79],[.559,.065,.063,0,.71]],blue,21,(a,r,j,y)=>[0,.026*cos(a)-.02*Math.max(0,-cos(a)),0,1+.13*sin(a*8)])
 cord([[.115,.557,-.059],[.04,.482,-.117],[-.028,.416,-.152],[-.104,.314,-.128],[-.149,.254,-.078]],.017,blue,7)
 cord([[-.12,.547,-.067],[-.072,.489,-.112],[-.026,.421,-.15]],.016,blue)
 cord([[.116,.569,-.059],[.049,.492,-.12],[-.024,.424,-.16],[-.103,.323,-.141],[-.144,.269,-.085]],.004,hem)
 // The undyed inner collar and the folded indigo outer edge sit
 // against the nape and catch the warm sky light.
 for(let i=0;i<2;i++){
  const turn=[]
  for(let j=-7;j<=7;j++){
   const a=j*.24
   turn.push([(.108-.011*i)*sin(a),.554+.021*i+.023*cos(a)-.018*sin(a)**2,(.116-.009*i)*cos(a)+.012])
  }
  cord(turn,i?.007:.012,i?0xc8af89:0x465761,5)
 }
 // Tailored seams pick up highlights without a painted outline
 for(let side of [-1,1]){
  cord([[side*.119,.534,.095],[side*.166,.478,.091],[side*.164,.41,.114],[side*.141,.344,.101],[side*.151,.297,.086]],.004,blue)
  cord([[side*.095,.54,.1],[side*.072,.488,.12],[side*.04,.424,.141],[side*.058,.384,.15]], [.009,.006,.004,.001],blue)
 }
 // A wide rolled belt under three turns of two-ply rope.
 loft([[.03,.172,.126,0,.87],[.054,.177,.133,0,.74],[.094,.169,.138,0,.96],[.131,.166,.133,0,.88],[.14,.155,.12,0,.72]],0x342922,24)
 for(let turn=0;turn<3;turn++)for(let strand=0;strand<2;strand++){
  const path=[]
  // Preserve the individual strands on the back, simplifying the hidden front.
  const count=24
  for(let k=0;k<=count;k++){
   if(k>6&&k<18&&k%2)continue
   let theta=TAU*k/count
   let a=theta-.42*sin(theta),o=theta*10+strand*PI+turn*.75,delta=.005*cos(o)
   path.push([( .183+delta)*sin(a),.062+.022*turn+.009*sin(a*2+turn)-.012*cos(a)+.004*sin(o),(.15+delta)*cos(a)])
  }
  cord(path,.0098,strand?rope:straw,3)
 }
 bead(-.013,.082,.16,.043,.034,.027,rope)
 for(let j=-1;j<=1;j++){
  cord([[-.047+j*.012,.105,.166],[-.02+j*.012,.084,.19],[-.006+j*.012,.053,.171]],.007,j===0?twine:straw)
 }
 for(let i of [-1,1]){
  let a=-.02+i*.075
  cord([[-.018,.08,.17],[a,.117,.169],[a+i*.02,.105,.172],[a+i*.018,.089,.175],[a,.079,.176],[-.015,.07,.165]],.007,straw)
 }
 // Tanned strap, stitched on both edges, continues around the shoulder
 const strap=[[-.172,.049,.114],[-.184,.081,.02],[-.168,.14,-.073],[-.105,.223,-.119],[-.027,.307,-.139],[.043,.405,-.143],[.129,.504,-.097],[.152,.548,-.028],[.143,.553,.041],[.122,.514,.099],[.104,.473,.146],[.083,.413,.169],[.061,.372,.168],[.036,.336,.162],[.006,.304,.161],[-.024,.274,.155],[-.087,.203,.126],[-.131,.148,.104],[-.154,.099,.093],[-.157,.072,.115]]
 cord(strap.slice(0,10),.019,0x5b402b,5)
 // Brass slider threaded through the folded shoulder strap.
 cord([[-.152,.161,.124],[-.116,.131,.126],[-.094,.159,.134],[-.131,.188,.137],[-.152,.161,.124]],.0055,0xb08d54,5)
 cord([[-.144,.173,.133],[-.101,.144,.134]],.004,0x877045,4)
 d.tape(strap.slice(8))
 for(let i of [-1,1])cord(strap.slice(8).map(([x,y,z])=>[x+i*.017,y-i*.012,z+.011]),.003,0x927245,4)
 // The two lines of thread follow the local slope of the carrying strap.
 for(let j=10;j<strap.length-4;j++){
  let [x,y,z]=strap[j], [u,v,w]=strap[j+1]
  for(const side of [-1,1]){
   const point=t=>[mix(x,u,t)+side*.012,mix(y,v,t)-side*.009,mix(z,w,t)+.014]
   cord([point(.12),point(.47)],.0019,0xb49762,3)
  }
 }
 d.keeper()
}
function makeGourd(d){
 const {loft,cord,bead}=d
 // A small dried gourd bound by the neck into the right-hand sash.
 // The neck is suspended from the right knot; the hem moves independently.
 loft([[-.162,.012,.013,.142,.49,.166],[-.155,.049,.045,.147,.68,.168],
  [-.131,.063,.06,.153,.89,.17],[-.094,.066,.061,.151,1.16,.169],
  [-.066,.053,.051,.144,1.24,.165],[-.041,.023,.024,.141,.62,.161],
  [-.026,.024,.021,.136,.88,.158],[-.004,.041,.044,.136,.98,.155],
  [.023,.035,.036,.135,1.12,.154],[.038,.016,.016,.131,.63,.154],
  [.06,.014,.015,.131,.75,.153],[.061,.002,.001,.131,.58,.153]],0x995523,11,
  (a,r,j)=>[.002*sin(4*a),.004*sin(3*a),.002*cos(3*a),.93+.14*cos(4*a+j*.51)])
 for(let i of [-1,1]){
  cord([[.121,.065,.117],[.156+.041*i,.01,.151],[.164+.019*i,-.035,.162],[.164+.058*i,-.086,.179],[.164+.055*i,-.126,.178],[.165,-.165,.151]],.004,0xb58e58,4)
 }
 for(let j=0;j<2;j++){
  let loop=[]
  for(let k=0;k<=9;k++)loop.push([.16+.03*sin(k*TAU/9),-.042+.009*j,.141+.03*cos(k*TAU/9)])
  cord(loop,.005,j?0xe2be78:0x987249,4)
 }
 for(let i of [-1,1]){
  cord([[.121,.065,.117],[.111,.062,.143],[.136,.03,.164],[.153+i*.017,.008,.173],[.16,-.032,.179]],.0055,0xb89c71,4)
 }
 // Woven cross-binding follows the curved body of the flask.
 for(let i of [-1,1]){
  cord([[.163,-.034,.177],[.168+i*.027,-.071,.2],[.168+i*.054,-.11,.19],[.167+i*.036,-.146,.192],[.166,-.164,.154]],.0036,twine,4)
 }
}
// Bake the two ends of a signed movement, including the folded normals.
// A panel, its stitches and its trim always use the same deformation.
function folds(m,warp){
 const g=m.geometry,src=g.attributes.position
 g.morphAttributes.position=[];g.morphAttributes.normal=[]
 for(const side of [-1,1]){
  const bent=src.clone()
  for(let j=0;j<src.count;j++)
   warp(bent,j,side,src.getX(j),src.getY(j),src.getZ(j))
  const temp=new T.BufferGeometry()
  temp.setIndex(g.index);temp.setAttribute('position',bent);temp.computeVertexNormals()
  g.morphAttributes.position.push(bent);g.morphAttributes.normal.push(temp.attributes.normal)
 }
 m.updateMorphTargets()
}
// Split the front wrap only after computing smooth normals for the resting
// and twisted poses. The final strip samples 31/32 → 1 instead of 31/32 → 0.
function splitJacketSeam(g){
 const sides=jacketSides,rows=jacketLayers.length,start=g.attributes.position.count
 const mid=sides/2,index=g.index.array
 function extend(a,isUV=false){
  const size=a.itemSize,data=new Float32Array((start+rows)*size)
  data.set(a.array)
  for(let row=0;row<rows;row++){
   const src=(row*sides+mid)*size,dst=(start+row)*size
   data.set(a.array.subarray(src,src+size),dst)
   if(isUV)data[dst]=1
  }
  return new T.BufferAttribute(data,size)
 }
 for(const [key,a] of Object.entries(g.attributes))g.setAttribute(key,extend(a,key==='uv'))
 for(const key of ['position','normal'])g.morphAttributes[key]=g.morphAttributes[key].map(a=>extend(a))
 for(let row=0;row<rows-1;row++){
  const first=6*(row*sides+mid-1)
  for(let i=first;i<first+6;i++)
   if(index[i]%sides===mid)index[i]=start+Math.floor(index[i]/sides)
 }
}
function twistJacket(bent,j,side,x,y,z){
 // The rope belt follows the hips while the opposite shoulder takes
 // the arm swing. Cloth gathers diagonally below the shoulder blade.
 const a=.255*side*smooth((.488-y)/.36)
 const tension=smooth((y-.129)/.098)*smooth((.51-y)/.18)*smooth(z/.09)
 const ridge=sin(45*y-27*side*x)
 const pinch=tension*(.012*ridge+.006*side)
 bent.setXYZ(j,x*cos(a)+z*sin(a),y+.017*side*tension+.65*pinch,z*cos(a)-x*sin(a)+pinch)
}
function makeFlaps(d){
 const {loft,cord}=d
 // Frayed jacket skirt, open at the front
 const rows=[[-.198,.224,.169,.019,1.16],[-.14,.217,.164,.015,.83],[-.089,.213,.158,.013,.79],[-.028,.199,.147,.016,.83],[.052,.171,.125,.01,.95],[.083,.157,.119,0,.57]]
 loft(rows,blue,28,(a,r,j,y)=>{
  let b=fabric(a,r,j,y)
  b[1]+=Math.max(0,-cos(a))**3*.118*(1-r/5)
  // A shorter right panel exposes the driving thigh. Fraying
  // follows the raised weft, with a longer torn point on the left.
  const rear=smooth(cos(a))
  if(r<2){
   const worn=.085*sin(a)-.057*sin(a*5)-.085*sin(15*j)**4
   b[1]+=(.5+.5*rear)*worn*(1-.62*r)
   if(!r&&j===0)b[1]+=.061
   if(!r&&j===26)b[1]-=.052
   b[0]+=.015*sin(a)*rear
  }
  b[2]+=.02*Math.max(0,cos(a))**3*(1-r/5)
  b[3]*=r===0?(1+.42*sin(j*3)):(r===4?.62:1)
  b[3]*=.91-.34*sat(1.1+y*8)
  const ridge=sin(7*a+4*y)
  b[2]+=(.019*sin(5*a)+.014*ridge)*cos(a)*(1-r/5)
  b[3]*=1+.49*ridge*rear
  return b
 })
 for(let a of [-1.03,-.64,-.09,.67,1.12]){
  let x=sin(a),z=cos(a)
  cord([[.166*x,.05,.15*z],[.224*x,-.113,.18*z],[.217*x,-.172,.19*z]], [.004,.003,.001],hem)
 }
 for(let i of [-1,1]){
  let x=i*.031
  const r=[[x,.09,.158],[x*.24,.025,.184],[x*i-.034,-.034,.218],[x*1.47,-.13,.237],[x*1.68,-.198+.03*i,.241]]
  cord(r,.009,straw)
  for(let j=-1;j<=1;j++)cord([r.at(-1),[x*1.85+.008*j,-.229+.041*i+.018*j,.243+.009*j]],[.004,.001],twine)
 }
}
// The sash stays fixed. Back panels billow as each thigh moves back.
// Bake two poses including their normals once, sharing the original UVs.
function drape(bent,j,side,x,y,z){
 const free=smooth((.048-y)/.259)*smooth((side*x+.13)/.24)
 const rear=smooth((z+.08)/.21),pleat=sin(x*51+z*23+5*y)
 bent.setXYZ(j,x+side*.044*free,y+free*(.029+.052*rear+.021*pleat),z+free*(.132*rear-.026+.018*pleat))
}
function bag(d){
 // Slung cloth satchel. Its mouth is cinched into the strap. The weight
 // pulls down the outer corner and fans the creases out below the knot.
 const {loft,cord}=d
 const rings=[[-.189,0,0,.006,.56,-.038],[-.18,.065,.034,0,.76,-.033],
  [-.158,.109,.06,.009,1.11,-.026],[-.132,.123,.073,.01,1,-.013],
  [-.098,.118,.076,.01,.95,-.008],[-.063,.102,.068,.006,.94,0],
  [-.032,.069,.049,0,.88,.006],[.004,.052,.042,-.005,.82,.012],
  [.035,.027,.024,-.009,.74,.016],[.054,.019,.017,-.013,.9,.019]]
 loft(rings,0x916c4a,18,(a,r,j,y)=>{
  const l=sat(-y*7),x=sin(a),z=cos(a),weight=sat((y+.195)*25)
  const crease=sin(7*a-11*y+sin(14*y+3*a))+.43*sin(5*a+36*y)
  return [.006*crease*x*weight,.027*x*l+.006*sin(3*a+9*y),
    .014*crease*z*weight,.68+.34*crease+.11*sin(13*a-54*y)]
 })
 // The bottom seam and the folded selvage meet at the load-bearing tie.
 cord([[-.129,-.176,.009],[-.109,-.18,.048],[-.052,-.168,.067],[.008,-.157,.067],[.078,-.13,.058],[.095,-.106,.038]],.004,0x68492c,4)
 for(const i of [-1,1]){
  cord([[i*.108,-.106+.023*i,.039],[i*.084,-.061+.023*i,.051],[i*.047,-.029,.044],[.012+i*.011,.021,.022],[.016,.073,-.031]], [.006,.009,.008,.012,.019],0x704727,5)
  cord([[i*.034,.007,.018],[i*.02,.016,.029],[.023,.022,.021]],.005,0xb29367,4)
 }
 for(let j=0;j<5;j++){
  const u=j*.017
  cord([[-.084+u,-.177+.24*u,.058+u*.14],[-.076+u,-.175+.24*u,.06+u*.14]],.0017,0xc5a06e,3)
 }
}
function makeHead(d){
 const {bead,cord,loft}=d
 // Jaw, cheekbones, temple and scalp
 loft([[-.132,.013,.018,-.067,.58],[-.119,.039,.04,-.052,.84],[-.091,.062,.061,-.036,.97],[-.046,.078,.087,-.005,.99],[-.025,.082,.091,-.009,1.14],[-.012,.081,.093,-.003,.81],[.013,.085,.096,-.01,.96],[.058,.084,.092,-.003,1.14],[.093,.069,.079,-.002,.92],[.118,.016,.027,0,.83]],skin,16)
 loft([[-.07,.018,.006,-.102,.85],[-.05,.016,.018,-.104,1.07],[-.037,.011,.012,-.108,1.2],[.003,.012,.008,-.097,.94]],skin,9)
 cord([[-.035,-.082,-.081],[-.012,-.078,-.097],[.01,-.078,-.097],[.033,-.081,-.083]],[.001,.003,.003,.001],dark)
 for(let i of [-1,1]){
  bead(.081*i,-.036,.002,.018,.033,.02,skin)
  bead(.091*i,-.034,-.007,.008,.022,.013,dark)
  bead(.014*i,-.057,-.107,.009,.009,.011,skin,5)
  bead(.012*i,-.062,-.114,.005,.002,.004,0x45261d,5)
  bead(.035*i,-.016,-.087,.019,.005,.005,0xdfc8a1,5)
  bead(.031*i,-.016,-.092,.006,.005,.004,hair,5)
  cord([[i*.009,-.009,-.102],[i*.035,.003,-.096],[i*.065,.001,-.069]],[.005,.008,.002],hair)
  cord([[i*.051,-.023,-.083],[i*.041,-.026,-.085],[i*.028,-.025,-.09]],.001,dark,4)
  cord([[i*.029,-.067,-.095],[i*.035,-.074,-.09],[i*.046,-.079,-.074]],.004,0x37251d,5)
 }
 // Short loose hairs escape from under the headband at the nape.
 for(let j=0;j<17;j++){
  const a=(j-8)*.17,x=.092*sin(a),z=.032+.08*cos(a)
  cord([[x,.002,z],[x*1.02,-.052,z+.004],[x*.96+.008*sin(19*j),-.087-.031*cos(6.7*j),z-.01]],
    [.005,.0035,.00025],j%4?0x261f1c:0x574536,3)
 }
 // Gathered hair, low wisps at the nape and a tied topknot.
 loft([[-.097,.061,.042,.043,.84],[-.024,.087,.062,.048,.89],[.036,.098,.106,.006,1],[.081,.093,.108,.013,1.07],[.113,.064,.082,.016,1.05],[.125,.029,.03,.014,.97]],hair,18,(a,r,j)=>[.003*sin(a*5),r<2?.017*sin(j*2):0,.004*sin(6*a),1+.09*cos(a*7)])
 for(let i=0;i<13;i++){
  let a=i*TAU/13+.063*sin(i*31),x=sin(a),z=cos(a)
  cord([[x*.096,.04,.006+.106*z],[x*.092+.005,.079,.01+.106*z],[.068*x+.012,.106,.012+.089*z],[.03*x,.126,.015+.035*z]],[.006,.007,.005,.002],i%3?0x292524:0x423933,3)
  if(Math.abs(x)>.65){
   const split=.005*cos(9*i)
   cord([[.094*x,.047,.012+.101*z],[.099*x+split,.079,.022+.094*z],[.081*x+split,.108,.043+.084*z],[.042*x+split,.132,.038+.056*z]],[.004,.006,.003,.001],i%2?0x261e1f:0x3d3631,3)
   cord([[.094*x,.018,.034+.067*z],[.112*x,-.026,.061+.082*z],[.096*x+split,-.097-.033*sin(i*11),.039+.083*z]],[.004,.0025,.0002],0x372e25,3)
  }
  if(z>-.26){
   let f=.012*cos(i*3),drop=-.084-.036*Math.abs(sin(i*5.7))
   cord([[.09*x,.018,.027+.082*z],[.085*x,-.036,.035+.075*z],[.078*x+f,drop,.037+.067*z]],[.011,.012,.002],i%2?hair:0x27201c,4)
   cord([[.089*x,-.009,.039+.068*z],[.088*x+f,-.061,.05+.065*z],[.078*x+f*1.6,drop-.018,.044+.061*z]],[.004,.003,.0003],0x352c24,3)
  }
 }
 bead(.004,.154,.037,.046,.039,.053,hair,9)
 // Wind pulls loose strands in separate clumps beyond the knot.
 for(let j=0;j<10;j++){
  const a=j*2.41,x=sin(a),z=cos(a),extent=.08+.042*cos(j*.69)
  cord([[.031*x,.158,.043+.025*z],[.054*x+.017,.188+.014*z,.077+.033*z],
   [.02+x*extent,.175+.042*z+.01*sin(j*6),.137+.032*sin(j*5)]],
   [.0042,.0025,.00028],j%3?0x241d18:0x514233,3)
 }
 for(let j=0;j<9;j++){
  let a=j*TAU/9,x=sin(a),z=cos(a)
  if(x>0||j%2)cord([[x*.021,.151,z*.038+.033],[x*.064,.17,z*.04+.062],[x*.091+.022*sin(j*73),.162+.043*cos(34*j),.121+.042*sin(21*j)]],[.006,.003,.0005],j%2?hair:0x483b33,3)
  cord([[x*.025,.12,z*.026+.016],[x*.046,.165,z*.044+.029],[x*.027,.185,z*.035+.039],[x*.047,.151+.031*sin(41*j),.088+.021*cos(11*j)]],[.008,.012,.009,.001],j%3?hair:0x332720,4)
 }
 loft([[.119,.037,.037,.012,.72],[.132,.038,.04,.02,1],[.137,.036,.035,.02,.84]],0x66452b,10)
 loft([[.005,.091,.1,.01,.61],[.011,.099,.115,.009,.83],[.019,.103,.116,.007,1.06],[.03,.101,.115,.01,.94],[.046,.101,.111,.007,1.15],[.05,.092,.108,.009,.86]],0xe8d5ae,22,(a,r,j)=>[0,-.012*cos(a)-.006*sin(a*3)+.008*sin(3*a+r*.61),.005*cos(a*4+r*1.2),.88+.23*sin(a*9)-.39*sat(sin(a*5+r*.31))])
 bead(.041,.01,.118,.034,.024,.03,0xb99f76)
 cord([[.021,-.008,.124],[.043,.011,.151],[.059,.032,.119]],[.008,.009,.005],0xe4c79d,4)
 // Two creases cross the windward face, one peeling below the ear.
 for(let k=0;k<2;k++){
  const path=[]
  for(let j=-6;j<=5;j++){
   const a=j*.259,x=sin(a),z=cos(a)
   path.push([x*.103,.013+.014*k-.012*z-.006*sin(a*3+k*.7)+.005*sin(5*a),.01+.117*z])
  }
  cord(path,k?.004:.003,k?0x988368:0xe5d3a8,3)
 }
}
function upperSleeve(d,i){
 const {loft,cord}=d
 loft([[-.339,.018,.023,0,.62],[-.315,.049,.051,0,.7],[-.258,.058,.063,.004,.93],[-.206,.063,.073,.009,.7],[-.079,.071,.071,0,.41]],skin,9)
 loft([[-.254,.080,.097,.002,.45],[-.255,.096,.104,.002,.87],[-.239,.104,.11,.003,1.2],[-.211,.102,.111,.004,1],[-.192,.093,.098,.01,.86],[-.161,.112,.109,.006,.95],[-.129,.107,.106,.005,.9],[-.074,.102,.109,.008,1.08],[-.02,.106,.111,.003,1.15],[.031,.097,.105,.004,1.08],[.063,.071,.069,.002,1.1],[.084,.021,.023,0,.89],[.087,0,0,0,.44]],shirt,20,(a,r,j,y)=>{
  let f=fabric(a,r,j,y)
  if(r<4){
   const slit=sat(1.16-Math.abs(j-(i>0?4:16))*.53)
   f[1]-=(.003+.066*sin(j*41+i)**2+.009*i-.109*slit)*(1-.29*r)
   f[0]+=.012*sin(a)*(1-r/4)
  }
  if(r<2){f[3]*=.69+.69*Math.abs(cos(j*13))}
  else if(r<9){
   const seam=.55*sin(3*a+y*41)+.45*sin(8*a+y*11)
   f[2]+=.009*seam*cos(a)
   f[3]=Math.max(.19,f[3]+.28*seam)
  }
  f[1]+=.016*sin(3*a+y*8)+.012*i*sin(a)
  f[3]*=(1+.18*i*sin(a)+.07*i)*(r>7?1.33:r>5?1:r>2?.83:1.21)
  // Small accordion folds in the cloth under the armpit.
  f[2]+=.011*cos(a)*cos(41*y+3*i*sin(a))
  f[3]*=1+.26*cos(41*y+3*i*sin(a))
  const roll=sin(5*a+i*y*24)+.73*sin(9*a-y*17)
  f[0]+=.008*roll*sin(a)
  f[2]+=.009*roll*cos(a)
  f[3]*=.89+.33*roll
  return f
 })
 d.cuff(20,i)
 for(let j=1;j<20;j+=3){
  let a=j*TAU/20,x=sin(a),z=cos(a)
  const slit=sat(1.16-Math.abs(j-(i>0?4:16))*.53)
  const high=-.216+.069*slit,drop=.069+.023*sin(j*13)
  cord([[x*.096,high,z*.102],[x*.111,high-drop*.51,z*.112],[x*.139,high-.032-drop,z*.113+.017*sin(4*j)]], [.008,.006,.0004],j%5?blue:0x897157,3)
 }
 cord([[i*.061,.058,.012],[i*.102,-.015,0],[i*.11,-.099,.024],[i*.1,-.187,.016],[i*.091,-.259,.01]],.004,blue,4)
}
function sleeveDrape(bent,j,side,x,y,z){
 // The shoulder cap and exposed arm remain unchanged. The free cuff
 // trails the upper arm, with broader folds on the outside of the bend.
 const radius=x*x+z*z
 const free=smooth((-.041-y)/.21)*smooth((radius-.0048)/.0035)
 const bias=side*free,fold=.008*sin(47*y+31*x+side*3*z)
 const turn=bias*.148
 bent.setXYZ(j,x*cos(turn)-z*sin(turn)+bias*fold,
  y+free*(.014+side*.099*z+fold),z*cos(turn)+x*sin(turn)+bias*.041)
}
function forearm(d,i){
 const {loft,cord}=d
 loft([[-.27,.023,.02,0,.9],[-.253,.032,.034,0,.94],[-.238,.032,.037,.002,1],[-.198,.033,.038,.003,1.1],[-.126,.043,.049,.006,1.01],[-.063,.053,.054,.007,1.12],[-.019,.055,.053,.003,1.09],[.018,.05,.047,0,1.01],[.046,.027,.03,-.002,.87],[.057,.002,.003,0,.67]],skin,13,(a,k,j,y)=>{
  // Two extensor ridges separate at the elbow and converge at the wrist.
  const taper=sin(PI*sat((y+.27)/.31))
  const fold=cos(4*a+9*y*i-.8)+.46*sin(7*a+11*y*i)
  const dirt=sat(.54+.48*cos(9*a-53*y)+.24*sin(13*a+37*y))
  const occlusion=sat((y+.034)*22)+.32*sat((-y-.21)*26)
  return [.005*sin(a)*fold*taper,.003*sin(3*a+y*12),.006*cos(a)*fold*taper,
     (1+.28*fold*taper-.32*dirt)*(1-.52*occlusion)]
 })
 // tendons and narrow bindings
 cord([[i*.037,-.152,.011],[i*.034,-.194,.008],[i*.031,-.234,.001]],[.004,.003,.002],lit,4)
 cord([[i*.012,-.099,.057],[i*.023,-.153,.043],[i*.011,-.208,.038],[i*.008,-.229,.034]],[.002,.003,.002,.001],0x805240,3)
 for(let j=0;j<2;j++){
  const a=-.073-j*.023
  loft([[a-.013,.044,.05,.002,.84],[a-.008,.056,.059,.006,.94],[a+.004,.057,.061,.007,1],[a+.007,.047,.047,.004,.7]],j===1?0x614734:0x382c27,10,a=>[0,.007*sin(a),0,1+.34*sin(5*a)])
 }
}
function hand(d,i,open=false){
 const {loft,bead,cord}=d
 loft([[-.119,.016,.022,.006,.83],[-.103,.031,.042,0,.93],[-.067,.034,.049,0,1.12],[-.036,.025,.043,-.002,.93],[.005,.033,.035,0,.99],[.017,.022,.024,0,.81]],skin,10,(a,k,j,y)=>{
  const phalanx=.003*sin(11*a-.25)
  return [phalanx*sin(a),.002*sin(a*3),.002*cos(a),.84+.24*i*sin(a)-.16*cos(3*a)]
 })
 for(let j=0;j<4;j++){
  const z=(j-1.5)*.022
  const y=-.118-.006*sin(j*1.6)
  const l=.162+.023*sin(1.02*j)+.011*cos(j)
  const path=open?[[i*.019,-.073,z],[i*.012,y,z],[-i*.002,y-.018,z*1.18],[-i*.007,-l+.012,z*1.28],[-i*.012,-l,z*1.35]]
   :[[i*.026,-.073,z],[i*.017,y,z],[-i*.018,y-.008,z],[-i*.034,y+.006,z],[-i*.031,y+.034,z]]
  cord(path,[.011,.012,.011,.011,.008],j%2?0xa26e4f:0x926144,5)
  cord([[i*.027,-.033,z*.46],[i*.034,-.071,z*.81],[i*(open?.015:.025),y+.011,z]],[.001,.003,.001],lit,3)
  bead(i*(open?.012:.02),y+.006,z,.012,.013,.01,lit,5)
 }
 const thumb=open?[[-i*.013,-.039,-.036],[-i*.023,-.066,-.061],[-i*.021,-.092,-.078],[-i*.016,-.108,-.081]]
  :[[-i*.013,-.039,-.036],[-i*.033,-.066,-.044],[-i*.039,-.092,-.031],[-i*.039,-.097,-.009]]
 cord(thumb,[.017,.018,.014,.011],lit,7)
}
function thigh(d,i){
 const {loft,cord}=d
 loft([[-.502,.019,.021,.005,.63],[-.476,.069,.073,0,.82],[-.45,.084,.092,-.003,.96],[-.411,.101,.106,-.009,1.06],[-.381,.099,.111,-.008,1],[-.36,.106,.106,.006,.85],[-.317,.097,.113,-.003,.99],[-.275,.11,.116,.001,1.17],[-.253,.111,.107,.004,1.2],[-.211,.106,.108,.001,1],[-.166,.117,.119,0,1.1],[-.06,.116,.128,.007,1.13],[0,.106,.118,.007,.89],[.063,.079,.08,.009,.82],[.076,0,0,0,.64]],pants,15,fabric)
 cord([[i*.102,-.15,.041],[i*.113,-.271,.008],[i*.103,-.364,.03],[i*.095,-.415,.007]],.004,0x465464)
}
function shin(d,i){
 const {loft,cord}=d
 loft([[-.477,.027,.039,0,.75],[-.431,.041,.049,.002,1],[-.37,.044,.049,.003,.99],[-.27,.051,.058,.01,1],[-.135,.068,.074,.01,1.03],[-.048,.058,.063,0,.96],[.06,.039,.026,0,.68]],0x5b5145,9)
 loft([[-.175,.069,.073,.006,.71],[-.146,.087,.091,.001,1.08],[-.127,.086,.087,.003,.91],[-.103,.083,.093,.003,1.1],[-.061,.077,.086,.005,1],[0,.079,.081,0,.92],[.042,.047,.047,0,.87]],pants,13,fabric)
 for(let j=0;j<6;j++){
  let a=-.136-j*.05
  let rx=.078-j*.006,rz=.085-j*.006
  // Successive wraps overlap. Only the final turn needs the inner lip.
  const wrap=[[a-.041,rx,rz,.009,.74],[a-.031,rx+.001,rz+.001,.009,1.14],[a+.014,rx+.002,rz+.002,.009,.92]]
  if(j===5)wrap.unshift([a-.044,rx-.006,rz-.008,.006,.69])
  loft(wrap,j%2?0x776552:0x8c775c,8,a=>[.002*sin(a*4),sin(a+i)*.02,0,1])
 }
 for(let s of [-1,1]){
  let path=[]
  for(let j=0;j<=14;j++){
   const a=s*TAU*j/10
   path.push([(.085-j*.0022)*sin(a),-.145-j*.0185,(.093-j*.00237)*cos(a)+.009])
  }
  cord(path,.005,0x493629,3)
 }
}
function sandal(d,i){
 const {loft,cord,bead}=d
 loft([[-.084,0,0,-.058,.69],[-.083,.052,.132,-.058,.54],[-.075,.062,.14,-.055,.91],[-.062,.063,.14,-.055,1],[-.057,.052,.132,-.055,.68]],straw,14)
 loft([[-.065,.054,.127,-.059,.71],[-.048,.059,.131,-.058,1.13],[-.034,.055,.115,-.049,1.11],[-.012,.05,.084,-.015,.94],[.019,.043,.064,-.002,.91],[.049,.036,.047,0,.92]],skin,13)
 for(let j=0;j<8;j++){
  let x=.055*Math.sqrt(1-((j-3.5)/4.5)**2)
  cord([[-x,-.078,.055-j*.031],[0,-.081,.059-j*.031],[x,-.078,.055-j*.031]],.005,j%2?0x815b39:0xa77742,3)
 }
 for(let j=0;j<5;j++)bead((j-2)*.019*i,-.046,-.172+.007*j,.012-.0007*j,.012,.022-.0012*j,lit,4)
 for(let j=-1;j<=1;j++)cord([[.018*j,-.082,.066],[.016*j,-.082,-.06],[.019*j,-.081,-.177]],.003,j?0x845936:0xbd925e,3)
 for(let s of [-1,1]){
  cord([[s*.039,-.061,-.163],[s*.04,-.023,-.13],[-s*.008,-.012,-.084],[-s*.048,-.029,-.066],[-s*.055,-.065,-.055]],.007,twine,4)
  cord([[s*.035,-.073,.042],[s*.052,-.005,.021],[s*.038,.019,-.021],[s*.019,.021,-.052],[s*.019,-.027,-.119]],.006,straw,4)
 }
 for(let j=0;j<3;j++){
  const y=.018+.013*j
  loft([[y-.014,.044,.059,0,.84],[y-.007,.048,.063,0,1.02],[y+.009,.044,.056,0,.79]],j%2?straw:rope,7)
 }
}
function streamers(){
 const g=new T.BufferGeometry(),verts=new Float32Array(2*14*3*3),idx=[]
 const pos=new T.BufferAttribute(verts,3).setUsage(T.DynamicDrawUsage)
 for(let i=0;i<2;i++)for(let j=0;j<13;j++)for(let k=0;k<2;k++){
  let a=i*42+j*3+k
  idx.push(a,a+1,a+3,a+3,a+1,a+4)
 }
 const wear=new T.Float32BufferAttribute(new Float32Array(pos.count*3),3)
 for(let j=0;j<pos.count;j++){
  const weather=sat(cos(j*13)+.37)
  const t=Math.floor((j%42)/3)/13
  let stain=(.97-.29*weather-.20*t-.19*t*t)*(j%3===1?1:.68)
  wear.setXYZ(j,stain+.036,stain*.87,stain*.63-.055*weather)
 }
 g.setAttribute('color',wear)
 g.setAttribute('position',pos);g.setIndex(idx)
 const m=new T.Mesh(g,new T.MeshLambertMaterial({color:0xe8cea3,side:T.DoubleSide,vertexColors:true}))
 m.material.userData.ribbon=true
 m.frustumCulled=false;m.castShadow=true
 m.flow=({time,tuck,turn,phase,still,low})=>{
  // Blend two fixed frequencies. Scaling accumulated game time by
  // a changing speed made both ties whip through many cycles on a fall.
  const running=time*13.5+phase*.12,rest=time*5.5
  let previousX,previousY,previousZ,cx,cy,cz
  for(let i=0;i<2;i++)for(let j=0;j<14;j++){
   const t=j/13,l=t*(1-tuck*.56)
   const wave=mix(sin(running-7*t+i*2.5),sin(rest-7*t+i*2.5),still)
   const flat=mix(cos(running*1.18-8*t+i),cos(rest*1.18-8*t+i),still)
   const half=.022*(1.14-.23*t+.093*cos(30*t))
   // Both tails leave the same off-centre knot. Wind carries the pair
   // together, but the shorter, heavier tail dips below the long one.
   const x=.044+l*(i?.216:.342)*(1-.28*still)+.032*l*flat+.15*l*turn-.146*tuck*t
   const y=.012-l*(i?.152:.047)+l*((.059-.028*still)*wave-still*.069)+.021*l*sin(phase*2-4*t)+(.16*low+.035*still)*smooth(t*2.2)
   const z=.128+l*((i?.286:.342)+.026*wave-still*.076)
   // Follow the authored wave direction, with a fixed length of cloth
   // between consecutive centre points during each stride.
   const dx=j?x-previousX:.29,dy=j?y-previousY:-.08,dz=j?z-previousZ:.32
   const horiz=Math.sqrt(dx*dx+dz*dz),len=Math.sqrt(dx*dx+dy*dy+dz*dz)
   if(j){
    const scale=(i?.032:.04)*(1-.56*tuck-.21*still)/len
    cx+=dx*scale;cy+=dy*scale;cz+=dz*scale
   }else{cx=x;cy=y;cz=z}
   previousX=x;previousY=y;previousZ=z
   // Keep the weft perpendicular to the centreline as it rolls. A
   // camera-aligned ribbon could collapse to a thread on the downswing.
   const angle=1.43+flat*(.32+.61*t)+.22*i+.14*t*wave
   const u=half*cos(angle),v=half*sin(angle)
   const bow=.0043*(.85+.25*wave)
   const wx=(dz*u-dx*dy*v/len)/horiz,wy=horiz*v/len,wz=(-dx*u-dz*dy*v/len)/horiz
   const bx=(dz*v+dx*dy*u/len)*bow/(half*horiz),by=-horiz*u*bow/(len*half)
   const bz=(-dx*v+dz*dy*u/len)*bow/(half*horiz)
   const index=i*42+j*3
   pos.setXYZ(index,cx-wx+bx,cy-wy+by,cz-wz+bz)
   pos.setXYZ(index+1,cx,cy,cz)
   pos.setXYZ(index+2,cx+wx+bx,cy+wy+by,cz+wz+bz)
  }
  pos.needsUpdate=true;g.computeVertexNormals()
 }
 return m
}
export function farmer(){
 const root=new T.Group();root.name='百姓'
 const mat=new T.MeshLambertMaterial({vertexColors:true})
 const textile=new T.MeshLambertMaterial({vertexColors:true,map:weave(),side:T.DoubleSide})
 function part(name,draw,m=mat,i=0){
  const b=geo();draw(b,i)
  const mesh=b.finish(m);mesh.name=name;root.add(mesh);return mesh
 }
 const jacket=part('藍の小袖',makeJacket,textile)
 const flaps=part('裾',makeFlaps,textile)
 folds(flaps,drape)
 folds(jacket,twistJacket)
 splitJacketSeam(jacket.geometry)
 const flask=part('瓢箪',makeGourd)
 const knot=v(.121,.065,.117)
 flask.geometry.translate(-knot.x,-knot.y,-knot.z)
 const head=part('鉢巻',makeHead)
 const neck=part('襟元',d=>d.loft([[-.173,.068,.071,0,.85],[-.1,.071,.072,-.004,.98],[.023,.06,.065,-.005,.9]],skin))
 const bands=streamers();head.add(bands)
 const pouch=part('巾着',bag,textile)
 const legs=[-1,1].map(i=>({
  thigh:part('股引',thigh,textile,i),shin:part('脚絆',shin,textile,i),foot:part('草鞋',sandal,mat,i),
  upper:part('袖',upperSleeve,textile,i),fore:part('前腕',forearm,mat,i),hand:part('手',hand,mat,i)
 }))
 legs.forEach((leg,j)=>{
  leg.upper.scale.set(.91,1,.93)
  folds(leg.upper,sleeveDrape)
  // Keep one hand mesh per side, spreading all five digits as the palm lands.
  const b=geo()
  hand(b,j?1:-1,true)
  const open=b.finish(mat).geometry.attributes
  leg.hand.geometry.morphAttributes.position=[open.position]
  leg.hand.geometry.morphAttributes.normal=[open.normal]
  leg.hand.updateMorphTargets()
 })
 const base=v(1),axis=v(),tangent=v(),forward=v(),frame=new T.Matrix4()
 const across=v(),elbow=v(),wrist=v(),ankle=v(),shoulder=v(),rotation=new T.Euler(0,0,0,'YXZ')
 const pole=v(),offset=new T.Quaternion(),turnBy=(x,y,z)=>offset.setFromEuler(rotation.set(x,y,z))
 function bone(m,a,b,length,across){
  axis.subVectors(a,b);const height=axis.length();axis.normalize()
  forward.crossVectors(across,axis).normalize()
  tangent.crossVectors(axis,forward)
  m.quaternion.setFromRotationMatrix(frame.makeBasis(tangent,axis,forward))
  m.scale.y=height/length
  m.position.copy(a)
 }
 // Sample the transformed silhouette, including open fingers and hem
 // morphs. Only the supporting foot needs this in ordinary strides.
 function floorGap(o,slopeX,slopeZ){
  o.updateMatrix()
  const a=o.matrix.elements,g=o.geometry,p=g.attributes.position.array
  const weight=o.morphTargetInfluences
  const warped=weight&&(weight[0]||weight[1])
  const ax=a[1]-slopeX*a[0]-slopeZ*a[2],ay=a[5]-slopeX*a[4]-slopeZ*a[6],az=a[9]-slopeX*a[8]-slopeZ*a[10]
  let bottom=Infinity
  for(let j=0;j<p.length;j+=3){
   let y=ax*p[j]+ay*p[j+1]+az*p[j+2]
   if(warped){
    const rest=y
    for(let i=0;i<weight.length;i++){
     const b=g.morphAttributes.position[i].array
     y+=weight[i]*(ax*b[j]+ay*b[j+1]+az*b[j+2]-rest)
    }
   }
   if(y<bottom)bottom=y
  }
  return bottom+a[13]-slopeX*a[12]-slopeZ*a[14]
 }
 root.contacts=legs.map(m=>m.foot.position)
 root.pose=(p={})=>{
  const s=skeleton(p),falling=p.fall?.u>0,rolling=p.action===0&&!falling
  const {headRot,spine,hipRot,hips,armBase,tuck,phase,rollAngle,still}=s
  const t=p.t??0,pace=(1-still)*(1-tuck)*(1-(p.low||0)*.54)
  // Secondary cloth motion and the final few centimetres of the stride
  // are visual refinements. The contact volumes keep the same skeleton.
  const gait=pace*(1-smooth((p.jump||0)/.68))
  const heel=cos(phase*2-.61)*pace
  const sway=sin(phase-.74)*pace
  const free=1-smooth((p.fall?.u||0)/.24)
  const unroll=rolling?smooth((t-.569)/.14)*smooth((.87-t)/.16):0
  const braceBack=p.action===2?free*smooth(t/.12)*smooth((.8-t)/.2):0
  const spring=p.action===1?free*smooth(t/.23)*smooth((.86-t)/.28):0
  // Ease into the planted hip, let the shoulder return a little later.
  // On landing the pelvis absorbs weight before the chest recovers.
  const land=p.action===1?free*smooth((t-.691)/.113)*smooth((.88-t)/.08):0
  const weight=cos(phase-.16)*gait*free
  const stepX=.019*weight-.017*(p.turn||0)*pace
  const stepY=-.016*gait*(.5+.5*cos(phase*2-.29))-.046*land
  const breath=still*free*sin(3.07*s.time+.04)
  // A brief startle on each cannon report, fading before the conch.
  // Opening poses use elapsed time relative to the first playable stride.
  const shot=s.time+8.8
  const startle=still*free*(smooth((shot-1.45)/.11)*smooth((1.93-shot)/.37)
    +.59*smooth((shot-2.23)/.104)*smooth((2.69-shot)/.356))
  const neckTurn=.064*sin(2.27*s.time-.46)*gait*free
  hips.x+=stepX;hips.y+=stepY
  armBase.x+=stepX*.46;armBase.y+=stepY+.006*breath
  // Counter the landing with the neck to keep the eyes on the field.
  s.head.x+=stepX*.24-.009*weight
  s.head.y+=stepY+.008*breath+.014*heel*gait-.016*startle
  s.head.z-=.032*land+.017*startle
  s.head.x-=.028*neckTurn
  const twist=-.93*sin(phase-.21)*pace-.96*still*free+.22*spring
  jacket.morphTargetInfluences[0]=sat(-twist)
  jacket.morphTargetInfluences[1]=sat(twist)
  jacket.position.copy(hips);jacket.quaternion.copy(spine)
  jacket.scale.y=hips.distanceTo(armBase)/.496
  jacket.scale.x=.966+.015*heel
  jacket.quaternion.multiply(turnBy(.018*heel-.063*land-.039*startle,.025*sway,-.042*weight+.04*spring))
  jacket.scale.z=1+.026*heel+.016*breath-(rolling?.327*smooth((t-.53)/.046)*smooth((.683-t)/.047):0)
  const sit=rolling?smooth((t-.53)/.1)*smooth((.78-t)/.06):0
  flaps.position.copy(hips);flaps.quaternion.copy(hipRot)
  flaps.quaternion.multiply(turnBy(-.049*heel,.082*sway,-.044*sway))
  flaps.scale.set(1,1-tuck*.48-sit*.24,1-sit*.25)
  flaps.position.y+=sit*.054
  const gust=(.81+.15*sin(6.8*s.time))*(1-tuck)*(1-still)*(1-.36*braceBack)
  const sweep=mix(sin(phase-.64),-.88,spring)
  for(let i=0;i<2;i++)flaps.morphTargetInfluences[i]=gust*(.5+(i===1?.46:-.46)*sweep)
  // The flask and the larger pouch lag the belt by different amounts.
  jacket.getVertexPosition(jacket.userData.loop,flask.position)
  flask.position.multiply(jacket.scale).applyQuaternion(jacket.quaternion).add(hips)
  flask.quaternion.copy(hipRot).multiply(turnBy(-.29*tuck-.19*gait*cos(phase*2-1.15)-.29*spring,.105*sway,.26*sin(phase-.87)*gait+.23*braceBack))
  pouch.scale.set(1,1.13-.42*sit,.92-.27*sit)
  pouch.quaternion.copy(hipRot).multiply(turnBy(-.465+.125*cos(phase*2-1.34)*pace-.18*spring,-.41+.125*sway,-.039-.13*sway-.13*braceBack))
  // The neck of the pouch follows a deformed seam, never a fixed
  // torso offset. Its mass swings on the attachment as the hips roll.
  jacket.getVertexPosition(jacket.userData.strap,pouch.position)
  pouch.position.multiply(jacket.scale).applyQuaternion(jacket.quaternion).add(hips)
  pouch.position.sub(axis.set(.016,.073,-.031).multiply(pouch.scale).applyQuaternion(pouch.quaternion))
  head.position.copy(s.head);head.quaternion.copy(headRot)
  head.quaternion.multiply(turnBy(.031*heel-.073*land-.056*braceBack+.094*unroll-.108*startle,
    .074*sway+.24*braceBack-.093*spring+.21*still*free+neckTurn-.11*startle,
    .039*weight-.044*braceBack+.19*neckTurn-.056*startle))
  if(rolling){
   // Keep the knot above the ground as the head turns to one shoulder.
   head.position.y+=.063*smooth((t-.198)/.054)*smooth((.46-t)/.115)+.01*smooth((t-.207)/.041)*smooth((.39-t)/.058)
  }
  const side=across.copy(base).applyQuaternion(spine)
  bone(neck,head.position,armBase,.165,side)
  bands.flow(s)
  for(let j=0;j<2;j++){
   const l=s.legs[j],m=legs[j]
   // The toe remains planted until the heel has rolled over it. The
   // recovery foot then flexes upward just before the next heel strike.
   const pull=l.i*sin(phase),drive=l.i*cos(phase)
   ankle.copy(l.ankle)
   l.socket.x+=stepX;l.socket.y+=stepY
   const angle=l.angle+spring*(.074+.096*l.i)*sin(PI*sat(t/.85))
   m.foot.quaternion.copy(turnBy(rollAngle-angle,-l.i*(.074+.03*pull*gait+.12*braceBack),0))
   if(falling)m.foot.quaternion.slerp(l.sole,l.plant)
   if(!rolling&&!falling){
    // In reverse the original contact pose has a shorter stride. Match
    // the backwards travel under load, then peel off from the toes.
    const stance=smooth((drive-.33)/.37)*(1-still)
    const plant=(stance+still)*(1-smooth((p.jump||0)/.065))
    ankle.z+=.29*braceBack*stance*Math.atan2(pull,drive)/strideRate
    ankle.z+=.047*spring*l.i*cos(PI*sat(t/.84))
    const k=1-smooth((ankle.y-.109)/.245)
    const terrain=p.ground?p.ground(ankle.x,ankle.z):0
    ankle.y+=k*terrain
    let dz=0,dx=0
    if(p.ground&&k){
     dz=(p.ground(ankle.x,ankle.z+.08)-p.ground(ankle.x,ankle.z-.18))/.26
     dx=(p.ground(ankle.x+.072,ankle.z)-terrain)/.072
     m.foot.rotateX(-Math.atan(dz)*k)
     m.foot.rotateZ(Math.atan(dx)*k)
    }
    if(plant){
     // Test the actual projected sole and woven tread, not the ankle.
     m.foot.position.set(0,0,0)
     const support=terrain-floorGap(m.foot,dx,dz)+(p.jump||0)
     ankle.y=Math.max(support,mix(ankle.y,support,plant))
    }
    hinge(l.socket,l.knee,ankle,.445,.444,pole.set(.088*l.i,0,-1))
   }else if(stepX||stepY){
    hinge(l.socket,l.knee,ankle,.445,.444,pole.subVectors(l.knee,l.socket))
   }
   const legAxis=falling?pole.copy(base).applyQuaternion(hipRot):base
   bone(m.thigh,l.socket,l.knee,.445,legAxis)
   bone(m.shin,l.knee,ankle,.444,legAxis)
   // Folded cloth compresses against the earth under the leading knee.
   m.shin.scale.z=rolling?1-.157*smooth((t-.116)/.037)*smooth((.199-t)/.039):1
   m.foot.position.copy(ankle)
   if(rolling){
    const sole=v(0,-.0855,-.056).applyQuaternion(m.foot.quaternion)
    const tip=v(0,0,.141).applyQuaternion(m.foot.quaternion)
    m.foot.position.y=Math.max(m.foot.position.y,-sole.y+Math.abs(tip.y)-.0015)
   }
   // A small delayed shoulder roll compresses the rear sleeve. Bring
   // the free arm round the hanging pouch, then back across the chest.
   shoulder.copy(l.shoulder)
   shoulder.y+=gait*(.029*pull-.011)+stepY+.006*breath+.014*startle
   shoulder.z+=(.018*drive-.018*pull)*gait-.033*land
   shoulder.x+=stepX*.46
   shoulder.x-=.008*l.i
   elbow.copy(l.elbow)
   elbow.x+=l.i*(.024-.032*pull)*gait
   elbow.y+=.024*pull*gait+stepY
   elbow.x+=stepX+l.i*(.041*braceBack+.084*spring+.046*unroll+.022*startle)
   wrist.copy(l.wrist)
   // The leading fist crosses the chest. On the backswing the elbow
   // opens before the fist, with clearance over the satchel.
   wrist.x+=l.i*gait*(.012-.079*pull+.012*drive+.026*Math.max(0,-pull))
   wrist.z-=.051*drive*gait
   wrist.y+=gait*(.023*drive+.021*pull-.012)+stepY+.051*braceBack+.032*l.i*spring
   wrist.x+=stepX*.42+l.i*(.068*braceBack+.052*land+.078*unroll+.075*spring)
   wrist.z+=.039*pull*gait-.047*braceBack-.048*unroll-.047*startle
   hinge(shoulder,elbow,wrist,.297,.255,pole.subVectors(elbow,shoulder))
   bone(m.upper,shoulder,elbow,.297,side)
   m.upper.scale.x=.881+.053*sway*l.i
   m.upper.scale.z=.935-.036*heel
   // The frayed cloth changes direction later than the elbow. A small
   // gust remains at rest. Only the two baked weights change per draw.
   const drag=free*(.68*gait+.33*spring+.15*still+.17*startle+.18*braceBack)
   const flutter=.12*free*(1-tuck)*sin(6*s.time+1.1*l.i)
   const trailing=.46*l.i*sin(phase-.87)+flutter
   m.upper.morphTargetInfluences[0]=drag*sat(.5-trailing)
   m.upper.morphTargetInfluences[1]=drag*sat(.5+trailing)
   bone(m.fore,elbow,wrist,.255,side)
   // Carry pronation through the forearm rather than spinning the fist
   // on an otherwise motionless wrist. Rotation is along the bone axis.
   const pronation=l.i*(.29+.13*heel+.21*pull*gait)
   m.fore.quaternion.multiply(turnBy(0,.64*pronation,0))
   m.hand.position.copy(wrist);m.hand.quaternion.copy(m.fore.quaternion).multiply(turnBy(-.12+.081*l.i*sway,.36*pronation,.12*l.i+.052*sway))
   const brace=falling?l.brace:rolling?smooth((t-.081)/.053)*smooth((.294-t)/.065):0
   // Fingers relax in flight and flare before catching the ground.
   const relax=.37*unroll+(.09+.09*l.i*sin(phase-1.03))*gait+.26*still*free+.35*spring+.29*braceBack+.23*land
   m.hand.morphTargetInfluences[0]=mix(relax,1,brace)
   if(brace)m.hand.quaternion.slerp(q(1.52,(s.fallYaw||0)+l.i*.17).multiply(q(0,l.i*PI/2)),brace)
  }
  if(rolling||falling){
   const dx=p.ground?(p.ground(.22,0)-p.ground(-.22,0))/.44:0
   const dz=p.ground?(p.ground(0,.29)-p.ground(0,-.29))/.58:0
   let floor=Infinity
   for(const m of root.children){
    if(m===flask||m===pouch||m===flaps)continue
    floor=Math.min(floor,floorGap(m,dx,dz))
   }
   const lift=Math.max(-floor,falling?-.18*smooth(p.fall.u/.48):-.04*tuck)
   for(const m of root.children)m.position.y+=lift
   for(const m of [flask,pouch,flaps])m.position.y+=Math.max(0,-floorGap(m,dx,dz))
   // Lay just the loose ends of the headband on the slope. Never let a
   // trailing strip of cloth lift the head and entire body off the soil.
   const attr=bands.geometry.attributes.position
   const normal=v(-dx,1,-dz).applyQuaternion(offset.copy(head.quaternion).invert())
   const height=head.position.y-head.position.x*dx-head.position.z*dz
   const lengthSq=normal.lengthSq()
   for(let j=0;j<attr.count;j++){
    const pt=axis.fromBufferAttribute(attr,j),gap=height+pt.dot(normal)
    if(gap<.001){
     pt.addScaledVector(normal,(.001-gap)/lengthSq)
     attr.setXYZ(j,pt.x,pt.y,pt.z)
    }
   }
   bands.geometry.computeVertexNormals()
  }
  return root
 }
 return root.pose()
}
