// Optional real-time WebKit run. Install Playwright and its WebKit browser
// and run node tools/check-run.cjs [seed] [normal|random]. Use a fresh context per route.
// Serve local assets only. Never submit a play or a score.
const {webkit}=require('playwright')
const {readFileSync,existsSync}=require('node:fs')
const path=require('node:path')
const assert=require('node:assert/strict')
const root=path.resolve(__dirname,'..')
const seed=Number(process.argv[2]??4080320985)
const route=process.argv[3]??'both'
assert(['normal','random','both'].includes(route))
assert(Number.isInteger(seed)&&seed>0&&seed<=0xffffffff)

// Observe the original frame timestamps. A visible safety stop is recorded
// before tapping Resume. Do not alter the game clock, quality or checkpoints.
const probe=`
const intervals=[],draws=[],stalls=[]
let simMs=0,drawMs=0,maxSubmit=0,over16=0,maxLogic=0,submitted=0,stress=0,changes=0,lastWidth=0,per=0,shifts=0,waiting=0
let callback=0,prevTime=null;const startPoint=Date.now()
setInterval(()=>{if(mode==='run'&&!paused&&prevTime&&Date.now()-prevTime>70)console.log('TRACE timer',Date.now()-prevTime,Date.now());prevTime=Date.now()},20)
let sent=-1,saved=null,oldInfo="",tip=null
function observe(now){
 if(mode==='run'&&!paused){
  if(!callback)console.log('TRACE play begins',Date.now());callback++
  const info=stage.gpu.info
  const shape=[info.programs.length,info.memory.geometries,info.memory.textures].join(',')
  if(oldInfo!==shape){oldInfo=shape;console.log('TRACE resource',r.d,shape)}
  if(last&&now>last){
   if(now-last>70)console.log('TRACE slow',JSON.stringify([+r.d.toFixed(3),r.next,now-last,frameBegin===null?null:renderBegin-frameBegin,frameBegin===null?null:frameEnd-renderBegin,frameBegin===null?null:performance.now()-frameEnd,info.render.calls,info.render.triangles,shape,Date.now(),document.visibilityState]))
   if(frameBegin!==null){
    const logic=renderBegin-frameBegin,submit=frameEnd-renderBegin
    simMs+=logic;drawMs+=submit;maxLogic=Math.max(maxLogic,logic);maxSubmit=Math.max(maxSubmit,submit)
    if(logic+submit>16.667)over16++
    submitted++
    if(now-last>33.4)stress++
    if(now-last>50)waiting++
    if(low)per++
    if(limited)shifts++
    if(lastWidth!==field.width){console.log("TRACE size",r.d,field.width,low,limited);lastWidth=field.width}
   }
   intervals.push(now-last)
   draws.push(stage.gpu.info.render.calls)
  }
  if(dangerRange(r)&&sent!==r.next&&sense(r)){
   sent=r.next
   const code=['ArrowRight','Space','ArrowLeft'][sense(r).action]
   for(const type of ['keydown','keyup'])window.dispatchEvent(new KeyboardEvent(type,{code,cancelable:true}))
  }
  if(r.d>=500&&saved===null)saved=load(r.shuffleSeed?randomKey:checkpointKey)
 }
 if(mode==='entry'&&entry>=entryTime&&!paused)turnLeaf()
 if(mode==='run'&&paused){
  if(!lastStall)throw Error('Unexpected pause')
  stalls.push(r.d)
  document.querySelector('#options button').click()
 }
}
window.summary=()=>({mode,intervals,draws,stalls,saved,simMs,drawMs,maxLogic,maxSubmit,over16,submitted,stress,waiting,per,shifts,d:r?.d,next:r?.next,seed:r?.shuffleSeed,hit:r?.hit,width:field.width,height:field.height})
window.finished=()=>mode==='done'||mode==='failed'
`
async function run(browser,random){
 const page=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:390,height:844}})
 page.on('console',msg=>{if(msg.text().includes('TRACE'))console.log(msg.text())})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/*',route=>{
  const url=new URL(route.request().url())
  const file=path.resolve(root,url.pathname.slice(1)||'index.html')
  if(url.origin!=='https://game.invalid'||!file.startsWith(root+path.sep)||!existsSync(file))return route.abort()
  if(!file.endsWith('.mjs'))return route.fulfill({path:file})
  let body=readFileSync(file,'utf8')
  if(file.endsWith('/core/sortie.mjs'))body=body.replace('1+Math.floor(Math.random()*0xffffffff)',String(seed))
  if(file.endsWith('/app.mjs'))body=body.replace('function loop(now){','function loop(now){observe(now);')+probe
  return route.fulfill({body,contentType:'text/javascript'})
 })
 await page.goto('https://game.invalid/')
 await page.waitForSelector('#start:enabled',{timeout:120000})
 await page.locator(random?'#random':'#start').tap()
 await page.waitForFunction(()=>window.finished(),null,{polling:1000,timeout:600000})
 const s=await page.evaluate(()=>window.summary())
 const {intervals,draws,stalls,...result}=s
 const mean=a=>Number((a.reduce((v,w)=>v+w,0)/a.length).toFixed(2))
 intervals.sort((x,y)=>x-y)
 console.log(JSON.stringify({...result,stops:stalls.length,frames:intervals.length,ms:mean(intervals),
  p95:intervals[Math.ceil(.95*intervals.length)-1],worst:intervals.at(-1),draws:mean(draws)}))
 assert.deepEqual(errors,[])
 assert.equal(s.mode,'done')
 assert.equal(s.next,66)
 assert.equal(s.d,1000)
 assert.equal(s.seed,random?seed:undefined)
 assert.match(s.saved,random?new RegExp('^[0-9]+:'+seed+'$'):/^[0-9]+$/)
 assert.equal(stalls.length,intervals.filter(x=>x>100.001).length)
 assert.equal(intervals.length>0,true)
 await page.close()
}
async function main(){
 let last=Date.now()
 setInterval(()=>{const now=Date.now();if(now-last>70)console.log('TRACE node',now-last,now);last=now},20).unref()
 const control=await webkit.launch({executablePath:process.env.WEBKIT_EXECUTABLE_PATH||undefined})
 const empty=await control.newPage({isMobile:true,hasTouch:true,viewport:{width:390,height:844}})
 await empty.setContent('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body></body>')
 empty.on('console',m=>console.log(m.text()))
 await empty.evaluate(()=>{
  let t=-1,peak=0,hidden=0,frames=0,long=0
  function frame(now){
   if(document.hidden)hidden++
   if(t>=0){
    const d=now-t
    if(d>70)console.log('REFERENCE '+JSON.stringify([d,Date.now(),document.visibilityState]))
    if(d>100.001)long++
    peak=Math.max(d,peak)
   }
   frames++;t=now;requestAnimationFrame(frame)
  }
  window.check=()=>JSON.stringify({peak,frames,hidden,long,t:Date.now()})
  requestAnimationFrame(frame)
 })
 console.log('REFERENCE started',Date.now())
 await empty.waitForTimeout(1800)
 console.log('REFERENCE no game',await empty.evaluate(()=>window.check()))
 const browser=await webkit.launch({executablePath:process.env.WEBKIT_EXECUTABLE_PATH||undefined})
 try{for(const random of [false,true])if(route==='both'||route===(random?'random':'normal'))await run(browser,random)}
 finally{await browser.close();console.log('REFERENCE final',await empty.evaluate(()=>window.check()));await control.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
