// The Lab owns the browser-wide clock, tab coordination and delivery retries.
// Keep the original receipt here only until the shared queue takes ownership.
const slug='kubitori_hyakushou'
const prefix=slug+':pending-start:1:'
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
export function setupStarts(w,load=url=>import(url)){
 if(w.location.origin!=='https://chameleonjp.com'||!/^\/kubitori_hyakushou\/(?:index\.html)?$/.test(w.location.pathname))return ()=>{}
 const pending=new Map()
 let receiver,working=false,timer,attempt=0
 function recover(){
  try{
   for(const key of Object.keys(w.localStorage)){
    if(!key.startsWith(prefix))continue
    const id=key.slice(prefix.length),time=Number(w.localStorage.getItem(key))
    if(uuid.test(id)&&Number.isSafeInteger(time)&&time>0)pending.set(id,time)
   }
  }catch{}
  void handoff()
 }
 async function handoff(){
  if(working||w.navigator.onLine===false)return
  working=true
  w.clearTimeout(timer)
  try{
   // Load on return too, so the Lab can drain an earlier unacknowledged batch.
   if(!receiver){
    const path='/chameleonjp_lab/play-start.js?v=kubitori1'
    receiver=(await load(attempt?path+'&retry='+attempt:path)).recordPlayStart
   }
   for(const [id,startedAt] of pending){
    if(receiver(slug,{id,startedAt})!==true)continue
    pending.delete(id)
    try{w.localStorage.removeItem(prefix+id)}catch{}
   }
  }catch{}finally{
   working=false
   if(pending.size)timer=w.setTimeout(handoff,5000*2**Math.min(attempt++,5))
   else attempt=0
  }
 }
 w.addEventListener('online',recover)
 w.addEventListener('pageshow',recover)
 recover()
 return ()=>{
  try{
   const id=w.crypto.randomUUID(),time=Date.now()
   pending.set(id,time)
   try{w.localStorage.setItem(prefix+id,String(time))}catch{}
   void handoff()
  }catch{} // Counting must never interrupt a run.
 }
}
