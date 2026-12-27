import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {languages} from '../src/i18n/catalog.mjs'
import {lang,rank,setLocale} from '../src/i18n/index.mjs'
import {spawnSync} from 'node:child_process'
import {cards,cardKey} from '../src/ui/score-link.mjs'
import {shareHint} from '../src/i18n/share.mjs'
import {gameURL,intent,message,shareURL,fromX,prepareShare,shareResult,clearShare,resultTheme} from '../src/ui/share.mjs'
import {record,formatTime} from '../src/ui/ending.mjs'
import {description} from '../src/render/opening.mjs'
import {total} from '../src/core/front.mjs'
import {resultTitle} from '../src/ui/brush.mjs'

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8')
assert.equal(gameURL,'https://chameleonjp.com/kubitori_hyakushou/')
for(const tag of ['og:image','twitter:image']){
 assert(html.includes(tag+'" content="'+gameURL+'assets/images/share.jpg?v=title1"'))
}
assert(html.includes('rel="canonical" href="'+gameURL+'"'))
assert(html.includes('summary_large_image'))
assert(!html.includes('戦場図'))
// The ink title, metadata, X hashtags and offline card artwork use the same name.
const title=readFileSync(new URL('../README.md',import.meta.url),'utf8').trim().slice(2)
assert.equal(title,'首獲り百姓')
assert(html.includes('<title>'+title+' | Running Farmer</title>'))
assert(html.includes('<h1><img alt="'+title+'"'))
for(const tag of ['og:title','twitter:title','og:image:alt','twitter:image:alt']){
 assert(html.includes(tag+'" content="'+title+' '))
}
assert(readFileSync(new URL('../tools/score-cards.mjs',import.meta.url),'utf8').includes("text('"+title+"'"))
assert.match(html, /id="share"[^>]*>Xにシェア<\/a>/)
assert.equal(languages.find(l=>l.locale==='ja').share,'Xにシェア')
for(const id of ['share','post']){
 // A link must remain usable inside a WebView with no popup support.
 const anchor=html.match(new RegExp('<a id="'+id+'"[^>]*>'))[0]
 assert.match(anchor,/target="_self"/)
 assert.doesNotMatch(anchor,/onclick|_blank/)
}
assert.match(html,/id="imageShare" hidden/)
for(const ua of ['Twitter for iPhone','TwitterAndroid/10.5','X for iPad','Twitter/10.2','XAndroid']){
 assert(fromX(ua,''))
}
const ios='Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Mobile/15E148 Safari/604.1'
for(const source of ['https://t.co/x','https://x.com/','https://mobile.twitter.com/','android-app://com.twitter.android/']){
 assert(fromX(ios,source))
}
for(const source of ['','not a URL','https://notx.com','https://x.com.example.org','https://example.org/?x.com']){
 assert(!fromX(ios,source))
}
assert(!fromX('Mozilla/5.0 (Macintosh; Intel Mac OS X) Safari/605.1.15','https://x.com/'))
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
  const path=!result?'':result.won?'r/clear.html?v=title1':'r/13-0.html?v=title1'
  assert.equal(post.searchParams.get('url'),gameURL+path)
  assert.equal(shareURL(result),gameURL+path)
  assert(shareHint(item.locale).includes('X'))
  const body=post.searchParams.get('text')
  assert.equal(message(result),body)
  assert.equal(body.match(/#首獲り百姓/g)?.length,1)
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

// An embedded browser can advertise native file sharing. The only X button
// must still use the result intent and copy the rendered PNG before leaving.
const elements={},actions=[]
const png=new Blob(['score'],{type:'image/png'})
const context=new Proxy({measureText:()=>({width:10}),createLinearGradient:()=>({addColorStop(){}})},
 {get:(target,key)=>target[key]??(()=>{})})
globalThis.Image=class {async decode(){throw Error('offline')}}
globalThis.ClipboardItem=class {constructor(items){this.png=items['image/png']}}
globalThis.document={
 referrer:'https://t.co/example',
 getElementById:id=>elements[id]??={removeAttribute(){}},
 createElement:()=>({getContext:()=>context,toBlob:cb=>cb(png)})
}
globalThis.location={assign:href=>actions.push(href)}
Object.defineProperty(globalThis,'navigator',{configurable:true,value:{
 userAgent:'Twitter for iPhone',canShare:()=>true,share:()=>actions.push('unexpected native share'),
 clipboard:{async write([item]){await Promise.resolve();actions.push(item.png)}}
}})
const sheet=elements.shareSheet={
 querySelector:document.getElementById,
 showModal(){this.open=true},close(){this.open=false}
}
prepareShare({d:13.2,next:0,time:2.1},'13 m',false)
await shareResult()
assert.equal(elements.post.textContent,'Xにシェア')
assert(elements.imageShare.hidden)
assert(!elements.copy.hidden&&!elements.save.hidden)
assert.equal(new URL(elements.post.href).searchParams.get('url'),gameURL+'r/13-0.html?v=title1')
const event={preventDefault(){}}
await elements.post.onclick(event)
assert.deepEqual(actions,[png,elements.post.href])
navigator.clipboard.write=()=>Promise.reject(Error('denied'))
await shareResult()
await elements.post.onclick(event)
assert.equal(actions.length,2)
assert.equal(elements.p.textContent,lang.failed)
assert.equal(elements.post.onclick,null)
assert(sheet.open)
clearShare()

const drawn=[]
context.fillText=text=>drawn.push(text)
const note='中陣（500 m）より再出陣'
for(const won of [false,true]){
 for(const resumed of [true,false]){
  drawn.length=0
  prepareShare({d:won?1000:512,next:won?66:30,time:won?177:91,resumed},won?'1,000 m':'512 m',won)
  await shareResult()
  assert.equal(drawn.includes(note),resumed)
  assert.equal(new URL(elements.post.href).searchParams.get('text').includes(note),resumed)
  assert.equal(elements.img.alt.includes(note),resumed)
  clearShare()
 }
}

// The learned preview, elapsed time and checkpoint status cannot award gold.
for(const resumed of [true,false])for(const guides of [true,false]){
 assert.equal(resultTheme({resumed},guides),'')
 for(const shuffleSeed of [1,867718,0xffffffff]){
  assert.equal(resultTheme({shuffleSeed,resumed},guides),guides?'ink':'gilt')
 }
}
