// Read-only post-deploy check. Count stops before pressing Resume; the only
// edits to script responses are route seed, input and observation hooks.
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
let sent=-1,saved=null,layerFrames=0,layerFault=0
function observe(now){
 if(mode==='run'&&!paused){
  if(last&&now>last){
   if(now-last>70)console.log("TRACE slow",JSON.stringify([r.d,r.next,now-last,frameBegin===null?null:renderBegin-frameBegin,frameBegin===null?null:frameEnd-renderBegin,frameBegin===null?null:performance.now()-frameEnd,stage.gpu.info.render.calls,Date.now()]))
   if(limited)layerFrames++
   if(limited!==document.getElementById('hud').classList.contains('separate'))layerFault++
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
window.summary=()=>({mode,intervals,draws,stalls,saved,layerFrames,layerFault,d:r?.d,next:r?.next,seed:r?.shuffleSeed,hit:r?.hit,width:field.width,height:field.height})
window.finished=()=>mode==='done'||mode==='failed'
`
async function run(browser,random){
 const page=await browser.newPage({isMobile:true,hasTouch:true,deviceScaleFactor:3,viewport:{width:402,height:874}})
 page.on('console',m=>{if(m.text().includes('TRACE slow'))console.log(m.text())})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 const base='https://chameleonjp.com/kubitori_hyakushou/'
 let checked=0
 page.on('response',r=>{if(!r.ok()&&r.status()!==304)errors.push('HTTP '+r.status()+' '+r.url())})
 await page.route('**/*',async route=>{
  const req=route.request(),url=req.url()
  if(req.method()!=='GET')return route.abort()
  if(url.startsWith('https://chameleonjp.com/chameleonjp_lab/play-start.js?'))return route.fulfill({contentType:'text/javascript',body:'export function recordPlayStart(){window.seenStarts=(window.seenStarts||0)+1;return true}'})
  if(!url.startsWith(base))return route.abort()
  const file=path.resolve(root,url.slice(base.length).split('?')[0]||'index.html')
  if(!file.startsWith(root+path.sep)||!existsSync(file))return route.abort()
  if(!file.endsWith('.mjs')&&!file.endsWith('index.html')&&!file.endsWith('.css'))return route.continue()
  const response=await route.fetch({maxRedirects:0,maxRetries:2})
  const bytes=await response.body()
  if(!response.ok()||!bytes.equals(readFileSync(file))){
   errors.push('unexpected release '+url)
   console.log('unexpected release',url)
   return route.abort()
  }
  checked++
  if(!file.endsWith('/app.mjs')&&!file.endsWith('/core/sortie.mjs'))return route.fulfill({response})
  let body=bytes.toString('utf8')
  if(file.endsWith('/core/sortie.mjs'))body=body.replace('1+Math.floor(Math.random()*0xffffffff)',String(seed))
  if(file.endsWith('/app.mjs'))body=body.replace('function loop(now){','function loop(now){observe(now);')+probe
  return route.fulfill({body,contentType:'text/javascript'})
 })
 await page.goto(base,{timeout:90000})
 await page.waitForSelector('#start:enabled',{timeout:120000})
 await page.locator(random?'#random':'#start').tap()
 await page.waitForFunction(()=>window.finished(),null,{polling:1000,timeout:600000})
 const s=await page.evaluate(()=>window.summary())
 const {intervals,draws,stalls,...result}=s
 const mean=a=>Number((a.reduce((v,w)=>v+w,0)/a.length).toFixed(2))
 intervals.sort((x,y)=>x-y)
 console.log(JSON.stringify({...result,stops:stalls.length,frames:intervals.length,ms:mean(intervals),
  p95:intervals[Math.ceil(.95*intervals.length)-1],worst:intervals.at(-1),draws:mean(draws)}))
 console.log('LIVE verified',checked,'game documents, styles and modules, local counter only')
 assert.equal(s.layerFault,0)
 assert.equal(checked,55)
 assert.equal(await page.evaluate(()=>window.seenStarts),1)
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
 const browser=await webkit.launch({executablePath:process.env.WEBKIT_EXECUTABLE_PATH||undefined})
 try{for(const random of [false,true])if(route==='both'||route===(random?'random':'normal'))await run(browser,random)}
 finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
