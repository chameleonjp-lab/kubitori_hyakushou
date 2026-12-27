// Optional local browser test. Run with node tools/check-previews.cjs
const {webkit}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('assert/strict')
const root=path.resolve(__dirname,'..')
// A separate in-memory test page can exercise every preview without
// publishing a debug API or replaying an 8.8 s opening for each case.
const hook=`
window.check=async()=>{
 const log={changes:0,settings:0,draw:[],previews:0,safety:0}
 const originalDraw=stage.draw
 let calls=0,guided
 stage.draw=(...args)=>{calls++;guided=args[5];return originalDraw(...args)}
 const requireOK=(value,label)=>{if(!value)throw Error(label)}
 requireOK(milestone.hidden&&!milestone.childElementCount,'preparation cleanup')
 const pick=$('#locale select')
 for(const option of pick.options){
   pick.value=option.value;pick.dispatchEvent(new Event('change'));settings()
   const panel=$('#options')
   requireOK(document.documentElement.lang===option.value,'language')
   requireOK(panel.children.length===4&&panel.children[1].textContent===words().hideNext,'buttons')
   for(let j=0;j<2;j++){
    panel.children[j].click()
    requireOK(!panel.children[j].classList.contains('on'),'off')
    panel.children[j].click()
    requireOK(panel.children[j].classList.contains('on'),'on')
    log.changes+=2
   }
   log.settings++
   home()
 }
 pick.value='ja';pick.dispatchEvent(new Event('change'))
 for(let n=5;n<=65;n+=5){
  showMark(n)
  const art=milestone.querySelector('svg')
  requireOK(art&&art.querySelector('title').textContent===lang.praise[n/5-1],'praise '+n)
  requireOK(document.querySelectorAll('#inkGold').length===1,'unique mark')
  requireOK(!art.querySelector('[style*="animation-delay"]'),'animation reset')
  dismissMark()
 }
 localStorage.setItem(typesKey,'-10')
 requireOK(readKinds()===0,'malformed')
 localStorage.setItem(typesKey,'65536')
 requireOK(readKinds()===0,'overflow')
 localStorage.removeItem(typesKey)
 if(sound)toggle()
 const resume=()=>$('#options button').click()
 for(const seed of [0,5,867718,4080320985]){
   const init=seed?{shuffleSeed:seed}:{}
   const startKnown=()=>start(runner(init))
   const k=runner(init).course[0].k
   if(!seed)remember(1)
   else learnKind(k)
   await startKnown()
   const expect='#'+['roll','jump','back'][response[k]]
   requireOK(!preview.hidden&&symbol.getAttribute('href')===expect,'preview '+seed)
   const wasLimited=limited
   const boxes=()=>JSON.stringify([...document.querySelectorAll('#status,#pause,#controls button')].map(el=>el.getBoundingClientRect().toJSON()))
   limited=false;resize()
   const beforeLayer=boxes()
   requireOK(!$('#hud').classList.contains('separate')&&getComputedStyle($('#hud')).overflow==='hidden','normal field')
   limited=true;resize()
   requireOK($('#hud').classList.contains('separate')&&getComputedStyle($('#hud')).overflow==='visible','separate field')
   requireOK(getComputedStyle($('#controls')).willChange==='opacity'&&getComputedStyle($('#passage')).willChange==='opacity','compositing hints')
   requireOK(beforeLayer===boxes(),'changed input layout')
   limited=wasLimited;resize();paint()
   requireOK(beforeLayer===boxes(),'restore input layout')
   const savedCourse=r.course
   if(seed){
    previewKinds=allKinds
    for(let i=0;i<savedCourse.length;i++){
     r.next=i;previewNext()
     requireOK(!preview.hidden&&symbol.getAttribute('href')==='#'+['roll','jump','back'][response[savedCourse[i].k]],'wrong '+seed+' '+i)
     log.previews++
    }
    r.next=0;previewNext()
   }
   const before=calls
   for(let n=0;n<3;n++){pause();requireOK(preview.hidden,'pause guide');resume()}
   requireOK(before===calls&&!preview.hidden,'duplicate draw')
   pause();$('#options').children[3].click();resume()
   requireOK(calls===before&&preview.hidden,'only text changes')
   pause();$('#options').children[3].click();resume()
   requireOK(calls===before&&!preview.hidden,'preview resume')
   pause();$('#options').children[2].click();resume()
   requireOK(calls===before+1&&!guided,'changed guide')
   pause();$('#options').children[2].click();resume()
   requireOK(calls===before+2&&guided,'enabled guide')
   pause();resize();resume();requireOK(calls===before+3,'resize')
   pause();interruptedTap={a:response[k],id:'Space'};resume()
   requireOK(calls===before+4&&!interruptedTap,'input replay')
   log.draw.push([seed,expect,calls-before])
   // Separate from the real-time course test. Run one callback at a
   // time, on both sides of the cutoff, without starting another loop.
   const schedule=window.requestAnimationFrame
   try{
    window.requestAnimationFrame=()=>0
    for(const [gap,ticks] of [[99.99,11],[100,12],[100.0009,12],[100.0011,0],[180,0]]){
     reset()
     last=100
     const time=r.time,distance=r.d
     loop(last+gap)
     requireOK(paused===(ticks===0),'safety pause '+gap)
     requireOK(Math.abs(r.time-time-ticks*dt)<1e-9,'wrong tick count '+gap)
     if(paused){
      requireOK(lastStall&&r.d===distance&&!$('#overlay').hidden,'advanced during stall')
      resume()
      requireOK(!paused&&!last&&!acc&&r.d===distance,'stale time after resume')
     }
     log.safety++
    }
   }finally{window.requestAnimationFrame=schedule}
   home()
 }
 return log
}
`
;(async()=>{
 const b=await webkit.launch({executablePath:process.env.WEBKIT_EXECUTABLE_PATH||undefined})
 try{
 const page=await b.newPage({isMobile:true,hasTouch:true,viewport:{width:320,height:568}})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/*',route=>{
  const url=new URL(route.request().url())
  const f=path.resolve(root,url.pathname.slice(1)||'index.html')
  if(url.origin!=='https://game.invalid'||!f.startsWith(root+path.sep)||!fs.existsSync(f))return route.abort()
  if(f.endsWith('/app.mjs'))return route.fulfill({contentType:'text/javascript',body:fs.readFileSync(f,'utf8')+hook})
  return route.fulfill({path:f,...f.endsWith('.mjs')?{contentType:'text/javascript'}:{}})
 })
 await page.goto('https://game.invalid/')
 await page.waitForSelector('#start:enabled',{timeout:120000})
 const result=await page.evaluate(()=>check())
 assert.equal(result.settings,15)
 assert.equal(result.changes,60)
 assert.equal(result.previews,198)
 assert.equal(result.safety,20)
 console.log(result)
 assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
