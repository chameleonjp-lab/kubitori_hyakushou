// Close-up geometry. The sculpting dimensions below are in mm; emitted geometry is in metres.
import * as T from '../../vendor/three/three.mjs'

const {cos,sin,PI,abs,pow,min,max,exp}=Math, tau=2*PI
const lerp=(a,b,t)=>a+(b-a)*t
const cl=x=>max(0,min(1,x))
const smooth=x=>{let t=cl(x);return t*t*(3-2*t)}
const gauss=(x,w)=>exp(-x*x/(w*w))
const rounded=(x,p=.73)=>Math.sign(x)*pow(abs(x),p)
const color=h=>new T.Color(h)
const palette=new Map()
function tint(c,l=1){
 if(typeof c==='number'){if(!palette.has(c))palette.set(c,color(c));c=palette.get(c)}
 return [c.r*l,c.g*l,c.b*l]
}
function batch(){
 const p=[],c=[],ix=[]
 function grid(n,m,vertex,loop=true,flip=false){
  const base=p.length/3,D=m+(loop?0:1)
  for(let j=0;j<=n;j++){
   for(let i=0;i<D;i++){
    const [x,y,z,col]=vertex(j/n,i/m,j,i)
    p.push(x*.001,y*.001,z*.001);c.push(...col)
   }
  }
  for(let j=0;j<n;j++){
   for(let i=0;i<m;i++){
    const a=base+j*D+i,b=a+D,h=a-i+(i+1)%D,k=h+D
    if(flip)ix.push(a,h,b,h,k,b);else ix.push(a,b,h,h,b,k)
   }
  }
 }
 function done(){
  let b=new T.BufferGeometry()
  b.setAttribute('position',new T.Float32BufferAttribute(p,3))
  b.setAttribute('color',new T.Float32BufferAttribute(c,3))
  b.setIndex(ix);b.computeVertexNormals()
  return b
 }
 return {grid,done}
}
function surface(parent,shape,mat,name){
 const mesh=new T.Mesh(shape,new T.MeshStandardMaterial({vertexColors:true,...mat}))
 mesh.name=name;mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh
}
// Sections with nonuniform control spacing. Each entry is [distance, channel 1, channel 2, …].
function at(t,rows){
 let i=0;while(i<rows.length-2&&rows[i+1][0]<t)i++
 const b=rows[i],c=rows[i+1],a=rows[max(i-1,0)],d=rows[min(i+2,rows.length-1)]
 const h=c[0]-b[0],u=cl((t-b[0])/h),v=1-u
 return b.slice(1).map((_,j)=>{
  j++
  return b[j]*v*v*(1+2*u)+c[j]*u*u*(1+2*v)
   +h*u*v*((c[j]-a[j])*v/(c[0]-a[0])-(d[j]-b[j])*u/(d[0]-b[0]))
 })
}
function fineLine(batch,n,point,w,col){
 const pts=Array.from({length:n+1},(_,j)=>new T.Vector3(...point(j/n)))
 let lastU
 const rings=pts.map((p,j)=>{
  let along=pts[min(n,j+1)].clone().sub(pts[max(0,j-1)]).normalize()
  const u=new T.Vector3(0,0,1)
  if(abs(along.z)>.94)u.set(1,0,0)
  u.cross(along).normalize()
  if(lastU)u.copy(lastU).addScaledVector(along,-lastU.dot(along)).normalize()
  lastU=u
  let v=u.clone().cross(along)
  return [p,u,v]
 })
 batch.grid(n,5,(t,f,j)=>{
  let [p,u,v]=rings[j],r=w*pow(max(0,sin(t*PI)),.5)
  let q=p.clone().addScaledVector(u,cos(f*tau)*r).addScaledVector(v,sin(f*tau)*r)
  return [...q.toArray(),tint(col)]
 })
}
const arm=[
 // Y, X, Z, short and long radii, tone
 [-385,290,225,49,63,.65],[-265,172,146,48,55,.74],
 [-214,128,104,44,52,.80],[-156,82,66,38,45,.85],
 [-110,52,34,31,39,.92],[-86,35,15,26,35,.91],[-66,23,4,22,31,.95],
 [-57,20,1,21,31,1],[-51,18,.3,18,31,.86],[-48,17,0,17,32,.99],
 [-38,16.5,1,16.4,34,1],[-21,16,2,15.9,40,1],[-4,15,0,15,43,.96],
 [10,14.6,0,14.6,43.6,.95],[29,14.2,1,14.2,43,.90],
 [36,13.8,1.5,13,42,.95],[41,14,2,11,37,.93],[46,13,3,8,31,.77],
 [49,13,4,4,21,.66],[50,13,4,.001,.001,.6]
]
// The sleeve's cross sections turn to stay perpendicular to the forearm.
function tilt(x,y,z,c){
 if(y>=-48)return [x,y,z,c]
 const [X,Z]=at(y,arm)
 const along=((x-X)*.76+(z-Z)*.65)*smooth((-y-48)/64)
 return [x-.133*along,y+.53*along,z-.115*along,c]
}
function fleshPalm(y,a,close){
 const [X,Z,r,w,shade]=at(y,arm),ca=cos(a),sa=sin(a)
 let z=Z+w*rounded(sa,.82),x=X+r*rounded(ca,lerp(.93,.61,smooth((y+60)/50)))
 const dorsal=smooth((ca+.1)/.8),knuckles=gauss(y-33,14)
 const zknuckle=cos((z-11)*tau/21)
 let tendon=smooth((y+94)/85)*smooth((48-y)/14)
 x+=dorsal*tendon*((1.2+zknuckle)*knuckles+.96*cos((z-9.5)*tau/(19+5*cl(y/30))))
 // Slight arch in the open palm. Flatten the contact patch as the hands meet.
 x+=(1-dorsal)*(1-close)*gauss(y,25)*3
 x-=smooth(-ca)*gauss(z-26,16)*gauss(y+17,26)*2
 x-=smooth(-ca)*gauss(z+29,15)*gauss(y+15,21)*1.7
 // Compress the fleshy centre only. The perimeter and back retain volume.
 if(close&&ca<0)x*=max(smooth((abs(z)-25)/11),smooth((abs(y)-18)/11))
 x=max(x,0)
 y-=smooth((y-20)/20)*(4*pow(abs(sa),3)+8*smooth((-z-17)/22))
 let l=shade*(.92+.06*sin(a*4+y*.012)+.055*cos(a*7-y*.041)+.022*sin(z*2.83+y*.7))
 l*=1-.1*gauss(y+49,1.2)+dorsal*tendon*zknuckle*.065
 // Blue-green veins under tanned skin, and dirt along the bound wrist.
 const vein=dorsal*gauss(z-6*sin(y*.069)-6,2.45)*gauss(y+18,43)
 const dust=gauss(y+47,27)*(.53+.32*sin(z*.42+y*.38)+.15*cos(y*.79))
 const base=tint(0xbf805c,l*(1-.24*dust))
 base[0]*=1-.28*vein;base[2]*=1+.16*vein
 base[0]*=1+.11*knuckles+.07*gauss(y+26,21)
 return tilt(x,y,z,base)
}
// Digit length, centre at MCP, width of the proximal phalanx, splay, and finger cascade.
const fingers=[
 [80,32.2,34,10.7,.21,.06],
 [88,10.7,36.5,11.05,.04,.00],
 [81,-11,33,10.3,-.16,.06],
 [64,-30.5,27,8.8,-.4,.15]
]
const profile=[
 [-.15,.73],[-.04,1.12],[.09,1.046],[.24,.925],[.39,.895],[.455,.94],
 [.50,.91],[.565,.823],[.68,.77],[.735,.81],[.79,.79],[.865,.83],[.925,.72],
 [.97,.49],[.994,.25],[1,.025]
]
function digitSample(which,t,a,close){
 const [L,Z,Y,R,splay,arc]=fingers[which]
 let r=at(t,profile)[0]*R,ca=cos(a),sa=sin(a)
 const free=1-close,bend=max(0,t)*L
 const abduction=lerp(splay,[-.034,-.044,-.063,-.095][which],close)
 const relax=.025+free*(.09+arc)
 let x=13.2+free*bend*(.05+.065*which)-.9*t
 let z=Z+(bend*abduction)+t*t*(free*3-1)
 let y=Y
 // Curved central axis through the three phalanges.
 for(const [start,end,angle] of [[0,.455,-.084+relax*.26],[.455,.735,-.015+relax],[.735,1,.135+relax*1.44]]){
  const len=L*(start===0?min(end,t):max(0,min(end,t)-start))
  x-=len*sin(angle)
  y+=len*cos(angle)*cos(abduction)
 }
 const pip=gauss(t-.452,.046),dip=gauss(t-.74,.033)
 x-=close*(2.6+3.05*smooth((t-.4)/.47))
 x+=r*rounded(ca,.83)*(.985+.085*pip+.025*dip)
 z+=r*.909*rounded(sa,.87)
 const fold=(gauss(t-.464,.009)+gauss(t-.432,.007)+gauss(t-.741,.008))*(.5+.5*abs(ca))
 let light=.94+.043*sin(t*26+cos(a*3))-.16*fold-.13*gauss(t,.05)-.06*(pip+dip)+.03*sin(a*3.34+t*2)
 const tone=tint(0xc3835d,light*(1-.27*gauss(t-.82,.12)*gauss(ca-.98,.32)))
 tone[0]*=1+.11*(pip+dip+gauss(t-.9,.08))
 tone[1]*=1-.12*gauss(t-.89,.085)
 return [max(x,0),y,z,tone]
}
const thumb=[
 // Centreline curving out from the thenar eminence toward the viewer.
 [0,17,-37,15,8,14],[.08,16,-31,20,13,14],[.21,15,-22,28,15,16],
 [.37,14,-8,39,14.7,16.3],[.50,13,5,48,12.8,13.6],
 [.61,12.3,15,54,11.7,11.6],[.705,12.6,24,57,11.8,11.8],
 [.79,12.4,31.8,58.6,11.6,10.3],[.90,12.4,42,58.7,10,9.1],
 [.96,13,46,59,7,6.35],[1,13.7,49,58,.05,.05]
]
function thumbSample(t,a,close){
 let [x,y,z,r,w]=at(t,thumb)
 let flare=smooth((t-.24)/.72)*(1-close)
 let angle=.65*smooth((.78-t)/.48)+flare*.35
 let u=rounded(cos(a),.84)*r,v=rounded(sin(a),.87)*w
 x+=u+flare*3.5
 y-=v*sin(angle)+flare*9
 z+=v*cos(angle)+flare*17-close*smooth((t-.4)/.5)*9
 return [max(.15,x),y,z,tint(0xca835d,.84+.08*t+.085*sin(a*3)+.035*cos(a*2+18*t)-.15*gauss(t-.71,.015))]
}
function detailDigit(B,which,close,compact){
 let thumb=which===4,point=thumb?((t,a)=>thumbSample(t,a,close)):((t,a)=>digitSample(which,t,a,close))
 B.grid(compact?21:32,compact?11:16,(t,v)=>point(thumb?1-(1-t)**1.27:t*1.132-.132,tau*v))
 const theta=thumb?1.13:0
 function nail(t,v){
  let angle=theta+.76*(2*v-1)*pow(max(0,sin(PI*t)),.22)
  let [x,y,z]=point((thumb?.772:.811)+t*(thumb?.195:.162),angle)
  let bump=(.36+.33*sin(t*PI))*pow(max(0,sin(PI*v)),.3)
  return [x+bump*cos(angle),y,z+bump*sin(angle),
    tint(t<.1?0x945947:t>.88?0xe2b28c:0xd89f83,.85+.13*sin(PI*v)+.047*sin(t*PI))]
 }
 B.grid(compact?6:10,compact?5:8,nail,false)
 // Keratin edge, lunula and folds follow the same skin as the fingertip.
 for(let [t,w] of thumb?[[.715,.39],[.68,.22],[.774,.19]]:[[.425,.21],[.454,.31],[.485,.24],[.72,.2],[.748,.26]]){
  fineLine(B,compact?3:6,u=>point(t+.016*cos(4*u-1.7),theta+(u-.5)*1.82).slice(0,3),w*1.21,0x814232)
 }
}
function sculpt(close,compact){
 const B=batch()
 // High contour density at the carpals and metacarpals, coarser up the arm.
 B.grid(compact?27:40,compact?21:32,(t,f)=>fleshPalm(t<.2?lerp(-148,-65,t/.2):lerp(-65,50,(t-.2)/.8),tau*f,close))
 for(let i=0;i<5;i++)detailDigit(B,i,close,compact)
 // Thumb-index web and the thenar mound. The saddle stretches when the palm opens.
 B.grid(compact?7:11,compact?10:16,(t,v)=>{
  const x=14.1+rounded(cos(tau*v),.81)*(12-t*4)
  const y=-29+55*t
  const z=21+t*12+(13+sin(t*PI)*11-t*7)*rounded(sin(tau*v),.92)
  return [x,y,z,tint(0xc88660,.93+.07*cos(v*tau))]
 })
 // Heart, head and life creases diverge at the base of the index.
 for(let n=0;n<3;n++){
  fineLine(B,compact?11:18,t=>{
   const [y,a]=n===0?[18+6*sin(t*3.4)+t*7,PI+1.04-1.53*t]:
      n===1?[.4+16*t+4*sin(t*3.2),PI+.8-1.64*t]:
      [15-52*t,PI-.76+.68*sin(t*PI)]
   return fleshPalm(y,a,close).slice(0,3)
  },.59,0x8e4c37)
 }
 for(let j=0;j<2;j++){
  fineLine(B,compact?7:12,t=>fleshPalm(-50-3*j+1.3*cos(6*t),PI+(t-.5)*1.8,close).slice(0,3),.4,0x885640)
 }
 for(let j=0;j<3;j++){
  fineLine(B,compact?11:20,t=>fleshPalm(-112+t*130,-.72+j*.65+.12*sin(8*t+j),close).slice(0,3),.65,0xb27855)
 }
 const geometry=B.done(),p=geometry.attributes.position
 for(let i=0;i<p.count;i++)p.setX(i,max(0,p.getX(i)))
 geometry.computeVertexNormals()
 return geometry
}
function sleeve(compact){
 const B=batch()
 function cloth(y,a,extra,c){
  const [x,z,r,w]=at(y,arm)
  const radial=4+14*smooth((-y-103)/119)
  const fold=sin(a*6-.021*y)+.62*cos(a*4+.014*y)+.79*cos(.16*y+2*sin(a*3))+.6*cos(a*12-.033*y)
   +.8*cos(.24*y+3*sin(a*2))*gauss(y+170,53)
  const d=radial+fold*(1.4+3.4*smooth((-y-104)/93))+extra
  return tilt(x+cos(a)*(r+d),y,z+sin(a)*(w+d),tint(c,.9+.173*fold+.11*sin(a*3)+.038*cos(a*8+y*.8)))
 }
 B.grid(compact?19:30,compact?20:28,(t,f)=>cloth(-365+t*257,tau*f,0,0x273c52))
 B.grid(compact?4:6,compact?19:28,(t,f)=>cloth(-125+t*21,tau*f,2.6+sin(t*PI)*3.5,0x30435a))
 B.grid(compact?2:3,compact?19:28,(t,f)=>cloth(-106+t*2,tau*f,3.2-14*t,0x192a3c))
 for(let n=0;n<2;n++)
  B.grid(2,compact?19:28,(t,f)=>cloth(-121+t*2+n*11,tau*f,6.8,0x748080))
 // Bound wrist. Irregular turns in the cloth hem and the twisted flax cord.
 for(let j=0;j<4;j++){
  B.grid(compact?3:5,compact?19:28,(t,f)=>{
   let a=f*tau,y=-106+j*5.3+t*7+2.1*sin(a+j*.4)
   let [x,z,r,w]=at(y,arm)
   let v=3+1.45*sin(t*PI)+.4*sin(12*a)
   return tilt(x+(r+v)*cos(a),y,z+(w+v)*sin(a),tint(j%2?0x79502d:0x9a6d40,.67+sin(t*PI)*.34))
  })
 }
 for(let n=0;n<2;n++){
  B.grid(compact?3:5,compact?21:48,(t,f)=>{
   const a=f*tau,y=-138+n*7.1+t*7+4*cos(a-.3)
   return cloth(y,a,3+sin(t*PI)*3+.42*sin(24*a+t*5),0xa5804f)
  })
 }
 // Compressed cloth below the binding and its two loose cord ends.
 for(let n of [-1,1]){
  fineLine(B,compact?8:14,t=>{
   const y=-132-t*(n===1?60:41)
   const a=1.05+n*t*.36+.063*sin(PI*t*2)
   return cloth(y,a,6+2*cos(t*12)+3*t,0x9d7b4b).slice(0,3)
  },3.8,0x9d7b4b)
 }
 for(let n=0;n<3;n++){
  fineLine(B,compact?7:12,t=>{
   const y=-141+16*t
   const a=.92+n*.075+.05*sin(t*4)
   return cloth(y,a,7+4*sin(t*PI),0xc59b58).slice(0,3)
  },2.8,n===1?0xa07e4d:0xc59b58)
 }
 return B.done()
}
// Keep both poses in immutable vertex buffers. Each hand has its own blend
// weight; the sleeve follows the elbow with a continuous bend from the cuff.
const library=new Map()
function detailedHand(compact){
 if(library.has(compact))return library.get(compact)
 const palm=sculpt(0,compact),pressed=sculpt(1,compact),cloth=sleeve(compact)
 palm.setAttribute('clasp',pressed.getAttribute('position'))
 palm.setAttribute('claspNormal',pressed.getAttribute('normal'))
 const cuff=new T.Vector3(.089,-.166,.073),bone=new T.Vector3(.272,-.365,.211).sub(cuff)
 const p=cloth.attributes.position,v=new T.Vector3(),weight=new Float32Array(p.count*2)
 for(let i=0;i<p.count;i++){
  let w=cl(v.fromBufferAttribute(p,i).sub(cuff).dot(bone)/bone.lengthSq())
  weight[2*i]=w
  weight[2*i+1]=smooth(w*3)
 }
 cloth.setAttribute('weight',new T.BufferAttribute(weight,2))
 const shape={palm,cloth,cuff,bone,axis:bone.clone().normalize()}
 library.set(compact,shape);return shape
}
function closeLight(isSkin,model){
 return new T.ShaderMaterial({
  vertexColors:true,side:isSkin?T.FrontSide:T.DoubleSide,
  uniforms:{hold:{value:0},cuff:{value:model.cuff},bone:{value:model.bone},
    elbow:{value:new T.Vector3()},turn:{value:new T.Vector4(0,0,0,1)}},
  defines:{PALM:isSkin?1:0},
  vertexShader:`
  varying vec3 tone;
  #if PALM
   attribute vec3 clasp,claspNormal;
   uniform float hold;
  #else
   attribute vec2 weight;
   uniform vec3 cuff,bone,elbow;
   uniform vec4 turn;
   vec3 rotateBy(vec4 q,vec3 v){
    return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);
   }
  #endif
  void main(){
   #if PALM
    vec3 p=mix(position,clasp,hold);
    vec3 n=mix(normal,claspNormal,hold);
   #else
    vec4 bent=normalize(mix(vec4(0.,0.,0.,1.),turn,weight.y));
    vec3 p=cuff+rotateBy(bent,position-cuff-weight.x*bone)
               +weight.x*mix(bone,elbow,weight.y);
    vec3 n=rotateBy(bent,normal);
   #endif
   vec4 w=modelMatrix*vec4(p,1.);
   n=normalize(mat3(modelMatrix)*n);
   vec3 eye=normalize(cameraPosition-w.xyz);
   vec3 light=vec3(-.595,.757,.27);
   float f=dot(n,light);
   float high=max(0.,dot(n,normalize(eye+light)));
   vec3 sun=vec3(1.23,.86,.54);
   vec3 bounce=vec3(.16,.2,.3)*max(0.,dot(n,vec3(.77,.48,.42)));
   vec3 fill=mix(vec3(.34,.2,.155),vec3(.56,.54,.55),n.y*.5+.5);
   #if PALM
    float wrap=max(0.,(f+.23)*.81);
    float rim=1.-abs(dot(eye,n));
    vec3 scatter=vec3(.107,.034,.015)*rim*rim*(.5+wrap);
    float crease=1.-smoothstep(.00035,.00165,abs(p.y+.049));
    float knuckle=smoothstep(.026,.041,p.y)*(1.-smoothstep(.041,.062,p.y));
    float ao=.94-.14*smoothstep(.095,.109,-p.y)-.19*crease-.095*knuckle;
    vec3 lit=ao*color*(.81*fill+bounce+sun*wrap)+scatter+sun*.062*pow(high,22.);
   #else
    vec3 lit=color*(fill+bounce+sun*max(0.,f))+sun*.022*pow(high,17.);
   #endif
   tone=sqrt(max(vec3(0.),lit));
   gl_Position=projectionMatrix*viewMatrix*w;
  }`,
  fragmentShader:'varying vec3 tone; void main(){gl_FragColor=vec4(tone,1.);}'
 })
}
export function hand(side,compact=false){
 const shape=detailedHand(compact)
 const group=new T.Group(),mirror=new T.Group()
 group.name=side<0?'左掌':'右掌';mirror.scale.x=side<0?-1:1;group.add(mirror)
 const skin=new T.Mesh(shape.palm,closeLight(true,shape))
 const sleeveMesh=new T.Mesh(shape.cloth,closeLight(false,shape))
 skin.name='掌と指';sleeveMesh.name='筒袖と手甲'
 // Mutating the pose never invalidates a vertex buffer or its bounds.
 skin.frustumCulled=sleeveMesh.frustumCulled=false
 mirror.add(skin,sleeveMesh)
 const u=sleeveMesh.material.uniforms,rotation=new T.Quaternion(),to=new T.Vector3()
 group.pose=(amount,eye)=>{
  skin.material.uniforms.hold.value=cl(amount)
  if(eye){
   const next=u.elbow.value.set(.313*side,-.492,-.045).applyQuaternion(eye.quaternion).add(eye.position)
   next.sub(group.position).applyQuaternion(rotation.copy(group.quaternion).invert())
   next.x*=side;next.sub(shape.cuff)
   rotation.setFromUnitVectors(shape.axis,to.copy(next).normalize())
   u.turn.value.copy(rotation)
  }
  return group
 }
 return group
}
// Blade with a raised shinogi, separate edge bevel and a wavy heat-treatment line.
function blade(compact){
 const B=batch()
 function section(y){
  const t=cl((y-25)/785)
  const kissaki=max(0,(y-752)/58)
  let back=-19.5+12*t-23*t*t
  let width=(38-7*t)*(1-kissaki**1.58*.997)
  return [back,width,(3.34-.62*smooth((y-706)/101))*(1-kissaki**2*.99)]
 }
 const stations=[
  [0,.62,0x4d5f72],[.015,.78,0x8eabc1],[.045,.82,0xd6e0de],
  [.08,.92,0x607489],[.134,.97,0xa5b9cb],[.205,1,0x7a8ea6],
  [.226,1,0xebf4ff],[.242,1,0x8194a3],[.640,1,0xbcd2e3],
  [.762,.97,0xb7ccdd],[.79,.91,0xe9f5ff],[.815,.777,0xd3e2ed],
  [.91,.215,0xc0d5db],[.97,.075,0xfcffff],[1,0,0xf2f9ff]
 ]
 for(let side of [-1,1]){
  B.grid(compact?45:74,stations.length-1,(t,v,j,i)=>{
   const y=6+t*804,[back,width,half]=section(y)
   let [u,x,c]=stations[i]
   let wave=.034*sin(y*.171)+.017*sin(y*.291+.03)+.009*sin(y*.52)
   if(i>=9&&i<=11){u+=wave*.62;x-=wave*.43}
   const sparkle=1+.06*sin(t*10+side)+.12*gauss(t-.43,.068)+.17*gauss(t-.81,.07)
   return [x*half*side,y,back+u*width,tint(c,sparkle)]
  },false,side<0)
 }
 B.grid(compact?21:34,2,(t,v)=>{
  let y=6+t*804,[back,width,half]=section(y)
  return [(v*2-1)*half*.62,y,back,tint(0x66768a)]
 },false)
 return B.done()
}
function hilt(compact){
 const B=batch()
 function lathe(rows,segments=28,detail=null){
  B.grid(rows.length-1,compact?Math.round(segments*.625):segments,(t,v,j,i)=>{
   const [y,x,z,col]=rows[j],a=v*tau
   let d=detail?detail(a,j):1
   return [x*d*cos(a),y,z*d*sin(a),tint(col)]
  })
 }
 const brass=0xc49246,foil=0xf4d184,bronze=0x88522a,black=0x1b1a1d
 lathe([[-271,.01,.01,black],[-270,12,15,bronze],[-251,12.8,16.2,0xe2c999],
  [-150,11.6,15.1,0xdbc190],[-25,12.8,16.2,0xe7d8b3],[-6,12,16,bronze]])
 // Silk strips cross over ray skin. The helical plaits stand proud of the core.
 for(const dir of [-1,1]){
  B.grid(compact?112:194,compact?3:5,(t,v)=>{
   const a=dir*t*tau*9.5, y=-260+t*227+(v-.5)*13.0
   const d=1.06+.033*sin(v*PI)+.016*sin(v*3*PI)+.031*dir*cos(a*2+dir*.18)
   const r=13-1.08*sin(PI*t)
   const brightness=.51+.38*sin(v*PI)+.24*sin(3*v*PI)
   return [r*cos(a)*d,y,(r+3.3)*sin(a)*d,tint(0x292835,brightness)]
  },false,dir>0)
 }
 lathe([[-275,.001,.001,brass],[-274,11,14.7,black],[-272,13.7,17.5,bronze],
  [-269,14.2,18.2,foil],[-267.9,14.5,18.7,black],[-260,14.8,19,black],
  [-258,14.6,18.9,brass],[-256,13,17.1,foil]])
 lathe([[-32,13,16.9,bronze],[-31,14.1,18.6,foil],[-29,14,18.9,brass],
  [-28,14,18.9,black],[-11,14.2,18.9,0x292125],[-10,14.3,18.8,bronze],
  [-9,14.5,19,foil],[-7,15,19.4,brass]])
 // Four-lobed iron tsuba, rolled brass rim and pierced openwork between spokes.
 const quatrefoil=a=>.95+.055*cos(a*4)
 lathe([[-4,18,22,bronze],[-4,25,30,0x352925],[-3,26,31,black],
  [3,26,31,black],[4,25,30,0x433431],[4,18,22,bronze]],48,quatrefoil)
 lathe([[-3.5,36.8,40.5,bronze],[-3.6,39,43,black],[-2.6,40,44,brass],
  [-1,41,45,bronze],[0,41,45,foil],[1,41,45,bronze],[2.6,40,44,brass],
  [3.6,39,43,black],[3.5,36.8,40.5,bronze],[-3.5,36.8,40.5,black]],64,quatrefoil)
 for(let n=0;n<12;n++){
  const a=n*tau/12
  B.grid(compact?4:6,compact?4:6,(t,u)=>{
   let b=a+.128*sin(PI*t),r=21+19*t
   let w=3.5+1.5*cos(t*tau)
   return [r*cos(b)*quatrefoil(b)-w*sin(b)*cos(u*tau),sin(u*tau)*3.28,
    (r+4)*sin(b)*quatrefoil(b)+w*cos(b)*cos(u*tau),tint(n%3===0?bronze:0x28242a)]
  })
 }
 lathe([[-7,14,18,bronze],[-6.5,19,22.7,foil],[-5,19.6,23.5,brass],[-4,19.3,23,bronze],
   [4,19.3,23,bronze],[5,19.6,23.5,brass],[6.5,19,22.7,foil],[7,7,18,brass]])
 for(let sign of [-1,1]){
  fineLine(B,compact?11:18,t=>{
    let a=t*tau,r=3.4+.75*sin(a*5)
    return [sign*14.65,-20+sin(a)*r,cos(a)*r]
   },.48,brass)
  fineLine(B,compact?11:20,t=>[sign*14.5,-56-t*52,4.1*sin(t*PI*3)],1.2,brass)
 }
 B.grid(4,compact?16:24,(t,v,j)=>{
  let a=v*tau
  return [rounded(cos(a),.32)*(6-1.3*t),7+t*26,rounded(sin(a),.27)*(20.8-t*.65),
   tint([bronze,brass,foil,brass,foil][j],1+.13*sin(a*2))]
 })
 return B.done()
}
let steel,tsuka
// Origin lies in the guard. The point is on the +Y end and the cutting edge faces +Z.
export function katana(compact=false){
 const index=+compact
 steel??=[];tsuka??=[]
 steel[index]??=blade(compact);tsuka[index]??=hilt(compact)
 const obj=new T.Group()
 obj.name='打刀'
 surface(obj,steel[index],{metalness:.32,roughness:.205,emissive:0x233242,side:T.DoubleSide},'刀身')
 surface(obj,tsuka[index],{metalness:.21,roughness:.47,side:T.DoubleSide},'柄・鍔')
 return obj
}
