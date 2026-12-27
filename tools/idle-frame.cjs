const {webkit}=require('playwright');(async()=>{
 const control=await webkit.launch({executablePath:webkit.executablePath()})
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
 await empty.waitForTimeout(180000)
 console.log('REFERENCE end',await empty.evaluate(()=>window.check()));await control.close()
})().catch(e=>{console.error(e);process.exitCode=1})
