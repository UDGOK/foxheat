import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export function studioReflection(renderer){
  const studio=new T.Scene();
  studio.background=new T.Color(.045,.05,.055);
  const cards=[];
  function card(w,h,pos,r,g,b){
    const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(r,g,b),toneMapped:false,side:T.DoubleSide}));
    mesh.position.set(...pos);mesh.lookAt(0,0,0);studio.add(mesh);cards.push(mesh);
  }
  for(let i=0;i<3;i++)card(.9,4,[-4+i*1.2,3.2,3.9],3.5,3.2,2.8);
  card(2,5,[5,.6,1],1.3,1.7,2.2);card(4,1,[1,3,-4],2.4,1.4,.8);
  const generator=new T.PMREMGenerator(renderer),result=generator.fromScene(studio,.008);
  for(const c of cards){c.geometry.dispose();c.material.dispose();}
  generator.dispose();return result;
}

export function buildHandler(scene){
  const root=new T.Group(),fan=new T.Group(),grille=new T.Group(),coil=new T.Group();
  root.add(fan,grille,coil);scene.add(root);
  const steel=new T.MeshStandardMaterial({color:new T.Color(.56,.57,.58),metalness:1,roughness:.26});
  const copper=new T.MeshStandardMaterial({color:new T.Color(.95,.58,.38),metalness:1,roughness:.23});
  const casing=new T.MeshStandardMaterial({color:0x38434b,metalness:.55,roughness:.32});
  const rough=new Uint8Array(128*64*4);
  for(let y=0;y<64;y++)for(let x=0;x<128;x++){
    const i=(y*128+x)*4,v=165+Math.floor(55*(.5+.5*Math.sin(y*1.7+.17*Math.sin(x*.05)))+25*Math.sin(x*.21+y*.77));
    rough.set([v,v,v,255],i);
  }
  const texture=new T.DataTexture(rough,128,64);texture.magFilter=T.LinearFilter;texture.minFilter=T.LinearMipMapLinearFilter;texture.generateMipmaps=true;texture.needsUpdate=true;steel.roughnessMap=texture;
  const bar=new RoundedBoxGeometry(1,1,1,2,.035);
  function beam(parent,x,y,z,w,h,d,material){
    const m=new T.Mesh(bar,material);m.position.set(x,y,z);m.scale.set(w,h,d);parent.add(m);
  }
  for(const group of [grille,coil]){
    for(const side of [-1,1]){
      beam(group,side*1.32,0,0,.10,2.55,.12,casing);
      beam(group,0,side*1.23,0,2.65,.09,.12,casing);
    }
  }
  for(let i=0;i<15;i++)beam(grille,0,(i-7)*.155,0,2.55,.036,.07,steel);
  for(let i=0;i<22;i++)beam(coil,(i-10.5)*.115,0,0,.029,2.35,.38,steel);
  for(let i=0;i<8;i++){
    const y=(i-3.5)*.29;beam(coil,0,y,.23,2.5,.089,.09,copper);
    if(i%2===0){
      const bend=new T.Mesh(new T.TorusGeometry(.145,.046,10,22,Math.PI),copper);
      bend.position.set(1.23,y+.145,.23);bend.rotation.z=-Math.PI/2;coil.add(bend);
    }
  }
  const ring=new T.Mesh(new T.TorusGeometry(1.13,.079,12,80),casing);fan.add(ring);
  const shape=new T.Shape();shape.moveTo(.15,0);shape.bezierCurveTo(.57,-.09,.74,-.34,1.05,-.24);shape.bezierCurveTo(1.12,-.08,1.09,.12,1.01,.24);shape.bezierCurveTo(.62,.13,.38,.39,.16,.15);shape.closePath();
  const rotor=new T.Group();fan.add(rotor);const blade=new T.ExtrudeGeometry(shape,{depth:.04,bevelEnabled:true,bevelThickness:.014,bevelSize:.02,bevelSegments:2});
  for(let i=0;i<8;i++){const m=new T.Mesh(blade,steel);m.rotation.z=i*Math.PI/4;rotor.add(m);}
  const hub=new T.Mesh(new T.SphereGeometry(.23,30,16),copper);hub.scale.z=.6;rotor.add(hub);
  let expansion=.58,yaw=0,firstTime=null;
  return {texture,update(p,t,aspect,narrow,still,spread,turn){
    root.visible=p<.65;if(!root.visible)return;
    if(firstTime===null)firstTime=t;
    const reveal=still?1:T.MathUtils.smoothstep(t-firstTime,0,2.4);
    expansion=still?spread:T.MathUtils.lerp(expansion,spread,.11);
    yaw=still?turn:T.MathUtils.lerp(yaw,turn,.12);
    root.rotation.set(.14,-.72+yaw,.025);
    root.position.set(narrow?0:aspect*1.13,narrow?-.24:.16,-.55);
    root.scale.setScalar(narrow?Math.min(.78,aspect*1.43):1.12);
    grille.position.z=.43+expansion*reveal*1.31;coil.position.z=-.42-expansion*reveal*1.32;
    rotor.rotation.z=t*1.9;
  }};
}
