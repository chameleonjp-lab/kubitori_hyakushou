const {webkit}=require('playwright'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict')
const base='https://chameleonjp.com/kubitori_hyakushou/'
const src=process.argv[2]||'live',tag=process.argv[3]||src
;(async()=>{
 const b=await webkit.launch({executablePath:webkit.executablePath()})
 try{
 const page=await b.newPage({isMobile:true,hasTouch:true,viewport:{width:402,height:874},deviceScaleFactor:Number(process.env.DPR||3)})
 const errors=[],bad=[],urls=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error')console.log('console:',m.text().slice(0,140))})
 page.on('response',r=>{if(!r.ok()&&r.status()!=304)bad.push([r.status(),r.url()]);urls.push(r.url())})
 page.on('requestfailed',r=>console.log('requestfailed',r.url(),r.failure()?.errorText))
 await page.route('**/*',async route=>{
  const r=route.request(),url=r.url()
  if(r.method()!=='GET')return route.abort()
  if(url.startsWith('https://chameleonjp.com/chameleonjp_lab/play-start.js?'))return route.fulfill({contentType:'text/javascript',body:'export function recordPlayStart(){window.cnt=(window.cnt||0)+1;return true}'})
  if(!url.startsWith(base))return route.abort()
  if(src==='live')return route.continue()
  let name=url.slice(base.length).split('?')[0]||'index.html'
  const f=path.resolve(src,name)
  if(!f.startsWith(path.resolve(src)+'/')||!fs.existsSync(f))return route.abort()
  return route.fulfill({path:f,...name.endsWith('.mjs')?{contentType:'text/javascript'}:{}})
 })
 const tap=name=>page.locator('#options').getByRole('button',{name,exact:true}).tap({timeout:12000})
 const start=Date.now()
 const response=await page.goto(base,{waitUntil:'domcontentloaded',timeout:70000})
 assert.equal(response.status(),200)
 assert((await response.text()).includes('styles/style.css?v=field7'),'unexpected release')
 await page.waitForSelector('#start:enabled',{timeout:185000})
 console.log('ready',Date.now()-start,urls.length,await page.title(),await page.locator('#musterGauge').evaluate(o=>o.value))
 assert(urls.some(u=>u.endsWith('/app.mjs?v=field7')))
 const sizes=[[320,568],[390,844],[430,932],[402,874]],issues=[]
 if(!process.env.SKIPMATRIX)for(const [width,height] of sizes){
  await page.setViewportSize({width,height}); await page.waitForTimeout(250)
  const result=await page.evaluate(()=>{
   const picker=document.querySelector('#locale select'),bad=[]
   const langs=[...picker.options].map(x=>x.value)
   for(let value of [...langs,'ja']){
    picker.value=value;picker.dispatchEvent(new Event('change'))
    for(let sel of ['#start','#random','#how','#settings','#share','#more','#locale select','.sound']){
     const el=document.querySelector(sel),r=el.getBoundingClientRect()
     const top=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
     if(r.width<1||r.height<1||!el.contains(top)||r.bottom>innerHeight+1||r.top<-1||r.left<-1||r.right>innerWidth+1)bad.push([value,sel,top?.id,Math.round(r.y),Math.round(r.bottom)])
    }
   }
   return [langs.length,bad]
  })
  console.log('layout',width,result[0],result[1].length,JSON.stringify(result[1].slice(0,6)))
  if(result[1].length)issues.push(result[1])
 }
 assert.deepEqual(issues,[])
 async function menu(expected){
  await page.locator('#settings').tap()
  assert((await page.innerText('#options')).includes(expected))
 }
 const hide='攻撃範囲を隠す',show='攻撃範囲を表示'
 async function pause(){
  await page.locator('#pause').tap({timeout:1400}).catch(()=>{})
  await page.waitForSelector('#overlay:not([hidden]) #options button',{timeout:3000})
  assert.match(await page.innerText('#options'),/再開/)
 }
 const sets=async status=>assert.deepEqual(await page.evaluate(()=>['guides','preview','sound'].map(k=>localStorage.getItem('sekigahara/'+k))),[status,status,status])
 const setOff=async()=>{for(const name of [hide,'次の攻撃を隠す','音を消す'])await tap(name);await sets('off')}
 const setOn=async()=>{for(const name of [show,'次の攻撃を表示','音を出す'])await tap(name);await sets('on')}
 await menu(hide);await setOff();await tap('戻る')
 await page.locator('#locale select').selectOption('en')
 await page.reload({waitUntil:'domcontentloaded',timeout:75000})
 await page.waitForSelector('#start:enabled',{timeout:185000})
 assert.equal(await page.locator('html').getAttribute('lang'),'en')
 await page.locator('#locale select').selectOption('ja')
 await sets('off')
 console.log('locale and home settings after reload OK')
 for(const id of ['random','start','random','start','random','start','random','start']){
  await page.locator('#'+id).tap()
  await page.waitForSelector('#controls:visible',{timeout:70000})
  assert(await page.isHidden('#nextGuide'))
  await pause()
  await setOn()
  await tap('表題へ')
  await menu(hide);await setOff();await tap('戻る')
  console.log('settings synced',id)
 }
 // Only this new browser profile has learned the attacks and reached camp.
 await page.evaluate(()=>{
  localStorage.setItem('sekigahara/learned-1000-v1','66')
  localStorage.setItem('sekigahara/checkpoint-1000-500-v1','10444')
  localStorage.setItem('sekigahara/checkpoint-1000-500-v1-random','10333:867718')
 })
 await page.reload({waitUntil:'domcontentloaded',timeout:75000})
 await page.waitForSelector('#start:enabled',{timeout:185000})
 await menu(show);await setOn();await tap('戻る')
 await page.evaluate(()=>{
  const guide=document.getElementById('nextGuide')
  new MutationObserver(()=>{if(!guide.hidden)window.icon=guide.querySelector('use').getAttribute('href')}).observe(guide,{attributes:true,subtree:true})
 })
 for(const kind of ['通常','ランダム']){
  await page.evaluate(()=>delete window.icon)
  await page.locator('#continue').tap()
  await tap(kind)
  await page.waitForFunction(()=>window.icon!==undefined,null,{timeout:20000})
  assert.equal(await page.evaluate(()=>window.icon),'#jump')
  await pause()
  await tap('表題へ')
  console.log(kind,'500m OK')
 }
 console.log('errors',errors,bad);assert.deepEqual(errors,[]);assert.deepEqual(bad,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
