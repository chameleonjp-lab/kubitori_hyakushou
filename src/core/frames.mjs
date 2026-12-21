// One session, one opening. Only store aggregates in memory, never sampled
// positions or user input. The UI is built while the game is already paused.
import {description} from '../render/opening.mjs'
export function openingRecord(){
 let count=0,ms=0,max=0,long=0,stage='',firstN=0,firstMax=0
 return {
  sample(at,interval){
   if(interval<=0||!Number.isFinite(interval))return
   ms+=interval;count++
   if(interval>max){max=interval;stage=description(at)}
   if(interval>=50)long++
   if(at<1.46){
    firstN++
    if(interval>firstMax)firstMax=interval
   }
  },
  report(){
   if(!count)return '<p>出陣後に記録が始まります。</p>'
   const row=(k,v)=>'<div><dt>'+k+'</dt><dd>'+v+'</dd></div>'
   return '<dl class="record">'+
    row('計測した時間',(ms/1000).toFixed(2)+' 秒')+
    row('平均の描画頻度',(1000*count/ms).toFixed(1)+' fps')+
    row('最長の間隔',max.toFixed(1)+' ms')+
    row('最長の場面',stage)+
    row('50 ms 以上',long+' 回')+
    (firstN?row('布陣・矢合わせの最長',firstMax.toFixed(1)+' ms'):'')+
    '</dl><p class="fine">この端末で開戦中に測った画面更新の間隔です。一時停止中は除き、表題へ戻ると記録を消します。</p>'
  }
 }
}

// Keep only the most recent automatic stop. All values are elapsed times,
// not a GPU timer. Separate the frame callbacks from WebKit's rAF stamps.
export function stallNote(distance,interval,begin,render,end,next){
 const row=(key,value)=>'<div><dt>'+key+'</dt><dd>'+value.toFixed(1)+' ms</dd></div>'
 const detail=begin!=null&&begin<=render&&render<=end&&end<=next?
  row('直前のゲーム更新',render-begin)+row('描画呼び出しと表示更新',end-render)+row('処理終了から次の通知まで',next-end):''
 return '<dl class="record">'+row('画面更新の間隔',interval)+detail+
  '</dl><p class="fine">'+Math.floor(distance)+' mで自動停止。ブラウザの通知間隔と端末で測った処理時間は、計測の始点が異なります。GPU単独の処理時間は測定できません。</p>'
}

// Constant storage for a single attempt. Exclude the pause menu, opening
// and results. A long interval is counted before the safety pause fires.
export function runRecord(){
 let frames=0,elapsed=0,worst=0,at=0,stalls=0,long=0
 const buckets=new Uint32Array(102)
 return {
  sample(distance,ms){
   if(!(ms>0)||!Number.isFinite(ms))return
   frames++;elapsed+=ms
   if(ms>worst){worst=ms;at=Math.floor(distance)}
   if(ms>=50)long++
   if(ms>100.001)stalls++
   buckets[Math.min(101,Math.ceil(ms))]++
  },
  report(){
   if(!frames)return '<p>走行開始後に記録されます。</p>'
   let i=0,n=buckets[0]
   while(n<frames*.95)n+=buckets[++i]
   const row=(key,v)=>'<div><dt>'+key+'</dt><dd>'+v+'</dd></div>'
   return '<dl class="record">'+row('平均の更新頻度',(1000*frames/elapsed).toFixed(1)+' fps')+
    row('更新間隔の95％点',i>100?'100 ms 超':i+' ms 以下')+
    row('最長の間隔',worst.toFixed(1)+' ms')+row('最長の地点',at+' m')+
    row('50 ms 以上',long+' 回')+row('処理落ちでの停止',stalls+' 回')+'</dl>'+
    '<p class="fine">走行中の画面更新の間隔です。一時停止中は除きます。再挑戦や表題への移動で消えます。</p>'
  }
 }
}
