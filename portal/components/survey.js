import * as T from 'three';
import {equipment} from './equipment';
import {studioReflection} from './air-handler';

export function survey(canvas,id){
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(34,1,.1,30);camera.position.z=6.5;
  const env=studioReflection(renderer);scene.environment=env.texture;
  const sky=new T.HemisphereLight(0xf2fff9,0x485756,2);
  const lamp=new T.DirectionalLight(0xffd8b4,3);lamp.position.set(-3,4,5);scene.add(sky,lamp);
  const {models,fan}=equipment();
  const index=['cooling','heating','maintenance','plumbing','electrical','inspection'].indexOf(id);
  const model=index<0?duct():models[index];scene.add(model);
  const radius={value:-1},origin={value:new T.Vector3(-1.25,-1,.65)};
  const edgeMaterial=new T.ShaderMaterial({uniforms:{radius,origin},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:'varying vec3 world;void main(){vec4 w=modelMatrix*vec4(position,1.);world=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;gl_Position.z-=.00015*gl_Position.w;}',
    fragmentShader:'varying vec3 world;uniform vec3 origin;uniform float radius;void main(){float d=(distance(world,origin)-radius)/.20;float glow=exp(-d*d)+.28*smoothstep(-4.,-1.,d)*(1.-smoothstep(-1.,0.,d));gl_FragColor=vec4(.33,1.,.84,glow);}'});
  const meshes=[];model.traverse(o=>{if(o.isMesh&&!o.isInstancedMesh)meshes.push(o);});
  const shaders=new Set(),edges=[];
  for(const obj of meshes){
    const mat=obj.material;
    if(!shaders.has(mat)&&mat.isMeshStandardMaterial){
      shaders.add(mat);mat.onBeforeCompile=shader=>{
        shader.uniforms.radius=radius;shader.uniforms.origin=origin;
        shader.vertexShader='varying vec3 foxWorld;\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nfoxWorld=(modelMatrix*vec4(transformed,1.)).xyz;');
        shader.fragmentShader='varying vec3 foxWorld; uniform float radius; uniform vec3 origin;\n'+shader.fragmentShader.replace('#include <opaque_fragment>','float band=(distance(foxWorld,origin)-radius)/.2;outgoingLight+=vec3(.08,.55,.38)*exp(-band*band);\n#include <opaque_fragment>');
      };
    }
    const wire=new T.LineSegments(new T.EdgesGeometry(obj.geometry,38),edgeMaterial);obj.add(wire);edges.push(wire);
  }
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');let frame,start=performance.now(),visible=true,angle=0,target=0,stillScan=false;
  function draw(now){
    const t=(now-start)/1000;radius.value=reduced.matches?(stillScan?1.9:-1):t<4?t*1.28-.36:-1;
    for(const edge of edges)edge.visible=radius.value>=0;
    angle=reduced.matches?target:T.MathUtils.lerp(angle,target,.08);
    model.rotation.set(.09,-.36+angle+(reduced.matches?0:.09*Math.sin(now*.00055)),0);
    if(id==='cooling'&&!reduced.matches)fan.rotation.z=now*.0028;
    renderer.render(scene,camera);
    if(visible&&!document.hidden&&!reduced.matches)frame=requestAnimationFrame(draw);
  }
  function refresh(){cancelAnimationFrame(frame);if(visible&&!document.hidden)draw(performance.now());}
  function resize(){const w=canvas.clientWidth,h=canvas.clientHeight;renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();refresh();}
  function move(e){target=((e.clientX-canvas.getBoundingClientRect().left)/canvas.clientWidth-.5)*.9;if(reduced.matches)refresh();}
  const ro=new ResizeObserver(resize);ro.observe(canvas);
  const io=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;refresh();});io.observe(canvas);
  canvas.addEventListener('pointermove',move);document.addEventListener('visibilitychange',refresh);reduced.addEventListener('change',refresh);resize();
  return {scan(){stillScan=!stillScan;start=performance.now();refresh();},dispose(){cancelAnimationFrame(frame);ro.disconnect();io.disconnect();canvas.removeEventListener('pointermove',move);document.removeEventListener('visibilitychange',refresh);reduced.removeEventListener('change',refresh);const resources=new Set();for(const root of new Set([...models,model]))root.traverse(o=>{if(o.geometry)resources.add(o.geometry);if(o.material)resources.add(o.material);});resources.forEach(r=>r.dispose());env.dispose();renderer.dispose();}};
}
function duct(){
  const g=new T.Group(),metal=new T.MeshStandardMaterial({color:0xb2c4c9,metalness:.94,roughness:.31,side:T.DoubleSide});
  const path=new T.CatmullRomCurve3([new T.Vector3(-1.4,-.54,0),new T.Vector3(-.35,-.54,0),new T.Vector3(.22,-.16,0),new T.Vector3(.29,.57,0),new T.Vector3(.85,.84,.48)]);
  const tube=new T.Mesh(new T.TubeGeometry(path,48,.4,36,false),metal);g.add(tube);
  const ring=new T.TorusGeometry(.405,.022,8,36),axis=new T.Vector3(0,0,1);
  for(let i=0;i<=20;i++){const seam=new T.Mesh(ring,metal);seam.position.copy(path.getPointAt(i/20));seam.quaternion.setFromUnitVectors(axis,path.getTangentAt(i/20));g.add(seam);}
  return g;
}
