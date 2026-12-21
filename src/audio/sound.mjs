import {fanfare,resultTier} from './fanfare.mjs'
import {celebration} from '../ui/ending.mjs'
import {cues} from './cues.mjs'
let lastCall,victoryTrack,battle,effects,preparation,music,transport
const intro=8.8,period=64
// Decode the local instruments off the render path. The offline decoder
// has no output, and the live audio device is created only on a gesture.
async function prepare(){
 const Offline=globalThis.OfflineAudioContext||globalThis.webkitOfflineAudioContext
 if(!Offline)return
 const decoder=new Offline(2,1,32000)
 async function read(name){
  const response=await fetch(new URL('../../assets/audio/'+name+'.mp3',import.meta.url))
  if(!response.ok)throw Error(name)
  const source=await response.arrayBuffer()
  const data=await decoder.decodeAudioData(source)
  // Some decoders return every MP3 frame without removing LAME delay.
  // Only shift the verified untrimmed length of these local 44.1 kHz masters.
  const full={battle:72.829388,effects:22.073469,victory:35.448163}
  if(Math.abs(data.duration-full[name])<2/data.sampleRate){
   const skip=Math.round(1105*data.sampleRate/44100)
   for(let i=0;i<data.numberOfChannels;i++){
    const channel=data.getChannelData(i)
    channel.copyWithin(0,skip).fill(0,channel.length-skip)
   }
  }
  return data
 }
 prebaked=[dodgeTone(decoder,false),dodgeTone(decoder,true)]
 await Promise.allSettled([
  read('effects').then(data=>{effects=data}),
  read('battle').then(data=>{battle=data;if(transport)accompany(transport.offset+ctx.currentTime-transport.since)}),
  read('victory').then(data=>{victoryTrack=data})
 ])
}
function accompany(offset){
 if(!enabled||!ctx||ctx.state==='closed')return
 transport={since:ctx.currentTime,offset}
 if(!battle||music)return
 const source=ctx.createBufferSource()
 source.buffer=battle
 source.loop=true;source.loopStart=intro;source.loopEnd=Math.min(battle.duration,intro+period)
 const gain=ctx.createGain()
 gain.gain.setValueAtTime(0,ctx.currentTime)
 gain.gain.linearRampToValueAtTime(.5,ctx.currentTime+.045)
 source.connect(gain);gain.connect(ctx.destination)
 const at=offset<intro?offset:intro+(offset-intro)%(source.loopEnd-intro)
 source.start(0,at)
 music={source,gain}
}
function stopMusic(){
 transport=null
 if(!music)return
 music.source.stop();music.source.disconnect();music.gain.disconnect()
 music=null
}
// Decode once during the run. Never start playback from a fetch callback.
async function prepareVictory(device){
 if(!device.decodeAudioData)return
 try{
  const response=await fetch(new URL('../../assets/audio/victory.mp3',import.meta.url))
  if(!response.ok)return
  const audio=await device.decodeAudioData(await response.arrayBuffer())
  if(device===ctx)victoryTrack=audio
 }catch{} // Offline: use the separate major-key call below.
}
let fallbackCall
function victorySound(offset=0){
 if(!enabled||!ctx||ctx.state==='closed')return
 // Starting on a resuming context lets iOS queue the offset until it is live.
 // The story and the fanfare never bleed across a page turn. Limit
 // duration in audio time even if a frame is late or the tab is hidden.
 if(victoryTrack){
  if(offset>=celebration)sample(victoryTrack,celebration,.88)
  else sample(victoryTrack,offset,.79,celebration-offset)
  return
 }
 if(offset>=celebration)offset=0
 if(offset>=5.1)return
 if(fallbackCall){sample(fallbackCall,offset);return}
 const sr=ctx.sampleRate,track=ctx.createBuffer(1,Math.ceil(sr*5.1),sr)
 const out=track.getChannelData(0)
 for(const [at,freq,length] of [[0,294,.46],[.45,440,.64],[1.2,587,.48],[1.8,659,.56],[2.4,880,1.8],[2.4,587,1.9],[2.4,370,2],[2.4,147,2.35]]){
  for(let i=0;i<sr*length;i++){
   const t=i/sr,p=Math.PI*2*freq*t
   const amp=.14*Math.min(1,t/.025)*(1-t/length)
   out[Math.round(at*sr)+i]+=amp*(Math.sin(p)+.31*Math.sin(2*p)+.12*Math.sin(3*p))
  }
 }
 fallbackCall=track;sample(track,offset)
}
let ctx,buf,success,prebaked,active=new Set(),enabled=true
const voiceLimit=18
// Only AudioBufferSourceNode is single-use. Lease gain/pan strips for
// simultaneous instrument voices. Reclaim them on both end and interruption.
const idle=[[],[]]
function strip(withPan){
 const pool=idle[Number(withPan)]
 if(pool.length)return pool.pop()
 const gain=ctx.createGain()
 const pan=withPan?ctx.createStereoPanner():null
 pan?.connect(gain);gain.connect(ctx.destination)
 return {gain,pan,pool}
}
function track(a,release){
 active.add(a)
 a.onended=()=>{
  if(!active.delete(a))return
  a.onended=null;a.disconnect();release?.()
 }
}
export function quiet(suspend=true){
 stopMusic()
 for(const a of active){try{a.stop()}catch{} a.onended?.()}
 active.clear();if(suspend)ctx?.suspend().catch(()=>{})
}
export function unlock(on){
 enabled=on
 if(!on)return quiet()
 try{
  if(!ctx||ctx.state==='closed'){
   idle[0].length=idle[1].length=0
   ctx=new (window.AudioContext||window.webkitAudioContext)()
   buf=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate)
   lastCall=null;if(!victoryTrack&&!preparation)prepareVictory(ctx)
   success=prebaked||[dodgeTone(ctx,false),dodgeTone(ctx,true)]
   let v=buf.getChannelData(0)
   for(let i=0;i<v.length;i++)v[i]=Math.random()*2-1
  }
  ctx.resume().catch(()=>{})
 }catch{}
}
function play(hz,end,d,v,noisy=false,pan=0){
 if(!enabled||ctx?.state!=='running'||active.size>=voiceLimit-1)return
 const now=ctx.currentTime,g=ctx.createGain(),a=noisy?ctx.createBufferSource():ctx.createOscillator()
 let filter=a
 if(noisy){a.buffer=buf;filter=ctx.createBiquadFilter();filter.type='bandpass';filter.Q.value=.86;a.connect(filter)}
 filter.frequency.setValueAtTime(hz,now);filter.frequency.exponentialRampToValueAtTime(end,now+d)
 g.gain.setValueAtTime(.0001,now);g.gain.exponentialRampToValueAtTime(v,now+.009);g.gain.exponentialRampToValueAtTime(.0001,now+d)
 filter.connect(g)
 if(pan&&ctx.createStereoPanner){let p=ctx.createStereoPanner();p.pan.value=pan;g.connect(p);p.connect(ctx.destination)}
 else g.connect(ctx.destination)
 track(a,()=>g.disconnect());a.start();a.stop(now+d)
}
// Two struck notes: a short wooden knock with a softer, higher resonance.
// Bake both phrases once per AudioContext. Their timing is in the sample
// data; pausing cancels the entire phrase, including the third note.
function dodgeTone(context,accent){
 const sr=context.sampleRate,length=accent?.37:.236
 const buffer=context.createBuffer(1,Math.ceil(sr*length),sr)
 const samples=buffer.getChannelData(0),tau=2*Math.PI
 function strike(when,hz,level,decay){
  const offset=Math.round(sr*when)
  for(let i=offset;i<samples.length;i++){
   const t=(i-offset)/sr
   const phase=tau*hz*(t+.00016*(1-Math.exp(-t/.007)))
   const tap=.40*Math.sin(2.79*phase+.08)*Math.exp(-t/.011)
            +.18*Math.sin(4.08*phase)*Math.exp(-t/.005)
   // Hard bachi attack, plucked koto harmonics and a brief bridge buzz.
   const ring=Math.sin(phase)+.26*Math.sin(2.014*phase)*Math.exp(-t/.046)
     +.17*Math.sin(3.004*phase)*Math.exp(-t/.034)+.11*Math.sin(4.03*phase)*Math.exp(-t/.009)
   const rise=1-Math.exp(-t/.00135)
   samples[i]+=level*rise*(tap+Math.exp(-t/decay)*ring)
  }
 }
 strike(0,587.33,.128,.036)
 strike(.056,880,.103,.042)
 if(accent)strike(.138,1174.66,.089,.057)
 const fade=Math.round(.024*sr)
 for(let i=0;i<fade;i++)samples[samples.length-1-i]*=.5-.5*Math.cos(Math.PI*i/fade)
 return buffer
}
function successSound(accent,rate){
 if(!enabled||ctx?.state!=='running'||!success||active.size>=voiceLimit)return
 // The last voice is reserved for feedback, even during a volley.
 sample(success[accent?1:0],0,1,undefined,rate)
}
function sample(buffer,offset=0,level=1,duration,rate=1){
 const a=ctx.createBufferSource()
 a.buffer=buffer
 if(rate!==1)a.playbackRate.value=rate
 let gain
 if(level!==1&&ctx.createGain){
  gain=ctx.createGain();gain.gain.value=level;a.connect(gain);gain.connect(ctx.destination)
 }else a.connect(ctx.destination)
 track(a,()=>gain?.disconnect())
 if(duration==null)a.start(0,offset)
 else a.start(0,offset,duration)
}
// Named phrases share one decoded buffer. Offset and duration select a
// single instrument gesture; the silences between them guard MP3 tails.
let stepNumber=0
function instrument(name,pan=0,level=1){
 if(!enabled||!ctx||ctx.state==='closed'||active.size>=voiceLimit-1)return
 const span=cues[name]
 if(!span)return
 if(!effects){
  if(name==='conch')horn()
  else if(name==='salvo'||name==='boom')play(137,49,.54,.28)
  else if(name==='whistle'||name==='volley')play(1860,645,.37,.11,true,pan)
  else if(name!=='field')play(356,189,.104,.085*level,false,pan)
  return
 }
 const a=ctx.createBufferSource(),channel=strip(!!(pan&&ctx.createStereoPanner))
 a.buffer=effects;channel.gain.gain.value=level
 if(channel.pan)channel.pan.pan.value=Math.max(-1,Math.min(1,pan))
 a.connect(channel.pan||channel.gain)
 if(name==='step'||name==='hoof'||name==='charge'){
  a.playbackRate.value=[.97,1.026,1,.944,1.043][stepNumber++%5]
 }
 track(a,()=>channel.pool.push(channel))
 a.start(0,span[0],span[1])
}
export function fx(name,e,accent=false){
 switch(name){
 case 'prepare':
  return preparation??=prepare().catch(()=>{preparation=null})
 case 'battle':stepNumber=0;accompany(e||0);break
 case 'finish':stopMusic();victorySound();break
 case 'resumeFinish':victorySound(e);break
 case 'triumph':victorySound(celebration);break
 case 'signal':
  if(e===4||e===7)instrument('conch',0,.46)
  else instrument(e%2?'march':'charge',e%2?-.3:.3,.49)
  break
 case 'clear':
  // Ascending pentatonic answers punctuate each ten dodges. Use the
  // existing decoded strings and a single voice, even on the sixtieth.
  successSound(accent,accent&&(e.id+1)%10===0?[1,1.125,1.3333,1.5,1.6875,2][(e.id+1)/10-1]:1)
  break
 case 'field':instrument(name,0,e?.near?.2:.73);break
 case 'warn':{
  const kind=e.k===2?'warnGun':e.k===7?'warnHorse':[5,6,11,13].includes(e.k)?'warnShot':
   [1,3,4,10,12].includes(e.k)?'warnBlade':null
  if(kind)instrument(kind,.57*(e.side||0))
  break
 }
 case 'result':{
  if(!enabled||ctx?.state!=='running')break
  const tier=resultTier(e)
  if(lastCall?.tier!==tier)lastCall={tier,buffer:fanfare(ctx,tier)}
  sample(lastCall.buffer)
  break
 }
 default:{
  const side=typeof e==='number'?e:e?.side||0
  instrument(name,side*.62)
 }
 }
}
// A breath-driven shell trumpet. Slur between the two resonances of one bore.
function horn(){
 if(!enabled||ctx?.state!=='running')return
 const sr=ctx.sampleRate,d=2.26,b=ctx.createBuffer(1,Math.ceil(sr*d),sr),v=b.getChannelData(0)
 let phase=0,noise=0,lp=0,prev=0
 const ease=x=>Math.min(1,Math.max(0,x))
 for(let i=0;i<v.length;i++){
  const t=i/sr
  const air=ease(t/.12)*ease((1.86-t)/.24)*(.94+.042*Math.sin(t*21)+.018*Math.cos(37*t))
  const f=173.8+6.7*ease(t/.21)+89.4*ease((t-.545)/.076)-13*ease((t-1.51)/.37)
  noise=.95*noise+.05*(Math.random()*2-1)
  phase+=Math.PI*2*(f+1.16*Math.sin(t*26)+noise*4)/sr
  const wave=Math.sin(phase)+.49*Math.sin(2*phase+.6)+.42*Math.sin(3*phase+1)+.19*Math.sin(4*phase+1.45)+.1*Math.sin(6*phase)
  const raw=Math.tanh(wave*air*1.49)+air*(noise-prev)*1.18
  prev=noise;lp+=.32*(raw-lp)
  let echo=0
  for(let k of [.13,.217,.36])if(i>=sr*k)echo+=v[i-Math.floor(sr*k)]*.142
  v[i]=(.222*lp+echo)*ease((d-t)/.26)
 }
 const a=ctx.createBufferSource();a.buffer=b;a.connect(ctx.destination)
 track(a);a.start()
}
