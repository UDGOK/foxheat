import * as T from 'three';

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
