// The synchronous tags use document.write. Keep them out of the game document.
// The data: wrapper has a unique origin. Its srcdoc child and AdMax's blank
// frames can access each other, but not the game's document or storage.
const placements={
 phone:[320,50,'https://adm.shinobi.jp/s/4dd6f52cd8d3ab977184341cdfccde02'],
 pc:[728,90,'https://adm.shinobi.jp/s/35774b959ad195209cb4ad721e3ccdac']
}
function createFrame(slot){
 const [width,height,src]=placements[slot.dataset.device]
 const frame=document.createElement('iframe'),banner=document.createElement('iframe')
 for(const node of [frame,banner]){
  node.title=slot.textContent
  node.width=width
  node.height=height
 }
 frame.sandbox='allow-same-origin allow-scripts allow-popups allow-popups-to-escape-sandbox allow-top-navigation-by-user-activation'
 const layout='<style>body{margin:0;overflow:hidden;line-height:0}iframe{border:0;display:block}</style>'
 banner.srcdoc=`<!doctype html><meta charset="utf-8">${layout}<body>
  <script>
   function unavailable(){parent.reportFailure()}
   addEventListener('error',e=>{if(e.target.src==='${src}')unavailable()},true)
   addEventListener('load',()=>{
    const slot=document.body.querySelector(':scope > :not(script,style,link,template)')
    if(!slot)unavailable()
    else if(slot.matches('div:empty'))setTimeout(()=>{
     if(slot.matches('div:empty')&&!document.body.querySelector('iframe,img,video,canvas')
      &&getComputedStyle(slot).backgroundImage==='none')unavailable()
    },10000)
   },{once:true})
  </script>
  <!-- admax -->
  <script src="${src}"></script>
  <!-- admax -->`
 frame.src='data:text/html;charset=utf-8,'+encodeURIComponent(
  `<!doctype html><meta charset="utf-8"><base href="https://chameleonjp.com/">${layout}
   <script>function reportFailure(){parent.postMessage('kubitori-empty-placement','https://chameleonjp.com')}</script>
   <body>${banner.outerHTML}`)
 return frame
}

export function mount(slot,unavailable){
 const frame=createFrame(slot)
 function onMessage(event){
  if(event.origin==='null'&&event.source===frame.contentWindow&&event.data==='kubitori-empty-placement')unavailable()
 }
 // Never fetch both tags. Wait for a full-width slot and keep the same
 // placement through rotation, window resizes and opening the share sheet.
 const observer=new IntersectionObserver(entries=>{
  if(!slot.isConnected||!entries.some(e=>e.intersectionRatio>=.75))return
  observer.disconnect()
  window.addEventListener('message',onMessage)
  slot.append(frame)
 },{threshold:.75})
 observer.observe(slot)
 return ()=>{
  observer.disconnect()
  window.removeEventListener('message',onMessage)
 }
}
