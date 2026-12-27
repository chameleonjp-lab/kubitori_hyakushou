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
let sent=-1,saved=null,oldInfo="",tip=null
function observe(now){
 if(mode==='run'&&!paused){
  const info=stage.gpu.info
  const shape=[info.programs.length,info.memory.geometries,info.memory.textures].join(',')
  if(oldInfo!==shape){oldInfo=shape;console.log('TRACE resource',r.d,shape)}
  if(last&&now>last){
   if(now-last>70)console.log('TRACE slow',JSON.stringify([+r.d.toFixed(3),r.next,now-last,frameBegin===null?null:renderBegin-frameBegin,frameBegin===null?null:frameEnd-renderBegin,frameBegin===null?null:performance.now()-frameEnd,info.render.calls,info.render.triangles,shape]))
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
window.summary=()=>({mode,intervals,draws,stalls,saved,d:r?.d,next:r?.next,seed:r?.shuffleSeed,hit:r?.hit,width:field.width,height:field.height})
window.finished=()=>r?.next>=11||mode==='failed'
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
  if(file.endsWith('/app.mjs')){
    const trial=process.argv[4]
    if(trial==='noClip')body=body.replace("milestone.style.opacity='1'","milestone.style.opacity='1';milestone.querySelector('.wash').style.animation='none'")
    else{
     if(trial==='layer')body=body.replace('const ink=new Map()', "const ink=new Map();milestone.style.transform='translateZ(0)'")
     if(trial==='beneath')body=body.replace("$('#game').append(sample)","$('#home').before(sample);sample.style.opacity='1'")
     body=body.replace(/   const groups=milestone\.querySelectorAll[^]*?removeProperty\('animation-delay'\)/,`   await frame()
   const at=performance.now()
   do{await frame()}while(performance.now()-at<295)
   milestone.style.opacity='.65'
   await frame();await frame()`)
    }
  }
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
 assert(s.next>=11)
 await page.close()
}
async function main(){
 const browser=await webkit.launch({executablePath:process.env.WEBKIT_EXECUTABLE_PATH||undefined})
 try{for(const random of [false,true])if(route==='both'||route===(random?'random':'normal'))await run(browser,random)}
 finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
