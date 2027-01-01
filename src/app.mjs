import {newSeed} from './core/sortie.mjs'
import {sortieText} from './i18n/sortie.mjs?v=field4'
import {checkpoint,checkpointKey,randomKey,halfway} from './core/checkpoint.mjs?v=field3'
import {campText} from './i18n/checkpoint.mjs'
import {setupStarts} from './core/starts.mjs'
import {response,controlColors,laneAt,sector,plan} from './core/front.mjs'
import {description,openingLength,orderAt} from './render/opening.mjs?v=field6'
import {fx,quiet,unlock,pauseAudio,resumeAudio,endBattle} from './audio/sound.mjs?v=field3'
import {defeat,advanceDefeat,defeatView} from './core/defeat.mjs?v=field3'
import {lang,japanese,setupLanguage,moves,rank,count as evadesText,numbers} from './i18n/index.mjs'
import {intent,prepareShare,shareResult,clearShare,resultTheme} from './ui/share.mjs?v=field5'
import {brush,rankBrush,clearBrush} from './ui/brush.mjs'
import {chronicle,record,secondLeaf,celebration} from './ui/ending.mjs?v=field3'
import {entryTime,entryView} from './core/entry.mjs?v=field3'
import {edge,dt,runner,press,release,step,dangerRange,threat as sense} from './core/sim.mjs?v=field3'
import {openingRecord,runRecord,stallNote} from './core/frames.mjs?v=field6'
import {theater} from './render/paint.mjs?v=field6'
const countStart=setupStarts(window),camp=checkpoint(),randomCamp=checkpoint(undefined,true)
const $=s=>document.querySelector(s), field=$('#field'),imgs=[]
let playedMoves=0
let recording,runStats,fall,stage,backdropReady=false,lastStall=null
let frameBegin=null,renderBegin,frameEnd
let mode='home',paused=false,r,t=0,acc=0,last=0,queue=[],held=new Set(),w,h,low=false
const metres=n=>numbers.format(Math.floor(Math.max(0,Math.min(edge,n))))+' m'
const tale=chronicle($('#tale'),$('#lines'),$('#turnPage'))
// Contacts are cleared in order. A single frontier per route is sufficient.
// Keep it separate from the current score and never skip an encounter.
const routeKey='sekigahara/learned-1000-v1'
// Shuffling changes the meaning of a position. Remember evaded attack
// kinds independently, without advancing the fixed route's frontier.
const typesKey='sekigahara/learned-random-kinds-v1',allKinds=(1<<response.length)-1
let knownKinds=0,previewKinds=0
function readKinds(){
 const n=Number(load(typesKey))
 return Number.isInteger(n)&&n>=0&&n<=allKinds?n:0
}
function learnKind(k){
 if(knownKinds&(1<<k))return
 knownKinds|=readKinds()|(1<<k)
 save(typesKey,String(knownKinds))
}
const clearKey='sekigahara/cleared-1000-v1',nextKey='sekigahara/preview',guideKey='sekigahara/guides'
const words=()=>sortieText(lang.locale)
function load(key){try{return localStorage.getItem(key)}catch{return null}}
function save(key,value){try{localStorage.setItem(key,value)}catch{}}
let learned=0
let showNext=load(nextKey)!=='off',hints=load(guideKey)!=='off'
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
const actionCodes=['ArrowUp','Space','ArrowDown']
const keyLabels=['↑','Space','↓']
const preview=$('#nextGuide'),square=$('#nextGuide i'),symbol=$('#nextGuide use')
let previous=-1
function previewNext(){
 const next=mode==='run'&&showNext&&!paused?r.course[r.next]:null
 const index=next&&(r.shuffleSeed?previewKinds&(1<<next.k):r.next<learned)?r.next:-1
 if(previous===index)return
 previous=index;preview.hidden=index===-1
 if(preview.hidden)return
 const action=response[next.k]
 square.dataset.shortcut=keyLabels[action]
 square.style.backgroundColor='#'+controlColors[action].toString(16).padStart(6,'0')
 symbol.setAttribute('href','#'+['roll','jump','back'][action])
 preview.setAttribute('aria-label',lang.next+' '+moves()[action])
}
const soundKey='sekigahara/sound'
let sound=load(soundKey)!=='off',ready=false,loadFailed=false,slow=0,entry=0,deploying=false
let pressure=0,limited=false,interruptedTap=null,drawnGuides=null
function soundLabel(){
 for(const node of [$('.sound'),$('#endSound')]){
  node.innerHTML='<svg><use href="#'+(sound?'audio':'mute')+'"/></svg>'
  node.setAttribute('aria-label',sound?lang.mute:lang.unmute)
 }
}
function toggle(){sound=!sound;save(soundKey,sound?'on':'off')
 unlock(sound);soundLabel()
}
function refreshCamp(){
 const normal=camp.available(),random=randomCamp.available()
 for(const button of document.querySelectorAll('#continue,#options .continue')){
  const homeButton=button.id==='continue'
  const available=homeButton?normal||random:r?.shuffleSeed?random:normal
  button.hidden=!available
  button.disabled=!ready||!available
  const black=homeButton?random&&!normal:r?.shuffleSeed
  button.textContent=campText(lang.locale).resume+(black?' · '+words().random:'')
 }
}
const preparation=$('#preparation'),progress=$('#musterGauge')
function heading(){
 preparation.hidden=ready||loadFailed
 preparation.querySelector('label').textContent=japanese()?'出陣の支度中…':lang.loading+'…'
 $('.sorties').hidden=!ready
 refreshCamp()
 for(const [id,name] of [['#start',words().normal],['#random',words().random]]){
  const button=$(id)
  button.disabled=!ready
  button.textContent=lang.start
  const tag=document.createElement('small')
  tag.textContent=name
  button.append(tag)
 }
}
function help(){
 const tips=[lang.rollTip,lang.jumpTip,lang.stepTip]
 dialog(lang.era,lang.how,`<p>${lang.goal}</p>
  <p>${moves().map((name,i)=>`<b>${name}</b> · ${tips[i]}`).join('<br>')}</p>
  <p>${lang.learned}</p><p>${words().help}</p><p>${lang.risk}</p>
  <p>← ${lang.step}　${lang.keyboard} · ${lang.jump}　→ ${lang.roll}</p>`,[[lang.back,home]])
}
const originalOrder=$('#bounty').innerHTML
function translate(){
 heading();soundLabel()
 $('#menu .era span').textContent=lang.era
 $('.premise').replaceChildren(lang.pitch,document.createElement('br'),lang.pitch2)
 $('#how span').textContent=lang.how
 $('#settings span').textContent=words().settings
 $('#share').textContent=lang.share
 $('#share').href=intent()
 $('#more span').textContent=lang.more
 $('#more').href='https://chameleonjp.com/chameleonjp_lab/?lang='+lang.locale
 for(const el of buttons)el.lastChild.textContent=moves()[el.dataset.key]
 $('#nextGuide span').textContent=lang.next
 for(const id of ['#pause','#talePause'])$(id).setAttribute('aria-label',lang.pause)
 $('#tale').setAttribute('aria-label',lang.legend)
 $('.legendHead').textContent=lang.legend
 if(japanese())bounty.innerHTML=originalOrder
 else bounty.textContent=lang.bounty
 chargeOrder.textContent=lang.charge
}
const buttons=[...document.querySelectorAll('[data-key]')]
for(const el of buttons){
 el.dataset.shortcut=keyLabels[el.dataset.key]
 el.setAttribute('aria-keyshortcuts',actionCodes[el.dataset.key])
 el.style.backgroundColor='#'+controlColors[+el.dataset.key].toString(16).padStart(6,'0')
}
function resize(){
 drawnGuides=null
 backdropReady=false
 const rect=$('#game').getBoundingClientRect()
 w=rect.width;h=rect.height
 stage?.resize(w,h,low,limited)
 $('#hud').classList.toggle('separate',limited)
}
let menuSource=null
let removeFooter
function dialog(era,title,desc,options){
 removeFooter?.()
 if(mode==='home'&&!$('#home').inert){
  menuSource=document.activeElement
  $('#home').inert=true
 }
 $('#options').classList.remove('settings')
 $('article').scrollTop=0;$('#overlay').hidden=false;$('#eyebrow').textContent=era;$('h2').textContent=title;$('#desc').innerHTML=desc
 $('#options').replaceChildren()
 for(let [label,fn] of options){
  let el=document.createElement('button');el.textContent=label
  if(!$('#options').children.length)el.className='brush'
  if(fn===continueRun)el.className='continue'
  let armed=false;el.onpointerdown=()=>armed=true;el.onpointercancel=()=>armed=false;el.onclick=e=>{if(armed||e.detail===0)fn();armed=false};$('#options').append(el)
 }
}
const milestone=$('#milestone'),passage=$('#passage')
// Keep each original SVG intact, including its gradient, seal and animation.
// Only one is connected at a time so the shared gradient ID stays unique.
const ink=new Map()
// Keep the animated strokes on their own layer over the WebGL field.
milestone.style.transform='translateZ(0)'
function showMark(n,prepare=false){
 milestone.dataset.tier=String(Math.floor(n/20))
 if(prepare||japanese())milestone.replaceChildren(ink.get(n))
 else milestone.textContent=lang.praise[n/5-1]
 milestone.hidden=false
 milestone.style.opacity='1'
}
// Paint the first counters and sector banner while the opening is being
// uploaded. A font load alone does not warm up their first WebKit layout.
// Include the SVG controls so the first combat frame isn't also their
// first paint. The sample is inert and never accepts input.
async function withLabels(prime){
 const sample=document.createElement('div'),status=$('#status')
 const targets=[status,passage,milestone,$('#controls')]
 const template=document.createElement('template')
 for(let n=5;n<=plan.length;n+=5){
  template.innerHTML=brush(n)
  ink.set(n,template.content.firstElementChild)
 }
 const slots=targets.map(el=>[el,el.nextSibling])
 sample.setAttribute('aria-hidden','true')
 sample.inert=true
 sample.className='prepareLabels'
 $('#where').textContent=lang.zones[0]+' · '+lang.left+' '+metres(edge)
 $('#distance').textContent=lang.distance+' '+metres(0)
 $('#evades').textContent=lang.dodges+' '+evadesText(0)
 passage.innerHTML='<small>'+sector+' m</small><strong>'+lang.shouts[0]+'</strong>'
 passage.hidden=false
 showMark(5,true)
 sample.append(...targets)
 $('#game').append(sample)
 try{
  await prime()
  // Allow the full entrance and the first translucent frame to paint.
  // Animating only the middle of the stroke skips WebKit's first stamp
  // composite. The preparation surface is inert, no game time is advanced.
  const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve))
  const animated=!matchMedia('(prefers-reduced-motion: reduce)').matches
  for(const n of [5,10,30]){
   showMark(n,true)
   await frame()
   const at=performance.now()
   if(animated){
    do{await frame()}while(performance.now()-at<295)
   }
   milestone.style.opacity='.65'
   await frame();await frame()
  }
 }finally{
  milestone.hidden=passage.hidden=true
  milestone.replaceChildren()
  delete milestone.dataset.tier
  passage.replaceChildren()
  for(const [el,sibling] of slots.reverse())$('#hud').insertBefore(el,sibling)
  sample.remove()
 }
}
// Announce a first crossing only. The simulation's sector never decreases,
// so neither a retreat nor a resume can replay the signal.
let shoutUntil=-1
function signal(saved){
 const n=r.cp/sector
 if(!lang.shouts[n-1])return
 fx('signal',n)
 if(dangerRange(r)||markUntil>r.time)return
 passage.dataset.stage=String(n)
 const caption=saved?' · '+campText(lang.locale).saved:''
 // Named troop warnings belong to the fixed route. A shuffled wave can
 // open with a completely different weapon at these three landmarks.
 const call=r.shuffleSeed&&(n===2||n===3||n===5)?lang.zones[n]:lang.shouts[n-1]
 passage.innerHTML='<small>'+r.cp+' m'+caption+'</small><strong>'+call+'</strong>'
 passage.hidden=false
 passage.style.opacity='1'
 shoutUntil=r.time+1.18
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
 if(r.shuffleSeed)learnKind(e.k)
 else remember(r.next)
 const fifth=r.next>0&&r.next%5===0
 fx(name,e,fifth)
 if(!fifth)return
 passage.hidden=true;shoutUntil=-1
 showMark(r.next)
 markUntil=r.time+.93
}
function reset(){frameBegin=null;dismissMark();queue=[];held.clear();if(r){r.held=null;r.q=null;if(r.early)r.early.id=null}acc=0;last=0}
function dismissEnding(){
 removeFooter?.()
 delete $('#game').dataset.resultTheme
 clearShare();tale.reset();$('#gate').hidden=true;$('#goldDust').replaceChildren()
}
function graphicsLost(){return stage?.gpu?.getContext().isContextLost()}
function home(){
 $('#home').inert=false
 dismissEnding()
 recording=null;runStats=null;lastStall=null;interruptedTap=null
 $('#game').classList.remove('opening','cleared','failed','falling','entering');fall=null;entry=0;mode='home';paused=false;reset();r=null;quiet();heading();$('#overlay').hidden=true;$('#home').hidden=false;field.hidden=$('#hud').hidden=true
 backdropReady=false
 menuSource?.focus({preventScroll:true});menuSource=null
 if(graphicsLost())loadingError()
}
function score(){
 return `<div class="score"><div>${lang.distance}<strong>${metres(r.d)}</strong></div><div>${lang.dodges}<strong>${evadesText(r.next)}</strong></div></div>`
}
function enterCamp(){
 if(!r.entered||r.d<edge||mode!=='run')return
 // Freeze the score at the threshold. Only the presentation clock moves.
 resultGuides=hints
 save(clearKey,'yes')
 activeCamp().clear()
 mode='entry';entry=0;queue=[];held.clear();dismissMark()
 $('#game').classList.add('entering')
 $('#gate').innerHTML=japanese()?clearBrush():lang.gate;$('#gate').hidden=false
 document.fonts?.load('24px YujiEnding').catch(()=>{})
 quiet(false);fx('finish')
}
function campNote(){
 const notes=[r.shuffleSeed&&words().random,r.resumed&&campText(lang.locale).note].filter(Boolean)
 return notes.length?'<div class="campNote">'+notes.join(' · ')+'</div>':''
}
// Keep the ranges at the moment of impact or entry, even if settings
// change during the fall animation, the chronicle or a replay.
let resultGuides=true
function prepareResult(won){
 const theme=resultTheme(r,resultGuides)
 if(theme)$('#game').dataset.resultTheme=theme
 else delete $('#game').dataset.resultTheme
 prepareShare(r,metres(r.d),won,theme)
}
// Reserve space with the score, but load the optional placement independently.
function resultFooter(){
 if(location.origin!=='https://chameleonjp.com')return
 const phone=navigator.userAgentData?.mobile||/iPhone|iPod|Android.*Mobile|Windows Phone/i.test(navigator.userAgent)
  ||(matchMedia('(pointer: coarse)').matches&&Math.min(screen.width,screen.height)<600)
 const layout=$('#resultLayout'),slot=document.createElement('aside')
 slot.id='resultFooter'
 slot.dataset.device=phone?'phone':'pc'
 slot.textContent=japanese()?'広告':'AD'
 layout.append(slot)
 layout.scrollTop=0
 let dispose
 // Leave flexible space on a failed request so the controls don't jump
 // under a finger. On short screens the empty space shrinks to zero.
 const unavailable=()=>{
  if(!slot.isConnected)return
  dispose?.()
  dispose=null
  slot.replaceChildren()
 }
 removeFooter=()=>{
  dispose?.()
  slot.remove()
  removeFooter=null
 }
 import('./ui/result-footer.mjs?v=record1').then(({mount})=>{
  if(slot.isConnected)dispose=mount(slot,unavailable)
 }).catch(unavailable)
}
function victory(){
 mode='done'
 $('#game').classList.remove('entering')
 $('#game').classList.add('cleared')
 dismissEnding()
 prepareResult(true)
 dialog(lang.gate,lang.win,record(r,metres)+campNote(),[[lang.again,start],[lang.send,shareResult],[lang.story,reread],[lang.home,home]])
 resultFooter()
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
function activeCamp(){return r?.shuffleSeed?randomCamp:camp}
function resumeCamp(slot){
 const saved=slot.resume()
 if(!saved)return home()
 start(saved)
}
function continueRun(){
 if(mode!=='home')return resumeCamp(activeCamp())
 if(!randomCamp.available())return resumeCamp(camp)
 if(!camp.available())return resumeCamp(randomCamp)
 dialog(lang.era,campText(lang.locale).resume,'',[
  [words().normal,()=>resumeCamp(camp)],[words().random,()=>resumeCamp(randomCamp)],[lang.back,home]])
}
async function start(saved=null,random=!!r?.shuffleSeed){
 if(deploying||!ready||!['home','failed','done'].includes(mode))return
 // A result can outlive its WebGL context. Do not count an invisible run.
 if(graphicsLost())return loadingError()
 const relocation=stage.relocate(saved?.d??0)
 if(relocation){
  const game=$('#game')
  deploying=game.inert=true
  // Unlock in the tap task, even if the terrain needs more than one frame.
  unlock(sound)
  try{await relocation}
  catch(error){console.error(error);loadingError();return}
  finally{deploying=game.inert=false}
  if(loadFailed||graphicsLost())return loadingError()
  if(document.hidden)return home()
 }
 $('#home').inert=false;menuSource=null
 dismissEnding()
 recall()
 const retry=mode==='failed'||saved!==null
 if(!retry||!recording)recording=openingRecord()
 fall=null;entry=0;quiet(false)
 lastStall=null;interruptedTap=null;runStats=runRecord();playedMoves=0
 r=saved??runner(random?{shuffleSeed:newSeed()}:{})
 if(r.shuffleSeed){
  // Freeze eligibility for this attempt. A new dodge helps from the next one.
  knownKinds|=readKinds()
  previewKinds=knownKinds
  for(let i=0;i<learned;i++)previewKinds|=1<<plan[i].k
 }
 t=r.time
 lastMetre=lastCount=lastGauge=-1;previous=-1;preview.hidden=true
 $('#game').classList.remove('cleared','failed','falling','entering')
 $('#home').hidden=true;$('#overlay').hidden=true;field.hidden=$('#hud').hidden=false
 mode=retry?'run':'opening'
 countStart()
 reset();unlock(sound);fx('battle',retry?openingLength+r.time:0,r.next);paint()
}
function guideOptions(redraw){
 const options=[[hints?lang.hide:lang.show,()=>{
  hints=!hints
  save(guideKey,hints?'on':'off')
  redraw()
 }]]
 options.push([showNext?words().hideNext:words().showNext,()=>{
  showNext=!showNext;save(nextKey,showNext?'on':'off');redraw()
 }])
 return options
}
function settings(){
 const index=[...document.querySelectorAll('#options.settings button')].indexOf(document.activeElement)
 dialog(lang.era,words().settings,'<p>'+lang.learned+'</p>',[
  ...guideOptions(settings),[sound?lang.mute:lang.unmute,()=>{toggle();settings()}],[lang.back,home]])
 const panel=$('#options')
 panel.className='settings'
 panel.firstElementChild.className=''
 panel.lastElementChild.className='brush'
 ;[hints,showNext,sound].forEach((on,i)=>panel.children[i].classList.toggle('on',on))
 panel.children[Math.max(0,index)].focus({preventScroll:true})
}
function pausePanel(){
 dialog(lang.era,lang.pause,(mode==='opening'?description(t)+'<br>':'')+score(),[
 [lang.resume,()=>{if(document.hidden||graphicsLost())return
 // The pause sheet covers a still-visible field. Reusing that same frame
 // avoids a second full render before a single simulation tick has passed.
 // Never reuse after a resize, changed guides or a pending input.
 const sameField=mode==='run'&&!interruptedTap&&drawnGuides===hints
 reset()
 // Only a real key or tap queued before a safety stop can be replayed.
 // Treat it as released so an interrupted backstep can never stick.
 if(interruptedTap&&mode==='run'){
  const {a,id}=interruptedTap
  press(r,a,id);release(r,id)
 }
 interruptedTap=null
 paused=false;$('#overlay').hidden=true;unlock(sound);if(mode==='entry')fx('resumeFinish',entry)
 else if(mode==='opening'||mode==='run')fx('battle',mode==='opening'?t:openingLength+r.time,r.next)
 resumeAudio()
 if(mode==='entry'&&entry>=entryTime)tale.show(entry)
 if(sameField)previewNext()
 else paint()}],
 [sound?lang.mute:lang.unmute,()=>{toggle();quiet();pausePanel()}],
 ...guideOptions(pausePanel),
 ...(lastStall?[[lang.stall,()=>dialog(lang.era,lang.stall,lastStall,[[lang.back,pausePanel]])]]:[]),
 ...(mode!=='opening'?[[lang.runStats,()=>dialog(lang.era,lang.runStats,score()+runStats.report(),[[lang.back,pausePanel]])]]:[]),
 [lang.openingStats,()=>dialog(lang.era,lang.openingStats,recording.report(),[[lang.back,pausePanel]])],[lang.home,home]])
}
function pause(){
 if(mode==='failed'||mode==='done'){quiet();return}
 if(paused||!['run','opening','fall','entry'].includes(mode))return
 paused=true;reset();previewNext();pauseAudio()
 if(mode==='entry'){$('#tale').hidden=true;$('#gate').hidden=true}
 pausePanel()
}
function threat(){return sense(r)}
function fallSound(name,side){
 fx(name,side,fall.sword&&!fall.rear)
}
function finishFall(){
 mode='failed'
 $('#game').classList.remove('falling')
 $('#game').classList.add('failed')
 // A single retrospective tip, only after defeat. No advance cue or change to timing.
 const tip=[lang.rollTip,lang.jumpTip,lang.stepTip][response[r.hit.k]]
 const why=r.hit.rear?lang.rearNote:resultGuides&&tip?'<b class="lesson">'+tip+'</b>':''
 const title=japanese()?rankBrush(r.next):'<strong class="rank">'+rank(r.next)+'</strong>'
 prepareResult(false)
 dialog(r.hit.rear?lang.rear:r.hit.wrong?lang.wrong:lang.fail,r.hit.rear?lang.lost:lang.attacks[r.hit.k],title+score()+campNote()+why,
  [[lang.retry,start],[campText(lang.locale).resume,continueRun],[lang.send,shareResult],[lang.home,home]])
 refreshCamp()
 resultFooter()
 fx('result',r.next)
}
function update(present){
 if(mode==='opening'){
  t+=dt
  if(t>=openingLength-1e-7){
   // Present the interactive start at 0 m before arming its clock,
   // exactly like a restart from camp. No physics tick from the intro
   // and no time spent painting the first controls can consume a cue.
   t=0;mode='run';acc=0;last=0
  }
  return
 }
 if(mode==='run'){
  const prior=r.cp
  step(r,battleEvent,present)
  // Follow the actual pose change, including early and buffered inputs.
  const moves=r.performances[0]+r.performances[1]+r.performances[2]
  if(moves!==playedMoves){
   playedMoves=moves
   if(r.a>=0&&!r.hit)fx('move',r.a)
  }
  if(!r.hit&&!r.entered&&r.cp>prior){
   const saved=r.cp===halfway&&activeCamp().save(r)
   signal(saved)
  }
  const near=threat()
  if(Math.floor((r.time-dt)*4)!==Math.floor(r.time*4)&&r.a!==1&&r.a!==0)fx('step')
  if(r.time>=6.32&&Math.floor((r.time-dt)*2)!==Math.floor(r.time*2))fx('field',{near})
  if(r.time>=6.32&&!near&&Math.floor((r.time-dt)*1.21)!==Math.floor(r.time*1.21))fx('melee',Math.sin(r.time*2.8)*.91)
  if(r.mounts.some(h=>Math.abs(h.x-r.x)<10)&&Math.floor((r.time-dt)*7)!==Math.floor(r.time*7))fx('hoof',Math.min(.9,Math.max(-.9,(r.mounts[0].x-r.x)/7)))
  if(r.hit){
   resultGuides=hints
   mode='fall'
   queue=[];held.clear();dismissMark()
   endBattle(r.hit,r.focus)
   fall=defeat(r)
   $('#game').classList.add('falling')
   advanceDefeat(fall,0,fallSound)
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
 if(deploying||mode==='home'||field.hidden||!stage||mode==='done'||(mode==='entry'&&entry>=entryTime))return
 if(mode==='entry')$('#gate').hidden=paused
 // At first launch the visible canvas already contains the formation at
 // time zero. Uncover that frame without queuing the same costly pass twice.
 const poseFraction=mode==='run'&&!paused?Math.min(dt,Math.max(0,acc)):0
 if(!(backdropReady&&mode==='opening'&&t===0))stage.draw(t,fall?defeatView(r,fall):r.entered?entryView(r,entry):r,null,'play',mode==='opening',mode==='run'&&hints,poseFraction)
 backdropReady=false
 drawnGuides=mode==='run'?hints:null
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
  label(where,intro?lang.era:lang.zones[laneAt(metre)]+' · '+lang.left+' '+metres(edge-metre))
  label(distance,intro?description(t):lang.distance+' '+metres(metre))
  lastMetre=metre
 }
 if(intro||count!==lastCount){label(evades,intro?'':lang.dodges+' '+evadesText(count));lastCount=count}
 // One step is less than a CSS pixel even on a wide HUD.
 const gauge=Math.round((intro?t/openingLength:r.d/edge)*320)
 if(gauge!==lastGauge){meter.style.transform='scaleX('+gauge/320+')';lastGauge=gauge}
}
function handle(v){
 if(mode==='run'){
  if(v.type==='down')press(r,v.a,v.id)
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
  if(advanceDefeat(fall,Math.min(delta,.1),fallSound))finishFall()
  paint();return
 }
 const entered=performance.now()
 // Simulation always consumes elapsed browser time. Stalls never trigger slow motion.
 // Adapt only to sustained pressure. Keep all attackers, collision ticks,
 // input times and the native-resolution HUD at every level.
 if(low&&!limited){
  pressure=Math.max(0,pressure+(delta>.036?1:-.5))
  if(pressure>=10){limited=true;resize()}
 }
 if(delta>.100001){
  if(!low){low=true;resize()}
  if(mode!=='opening'){
   lastStall=stallNote(r.d,now-last,frameBegin,renderBegin,frameEnd,entered)
   // reset() cancels pointer captures. A frame stall can arrive between
   // the input event and the next physics tick. Preserve the first choice
   // during a visible threat, including an incorrect choice.
   if(dangerRange(r)&&r.a===-1&&!r.early)interruptedTap=queue.find(v=>v.type==='down')??null
   pause();return
  }
  // The opening has no player input. Keep it in sync with its audio
  // even on a device that cannot submit a single frame within 100ms.
  // Never carry time from a late opening frame into live combat.
  delta=Math.min(delta,Math.max(0,openingLength-t-acc))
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
  acc-=dt;update(acc+1e-10<dt)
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
 if(deploying)return
 if(e.code==='Escape'){
  if(e.type!=='keydown'||e.repeat)return
  if(mode==='home'&&$('#home').inert&&!loadFailed)return home()
  return pause()
 }
 if(mode==='entry'&&!paused&&entry>=entryTime&&e.code==='Space'&&e.target?.tagName!=='BUTTON'){
  e.preventDefault();if(e.type==='keydown'&&!e.repeat)turnLeaf()
  return
 }
 const a=actionCodes.indexOf(e.code)
 if(a<0||paused||mode!=='run')return
 e.preventDefault();if(!e.repeat)input(e.type==='keydown'?'down':'up',e.code,a,0,0,e.timeStamp)
}
document.onvisibilitychange=()=>{if(document.hidden)pause()}
window.onblur=window.onpagehide=pause
window.onresize=()=>{if(mode!=='done'&&!(mode==='entry'&&entry>=entryTime)&&(w>h)!==(innerWidth>innerHeight))pause();resize();paint()}
$('#turnPage').onclick=turnLeaf
$('#talePause').onclick=pause
$('#endSound').onclick=()=>{if(mode==='done'){toggle();if(sound)fx('triumph')}}
$('#continue').onclick=continueRun
window.addEventListener('pageshow',refreshCamp)
window.addEventListener('storage',e=>{
 if(e.key===checkpointKey||e.key===randomKey||e.key===null)refreshCamp()
})
$('#settings').onclick=settings
$('#random').onclick=()=>start(null,true)
$('#start').onclick=()=>start(null,false);$('#pause').onclick=pause
$('.sound').onclick=toggle;setupLanguage(translate)
$('#how').onclick=help
function loadingError(){
 delete $('#game').dataset.resultTheme
 loadFailed=true;ready=false;heading()
 dialog(lang.era,lang.retryLoad,lang.error,[[lang.retryLoad,()=>location.reload()]])
}
field.addEventListener('webglcontextlost',e=>{
 drawnGuides=null
 e.preventDefault()
 if(mode==='done'||mode==='entry'&&entry>=entryTime)return
 pause()
 if(mode==='home')loadingError()
 else dialog(lang.era,lang.retryLoad,lang.error,[[lang.retryLoad,()=>location.reload()]])
})
// Let the renderer rebuild its state before touching the restored context.
field.addEventListener('webglcontextrestored',()=>requestAnimationFrame(()=>{
 if(!ready||loadFailed||graphicsLost())return
 resize()
 if(paused){paint();pausePanel()}
}))
resize();home()
try{
 // Count completed setup steps, never advance on elapsed time alone.
 progress.value=1
 const audioReady=sound?fx('prepare'):null
 const orderFont=document.fonts?.load('30px YujiOrder').catch(()=>{})
 for(let i of [2,4]){let img=new Image();img.src=i===2?'./assets/images/soil.webp':'./assets/images/battlefield.webp';imgs[i]=img}
 await Promise.all([imgs[2].decode(),imgs[4].decode()])
 progress.value=2
 // Let the decoded artwork and gauge paint before building the 3D scene.
 const tick=()=>new Promise(resolve=>requestAnimationFrame(resolve))
 await tick();await tick()
 // Queue the real shader and buffer variants under the title, then wait for
 // the GPU to finish. Two animation callbacks alone do not mean uploads finished.
 field.hidden=false
 stage=theater(field,imgs);low=stage.economy;resize()
 progress.value=3
 await tick()
 const line=runner()
 // Build the warning mesh, volley and arrow trails on an isolated runner.
 // Nothing from this instance can advance the game or trigger sound/input.
 const volley=runner()
 for(let i=0;i<2/dt&&!volley.focus?.released;i++)step(volley)
 progress.value=4
 await tick()
 const viewport=[w,h]
 async function prime(){
  stage.draw(0,line,null)
  stage.draw(volley.time,volley,null)
  // Both the moving ranks and the stationary bowmen have distinct passes.
  stage.draw(6.23,line,null,'play',true)
  stage.draw(4.67,line,null,'play',true)
  stage.draw(1.52,line,null,'play',true)
  await stage.prepared()
  stage.draw(0,line,null,'play',true)
  await stage.prepared()
 }
 await withLabels(prime)
 progress.value=5
 if(!low&&stage.gpu){
  // Measure sustained draw cost after upload and compilation. Some WebKit
  // devices mask the adapter name. Avoid the first in-battle material swap.
  // The GPU fence is sampled once per animation frame, so its elapsed
  // time can move by one frame on identical hardware. Also measure the
  // synchronous part: if it alone exceeds a 60 Hz frame on two draws,
  // select the prewarmed lightweight path before enabling input.
  const elapsed=[],submit=[]
  for(let i=0;i<3;i++){
   const begin=performance.now()
   stage.draw(0,line,null,'play',true)
   submit.push(performance.now()-begin)
   await stage.prepared()
   elapsed.push(performance.now()-begin)
  }
  if(elapsed.sort((a,b)=>a-b)[1]>40||submit.sort((a,b)=>a-b)[1]>1000/60){
   low=true
   resize()
   await prime()
  }
 }
 progress.value=6
 if(stage.prepareRigs){
  // A runtime downshift must not compile a second family of programs in
  // the middle of an attack. Prepare both sets before enabling input.
  if(!low){
   low=true
   resize()
   stage.draw(volley.time,volley,null)
   stage.draw(4.67,line,null,'play',true)
   stage.prepareRigs(line)
   await stage.prepared()
   low=false
   resize()
  }
  stage.prepareRigs(line)
  await stage.prepared()
  // A saved start skips the opening. Prime its terrain, material uploads
  // and actors without stepping the saved game, playing sound or scoring.
  for(const saved of [camp.resume(),randomCamp.resume()])if(saved){
   await stage.relocate(saved.d)
   stage.draw(saved.time,saved,null)
   await stage.prepared()
  }
  await stage.relocate(0)
  stage.draw(0,line,null,'play',true)
  await stage.prepared()
 }
 progress.value=7
 if(low&&stage.gpu){
  // Software rasterizers can finish uploads before the first composited
  // frames settle. Exercise the actual low-cost path, bounded on slow phones.
  let consecutive=0,overBudget=0
  for(let pass=0;pass<6&&consecutive<3;pass++){
   const before=performance.now()
   stage.draw(0,line,null,'play',true)
   await stage.prepared()
   const cost=performance.now()-before
   if(cost>55)overBudget++
   consecutive=cost<55?consecutive+1:0
  }
  if(overBudget>=4){
   limited=true
   resize()
   stage.draw(0,line,null,'play',true)
   await stage.prepared()
  }
 }
 backdropReady=viewport[0]===w&&viewport[1]===h
 // Never keep a slow or offline connection on the title indefinitely.
 if(audioReady)await Promise.race([Promise.all([audioReady,orderFont]),new Promise(resolve=>setTimeout(resolve,750))])
 if(loadFailed||graphicsLost())throw Error('WebGL unavailable')
 progress.value=progress.max
 await tick()
 if(loadFailed)throw Error('Preparation interrupted')
 ready=true;heading()
 requestAnimationFrame(loop)
}catch(err){console.error(err);loadingError()}
