import {validSeed} from './sortie.mjs'
import {startAt} from './front.mjs'
import {dt,runner} from './sim.mjs?v=sortie1'

export const halfway=500
export const checkpointKey='sekigahara/checkpoint-1000-500-v1'
export const randomKey=checkpointKey+'-random'
const encounters=startAt(halfway)

// Save ticks and, only in the separate random slot, a seed. Rebuild the score
// from the route, never from serialized enemies, input or a supplied distance.
function valid(ticks){
 return Number.isSafeInteger(ticks)&&ticks>=halfway/8/dt&&ticks<=86400/dt
}

export function checkpoint(storage=()=>localStorage,random=false){
 const key=random?randomKey:checkpointKey
 let memory
 function read(){
  if(memory!==undefined)return memory
  try{
   const raw=storage().getItem(key)
   if(!raw||raw.length>(random?19:8))return null
   const [ticks,seed]=raw.split(':').map(Number)
   if(!valid(ticks)||random&&!validSeed(seed))return null
   return (random?ticks+':'+seed:String(ticks))===raw?{ticks,seed}:null
  }catch{return null}
 }
 function write(record){
  try{
   if(!record)storage().removeItem(key)
   else storage().setItem(key,random?record.ticks+':'+record.seed:String(record.ticks))
   memory=undefined
   return true
  }catch{
   // Private browsing or a full quota must not interrupt a live run.
   memory=record
   return false
  }
 }
 return {
  available:()=>read()!==null,
  save(r){
   const ticks=Math.round(r.time/dt)
   if(r.cp!==halfway||!(r.d>=halfway&&r.d<halfway+8*dt)||r.hit||r.entered||r.resumed||r.next!==encounters||!valid(ticks))return false
   if(random?!validSeed(r.shuffleSeed):r.shuffleSeed!=null)return false
   return write({ticks,seed:r.shuffleSeed})
  },
  resume(){
   const record=read()
   if(!record)return null
   const {ticks,seed}=record
   return runner({shuffleSeed:seed,cp:halfway,d:halfway,dist:halfway,time:ticks*dt,resumed:true})
  },
  clear:()=>write(null)
 }
}
