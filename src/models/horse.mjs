// Campaign mounts, dapple grey and dark-point bay. Dimensions in metres, nose pointing along +Z.
// Cross-sections are authored along each anatomical contour. Limb rings
// share vertices and are resampled on their moving joint paths every pose.
import * as T from '../../vendor/three/three.mjs'

const {cos,sin,PI}=Math, TAU=2*PI
const bay=0x984b28, flank=0x55261c, sun=0xa65730, shadow=0x361d1c, dark=0x261e20
const black=0x161317, hair=0x241c1f, gleam=0x574039
const lacquer=0x591418, carmine=0xb22c1b, crimson=0xcb4325, indigo=0x30456a
const gold=0xbd8a43, brass=0xf4c878, hide=0x301910, ivory=0xf6e5c6
// Greys lighten first around the barrel and ribs. The points, muzzle, eyes,
// mane and tail retain dark pigment. All variation lives in the surface colours.
const greyPalette=new Map([
 [bay,0xc3c4c1],[flank,0x797878],[sun,0xddd9cd],[shadow,0x625c5d],[dark,0x413b3b],
 [0x552820,0x656162],[0x75402b,0xab9e8b],[0x763b27,0x8f8070],[0x473232,0x53494a],
 [hair,0x333035],[gleam,0x7a706b],[indigo,0x27465c],[lacquer,0x542023]
])
function mottle(x,y,z,grey){
 const freckles=cos(43*x+18*y-21*z)*sin(57*y+11*x+7*z)+.53*cos(61*z+14*y-32*x)
 const dapples=bell((freckles-.75)/.43)
 const mottled=grey?.27:.074
 const arc=.51+.41*cos(y*19.7-z*4+x*13)
 // Warmer reflective tips over dark roots. The larger, irregular whorls
 // stay legible in motion when the smaller markings merge on screen.
 const whorl=sin(17*y+5*z+sin(31*z)+12*x)*cos(22*z+7*x-6*y)
 return (grey?.91:.96)+mottled*(dapples-.27+arc*.39+.37*whorl)+.05*cos(z*21+y*9)
}
const bell=u=>Math.exp(-u*u)
const circles=[]
const V=(x,y,z)=>new T.Vector3(x,y,z)
const between=(a,b,t)=>a.map((v,j)=>v+(b[j]-v)*t)
const colorCache=new Map()
function pigment(c){
 if(!colorCache.has(c))colorCache.set(c,new T.Color(c))
 return colorCache.get(c)
}
const finish=new T.MeshStandardMaterial({vertexColors:true,roughness:.61,metalness:.03})
// One small atlas, shared by both horses. A broken silver rim surrounds
// each dapple. Short strokes run along the coat, crosswise on the saddle pad.
// UVs use the bind position so the surface follows the working muscles.
let dress
function surfaceFinish(){
 if(dress)return dress
 const w=256,h=192,cloth=144,texels=new Uint8Array(w*h*4)
 let seed=13259
 const rand=()=>((seed=seed*16807%2147483647)/2147483647)-.5
 const shade=new Float32Array(w*cloth)
 for(let k=0;k<512;k++){
  const x=Math.floor((rand()+.5)*w),y=Math.floor((rand()+.5)*cloth)
  const r=rand()+1.2,depth=.76+.5*rand()
  for(let j=-6;j<=6;j++)for(let i=-7;i<=7;i++){
   const d=(i*i*.54+j*j+1.9*rand())/(r*r)
   if(d>12)continue
   const index=(y+j+cloth)%cloth*w+(x+i+w)%w
   shade[index]+=depth*(d<5?49-14*d:2*d-45)
  }
 }
 for(let y=0;y<h;y++){
  let hair=0
  for(let x=0;x<w;x++){
   const j=y*w+x
   hair=.66*hair+rand()*33
   let v,warm=0
   if(y<cloth){
    const u=shade[j]*.72,fibre=rand()*56+hair
    v=219+fibre+u
    warm=Math.min(0,u*.15)+hair*.32
   }else{
    // Indigo brocade. Two staggered rows of diamonds and gilt stitches.
    const t=y-cloth
    const diamond=Math.abs((x+(t>=24?8:0))%16-8)+Math.abs(t%24-12)*.72
    const edge=Math.abs(diamond-6)<.95
    const weft=(x+y)%2?13:-13
    v=164+rand()*49+weft+(edge?65:diamond<2?83:0)
    warm=edge?31:0
   }
   for(let i=0;i<3;i++)texels[j*4+i]=Math.max(38,Math.min(255,v+warm*(1-i)))
   texels[4*j+3]=255
  }
 }
 for(let y=4;y<18;y++)for(let x=4;x<18;x++)texels.fill(237,(y*w+x)*4,(y*w+x)*4+3)
 const texture=new T.DataTexture(texels,w,h,T.RGBAFormat)
 texture.generateMipmaps=true
 texture.minFilter=T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter
 texture.repeat.set(2,2.7);texture.needsUpdate=true
 dress=finish.clone()
 dress.map=texture
 return dress
}

// Rings are perpendicular to their spine unless the artist supplies a
// reference normal. Carrying the local frame avoids twists at flexed joints.
function sweep(points,n,pos,cursor,axis,ringNormal,norm){
 let ax=axis[0],ay=axis[1],az=axis[2]
 const trig=circles[n]??=Array.from({length:n},(_,j)=>[cos(j*TAU/n),sin(j*TAU/n)])
 for(let i=0;i<points.length;i++){
  const p=points[i],a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)]
  let x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2]
  if(ringNormal){x=ringNormal[0];y=ringNormal[1];z=ringNormal[2]}
  const k=1/(Math.hypot(x,y,z)||1)
  x*=k;y*=k;z*=k
  const dot=ax*x+ay*y+az*z
  ax-=dot*x;ay-=dot*y;az-=dot*z
  let len=Math.hypot(ax,ay,az)
  if(len<1e-6){ax=-z;ay=x;az=y;len=Math.hypot(ax,ay,az)}
  ax/=len;ay/=len;az/=len
  const bx=y*az-z*ay,by=z*ax-x*az,bz=x*ay-y*ax
  const h=p[4]??p[3],ratio=p[3]/h
  // Take a derivative along each joint path. This gives the taper of a
  // fetlock or cannon bone without tracing every triangle in the moving mesh.
  const slope=norm&&n>5?(ringNormal ? .22 : Math.max(-.79,Math.min(.79,(a[3]-b[3])*k))):0
  for(let j=0;j<n;j++){
   const u=p[3]*trig[j][0],v=h*trig[j][1]
   if(norm){
    const nu=trig[j][0],nv=trig[j][1]*ratio
    const f=1/Math.sqrt(nu*nu+nv*nv+slope*slope)
    norm[cursor]=(nu*ax+nv*bx+slope*x)*f
    norm[cursor+1]=(nu*ay+nv*by+slope*y)*f
    norm[cursor+2]=(nu*az+nv*bz+slope*z)*f
   }
   pos[cursor++]=p[0]+u*ax+v*bx
   pos[cursor++]=p[1]+u*ay+v*by
   pos[cursor++]=p[2]+u*az+v*bz
  }
 }
}
class Surface {
 constructor(grey=false){this.grey=grey;this.xyz=[];this.colors=[];this.tri=[];this.jobs=[];this.patterns=[]}
 loft(rows,c,n=12,axis=[1,0,0],normal=null,closed=true){
  const offset=this.xyz.length,start=offset/3
  sweep(rows,n,this.xyz,offset,axis,normal)
  for(let i=0;i<rows.length;i++)for(let j=0;j<n;j++){
   const k=start+i*n+j,l=start+i*n+(j+1)%n
   const key=rows[i][5]??c, col=pigment(this.grey?greyPalette.get(key)??key:key)
   const coat=key===bay||key===flank||key===sun
   const s=coat?mottle(this.xyz[3*k],this.xyz[3*k+1],this.xyz[3*k+2],this.grey):1+.145*cos(5*j+i*5.73)
   this.colors.push(col.r*s,col.g*s,col.b*s)
   if(i)this.tri.push(k-n,l-n,k,l-n,l,k)
   if(closed&&j>0&&j<n-1){
    if(!i)this.tri.push(start,l,k)
    if(i===rows.length-1)this.tri.push(start+i*n,k,l)
   }
  }
  return offset
 }
 moving(fn,c,n=10,axis=[1,0,0],normal=null){
  const off=this.loft(fn(),c,n,axis,normal)
  this.jobs.push((p,norm)=>sweep(fn(),n,p,off,axis,normal,norm))
  return off
 }
 // Prebake the break in the light where one muscle overlaps another.
 grade(off,n,fn){
  for(let i=off;i<this.xyz.length;i+=3){
   const j=(i-off)/3
   const s=fn(this.xyz[i],this.xyz[i+1],this.xyz[i+2],Math.floor(j/n),TAU*(j%n)/n,i)
   this.colors[i]*=s
   this.colors[i+1]*=s*.95+.05
   this.colors[i+2]*=s*.82+.18
  }
 }
 // Sinusoidally sampled ovoids with a pitch in the sagittal plane.
 egg(c,x,y,z,w,h,d,tilt=0,n=10){
  const parts=Math.max(3,Math.floor(n*.5)),col=pigment(this.grey?greyPalette.get(c)??c:c),sp=sin(tilt),cp=cos(tilt)
  const base=this.xyz.length/3,last=base+(parts-1)*n+1
  const point=(u,v,t)=>{
   this.xyz.push(x+u,y+v*cp-t*sp,z+v*sp+t*cp)
   const f=.89+.23*v/h+.045*t/d
   this.colors.push(f*col.r,f*col.g,f*col.b)
  }
  point(0,0,-d)
  for(let i=1;i<parts;i++){
   const a=(i/parts-.5)*PI,r=cos(a),dz=d*sin(a),start=base+1+(i-1)*n
   for(let j=0;j<n;j++){
    const k=start+j,l=start+(j+1)%n
    point(w*r*cos(TAU*j/n),h*r*sin(TAU*j/n),dz)
    if(i===1)this.tri.push(base,l,k)
    else this.tri.push(k-n,l-n,k,l-n,l,k)
    if(i===parts-1)this.tri.push(k,l,last)
   }
  }
  point(0,0,d)
 }
 cord(c,r,pts,n=6,axis=[1,0,0]){
  this.loft(pts.map(p=>[...p,r,r]),c,n,axis,null,false)
 }
 loop(c,x,y,z,ry,rz,w,n=12){
  const pts=[]
  for(let i=0;i<=n;i++)pts.push([x,y+ry*cos(i*TAU/n),z+rz*sin(i*TAU/n)])
  this.cord(c,w,pts,5)
 }
 pattern(from,kind='coat'){
  this.patterns.push([from,this.xyz.length,kind])
 }
 mesh(name){
  const geo=this.geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(this.xyz,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(this.colors,3))
  geo.setIndex(this.tri)
  geo.computeVertexNormals()
  if(this.jobs.length){
   geo.attributes.position.setUsage(T.DynamicDrawUsage)
   geo.attributes.normal.setUsage(T.DynamicDrawUsage)
   geo.boundingSphere=new T.Sphere(V(0,1.05,0),2.55)
  }
  if(this.patterns.length){
   const uv=new Float32Array(this.xyz.length/3*2)
   for(let j=0;j<uv.length;j+=2){uv[j]=.02;uv[j+1]=.02}
   for(let [from,to,kind] of this.patterns)for(let i=from;i<to;i+=3){
    const x=this.xyz[i],y=this.xyz[i+1],z=this.xyz[i+2],p=i/3*2
    const pad=kind==='pad'
    const u=pad?.5+1.09*(z+.095):.39+.339*z+.133*x+.049*y
    const v=pad?.871+.436*(y-1.102):.059+.309*y+.049*x-.026*z
    uv[p]=Math.max(.009,Math.min(.991,u))/2
    uv[p+1]=Math.max(.015,Math.min(pad?.991:.737,v))/2.7
   }
   geo.setAttribute('uv',new T.BufferAttribute(uv,2))
  }
  const mesh=new T.Mesh(geo,this.patterns.length?surfaceFinish():finish)
  mesh.name=name;mesh.castShadow=true;mesh.receiveShadow=true
  this.xyz=this.tri=this.colors=null
  return mesh
 }
 update(){
  const {position,normal}=this.geo.attributes
  for(const f of this.jobs)f(position.array,normal.array)
  position.needsUpdate=normal.needsUpdate=true
 }
}
// The r160 renderer clears this array after each upload. Keep one
// descriptor per fixed span and reuse it for the duration of the mount.
function upload(attr,spans){
 attr.clearUpdateRanges()
 for(let i=0;i<spans.length;i++)attr.updateRanges.push(spans[i])
 attr.needsUpdate=true
}
// Each moving patch consists of complete, isolated triangles. Collect their
// position offsets once. Rebuild area-weighted normals in the existing buffers
// without touching the sculpted neck, tack or other fixed surfaces.
function movingNormals(geometry,spans){
 const {position,normal}=geometry.attributes,p=position.array,n=normal.array
 normal.setUsage(T.DynamicDrawUsage)
 const index=geometry.index.array,offsets=[]
 for(let j=0;j<index.length;j+=3){
  const a=3*index[j]
  if(spans.some(s=>a>=s.start&&a<s.start+s.count))
   offsets.push(a,3*index[j+1],3*index[j+2])
 }
 const faces=new Uint32Array(offsets)
 return ()=>{
  for(const s of spans)n.fill(0,s.start,s.start+s.count)
  for(let j=0;j<faces.length;j+=3){
   const a=faces[j],b=faces[j+1],c=faces[j+2]
   const u=p[c]-p[b],v=p[c+1]-p[b+1],w=p[c+2]-p[b+2]
   const l=p[a]-p[b],m=p[a+1]-p[b+1],r=p[a+2]-p[b+2]
   const x=v*r-w*m,y=w*l-u*r,z=u*m-v*l
   n[a]+=x;n[a+1]+=y;n[a+2]+=z
   n[b]+=x;n[b+1]+=y;n[b+2]+=z
   n[c]+=x;n[c+1]+=y;n[c+2]+=z
  }
  for(const s of spans)for(let j=s.start,end=j+s.count;j<end;j+=3){
   const x=n[j],y=n[j+1],z=n[j+2],scale=1/(Math.sqrt(x*x+y*y+z*z)||1)
   n[j]=x*scale;n[j+1]=y*scale;n[j+2]=z*scale
  }
 }
}
function barrel(grey){
 const s=new Surface(grey),fringe=[]
 // The loin narrows behind the girth, with the withers higher than the back.
 const contours=[
  [-.918,1.119,.045,.084,shadow],[-.886,1.117,.168,.174,flank],
  [-.816,1.118,.250,.238,bay],[-.713,1.114,.316,.282,bay],
  [-.601,1.123,.347,.302,sun],[-.493,1.118,.334,.296,bay],
  [-.357,1.082,.286,.284,flank],[-.233,1.052,.292,.304,bay],
  [-.084,1.045,.32,.321,bay],[.064,1.047,.333,.329,bay],
  [.195,1.063,.325,.335,bay],[.318,1.098,.302,.346,bay],
  [.437,1.120,.291,.348,bay],[.536,1.112,.283,.317,bay],
  [.637,1.098,.271,.276,bay],[.731,1.107,.233,.229,bay],
  [.796,1.135,.156,.177,flank],[.832,1.15,.058,.113,shadow]
 ]
 const N=26
 s.loft(contours.map(([z,y,w,h,c])=>[0,y,z,w,h,c]),bay,N,[1,0,0],[0,0,1])
 for(let i=0;i<contours.length;i++)for(let j=0;j<N;j++){
  const index=(i*N+j)*3
  const top=sin(j*TAU/N),z=contours[i][0]
  const croup=bell((z+.66)/.18),shoulder=bell((z-.57)/.15)
  const sheen=(croup+shoulder)*bell((top-.49)/.26)
  const darken=.43*bell((top-.13)/.21)*(croup+shoulder)+.20*bell((z+.43)/.12)
  s.xyz[index]*=1+.055*sheen-.034*darken
  const pelvis=bell((top-.69)/.21)*bell((z+.51)/.158)
  const notch=bell((top-.5)/.094)*bell((z+.65)/.19)
  const rear=bell((top+.29)/.29)*croup
  // Round the lateral haunch and cut a diagonal groove where the
  // hamstring drops behind the biceps femoris. Split the pectorals.
  const crease=bell((z+.763+top*.092)/.073)*bell((top+.25)/.58)
  const haunch=bell((z+.642+top*.125)/.084)*bell((top+.17)/.59)
  const sternum=bell((z-.797)/.084)*bell(s.xyz[index]/.081)
  const pec=bell((z-.71-.09*top)/.11)*bell((top+.27)/.45)
  const groove=bell((z-.545-.125*top)/.084)*bell((top+.29)/.41)
  s.xyz[index]*=1+.059*pec-.046*groove+.067*pelvis-.043*notch+.026*rear-.086*crease+.064*haunch
  s.xyz[index+2]-=.038*sternum
  // Cast shadow beneath the saddle pad and a softer light across the ribs.
  const rib=bell((z-.337-.14*top)/.24)*bell((top+.19)/.42)
  const saddleShade=bell((z+.072)/.42)*bell((top+.34)/.53)
  const shade=.82+.13*rib-.21*saddleShade+.27*pec-.26*groove+.39*top+.21*sheen-.78*darken+.24*pelvis-.21*notch+.27*rear+.04*cos(j*TAU/N*3)-.34*crease+.28*haunch-.28*sternum
  for(let a=0;a<3;a++)s.colors[index+a]*=shade
 }
 s.pattern(0)
 // Girth under the belly, visible behind the rider's shin.
 const arch=(z,w,h,y,r,material,n=18)=>{
  let rows=[]
  for(let j=0;j<=n;j++){
   const a=j*TAU/n
   rows.push([w*sin(a),y+h*cos(a),z,r,.013])
  }
  s.loft(rows,material,4,[0,0,1])
 }
 arch(.12,.338,.338,1.057,.046,hide)
 arch(.093,.351,.347,1.057,.007,gold)
 arch(.147,.351,.347,1.057,.007,gold)
 for(const i of [-1,1]){
  const x=v=>v*i
  // Deep folded saddle cloth with embroidered hem, padded lacquered flaps.
  const valance=[
   [x(.278),.98,-.5,.049,.113],
   [x(.282),1.049,-.445,.063,.201],
   [x(.271),1.107,-.288,.075,.247],
   [x(.275),1.102,-.09,.079,.236],
   [x(.297),1.088,.097,.071,.212],
   [x(.28),1.076,.263,.066,.201],
   [x(.276),1.085,.311,.056,.16]
  ]
  const cloth=s.loft(valance,indigo,12,[1,0,0],[0,0,1])
  s.pattern(cloth,'pad')
  s.grade(cloth,12,(u,y,z,k)=>.97+.22*cos(k*2.39)+.13*sin(y*24)-.43*bell((z-.1)/.15))
  for(const [c,r,d] of [[gold,.013,.013],[crimson,.018,.04],[gold,.008,.069]]){
   s.cord(c,r,valance.map(([u,y,z,w,h])=>[u+i*w*.54,y-h+d,z]))
  }
  // One contiguous dynamic range per flank. Hang each fringe from the
  // actual embroidered hem rather than a horizontal row in mid-air.
  for(let j=0;j<10;j++){
   const t=(j+.56)*6/10,line=Math.floor(t)
   const [u,y,z,w,h]=between(valance[line],valance[line+1],t-line)
   const base=y-h+.013,edge=u+i*w*.53
   const drop=.094+.015*cos(j*3.1)
   const start=s.xyz.length
   s.loft([[edge,base,z,.012,.012],[edge+i*.011,base-.021,z,.012,.014,gold],
    [edge+i*.014,base-.033,z,.009,.009],[edge+i*.018,base-drop,z-.008,.021,.023]],j%2?lacquer:crimson,4)
   fringe.push([start,s.xyz.length,base,i,j*.47,undefined,true])
  }
  s.loft([
   [x(.219),1.166,-.324,.055,.079],[x(.246),1.153,-.274,.082,.182],
   [x(.286),1.134,-.105,.087,.202],[x(.303),1.159,.074,.079,.196],
   [x(.284),1.18,.213,.064,.121]
  ],lacquer,12,[1,0,0],[0,0,1])
  // The clan device is visible behind the rider, clear of his knee.
  s.loop(brass,x(.364),1.12,-.244,.071,.075,.009)
  for(let k=0;k<3;k++){
   let a=TAU*k/3
   s.egg(brass,x(.367),1.12+cos(a)*.031,-.244+sin(a)*.032,.009,.023,.023,0,6)
  }
  // Breast collar and crupper wrap around the moving shoulders and croup.
  const breast=[[x(.236),1.325,.205],[x(.302),1.243,.34],[x(.339),1.148,.477],[x(.336),1.08,.62],[x(.269),1.017,.769],[x(.137),1.008,.846],[0,.992,.864]]
  const rump=[[x(.246),1.294,-.321],[x(.317),1.242,-.421],[x(.37),1.191,-.558],[x(.382),1.157,-.694],[x(.329),1.127,-.818],[x(.192),1.137,-.917],[0,1.165,-.936]]
  for(const line of [breast,rump]){
   s.cord(hide,.035,line,6)
   s.cord(carmine,.023,line.map(([u,y,z])=>[u*1.045,y+.008,z*1.012]),6)
   s.cord(gold,.005,line.map(([u,y,z])=>[u*1.08,y+.027,z*1.022]),4)
   for(const [u,y,z] of line.slice(2,6))s.egg(brass,u*1.099,y,z*1.024,.019,.017,.017,0,5)
  }
  // Twin shirigai cords over the haunch, gathered on a gilt fitting.
  const plait=[[x(.159),1.456,-.321],[x(.218),1.394,-.458],[x(.273),1.355,-.612],[x(.289),1.287,-.719],[x(.346),1.194,-.751],[x(.37),1.141,-.762]]
  s.cord(carmine,.02,plait,6)
  s.cord(gold,.007,plait.map(([u,y,z])=>[u+x(.013),y+.012,z+.007]),4)
  s.egg(brass,x(.382),1.15,-.757,.026,.06,.059,0,8)
  s.egg(lacquer,x(.403),1.15,-.757,.012,.035,.035,0,7)
  s.egg(gold,x(.381),1.125,.54,.018,.063,.064,0,8)
  s.egg(lacquer,x(.39),1.128,.54,.016,.039,.04,0,8)
  // Japanese enclosed stirrup with arched suspension.
  s.cord(hide,.019,[[x(.355),1.28,.076],[x(.38),1.008,.083],[x(.39),.935,.152]])
  s.loop(gold,x(.39),.933,.15,.028,.025,.008)
  s.cord(black,.019,[[x(.39),.919,.15],[x(.39),.897,.209],[x(.39),.798,.252],[x(.39),.764,.196],[x(.39),.761,.056]])
  s.egg(black,x(.381),.749,.09,.074,.015,.127,0,9)
  s.cord(gold,.007,[[x(.441),.757,-.018],[x(.451),.757,.128],[x(.439),.766,.182],[x(.414),.819,.215]])
  // Silk tassels gathered below the shirigai, with a second gilt boss
  // and indigo binding. Retain the attachment coordinates for cloth lag.
  s.egg(brass,x(.413),1.15,-.757,.012,.018,.018,0,7)
  s.egg(brass,x(.407),1.128,.54,.014,.02,.02,0,7)
  for(let k=0;k<4;k++){
   const x0=x(.36+k*.005),y0=1.154-k*.004,z0=-.803+.031*k
   const first=s.xyz.length
   s.loft([[x0,y0,z0,.012,.013],[x0*1.04,y0-.06,z0-.026,.014,.014,indigo],
    [x0*1.055,y0-.091,z0-.035,.017,.017],[x0*1.065,y0-.187,z0-.067,.023,.022],
    [x0*1.044,y0-.327+.04*cos(k*5),z0-.116,.02,.023]],k%2===1?carmine:crimson,5)
   s.egg(gold,x0*1.046,y0-.068,z0-.029,.023,.019,.023,0,5)
   fringe.push([first,s.xyz.length,y0,i,.41*k])
  }
 }
 s.egg(lacquer,0,.987,.878,.056,.057,.021)
 s.egg(gold,0,.989,.894,.04,.042,.018)
 for(let k=-2;k<=2;k++){
  s.loft([[.011*k,.952,.87,.008,.013],[.014*k,.902,.864,.009,.014],[.016*k,.814,.842,.016,.021],[.022*k,.738+.011*k*k,.803,.019,.017]],k%2===0?lacquer:crimson,4)
 }
 // Wood and leather saddle, raised front and rear bows.
 s.egg(hide,0,1.365,-.054,.27,.082,.37,.011,10)
 for(const [z,height] of [[-.331,.187],[.207,.132]]){
  const arch=[]
  for(let j=-7;j<=7;j++){
   const a=j*1.81/7
   arch.push([.247*sin(a),1.342+height*cos(a),z+.033*sin(a)**2,.042,.064])
  }
  s.loft(arch,black,7,[0,0,1])
  s.cord(gold,.011,arch.map(([x,y,z])=>[x*1.13,y+.042,z-.023]),5,[0,0,1])
 }
 const mesh=s.mesh('Kura • horse and saddle')
 const attr=mesh.geometry.attributes.position.setUsage(T.DynamicDrawUsage)
 for(const part of fringe)part[5]=attr.array.slice(part[0],part[1])
 const tassels=[]
 for(const [start,end] of fringe){
  const prev=tassels.at(-1)
  if(prev&&prev.start+prev.count===start)prev.count=end-prev.start
  else tassels.push({start,count:end-start})
 }
 // Include the swing of the long rear tassels even when the first pose
 // rendered was at rest. Avoid culling the saddle at portrait screen edges.
 mesh.geometry.computeBoundingSphere()
 mesh.geometry.boundingSphere.radius=Math.max(mesh.geometry.boundingSphere.radius,1.306)
 const shadeFringe=movingNormals(mesh.geometry,tassels)
 mesh.swing=(a,moving,clock)=>{
  for(const [start,end,y,side,lag,rest,short] of fringe){
   const angle=(short?.29+.20*sin(a-lag*.35)+.084*sin(2*a-lag):.504+.24*sin(a-lag))*moving+.05*sin(clock*2.3+side)
   const pull=sin(angle),rise=1-cos(angle),spread=side*(.07+.086*sin(a+lag))*moving,drag=.66*sin(2*a-lag*1.8)*moving
   for(let k=start;k<end;k+=3){
    const u=k-start,d=y-rest[u+1]
    attr.array[k]=rest[u]+d*spread
    attr.array[k+1]=rest[u+1]+d*(rise+d*drag*pull)
    attr.array[k+2]=rest[u+2]-d*(pull+d*drag*.76)
   }
  }
  shadeFringe()
  upload(mesh.geometry.attributes.normal,tassels)
  upload(attr,tassels)
 }
 return mesh
}
const poll=V(0,1.782,1.017)
function neckAndSkull(grey){
 const s=new Surface(grey),ears=[],eyes=[],nares=[]
 // Neck, shoulder to poll. Keep the throat line concave as the head rocks.
 const neck=s.loft([
  [0,1.125,.446,.217,.271,flank],[0,1.237,.54,.236,.319,bay],
  [0,1.315,.592,.238,.309,bay],[0,1.385,.632,.226,.296,bay],
  [0,1.44,.674,.209,.278,bay],[0,1.51,.704,.192,.257,bay],
  [0,1.575,.748,.168,.239,bay],[0,1.64,.782,.151,.219,bay],
  [0,1.702,.823,.137,.199,bay],[0,1.746,.87,.128,.169,bay],
  [0,1.778,.918,.123,.154,bay],[0,1.788,.984,.119,.149,bay],
  [0,1.766,1.032,.112,.119,flank],[0,1.699,1.119,.104,.087,flank]
 ],bay,28)
 s.grade(neck,28,(x,y,z,k,a,idx)=>{
  // Broad splenius running from the withers to the poll and the narrow
  // brachiocephalic ridge falling from beneath the jaw to the shoulder.
  const u=sin(a),t=k/13,falloff=sin(PI*t)
  const broad=bell((u-.27-.17*cos(t*4))/.33)
  const groove=bell((u+.24-.31*(t-.6))/.162)
  const ridge=bell((u+.59-.28*(t-.4))/.17)
  const throat=bell((u+.85)/.12)
  const crest=bell((u-.79)/.23),tendon=bell((u+.08-.16*cos(t*3.9))/.142)
  s.xyz[idx]*=1+falloff*(.116*broad-.107*groove+.084*ridge-.072*throat+.047*tendon-.04*crest)
  s.xyz[idx+1]+=.022*crest*falloff
  return .79+.23*u+.11*bell((k-1.9)/1.7)+falloff*(.47*broad-.31*groove+.35*ridge-.21*throat+.18*tendon-.26*crest)+.045*sin(y*29+u)
 })
 // Forehead and muzzle. The bridge runs forward and down at 48 degrees.
 const skull=[
  [0,1.828,.988,.102,.073,flank],[0,1.784,1.056,.14,.132,bay],
  [0,1.712,1.104,.152,.165,bay],[0,1.646,1.161,.136,.156,bay],
  [0,1.575,1.224,.111,.139,bay],[0,1.515,1.286,.096,.121,bay],
  [0,1.439,1.355,.086,.103,flank],[0,1.391,1.403,.095,.099,shadow],
  [0,1.351,1.447,.108,.097,0x473232],[0,1.316,1.466,.105,.084,dark],
  [0,1.293,1.482,.082,.057,dark],[0,1.275,1.491,.025,.018,dark]
 ]
 const axis=[0,-.729,.684]
 const face=s.loft(skull,bay,26,[1,0,0],axis)
 s.grade(face,26,(x,y,z,k,a,idx)=>{
  const u=sin(a),bridge=bell((u-.84)/.18)*bell((k-4.5)/2.4)
  const cheek=bell((u-.19)/.21)*bell((k-3.9)/1.42)
  const orbit=bell((y-1.752)/.052)*bell((z-1.168)/.069)
  const jaw=bell((u+.39)/.37)*bell((k-3)/1.42)
  const nasal=bell((u-.48)/.31)*bell((k-8)/.9)
  s.xyz[idx]*=1+.087*bridge+.069*cheek-.115*orbit+.092*jaw-.20*nasal
  const taper=bell((k-5.2)/1.52)*Math.max(0,u)
  s.xyz[idx+1]-=.011*taper
  s.xyz[idx+2]-=.008*taper
  return .82+.24*u+.21*jaw+.28*bridge+.27*cheek-.45*orbit+.24*bell((k-8.6)/1.2)-.56*nasal
 })
 s.pattern(0)
 s.egg(dark,0,1.286,1.391,.089,.053,.093,.63,10)
 // Pale blaze tapering toward the nostrils.
 s.loft(skull.slice(1,9).map(([x,y,z,w,h],n)=>[
  .006*sin(n*2),y+h*.684-.002-.011*bell((n-4.2)/1.52),z+h*.729-.002-.008*bell((n-4.2)/1.52),[.029,.041,.026,.019,.017,.015,.011,.004][n],.008
 ]),ivory,7,[1,0,0],axis)
 for(const i of [-1,1]){
  const x=a=>a*i
  const masseter=s.xyz.length
  s.egg(bay,x(.068),1.63,1.09,.094,.122,.143,.42,14)
  s.pattern(masseter)
  s.grade(masseter,14,(u,y,z)=>.61+.52*bell((y-.54*z-1.047)/.056)+.14*bell((z-1.07)/.05))
  // Deep set orbit, sloping upper eyelid and a small reflected point of sky.
  s.egg(0x552820,x(.119),1.748,1.155,.041,.046,.062,-.16,10)
  s.egg(flank,x(.119),1.778,1.147,.035,.029,.059,.3,8)
  const lid=s.xyz.length
  s.egg(0x201513,x(.148),1.749,1.163,.018,.022,.036,-.18,9)
  s.egg(0x321b13,x(.158),1.747,1.166,.009,.017,.019,-.21,8)
  s.egg(0x070608,x(.164),1.748,1.166,.005,.007,.018,-.18,8)
  s.egg(0xfff8eb,x(.169),1.754,1.173,.004,.004,.005,-.27,5)
  eyes.push([lid,new Float32Array(s.xyz.slice(lid))])
  s.cord(0x75402b,.008,[[x(.132),1.786,1.11],[x(.151),1.787,1.137],[x(.156),1.78,1.163],[x(.147),1.775,1.182],[x(.124),1.753,1.21]],6)
  s.cord(0x241814,.0045,[[x(.151),1.745,1.127],[x(.16),1.761,1.148],[x(.164),1.764,1.167],[x(.156),1.762,1.185],[x(.134),1.749,1.203]],5)
  s.cord(0x763b27,.004,[[x(.15),1.731,1.137],[x(.158),1.725,1.158],[x(.151),1.731,1.181],[x(.133),1.741,1.207]],5)
  // Revolve the alar fold inward so both the rim and dark opening have depth.
  const nostril=s.loft([
   [x(.068),1.369,1.469,.059,.045,shadow],[x(.083),1.381,1.483,.054,.04,0x553a35],
   [x(.094),1.386,1.491,.043,.029,0x674b40],[x(.097),1.388,1.493,.038,.024,0x503730],
   [x(.095),1.386,1.491,.032,.02,black],[x(.093),1.385,1.49,.024,.016,0x0f0d0e]
  ],dark,12,[0,.69,-.72],[i*.782,.456,.43])
  s.grade(nostril,12,(u,y,z,k,a,idx)=>{
   s.xyz[idx+1]+=.006*sin(2*a)
   return .84+.35*cos(a)
  })
  nares.push([nostril,new Float32Array(s.xyz.slice(nostril))])
  s.cord(black,.0048,[[x(.082),1.355,1.356],[x(.09),1.331,1.383],[x(.084),1.308,1.409],[x(.07),1.28,1.438],[x(.042),1.26,1.468],[0,1.257,1.48]],5)
  s.cord(0x63443b,.004,[[x(.081),1.317,1.388],[x(.075),1.293,1.421],[x(.068),1.271,1.446]],5)
  // Ears are flattened blades with a darker inner fold.
  const listen=i>0?.05:-.007
  const ear=s.loft([[x(.07),1.83,1.008,.037,.029,bay],[x(.085),1.878,1.011,.039,.034,bay],
   [x(.093),1.913,1.026+listen*.45,.041,.038,flank],[x(.104),1.958,1.049+listen*.69,.029,.025,dark],
   [x(.111),1.986,1.068+listen,.013,.015,hair],[x(.115),1.996,1.079+listen,.002,.003,hair]],flank,12)
  s.grade(ear,12,(u,y,z,k,a,idx)=>{
   const cavity=bell((sin(a)+.98)/.22)*bell((k-2.61)/1.67)
   s.xyz[idx+2]-=.023*cavity
   return 1.06-.85*cavity
  })
  ears.push([ear,i,new Float32Array(s.xyz.slice(ear))])
  const cheek=[[x(.095),1.878,1.066],[x(.155),1.814,1.079],[x(.168),1.708,1.096],[x(.152),1.61,1.171],[x(.113),1.481,1.302],[x(.106),1.347,1.373]]
  s.cord(hide,.018,cheek,7)
  s.cord(gold,.004,cheek.map(([u,y,z])=>[u+x(.014),y+.004,z+.004]))
  s.cord(lacquer,.017,[[x(.154),1.814,1.079],[x(.118),1.833,1.138],[x(.064),1.855,1.174],[0,1.867,1.177]])
  s.cord(hide,.014,[[x(.158),1.736,1.087],[x(.146),1.587,1.029],[x(.102),1.526,1.084],[0,1.515,1.148]])
  // The noseband sits on top of the blaze. Narrow leather piping and a
  // stepped buckle follow its curve instead of cutting into the muzzle.
  const nose=[[x(.106),1.443,1.318],[x(.111),1.474,1.356],[x(.1),1.503,1.384],
   [x(.067),1.53,1.4],[x(.034),1.551,1.425],[x(.012),1.555,1.432],[0,1.555,1.432]]
  s.cord(lacquer,.022,nose,7)
  for(const side of [-1,1])s.cord(gold,.0045,nose.map(([u,y,z])=>
   [u*1.055,y+.016*side+.008,z-.013*side+.009]),4)
  s.egg(brass,x(.119),1.468,1.356,.016,.021,.02,0,6)
  s.egg(hide,x(.132),1.468,1.356,.009,.013,.012,0,5)
  s.egg(gold,x(.166),1.727,1.093,.024,.043,.043,0,8)
  s.egg(lacquer,x(.183),1.727,1.093,.013,.029,.029,0,8)
  s.egg(brass,x(.195),1.727,1.093,.008,.012,.012,0,6)
  s.loop(gold,x(.125),1.35,1.358,.035,.037,.008,12)
  s.cord(hide,.008,[[x(.127),1.369,1.349],[x(.111),1.392,1.324],[x(.077),1.426,1.279],[0,1.449,1.245]])
  for(let j=0;j<4;j++)s.loft([
   [x(.157),1.698,1.077,.010,.008],[x(.169),1.644,1.067-j*.009,.008,.007],
   [x(.179),1.557+.013*j,1.028-.011*j,.014,.013]
  ],j%2?crimson:lacquer,5)
 }
 s.egg(gold,0,1.869,1.183,.032,.031,.019)
 s.egg(crimson,0,1.872,1.195,.019,.018,.015)
 // Mane follows the arched crest. Interleaved locks carry their own wave
 // weight, leaving the roots attached to the poll as the animal moves.
 const locks=[[1.438,.421],[1.515,.47],[1.611,.503],[1.69,.566],[1.783,.624],[1.853,.697],[1.903,.798],[1.93,.889],[1.921,.969]]
 const crestStart=s.loft(locks.map(([y,z],j)=>[0,y,z,.047+.008*sin(j),.038]),hair,8)
 for(let j=-3;j<=3;j++){
  s.loft([[0,1.914,1.006,.037,.025],[.012*j,1.916,1.084,.027,.021],[.018*j-.008,1.902,1.153,.021,.015],[.025*j-.027,1.867,1.198,.009,.008],[.019*j-.043,1.805+.049*sin(j*2),1.238-.028*cos(3*j),.001,.002]],j%3===0?gleam:j%2?hair:black,4)
 }
 const offset=s.xyz.length,wave=[],roots=[]
 for(let j=0;j<26;j++){
  const f=(j+.17)*8/26,k=Math.floor(f),[y,z]=between(locks[k],locks[k+1],f-k)
  const side=j%2===0?-1:1
  const fine=j%5<2
  const length=(fine?.309:.246)+.086*cos(j*3.8),spill=(fine?.299:.231)+.066*sin(j*1.73)
  roots.push(f)
  const span=Math.min(length,(z-.31)*.92)
  const color=[hair,black,gleam,0x2b201f,black,0x20181c,0x32231e][j%7]
  const strand=s.loft(Array.from({length:7},(_,a)=>{
   const t=a/6,fly=sin(t*PI),r=(1-t**1.45)*((fine?.022:.045)+.008*cos(j*4.21))+.001
   const lateral=side*(.016+(.134+.042*cos(j*4.21))*t+.062*fly+.012*fly*sin(j+5*t))
   const arch=(.054+.052*sin(j*2.3))*fly-spill*t*t-.018*(1-t)
   const phi=.39*j-3.6*t
   wave.push(t*t*cos(phi),t*t*sin(phi),t*t,t*fly)
   return [lateral,y+arch,z-span*t+.016*sin(j*1.4)*fly,r,r*1.29]
  }),color,4)
  s.grade(strand,4,(x,y,z,k,a)=>{
   const u=k/6
   return .91+.57*bell((u-.51)/.21)+.35*cos(a*2+.64*j)
  })
 }
 const mane=s.mesh('Poll, bridle, bit and mane')
 const pos=mane.geometry.attributes.position,rest=pos.array.slice(offset)
 // Let the neck's lower rings pick up the same light as the shoulder.
 const norm=mane.geometry.attributes.normal
 for(let k=0;k<28*5;k++){
  const shoulder=V(pos.getX(k),.71*(pos.getY(k)-1.115),.85*(pos.getZ(k)-.515)).normalize()
  const blend=.81*bell((Math.floor(k/28)-1.7)/1.94)
  const n=V().fromBufferAttribute(norm,k).lerp(shoulder,blend).normalize()
  norm.setXYZ(k,n.x,n.y,n.z)
 }
 for(const part of ears)part.push(norm.array.slice(part[0],part[0]+part[2].length))
 pos.setUsage(T.DynamicDrawUsage)
 norm.setUsage(T.DynamicDrawUsage)
 // The skull follows the poll joint. Skin only the arched neck and
 // crest back toward the shoulder, with the same weights on each hair root.
 // This permits a nod while the noseband, cheekpiece and bit stay rigid.
 const skin=new Float32Array(pos.array.length/3)
 const weight=t=>{const f=Math.max(0,Math.min(1,t));return 1-f*f*(3-2*f)}
 for(let k=0;k<14;k++)skin.fill(weight((k-6)/6),k*28,(k+1)*28)
 for(let k=0;k<9;k++)skin.fill(weight((k-4.25)/3.9),crestStart/3+8*k,crestStart/3+8*(k+1))
 for(let k=0;k<26;k++)skin.fill(weight((roots[k]-4.25)/3.9),offset/3+28*k,offset/3+28*(k+1))
 const bind=pos.array.slice(0,crestStart+9*8*3),normalBind=norm.array.slice(0,crestStart+9*8*3)
 const neckEnd=28*14*3,crestEnd=crestStart+9*8*3
 function articulate(low,high,sp,cp){
  const dst=pos.array,N=norm.array
  for(let j=low;j<high;j+=3){
   const w=skin[j/3],s=sp*w,c=1+(cp-1)*w
   const y=bind[j+1]-poll.y,z=bind[j+2]-poll.z
   dst[j+1]=poll.y+c*y+s*z
   dst[j+2]=poll.z-s*y+c*z
   N[j+1]=c*normalBind[j+1]+s*normalBind[j+2]
   N[j+2]=c*normalBind[j+2]-s*normalBind[j+1]
  }
 }
 const moveSpans=[{start:0,count:neckEnd},{start:crestStart,count:pos.array.length-crestStart}]
 const locksSpan={start:offset,count:pos.array.length-offset}
 const shadeMane=movingNormals(mane.geometry,[locksSpan])
 const lightSpans=[{start:0,count:neckEnd},{start:crestStart,count:crestEnd-crestStart},locksSpan]
 for(let j=0;j<2;j++){
  const [start]=eyes[j],[ear,,shape]=ears[j]
  moveSpans.push({start,count:ear+shape.length-start})
  lightSpans.push({start:ear,count:shape.length})
 }
 mane.sway=(a,moving,clock,bob)=>{
  const gain=.007+.027*moving,c=gain*cos(a),b=gain*sin(a)
  const dst=pos.array,sp=sin(bob),cp=cos(bob)
  articulate(0,neckEnd,sp,cp)
  articulate(crestStart,crestEnd,sp,cp)
  // All four sides of each ring follow one travelling gust. The tips
  // lift and stream back, the wave anchored on the crest at the root.
  for(let i=0,j=0;i<wave.length;i+=4){
   const w=skin[(offset+j)/3],s=sp*w,h=(cp-1)*w
   const dx=b*wave[i]+c*wave[i+1],dy=c*wave[i]-b*wave[i+1]+.073*moving*wave[i+2]
   const dz=-moving*(.063*wave[i+2]+.038*wave[i+3])+.96*(c*wave[i]-b*wave[i+1])
   for(let k=0;k<4;k++,j+=3){
    const y=rest[j+1]-poll.y,z=rest[j+2]-poll.z
    dst[offset+j]=rest[j]+dx
    dst[offset+j+1]=rest[j+1]+dy+h*y+s*z
    dst[offset+j+2]=rest[j+2]+dz-s*y+h*z
   }
  }
  // Respiratory effort follows the stride. The flared alar rim and its
  // dark aperture expand together, with no change at the base of the nose.
  const puff=.06+.098*moving+.069*sin(a+.65)
  for(const [start,rest] of nares){
   for(let k=0;k<rest.length;k+=3){
    const t=Math.min(1,Math.floor(k/36)*.5)*puff
    dst[start+k]=rest[k]*(1+.25*t)
    dst[start+k+1]=rest[k+1]+t*(rest[k+1]-1.387)
    dst[start+k+2]=rest[k+2]+t*(rest[k+2]-1.492)
   }
  }
  const blink=Math.max(0,1-Math.abs((clock+.36)%3.96-1.098)/.094)
  for(const [start,rest] of eyes){
   for(let k=0;k<rest.length;k+=3){
    dst[start+k]=rest[k]*(1-.162*blink)
    dst[start+k+1]=rest[k+1]+blink*(1.738-rest[k+1])
   }
  }
  // The pinnae respond independently to sound at rest and pin back
  // during the charge. Hinge at the poll, always from bind coordinates.
  for(const [start,side,ear,n] of ears){
   const flick=Math.max(0,cos(4.9*clock+side*1.36))**6
   const pitch=-.53*moving-(.54-.27*moving)*flick+.083*sin(a)
   const cp=cos(pitch),sp=sin(pitch)
   for(let j=0;j<ear.length;j+=3){
    const y=ear[j+1]-1.83,z=ear[j+2]-1.008
    dst[start+j]=ear[j]+side*y*flick*.21
    dst[start+j+1]=1.83+y*cp-z*sp
    dst[start+j+2]=1.008+y*sp+z*cp
    norm.array[start+j+1]=n[j+1]*cp-n[j+2]*sp
    norm.array[start+j+2]=n[j+1]*sp+n[j+2]*cp
   }
  }
  shadeMane()
  upload(pos,moveSpans)
  upload(norm,lightSpans)
 }
 return mane
}
function tail(grey){
 const s=new Surface(grey),wave=[],steps=[]
 // A coarse inner brush and thinner outlying hairs, with different
 // lengths and offsets so the tail separates as the horse turns.
 for(let j=0;j<22;j++){
  const outer=j>=13
  const a=j*2.39996,d=.118*sin(j*2)+.94
  const r=outer?.008+.003*cos(7*j):.032+.008*sin(j)
  const points=Array.from({length:9},(_,k)=>{
   const t=k/8,spread=.034+(outer?.116:.055)*t,phi=-4.8*t+.59*sin(j*1.73)
   const radius=.002+r*(1.14+.48*sin(PI*t))*(1-t**2.52)
   wave.push(cos(phi),sin(phi))
   return [
    spread*sin(a+.53*t)+.016*sin(9*t+j)*t,
    (.046*sin(t*6.4+j*.74)+.069)*t-.626*t*t+spread*.84*cos(a+.54*t)+.081*sin(j*3.1)*t,
    -.91*d*t,radius,radius*.82
   ]
  })
  // Keep an inextensible centreline for each tuft, rather than interpolating
  // the falling and streaming endpoints (which shortens the brush mid-stride).
  for(let k=1;k<9;k++){
   const q=points[k],prev=points[k-1],t=k/8
   const dx=q[0]-prev[0],dy=q[1]-prev[1],dz=q[2]-prev[2]
   const len=Math.hypot(dx,dy,dz),idle=.27+1.23*(1-(1-t)**5)+.094*sin(j*.55+t*6)
   steps.push(len,dx,dy,dz,-len*sin(idle),-len*cos(idle))
  }
  const strand=s.loft(points,j%5===0?gleam:j%3===0?hair:black,4)
  s.grade(strand,4,(x,y,z,t,a)=>.81+.31*sin(t*.91+j*.2)+.28*cos(a))
 }
 const brush=s.mesh('Tail')
 const pos=brush.geometry.attributes.position,rest=pos.array.slice()
 pos.setUsage(T.DynamicDrawUsage)
 brush.geometry.boundingSphere=new T.Sphere(V(0,-.47,-.42),1.01)
 const shadeTail=movingNormals(brush.geometry,[{start:0,count:pos.array.length}])
 brush.stream=(a,moving)=>{
  // Hair responds at progressively later phases towards the tip.
  // Integrate directions from the dock and normalize each segment to
  // its measured bind length, preserving the width of every ring.
  const B=sin(a),C=cos(a),idle=1-moving,dst=pos.array
  let dx=0,dy=0,dz=0
  for(let i=0,j=0,k=0;i<wave.length;i+=2){
   const ring=(i/2)%9
   if(!ring){dx=dy=dz=0;j+=12;continue}
   const u=wave[i],v=wave[i+1],t=ring/8,d=steps[k]
   const x=steps[k+1]+d*(B*u+C*v)*(.095+.26*t)
   const y=steps[k+2]*moving+steps[k+4]*idle+d*(C*u-B*v)*(.04+.22*moving)*t
   const z=steps[k+3]*moving+steps[k+5]*idle
   const f=d/Math.sqrt(x*x+y*y+z*z)
   dx+=x*f-steps[k+1]
   dy+=y*f-steps[k+2]
   dz+=z*f-steps[k+3]
   k+=6
   for(let q=0;q<4;q++,j+=3){
    dst[j]=rest[j]+dx
    dst[j+1]=rest[j+1]+dy
    dst[j+2]=rest[j+2]+dz
   }
  }
  shadeTail()
  brush.geometry.attributes.normal.needsUpdate=true
  pos.needsUpdate=true
 }
 return brush
}
// A four-beat gallop. During each 0.27-cycle stance, the bottom of the
// hoof stays level and advances backward exactly as far as the mount moves.
const STRIDE=3.6
// cycle, heel z/y, toe pitch, elbow or stifle z/y, carpus or hock z/y
const fore=[
 [0,1.109,.063,0,.495,.869,.845,.483],
 [.135,.623,.063,0,.413,.823,.586,.455],
 [.27,.137,.063,0,.318,.857,.368,.432],
 [.37,-.018,.281,1.26,.351,.894,.376,.512],
 [.50,.194,.488,2.03,.431,.927,.633,.558],
 [.63,.491,.531,1.84,.571,.948,.927,.655],
 [.76,.926,.398,.93,.681,.951,1.079,.702],
 [.885,1.317,.224,.139,.614,.924,1.03,.576],
 [1,1.109,.063,0,.495,.869,.845,.483]
]
const hind=[
 [0,-.087,.063,0,-.253,.844,-.532,.485],
 [.135,-.573,.063,0,-.333,.777,-.761,.472],
 [.27,-1.059,.063,0,-.519,.869,-.951,.492],
 [.376,-1.31,.249,.773,-.632,.914,-1.066,.593],
 [.50,-1.175,.407,1.274,-.533,.94,-1.019,.698],
 [.625,-.756,.43,1.168,-.399,.894,-.831,.735],
 [.76,-.263,.347,.736,-.211,.853,-.597,.68],
 [.893,.02,.205,.281,-.175,.854,-.453,.556],
 [1,-.087,.063,0,-.253,.844,-.532,.485]
]
// Match endpoint velocities across the irregularly timed keys. The
// transition into and out of stance has zero vertical velocity and a
// rearward speed exactly cancelling the forward velocity of the animal.
function slopes(rows){
 const n=rows.length-1
 return rows.map((row,j)=>{
  const prev=rows[j?j-1:n-1],next=rows[j===n?1:j+1]
  const duration=next[0]-prev[0]+(j===0||j===n?1:0)
  return row.map((val,i)=>{
   if(i>0&&i<=3&&(j<=2||j===n))return i===1?-STRIDE:0
   if((val-prev[i])*(next[i]-val)<=0)return 0
   return (next[i]-prev[i])/duration
  })
 })
}
const derivatives=[slopes(hind),slopes(fore)]
function gait(rows,p,vals){
 let j=0
 while(j<rows.length-2&&rows[j+1][0]<p)j++
 const a=rows[j],b=rows[j+1],dt=b[0]-a[0],d=derivatives[+(rows===fore)]
 const u=(p-a[0])/dt,s=u*u*(3-2*u),left=dt*u*(1-u)**2,right=dt*u*u*(u-1)
 for(let k=1;k<8;k++)vals[k-1]=a[k]+(b[k]-a[k])*s+left*d[j][k]+right*d[j+1][k]
 vals[1]=Math.max(vals[1],.063+.106*Math.max(0,sin(vals[2])))
 return vals
}
function leg(s,side,front){
 let load
 const foot=[0,0,0],knee=[0,0,0],bend=[0,0,0],joint=[0,0,0],ankle=[0,0,0]
 const key=new Float64Array(7),toe=[0,0,0],riseAxis=[0,0,0]
 function hoof(h,f,out){
  for(let j=0;j<3;j++)out[j]=foot[j]+riseAxis[j]*h+toe[j]*f
  return out
 }
 const soleNormal=[0,-1,0],contact=V()
 const x=.188*side
 const delay=(front?.286:0)+(side===1?.135:0)
 const sock=!s.grey&&((!front&&side<0)||(front&&side>0)),cuff=sock?ivory:dark
 const base=front?[.61+.073*side,.063,0,.411,.849,.592,.448]:[-.694+.072*side,.063,0,-.437,.809,-.777,.473]
 function pose(cycle,body,moving=1,height=null,curvature=0){
  const p=(cycle-delay+1)%1
  gait(front?fore:hind,p,key)
  // During the first push, stagger lift-off and start with one planted
  // hind leg. Complete the transfer before its next full stance.
  if(moving<1){
   const leave=front?(side<0?0:.074):(side<0?.078:0)
   const settle=delay||.296
   const u=Math.min(1,Math.max(0,(cycle-leave)/(settle-leave)))
   const blend=u*u*(3-2*u)
   for(let i=0;i<key.length;i++){
    const initial=base[i]-(i===0?cycle*STRIDE:0)
    key[i]=initial+(key[i]-initial)*blend
   }
   key[1]+=(front?.063:.104)*sin(PI*u)**2
  }
  let pawX=x*.95
  if(curvature){
   // Transport the mid-stance contact point along a circular path.
   // Blend the correction out through swing so the foot can pass freely.
   const delta=p>.635?p-1.135:p-.135
   const u=Math.max(0,1-Math.max(0,Math.abs(delta)-.135)/.153)
   const weight=u*u*(3-2*u)*moving,d=STRIDE*delta,r=curvature*d
   const c=cos(r),s=sin(r),anchor=key[0]+d
   key[0]+=weight*(pawX*s+anchor*(c-1)+d-s/curvature)
   pawX+=weight*((1-c)*(1/curvature-pawX)-anchor*s)
  }
  const z=key[0],h=key[1],tilt=key[2],bz=key[3],by=key[4],kz=key[5],ky=key[6]
  const a=cos(tilt),b=sin(tilt)
  const floor=height?height(pawX,z):0
  const gx=height?(height(pawX+.066,z)-height(pawX-.066,z))/.132:0
  const gz=height?(height(pawX,z+.084)-height(pawX,z-.084))/.168:0
  const rise=Math.sqrt(1+gx*gx+gz*gz),cross=Math.sqrt(1+gx*gx)
  // Build an orthonormal sole frame on the sampled tangent plane, then
  // rotate it around the hoof's own transverse axis as the leg gathers.
  const ux=-gx/rise,uy=1/rise,uz=-gz/rise
  const fx=gx*uz/cross,fy=-uz/cross,fz=cross/rise
  soleNormal[0]=-a*ux-b*fx;soleNormal[1]=-a*uy-b*fy;soleNormal[2]=-a*uz-b*fz
  const y=floor+h*rise
  const offY=front?.874:.856
  const m=body.elements,jy=front?1.254:1.275,jz=front?.483:-.64
  for(let j=0;j<3;j++)joint[j]=m[j]*x+m[4+j]*jy+m[8+j]*jz+m[12+j]
  const flex=m[1]*x+(m[5]-1)*offY+m[9]*bz+m[13]
  load=p<.27?sin(PI*p/.27)**2*moving:0
  // The blade glides ahead of the ribcage when the forelimb reaches;
  // at the hindquarter the hip stays tucked under the pelvis.
  joint[2]+=moving*(front?.049:-.022)*cos(TAU*(p+.066))
  joint[0]+=side*(front?.011:.007)*load
  bend[0]=1.04*(m[0]*x+m[4]*offY+m[8]*bz+m[12])
  bend[1]=by+flex*.77+floor*.23;bend[2]=bz
  knee[0]=x;knee[1]=ky+flex*.32+floor*.68;knee[2]=kz+load*(front?.013:-.019)
  foot[0]=pawX;foot[1]=y;foot[2]=z;contact.set(pawX,y,z)
  toe[0]=a*fx-b*ux;toe[1]=a*fy-b*uy;toe[2]=a*fz-b*uz
  for(let j=0;j<3;j++)riseAxis[j]=-soleNormal[j]
  hoof(.126-.022*load,-.052-.012*load,ankle)
  ankle[0]+=.33*(x-ankle[0])
  ankle[1]+=.33*(knee[1]*.255+y*.745-ankle[1])
  ankle[2]+=.33*(kz*.26+z*.74-ankle[2])
  ankle[0]+=side*.016*sin(TAU*p)*moving
 }
 pose.contact=contact
 pose(0,new T.Matrix4(),0)
 const skin=front?[
  [0,.075,.118,flank],[.124,.119,.169,bay],[.242,.141,.193,bay],[.395,.148,.196,bay],
  [.621,.128,.177,bay],[.844,.108,.126,flank],[1,.086,.095,flank]
 ]:[
  [0,.09,.15,bay],[.105,.123,.186,bay],[.221,.143,.198,bay],[.36,.158,.209,bay],
  [.61,.159,.202,bay],[.842,.121,.152,flank],[1,.093,.118,flank]
 ]
 // Keep the same rings throughout a stride. Only the spline centres and
 // cross sections change. Reuse the same working buffers every frame.
 const rings=Array.from({length:24},()=>[0,0,0,0,0,0])
 const shoes=Array.from({length:6},()=>[0,0,0,0,0,0])
 let index
 function r(from,to,t,w,h,col){
  const q=rings[index++]
  for(let j=0;j<3;j++)q[j]=from[j]+t*(to[j]-from[j])
  q[3]=w;q[4]=h;q[5]=col
  return q
 }
 for(const row of skin)row.push(sin(PI*row[0]))
 const muscle=s.moving(()=>{
  index=0
  for(let k=0;k<skin.length;k++){
   const row=skin[k],t=row[0],w=row[1],h=row[2],c=row[3]
   const curve=row[4],flex=load*curve
   const q=r(joint,bend,t,w*(1+.062*flex),h*(1+.04*flex),c)
   q[0]+=side*((front?.017:.02)*curve-.051*(1-t)**2)
   q[2]+=(front?.045:-.085)*curve
  }
  r(bend,knee,.23,front?.085:.097,front?.106:.123,bay)
  r(bend,knee,.47,.073,.088,bay)
  r(bend,knee,.68,.059,.068,flank)
  r(bend,knee,.88,.043,.057,dark)
  r(knee,bend,.046,.052,front?.064:.074,shadow)
  r(knee,knee,0,.053,front?.063:.077,shadow)
  r(knee,ankle,.069,.049,.061,dark)
  r(knee,ankle,.139,.045,.056,black)
  r(knee,ankle,.41,.036,.043,dark)
  r(knee,ankle,.63,.031,.042,dark)
  r(knee,ankle,.68,.032,.042,sock?0xbba987:dark)
  r(knee,ankle,.91,.039,.047,cuff)
  r(ankle,ankle,0,.051,.061,cuff)
  r(ankle,foot,.138,.048,.055,cuff)
  r(ankle,foot,.28,.043,.051,cuff)
  r(ankle,foot,.63,.037,.051,cuff)
  r(foot,foot,0,.043,.052,cuff)
  return rings
 },bay,10)
 s.pattern(muscle)
 // Ease shoulder and hindquarter normals into the barrel at the seam.
 // Work in the body's rotated frame, fading to the moving limb at the elbow.
 const centre=V()
 // Model a narrow trough behind the deltoid and the fork between
 // the haunch and hamstring. Follow each ring's transported tangent.
 const relief=new Float32Array(80),slope=new Float32Array(80)
 for(let k=0;k<8;k++){
  const line=front?.28-(k-3)*.22:-.4+(k-2)*.15
  for(let n=0;n<10;n++){
   const angle=n*TAU/10,b=sin(angle)
   const swell=bell((b-line)/.42),notch=bell((b-line+.51)/.32)
   const outer=Math.max(0,cos(angle)*side)
   relief[10*k+n]=outer*(.015*swell-.012*notch)*bell((k-3.75)/2.18)
  }
  for(let n=0;n<10;n++)slope[10*k+n]=(relief[k*10+(n+9)%10]-relief[k*10+(n+1)%10])*6.3
 }
 pose.smooth=matrix=>{
  centre.set(0,1.105,front?.524:-.611).applyMatrix4(matrix)
  const {position,normal}=s.geo.attributes,P=position.array,N=normal.array
  for(let j=0;j<80;j++){
   const k=muscle+3*j,d=relief[j]
   if(d){
    const bulge=d*(1+.34*load)
    P[k]+=N[k]*bulge;P[k+1]+=N[k+1]*bulge;P[k+2]+=N[k+2]*bulge
    const tilt=slope[j],x=N[k],z=N[k+2]
    N[k]=x-z*tilt
    N[k+2]=z+x*tilt
   }
   if(j>=50)continue
   const x=P[k]-centre.x,y=(P[k+1]-centre.y)*.75,z=(P[k+2]-centre.z)*.96
   const weight=.84*(1-Math.floor(j/10)*.18)
   const a=weight/Math.sqrt(x*x+y*y+z*z+1e-9),b=1-weight
   const nx=x*a+b*N[k],ny=y*a+b*N[k+1],nz=z*a+b*N[k+2]
   const f=1/Math.sqrt(nx*nx+ny*ny+nz*nz+1e-9)
   N[k]=nx*f;N[k+1]=ny*f;N[k+2]=nz*f
  }
 }
 s.grade(muscle,10,(u,y,z,k,a)=>{
   const b=sin(a),outer=cos(a)*side
   const line=front?.28-((k-3)*.22):-.4+((k-2)*.15)
   const scapula=.49*bell((b-line)/.44)*bell((k-4.3)/2.2)
   const cleft=.31*bell((b-line+.51)/.26)*bell((k-3.75)/2.2)
   const lower=.45*bell((k-7.5)/1.2)*bell((b-.12)/.48)
   const tendon=.19*bell((b+.38)/.26)*bell((k-13)/2.8)
   const crease=.24*bell((k-6.1)/1.22)
   const base=.73+.21*outer+.05*b+.21*bell((k-3)/1.61)
   return base+(scapula-cleft+lower+tendon-crease)*(.5+.5*outer)
 })
 function shoe(j,h,z,w,d,col){
  const q=hoof(h,z,shoes[j])
  q[3]=w;q[4]=d;q[5]=col
 }
 s.moving(()=>{
  shoe(0,.046,-.017,.048,.049,sock?0x9b8869:0x4f3930)
  shoe(1,.027,-.009,.055,.064,sock?0x84694d:dark)
  shoe(2,-.036,.018,.066,.081,sock?0x77634d:0x443735)
  shoe(3,-.051,.022,.067,.085,sock?0x4e3d31:0x251e1e)
  shoe(4,-.053,.022,.067,.085,0x685850)
  shoe(5,-.063,.023,.066,.084,black)
  return shoes
 },dark,10,[1,0,0],soleNormal)
 return pose
}

export function horse({coat='bay'}={}){
 const grey=coat==='grey'
 const root=new T.Group()
 root.name=grey?'Dapple grey commander’s horse':'Bay charger'
 const body=new T.Group(),headPivot=new T.Group(),skull=new T.Group(),mane=neckAndSkull(grey),switchTail=tail(grey)
 const pivot=V(0,1.276,.547)
 root.add(body)
 root.saddleFrame=body
 const saddle=barrel(grey)
 body.add(saddle,headPivot,switchTail)
 headPivot.position.copy(pivot)
 skull.name='Poll joint'
 skull.position.copy(poll).sub(pivot)
 headPivot.add(skull)
 mane.position.copy(poll).multiplyScalar(-1)
 skull.add(mane)
 switchTail.position.set(0,1.278,-.811)
 const limbs=new Surface(grey),poses=[]
 const reins=new Surface()
 let tether=[null,null]
 for(const i of [-1,1]){
  poses.push(leg(limbs,i,true),leg(limbs,i,false))
  const k=i>0?1:0
  tether[k]=Array.from({length:13},(_,j)=>[.129*i,1.35,1.358-.083*j,.011,.008])
  reins.moving(()=>tether[k],hide,5)
 }
 root.add(limbs.mesh('Flexing limbs and hooves'),reins.mesh('Bit to reins'))
 root.contacts=poses.map(fn=>fn.contact)
 const seat=V(0,1.442,-.072),c=V(),start=V(),end=V()
 // Reuse the terrain sampler across poses. The closure is stable even
 // when the render loop passes a new world position and slope.
 let X,Y,Z,C,S,terrain
 const ground=(x,z)=>terrain(X+C*x+S*z,-Z+S*x-C*z)-Y
 root.pose=function(time,speed=7.1,moving=1,clock=time,earth=null,curvature=0){
  X=root.position.x;Y=root.position.y;Z=root.position.z
  C=cos(root.rotation.y);S=sin(root.rotation.y);terrain=earth
  const height=earth?ground:null
  const pitch=height?Math.atan((height(0,-.633)-height(0,.633))/1.266):0
  const bank=height?Math.atan((height(.224,0)-height(-.224,0))/.448):0
  const t=moving?(time*speed/STRIDE%1+1)%1:0,a=TAU*t,idle=1-moving
  root.saddlePhase=a
  const breath=sin(2.7*clock)*idle,glance=sin(1.56*clock-.71)*idle
  // Weight drops into the paired forefeet and then lifts into suspension.
  // The second harmonic delays recovery until the leading forefoot unloads.
  const lift=(.052*cos(a+.77)+.011*sin(2*a-.67))*moving+.008*breath
  body.rotation.set(pitch+(.058*sin(a-.75)-.013*sin(2*a-.42))*moving+.01*breath,.021*sin(a+.48)*moving,.33*bank+.025*cos(a)*moving+.017*glance)
  c.set(0,1.15,0)
  body.position.set(.01*sin(a)*moving+.018*glance,1.15+lift,0).sub(c.applyEuler(body.rotation))
  body.updateMatrix()
  // Retain the slope of the ground, but absorb most of the stride's
  // body pitch at the withers. The head follows separately at the poll
  // so the muzzle travels forward as the forefeet carry the load.
  headPivot.rotation.set(.055-.79*(body.rotation.x-pitch)-(.062*cos(a-.24)+.011*cos(a*2-.65))*moving-.023*breath-.085*glance,
   .031*sin(a-.8)*moving+.198*glance,.018*cos(a-.4)*moving-.041*glance)
  headPivot.updateMatrix()
  const bob=.07*idle+.054*glance+.043*breath+moving*(.093*cos(a+.56)-.022*sin(2*a-.28)-.02)
  skull.rotation.x=bob
  skull.updateMatrix()
  mane.sway(a+clock*1.13,moving,clock,bob)
  saddle.swing(a,moving,clock)
  switchTail.rotation.set(.079*sin(a-.15)*moving,.13*sin(a-.55)*moving+.083*sin(clock*4.22),-.033+.27*glance)
  switchTail.stream(a+clock*1.485,moving)
  for(const pose of poses)pose(t,body.matrix,moving,height,curvature)
  limbs.update()
  for(const pose of poses)pose.smooth(body.matrix)
  const rider=seat.clone().applyMatrix4(body.matrix)
  for(let k=0;k<2;k++){
   const i=2*k-1
   start.set(i*.129,1.35,1.358).sub(poll).applyMatrix4(skull.matrix).applyMatrix4(headPivot.matrix).applyMatrix4(body.matrix)
   end.set(i*.083,.244,.42).add(rider)
   const tension=Math.max(0,Math.min(1,(end.distanceTo(start)-1.03)*5))
   // Slack responds to the changing distance between bit and hands.
   // A tiny left/right delay separates the reins when the poll turns.
   const drop=.187-.108*tension+.037*idle
   for(let j=0;j<13;j++){
    const u=j/12,q=tether[k][j],slack=4*u*(1-u)
    q[0]=start.x+(end.x-start.x)*u+i*slack*(.186-.031*tension+.008*sin(a+i))
    q[1]=start.y+(end.y-start.y)*u+slack*(-drop+.016*sin(a-4*u+i*.27))
    q[2]=start.z+(end.z-start.z)*u
   }
  }
  reins.update()
  return rider
 }
 root.pose(0)
 return root
}
