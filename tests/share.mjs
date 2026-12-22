import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {languages} from '../src/i18n/catalog.mjs'
import {lang,rank,setLocale} from '../src/i18n/index.mjs'
import {spawnSync} from 'node:child_process'
import {cards,cardKey} from '../src/ui/score-link.mjs'
import {shareLabels} from '../src/i18n/share.mjs'
import {gameURL,intent,message,shareURL} from '../src/ui/share.mjs'
import {record,formatTime} from '../src/ui/ending.mjs'
import {description} from '../src/render/opening.mjs'
import {total} from '../src/core/front.mjs'
import {resultTitle} from '../src/ui/brush.mjs'

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8')
assert.equal(gameURL,'https://chameleonjp.com/kubitori_hyakushou/')
for(const tag of ['og:image','twitter:image']){
 assert(html.includes(tag+'" content="'+gameURL+'assets/images/share.jpg"'))
}
assert(html.includes('rel="canonical" href="'+gameURL+'"'))
assert(html.includes('summary_large_image'))
assert(!html.includes('戦場図'))
assert.match(html, /id="share"[^>]*>Xにシェア<\/a>/)
assert.equal(languages.find(l=>l.locale==='ja').share,'Xにシェア')
for(const id of ['share','post']){
 // A link must remain usable inside a WebView with no popup support.
 const anchor=html.match(new RegExp('<a id="'+id+'"[^>]*>'))[0]
 assert.match(anchor,/target="_self"/)
 assert.doesNotMatch(anchor,/onclick|_blank/)
}
assert.match(html,/id="imageShare" hidden/)
const image=readFileSync(new URL('../assets/images/share.jpg',import.meta.url))
assert.equal(image.readUInt16BE(),0xffd8)
assert.equal(new Set(languages.map(l=>l.locale)).size,15)
for(const item of languages){
 setLocale(item.locale)
 assert.equal(lang,item)
 assert.deepEqual(Object.keys(lang),Object.keys(languages[0]))
 for(const [key,value] of Object.entries(lang)){
  if(Array.isArray(value))assert.equal(value.length,languages[0][key].length)
  for(const word of [value].flat())assert(typeof word==='string'&&word.trim()&&!/[<>]/.test(word))
 }
 assert.equal(description(2),lang.phases[2])
 const r={next:total,time:177.85,d:1000}
 assert(record(r,n=>n+' m').includes(rank(total)))
 const score={won:true,metres:1000,evades:total,distance:'1,000 m',title:rank(total),dodges:String(total),time:formatTime(r)}
 const loss={...score,won:false,metres:13,evades:0,distance:'13 m',title:rank(0),dodges:'0'}
 for(const result of [undefined,loss,score]){
  const post=new URL(intent(result))
  assert.equal(post.origin,'https://x.com')
  assert.equal(post.pathname,'/intent/tweet')
  assert.equal(post.hash,'')
  assert.deepEqual([...post.searchParams.keys()],['text','url'])
  const path=!result?'':result.won?'r/clear.html':'r/13-0.html'
  assert.equal(post.searchParams.get('url'),gameURL+path)
  assert.equal(shareURL(result),gameURL+path)
  assert(shareLabels(item.locale).composer.includes('X'))
  const body=post.searchParams.get('text')
  assert.equal(message(result),body)
  assert.equal(body.match(/#首取り百姓/g)?.length,1)
  assert(body.includes(result?lang.challenge:lang.promo))
  if(result){
   assert(body.includes(result.title)&&body.includes(result.distance))
   assert(body.includes(result.won?lang.win:lang.lost))
   assert.equal(body.includes(score.time),result.won)
  }
 }
}
setLocale('not-a-locale')
assert.equal(lang.locale,'ja')
for(let n=0;n<=total;n++)assert.equal(rank(n),resultTitle(n))

// Every URL the client can select must have a corresponding static image.
// Read the prebuilt data only, never run a renderer in the production build.
assert.equal(cardKey(12,0,false),'12-0')
assert.equal(cardKey(617,37,false),'617-37')
assert.equal(cardKey(571,37,false),'d37')
const {status,stdout:raw}=spawnSync('xz',['-dc','tools/score-cards.xz'],{maxBuffer:128*1024*1024})
assert.equal(status,0)
let offset=0
const seen=new Set()
for(const {key} of cards()){
 assert(!seen.has(key));seen.add(key)
 const end=raw.indexOf(10,offset)
 assert(end>offset)
 const [id,length]=raw.toString('ascii',offset,end).split(' ')
 assert.equal(id,key)
 assert(+length>2000&&+length<100000)
 assert.equal(raw.readUInt16BE(end+1),0xffd8)
 offset=end+1+Number(length)
 assert.equal(raw.readUInt16BE(offset-2),0xffd9)
}
assert.equal(offset,raw.length)
