// Optional browser regression test. Run with Playwright and WebKit installed:
// node tools/check-sortie.cjs
const {webkit}=require('playwright')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const root=path.resolve(__dirname,'..')
const url='https://game.invalid/'
const prefix='sekigahara/'
const camp=prefix+'checkpoint-1000-500-v1'

async function test(browser){
 const page=await browser.newPage({isMobile:true,hasTouch:true,viewport:{width:390,height:844}})
 const errors=[]
 page.on('pageerror',error=>errors.push(error.message))
 await page.route('**/*',route=>{
  const u=new URL(route.request().url())
  const file=path.resolve(root,u.pathname.slice(1)||'index.html')
  if(u.origin+'/'!==url||!file.startsWith(root+path.sep)||!fs.existsSync(file))return route.abort()
  return route.fulfill({path:file,...file.endsWith('.mjs')?{contentType:'text/javascript'}:{}})
 })
 const tap=name=>page.locator('#options').getByRole('button',{name,exact:true}).tap({timeout:5000})
 // Software rendering may already have opened the safety pause.
 async function pauseMenu(){
  if(await page.isHidden('#overlay')){
   try{await page.locator('#pause').tap({timeout:2000})}
   catch(err){if(!await page.getByText('自動停止の記録',{exact:true}).isVisible())throw err}
  }
  await page.getByRole('button',{name:'再開',exact:true}).waitFor({timeout:3000})
 }
 async function ready(){
  await page.goto(url)
  await page.waitForSelector('#start:enabled',{timeout:60000})
 }
 await ready()
 assert.equal(await page.evaluate(()=>localStorage.getItem('sekigahara/cleared-1000-v1')),null)
 assert.equal(await page.innerText('#start small'),'通常')
 assert.equal(await page.innerText('#random small'),'ランダム')
 await page.locator('#settings').tap()
 await tap('攻撃範囲を隠す')
 await tap('音を消す')
 await tap('戻る')
 await page.locator('#random').tap()
 await page.waitForSelector('#game.opening canvas:visible')
 await page.waitForSelector('#controls:visible')
 assert(await page.isHidden('#nextGuide'))
 await pauseMenu()
 assert.match(await page.innerText('#options'),/次の攻撃を隠す/)
 assert.match(await page.innerText('#options'),/音を出す/)
 await tap('攻撃範囲を表示')
 await tap('攻撃範囲を隠す')
 await tap('表題へ')
 await page.locator('#settings').tap()
 await page.waitForSelector('#options.settings')
 assert(await page.locator('#home').evaluate(el=>el.inert))
 assert.match(await page.innerText('#options'),/攻撃範囲を表示/)
 await tap('次の攻撃を隠す')
 await page.keyboard.press('Escape')
 assert(await page.isHidden('#overlay'))
 await page.evaluate(([prefix,camp])=>{
  localStorage.setItem(prefix+'learned-1000-v1','66')
  localStorage.setItem(prefix+'cleared-1000-v1','pending')
  localStorage.setItem(camp,'10444')
 },[prefix,camp])
 await ready()
 assert(await page.isVisible('#random'))
 await page.locator('#settings').tap()
 assert.match(await page.innerText('#options'),/音を出す/)
 await tap('次の攻撃を表示')
 assert.match(await page.innerText('#options'),/攻撃範囲を表示/)
 await tap('戻る')
 await page.evaluate(([prefix,camp])=>{
  localStorage.removeItem(prefix+'cleared-1000-v1')
  localStorage.setItem(camp+'-random','10333:867718')
 },[prefix,camp])
 await ready()
 assert(await page.isVisible('#random'))
 // Remember even a preview displayed just before a safety pause.
 await page.evaluate(()=>{
  const guide=document.getElementById('nextGuide')
  new MutationObserver(()=>{
   if(!guide.hidden)window.icon=guide.querySelector('use').getAttribute('href')
  }).observe(guide,{attributes:true,subtree:true})
 })
 async function preview(){
  await page.waitForFunction(()=>window.icon!==undefined,null,{timeout:9000})
  assert.equal(await page.evaluate(()=>window.icon),'#jump')
  await page.evaluate(()=>delete window.icon)
 }
 await page.locator('#continue').tap()
 await tap('通常')
 await preview()
 await pauseMenu()
 assert.match(await page.innerText('#options'),/攻撃範囲を表示/)
 await tap('表題へ')
 await page.locator('#continue').tap()
 await tap('ランダム')
 await page.waitForSelector('#controls:visible')
 await preview()
 await pauseMenu()
 assert.match(await page.innerText('#options'),/次の攻撃を隠す/)
 assert.match(await page.innerText('#options'),/音を出す/)
 await tap('音を出す')
 await tap('次の攻撃を隠す')
 assert.deepEqual(await page.evaluate(()=>['sound','preview'].map(key=>localStorage.getItem('sekigahara/'+key))),['on','off'])
 await tap('攻撃範囲を表示')
 assert.equal(await page.evaluate(()=>localStorage.getItem('sekigahara/guides')),'on')
 await tap('再開')
 // Resume only an identified safety stop while waiting for defeat.
 for(let n=0;n<36;n++){
  await page.waitForSelector('#game.failed #options .continue, #overlay:not([hidden]) #options button',{timeout:15000})
  if(await page.isVisible('#game.failed #options .continue'))break
  assert.match(await page.innerText('#options'),/自動停止の記録/)
  await tap('再開')
 }
 assert(await page.isVisible('#game.failed #options .continue'))
 assert.match(await page.innerText('.campNote'),/ランダム/)
 await page.locator('#options .continue').tap()
 await page.waitForSelector('#controls:visible')
 assert(await page.isHidden('#nextGuide'))
 assert.equal(await page.evaluate(()=>window.icon),undefined)
 await pauseMenu()
 assert.match(await page.innerText('#options'),/次の攻撃を表示/)
 assert.match(await page.innerText('#options'),/音を消す/)
 await tap('次の攻撃を表示')
 await tap('攻撃範囲を隠す')
 await tap('表題へ')
 await page.locator('#settings').tap()
 assert.match(await page.innerText('#options'),/攻撃範囲を表示/)
 assert.match(await page.innerText('#options'),/次の攻撃を隠す/)
 assert.match(await page.innerText('#options'),/音を消す/)
 assert.deepEqual(errors,[])
 console.log('WebKit portrait menu, guide preferences and separate camps passed')
}
async function main(){
 const browser=await webkit.launch({executablePath:process.env.WEBKIT_EXECUTABLE_PATH||undefined})
 try{await test(browser)}finally{await browser.close()}
}
main().catch(error=>{console.error(error);process.exitCode=1})
