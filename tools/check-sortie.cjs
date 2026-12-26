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
 const tap=name=>page.getByRole('button',{name,exact:true}).tap({timeout:5000})
 async function ready(){
  await page.goto(url)
  await page.waitForSelector('#start:enabled',{timeout:60000})
 }
 await ready()
 assert(await page.isHidden('#random'))
 await page.locator('#settings').tap()
 await page.waitForSelector('#options.settings')
 assert(await page.locator('#home').evaluate(el=>el.inert))
 await tap('次の攻撃を隠す')
 await page.keyboard.press('Escape')
 assert(await page.isHidden('#overlay'))
 await page.evaluate(([prefix,camp])=>{
  localStorage.setItem(prefix+'learned-1000-v1','66')
  localStorage.setItem(prefix+'cleared-1000-v1','pending')
  localStorage.setItem(camp,'10444')
 },[prefix,camp])
 await ready()
 assert(await page.isHidden('#random'))
 await page.locator('#settings').tap()
 await tap('次の攻撃を表示')
 await tap('攻撃範囲を隠す')
 await tap('戻る')
 await page.evaluate(([prefix,camp])=>{
  localStorage.setItem(prefix+'cleared-1000-v1','yes')
  localStorage.setItem(camp+'-random','10333:867718')
 },[prefix,camp])
 await ready()
 assert(await page.isVisible('#random'))
 await page.locator('#continue').tap()
 await tap('通常')
 await page.waitForSelector('#nextGuide:visible',{timeout:5000})
 await page.locator('#pause').tap()
 await tap('表題へ')
 await page.locator('#continue').tap()
 await tap('ランダム')
 await page.waitForSelector('#controls:visible')
 assert(await page.isHidden('#nextGuide'))
 await page.locator('#pause').tap()
 assert(!/次の攻撃/.test(await page.innerText('#options')))
 await tap('攻撃範囲を隠す')
 await tap('再開')
 await page.waitForSelector('#game.failed #options .continue',{timeout:15000})
 assert.match(await page.innerText('.campNote'),/ランダム/)
 await page.locator('#options .continue').tap()
 await page.locator('#pause').tap()
 await tap('攻撃範囲を隠す')
 await tap('表題へ')
 await page.locator('#settings').tap()
 assert.match(await page.innerText('#options'),/攻撃範囲を表示/)
 assert.match(await page.innerText('#options'),/次の攻撃を隠す/)
 assert.deepEqual(errors,[])
 console.log('WebKit portrait menu, guide preferences and separate camps passed')
}
async function main(){
 const browser=await webkit.launch({executablePath:process.env.WEBKIT_EXECUTABLE_PATH||undefined})
 try{await test(browser)}finally{await browser.close()}
}
main().catch(error=>{console.error(error);process.exitCode=1})
