// Developer-only offline export. No scores, player IDs or uploaded files.
// With Playwright Chromium, Noto Serif CJK JP, ImageMagick and xz installed:
// node tools/score-cards.mjs
import {readFileSync,writeFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {createRequire} from 'node:module'
import {cards} from '../src/ui/score-link.mjs'
import {resultTitle} from '../src/ui/brush.mjs'
const {chromium}=createRequire(import.meta.url)('playwright')
const art=readFileSync(new URL('../assets/images/title-portrait.webp',import.meta.url),'base64')
const browser=await chromium.launch()
const output=[]
const list=[...cards()].map(c=>({...c,title:resultTitle(c.n)}))

// The fixed JPEG code table lets xz reuse the artwork across distances.
function command(name,args,input){
 const r=spawnSync(name,args,{input,maxBuffer:160*1024*1024})
 if(r.status!==0)throw r.error||Error(r.stderr.toString())
 return r.stdout
}
try{
 const page=await browser.newPage()
 await page.evaluate(async art=>{
  const img=new Image()
  img.src='data:image/webp;base64,'+art
  await img.decode()
  const canvas=document.createElement('canvas')
  canvas.width=800;canvas.height=420
  const g=canvas.getContext('2d')
  const h=img.height*800/img.width
  g.drawImage(img,0,(420-h)*.50,800,h)
  const shade=g.createLinearGradient(0,0,665,0)
  shade.addColorStop(0,'#170b06')
  shade.addColorStop(.57,'#1b0d08f9')
  shade.addColorStop(1,'#190a0500')
  g.fillStyle=shade;g.fillRect(0,0,800,420)
  const cream='#fff1d4',gold='#efc27c'
  const frame=(x,y,w,h,c)=>{g.strokeStyle=c;g.strokeRect(x+.5,y+.5,w,h)}
  frame(12,12,775,395,'#edcb85')
  frame(16,16,767,387,'#d0a35f99')
  function text(s,x,y,size,c,max){
   g.font='bold '+size+'px "Noto Serif CJK JP",serif'
   g.fillStyle=c
   g.fillText(s,x,y,max)
  }
  text('首獲り百姓',42,66,25,cream,151)
  text('Running Farmer',196,65,19,gold,191)
  for(const y of [87,224,332]){
   g.fillStyle='#af8348';g.fillRect(44,y,340,1)
  }
  const base=document.createElement('canvas')
  base.width=800;base.height=420
  base.getContext('2d').drawImage(canvas,0,0)
  window.draw=({m,n,won,title})=>{
   g.drawImage(base,0,0)
   g.fillStyle='#a82211';g.fillRect(44,109,won?170:125,36)
   frame(47,112,won?163:118,29,'#f2ca89')
   text(won?'本陣突入  CLEAR':'戦績  RESULT',55,134,17,cream,won?147:103)
   text(title,40,204,46,cream,360)
   if(m!==null){
    text('進行  DISTANCE',44,258,17,gold,175)
    text((won?'1,000':m)+' m',41,311,45,cream,194)
   }
   const x=m===null?44:253
   text('回避  DODGES',x,258,17,gold,153)
   text(n+' 回',x-2,311,45,cream,153)
   text('関ヶ原   ◆   先陣突破',45,373,19,gold,315)
   return canvas.toDataURL('image/png').split(',')[1]
  }
 },art)
 for(let i=0;i<list.length;i++){
  const card=list[i]
  const png=await page.evaluate(c=>window.draw(c),card)
  const jpg=command('convert',['png:-','-strip','-sampling-factor','4:2:0',
   '-define','jpeg:optimize-coding=false','-quality','72','jpeg:-'],Buffer.from(png,'base64'))
  output.push(Buffer.from(card.key+' '+jpg.length+'\n'),jpg)
 }
}finally{await browser.close()}
const raw=Buffer.concat(output)
const pack=command('xz',['-6','--stdout'],raw)
writeFileSync(new URL('./score-cards.xz',import.meta.url),pack)
console.log(list.length,'cards,',raw.length,'bytes,',pack.length,'packed')
