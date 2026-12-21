// Check the real synthesized samples using a minimal audio device double.
import assert from 'node:assert/strict'
import {brush,praise} from '../src/ui/brush.mjs'
import {total} from '../src/core/front.mjs'
import {glyphs} from '../src/ui/praise-glyphs.mjs'
import {fx,unlock,quiet} from '../src/audio/sound.mjs'
const calls=[],buffers=[]
let device
class TestAudio {
 constructor(){device=this;this.state='suspended';this.sampleRate=48000}
 async resume(){this.state='running'}
 async suspend(){this.state='suspended'}
 createBuffer(count,n,rate){
  assert.equal(count,1);assert.equal(rate,this.sampleRate)
  const a=new Float32Array(n);buffers.push(a)
  return {getChannelData:()=>a}
 }
 createBufferSource(){
  return {connect(){},start(){calls.push(this)},stop(){this.stopped=true},disconnect(){this.disconnected=true}}
 }
}
globalThis.window={AudioContext:TestAudio}
const dodge=accent=>fx('clear',{k:0},accent)
dodge(false);unlock(false);dodge(true);assert.equal(calls.length,0)
unlock(true)
for(let i=1;i<=264;i++){
 const previous=calls.length
 dodge(i%5===0)
 assert.equal(calls.length,previous+1)
 const a=calls.at(-1)
 assert.equal(a.buffer.getChannelData(0),buffers[i%5===0?2:1])
 a.onended()
}
assert.equal(buffers.length,3)
const normal=buffers[1],fifth=buffers[2]
for(const [i,samples] of [normal,fifth].entries()){
 assert(samples.every(Number.isFinite))
 assert(Math.abs(samples[0])+Math.abs(samples.at(-1))<1e-7)
 assert.equal(samples.length,Math.ceil(48000*(i?.37:.236)))
 let peak=0
 for(const v of samples)peak=Math.max(peak,Math.abs(v))
 assert(peak>.1&&peak<.2)
 for(const when of i?[0,.056,.138]:[0,.056]){
  const start=Math.round(when*48000)
  assert(Math.max(...samples.slice(start,start+720))>.055)
 }
}
assert.deepEqual(normal.slice(0,6400),fifth.slice(0,6400))
dodge(true);unlock(false);assert(calls.at(-1).stopped&&calls.at(-1).disconnected)
dodge(false);assert.equal(calls.length,265)
unlock(true);dodge(false);quiet();dodge(true)
assert.equal(calls.length,266)
assert.equal(buffers.length,3)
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
console.log({labels:labels.size,tones:2,mute:true,pause:true,contextRecovery:true})
