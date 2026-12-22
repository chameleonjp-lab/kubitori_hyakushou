import {lang,rank,count} from '../i18n/index.mjs'
import {formatTime} from './ending.mjs'

export const gameURL='https://chameleonjp.com/kubitori_hyakushou/'
const hashtag='#首取り百姓'
export function message(result){
 if(!result)return lang.promo+'\n'+hashtag
 const {won,distance,dodges,title,time}=result
 return [lang.challenge+' '+(won?lang.win:lang.lost),title,
  [distance,lang.dodges+' '+dodges,...(won?[time]:[])].join(' · '),hashtag].join('\n')
}
export function intent(result){
 const url=new URL('https://x.com/intent/tweet')
 url.searchParams.set('text',message(result))
 url.searchParams.set('url',gameURL)
 return url.href
}

async function renderCard(result){
 const canvas=document.createElement('canvas')
 canvas.width=1200;canvas.height=630
 const ctx=canvas.getContext('2d')
 const art=new Image()
 art.src=new URL('../../assets/images/title-portrait.webp',import.meta.url).href
 ctx.fillStyle='#201009';ctx.fillRect(0,0,1200,630)
 try{
  await art.decode()
  const height=art.height*1200/art.width
  ctx.drawImage(art,0,(630-height)/2,1200,height)
 }catch{} // Keep a legible score even if the artwork could not be decoded.
 const shade=ctx.createLinearGradient(0,0,970,0)
 shade.addColorStop(0,'#180e08fc')
 shade.addColorStop(.54,'#1b0d08e6')
 shade.addColorStop(1,'#160b0400')
 ctx.fillStyle=shade;ctx.fillRect(0,0,1200,630)
 const gold='#ffd78d',ivory='#fff0cf'
 function line(text,x,y,size,color,max){
  const font=n=>'bold '+n+'px "Yu Mincho","Noto Serif CJK JP",serif'
  ctx.font=font(size)
  if(ctx.measureText(text).width>max)ctx.font=font(Math.floor(size*max/ctx.measureText(text).width))
  ctx.fillStyle=color;ctx.fillText(text,x,y,max)
 }
 ctx.strokeStyle='#ffdd9599';ctx.lineWidth=2
 ctx.strokeRect(22,22,1156,586)
 ctx.fillStyle='#a72814';ctx.fillRect(68,66,225,64)
 ctx.strokeStyle='#ffdfa6';ctx.strokeRect(73,71,215,54)
 line(result.won?lang.gate:lang.lost,87,109,33,ivory,187)
 line('Running Farmer',322,110,36,gold,350)
 line(result.title,66,245,76,ivory,625)
 ctx.fillStyle='#e6be7680'
 for(const y of [284,470])ctx.fillRect(70,y,570,2)
 line(lang.distance,69,342,32,gold,270)
 line(lang.dodges,388,342,32,gold,255)
 line(result.distance,65,431,72,ivory,294)
 line(result.dodges,385,431,72,ivory,255)
 line(hashtag,68,550,36,ivory,275)
 if(result.won)line(lang.time+'  '+result.time,356,550,29,gold,322)
 return new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('PNG')),'image/png'))
}

let current=null
const element=id=>document.getElementById(id)
export function clearShare(){
 if(!current)return
 const sheet=element('shareSheet')
 if(sheet.open)sheet.close()
 sheet.querySelector('img').removeAttribute('src')
 element('save').removeAttribute('href')
 element('copy').onclick=null
 element('imageShare').onclick=null
 if(current.url)URL.revokeObjectURL(current.url)
 current=null
}

// Finish PNG encoding before a tap, so WebKit still has transient activation.
export function prepareShare(r,distance,won){
 clearShare()
 const result={distance,dodges:count(r.next),time:formatTime(r),title:rank(r.next),won}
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
 const text=message(result)+'\n'+gameURL
 // The X link is a direct, same-window navigation. Keep file sharing a
 // separate tap: some in-app browsers advertise Web Share but never open it.
 const sheet=element('shareSheet'),img=sheet.querySelector('img'),note=sheet.querySelector('p')
 const copy=element('copy'),save=element('save'),post=element('post'),native=element('imageShare')
 element('shareTitle').textContent=lang.send
 element('closeShare').textContent=lang.back
 post.textContent=lang.share;post.href=intent(result)
 img.hidden=copy.hidden=save.hidden=native.hidden=true
 note.textContent=text
 if(!sheet.open)sheet.showModal()
 // The composer also works if image encoding is still pending or fails.
 await result.ready
 if(current!==result||!sheet.open||!result.url)return
 note.textContent=lang.attach
 img.src=save.href=result.url
 img.alt=message(result);save.textContent=lang.save
 img.hidden=save.hidden=false
 const data={files:[result.file],text}
 try{
  if(result.file&&navigator.share&&navigator.canShare?.(data)){
   native.textContent=lang.image
   native.hidden=false
   native.onclick=async()=>{
    try{await navigator.share(data)}
    catch(error){if(current===result&&error?.name!=='AbortError')note.textContent=lang.failed}
   }
  }
 }catch{}
 copy.hidden=!(result.blob&&navigator.clipboard?.write&&globalThis.ClipboardItem)
 copy.textContent=lang.copy
 copy.onclick=async()=>{
  try{
   await navigator.clipboard.write([new ClipboardItem({'image/png':result.blob})])
   if(current===result)note.textContent=lang.copied
  }catch{if(current===result)note.textContent=lang.failed}
 }
}
