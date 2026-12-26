// 絵巻　The gate freezes the run. This clock is only for the two leaves
// of the chronicle and the change of music on opening the record.
import {entryTime} from '../core/entry.mjs?v=field2'
import {lang,japanese,rank,count} from '../i18n/index.mjs'

export const secondLeaf=12, celebration=24
export const leaves=[
 [
  [0.38,'後の世に、かく語り伝う。'],
  [2.06,'十万の兵が相まみえし、'],
  [3.23,'関ヶ原の大いくさ。'],
  [4.68,'たったひとり、得物も持たず、'],
  [6.05,'敵の本陣へ駆け入った'],
  [7.16,'百姓がおったという。']
 ],
 [
  [0.26,'勝ち鬨を上げたのは、敵方。'],
  [2.11,'かの百姓がいかなる最期を'],
  [3.46,'遂げたか、記録には残らぬ。'],
  [5.55,'ただ、戦ののちのこと。'],
  [7.04,'さる武家の家中に、'],
  [8.21,'素性の知れぬ家臣がひとり、'],
  [9.96,'増えておったそうな。']
 ]
]
// Keep the full line available to screen readers. CSS fades just the new
// characters. No timers survive a pause, an early page turn or a new run.
export function chronicle(root,copy,advance){
 const motion=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
 let page=-1,letters=[],index=0
 function reset(){
  copy.removeAttribute('aria-label')
  root.hidden=true;page=-1;letters=[];index=0
  copy.replaceChildren()
 }
 function show(seconds){
  const next=Number(seconds>=secondLeaf)
  const age=seconds-(next?secondLeaf:entryTime)
  if(next!==page){
   page=next;index=0;letters=[]
   copy.replaceChildren()
   root.dataset.page=String(page+1)
   advance.textContent=page?lang.results:lang.page
   if(!japanese()){
    const text=lang.leaves[page]
    const tokens=Intl.Segmenter
     ?Array.from(new Intl.Segmenter(lang.locale,{granularity:'word'}).segment(text),s=>s.segment)
     :text.split(/(\s+)/)
    copy.setAttribute('aria-label',text)
    tokens.forEach((token,i)=>{
     const glyph=document.createElement('span')
     glyph.textContent=token
     glyph.setAttribute('aria-hidden','true')
     copy.append(glyph)
     letters.push({glyph,at:.2+i*(page?9:7)/tokens.length})
    })
   }else for(const [delay,line] of leaves[page]){
    const column=document.createElement('span')
    column.className='column'
    column.setAttribute('aria-label',line)
    column.setAttribute('role','group')
    let at=delay
    for(const char of line){
     const glyph=document.createElement('span')
     glyph.textContent=char;glyph.setAttribute('aria-hidden','true')
     column.append(glyph)
     letters.push({glyph,at})
     at+=char==='、'?.21:.078
    }
    copy.append(column)
   }
  }
  root.hidden=false
  const now=motion?.matches?Infinity:age
  while(index<letters.length&&letters[index].at<=now)letters[index++].glyph.className='ink'
 }
 return {reset,show}
}
export function formatTime(r){
 const ticks=Math.floor(r.time*100+.0001)
 const two=x=>String(x).padStart(2,'0')
 const m=Math.floor(ticks/6000),s=two(Math.floor(ticks/100)%60),cs=two(ticks%100)
 return japanese()?`${m}分${s}秒${cs}`:`${m}:${s}.${cs}`
}
export function record(r,metres){
 return `<div class="honour"><span>${lang.rank}</span>${rank(r.next)}</div>
  <div class="tally"><div>${lang.distance}<strong>${metres(r.d)}</strong></div>
  <div>${lang.dodges}<strong>${count(r.next)}</strong></div></div>
  <div class="timeTaken">${lang.time} <strong>${formatTime(r)}</strong></div>`
}
