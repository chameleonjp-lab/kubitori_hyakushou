// One distinct commendation per five confirmed dodges, indexed by the
// visible counter. Every new run starts at zero.
import {glyphs} from './praise-glyphs.mjs'
import {resultTier} from '../audio/fanfare.mjs'
import {total} from '../core/front.mjs'
// Keep the score boundaries in one place for the music and the artwork.
const ranks=[
 '初陣の百姓','里の駿足','峠の飛脚','矢避け名人','槍先の燕',
 '百戦の猛者','疾風の使者','先陣破り','乱戦の影','戦場の天狗',
 '神速の韋駄天','関ヶ原の風神','不殺の英雄','天下一の百姓'
]
export function resultTitle(n){
 return Number.isInteger(n)&&n>=0&&n<=total?ranks[resultTier(n)]:''
}
const phrases=[
 '見事','天晴れ','さすが','よく凌いだ','隙なし','百戦錬磨','冴え渡る',
 '凄腕','手練れ','無双','技の極み','まさに鬼神','天下一'
]
export function praise(n){
 return Number.isInteger(n)&&n>0&&n%5===0?phrases[n/5-1]??'':''
}
// Hand-cut 回避 seal. Everything, including the small lettering, is a path.
const kai='M6 22 L16 20 22 28 26 79 24 92 18 89 Q13 80 13 68 L11 39Z M15 26 L66 13 74 9 Q85 8 95 21 L91 28 82 78 76 88 69 82 75 38 77 22 Q53 24 21 35Z M29 42 L35 40 41 44 42 65 38 71 34 68Z M34 44 L55 35 60 34 68 40 60 56 64 61 39 67 37 60 51 56 54 45 40 50Z M20 78 Q42 73 69 70 L78 78 72 82 54 82 23 89Z'
const avoid='M7 7L21 13 23 23 16 23Z M4 38L18 31 24 37 20 48 24 54 18 67 10 68 15 55 11 50 15 41 8 45Z M2 80Q12 62 25 68Q48 80 91 78L99 80 87 91Q53 91 26 77Q19 73 8 87Z M28 12L49 8 55 12 52 29 35 30Q35 44 26 52L28 31Z M35 17L35 24 46 23 47 15Z M34 38L49 34 54 37 51 62 35 64Z M40 44L40 56 45 55 47 42Z M68 5L78 8 80 15 72 16Z M56 20L88 15 93 20 90 23 58 27Z M60 28L67 28 70 38 64 40Z M78 24L87 26 79 37 74 37Z M55 41L91 34 96 41 57 47Z M55 53L91 48 95 54 56 60Z M70 43L79 42 77 72 70 73Z'
const stamp=(first,last,rank=false)=>`<g class="seal"><path fill="#cb301a" d="M3 1L54 0 56 5 54 51 56 55 54 109 1 111 0 72 2 69 0 7Z"/><path d="M5 6L51 4 50 105 6 106Z" stroke="#ffdf9a" fill="none" stroke-width="1.4"/><g fill="#fff1cf" fill-rule="nonzero"><path transform="translate(7 8) scale(.42 .43) ${rank?' translate(50 0) scale(.2)':''}" d="${first}"/><path transform="translate(7 55) scale(.42 .49) ${rank?' translate(50 0) scale(.2)':''}" fill-rule="${rank?'nonzero':'evenodd'}" d="${last}"/></g></g>`
const avoidSeal=stamp(kai,avoid)
const titleSeal=stamp(glyphs['称'][1],glyphs['号'][1],true)
export function brush(n){
 return render(praise(n),avoidSeal,'inkGold')
}
const victorySeal=stamp(glyphs['勝'][1],glyphs['利'][1],true)
export function clearBrush(){
 return render('本陣突入',victorySeal,'victoryGold','本陣突入　クリア')
}
export function rankBrush(n){
 const words=resultTitle(n)
 return render(words,titleSeal,'titleGold','称号　'+words)
}
function render(words,seal,id,label){
 if(!words)return ''
 // Place by ink width so kana sit close to kanji, with room for the stamp.
 let x=97
 const letters=[...words].map((char,i)=>{
  const [width,path]=glyphs[char]
  const cx=x+width/2
  const y=24+(i%2)-12*(cx-100)/(words.length*96)
  x+=width+7
  return `<path transform="translate(${cx} ${+y.toFixed(2)}) rotate(${i%2?-2:1} 0 50) scale(.182)" d="${path}"/>`
 }).join('')
 const w=x+52
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} 144" ${label?`role="img" aria-label="${label}"`:'aria-hidden="true"'} stroke="none" fill="none">
 <title>${words}</title>
 <defs><linearGradient id="${id}" x2="0" y2="1" gradientUnits="objectBoundingBox">
 <stop stop-color="#fffbe5"/><stop offset=".46" stop-color="#ffedac"/><stop offset=".82" stop-color="#f4be59"/><stop offset="1" stop-color="#ffe498"/>
 </linearGradient></defs>
 <g transform="rotate(-3 ${w/2} 72)">
 <g class="wash"><g transform="scale(${w/400} 1)" fill="#1c110d">
 <path opacity=".92" d="M8 66L19 54 13 50 49 35 37 36 102 19 238 13 217 16 347 12 318 19 382 23 367 28 396 29 362 38 390 36 357 46 381 48 392 56 363 63 392 62 376 68 397 68 337 78 389 76 360 84 371 87 319 89 384 90 315 103 338 105 208 114 233 117 87 124 18 116 28 107 8 101 16 91 1 90 14 78Z"/>
 <path d="M60 39L195 14 315 14 226 24 341 32 359 71 328 99 157 116 79 118 53 90Z"/>
 <path d="M1 49L103 18 76 28ZM213 12L366 7 278 15ZM44 125L212 118 83 128ZM349 21L381 15 370 20ZM263 112L364 97 321 108Z"/>
 <path fill="#e9ac52" transform="translate(0 7)" d="M36 121L211 111 365 96 256 110 304 107 126 121 188 116Z"/>
 <path fill="#f4cc7e" d="M361 91l17-5-11 6zM30 35l38-10-25 9zM383 81l5-2-2 4zM372 99l8-3-2 5z"/>
 </g></g>
 <g class="lettering" fill="url(#${id})" stroke="url(#${id})" stroke-width="4.5" stroke-linejoin="round">${letters}</g>
 <g transform="translate(32 23) scale(.82 .87)">${seal}</g>
 </g></svg>`
}
