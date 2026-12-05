import * as T from 'three';
import {elements} from './elements';

const vertex=`
varying vec2 vUv;
uniform float clock,travel,kind;
uniform sampler2D plate;
uniform vec2 lean;
void main(){
  vUv=uv;
  vec3 p=position;
  float relief=dot(texture2D(plate,uv).rgb,vec3(.28,.54,.18));
  p.z+=relief*.20+.023*sin(uv.y*9.+clock*.38)*sin(uv.x*6.);
  p.xy+=lean*(relief-.22)*.095;
  p.xy*=1.+travel*.065;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}`;
const fragment=`
varying vec2 vUv;
uniform sampler2D plate;
uniform float clock,kind,weight;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
}
void main(){
  vec2 p=vUv;
  float t=clock;
  float eddy=noise(p*5.+vec2(-t*.29,t*.13))-.5;
  float fine=noise(p*14.+vec2(t*.32,-t*.43))-.5;
  vec2 warp;
  float light=1.;
  if(kind<.5){
    warp=vec2(.020*sin(p.y*10.+t*.65)+eddy*.034,eddy*.050+fine*.009);
  }else if(kind<1.5){
    warp=vec2(.0018*sin(p.y*21.+t*.35),.001*eddy);
    light+=.12*pow(max(0.,cos(p.y*8.-p.x*6.+t*.63)),24.);
  }else if(kind<2.5){
    warp=vec2(eddy*.075+fine*.012,.030*sin(p.x*6.+t*.52)+eddy*.035);
  }else if(kind<3.5){
    float plume=noise(vec2(p.x*8.,p.y*6.-t*1.9))-.5;
    warp=vec2(plume*(.025+.07*p.y),plume*.040+.018*sin(t*2.+p.y*11.));
    light+=.13*plume+.04*sin(t*3.6);
  }else if(kind<4.5){
    warp=vec2(.007*sin(p.y*65.-t*2.5)+eddy*.031,.010*sin(p.x*12.+t*.75));
    light+=.06*sin(t*.75+p.x*5.);
  }else{
    warp=vec2(.014*sin(p.y*17.+t*.87),.020*cos(p.x*12.+t*.72)+fine*.012);
  }
  vec3 c=texture2D(plate,clamp(p+warp,.002,.998)).rgb*light;
  float edge=smoothstep(.0,.13,min(min(p.x,p.y),min(1.-p.x,1.-p.y)));
  gl_FragColor=vec4(c,weight*edge);
}`;
const dustVertex=`
uniform float clock,kind,dpr;
varying float glint;
void main(){
  vec3 p=position;float t=clock, a=position.z;
  float phase=fract(p.y+.5+t*(.038+.06*a));
  if(kind<.5){p.x=fract(p.x+.5+t*(.06+.06*a))-.5;p.y+=.14*sin(p.x*7.+a*5.+t*.4);}
  else if(kind<1.5){p.y=.5-phase;p.x+=.05*sin(t*.6+a*20.);}
  else if(kind>4.5){p.y=.4-phase*phase;p.x+=.11*sin(phase*3.+a*5.);}
  else{p.y=phase-.5;p.x+=.13*sin(phase*6.+a*12.+t*.42)*phase;}
  glint=.1+.57*pow(.5+.5*sin(a*90.+t*1.2),3.);
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p.xy*1.86,p.z*.6+.18,1.);
  gl_PointSize=dpr*(1.+2.6*a);
}`;
export function elementWorld(canvas,read,ready,context){
  const render=new T.WebGLRenderer({canvas,context,alpha:true,antialias:false,powerPreference:'low-power'});
  render.setClearColor(0x07100e,1);
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(37,1,.1,14);
  camera.position.z=3.05;
  const group=new T.Group();scene.add(group);
  const plane=new T.PlaneGeometry(2.15,2.15,54,54);
  const textures=[],failed=new Set(),pending=new Set(),loader=new T.TextureLoader();
  const lean=new T.Vector2(),target=new T.Vector2();
  function layer(order){
    const uniforms={plate:{value:null},clock:{value:0},kind:{value:0},travel:{value:0},weight:{value:1},lean:{value:lean}};
    const mat=new T.ShaderMaterial({uniforms,vertexShader:vertex,fragmentShader:fragment,depthTest:false,depthWrite:false,transparent:true});
    const mesh=new T.Mesh(plane,mat);mesh.renderOrder=order;group.add(mesh);return mesh;
  }
  const base=layer(0),next=layer(1);
  const grains=new T.BufferGeometry(),seeds=[];
  for(let i=0;i<260;i++)seeds.push((i*.618034)%1-.5,(i*.754878)%1-.5,(i*.414214)%1);
  grains.setAttribute('position',new T.Float32BufferAttribute(seeds,3));
  const sparkle=new T.ShaderMaterial({uniforms:{clock:{value:0},kind:{value:0},dpr:{value:1},ink:{value:new T.Color()}},vertexShader:dustVertex,fragmentShader:`
    varying float glint;uniform vec3 ink;
    void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(ink,(1.-smoothstep(.0,1.,r))*glint);}
  `,transparent:true,blending:T.AdditiveBlending,depthWrite:false,depthTest:false});
  const motes=new T.Points(grains,sparkle);motes.renderOrder=2;group.add(motes);
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let frame=0,last=0,time=0,front=-1,back=-1,blend=1,live=true,inView=true,shown=false;
  function wake(){if(live&&inView&&!document.hidden&&!frame)frame=requestAnimationFrame(draw);}
  function fetchPlate(id){
    if(textures[id]||pending.has(id)||failed.has(id))return;
    pending.add(id);loader.load('/elements/'+elements[id].id+'.webp',tex=>{
      if(!live){tex.dispose();return;}textures[id]=tex;pending.delete(id);wake();
    },undefined,()=>{failed.add(id);pending.delete(id);wake();});
  }
  function draw(now){
    frame=0;
    const {index,paused,progress}=read();
    const still=paused||reduced.matches;
    const dt=Math.min(.08,(now-last)*.001);last=now;
    if(!still)time+=dt;
    fetchPlate(index);
    if(!textures[index]&&front<0)return;
    if(failed.has(index)){ready(false);shown=false;return;}
    if(textures[index]&&front!==index){back=front;front=index;blend=back<0||still?1:0;}
    if(front<0)return;
    if(!shown){ready(true);shown=true;}
    if(textures[index])fetchPlate((index+1)%elements.length);
    blend=still?1:Math.min(1,blend+dt*1.45);
    lean.lerp(still?lean.set(0,0):target,1-Math.exp(-dt*4));
    group.rotation.set(-lean.y*.024,lean.x*.046,0);
    for(const [mesh,id,weight] of [[base,back,1],[next,front,blend]]){
      mesh.visible=id>=0&&(mesh===next||blend<1);
      if(!mesh.visible)continue;
      const u=mesh.material.uniforms;
      u.plate.value=textures[id];u.kind.value=id;u.clock.value=time;u.travel.value=progress;u.weight.value=weight;
    }
    sparkle.uniforms.clock.value=time;sparkle.uniforms.kind.value=front;sparkle.uniforms.ink.value.set(elements[front].color);
    render.render(scene,camera);
    if(!still)wake();
  }
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
    const d=Math.min(devicePixelRatio,1.5);render.setPixelRatio(d);render.setSize(w,h,false);
    sparkle.uniforms.dpr.value=d;camera.aspect=w/h;camera.updateProjectionMatrix();wake();
  }
  const pointer=e=>target.set(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2);
  window.addEventListener('pointermove',pointer,{passive:true});
  const size=new ResizeObserver(resize);size.observe(canvas);
  const view=new IntersectionObserver(([e])=>{inView=e.isIntersecting;if(inView)wake();});view.observe(canvas);
  document.addEventListener('visibilitychange',wake);reduced.addEventListener('change',wake);
  resize();
  return {wake,dispose(){live=false;cancelAnimationFrame(frame);size.disconnect();view.disconnect();
    window.removeEventListener('pointermove',pointer);document.removeEventListener('visibilitychange',wake);reduced.removeEventListener('change',wake);
    textures.forEach(t=>t.dispose());plane.dispose();base.material.dispose();next.material.dispose();grains.dispose();sparkle.dispose();render.dispose();
  }};
}
