import * as T from 'three';
import { equipment } from './equipment';

export function createFlow(canvas, isHeating) {
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));
  const scene=new T.Scene();
  scene.fog=new T.FogExp2(0x13201f,.051);
  const camera=new T.PerspectiveCamera(42,1,.1,90);
  const sky=new T.HemisphereLight(0xe9fff9,0x65736e,2.4);
  const key=new T.DirectionalLight(0xffe1c1,3.8);
  key.position.set(-3,6,6);
  const rim=new T.DirectionalLight(0x74ffdb,2.7);
  rim.position.set(4,2,-2);
  scene.add(sky,key,rim);
  const {models,fan}=equipment();
  const anchors=[document.querySelector('.opening'),...document.querySelectorAll('.chapter')];
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  models.forEach((m,i)=>{m.position.z=-(i+1)*10;scene.add(m);});
  // A continuous bundle of filaments threads the equipment stations.
  function stream(z,k,time){
    const u=-z*.35;
    const x=Math.sin(u*.63+time*.22)*1.4+.45*Math.cos(u*1.35+k*.11)+.055*k;
    const y=Math.cos(u*.78+time*.28)*.65+Math.sin(u+k*.14)*.21-.5;
    return [x,y,z];
  }
  const ribbon=new T.LineBasicMaterial({transparent:true,opacity:.52,depthWrite:false,blending:T.AdditiveBlending});
  const strands=Array.from({length:15},()=>{
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.BufferAttribute(new Float32Array(190*3),3).setUsage(T.DynamicDrawUsage));
    const line=new T.Line(geo,ribbon);line.frustumCulled=false;scene.add(line);return geo.attributes.position;
  });
  const dots=new T.BufferGeometry();
  const positions=new T.BufferAttribute(new Float32Array(320*3),3);
  dots.setAttribute('position',positions);
  const pointMaterial=new T.PointsMaterial({size:.043,color:0xe1fff4,transparent:true,opacity:.85,depthWrite:false,blending:T.AdditiveBlending});
  const particles=new T.Points(dots,pointMaterial);particles.frustumCulled=false;scene.add(particles);
  const offsets=[];
  let frame, width, previous=-1;
  function progress(){
    const scroll=window.scrollY;
    for(let i=1;i<offsets.length;i++)if(scroll<offsets[i])return i-1+(scroll-offsets[i-1])/(offsets[i]-offsets[i-1]);
    return offsets.length-1;
  }
  function render(ms){
    const p=Math.max(0,progress()),time=reduced.matches?0:ms*.001;
    camera.position.z=7-10*(reduced.matches?Math.round(p):p);
    const station=Math.round(p);
    const hot=station===2||(station===0&&isHeating());
    ribbon.color.setHex(hot?0xffaa63:0x65ebd4);
    models.forEach((m,i)=>{
      m.visible=Math.abs(p-i-1)<.99;
      m.rotation.set(.12,-.34+.17*Math.sin(time*.49),0);
    });
    fan.rotation.z=time*2.6;
    strands.forEach((a,k)=>{
      for(let j=0;j<a.count;j++){
        const z=camera.position.z+1-j*.13;
        a.setXYZ(j,...stream(z,k-7,time));
      }
      a.needsUpdate=true;
    });
    for(let i=0;i<positions.count;i++){
      const z=camera.position.z-((i*.713+time*1.9)%22);
      const [x,y]=stream(z,i%19-9,time);
      positions.setXYZ(i,x+.12*Math.sin(i),y+.12*Math.cos(i),z);
    }
    positions.needsUpdate=true;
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
      m.scale.setScalar(width<=650?Math.min(.86,camera.aspect*1.55):1.18);
    });
    refresh();
  }
  function scroll(){if(reduced.matches&&previous!==Math.round(progress())){previous=Math.round(progress());refresh();}}
  const ro=new ResizeObserver(resize);ro.observe(canvas);anchors.forEach(el=>ro.observe(el));
  window.addEventListener('scroll',scroll,{passive:true});
  document.addEventListener('visibilitychange',refresh);reduced.addEventListener('change',refresh);resize();
  return {refresh,dispose(){
    cancelAnimationFrame(frame);ro.disconnect();window.removeEventListener('scroll',scroll);
    document.removeEventListener('visibilitychange',refresh);reduced.removeEventListener('change',refresh);
    const assets=new Set();scene.traverse(obj=>{if(obj.geometry)assets.add(obj.geometry);if(obj.material)assets.add(obj.material);});
    assets.forEach(asset=>asset.dispose());renderer.dispose();
  }};
}
