import {volley} from '../core/front.mjs'
import {resultTier} from './fanfare.mjs'
import {celebration} from '../ui/ending.mjs'
import {cues,untrimmed} from './selection.mjs'

const intro=8.8,period=64,voiceLimit=18
const buffers=new Map(),pending=new Map(),active=new Map(),idle=[[],[]]
let ctx,decoder,enabled=true,silent=false,music,epoch=0,rankKey,stepNumber=0,hoofNumber=0
const rankName=n=>'rank'+resultTier(n)+(resultTier(n)===5?'-c':'-b')

// Decode each score ahead of its five-dodge bracket. Only one bracket
// stays resident, including across repeated retries or a 500 m restart.
function load(name){
 if(buffers.has(name))return Promise.resolve(buffers.get(name))
 if(pending.has(name))return pending.get(name)
 if(!decoder)return Promise.resolve(null)
 const task=read(name).then(data=>{
  if(!name.startsWith('rank')||name===rankKey)buffers.set(name,data)
  return data
 }).catch(()=>null).finally(()=>pending.delete(name))
 pending.set(name,task)
 return task
}
async function read(name){
 const res=await fetch(new URL('../../assets/audio/'+name+'.mp3',import.meta.url))
 if(!res.ok)throw Error(name)
 const data=await decoder.decodeAudioData(await res.arrayBuffer())
 // A few WebKit builds expose the encoder lead-in. Only compensate for
 // the complete untrimmed frame count, never for gapless decoder output.
 const full=name==='battle'?72.829388:untrimmed[name]
 if(Math.abs(data.duration-full)<2/data.sampleRate){
  const skip=Math.round(1105*data.sampleRate/44100)
  for(let i=0;i<data.numberOfChannels;i++){
   const x=data.getChannelData(i)
   x.copyWithin(0,skip).fill(0,x.length-skip)
  }
 }
 return data
}
function prepare(){
 const Offline=globalThis.OfflineAudioContext||globalThis.webkitOfflineAudioContext
 try{decoder??=Offline?new Offline(2,1,32000):ctx}catch{decoder=ctx}
 if(!decoder)return
 return Promise.all(['advance','clash','battle','honours'].map(load))
}
function anticipate(n){
 const key=rankName(n)
 if(key!==rankKey){
  buffers.delete(rankKey)
  rankKey=key
 }
 if(!buffers.has(key))load(key)
 if(n>=60){load('finish-b');load('triumph-b')}
}
function track(a,release,state){
 active.set(a,state)
 a.onended=()=>{
  if(!active.delete(a))return
  a.onended=null
  a.disconnect()
  release()
 }
}
function strip(withPan){
 const pool=idle[Number(withPan)]
 if(pool.length)return pool.pop()
 const gain=ctx.createGain(),pan=withPan?ctx.createStereoPanner():null
 pan?.connect(gain);gain.connect(ctx.destination)
 return {gain,pan,pool}
}
function play(buffer,at,duration,level,pan=0,delay=0,priority=false,cue=null){
 if(!buffer||duration<=0||active.size>=voiceLimit-(priority?0:1))return
 const a=ctx.createBufferSource(),channel=strip(!!(pan&&ctx.createStereoPanner))
 a.buffer=buffer
 channel.gain.gain.value=level
 if(channel.pan)channel.pan.pan.value=Math.max(-1,Math.min(1,pan))
 a.connect(channel.pan||channel.gain)
 const when=ctx.currentTime+delay
 track(a,()=>channel.pool.push(channel),cue?{cue,buffer,when,at,duration,level,pan,priority}:null)
 a.start(when,at,duration)
}
function clip(name,level,pan=0,offset=0,delay=0,priority=false){
 const [bank,start,duration]=cues[name]
 const resumable=name==='opening'||name==='scene'?null:name
 const data=buffers.get(bank)
 if(data)return play(data,start+offset,duration-offset,level,pan,delay,priority,resumable)
 // If the bank is still decoding, join only the remaining portion. Never
 // replay a stale impact on top of a later attack or the result screen.
 if(pending.has(bank))whenReady(bank,offset-delay,(data,age)=>{
  play(data,start+Math.max(0,age),duration-Math.max(0,age),level,pan,Math.max(0,-age),priority,resumable)
 })
}
// A late download may only join the still-current scene. Skip elapsed
// audio, including when a saved run resumes partway through the BGM.
function whenReady(name,offset,fn){
 const data=buffers.get(name)
 if(data)return fn(data,offset)
 const token=epoch,started=ctx.currentTime
 load(name).then(data=>{
  if(data&&enabled&&epoch===token&&ctx.state!=='closed')fn(data,offset+ctx.currentTime-started)
 })
}
function accompany(buffer,offset){
 if(music)return
 const source=ctx.createBufferSource(),gain=ctx.createGain()
 source.buffer=buffer;source.loop=true
 source.loopStart=intro;source.loopEnd=Math.min(buffer.duration,intro+period)
 gain.gain.setValueAtTime(0,ctx.currentTime)
 gain.gain.linearRampToValueAtTime(.44,ctx.currentTime+.045)
 source.connect(gain);gain.connect(ctx.destination)
 source.start(0,offset<intro?offset:intro+(offset-intro)%(source.loopEnd-intro))
 music={source,gain}
}
function score(name,offset,level){
 whenReady(name,offset,(buffer,at)=>{
  const end=name==='finish-b'?Math.min(celebration,buffer.duration):buffer.duration
  play(buffer,at,end-at,level,0,0,true)
 })
}
// A scheduled arrow flight can still be in the future when paused.
// Preserve its remaining delay. Music and scene beds are sought separately
// by the simulation clock, and a retry or return home discards this list.
let frozen=[]
export function pauseAudio(){
 const paused=[]
 if(ctx&&enabled){
  const now=ctx.currentTime
  for(const state of active.values()){
   if(!state)continue
   const age=now-state.when
   if(age<state.duration)paused.push({...state,age})
  }
 }
 quiet()
 frozen=paused
}
export function resumeAudio(){
 const paused=frozen
 frozen=[]
 if(!ctx||!enabled||silent||ctx.state==='closed')return
 for(const {cue,buffer,age,at,duration,level,pan,priority} of paused){
  const skip=Math.max(0,age)
  play(buffer,at+skip,duration-skip,level,pan,Math.max(0,-age),priority,cue)
 }
}
// The shot can land on the very tick that ends the run. Keep that
// impact alive through the fall, without replaying it. An outer arrow
// may reach the player before the centre of the volley lands.
export function endBattle(hit,focus){
 const direct=!hit.rear&&!hit.wrong&&focus?.id===hit.id
 const impact=direct?(hit.k===2?'shellHit':volley(hit.k)?'hail':null):null
 quiet(false,impact)
 if(impact&&(!focus.danger||pending.has('clash')))fx(impact==='hail'?'hail':'boom',focus)
}
export function quiet(suspend=true,keep=null){
 frozen=[]
 epoch++
 silent=suspend
 if(music){
  try{music.source.stop()}catch{}
  music.source.disconnect();music.gain.disconnect()
  music=null
 }
 for(const [a,state] of active){
  if(keep&&state?.cue===keep)continue
  try{a.stop()}catch{}
  a.onended?.()
 }
 if(suspend)ctx?.suspend().catch(()=>{})
}
export function unlock(on){
 enabled=on;silent=!on
 if(!on)return quiet()
 try{
  if(!ctx||ctx.state==='closed'){
   if(ctx){
    quiet(false)
    if(decoder===ctx)decoder=null
   }
   idle[0].length=idle[1].length=0
   ctx=new (window.AudioContext||window.webkitAudioContext)()
  }
  ctx.resume().catch(()=>{})
  prepare()
 }catch{}
}
const originalSide=[1,1,1,-1,1,1,1,-1,-1,1,-1,1,1,1]
function attack(e){
 const pan=.54*e.side,k=e.k
 // Cue the warning once. Direct shots already contain their bowstring.
 // Volley impacts and incoming shells are separate simulation events.
 if(k===6||k===13){
  clip('warnShot',.74,pan)
  const delay=Math.max(0,e.flight-(k===6?1.04:.48))
  clip('attack'+k,k===6?.40:.42,pan*.38,0,delay)
  return
 }
 if(k===2)clip('warnGun',.31,pan)
 else if(k===7)clip('warnHorse',.33,pan)
 else if([1,3,4,10,12].includes(k))clip('warnBlade',.33,pan)
 // The audition clips are stereo; compensate for the original flank.
 clip('attack'+k,k===2?.52:k===7?.49:.66,e.side===originalSide[k]?0:.85*e.side)
}
export function fx(name,e,extra=false){
 if(name==='prepare')return prepare()
 if(silent||!enabled||!ctx||ctx.state==='closed'||ctx.state==='interrupted')return
 switch(name){
 case 'battle':
  stepNumber=hoofNumber=0
  anticipate(extra||0)
  whenReady('battle',e,accompany)
  if(e<intro)whenReady('advance',e,(_,at)=>clip('opening',.86,0,at))
  if(e<intro+cues.scene[2])whenReady('advance',e,(_,at)=>clip('scene',.32,0,Math.max(0,at-intro),Math.max(0,intro-at)))
  break
 case 'finish':score('finish-b',0,.94);break
 case 'resumeFinish':score('finish-b',e,.94);break
 case 'triumph':score('triumph-b',0,1.12);break
 case 'result':score(rankName(e),0,.91);break
 case 'signal':clip('flag'+e,.64);break
 case 'clear':{
  const n=e.id+1
  if(n%5===0){
   anticipate(n)
   if(!buffers.has('honours')||!buffers.has('advance')||!buffers.has('clash'))prepare()
  }
  clip('clear'+(n>0&&n<=60&&n%10===0?n:extra?5:1),extra?.76:.56,0,0,0,true)
  break
 }
 case 'move':clip(['move','jump','back'][e],.60);break
 case 'step':clip('step'+stepNumber++%5,.21);break
 case 'hoof':clip('hoof'+hoofNumber++%5,.34,.64*e);break
 case 'field':clip(e.near?'fieldNear':'field',.16);break
 case 'melee':clip('melee',.23,.62*e);break
 case 'warn':attack(e);break
 case 'boom':clip('shellHit',.67,e.side===1?0:-.85);break
 case 'whistle':clip(name,.56,.56*e.side);break
 case 'hail':clip(name,.80,.56*e.side);break
 case 'cut':clip('bladeImpact',.63,e>0?.84:0);clip('cut',.37,.55*e);break
 case 'ground':
  if(extra)clip('bladeFall',.54)
  clip('ground',extra?.32:.70)
  break
 case 'thrust':case 'rearRush':case 'rearHit':clip(name,.75,(e||0)*.52);break
 }
}
