/** Compare render inputs after layout: catalogue scroll eventually stops changing them. */
export function createFrameGate(){
  let previous;
  return (next)=>{
    const unchanged=previous?.every((value,i)=>Object.is(value,next[i]));
    previous=next;
    return !unchanged;
  };
}

export function choosePoster(images,preferred){
  for(const index of new Set([preferred,0,1,2])) {
    if(images[index]?.complete && images[index].naturalWidth>0)return index;
  }
  return -1;
}
