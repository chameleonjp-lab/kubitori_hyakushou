import {response,controlColors,zoneName,sector,plan} from './core/front.mjs'
import {cues,description,openingLength,orderAt} from './render/opening.mjs'
import {fx,quiet,unlock} from './audio/sound.mjs'
import {defeat,advanceDefeat,defeatView} from './core/defeat.mjs'
import {map} from './ui/map.mjs'
import {brush,rankBrush,clearBrush} from './ui/brush.mjs'
import {chronicle,record,secondLeaf,celebration} from './ui/ending.mjs'
import {entryTime,entryView} from './core/entry.mjs'
import {edge,dt,runner,actions,press,release,step,names,dangerRange,threat as sense} from './core/sim.mjs'
import {openingRecord,runRecord,stallNote} from './core/frames.mjs'
import {theater} from './render/paint.mjs'
const $=s=>document.querySelector(s), field=$('#field'),imgs=[]
let recording,runStats,fall,stage,backdropReady=false,hints=true,lastStall=null
let frameBegin=null,renderBegin,frameEnd
let mode='home',paused=false,r,t=0,acc=0,last=0,queue=[],held=new Set(),w,h,low=false
const distanceFormat=new Intl.NumberFormat('ja-JP')
const metres=n=>distanceFormat.format(Math.floor(Math.max(0,Math.min(edge,n))))+' m'
const tale=chronicle($('#tale'),$('#lines'),$('#turnPage'))
// Contacts are cleared in order. A single frontier per route is sufficient.
// Keep it separate from the current score and never skip an encounter.
const routeKey='sekigahara/learned-1000-v1'
let learned=0
function recall(){
 try{
  const n=Number(localStorage.getItem(routeKey))
  if(Number.isInteger(n)&&n>learned&&n<=plan.length)learned=n
 }catch{}
}
function remember(count){
 if(count<=learned)return
 recall()
 if(count<=learned)return
 learned=count
 try{localStorage.setItem(routeKey,String(count))}catch{}
}
const preview=$('#nextGuide'),square=$('#nextGuide i'),symbol=$('#nextGuide use')
let previous=-1
function previewNext(){
 const index=mode==='run'&&hints&&!paused&&r.next<learned?r.next:-1
 if(previous===index)return
 previous=index;preview.hidden=index===-1
 if(preview.hidden)return
 const action=response[plan[index].k]
 square.style.backgroundColor='#'+controlColors[action].toString(16).padStart(6,'0')
 symbol.setAttribute('href','#'+['roll','jump','back'][action])
 preview.setAttribute('aria-label','次は'+actions[action])
}
let sound=true,ready=false,slow=0,entry=0
try{sound=localStorage.getItem('sekigahara/sound')!=='off'}catch{}
function soundLabel(){
 for(const node of [$('.sound'),$('#endSound')]){
  node.innerHTML='<svg><use href="#'+(sound?'audio':'mute')+'"/></svg>'
  node.setAttribute('aria-label',sound?'音を消す':'音を出す')
 }
}
function toggle(){sound=!sound;try{localStorage.setItem('sekigahara/sound',sound?'on':'off')}catch{}
 unlock(sound);soundLabel()
}
function heading(){
 $('#start').textContent=ready?'出陣':'支度中'
}
function help(){
 dialog('関ヶ原　先陣突破','遊び方','<p><b>手ぶらの百姓が、一か八か大将首を狙う。</b> 誰も斬らずに1,000 mを走り、敵本陣に踏み込めばクリアです。</p><p>攻撃の直前に光る範囲を見て、避け方を選びます。</p><p><b>前転</b>　胸の高さの水色の軌道をくぐる<br><b>ジャンプ</b>　足元の黄色い縁を飛び越える<br><b>下がる</b>　地面の赤い範囲から離れる</p><p>一度避けた攻撃は、次の挑戦から画面上の「次は」にボタンの色と印が出ます。地面や武器の色が光ったら押しましょう。</p><p>赤い範囲を避けるときは、下がるを1回押します。それ以外で後退が合計1秒続くと、背後から斬られます。0.5秒走ると後退時間はリセットされます。再挑戦は毎回、出発地点からです。</p><p>キーボードは ← で後退、空白でジャンプ、→ で前転。</p>',[['戻る',home],['戦場図',()=>chart(help,0)]])
}
function chart(back,d){
 dialog('関ヶ原','戦場図','<canvas id="map"></canvas>東西 1,000 m　南北 500 m<br>赤い丸は現在地。右から左に進みます。<br>目盛りは125 m間隔。地形と部隊配置は創作です。',[['戻る',back]])
 map($('#map'),d,paused?r?.x:0)
}
const buttons=[...document.querySelectorAll('[data-key]')]
for(const el of buttons){
 el.style.backgroundColor='#'+controlColors[+el.dataset.key].toString(16).padStart(6,'0')
}
function resize(){
 backdropReady=false
 const rect=$('#game').getBoundingClientRect()
 w=rect.width;h=rect.height
 stage?.resize(w,h,low)
}
function dialog(era,title,desc,options){
 $('#overlay').hidden=false;$('#eyebrow').textContent=era;$('h2').textContent=title;$('#desc').innerHTML=desc
 $('#options').replaceChildren()
 for(let [label,fn] of options){
  let el=document.createElement('button');el.textContent=label
  if(!$('#options').children.length)el.className='brush'
  let armed=false;el.onpointerdown=()=>armed=true;el.onpointercancel=()=>armed=false;el.onclick=e=>{if(armed||e.detail===0)fn();armed=false};$('#options').append(el)
 }
}
const milestone=$('#milestone'),passage=$('#passage')
// Announce a first crossing only. The simulation's sector never decreases,
// so neither a retreat nor a resume can replay the signal.
const shouts=['','先陣を抜けたぞ','弓隊、構え！','騎馬隊が来るぞ',
 '半ばを越えた！','大筒、放て！','竹矢来を抜けろ','本陣は目前ぞ！']
let shoutUntil=-1
function signal(){
 const n=r.cp/sector
 if(!shouts[n]||dangerRange(r)||markUntil>r.time)return
 passage.dataset.stage=String(n)
 passage.innerHTML='<small>'+r.cp+' m</small><strong>'+shouts[n]+'</strong>'
 passage.hidden=false
 passage.style.opacity='1'
 shoutUntil=r.time+1.18
 fx('signal',n)
}
let markUntil=-1
function dismissMark(){
 markUntil=-1
 milestone.hidden=passage.hidden=true
 shoutUntil=-1
}
// A clear event is emitted exactly once after the hazard has passed and
// the counter has advanced. Pausing never fires this event.
function battleEvent(name,e){
 if(name!=='clear')return fx(name,e)
 remember(r.next)
 const fifth=r.next>0&&r.next%5===0
 fx(name,e,fifth)
 if(!fifth)return
 passage.hidden=true;shoutUntil=-1
 milestone.dataset.tier=String(Math.floor(r.next/20))
 milestone.innerHTML=brush(r.next)
 milestone.hidden=false
 milestone.style.opacity='1'
 markUntil=r.time+.93
}
function reset(){frameBegin=null;dismissMark();queue=[];held.clear();if(r){r.held=null;r.q=null;if(r.early)r.early.id=null}acc=0;last=0}
function dismissEnding(){
 tale.reset();$('#gate').hidden=true;$('#goldDust').replaceChildren()
}
function home(){
 dismissEnding()
 recording=null;runStats=null;lastStall=null
 $('#game').classList.remove('opening','cleared','failed','falling','entering');fall=null;entry=0;mode='home';paused=false;reset();r=null;quiet();heading();$('#overlay').hidden=true;$('#home').hidden=false;field.hidden=$('#hud').hidden=true
}
function score(){
 return '<div class="score"><div>進行距離<strong>'+metres(r.d)+'</strong></div><div>回避<strong>'+r.next+' 回</strong></div></div>'
}
function enterCamp(){
 if(!r.entered||r.d<edge||mode!=='run')return
 // Freeze the score at the threshold. Only the presentation clock moves.
 mode='entry';entry=0;queue=[];held.clear();dismissMark()
 $('#game').classList.add('entering')
 $('#gate').innerHTML=clearBrush();$('#gate').hidden=false
 document.fonts?.load('24px YujiEnding').catch(()=>{})
 quiet(false);fx('finish')
}
function victory(){
 mode='done'
 $('#game').classList.remove('entering')
 $('#game').classList.add('cleared')
 dismissEnding()
 dialog('本陣突入','クリア！',record(r,metres),[['再出陣',start],['後日譚を読む',reread],['表題へ',home]])
 const dust=$('#goldDust')
 for(let j=0;j<32;j++){
  const leaf=document.createElement('i')
  leaf.style.left=(j*37%100)+'%'
  leaf.style.animationDelay=(j%9)*.135+'s'
  leaf.style.animationDuration=(3+j%7*.52)+'s'
  dust.append(leaf)
 }
 quiet(false);fx('triumph')
}
function openLeaf(at){
 entry=at;last=0
 $('#gate').hidden=true
 tale.show(entry)
 quiet(false);fx('resumeFinish',entry)
}
function reread(){
 if(mode!=='done')return
 dismissEnding()
 $('#game').classList.remove('cleared');$('#game').classList.add('entering')
 $('#overlay').hidden=true
 mode='entry';paused=false
 unlock(sound);openLeaf(entryTime)
}
function turnLeaf(){
 if(paused||mode!=='entry'||entry<entryTime)return
 if(entry<secondLeaf)openLeaf(secondLeaf)
 else victory()
}
function start(){
 if(!ready||!['home','failed','done'].includes(mode))return
 dismissEnding()
 recall()
 const retry=mode==='failed'
 if(!retry)recording=openingRecord()
 fall=null;entry=0;quiet(false)
 lastStall=null;runStats=runRecord();r=runner();t=0
 $('#game').classList.remove('cleared','failed','falling','entering')
 $('#home').hidden=true;$('#overlay').hidden=true;field.hidden=$('#hud').hidden=false
 mode=retry?'run':'opening'
 reset();unlock(sound);fx('battle',retry?openingLength:0);paint()
}
function pausePanel(){
 dialog('関ヶ原','一時停止',(mode==='opening'?'開戦　'+description(t)+'<br>':'')+score(),[
 ['再開',()=>{if(document.hidden)return
 reset();paused=false;$('#overlay').hidden=true;unlock(sound);if(mode==='entry')fx('resumeFinish',entry)
 else if(mode==='opening'||mode==='run')fx('battle',mode==='opening'?t:openingLength+r.time)
 if(mode==='entry'&&entry>=entryTime)tale.show(entry)
 paint()}],
 [sound?'消音':'音を出す',()=>{toggle();quiet();pausePanel()}],
 [hints?'攻撃範囲を隠す':'攻撃範囲を表示',()=>{hints=!hints;pausePanel()}],
 ['戦場図',()=>chart(pausePanel,r.d)],
 ...(lastStall?[['自動停止の記録',()=>dialog('関ヶ原','直近の自動停止',lastStall,[['戻る',pausePanel]])]]:[]),
 ...(mode!=='opening'?[['走行の記録',()=>dialog('関ヶ原','走行の記録',score()+runStats.report(),[['戻る',pausePanel]])]]:[]),
 ['開戦の記録',()=>dialog('関ヶ原','開戦の記録',recording.report(),[['戻る',pausePanel]])],['表題へ',home]])
}
function pause(){
 if(mode==='failed'||mode==='done'){quiet();return}
 if(paused||!['run','opening','fall','entry'].includes(mode))return
 paused=true;reset();previewNext();quiet()
 if(mode==='entry'){$('#tale').hidden=true;$('#gate').hidden=true}
 pausePanel()
}
function threat(){return sense(r)}
function finishFall(){
 mode='failed'
 $('#game').classList.remove('falling')
 $('#game').classList.add('failed')
 // A single retrospective tip, only after defeat. No advance cue or change to timing.
 const tip=['水色の軌道は前転でくぐる','黄色い縁はジャンプで越える','赤い範囲が出たら一度下がる'][response[r.hit.k]]
 const why=r.hit.rear?'赤い範囲の外で、後退が1秒に達しました。<br>':hints&&tip?'<b class="lesson">'+tip+'</b>':''
 dialog(r.hit.rear?'背後からの一撃':r.hit.wrong?'回避動作が違います':'回避失敗',r.hit.rear?'ゲームオーバー':names[r.hit.k],rankBrush(r.next)+score()+why,[['再挑戦',start],['表題へ',home]])
 fx('result',r.next)
}
function update(){
 if(mode==='opening'){
  cues(t+dt,t,fx)
  t+=dt
  if(t>=openingLength-1e-7){t=0;mode='run'}
  return
 }
 if(mode==='run'){
  const prior=r.cp
  step(r,battleEvent)
  if(!r.hit&&!r.entered&&r.cp>prior)signal()
  const near=threat()
  if(Math.floor((r.time-dt)*4)!==Math.floor(r.time*4)&&r.a!==1&&r.a!==0)fx('step')
  if(Math.floor((r.time-dt)*2)!==Math.floor(r.time*2))fx('field',{near})
  if(!near&&Math.floor((r.time-dt)*1.21)!==Math.floor(r.time*1.21))fx('melee',Math.sin(r.time*2.8)*.91)
  if(r.mounts.some(h=>Math.abs(h.x-r.x)<10)&&Math.floor((r.time-dt)*7)!==Math.floor(r.time*7))fx('hoof',Math.min(.9,Math.max(-.9,(r.mounts[0].x-r.x)/7)))
  if(r.hit){
   mode='fall'
   queue=[];held.clear();dismissMark()
   quiet(false)
   fall=defeat(r)
   $('#game').classList.add('falling')
   advanceDefeat(fall,0,fx)
  }else if(r.entered)enterCamp()
 }
 t+=dt
}
const bounty=$('#bounty'),chargeOrder=$('#charge')
let order=0
function battleCry(at){
 const next=orderAt(at)
 if(next===order)return
 bounty.hidden=next!==1
 chargeOrder.hidden=next!==2
 order=next
}
const hud=['#where','#distance','#meter i','#game','#controls','#evades'].map($)
let lastMetre=-1,lastCount=-1,lastGauge=-1
function label(node,text){
 if(node.textContent!==text)node.textContent=text
}
function paint(){
 if(mode==='home'||field.hidden||!stage||mode==='done'||(mode==='entry'&&entry>=entryTime))return
 if(mode==='entry')$('#gate').hidden=paused
 // At first launch the visible canvas already contains the formation at
 // time zero. Uncover that frame without queuing the same costly pass twice.
 if(!(backdropReady&&mode==='opening'&&t===0))stage.draw(t,fall?defeatView(r,fall):r.entered?entryView(r,entry):r,null,'play',mode==='opening',mode==='run'&&hints)
 backdropReady=false
 previewNext()
 const [where,distance,meter,game,controls,evades]=hud
 game.classList.toggle('opening',mode==='opening')
 if(controls.hidden!==(mode!=='run'))controls.hidden=mode!=='run'
 if(shoutUntil>=0){
  const remaining=shoutUntil-r.time
  if(mode!=='run'||remaining<=0||dangerRange(r)){passage.hidden=true;shoutUntil=-1}
  else if(remaining<.19)passage.style.opacity=String(remaining/.19)
 }
 if(markUntil>=0){
  const remaining=markUntil-r.time
  if(mode!=='run'||remaining<=0||dangerRange(r))dismissMark()
  else if(remaining<.17)milestone.style.opacity=String(remaining/.17)
 }
 const intro=mode==='opening'
 battleCry(intro?t:0)
 const metre=intro?-1:Math.floor(r.d),count=intro?-1:r.next
 if(intro||metre!==lastMetre){
  label(where,intro?'慶長五年　関ヶ原':zoneName(metre)+'　残り '+metres(edge-metre))
  label(distance,intro?description(t):'進行 '+metres(metre))
  lastMetre=metre
 }
 if(intro||count!==lastCount){label(evades,intro?'':'回避 '+count+' 回');lastCount=count}
 // One step is less than a CSS pixel even on a wide HUD.
 const gauge=Math.round((intro?t/openingLength:r.d/edge)*320)
 if(gauge!==lastGauge){meter.style.transform='scaleX('+gauge/320+')';lastGauge=gauge}
}
function handle(v){
 if(mode==='run'){
  if(v.type==='down'){let a=r.a;press(r,v.a,v.id);if(a!==r.a||r.early?.id===v.id)fx('move')}
  if(v.type==='up')release(r,v.id)
 }
}
function loop(now){
 requestAnimationFrame(loop)
 if(paused||!['run','opening','fall','entry'].includes(mode))return
 if(!last){last=now;return}let delta=Math.max(0,(now-last)/1000)
 if(mode==='opening')recording.sample(t,now-last)
 if(mode==='run')runStats.sample(r.d,now-last)
 // A purely visual clock. Never consume another gameplay tick after a hit.
 if(mode==='entry'){
  last=now;entry+=delta
  if(entry>=celebration)victory()
  else if(entry>=entryTime){$('#gate').hidden=true;tale.show(entry)}
  else paint()
  return
 }
 if(mode==='fall'){
  last=now
  if(advanceDefeat(fall,Math.min(delta,.1),fx))finishFall()
  paint();return
 }
 const entered=performance.now()
 // Simulation always consumes elapsed browser time. Stalls never trigger slow motion.
 if(delta>.100001){
  if(!low){low=true;resize()}
  if(mode!=='opening'){
   lastStall=stallNote(r.d,now-last,frameBegin,renderBegin,frameEnd,entered)
   pause();return
  }
  last=now;return
 }
 if(!low){slow=Math.max(0,slow+(delta>.0334?2:-.24));if(slow>8){low=true;resize()}}
 last=Math.max(last,now);acc+=delta
 while(acc+1e-10>=dt&&!paused&&['run','opening'].includes(mode)){
  const bound=last-(acc-dt)*1000
  let accepted=false
  while(queue.length&&queue[0].when<=bound){
   let v=queue.shift()
   if(v.type==='down'&&accepted)continue
   handle(v);if(v.type==='down')accepted=true
  }
  if(mode==='run'&&r.held!=null&&!held.has(r.held)&&!queue.some(v=>v.id===r.held))release(r,r.held)
  acc-=dt;update()
 }
 frameBegin=entered
 renderBegin=performance.now()
 paint()
 frameEnd=performance.now()
}
function input(type,id,a,x,y,when){
 if(paused||mode!=='run')return
 if(type==='down'){if(held.has(id))return;held.add(id)}
 else if(!held.has(id))return
 if(type==='up')held.delete(id)
 // Coarse WebKit timestamps can coincide. Keep each pointer's release behind its press.
 const prior=queue.findLast(v=>v.id===id)
 if(prior)when=Math.max(when,prior.when)
 queue.push({type,id,a,x,y,when})
 queue.sort((a,b)=>a.when-b.when||(a.type==='down'&&b.type==='down'?a.a-b.a:0))
}
for(let el of buttons){
 el.onpointerdown=e=>{
  if(paused||e.button!==0||mode!=='run')return
  e.preventDefault();el.setPointerCapture(e.pointerId)
  input('down',e.pointerId,+el.dataset.key,e.clientX,e.clientY,e.timeStamp)
 }
 el.onlostpointercapture=el.onpointercancel=e=>{if(held.has(e.pointerId))pause()}
}
// Capture at window level, including releases retargeted onto an icon or an overlay.
window.addEventListener('pointerup',e=>input('up',e.pointerId,-1,e.clientX,e.clientY,e.timeStamp),true)
window.addEventListener('touchend',e=>{
 if(e.touches.length||mode!=='run')return
 for(const id of held)if(typeof id==='number')input('up',id,-1,0,0,e.timeStamp)
},true)
window.onkeydown=window.onkeyup=e=>{
 if(e.code==='Escape')return pause()
 if(mode==='entry'&&!paused&&entry>=entryTime&&e.code==='Space'&&e.target?.tagName!=='BUTTON'){
  e.preventDefault();if(e.type==='keydown'&&!e.repeat)turnLeaf()
  return
 }
 let a=['ArrowRight','Space','ArrowLeft'].indexOf(e.code)
 if(a<0||paused||mode!=='run')return
 e.preventDefault();if(!e.repeat)input(e.type==='keydown'?'down':'up',e.code,a,0,0,e.timeStamp)
}
document.onvisibilitychange=()=>{if(document.hidden)pause()}
window.onblur=window.onpagehide=pause
window.onresize=()=>{if(mode!=='done'&&!(mode==='entry'&&entry>=entryTime)&&(w>h)!==(innerWidth>innerHeight))pause();resize();paint()}
$('#turnPage').onclick=turnLeaf
$('#talePause').onclick=pause
$('#endSound').onclick=()=>{if(mode==='done'){toggle();if(sound)fx('triumph')}}
$('#start').onclick=()=>start();$('#chart').onclick=()=>chart(home,0);$('#pause').onclick=pause
$('.sound').onclick=toggle;soundLabel()
$('#how').onclick=help
field.addEventListener('webglcontextlost',e=>{e.preventDefault();if(mode==='done'||mode==='entry'&&entry>=entryTime)return;pause();dialog('関ヶ原','描画を中断しました','復旧しない場合は再読込してください。',[['再読込',()=>location.reload()]])})
field.addEventListener('webglcontextrestored',()=>{resize();paint();if(paused)pausePanel()})
resize();home()
try{
 const audioReady=fx('prepare')
 const orderFont=document.fonts?.load('30px YujiOrder').catch(()=>{})
 for(let i of [2,4]){let img=new Image();img.src=i===2?'./assets/images/soil.webp':'./assets/images/battlefield.webp';imgs[i]=img}
 await Promise.all([imgs[2].decode(),imgs[4].decode()])
 // Queue the real shader and buffer variants under the title, then wait for
 // the GPU to finish. Two animation callbacks alone do not mean uploads finished.
 field.hidden=false
 stage=theater(field,imgs);low=stage.economy;resize()
 $('#start').textContent='出陣準備中'
 const line=runner()
 // Build the warning mesh, volley and arrow trails on an isolated runner.
 // Nothing from this instance can advance the game or trigger sound/input.
 const volley=runner()
 for(let i=0;i<2/dt&&!dangerRange(volley);i++)step(volley)
 const viewport=[w,h]
 async function prime(){
  stage.draw(volley.time,volley,null)
  // Both the moving ranks and the stationary bowmen have distinct passes.
  stage.draw(6.23,line,null,'play',true)
  stage.draw(4.67,line,null,'play',true)
  stage.draw(1.52,line,null,'play',true)
  await stage.prepared()
  stage.draw(0,line,null,'play',true)
  await stage.prepared()
 }
 await prime()
 if(!low&&stage.gpu){
  // Measure sustained draw cost after upload and compilation. Some WebKit
  // devices mask the adapter name. Avoid the first in-battle material swap.
  const elapsed=[]
  for(let i=0;i<3;i++){
   const begin=performance.now()
   stage.draw(0,line,null,'play',true)
   await stage.prepared()
   elapsed.push(performance.now()-begin)
  }
  if(elapsed.sort((a,b)=>a-b)[1]>40){
   low=true
   resize()
   await prime()
  }
 }
 if(stage.prepareRigs){
  stage.prepareRigs(line)
  await stage.prepared()
  stage.draw(0,line,null,'play',true)
  await stage.prepared()
 }
 if(low&&stage.gpu){
  // Software rasterizers can finish uploads before the first composited
  // frames settle. Exercise the actual low-cost path, bounded on slow phones.
  let consecutive=0
  for(let pass=0;pass<6&&consecutive<3;pass++){
   const before=performance.now()
   stage.draw(0,line,null,'play',true)
   await stage.prepared()
   consecutive=performance.now()-before<55?consecutive+1:0
  }
 }
 backdropReady=viewport[0]===w&&viewport[1]===h
 // Never keep a slow or offline connection on the title indefinitely.
 if(audioReady)await Promise.race([Promise.all([audioReady,orderFont]),new Promise(resolve=>setTimeout(resolve,750))])
 ready=true;$('#start').disabled=false;heading()
 requestAnimationFrame(loop)
}catch(err){console.error(err);dialog('関ヶ原','読込に失敗しました','WebGL 2 に対応したブラウザで開いてください。',[['再読込',()=>location.reload()]])}
