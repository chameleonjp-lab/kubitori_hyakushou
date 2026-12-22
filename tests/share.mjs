import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {languages} from '../src/i18n/catalog.mjs'
import {lang,rank,setLocale} from '../src/i18n/index.mjs'
import {gameURL,intent,message} from '../src/ui/share.mjs'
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
 const score={won:true,distance:'1,000 m',title:rank(total),dodges:String(total),time:formatTime(r)}
 const loss={...score,won:false,distance:'13 m',title:rank(0),dodges:'0'}
 for(const result of [undefined,loss,score]){
  const post=new URL(intent(result))
  assert.equal(post.origin,'https://x.com')
  assert.equal(post.pathname,'/intent/tweet')
  assert.equal(post.hash,'')
  assert.deepEqual([...post.searchParams.keys()],['text','url'])
  assert.equal(post.searchParams.get('url'),gameURL)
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
