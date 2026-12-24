import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {cues,untrimmed} from '../src/audio/selection.mjs'
const {choices,files}=JSON.parse(readFileSync('tools/sound-selection.json'))
assert.equal(Object.keys(choices).length,73)
for(const [kind,count] of Object.entries({a:1,b:54,c:12,db:3,dc:3})){
 assert.equal(Object.values(choices).filter(v=>v===kind).length,count)
}
for(const n of ['opening','attack2','flag5'])assert.equal(choices[n],'dc')
for(const n of ['salvo','boom','warnGun'])assert.equal(choices[n],'db')
assert.equal(choices.rank5,'c')
for(const [name,digest] of Object.entries(files)){
 assert.equal(createHash('sha256').update(readFileSync('assets/audio/'+name)).digest('hex'),digest,name)
}
for(const bank of Object.keys(untrimmed)){
 let last=-1
 assert(files[bank+'.mp3'])
 for(const [name,at,duration] of Object.values(cues)){
  if(name!==bank)continue
  assert(at-last>.088&&duration>.10)
  last=at+duration
 }
 assert(last>0&&last<untrimmed[bank])
}
for(let k=0;k<14;k++){
 assert(cues['attack'+k])
 assert(files['rank'+k+'-'+choices['rank'+k]+'.mp3'])
}
for(let n=1;n<=7;n++)assert(cues['flag'+n])
assert(files['triumph-b.mp3']&&files['finish-b.mp3'])
