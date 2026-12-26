import {plan,obstacle,volley,edge} from './front.mjs'

export const validSeed=n=>Number.isInteger(n)&&n>=1&&n<=0xffffffff
export const newSeed=()=>1+Math.floor(Math.random()*0xffffffff)

// Store only the seed at camp. Use integer operations so the same camp
// produces the same remaining attacks in different browsers.
export function order(seed){
 if(!validSeed(seed))return plan
 let state=seed
 function pick(n){
  state^=state<<13
  state^=state>>>17
  state^=state<<5
  return Math.floor((state>>>0)*n/4294967296)
 }
 const attacks=plan.filter(e=>!obstacle(e.k)).map(e=>e.k)
 // Keep fixed obstacles and their collision planes. Avoid overlapping
 // batteries or mounted charges. Each enemy type keeps its total count.
 for(let attempt=0;attempt<64;attempt++){
  const bag=attacks.slice(),course=[]
  for(const e of plan){
   if(obstacle(e.k)){course.push(e);continue}
   const last=course.at(-1)?.k
   const choices=bag.filter(k=>k!==last&&!(volley(k)&&volley(last))&&!(k===2&&e.d+10>=edge))
   if(!choices.length)break
   const k=choices[pick(choices.length)]
   bag.splice(bag.indexOf(k),1)
   const wave=volley(k)?(k===13?16:14)+2*(e.region>>1):0
   course.push(Object.freeze({...e,k,wave}))
  }
  if(!bag.length)return course
 }
 // A non-repeating fallback with the original spacing and attack mix.
 return plan.map(e=>e.k===1||e.k===3?{...e,k:4-e.k}:e)
}
