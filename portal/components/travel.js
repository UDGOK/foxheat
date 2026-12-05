import * as T from 'three';

export function buildTravel(scene,models){

  const flames=new T.Group();models[1].add(flames);
  const flameGeo=new T.ConeGeometry(.07,.27,12);
  for(let i=0;i<7;i++){
    const flame=new T.Mesh(flameGeo,new T.MeshBasicMaterial({color:i%2?0x47afff:0x80e1ff,transparent:true,opacity:.82}));
    flame.position.set(-.54+i*.18,-.67,.93);flames.add(flame);
  }
  const glints=new T.InstancedMesh(new T.SphereGeometry(.05,10,8),new T.MeshBasicMaterial({color:0xb4fff1}),15);
  models[3].add(glints);const transform=new T.Object3D();
  const scanner=new T.Mesh(new T.PlaneGeometry(1.45,.043),new T.MeshBasicMaterial({color:0x9fffe8,transparent:true,opacity:.84}));
  models[5].add(scanner);scanner.position.z=.23;

  const levers=models[4].children.filter(mesh=>mesh.position.z>.55 && mesh.scale.x<.3);
  return function update(p,time,w,h,still,intro,raw=p){
    const scrub=i=>still?0:T.MathUtils.smoothstep(raw-i,0,.50);
    const phase=still?0:-1+2*scrub(6);
    for(const [i,f] of flames.children.entries())f.scale.y=still?1:(.7+scrub(2)*1.2)*(1+.20*Math.sin(time*8.2+i*2));
    for(let i=0;i<15;i++){
      const lane=i%3,t=(Math.floor(i/3)*.2+time*.10+scrub(4)*.84)%1;
      transform.position.set(-1.17+t*2.34,-.99+lane*.62+.69*T.MathUtils.smoothstep(t,.25,.75),.04+.48*t);
      transform.updateMatrix();glints.setMatrixAt(i,transform.matrix);
    }
    glints.instanceMatrix.needsUpdate=true;


    levers.forEach((mesh,i)=>mesh.rotation.x=still?0:.65*T.MathUtils.smoothstep(scrub(5),i/levers.length,(i+1)/levers.length));
    scanner.position.y=.78*phase;
  };
}
