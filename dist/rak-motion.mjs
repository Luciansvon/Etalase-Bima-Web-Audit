const clamp=(t)=>Math.max(0,Math.min(1,t));
const smooth=(t)=>{t=clamp(t);return t*t*(3-2*t)};
const fade=(p,a,b)=>smooth((p-a)/(b-a));
const mix=(a,b,t)=>a+(b-a)*t;
const vec=(a,b,t)=>a.map((x,i)=>mix(x,b[i],t));
const whole={eye:[1040,850,1740],target:[0,427,0]};
const spread={eye:[1120,880,1910],target:[0,423,0]};
const inset={eye:[820,591,542],target:[264,432,66]};

export function pose(p) {
  const unlock=fade(p,.08,.48)*(1-fade(p,2.66,2.96));
  const pull=fade(p,.46,.98)*(1-fade(p,2.40,2.66));
  const inspect=fade(p,1.12,1.95)*(1-fade(p,2.17,2.65));
  let eye=vec(whole.eye,spread.eye,fade(p,.05,1)*(1-fade(p,2.27,3)));
  let target=vec(whole.target,spread.target,fade(p,.05,1)*(1-fade(p,2.27,3)));
  eye=vec(eye,inset.eye,inspect);
  target=vec(target,inset.target,inspect);
  return {
    parts:[
      [-168*unlock,0,0],
      [(169-100*inspect)*unlock,0,0],
      [0,-88*pull,190*pull],
      [0,0,(205-102*inspect)*pull],
      [0,108*pull,218*pull],
      [0,-23*pull,-125*pull],
      [0,52*pull,-145*pull]
    ],
    eye,target,detail:inspect,
  };
}

export function scrollPhase(y,marks){
  if(y<=marks[0])return 0;
  for(let i=1;i<marks.length;i++){
    if(y<marks[i])return i-1+(y-marks[i-1])/(marks[i]-marks[i-1]);
  }
  return 3;
}
