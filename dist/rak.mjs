import {pose,scrollPhase} from './rak-motion.mjs';
import {finishFor} from './rak-material.mjs';

const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const compact=matchMedia('(max-height:31rem) and (orientation:landscape)');
const phone=matchMedia('(max-width:53rem)');
const main=document.querySelector('#etalase-main');
const backdrop=main.querySelector('.scene-frame');
const canvas=backdrop.querySelector('canvas');
const story=main.querySelector('#bangku-story');
const chapters=[...story.querySelectorAll('.bench-chapter')];
const collection=main.querySelector('#koleksi');
let renderer, draw, pending, raf=0, bounds;
const clamp=(x,lo=0,hi=1)=>Math.min(hi,Math.max(lo,x));
const smooth=(x)=>{const t=clamp(x);return t*t*(3-2*t)};
function schedule(){if(!raf)raf=requestAnimationFrame(()=>{raf=0;draw?.();});}
function measure(){bounds=null;schedule();}
function toggle(on){main.classList.toggle('scene-live',on);measure();}
let failed=false;

    function ranges(y,vh) {
      const root=main.getBoundingClientRect();
      const marks=chapters.map(ch=>{const r=ch.getBoundingClientRect();return y+r.top+r.height*.45-vh*.46});
      const collect=collection.getBoundingClientRect();
      const start=Math.max(y+root.top,0)+vh*.11;
      marks[0]=Math.max(start+100,marks[0]);
      marks[1]=Math.max(marks[0]+130,marks[1]);
      const end=Math.max(marks[1]+125,y+collect.top-vh*.46);
      return {marks:[start,...marks,end],collect:y+collect.top,tail:y+root.bottom};
    }
const stills=[...backdrop.querySelectorAll('.scene-stills img')];
function staticDraw(){
  if(!main.classList.contains('scene-live'))return;
  const y=scrollY,vh=innerHeight;
  const {marks,collect}=bounds??(bounds=ranges(y,vh));
  const p=scrollPhase(y,marks);
  const poster=p<.57||p>2.62?0:p<1.60?1:2;
  const entering=smooth((y-collect+vh*.74)/(vh*.72));
  stills.forEach((img,i)=>{img.hidden=i!==poster});
  backdrop.style.setProperty('--scene-opacity',(1-entering*.72).toFixed(3));
  backdrop.style.setProperty('--poster-scale',(1-entering*.29).toFixed(3));
  backdrop.dataset.phase=p.toFixed(3);
}
function enableStills(){
  draw=staticDraw;
  const activate=()=>{
    if(reduced.matches||compact.matches||!stills.every(img=>img.naturalWidth>0))return toggle(false);
    main.classList.add('scene-static');
    toggle(true);
    staticDraw();
  };
  if(stills.every(img=>img.complete))activate();
  else for(const img of stills)img.addEventListener('load',activate,{once:true});
}

async function init(){
  if(reduced.matches||compact.matches)return toggle(false);
  if(failed)return enableStills();
  if(renderer) return toggle(true);
  if(pending)return;
  pending=true;
  try {
    const gl=canvas.getContext('webgl2',{alpha:true,antialias:true,powerPreference:'low-power'});
    if(!gl)throw Error('WebGL 2 unavailable');
    const [T, parts]=await Promise.all([
      import('./assets/bangku/three.module.min.js'),
      fetch('./assets/bangku/rak-parts.json').then(res=>{if(!res.ok)throw Error('Geometry missing');return res.json();})
    ]);
    renderer=new T.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true});
    renderer.setPixelRatio(Math.min(1.45,devicePixelRatio||1));
    renderer.setClearColor(0,0);
    renderer.outputColorSpace=T.SRGBColorSpace;
    renderer.toneMapping=T.ACESFilmicToneMapping;
    renderer.toneMappingExposure=1.04;
    renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.VSMShadowMap;
    const scene=new T.Scene(), camera=new T.PerspectiveCamera(38,1,2,9500);
    scene.add(new T.HemisphereLight(0xfff6e3,0x74645c,1.72));
    function light(color,power,x,y,z){
      const l=new T.DirectionalLight(color,power);l.position.set(x,y,z);scene.add(l);return l;
    }
    const key=light(0xffefd9,2.54,-340,1430,940);
    key.castShadow=true;key.shadow.mapSize.set(1024,1024);
    Object.assign(key.shadow.camera,{left:-900,right:900,top:1000,bottom:-960,near:30,far:3000});
    key.shadow.bias=-.00025;key.shadow.normalBias=.72;key.shadow.radius=8;key.shadow.blurSamples=8;
    light(0xe2eaff,1.3,950,700,-570);
    light(0xffefe5,.39,400,700,800);
    const ground=new T.Mesh(new T.PlaneGeometry(2380,2100),new T.ShadowMaterial({opacity:.20,depthWrite:false}));
    ground.rotation.x=-Math.PI/2;ground.position.y=-2;ground.receiveShadow=true;scene.add(ground);
    const nodes=parts.map(p=>{
      const g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(p.positions.flat(),3));
      g.setIndex(p.triangles.flat());g.computeVertexNormals();
      const node=new T.Mesh(g,finishFor(T,p.id,p.axis,p.color));
      node.castShadow=true;node.receiveShadow=true;scene.add(node);
      return node;
    });
    const look=new T.Vector3(),pos=new T.Vector3();
    let oldW=0,oldH=0;
    draw=()=>{
      if(!main.classList.contains('scene-live'))return;
      const y=scrollY,vh=innerHeight,w=canvas.clientWidth,h=canvas.clientHeight;
      if(!w||!h)return;
      const {marks,collect,tail}=bounds??(bounds=ranges(y,vh));
      if(y>tail)return;
      if(w!==oldW||h!==oldH){oldW=w;oldH=h;renderer.setSize(w,h,false);}
      const p=scrollPhase(y,marks), s=pose(p), isPhone=phone.matches;
      const entering=smooth((y-collect+vh*.74)/(vh*.72));
      const compactDistance=isPhone?Math.max(1.10,.92/(w/h)):1;
      const dist=(isPhone?compactDistance:1)*(1+entering*.48);
      look.set(...s.target);
      pos.set(...s.eye).sub(look).multiplyScalar(dist).add(look);
      camera.aspect=w/h;camera.position.copy(pos);camera.lookAt(look);
      camera.updateProjectionMatrix();
      camera.projectionMatrix.elements[8]=isPhone?-.05:-.43+(s.detail*.17)-(entering*.19);
      camera.projectionMatrix.elements[9]=isPhone?.29+entering*.05:-.045;
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      nodes.forEach((n,i)=>n.position.set(...s.parts[i]));
      backdrop.style.setProperty('--scene-opacity',(1-entering*.72).toFixed(3));
      backdrop.dataset.phase=p.toFixed(3);
      backdrop.dataset.meshes=nodes.length;
      renderer.render(scene,camera);
    };
    if(!reduced.matches&&!compact.matches){backdrop.dataset.renderer="webgl";toggle(true);draw();}
  } catch(error) {
    backdrop.dataset.renderer="still";
    backdrop.dataset.reason=error?.message||"Unavailable";
    failed=true;
    enableStills();
  } finally {pending=false;}
}

canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();failed=true;backdrop.dataset.renderer='still';enableStills();});
for(const watch of [reduced,compact,phone])watch.addEventListener('change',init);
window.addEventListener('scroll',schedule,{passive:true});
window.addEventListener('resize',measure,{passive:true});
new ResizeObserver(measure).observe(main);
document.fonts?.ready.then(measure);
init();
