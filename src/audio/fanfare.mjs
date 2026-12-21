// Each row is one five-dodge bracket. Steps are sixteenths of the local
// phrase; degrees use D minor pentatonic. Hold each cadence over the drum.
const calls=[
 [[0,3],[3,1],[7,0]],
 [[0,2],[2,3],[5,2],[8,0]],
 [[0,0],[4,3],[6,4],[9,2]],
 [[0,3],[2,2],[4,1],[6,2],[9,0]],
 [[0,0],[2,1],[4,3],[8,5],[11,3]],
 [[0,2],[3,4],[5,5],[7,4],[9,3],[12,2]],
 [[0,3],[1,3],[4,5],[6,4],[9,2],[12,3]],
 [[0,0],[2,3],[4,5],[7,6],[9,5],[11,3],[14,5]],
 [[0,3],[2,5],[3,6],[6,7],[9,5],[11,4],[14,3]],
 [[0,2],[2,4],[4,5],[6,7],[8,6],[9,5],[12,4],[15,5]],
 [[0,0],[1,3],[3,5],[6,5],[7,6],[9,8],[12,7],[14,5],[17,3]],
 [[0,5],[2,4],[4,3],[5,4],[7,5],[9,7],[11,8],[14,6],[17,5]],
 [[0,3],[2,5],[4,6],[5,7],[7,8],[10,7],[12,5],[14,6],[15,7],[18,8]],
 [[0,0],[1,3],[2,5],[4,7],[5,8],[8,10],[11,8],[12,7],[14,5],[16,8],[19,10]]
]
export const resultTier=n=>Math.min(calls.length-1,Math.max(0,Math.floor(n/5)))
export function fanfare(ctx,tier){
 const notes=calls[tier],beat=.115-tier*.0025,sr=ctx.sampleRate,pi2=2*Math.PI
 const end=notes.at(-1)[0],len=end*beat+.77+.025*tier
 const track=ctx.createBuffer(1,Math.ceil(len*sr),sr),out=track.getChannelData(0)
 const freq=n=>146.8324*2**(Math.floor(n/5)+[0,3,5,7,10][n%5]/12)
 function voice(start,hz,gain,duration,kind){
  const base=Math.round(start*sr),count=Math.min(Math.ceil(duration*sr),out.length-base)
  let phase=0
  for(let j=0;j<count;j++){
   const t=j/sr,u=j/count
   let wave
   if(kind===0){ // pitched taiko head, sharp stick and a falling body resonance
    const a=pi2*hz*(t+.022*(1-Math.exp(-t*63)))
    wave=(Math.sin(a)+.43*Math.sin(1.53*a)+.32*Math.sin(5.1*a)*Math.exp(-t*52))*Math.exp(-7*u)
   }else if(kind===1){ // plucked string and bridge
    const a=pi2*hz*(t+.00034*(1-Math.exp(-t*34)))
    wave=(Math.sin(a)+.41*Math.sin(2.003*a)+.23*Math.sin(3.015*a)*Math.exp(-t*11))*Math.exp(-6*u)
   }else{ // shell call: breath, pitch scoop, then vibrato
    phase+=pi2*hz*(1-.038*Math.exp(-t*56)+.0035*Math.sin(t*33))/sr
    wave=(Math.sin(phase)+.45*Math.sin(phase*2)+.21*Math.sin(phase*3))*(1-Math.exp(-63*t))*(1-u*u)
   }
   out[base+j]+=gain*wave*Math.min(1,t*350,(duration-t)*60)
  }
 }
 voice(0,82,.21,.55,0)
 for(const [i,[at,n]] of notes.entries()){
  const last=at===end,t=at*beat,f=freq(n)
  const sustain=last?.64+tier*.016:(notes[i+1][0]-at)*beat+.031
  voice(t,f,.098,sustain,2)
  voice(t,f*2,.067,last?.80:.32,1)
  if(tier>=4&&(last||i%3===0))voice(t+.008,f*.5,.081,sustain,2)
  if(tier>=7&&i>0&&!last&&i%3===1)voice(t,118,.094,.27,0)
  if(tier>=10&&!last)voice(t+.036,f*1.5,.048,.24,1)
 }
 voice(end*beat,71,.20,.69,0)
 if(tier>=7)voice(end*beat+.047,freq(notes.at(-1)[1])*.75,.083,.84,2)
 for(let i=0;i<out.length;i++){
  for(const echo of [.119,.191])if(i>=sr*echo)out[i]+=.109*out[i-Math.round(sr*echo)]
  out[i]*=.88*Math.min(1,(out.length-1-i)/(.065*sr))
 }
 return track
}
