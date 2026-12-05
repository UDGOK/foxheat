import * as T from 'three';

// Each photographic plate shares the CSS fallback's crop. The shader adds
// depth-dependent camera travel and localized air refraction before the grade.
const vertexShader = `
varying vec2 uvPlate;
uniform vec4 bounds;
void main() {
  uvPlate=uv;
  gl_Position=vec4(bounds.xy + position.xy*bounds.zw, .999, 1.);
}`;
const fragmentShader = `
uniform sampler2D plate;
uniform vec2 crop, drift;
uniform float seconds, chapter, motion;
varying vec2 uvPlate;
void main(){
  vec2 uv=(uvPlate-vec2(.55,.5))*crop+vec2(.55,.5);
  float foreground=smoothstep(.12,.92,uv.x)*(.45+.55*(1.-uv.y));
  uv=(uv-.5)*.965+.5+drift*(.003+.009*foreground)*motion;
  float heat=1.-smoothstep(.0,.18,abs(chapter-1.));
  float burner=exp(-12.*pow(uv.x-.6,2.)-32.*pow(uv.y-.48,2.));
  uv.x+=heat*burner*motion*.0028*(sin(uv.y*72.-seconds*6.)+.4*sin(uv.x*47.+uv.y*91.-seconds*9.));
  vec3 col=texture2D(plate,uv).rgb;
  col*=1.+heat*burner*motion*.042*(sin(seconds*8.)+.4*sin(seconds*13.3));
  gl_FragColor=vec4(col,1.);
  #include <colorspace_fragment>
}`;

export function photographicStage(articles){
  const scene=new T.Scene(),camera=new T.Camera();
  const geometry=new T.PlaneGeometry(2,2);
  const exposures=articles.map((el,index)=>{
    const img=el.querySelector('.scene-photo');
    const texture=new T.Texture(img);texture.colorSpace=T.SRGBColorSpace;
    texture.minFilter=T.LinearFilter;texture.generateMipmaps=false;
    const uniforms={plate:{value:texture},bounds:{value:new T.Vector4()},crop:{value:new T.Vector2()},drift:{value:new T.Vector2()},seconds:{value:0},chapter:{value:index},motion:{value:1}};
    const mat=new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,depthWrite:false,depthTest:false});
    const mesh=new T.Mesh(geometry,mat);mesh.frustumCulled=false;mesh.visible=false;scene.add(mesh);
    const upload=()=>{if(img.naturalWidth)texture.needsUpdate=true;};
    img.addEventListener('load',upload);upload();
    return {el,img,texture,mat,mesh,uniforms,upload};
  });
  return {
    draw(renderer,w,h,time,drift,still,station){
      for(let i=0;i<exposures.length;i++){
        const {el,img,mesh,uniforms:u}=exposures[i];
        mesh.visible=Math.abs(station-i-1)<1.2&&img.complete&&img.naturalWidth>0&&!el.classList.contains('inspecting');
        if(!mesh.visible)continue;
        const rect=img.getBoundingClientRect(),aspect=rect.width/rect.height,photo=img.naturalWidth/img.naturalHeight;
        u.bounds.value.set((rect.left+rect.width/2)*2/w-1,1-(rect.top+rect.height/2)*2/h,rect.width/w,rect.height/h);
        u.crop.value.set(Math.min(1,aspect/photo),Math.min(1,photo/aspect));
        u.drift.value.set(drift.x,drift.y+T.MathUtils.clamp(rect.top/h,-1,1));
        u.seconds.value=time;u.motion.value=still?0:1;
      }
      renderer.render(scene,camera);
    },
    dispose(){geometry.dispose();for(const e of exposures){e.img.removeEventListener('load',e.upload);e.texture.dispose();e.mat.dispose();}}
  };
}
