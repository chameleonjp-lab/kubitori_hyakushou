const {webkit}=require('playwright'),fs=require('fs'),path=require('path')
const {PNG}=require('pngjs'),assert=require('node:assert/strict')
const out='view', first=new Map()
let compared=0, variation=0, errors=0, pixels=0, maximum=0
async function one(dir){
 const b=await webkit.launch({executablePath:webkit.executablePath()})
 try{
 const page=await b.newPage({isMobile:true,hasTouch:true,viewport:{width:390,height:844}})
 page.on('console',m=>{if(m.type()==='error'){errors++; console.log('ERR',m.text().slice(0,450))}})
 page.on('pageerror',e=>{errors++; console.log('ERROR',e.message)})
 await page.route('**/*',route=>{
  const f=path.join(path.resolve(dir),new URL(route.request().url()).pathname.slice(1)||'index.html')
  if(f.endsWith('/app.mjs'))return route.fulfill({contentType:'text/javascript',body:fs.readFileSync(f,'utf8')+'\nwindow.verify={runner,stage,step,press,release,dangerRange,sense,low}'})
  return route.fulfill({path:f,...f.endsWith('.mjs')?{contentType:'text/javascript'}:{}})
 })
 const start=Date.now()
 await page.goto('https://game.invalid/')
 await page.waitForSelector('#start:enabled',{timeout:165000})
 await page.waitForFunction(()=>window.verify)
 console.log('ready',dir,Date.now()-start)
 await page.exposeFunction('accept',(tag,data)=>{
  const raw=Buffer.from(data.split(',')[1],'base64')
  if(dir==='before'){first.set(tag,raw);return}
  const a=PNG.sync.read(first.get(tag)),b=PNG.sync.read(raw)
  assert.equal(a.width,b.width)
  assert.equal(a.height,b.height)
  let changed=0
  for(let i=0;i<a.data.length;i+=4)if(a.data.readUInt32LE(i)!==b.data.readUInt32LE(i))changed++
  maximum=Math.max(maximum,changed);variation+=changed;pixels+=a.width*a.height;compared++
  if(changed>10)console.log('pixel change',tag,changed)
  first.delete(tag)
 })
 const metrics=await page.evaluate(async()=>{
  const logs=[]
  const {runner,stage,step,press,release,dangerRange,sense,low}=verify
  let light=null,shadowCalls=0,shadowTriangles=0
  const gpu=stage.gpu,render=gpu.render
  gpu.render=function(s,cam){light=s.children.find(o=>o.isDirectionalLight&&o.castShadow);return render.call(this,s,cam)}
  const reset=gpu.info.reset
  gpu.info.reset=function(){shadowCalls=gpu.info.render.calls;shadowTriangles=gpu.info.render.triangles;return reset.apply(this,arguments)}
  for(const layout of ['limited','low','full']){
  stage.resize(390,844,layout!=='full',layout==='limited')
  const canvas=stage.gpu.domElement,info=stage.gpu.info,gl=stage.gpu.getContext()
  for(const seed of [0,4080320985]){
  const r=runner(seed?{shuffleSeed:seed}:{});let prev=-1
  const draw=async(tag,opening=false,at=r.time)=>{
   tag=layout+'-'+seed+'-'+tag
   const begin=performance.now()
   stage.gpu.info.reset()
   stage.draw(at,r,null,'play',opening,true)
   const ms=performance.now()-begin
   const n=[tag,info.render.calls,info.render.triangles,info.memory.geometries,info.programs.length,ms,gl.getError(),canvas.width,canvas.height]
   if(layout==='full'){
    const map=light.shadow.map
    const px=new Uint8Array(map.width*map.height*4)
    gpu.readRenderTargetPixels(map,0,0,map.width,map.height,px)
    const digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',px))].map(n=>n.toString(16).padStart(2,'0')).join('')
    n.push(digest,shadowCalls,shadowTriangles)
   }
   await accept(tag,canvas.toDataURL())
   logs.push(n)
  }
  for(let t of [0,1.52,4.67,6.23,8.78])await draw('O'+t,true,t)
  for(let d of [0,3,6,8,10,14,22,24,25,27,37,46,48,50,70,71,90,110,124,126,151,203,220,274,290,302,350,403,448,498,500,501,613,626,704,735,800,873,923,938,947,956,962,966,987,995,999,1000]){
   for(let i=0;i<25000&&r.d<d&&!r.entered;i++){
    if(dangerRange(r)&&r.next!==prev){prev=r.next;press(r,sense(r).action,prev);release(r,prev)}
    step(r,undefined,i%4===0||d-r.d<.09)
    if(r.hit)throw Error(JSON.stringify(r.hit))
   }
   await draw('D'+d)
  }
  }
  }
  return logs
 })
 return metrics
 }finally{await b.close()}
}
;(async()=>{
 const a=await one('before'),b=await one('after')
 assert.equal(a.length,318)
 assert.equal(b.length,a.length)
 const sf=a.map((x,i)=>[x,b[i]]).filter(([x])=>x[9])
 console.log('SHADOW',sf.length,sf.filter(([x,y])=>x[9]!==y[9]).length,sf.filter(([x,y])=>x[11]!==y[11]).length,Math.round(sf.reduce((n,x)=>n+x[0][10],0)/sf.length),Math.round(sf.reduce((n,x)=>n+x[1][10],0)/sf.length))
 for(let i=0;i<a.length;i++){
  assert.equal(a[i][0],b[i][0])
  assert.equal(a[i][2],b[i][2]);assert.equal(a[i][9],b[i][9]);assert.equal(a[i][11],b[i][11])
  assert.equal(a[i][6],0)
  assert.equal(b[i][6],0)
 }
 for(const rows of [a,b])for(const layout of ['limited','low','full'])for(const seed of [0,4080320985]){
  const r=rows.filter(x=>x[0].startsWith(layout+'-'+seed+'-D'))
  const mean=n=>Math.round(100*r.reduce((a,b)=>a+b[n],0)/r.length)/100
  console.log('PROFILE',rows===a?'before':'after',layout,seed,r.length,mean(1),mean(2))
 }
 console.log('PARITY',JSON.stringify({compared,pixels,variation,maximum,errors}))
 assert.equal(compared,318);assert.equal(errors,0)
})().catch(e=>{console.error(e);process.exitCode=1})
