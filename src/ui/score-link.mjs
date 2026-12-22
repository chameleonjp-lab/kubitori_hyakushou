import {edge,plan,total} from '../core/front.mjs'

// Static Pages cannot compute a card from a query string. Share a real path
// for each result near the attack, including early retreats and late contacts.
// For unusual retreats keep the verified dodge count, never guess a distance.
function range(n){
 const lo=n?Math.max(0,Math.floor(plan[n-1].d)-10):0
 const hi=n<total?Math.min(edge-1,Math.floor(plan[n].d)+6):edge-1
 return [lo,hi]
}
export function cardKey(m,n,won){
 if(won)return 'clear'
 const [lo,hi]=range(n)
 return Number.isInteger(m)&&m>=lo&&m<=hi?m+'-'+n:'d'+n
}
export function* cards(){
 for(let n=0;n<=total;n++){
  const [lo,hi]=range(n)
  for(let m=lo;m<=hi;m++)yield {key:cardKey(m,n,false),m,n}
  yield {key:cardKey(null,n,false),m:null,n}
 }
 yield {key:'clear',m:edge,n:total,won:true}
}
