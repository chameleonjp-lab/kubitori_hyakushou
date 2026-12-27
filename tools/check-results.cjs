// Run with Playwright WebKit, using only files in this checkout.
// Exercise fixed result states independently from timed play in check-run.cjs.
const assert=require('node:assert/strict')
const {webkit}=require('playwright')
const fs=require('node:fs')
const path=require('node:path')
const root=path.resolve(__dirname,'..')
const output=process.env.SCORE_SCREENSHOTS
const probe=`
window.testResult=({won,random,guides,resumed,preview,locale})=>{
 home()
 const pick=$('#locale select')
 pick.value=locale
 pick.dispatchEvent(new Event('change'))
 sound=false
 resultGuides=guides;hints=!guides;showNext=preview
 const n=won?66:resumed?37:0,d=won?1000:resumed?617:13
 r=runner({shuffleSeed:random?867718:undefined})
 Object.assign(r,{d,next:n,time:won?177.86:103,resumed,hit:{k:6}})
 $('#home').hidden=true
 if(won)victory()
 else finishFall()
 return {theme:$('#game').dataset.resultTheme||'',note:$('.campNote')?.textContent}
}
window.resetResult=()=>{home();return $('#game').dataset.resultTheme||''}
`
async function test(b){
 const errors=[]
 const page=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'ja-JP',reducedMotion:'reduce'})
 page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/*',route=>{
  const u=new URL(route.request().url()),file=path.resolve(root,u.pathname.slice(1)||'index.html')
  if(u.protocol==='blob:')return route.continue()
  if(u.origin!=='https://game.invalid'||!file.startsWith(root+path.sep)||!fs.existsSync(file))return route.abort()
  if(file===path.join(root,'src/app.mjs')){
   // Skip only PNG encoding during the separate layout sweep below.
   const code=fs.readFileSync(file,'utf8').replace(' prepareShare(r,',' if(!window.layoutOnly)prepareShare(r,')
   return route.fulfill({body:code+probe,contentType:'text/javascript'})
  }
  return route.fulfill({path:file,...file.endsWith('.mjs')?{contentType:'text/javascript'}:{}})
 })
 await page.addInitScript(()=>{
  localStorage.setItem('sekigahara/sound','off')
  localStorage.setItem('sekigahara/checkpoint-1000-500-v1-random','10333:867718')
 })
 await page.goto('https://game.invalid/')
 await page.waitForSelector('#start:enabled',{timeout:90000})
 const sample=opts=>page.evaluate(opts=>testResult(opts),opts)
 for(const won of [false,true])for(const random of [true,false])for(const guides of [true,false]){
  const theme=random?(guides?'ink':'gilt'):''
  const name=(theme||'normal')+(won?'-clear':'-loss')
  const view=await sample({won,random,guides,preview:!guides,resumed:!won,locale:'ja'})
  assert.equal(view.theme,theme)
  assert.equal(!!view.note?.includes('ランダム'),random)
  assert.equal(await page.locator('#desc strong').count()>=2,true)
  await page.waitForTimeout(380)
  if(output)await page.screenshot({path:path.join(output,name+'.png')})
  await page.locator('#options').getByRole('button',{name:'戦績をシェア'}).tap()
  const img=page.locator('#shareSheet img')
  await img.waitFor({state:'visible'})
  await page.waitForFunction(()=>document.querySelector('#shareSheet img').naturalWidth===1200,null,{timeout:5000})
  const png=await img.evaluate(async img=>{
   const bytes=await (await fetch(img.src)).arrayBuffer()
   const c=document.createElement('canvas')
   c.width=img.naturalWidth;c.height=img.naturalHeight
   const ctx=c.getContext('2d');ctx.drawImage(img,0,0)
   return [c.width,c.height,...ctx.getImageData(77,81,1,1).data.slice(0,3),bytes.byteLength]
  })
  assert.deepEqual(png.slice(0,2),[1200,630])
  assert.deepEqual(png.slice(2,5),theme==='gilt'?[217,178,93]:theme==='ink'?[38,40,46]:[167,40,20])
  if(output)await img.screenshot({path:path.join(output,name+'-card.png')})
  await page.locator('#closeShare').tap()
  assert.equal(await page.evaluate(()=>resetResult()),'')
  console.log(name,'PNG ready',png.at(-1))
 }
 const locales=await page.locator('#locale option').evaluateAll(os=>os.map(o=>o.value))
 assert.equal(locales.length,15)
 let count=0
 for(const size of [{width:320,height:568},{width:390,height:844},{width:844,height:390}]){
  await page.setViewportSize(size)
  const bad=await page.evaluate(locales=>{
   window.layoutOnly=true
   const failures=[]
   for(const locale of locales)for(const won of [true,false])for(const guides of [true,false]){
    const {theme}=testResult({locale,guides,won,random:true,resumed:true})
    const a=document.querySelector('article')
    if(a.scrollWidth>a.clientWidth+1)failures.push([locale,won,theme,a.scrollWidth-a.clientWidth])
   }
   return failures
  },locales)
  assert.deepEqual(bad,[],JSON.stringify(size)+' overflow '+JSON.stringify(bad))
  count+=4*locales.length
 }
 assert.deepEqual(errors,[])
 console.log('WebKit',count,'localized layouts, no horizontal overflow')
}
;(async()=>{
 const b=await webkit.launch({executablePath:process.env.WEBKIT_EXECUTABLE_PATH||undefined})
 try{await test(b)}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
