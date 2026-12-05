import * as T from 'three';

export function airCurrent(){
  // A translucent ribbon twists through world space. Its soft edges,
  // wandering filaments and moving highlights are evaluated on the GPU.
  const geometry=new T.PlaneGeometry(1,1,128,1);
  const uniforms={clock:{value:0},eye:{value:0},warmth:{value:0},strength:{value:1}};
  const material=new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,
    vertexShader:`
      uniform float clock,eye,warmth;
      varying vec2 flowUV;
      void main(){
        flowUV=uv;
        float z=eye-1.8-uv.x*17.;
        float phase=z*.49+clock*.17;
        float x=1.7*sin(phase*.71)+.65*cos(phase*1.24)+.68;
        float y=.59*cos(phase*1.13)-.52+.23*sin(z*.84+clock*.21)+warmth*.3;
        float edge=(uv.y-.5)*(.55+.38*uv.x);
        vec3 world=vec3(x+edge*cos(phase*.88),y+edge*(.6+.4*sin(phase)),z);
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:`
      uniform float clock,warmth,strength;
      varying vec2 flowUV;
      void main(){
        float s=flowUV.x,t=flowUV.y;
        float bend=.12*sin(s*13.-clock*.54)+.06*sin(s*35.+clock*.3);
        float body=exp(-15.*pow(t-.5-bend,2.));
        float thread=.5+.5*sin((t+bend)*87.+2.8*sin(s*15.-clock*.64)+sin(s*41.+clock*.19));
        float plume=.61+.39*sin(s*29.-clock*1.56+sin(s*9.));
        float a=body*(.028+.19*pow(thread,8.))*plume*smoothstep(0.,.12,s)*(1.-smoothstep(.79,1.,s))*strength;
        gl_FragColor=vec4(mix(vec3(.54,.89,.87),vec3(.99,.66,.39),warmth),a);
      }`
  });
  const mesh=new T.Mesh(geometry,material);mesh.frustumCulled=false;
  return {mesh,uniforms};
}
