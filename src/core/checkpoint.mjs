import {startAt} from './front.mjs'
import {dt,runner} from './sim.mjs?v=strike1'

export const halfway=500
export const checkpointKey='sekigahara/checkpoint-1000-500-v1'
const encounters=startAt(halfway)

// Only the elapsed tick count varies. Rebuild the battlefield and the score
// from the route, never from serialized enemies, input or a supplied distance.
function valid(ticks){
 return Number.isSafeInteger(ticks)&&ticks>=halfway/8/dt&&ticks<=86400/dt
}

export function checkpoint(storage=()=>localStorage){
 let memory
 function read(){
  if(memory!==undefined)return memory
  try{
   const raw=storage().getItem(checkpointKey)
   if(!raw||raw.length>8)return null
   const ticks=Number(raw)
   return valid(ticks)&&String(ticks)===raw?ticks:null
  }catch{return null}
 }
 function write(ticks){
  try{
   if(ticks===null)storage().removeItem(checkpointKey)
   else storage().setItem(checkpointKey,String(ticks))
   memory=undefined
   return true
  }catch{
   // Private browsing or a full quota must not interrupt a live run.
   memory=ticks
   return false
  }
 }
 return {
  available:()=>read()!==null,
  save(r){
   const ticks=Math.round(r.time/dt)
   if(r.cp!==halfway||!(r.d>=halfway&&r.d<halfway+8*dt)||r.hit||r.entered||r.resumed||r.next!==encounters||!valid(ticks))return false
   return write(ticks)
  },
  resume(){
   const ticks=read()
   if(ticks===null)return null
   return runner({cp:halfway,d:halfway,dist:halfway,time:ticks*dt,resumed:true})
  },
  clear:()=>write(null)
 }
}
