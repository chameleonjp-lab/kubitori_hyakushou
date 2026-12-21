import {tiles} from '../core/sim.mjs'
export function map(canvas,d,x=0){
 const g=canvas.getContext('2d')
 canvas.width=1200;canvas.height=740
 g.fillStyle='#2c2119';g.fillRect(0,0,1200,740)
 g.translate(40,60)
 for(let t of tiles){
  let x=t.x*1.12,y=504-t.y*1.12
  g.fillStyle='hsl('+(35+t.height*.39)+' 31% '+(71-t.height*.27+t.land%2*3)+'%)'
  g.fillRect(x,y,57,57)
  if(t.troops>75){g.fillStyle=x+28<1120-1.12*d?'#8f2017':'#203f57';g.fillRect(x+18,y+24,t.troops/5,9)}
  if(t.camp){g.fillStyle='#fbead0';g.fillRect(x+3,y+3,14,14)}
 }
 for(let i=0;i<9;i++){g.fillStyle='#33231688';g.fillRect(i*140,0,2,560)}
 let p=1120-1.12*d
 g.fillStyle='#ffebae';g.fillRect(p,277,1120-p,6)
 for(let i=0;i<=8;i++){g.fillStyle=i*125<=d?'#fff9de':'#3b201c';g.fillRect(1117-i*140,273,6,14)}
 g.beginPath();g.arc(p,280-1.12*x,18,0,2*Math.PI);g.fillStyle='#db2a13';g.fill();g.strokeStyle='white';g.lineWidth=5;g.stroke()
 g.font='bold 32px serif';g.fillStyle='#fff3da'
 g.fillText('西　本陣',0,-18);g.fillText('北 ↑',522,-18);g.fillText('出陣　東',988,-18)
 g.fillRect(0,606,140,5);g.fillRect(0,594,5,18);g.fillRect(135,594,5,18)
 g.fillText('125 m',159,614);g.fillText('東西 1,000 m　南北 500 m',668,614)
 g.font='26px serif';g.fillText('関ヶ原　架空の配置　　赤　敵兵　　藍　味方　　進行 '+Math.floor(d)+' m',0,660)
}
