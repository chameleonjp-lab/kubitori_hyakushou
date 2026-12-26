// Optional WebKit regression. No game clock or source overrides.
// Run with Playwright installed using node tools/check-preparation.cjs
const {webkit}=require('playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const root=path.resolve(__dirname,'..'),url='https://game.invalid/'
const camp='sekigahara/checkpoint-1000-500-v1'

async function check(browser){
 const page=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:390,height:844}})
 const errors=[]
 page.on('pageerror',error=>errors.push(error.message))
 await page.addInitScript(key=>{
  localStorage.setItem(key,'10444')
  const history=window.gaugeSteps=[]
  window.labelsPrepared=false
  new MutationObserver(records=>{
   const samples=document.querySelector('.prepareLabels')
   if(samples?.inert&&samples.getAttribute('aria-hidden')==='true'
    &&samples.querySelector('#status')&&samples.querySelector('#passage strong')
    &&samples.querySelectorAll('#controls button[data-key]').length===3
    &&document.querySelector('#hud')?.hidden&&document.querySelector('#start')?.disabled){
    window.labelsPrepared=true
   }
   for(const record of records)if(record.type==='attributes'&&record.target.id==='musterGauge')history.push(record.target.value)
  }).observe(document,{subtree:true,childList:true,attributeFilter:['value']})
 },camp)
 let blocked,missing
 await page.route('**/*',async route=>{
  const u=new URL(route.request().url())
  const file=path.resolve(root,u.pathname.slice(1)||'index.html')
  if(u.origin+'/'!==url||!file.startsWith(root+path.sep)||!fs.existsSync(file))return route.abort()
  if(missing&&u.pathname.endsWith(missing))return route.abort()
  if(blocked&&u.pathname.endsWith(blocked.name))await blocked.gate
  return route.fulfill({path:file,...file.endsWith('.mjs')?{contentType:'text/javascript'}:{}})
 })
 function hold(name){
  const blocker=blocked={name}
  blocker.gate=new Promise(resolve=>blocker.release=resolve)
  return blocker.release
 }
 const locked=async()=>{
  for(const id of ['start','random','continue'])assert(await page.locator('#'+id).isDisabled())
  assert(await page.isHidden('#hud'))
 }
 const ready=async()=>{
  await page.waitForSelector('#start:enabled',{timeout:60000})
  assert(await page.isHidden('#preparation'))
  assert(await page.evaluate(()=>labelsPrepared))
  assert.equal(await page.locator('.prepareLabels').count(),0)
  assert.equal(await page.locator('#hud > #status + #nextGuide').count(),1)
  assert.equal(await page.locator('#hud > #passage + #milestone').count(),1)
  assert(await page.isHidden('#passage'))
  assert.equal(await page.locator('#passage').textContent(),'')
  assert(await page.locator('#continue').isEnabled())
  assert(await page.locator('#random').isEnabled())
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),camp),'10444')
 }
 const models=hold('horse.mjs')
 await page.goto(url,{waitUntil:'commit'})
 await page.waitForSelector('#musterGauge')
 await locked()
 assert.equal(await page.innerText('#preparation label'),'出陣の支度中…')
 const terrain=hold('battlefield.webp')
 models()
 await page.waitForFunction(()=>document.querySelector('#musterGauge').value===1)
 await page.locator('#preparation').tap()
 await page.locator('#continue').tap({force:true})
 await page.locator('#settings').tap()
 await page.keyboard.press('Escape')
 assert(await page.isHidden('#overlay'))
 await page.locator('#locale select').selectOption({label:'English'})
 assert.match(await page.innerText('#preparation'),/Preparing/)
 await page.locator('#locale select').selectOption({label:'日本語'})
 await locked()
 terrain()
 await ready()
 const steps=await page.evaluate(()=>gaugeSteps)
 assert.deepEqual([...new Set(steps)],[1,2,3,4,5,6,7,8])
 for(const [file,button] of [['horse.mjs','#preparation button'],['battlefield.webp','#options button']]){
  missing=file
  await page.reload({waitUntil:'commit'})
  await page.waitForSelector(button)
  await locked()
  assert(await page.isHidden('#musterGauge'))
  missing=null
  await page.locator(button).tap()
  await ready()
 }
 await page.locator('#start').tap()
 await page.waitForSelector('#game.opening canvas:visible')
 assert.deepEqual(errors,[])
 console.log('Preparation steps, blocked starts, menus, failed imports and retry passed')
}
async function main(){
 const browser=await webkit.launch({executablePath:process.env.WEBKIT_EXECUTABLE_PATH||undefined})
 try{await check(browser)}finally{await browser.close()}
}
main().catch(error=>{console.error(error);process.exitCode=1})
