export function finishFor(T,id,axis,color){
  const wood=!id.startsWith('palang'), seat=axis==='y';
  const material=new T.MeshStandardMaterial({color,roughness:wood?.82:.75,metalness:0});
  if(!wood)return material;
  material.customProgramCacheKey=()=>seat?'bench-seat-ply-v2':'bench-leg-ply-v2';
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
      varying vec3 benchPos;
      varying vec3 benchNormal;`).replace('#include <begin_vertex>',`#include <begin_vertex>
      benchPos=position;
      benchNormal=normal;`);
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying vec3 benchPos;
      varying vec3 benchNormal;
      float benchHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float benchNoise(vec2 p){
        vec2 i=floor(p),f=fract(p),s=f*f*(3.0-2.0*f);
        return mix(mix(benchHash(i),benchHash(i+vec2(1,0)),s.x),mix(benchHash(i+vec2(0,1)),benchHash(i+vec2(1,1)),s.x),s.y);
      }`).replace('#include <color_fragment>',`#include <color_fragment>
      vec2 board=${seat?'benchPos.xz':'benchPos.zy'};
      float through=${seat?'benchPos.y':'benchPos.x+10.0'};
      float faceBlend=smoothstep(.55,.98,abs(normalize(benchNormal).${seat?'y':'x'}));
      float across=board.${seat?'y':'x'};
      float along=board.${seat?'x':'y'};
      float drift=benchNoise(vec2(across*.021,along*.012))*9.0;
      float broad=benchNoise(vec2((across+drift)*.115,along*.013));
      float narrow=benchNoise(vec2((across+drift)*.89,along*.051));
      float fibers=pow(max(0.0,narrow),4.0);
      float grain=.84+broad*.21+narrow*.065-fibers*.14;
      float glue=1.0-smoothstep(.014,.135,abs(fract(through/2.35)-.5));
      float layers=mix(.86,1.06,step(.5,fract(through/4.7)))-.18*glue;
      float edgeNoise=benchNoise(board*.18)*.046;
      diffuseColor.rgb*=mix(vec3(.96,.88,.76)*(layers+edgeNoise),vec3(1.06,1.0,.96)*grain,faceBlend);`);
  };
  return material;
}
