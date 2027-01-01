// node tools/check-result-footer.cjs — local HTML, test results and mock tags only.
const assert=require('node:assert/strict')
const {chromium,webkit}=require('playwright')
const fs=require('node:fs'),path=require('node:path')
const root=path.resolve(__dirname,'..')
const site='https://chameleonjp.com/kubitori_hyakushou/'
// Exercise the game's real dialog, buttons, share and exit paths without
// spending time building the 3D scene or sending play counts.
const probe=`
stage={relocate(){},draw(){},resize(){}}
ready=true;heading()
window.showRecord=({won=false,random=false,guides=true,locale='ja',resumed=false}={})=>{
 home()
 const picker=$('#locale select')
 picker.value=locale
 picker.onchange()
 sound=false;resultGuides=guides
 r=runner(random?{shuffleSeed:867718}:{})
 Object.assign(r,{d:won?1000:resumed?617:13,next:won?66:resumed?37:0,time:177.86,resumed,hit:{k:6}})
 $('#home').hidden=true
 if(won)victory()
 else finishFall()
}
window.resetRecord=home
`
async function run(browser,phone){
 const [width,height,id]=phone?[320,50,'4dd6f52cd8d3ab977184341cdfccde02']:[728,90,'35774b959ad195209cb4ad721e3ccdac']
 const page=await browser.newPage({
  viewport:phone?{width:402,height:874}:{width:1366,height:768},
  isMobile:phone,hasTouch:phone,locale:'ja-JP',reducedMotion:'reduce',
  ...(phone?{userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1'}:{})
 })
 const errors=[],requests=[]
 page.on('pageerror',error=>errors.push(error.message))
 page.setDefaultTimeout(30000)
 let response='ok',release
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url())
  if(url.protocol==='blob:')return route.continue()
  const js=body=>route.fulfill({contentType:'text/javascript',body})
  if(url.hostname==='adm.shinobi.jp'){
   requests.push(url.href)
   if(response!=='ok')await new Promise(resolve=>{release=resolve})
   if(response==='block')return route.abort()
   if(response==='empty')return js('')
   // Reproduce a synchronous write, same-origin blank child and // URLs.
   return js(`
    document.write('<iframe width="${width}" height="${height}"></iframe>')
    const doc=document.querySelector('iframe').contentWindow.document
    doc.open()
    doc.write('<body style="margin:0"><script src="//fixture.invalid/banner.js"></script>')
    doc.close()
   `)
  }
  if(url.href==='https://fixture.invalid/banner.js')return js(`
   document.write('<div id="banner" style="background:#567;color:white;font:16px/${height}px sans-serif;text-align:center;width:${width}px;height:${height}px">TEST ${width} × ${height}</div>')
  `)
  if(url.pathname==='/chameleonjp_lab/play-start.js')return js('export function recordPlayStart(){return true}')
  if(!url.href.startsWith(site))return route.abort()
  const file=path.resolve(root,url.href.slice(site.length).split('?')[0]||'index.html')
  if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return route.abort()
  if(file===path.join(root,'src/app.mjs')){
   const code=fs.readFileSync(file,'utf8').split('resize();home()\ntry{')[0]
   return js(code+'resize();home()\n'+probe)
  }
  return route.fulfill({path:file,...file.endsWith('.mjs')?{contentType:'text/javascript'}:{}})
 })
 await page.goto(site)
 await page.waitForSelector('#start:enabled')
 const show=options=>page.evaluate(o=>showRecord(o),options)
 const press=name=>page.locator('#options').getByRole('button',{name,exact:true})[phone?'tap':'click']()
 const slot=page.locator('#resultFooter')
 const frame=slot.locator('iframe')
 const banner=page.frameLocator('#resultFooter iframe').frameLocator('iframe').frameLocator('iframe').locator('#banner')
 const check=async()=>{
  await slot.scrollIntoViewIfNeeded()
  await banner.waitFor()
  const box=await frame.boundingBox(),inner=await banner.boundingBox()
  assert.equal(box.width,width)
  assert.equal(box.height,height)
  assert(Math.abs(box.x*2+width-page.viewportSize().width)<=1,JSON.stringify(box))
  for(const key of ['x','y','width','height'])assert(Math.abs(box[key]-inner[key])<1,key)
  const controls=await page.locator('#options').boundingBox()
  assert(box.y-controls.y-controls.height>=24)
  assert(await banner.evaluate(()=>{
   const blocked=fn=>{try{fn();return false}catch(e){return e.name==='SecurityError'}}
   return self.origin==='null'&&blocked(()=>top.document)&&blocked(()=>localStorage.length)
  }))
 }
 await page.locator('#settings').click()
 await press('戻る')
 assert.equal(requests.length,0)
 await show({})
 await check()
 assert.equal(requests.length,1)
 if(process.env.SCORE_SCREENSHOTS)await page.screenshot({path:path.join(process.env.SCORE_SCREENSHOTS,(phone?'phone':'pc')+'-loss.png')})
 await press('戦績をシェア')
 await page.waitForFunction(()=>document.querySelector('#shareSheet img').naturalWidth===1200)
 await page.locator('#closeShare').click()
 assert.equal(requests.length,1)
 for(const [w,h] of (phone?[[320,568],[390,844],[430,932],[874,402]]:[[1024,768],[728,600]])){
  await page.setViewportSize({width:w,height:h})
  await check()
 }
 assert.equal(requests.length,1)
 await page.setViewportSize({width:width-1,height:600})
 await slot.waitFor({state:'hidden'})
 await press('再挑戦')
 assert.equal(await slot.count(),0)
 await page.locator('#pause').click()
 assert.equal(await slot.count(),0)
 await press('表題へ')
 await show({won:true,random:true,guides:false})
 await slot.waitFor({state:'hidden'})
 assert.equal(requests.length,1)
 await page.setViewportSize(phone?{width:402,height:874}:{width:1366,height:768})
 await check()
 if(process.env.SCORE_SCREENSHOTS)await page.screenshot({path:path.join(process.env.SCORE_SCREENSHOTS,(phone?'phone':'pc')+'-clear.png')})
 await press('後日譚を読む')
 assert.equal(await slot.count(),0)
 await page.locator('#turnPage').click()
 await page.locator('#turnPage').click()
 await check()
 await press('表題へ')
 assert.equal(await slot.count(),0)
 for(response of ['empty','block']){
  const request=page.waitForRequest('https://adm.shinobi.jp/s/'+id)
  await show({resumed:true,random:true})
  await request
  const controls=await page.locator('#options').boundingBox()
  release()
  await slot.waitFor({state:'hidden'})
  assert.equal(await frame.count(),0)
  assert.deepEqual(await page.locator('#options').boundingBox(),controls)
  await press('表題へ')
 }
 assert.equal(requests.length,5)
 assert(requests.every(src=>src==='https://adm.shinobi.jp/s/'+id),JSON.stringify(requests))
 assert.deepEqual(errors,[])
 console.log(browser.browserType().name(),phone?'phone':'pc',width,height,'ok')
 await page.close()
}
;(async()=>{
 for(const engine of [chromium,webkit]){
  const executablePath=process.env[engine.name().toUpperCase()+'_EXECUTABLE_PATH']
  const browser=await engine.launch({executablePath})
  try{for(const phone of [true,false])await run(browser,phone)}finally{await browser.close()}
 }
})().catch(e=>{console.error(e);process.exitCode=1})
