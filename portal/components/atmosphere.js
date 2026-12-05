import * as T from 'three';

// Each strand is a camera-facing strip along a three-dimensional closed current.
// The same path carries the smaller, faster particles.
const pathGLSL=`
uniform float time,profile,prior,morph,scroll,spread;
uniform vec2 lean;
const float TAU=6.2831853;
vec3 form(float u,float strand,float shape){
  float a=u*TAU;
  float f=strand-.5;
  float phi=a*(2.+mod(shape,3.))+strand*3.6+time*.24;
  float r=1.16+.21*cos(a*3.-time*.38+shape)+.10*sin(a*5.+shape)+f*.32;
  vec3 p=vec3(r*cos(a),r*sin(a),.45*sin(2.*a+shape*.55));
  p+=vec3(cos(a)*cos(phi),sin(a)*cos(phi),sin(phi))*(.19+.45*spread+f*.45);
  p.x+=.27*cos(2.*a+time*.23);
  p.y+=.17*sin(3.*a-time*.32+shape);
  if(shape==2.||shape==9.){
    // Rising thermal plume, tightening toward its source.
    float r2=.26+.70*u+.22*f+.16*sin(2.*a-time*.6);
    float spin=a*1.65+strand*2.6+time*.35;
    p=vec3(r2*cos(spin),2.75*(u-.5)+f*.42,r2*sin(spin));
  }else if(shape==3.||shape==5.||shape==8.){
    // An open current doubles back through depth like air along a duct.
    float v=a+time*.24+shape*.4;
    p=vec3((u-.5)*3.0,.64*sin(v)+f*.63,.78*sin(v*1.8+strand*1.7));
    p.yz+=vec2(cos(v*2.+strand*3.),sin(v*2.+strand*3.))*(.19+spread*.54);
  }else if(shape==4.||shape==7.){
    // Parallel air layers pass over one another like a building section.
    p=vec3(1.20*cos(a),f*1.85+.26*sin(a*3.+time*.52+strand*4.),.94*sin(a));
    p.xz*=1.+.22*cos(strand*6.+time*.41)+spread*.21;
  }else if(shape==6.){
    p.x+=.28*sin(4.*a+strand*3.+time*.7);p.z+=.37*cos(3.*a-time*.4);
  }
  float tilt=.32+shape*.10+scroll*.56+lean.y*.23;
  p.yz=mat2(cos(tilt),-sin(tilt),sin(tilt),cos(tilt))*p.yz;
  float turn=.45*sin(time*.16+shape)+scroll*.79+lean.x*.36;
  p.xz=mat2(cos(turn),-sin(turn),sin(turn),cos(turn))*p.xz;
  p.xy=mat2(.94,.342,-.342,.94)*p.xy;
  return p;
}
vec3 wind(float u,float strand){
  vec3 current=form(u,strand,profile);
  if(morph>=1.)return current;
  return mix(form(u,strand,prior),current,smoothstep(0.,1.,morph));
}`;
const palettes={
  services:[0x4effce,0xd6fff5],cooling:[0x21dacc,0xc1faff],heating:[0xff621c,0xffd298],
  'duct-cleaning':[0x5ae8be,0xe0ffa3],maintenance:[0x75a3ed,0xb9f8eb],plumbing:[0x008fbd,0x80ffed],
  electrical:[0xa788ff,0xffd196],inspection:[0x73ffad,0x9cd8ff],about:[0x60cb9c,0xffca8d],
  contact:[0xff8847,0xffe7b9],stories:[0x6cc5d4,0xeac9fa]
};
export function atmosphere(canvas,initial){
  const gl=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'});
  const scene=new T.Scene(),cam=new T.PerspectiveCamera(36,1,.1,40);
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const uniforms={time:{value:0},profile:{value:0},prior:{value:0},morph:{value:1},scroll:{value:0},spread:{value:.12},lean:{value:new T.Vector2()},ink:{value:new T.Color()},lightInk:{value:new T.Color()}};
  const positions=[],indices=[];
  const strands=90,steps=164;
  for(let k=0;k<strands;k++){
    for(let i=0;i<=steps;i++){
      const base=positions.length/3;
      positions.push(i/steps,k/(strands-1),-1,i/steps,k/(strands-1),1);
      if(i<steps)indices.push(base,base+1,base+2,base+1,base+3,base+2);
    }
  }
  function shader(vertex,fragment){
    return new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,vertexShader:pathGLSL+vertex,fragmentShader:fragment});
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));geo.setIndex(indices);
  const silk=new T.Mesh(geo,shader(`
    varying vec3 weave;
    void main(){
      float u=position.x,k=position.y;
      vec3 v=wind(u,k);
      vec3 tangent=normalize(wind(u+.0008,k)-v);
      vec3 facing=normalize(cross(tangent,cameraPosition-v));
      float width=.005+.015*pow(.5+.5*sin(k*41.),5.);
      v+=facing*position.z*width;
      weave=vec3(u,k,position.z);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(v,1.);
    }`,`
    varying vec3 weave;uniform float time;uniform vec3 ink,lightInk;
    void main(){
      float core=exp(-4.*weave.z*weave.z);
      float bands=.5+.5*cos(weave.x*18.85-time*1.7+weave.y*4.);
      float wave=.5+.5*sin(weave.x*6.283+weave.y*4.-time*.36);
      vec3 color=mix(ink,lightInk,pow(bands,3.)*.9);
      gl_FragColor=vec4(color,(.10+.38*core)*(.32+.68*wave)*(.52+.48*bands));
    }`));
  silk.frustumCulled=false;scene.add(silk);
  const dustGeo=new T.BufferGeometry(),seeds=[];
  for(let i=0;i<600;i++)seeds.push((i*.618034)%1,(i*.754877)%1,(i*.414214)%1);
  dustGeo.setAttribute('position',new T.Float32BufferAttribute(seeds,3));
  const dust=new T.Points(dustGeo,shader(`
    varying float intensity;
    void main(){
      float u=fract(position.x+time*(.038+.033*position.z));
      vec3 p=wind(u,position.y);
      p+=vec3(cos(u*26.+position.z*19.),sin(u*31.+position.x*23.),sin(position.y*21.))*.14;
      vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;
      gl_PointSize=clamp(12./-mv.z,1.,4.);intensity=.29+.6*position.z;
    }`,`uniform vec3 lightInk; varying float intensity;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(lightInk,(1.-smoothstep(.15,1.,r))*intensity);}`));
  dust.frustumCulled=false;scene.add(dust);
  const aim=new T.Vector2();let frame,stamp=0,clock=0,paused=false,visible=true,open=false;
  function draw(ms){
    const dt=stamp?Math.min(.1,(ms-stamp)/1000):0;stamp=ms;
    if(!paused&&!motion.matches)clock+=dt;
    uniforms.morph.value=Math.min(1,uniforms.morph.value+dt*1.4);
    uniforms.time.value=clock;uniforms.spread.value=open?.95:.14+.12*Math.sin(clock*.72);
    uniforms.lean.value.lerp(aim,motion.matches?1:.10);
    uniforms.scroll.value=motion.matches?0:Math.min(1,scrollY/Math.max(1,innerHeight));
    cam.position.z=(cam.aspect<.85?6.35/cam.aspect*.85:6.35)-uniforms.scroll.value*.70;
    gl.render(scene,cam);
    if(visible&&!document.hidden&&!motion.matches&&!paused)frame=requestAnimationFrame(draw);
  }
  function refresh(){cancelAnimationFrame(frame);stamp=0;if(visible&&!document.hidden)draw(performance.now());}
  function resize(){const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;gl.setPixelRatio(Math.min(devicePixelRatio,1.5));gl.setSize(w,h,false);cam.aspect=w/h;cam.updateProjectionMatrix();refresh();}
  function move(e){const rect=canvas.getBoundingClientRect();aim.set((e.clientX-rect.left)/rect.width*2-1,1-(e.clientY-rect.top)/rect.height*2);if(paused||motion.matches)refresh();}
  function select(id){const pair=palettes[id]||palettes.services;uniforms.ink.value.setHex(pair[0]);uniforms.lightInk.value.setHex(pair[1]);const next=Math.max(0,Object.keys(palettes).indexOf(id));uniforms.prior.value=uniforms.profile.value;uniforms.profile.value=next;uniforms.morph.value=stamp&&!motion.matches&&!paused&&uniforms.prior.value!==next?0:1;refresh();}
  const ro=new ResizeObserver(resize);ro.observe(canvas);
  const io=new IntersectionObserver(([e])=>{visible=e.isIntersecting;refresh();});io.observe(canvas);
  canvas.addEventListener('pointermove',move);document.addEventListener('visibilitychange',refresh);motion.addEventListener('change',refresh);
  select(initial);resize();
  return {select,expand(value){open=value;refresh();},pause(value){paused=value;refresh();},dispose(){
    cancelAnimationFrame(frame);ro.disconnect();io.disconnect();canvas.removeEventListener('pointermove',move);document.removeEventListener('visibilitychange',refresh);motion.removeEventListener('change',refresh);
    geo.dispose();silk.material.dispose();dustGeo.dispose();dust.material.dispose();gl.dispose();
  }};
}
