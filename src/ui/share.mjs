import {campText} from '../i18n/checkpoint.mjs'
import {lang,rank,count} from '../i18n/index.mjs'
import {cardKey} from './score-link.mjs'
import {shareHint} from '../i18n/share.mjs?v=direct1'
import {formatTime} from './ending.mjs?v=field3'

export const gameURL='https://chameleonjp.com/kubitori_hyakushou/'
const hashtag='#首獲り百姓'
export function message(result){
 if(!result)return lang.promo+'\n'+hashtag
 const {won,distance,dodges,title,time}=result
 return [lang.challenge+' '+(won?lang.win:lang.lost),title,
  ...(result.resumed?[campText(lang.locale).note]:[]),
  [distance,lang.dodges+' '+dodges,...(won?[time]:[])].join(' · '),hashtag].join('\n')
}
export function shareURL(result){
 if(!result)return gameURL
 const key=cardKey(result.metres,result.evades,result.won)
 return gameURL+'r/'+key+'.html?v=title1'
}
export function intent(result){
 const url=new URL('https://x.com/intent/tweet')
 url.searchParams.set('text',message(result))
 url.searchParams.set('url',shareURL(result))
 return url.href
}

export function resultTheme(r,guides){
 return r.shuffleSeed?(guides?'ink':'gilt'):''
}
async function renderCard(result){
 const dark=!!result.theme,gilt=result.theme==='gilt'
 const canvas=document.createElement('canvas')
 canvas.width=1200;canvas.height=630
 const ctx=canvas.getContext('2d')
 const art=new Image()
 art.src=new URL('../../assets/images/title-portrait.webp',import.meta.url).href
 ctx.fillStyle=dark?'#0a0b0d':'#201009';ctx.fillRect(0,0,1200,630)
 try{
  await art.decode()
  const height=art.height*1200/art.width
  // Tint the existing illustration without depending on Canvas filter
  // support in mobile WebKit. Preserve all facial and fabric shading.
  ctx.drawImage(art,0,(630-height)/2,1200,height)
  if(dark){
   ctx.globalCompositeOperation='color'
   ctx.fillStyle=gilt?'#997438':'#353941'
   ctx.fillRect(0,0,1200,630)
   ctx.globalCompositeOperation='source-over'
  }
 }catch{} // Keep a legible score even if the artwork could not be decoded.
 const shade=ctx.createLinearGradient(0,0,970,0)
 if(dark){
  shade.addColorStop(0,'#050609')
  shade.addColorStop(.52,'#090b0ef5')
  shade.addColorStop(.69,'#08090cbb')
  shade.addColorStop(1,'#08090900')
 }else{
  shade.addColorStop(0,'#180e08fc')
  shade.addColorStop(.54,'#1b0d08e6')
  shade.addColorStop(1,'#160b0400')
 }
 ctx.fillStyle=shade;ctx.fillRect(0,0,1200,630)
 const gold=gilt?'#ffda82':dark?'#c4c8ce':'#ffd78d'
 const ivory=gilt?'#ffe9ad':dark?'#f5f2ea':'#fff0cf'
 function line(text,x,y,size,color,max){
  const font=n=>'bold '+n+'px "Yu Mincho","Noto Serif CJK JP",serif'
  ctx.font=font(size)
  if(ctx.measureText(text).width>max)ctx.font=font(Math.floor(size*max/ctx.measureText(text).width))
  ctx.fillStyle=color;ctx.fillText(text,x,y,max)
 }
 ctx.strokeStyle=dark?gold:'#ffdd9599';ctx.lineWidth=2
 ctx.strokeRect(22,22,1156,586)
 if(gilt){
  ctx.strokeStyle='#a78038'
  ctx.strokeRect(30,30,1140,570)
  ctx.fillStyle=gold
  for(const x of [30,1170])for(const y of [30,600]){
   ctx.save();ctx.translate(x,y);ctx.rotate(Math.PI/4)
   ctx.fillRect(-8,-8,16,16);ctx.restore()
  }
 }
 ctx.fillStyle=gilt?'#d9b25d':dark?'#26282e':'#a72814';ctx.fillRect(68,66,225,64)
 ctx.strokeStyle=gilt?'#342006':dark?gold:'#ffdfa6';ctx.strokeRect(73,71,215,54)
 line(result.won?lang.gate:lang.lost,87,109,33,gilt?'#1b1307':ivory,187)
 line('Running Farmer',322,110,36,gold,350)
 line(result.title,66,result.resumed?212:245,result.resumed?68:76,ivory,625)
 if(result.resumed)line(campText(lang.locale).note,70,263,30,gold,600)
 ctx.fillStyle=dark?gold+'a0':'#e6be7680'
 for(const y of [284,470])ctx.fillRect(70,y,570,2)
 line(lang.distance,69,342,32,gold,270)
 line(lang.dodges,388,342,32,gold,255)
 line(result.distance,65,431,72,ivory,294)
 line(result.dodges,385,431,72,ivory,255)
 line(hashtag,68,550,36,ivory,275)
 if(result.won)line(lang.time+'  '+result.time,356,550,29,gold,322)
 return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('PNG')),'image/png'))
}

// The X link always opens the composer, even if an embedded browser
// identifies as Safari. Only the optional system file action depends on this.
export function fromX(ua,referrer){
 if(/\b(?:Twitter(?:Android|iOS)?|X(?:Android|iOS| for (?:iPhone|iPad|Android)))\b/i.test(ua))return true
 if(!referrer)return false
 try{
  const {protocol,hostname}=new URL(referrer)
  if(protocol==='android-app:')return hostname==='com.twitter.android'
  return /Android|iPhone|iPad|Mobile/i.test(ua)&&/(^|\.)(?:x\.com|twitter\.com|t\.co)$/i.test(hostname)
 }catch{return false}
}

let current=null
const element=id=>document.getElementById(id)
function supportsPngCopy(){
 try{
  return Boolean(navigator.clipboard?.write&&globalThis.ClipboardItem&&
   (typeof ClipboardItem.supports!=='function'||ClipboardItem.supports('image/png')))
 }catch{return false}
}
export function clearShare(){
 if(!current)return
 const sheet=element('shareSheet')
 if(sheet.open)sheet.close()
 sheet.querySelector('img').removeAttribute('src')
 element('save').removeAttribute('href')
 element('post').onclick=null
 element('copy').onclick=null
 element('imageShare').onclick=null
 if(current.url)URL.revokeObjectURL(current.url)
 current=null
}

// Finish PNG encoding before a tap, so WebKit still has transient activation.
export function prepareShare(r,distance,won,theme=''){
 clearShare()
 const result={theme,metres:Math.floor(r.d),evades:r.next,distance,dodges:count(r.next),
  time:formatTime(r),title:rank(r.next),won,resumed:r.resumed}
 current=result
 result.ready=renderCard(result).then(blob=>{
  if(current!==result)return
  result.blob=blob
  result.url=URL.createObjectURL(blob)
  if(typeof File==='function')result.file=new File([blob],'running-farmer.png',{type:'image/png'})
 }).catch(()=>{})
}
export async function shareResult(){
 const result=current
 if(!result)return
 const text=message(result)+'\n'+shareURL(result)
 const sheet=element('shareSheet'),img=sheet.querySelector('img'),note=sheet.querySelector('p')
 const copy=element('copy'),save=element('save'),post=element('post'),native=element('imageShare')
 element('shareTitle').textContent=lang.send
 element('closeShare').textContent=lang.back
 post.textContent=lang.share;post.href=intent(result);post.onclick=null
 img.hidden=copy.hidden=save.hidden=native.hidden=true
 note.textContent=lang.attach
 if(!sheet.open)sheet.showModal()
 // The composer also works if image encoding is still pending or fails.
 await result.ready
 if(current!==result||!sheet.open||!result.url)return
 const canCopy=supportsPngCopy()
 copy.hidden=!canCopy
 note.textContent=canCopy?shareHint(lang.locale):lang.failed
 img.src=save.href=result.url
 img.alt=message(result);save.textContent=lang.save
 img.hidden=save.hidden=false
 if(!fromX(navigator.userAgent,document.referrer)&&result.file&&navigator.share){
  const data={files:[result.file],text}
  try{
   // Some browsers accept text and silently ignore files.
   if(navigator.canShare?.({files:data.files})&&navigator.canShare(data)){
    native.textContent=lang.image
    native.hidden=false
    native.onclick=async()=>{
     try{await navigator.share(data)}
     catch(error){
      if(current!==result||error?.name==='AbortError')return
      native.hidden=true
      post.onclick=null
      note.textContent=lang.failed
     }
    }
   }
  }catch{}
 }
 if(!canCopy)return
 copy.textContent=lang.copy
 // X web intents accept a URL and text only. Put the exact preview PNG
 // on the clipboard within the tap, before the WebView starts navigating.
 const writeImage=()=>navigator.clipboard.write([new ClipboardItem({'image/png':result.blob})])
 copy.onclick=async()=>{
  try{
   await writeImage()
   if(current===result)note.textContent=lang.copied
  }catch{if(current===result)note.textContent=lang.failed}
 }
 let pending=false
 post.onclick=async event=>{
  if(event.button||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return
  event.preventDefault()
  if(pending)return
  pending=true
  const handler=post.onclick
  let timer
  try{
   // A WebView may expose the clipboard API but never settle the write.
   await Promise.race([writeImage(),new Promise((_,reject)=>{timer=setTimeout(reject,1200)})])
  }catch{
   // Never suggest pasting a stale clipboard. Allow saving the image first,
   // then use the same button as an ordinary same-window composer link.
   if(current===result&&handler===post.onclick){
    post.onclick=null
    note.textContent=lang.failed
   }
   return
  }finally{
   clearTimeout(timer)
   pending=false
  }
  if(current===result&&sheet.open&&handler===post.onclick)location.assign(post.href)
 }
}
