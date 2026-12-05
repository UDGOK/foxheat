import * as T from 'three';

const steel=new T.MeshStandardMaterial({color:0x52636b,metalness:.86,roughness:.3});
const bronze=new T.MeshStandardMaterial({color:0xbc6840,metalness:.76,roughness:.32});
const light=new T.MeshBasicMaterial({color:0xb8fff0});
function stations(){
  const ring=new T.TorusGeometry(2.18,.09,10,72);
  const bladeShape=new T.Shape();
  bladeShape.moveTo(.26,0);bladeShape.bezierCurveTo(.65,-.08,1.48,-.49,1.98,-.26);
  bladeShape.bezierCurveTo(2.07,-.06,2.02,.16,1.85,.31);
  bladeShape.bezierCurveTo(1.39,.02,.83,.41,.26,.22);bladeShape.closePath();
  const blade=new T.ExtrudeGeometry(bladeShape,{depth:.055,bevelEnabled:true,bevelSegments:2,bevelSize:.024,bevelThickness:.022,steps:1});
  const portal=new T.Group(), rotor=new T.Group();portal.add(rotor);
  for(let i=0;i<9;i++){
    const mesh=new T.Mesh(blade,steel);mesh.rotation.z=i*2*Math.PI/9;rotor.add(mesh);
  }
  const hub=new T.Mesh(new T.SphereGeometry(.31,24,16),bronze);rotor.add(hub);
  for(let i=0;i<5;i++){
    const hoop=new T.Mesh(ring,i===2?bronze:steel);hoop.position.z=-i*.44;portal.add(hoop);
  }
  const segments=new T.CylinderGeometry(2.26,2.26,1.85,48,1,true);
  const barrel=new T.Mesh(segments,new T.MeshStandardMaterial({color:0x415158,metalness:.8,roughness:.4,side:T.DoubleSide}));
  barrel.rotation.x=Math.PI/2;barrel.position.z=-.88;portal.add(barrel);
  for(let i=0;i<8;i++){
    const strip=new T.Mesh(new T.BoxGeometry(.036,.038,1.73),light);
    const a=i*Math.PI/4;strip.position.set(2.14*Math.cos(a),2.14*Math.sin(a),-.9);portal.add(strip);
  }
  return {portal,rotor};
}
export function buildTravel(scene,models){
  const {portal,rotor}=stations();scene.add(portal);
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
  const floors=models[2].children.map(mesh=>({mesh,y:mesh.position.y}));
  const levers=models[4].children.filter(mesh=>mesh.position.z>.55 && mesh.scale.x<.3);
  return function update(p,time,w,h,still,intro){
    const narrow=w<=650;
    // Fixed world placement lets the camera actually cross the fan and its casing.
    portal.position.set(0,narrow?.3:0,2.3);
    portal.visible=!still && p>.27 && p<1.13;
    rotor.rotation.z=time*1.85;
    const phase=still?0:Math.sin(time*1.3);
    for(const [i,f] of flames.children.entries())f.scale.y=still?1:1+.26*Math.sin(time*8.2+i*2);
    for(let i=0;i<15;i++){
      const lane=i%3,t=(Math.floor(i/3)*.2+time*.22)%1;
      transform.position.set(-1.17+t*2.34,-.99+lane*.62+.69*T.MathUtils.smoothstep(t,.25,.75),.04+.48*t);
      transform.updateMatrix();glints.setMatrixAt(i,transform.matrix);
    }
    glints.instanceMatrix.needsUpdate=true;
    const lift=still?0:.5+.5*Math.sin(time*.74);
    for(const {mesh,y} of floors)mesh.position.y=y+lift*.115*Math.max(0,Math.floor((y+1.3)/.67));
    levers.forEach((mesh,i)=>mesh.rotation.x=.14*Math.sin(time*1.5+i*.6));
    scanner.position.y=.78*phase;
    // A direct chapter link gets its own fly-in through the rotor.
    if(intro>0&&p>=.9&&p<=1.1&&!still){
      portal.visible=true;
      portal.position.set(models[0].position.x*.4,models[0].position.y*.4,-4+2.3);
    }
  };
}
