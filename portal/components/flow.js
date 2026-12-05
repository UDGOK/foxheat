import * as T from 'three';
import { buildHandler, studioReflection } from './air-handler';
import { photographicStage } from './cinematography';
import { airCurrent } from './air-current';
import { buildTravel } from './travel';
import { equipment } from './equipment';

export function createFlow(canvas, isHeating, inspection) {
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));
  renderer.autoClear=false;
  const scene=new T.Scene();
  const reflection=studioReflection(renderer);
  renderer.setClearColor(0x000000,0);renderer.autoClear=false;
  scene.environment=reflection.texture;
  const handler=buildHandler(scene);
  const assembly=document.querySelector('.assembly-slider'),turntable=document.querySelector('.turntable');
  scene.fog=new T.FogExp2(0x13201f,.051);
  const camera=new T.PerspectiveCamera(42,1,.1,90);
  const sky=new T.HemisphereLight(0xe9fff9,0x65736e,2.4);
  const key=new T.DirectionalLight(0xffe1c1,3.8);
  key.position.set(-3,6,6);
  const rim=new T.DirectionalLight(0x74ffdb,2.7);
  rim.position.set(4,2,-2);
  scene.add(sky,key,rim);
  const {models,fan}=equipment();
  const travel=buildTravel(scene,models);
  let started=null, startStation=0;
  const anchors=[document.querySelector('.opening'),...document.querySelectorAll('.chapter')];
  const plates=photographicStage(anchors.slice(1));
  const aim=new T.Vector2(),drift=new T.Vector2();
  const pointer=e=>aim.set(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2);
  window.addEventListener('pointermove',pointer,{passive:true});
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  models.forEach((m,i)=>{m.position.z=-(i+1)*10;scene.add(m);});
  // A continuous bundle of filaments threads the equipment stations.
  function stream(z,k,time){
    const u=-z*.35;
    const x=Math.sin(u*.63+time*.22)*1.4+.45*Math.cos(u*1.35+k*.11)+.055*k;
    const y=Math.cos(u*.78+time*.28)*.65+Math.sin(u+k*.14)*.21-.5;
    return [x,y,z];
  }
  const {mesh:current,uniforms:air}=airCurrent();scene.add(current);
  const sprite=document.createElement('canvas');sprite.width=sprite.height=32;
  const ctx=sprite.getContext('2d'),halo=ctx.createRadialGradient(16,16,0,16,16,16);
  halo.addColorStop(0,'#fff');halo.addColorStop(.20,'rgba(255,255,255,.65)');halo.addColorStop(1,'rgba(255,255,255,0)');
  ctx.fillStyle=halo;ctx.fillRect(0,0,32,32);const mote=new T.CanvasTexture(sprite);
  const dots=new T.BufferGeometry();
  const positions=new T.BufferAttribute(new Float32Array(320*3),3);
  dots.setAttribute('position',positions);
  const pointMaterial=new T.PointsMaterial({map:mote,size:.047,color:0xe1fff4,transparent:true,opacity:.65,depthWrite:false,blending:T.AdditiveBlending});
  const particles=new T.Points(dots,pointMaterial);particles.frustumCulled=false;scene.add(particles);
  const offsets=[];
  let frame, width, previous=-1;
  function progress(){
    const scroll=window.scrollY;
    for(let i=1;i<offsets.length;i++)if(scroll<offsets[i])return i-1+(scroll-offsets[i-1])/(offsets[i]-offsets[i-1]);
    return offsets.length-1;
  }
  function render(ms){
    canvas.closest('.tour').classList.add('flight-ready');
    const p=Math.max(0,progress()),time=reduced.matches?0:ms*.001;
    if(started===null){started=ms;startStation=Math.round(p);}
    const intro=reduced.matches||Math.abs(startStation-p)>.35?0:1-T.MathUtils.smoothstep((ms-started)/3500,0,1);
    const approach=reduced.matches?0:Math.sin(p*Math.PI);
    camera.position.z=7-10*(reduced.matches?Math.round(p):p)+intro*(startStation===1?4:1.75);
    camera.position.x=approach*.66+intro*.65;
    camera.position.y=approach*.22+intro*.36;
    camera.rotation.set(-approach*.055,-approach*.16,approach*.036);
    travel(p,time,width,canvas.clientHeight,reduced.matches,intro);
    handler.update(p,time,camera.aspect,width<=650,reduced.matches,Number(assembly.value)/100,Number(turntable.value)*Math.PI/180);
    canvas.dataset.chapter=String(Math.round(p));
    canvas.dataset.cameraZ=camera.position.z.toFixed(2);
    const station=Math.round(p);
    const hot=station===2||(station===0&&isHeating());
    drift.lerp(aim,.045);
    air.clock.value=time;air.eye.value=camera.position.z;
    air.warmth.value=T.MathUtils.lerp(air.warmth.value,hot?1:0,reduced.matches?1:.09);
    air.strength.value=station<=2?2.8:1.25;
    pointMaterial.opacity=station<=2?.55:.26;
    pointMaterial.color.setHex(hot?0xffc49c:0xdaf2e9);
    models.forEach((m,i)=>{
      m.visible=Math.abs(p-i-1)<1.18;
      const orbit=inspection()===anchors[i+1].id?.62:.23;
      m.rotation.set(.09+.07*drift.y,-.36+orbit*Math.sin(time*.48)+.23*drift.x+(p-i-1)*.8,0);
    });
    fan.rotation.z=time*5.8;
    for(let i=0;i<positions.count;i++){
      const z=camera.position.z-((i*.713+time*1.9)%22);
      const [x,y]=stream(z,i%19-9,time);
      positions.setXYZ(i,x+.12*Math.sin(i),y+.12*Math.cos(i),z);
    }
    positions.needsUpdate=true;
    renderer.clear();
    plates.draw(drift,reduced.matches,p);
    renderer.render(scene,camera);
    if(!reduced.matches&&!document.hidden)frame=requestAnimationFrame(render);
  }
  function refresh(){cancelAnimationFrame(frame);if(!document.hidden)render(performance.now());}
  function resize(){
    width=canvas.clientWidth;
    const height=canvas.clientHeight;
    renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();
    anchors.forEach((el,i)=>{offsets[i]=el.getBoundingClientRect().top+scrollY;});
    const halfHeight=7*Math.tan(21*Math.PI/180);
    models.forEach(m=>{
      m.position.x=width<=650?0:.42*halfHeight*camera.aspect;
      m.position.y=width<=650?halfHeight*.38:0;
      m.scale.setScalar(width<=650?Math.min(1.08,camera.aspect*1.95):1.32);
    });
    refresh();
  }
  function scroll(){if(reduced.matches&&previous!==Math.round(progress())){previous=Math.round(progress());refresh();}}
  assembly.addEventListener('input',refresh);turntable.addEventListener('input',refresh);
  const ro=new ResizeObserver(resize);ro.observe(canvas);anchors.forEach(el=>ro.observe(el));
  window.addEventListener('scroll',scroll,{passive:true});
  document.addEventListener('visibilitychange',refresh);reduced.addEventListener('change',refresh);resize();
  return {refresh,dispose(){
    canvas.closest('.tour')?.classList.remove('flight-ready');
    cancelAnimationFrame(frame);ro.disconnect();window.removeEventListener('scroll',scroll);
    document.removeEventListener('visibilitychange',refresh);reduced.removeEventListener('change',refresh);
    const assets=new Set();scene.traverse(obj=>{if(obj.geometry)assets.add(obj.geometry);if(obj.material)assets.add(obj.material);});
    window.removeEventListener('pointermove',pointer);
    assembly.removeEventListener('input',refresh);turntable.removeEventListener('input',refresh);handler.texture.dispose();
    mote.dispose();reflection.dispose();assets.forEach(asset=>asset.dispose());renderer.dispose();
  }};
}
