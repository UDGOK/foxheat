import * as T from 'three';

// An original architectural model for the opening shot. The air route and
// buildings share a coordinate system so the route stays aligned while scrolling.
export function neighborhood(){
  const town=new T.Group(),cube=new T.BoxGeometry(1,1,1),dummy=new T.Object3D();
  const batches=new Map();
  function block(color,x,y,z,w,h,d,yaw=0){
    dummy.position.set(x,y,z);dummy.scale.set(w,h,d);dummy.rotation.set(0,yaw,0);dummy.updateMatrix();
    if(!batches.has(color))batches.set(color,[]);
    batches.get(color).push(dummy.matrix.clone());
  }
  const slate=0x34494a, zinc=0x73928a,limestone=0xa7b6a8,glass=0x254441,window=0xcead77;
  // Sidewalks, setbacks and street crossings are deliberately left open.
  for(let row=0;row<3;row++)for(let col=0;col<4;col++){
    const x=(col-1.5)*1.73,z=(row-1)*1.72,n=row*4+col;
    const floors=1+(n*7%4),h=.22+floors*.18,w=.96+(n%3)*.08,d=.8+(n%2)*.16;
    block(slate,x,-.06,z,1.49,.12,1.47);
    block(limestone,x,h/2,z,w,h,d);
    block(zinc,x,h+.025,z,w+.07,.07,d+.07);
    block(slate,x+.14,h+.12,z-.09,.29,.15,.25);
    for(let f=0;f<floors;f++){
      const wy=.16+f*.18;
      block(glass,x,wy,z+d/2+.008,w*.88,.085,.015);
      for(let j=0;j<4;j++)block((j+n+f)%4===0?window:zinc,x+(j-1.5)*w*.22,wy,z+d/2+.019,.037,.09,.013);
      block(glass,x+w/2+.008,wy,z,.015,.085,d*.80);
    }
  }
  block(0x213435,0,-.15,0,7.18,.13,5.42);
  for(const [color,matrices] of batches){
    const material=new T.MeshStandardMaterial({color,roughness:.62,metalness:.19});
    const mesh=new T.InstancedMesh(cube,material,matrices.length);
    matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));town.add(mesh);
  }
  const curve=new T.CatmullRomCurve3([
    [-4.5,.05,.85],[-2.8,.08,.85],[-1.73,.18,.80],[-1.68,1.05,.05],[-.84,1.25,-.18],
    [0,1.05,.65],[.48,.38,.85],[1.44,.55,.84],[1.88,1.45,-.08],[2.65,1.55,-.68],[3.7,1.72,-1.7],[4.2,2.2,-3.1]
  ].map(pt=>new T.Vector3(...pt)),false,'centripetal');
  const pathUniforms={phase:{value:0},heat:{value:0}};
  function tube(radius,halo){
    const geometry=new T.TubeGeometry(curve,150,radius,8,false);
    const material=new T.ShaderMaterial({uniforms:{...pathUniforms,halo:{value:halo}},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:'varying vec2 pathUV;void main(){pathUV=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:`varying vec2 pathUV;uniform float phase,heat,halo;
        void main(){float v=fract(pathUV.x*2.-phase);float pulse=exp(-24.*v*v);vec3 color=mix(vec3(.13,.95,.71),vec3(1.,.42,.14),heat);
        gl_FragColor=vec4(mix(color,vec3(1.),pulse*.6),(.30+.68*pulse)*halo);}`});
    town.add(new T.Mesh(geometry,material));
  }
  tube(.022,1.);tube(.059,.15);
  const keyframes=new T.Vector3();
  const marker=new T.Mesh(new T.SphereGeometry(.050,12,8),new T.MeshBasicMaterial({color:0xe6fff5}));town.add(marker);
  return {town,update(t,p,aspect,narrow,mode,drift,still){
    town.visible=p<.96;if(!town.visible)return;
    const travel=T.MathUtils.smoothstep(p,.02,.90);
    const fit=narrow?Math.min(.63,aspect*1.15):Math.min(.96,aspect*.62);
    town.scale.setScalar(fit*(1+.28*travel));
    town.position.set((narrow?.03:1.12*aspect)*(1-travel), (narrow?-.59:-.66)-travel*2.35,-1.6+travel*.85);
    town.rotation.set(.49+travel*.24+(still?0:drift.y*.045),-.59+travel*.89+(still?0:drift.x*.075),-.025);
    pathUniforms.phase.value=t*.22+travel*1.65;
    pathUniforms.heat.value=still?Number(mode):T.MathUtils.lerp(pathUniforms.heat.value,Number(mode),.09);
    curve.getPointAt((t*.11+.25+travel*.65)%1,keyframes);marker.position.copy(keyframes);
  }};
}
