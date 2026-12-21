// Three r160 clears ranges after each upload. Bound the transfer to live
// instances, including after a smaller troop follows a large one.
const spans=new WeakMap()
export function activeRange(attribute,count){
 attribute.clearUpdateRanges()
 if(!count)return
 let span=spans.get(attribute)
 if(!span){
  span={start:0,count:0}
  spans.set(attribute,span)
 }
 span.count=count*attribute.itemSize
 attribute.updateRanges.push(span)
 attribute.needsUpdate=true
}
