// Simulate late MP3 decoding, pauses before a scheduled flight and restarts.
import assert from 'node:assert/strict'
import {cues} from '../src/audio/selection.mjs'
import {fx,quiet,unlock,pauseAudio,resumeAudio,endBattle} from '../src/audio/sound.mjs'

const flush=()=>new Promise(r=>setImmediate(r))
const started=[],blocked=new Map(),reads=new Map()
class Node{
 connect(){}
 disconnect(){this.off=true}
}
class Device{
 state='running'
 currentTime=0
 async resume(){this.state='running'}
 async suspend(){this.state='suspended'}
 async decodeAudioData(name){return {name,duration:name==='battle'?72.8:40}}
 createStereoPanner(){return Object.assign(new Node(),{pan:{}})}
 createGain(){return Object.assign(new Node(),{gain:{setValueAtTime(){},linearRampToValueAtTime(){}}})}
 createBufferSource(){
  return Object.assign(new Node(),{
   start(when,offset,length){started.push({source:this,name:this.buffer.name,when,offset,length})},
   stop(){this.stopped=true}
  })
 }
}
let audio
globalThis.OfflineAudioContext=Device
globalThis.window={AudioContext:class extends Device{constructor(){super();audio=this}}}
globalThis.fetch=async url=>{
 const name=url.pathname.split('/').pop().split('.')[0]
 reads.set(name,(reads.get(name)||0)+1)
 if(blocked.has(name))await blocked.get(name)
 return {ok:true,arrayBuffer:async()=>name}
}
const block=name=>{
 let release
 blocked.set(name,new Promise(r=>release=r))
 return ()=>{blocked.delete(name);release()}
}
const bank=block('clash'),prepared=fx('prepare')
unlock(true)
fx('warn',{side:1,k:6,flight:.75})
fx('launch',{side:1,k:6,flight:.75})
quiet()
bank()
await prepared;await flush()
assert.equal(started.length,0)
assert.equal(reads.get('clash'),1)
unlock(true)
fx('warn',{side:1,k:13,flight:.75})
assert.equal(started.length,1)
assert.equal(started[0].offset,cues.warnShot[1])
audio.currentTime=.20
fx('launch',{side:1,k:13,flight:.75})
assert.equal(started.length,2)
audio.currentTime=.32
pauseAudio()
assert(started.every(x=>x.source.stopped&&x.source.off))
unlock(true);resumeAudio()
assert.equal(started.length,4)
assert.equal(started[2].offset,cues.warnShot[1]+.32)
assert(Math.abs(started[3].when-.47)<.00001)
assert.equal(started[3].offset,cues.attack13[1])
resumeAudio()
assert.equal(started.length,4)
pauseAudio();quiet(false);unlock(true);resumeAudio()
assert.equal(started.length,4)
for(const k of [1,2,3,4,5,6,7,10,11,12,13]){
 const before=started.length,e={k,side:1,flight:.75}
 fx('warn',e)
 assert(!started.slice(before).some(v=>v.offset===cues['attack'+k][1]))
 const ready=started.length
 fx('launch',e)
 assert.equal(started.length,ready+1)
 assert.equal(started.at(-1).offset,cues['attack'+k][1])
 quiet(false)
}
// Same-frame cannon hits, normal volleys and early arrow collisions.
for(const [k,danger] of [[2,true],[6,true],[6,false],[13,false]]){
 const focus={id:8,k,danger,side:1}
 fx('step')
 const foot=started.at(-1).source,before=started.length
 if(danger)fx(k===2?'boom':'hail',focus)
 endBattle({id:8,k},focus)
 assert(foot.stopped)
 assert.equal(started.length,before+1)
 const impact=started.at(-1)
 assert.equal(impact.offset,cues[k===2?'shellHit':'hail'][1])
 assert(!impact.source.stopped)
 quiet(false)
 assert(impact.source.stopped)
}
const missed=started.length
endBattle({id:9,k:6,wrong:true},{id:9,k:6,side:1})
endBattle({id:9,rear:true},{id:9,k:6,side:1})
assert.equal(started.length,missed)
const delayed=block('rank5-c')
fx('clear',{id:24},true)
fx('result',25)
quiet(false)
fx('battle',96.8,30)
await flush()
const count=started.length
delayed();await flush()
assert.equal(started.length,count)
assert.equal(started.at(-1).name,'battle')
assert(Math.abs(started.at(-1).offset-32.8)<1e-6)
assert.equal(reads.get('rank6-b'),1)
quiet(false)
for(let i=0;i<14;i++){
 fx('result',i*5);await flush()
 assert.equal(started.at(-1).name,'rank'+i+(i===5?'-c':'-b'))
 quiet(false)
}
fx('resumeFinish',12);await flush()
assert.equal(started.at(-1).name,'finish-b')
assert.equal(started.at(-1).offset,12)
assert.equal(started.at(-1).length,12)
quiet(false);fx('triumph');await flush()
assert.equal(started.at(-1).name,'triumph-b')
unlock(false)
assert(started.every(x=>x.source.stopped&&x.source.off))
const muted=started.length
fx('triumph');fx('move',0);fx('clear',{id:39},true);fx('signal',4)
assert.equal(started.length,muted)
