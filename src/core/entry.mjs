// The entrance is already won. Continue the stride inside the curtain
// without touching the score or advancing the hazard simulation.
import {clamp,speed} from './sim.mjs?v=sortie1'
import {strideRate} from '../models/farmer.mjs'

export const entryTime=2.4
export function entryView(r,age){
 const u=clamp(age/entryTime)
 // Slow from 18% to 6%. Integrate that speed for both feet and travel.
 const time=entryTime*(.18*u-.06*u*u)
 const distance=speed*time
 const a=r.a===-1||r.t+time>=(r.a===2?.8:.88)?-1:r.a
 return {...r,time:r.time+time,t:r.t+time,a,phase:r.phase+distance*strideRate,
  d:r.d+distance,x:r.x+Math.sin(r.heading)*distance*(1-u*.5),
  heading:r.heading*(1-u),turn:r.turn*(1-u),shake:0,
  units:r.units.map(o=>({...o,phase:o.phase+time*5,strike:o.strike*(1-u)})),
  entry:u*u*(3-2*u)}
}
