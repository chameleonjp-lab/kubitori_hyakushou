import {languages} from './catalog.mjs'
import {resultTier} from '../audio/fanfare.mjs'

const preference='kubitori/language'
export let lang=languages[0]
export let numbers=new Intl.NumberFormat(lang.locale)
export const japanese=()=>lang.locale==='ja'
export const moves=()=>[lang.roll,lang.jump,lang.step]
export const rank=n=>lang.ranks[resultTier(n)]
export const count=n=>n+(japanese()?' 回':'')
export function setLocale(code){
 lang=languages.find(item=>item.locale===code)??languages[0]
 numbers=new Intl.NumberFormat(lang.locale)
}

export function setupLanguage(apply){
 const japaneseTitle=document.title
 const picker=document.querySelector('#locale select')
 for(const {native,locale} of languages){
  const opt=new Option(native,locale)
  opt.lang=locale
  picker.add(opt)
 }
 const url=new URL(location.href)
 const choices=[url.searchParams.get('lang')]
 try{choices.push(localStorage.getItem(preference),localStorage.getItem('chameleonjp_lab_language'))}catch{}
 function update(code){
  setLocale(code)
  picker.value=lang.locale
  document.documentElement.lang=lang.locale
  document.title=japanese()?japaneseTitle:'Running Farmer · '+lang.era
  apply()
 }
 picker.onchange=()=>{
  update(picker.value)
  try{localStorage.setItem(preference,lang.locale)}catch{}
  if(url.searchParams.has('lang')){
   url.searchParams.set('lang',lang.locale)
   history.replaceState(history.state,'',url)
  }
 }
 update(choices.find(code=>languages.some(item=>item.locale===code)))
}
