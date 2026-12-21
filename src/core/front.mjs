// Westing is in metres, strictly increasing from the eastern assembly point.
// Each record is one independent contact. A whole flight of arrows counts once.
export const edge=1000,sector=125
export const stages=['刈田の先陣','浅瀬の槍隊','弓隊の斜面','騎馬の平地','崩れた荷車','砲列の前線','竹矢来','本陣の守り']
export const names=['逆茂木','農民兵の突き','大筒の砲撃','武者の横薙ぎ','低い槍払い','横矢の斉射','矢の雨','騎馬突撃','倒木','荷車の車軸','長槍の横払い','弓隊の直射','武者の斬り込み','火矢の雨']
export const response=[1,0,2,0,1,0,2,2,1,1,0,0,0,2]
// One source for the permanent control colours and the matching world edges.
export const controlColors=Object.freeze([0x00dafe,0xffb109,0xff391c])
export const keyAt=n=>{const q=Math.sin(n*84.139+18.193)*50712.152;return q-Math.floor(q)}
export const laneAt=d=>Math.max(0,Math.min(7,Math.floor(d/sector)))
export const volley=k=>k===6||k===13
export const ranged=k=>volley(k)||k===2||k===7||k===11||k===5
export const obstacle=k=>k===0||k===8||k===9
export const closeCombat=k=>!ranged(k)&&!obstacle(k)
// Seconds to the nominal crossing. A physical wind-up or projectile
// starts well before the short visual prompt. Input does not depend on it.
// Start all ranges on the same plane at a consistent approach time.
const cueSeconds=[.63,.56,.75]
export const cueLead=k=>cueSeconds[response[k]]
// The extra warning is a visual lead-in. Keep established attack timings.
export const guideLead=k=>cueLead(k)+.2
export const interval=k=>cueLead(k)-.16
export const cueOpen=(k,eta)=>eta<=cueLead(k)&&eta>cueLead(k)-.25
// World dimensions shared by collision probes and in-scene telegraphs.
export const blastRadius=2.22
export const horseSlope=.16,horseHalfWidth=.95,horseHalfLength=1.56
// Height above the contact point, in metres. The same plane defines the
// range, the weapon and the collision test. Ground areas have no rail.
export const lowHeight=.40,highHeight=1.25
export const attackHeight=k=>response[k]===1?lowHeight:response[k]===0?highHeight:0
export const barrierDepth=.18
// The field props and the warning share posts, axle hubs and the log profile.
export const timber=Object.freeze({span:8,pitch:2,hub:4,logRadius:.192,railRadius:.109})
// Each group has its own tactical rhythm. Reversing the firing flank,
// varying the distances and changing the closing attack keep waves distinct.
const groups=[
 [6,3,0,5,7,1,4],
 [1,4,6,10,8,2,12],
 [11,6,3,13,5,4,6,12],
 [7,1,9,6,7,3,8,10],
 [9,3,2,4,11,8,6,12],
 [2,5,6,12,2,9,13,1,4],
 [0,4,3,6,1,10,13,8,7],
 [13,3,0,7,11,9,13,4,1,12]
]
export const plan=[]
for(let s=0;s<edge/sector;s++){
 const region=s,suite=groups[s],count=suite.length,seed=s*289+13
 const weights=Array.from({length:count-1},(_,j)=>.76+keyAt(seed+j+92)*.55)
 let sum=weights.reduce((a,b)=>a+b,0),m=0
 for(let j=0;j<count;j++){
  const id=plan.length
  const k=suite[j]
  const d=s*sector+13.2+j*9.65+(104-9.65*(count-1))*m/sum
  const side=keyAt(seed+j*21)>.5?1:-1
  const flight=1.5+.18*keyAt(id+116)
  const wave=volley(k)?(k===13?16:14)+2*(region>>1):0
  plan.push(Object.freeze({id,k,d,side,flight,region,wave,seed:seed+j}))
  m+=weights[j]||0
 }
}
export const startAt=cp=>{const i=plan.findIndex(a=>a.d>cp);return i<0?plan.length:i}
export const total=plan.length
export const zoneName=d=>stages[laneAt(d)]
export const firstInSector=Array.from({length:edge/sector+1},(_,j)=>startAt(j*sector))
