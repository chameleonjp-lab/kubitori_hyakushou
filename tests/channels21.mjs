// Repeated use may replace one-shot sources, never all the gain/pan nodes.
import assert from 'node:assert/strict'
import {fx,unlock,quiet} from '../src/audio/sound.mjs'
let gains=0,panners=0,sources=[]
class Node{
 connect(){}
 disconnect(){this.off=true}
}
class Audio{
 constructor(){this.sampleRate=32000;this.state='running'}
 async resume(){this.state='running'}
 async suspend(){this.state='suspended'}
 async decodeAudioData(){return {duration:21}}
 createBuffer(_,n){return {getChannelData(){return new Float32Array(n)}}}
 createGain(){gains++;return Object.assign(new Node(),{gain:{}})}
 createStereoPanner(){panners++;return Object.assign(new Node(),{pan:{}})}
 createBufferSource(){
  return Object.assign(new Node(),{playbackRate:{value:1},start(){sources.push(this)},stop(){this.stopped=true}})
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
assert.deepEqual(sources.map(a=>a.playbackRate.value),[1,1.125,1.3333,1.5,1.6875,2])
quiet()
console.log({gains,panners,plays:2000,tones:sources.length})
