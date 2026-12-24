// Check the selected recorded phrases using a minimal audio device double.
import assert from 'node:assert/strict'
import {brush,praise} from '../src/ui/brush.mjs'
import {total} from '../src/core/front.mjs'
import {glyphs} from '../src/ui/praise-glyphs.mjs'
import {fx,unlock,quiet} from '../src/audio/sound.mjs'
import {cues} from '../src/audio/selection.mjs'
const calls=[]
let device
class TestAudio {
 constructor(){device=this;this.state='suspended';this.sampleRate=48000;this.currentTime=0}
 async resume(){this.state='running'}
 async suspend(){this.state='suspended'}
 async decodeAudioData(name){return {name,duration:60}}
 createGain(){return {gain:{},connect(){}}}
 createBufferSource(){
  return {connect(){},start(_,at,duration){this.range=[at,duration];calls.push(this)},stop(){this.stopped=true},disconnect(){this.disconnected=true}}
 }
}
globalThis.OfflineAudioContext=TestAudio
globalThis.window={AudioContext:TestAudio}
globalThis.fetch=async url=>({ok:true,arrayBuffer:async()=>url.pathname.split('/').at(-1)})
await fx('prepare')
const dodge=(accent,n=accent?5:1)=>fx('clear',{id:n-1},accent)
dodge(false);unlock(false);dodge(true);assert.equal(calls.length,0)
unlock(true)
for(let i=1;i<=264;i++){
 const previous=calls.length,n=(i-1)%66+1
 dodge(n%5===0,n)
 assert.equal(calls.length,previous+1)
 const a=calls.at(-1)
 assert.equal(a.buffer.name,'honours.mp3')
 assert.deepEqual(a.range,cues['clear'+(n%10===0?n:n%5===0?5:1)].slice(1))
 assert.equal(a.buffer,calls[0].buffer)
 a.onended()
}
dodge(true);unlock(false);assert(calls.at(-1).stopped&&calls.at(-1).disconnected)
dodge(false);assert.equal(calls.length,265)
unlock(true);dodge(false);quiet();dodge(true)
assert.equal(calls.length,266)
unlock(true);device.state='interrupted';dodge(true);assert.equal(calls.length,266)
unlock(true);dodge(true);assert.equal(calls.length,267)
quiet();assert(calls.at(-1).stopped)
const labels=new Set(),art=new Set()
for(let i=0;i<=total;i++){
 const svg=brush(i),words=praise(i)
 if(!i||i%5){
  assert.equal(words,'')
  assert.equal(svg,'')
  continue
 }
 assert(words.length>=2&&words.length<=5)
 assert(!/[0-9０-９回]/.test(words))
 assert(svg.includes(`<title>${words}</title>`))
 assert(!/undefined|NaN|<script|href=|<text/.test(svg))
 assert(svg.includes('class="seal"')&&svg.includes('class="lettering"'))
 for(const c of words)assert(svg.includes(`d="${glyphs[c][1]}"`),c)
 labels.add(words)
 art.add(svg.replace(/<title>.*?<\/title>/,''))
}
assert.equal(labels.size,Math.floor(total/5))
assert.equal(art.size,13)
for(const [n,expected] of [[5,'見事'],[10,'天晴れ'],[30,'百戦錬磨'],[50,'無双'],[65,'天下一']])
 assert.equal(praise(n),expected)
for(const n of [-5,2.5,265,NaN])assert.equal(brush(n),'')
console.log({labels:labels.size,tones:8,mute:true,pause:true,contextRecovery:true})
