import * as T from 'three';

// The ribbons share a curved path but curl around it at different depths.
// Camera travel through their fixed world coordinates produces real parallax.
export function heroWind(){
  const group=new T.Group();
  const clock={value:0},heat={value:0},fade={value:1},aspect={value:1},entry={value:0};
  const geo=new T.PlaneGeometry(1,1,180,12);
  for(let layer=0;layer<6;layer++){
    const mat=new T.ShaderMaterial({
      uniforms:{clock,heat,fade,aspect,entry,layer:{value:layer}},
      transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
      vertexShader:`
        uniform float clock,heat,layer,aspect,entry;
        varying vec2 st;
        void main(){
          st=uv;
          float s=uv.x;
          float wave=clock*.22;
          float theta=s*6.8+layer*.72+wave+entry*.7;
          float span=min(aspect,2.2);
          float x=(s-.46)*7.8*span+.23*sin(theta);
          float cold=.58-1.08*s+.40*sin(s*6.2+wave);
          float warm=-1.02+2.28*s+.35*sin(s*5.7+wave);
          float y=.56+mix(cold,warm,heat)+.48*sin(theta)+.17*cos(s*10.-wave+layer*.18);
          float z=.98*cos(theta)+.75*sin(s*5.-wave)-.35;
          float edge=(uv.y-.5)*(.64+.66*sin(s*3.14));
          y+=edge*(.65+.4*sin(theta)); z+=edge*cos(theta)*1.1;
          gl_Position=projectionMatrix*viewMatrix*vec4(x,y,z,1.);
        }`,
      fragmentShader:`
        uniform float heat,clock,fade,layer;
        varying vec2 st;
        void main(){
          float t=st.y+.065*sin(st.x*16.-clock*.52+layer*.55)+.035*sin(st.x*34.+clock*.38);
          float veil=exp(-12.*pow(t-.5,2.))*smoothstep(0.,.18,st.y)*smoothstep(0.,.18,1.-st.y);
          float fibers=.5+.5*cos(t*162.+1.4*sin(st.x*17.-clock*.61));
          float pulse=.58+.42*sin(st.x*18.-clock*1.6+layer*.72);
          float glow=veil*(.029+.11*pow(fibers,10.))*(.45+.55*pulse);
          glow*=smoothstep(0.,.14,st.x)*smoothstep(0.,.18,1.-st.x)*fade;
          vec3 cool=mix(vec3(.18,.83,.79),vec3(.88,1.,.99),fibers*.7);
          vec3 warm=mix(vec3(1.,.32,.11),vec3(1.,.88,.6),fibers*.7);
          gl_FragColor=vec4(mix(cool,warm,heat),glow);
        }`
    });
    const veil=new T.Mesh(geo,mat);veil.frustumCulled=false;group.add(veil);
  }
  return {group,update(t,mode,ratio,progress,still){
    clock.value=t;aspect.value=ratio;entry.value=progress;
    heat.value=still?Number(mode):T.MathUtils.lerp(heat.value,Number(mode),.07);
    fade.value=1-T.MathUtils.smoothstep(progress,.58,1);
    group.visible=fade.value>.001;
  }};
}
