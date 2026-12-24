// Repeated use may replace one-shot sources, never all the gain/pan nodes.
import assert from 'node:assert/strict'
import {fx,unlock,quiet} from '../src/audio/sound.mjs'
import {cues} from '../src/audio/selection.mjs'
let gains=0,panners=0,sources=[]
class Node{
 connect(){}
 disconnect(){this.off=true}
}
class Audio{
 constructor(){this.currentTime=0;this.sampleRate=32000;this.state='running'}
 async resume(){this.state='running'}
 async suspend(){this.state='suspended'}
 async decodeAudioData(){return {duration:21}}
 createBuffer(_,n){return {getChannelData(){return new Float32Array(n)}}}
 createGain(){gains++;return Object.assign(new Node(),{gain:{}})}
 createStereoPanner(){panners++;return Object.assign(new Node(),{pan:{}})}
 createBufferSource(){
  return Object.assign(new Node(),{playbackRate:{value:1},start(_,at,duration){this.range=[at,duration];sources.push(this)},stop(){this.stopped=true}})
 }
}
globalThis.OfflineAudioContext=Audio
globalThis.window={AudioContext:Audio}
globalThis.fetch=async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(0)})
await fx('prepare');unlock(true)
for(let trial=0;trial<500;trial++){
 for(let i=0;i<2;i++){fx('step');fx('melee',-.6)}
 assert.equal(sources.length,4)
 if(trial%2)quiet(false)
 else sources.forEach(a=>a.onended())
 assert(sources.every(a=>a.off&&!a.onended))
 sources=[]
}
assert.equal(gains,4);assert.equal(panners,2)
for(let n=10;n<=60;n+=10)fx('clear',{id:n-1},true)
assert.deepEqual(sources.map(a=>a.range),[10,20,30,40,50,60].map(n=>cues['clear'+n].slice(1)))
assert(sources.every(a=>a.playbackRate.value===1))
quiet()
console.log({gains,panners,plays:2000,tones:sources.length})
