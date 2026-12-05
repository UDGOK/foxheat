import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export function equipment() {
  const metal = new T.MeshStandardMaterial({color:0x83938f,metalness:.7,roughness:.29});
  const dark = new T.MeshStandardMaterial({color:0x19282c,metalness:.55,roughness:.38});
  const copper = new T.MeshStandardMaterial({color:0xcb7944,metalness:.65,roughness:.3});
  const mint = new T.MeshStandardMaterial({color:0x8effdf,emissive:0x25a68e,emissiveIntensity:.85});
  const box = new RoundedBoxGeometry(1,1,1,2,.035);
  const cylinder = new T.CylinderGeometry(1,1,1,48);
  function part(parent, geo, mat, x,y,z,w,h,d) {
    const mesh = new T.Mesh(geo,mat);
    mesh.position.set(x,y,z);mesh.scale.set(w,h,d);parent.add(mesh);return mesh;
  }
  function pipe(parent, coords, mat, radius) {
    const path = new T.CatmullRomCurve3(coords.map(v=>new T.Vector3(...v)));
    parent.add(new T.Mesh(new T.TubeGeometry(path,44,radius,10,false),mat));
  }
  const models=Array.from({length:6},()=>new T.Group());
  const [ac,heat,building,water,panel,inspection]=models;
  part(ac,box,dark,0,0,0,2.3,2.4,1.25);
  const fan=new T.Group();fan.position.z=.72;ac.add(fan);
  const ring = new T.TorusGeometry(.89,.065,12,72);
  part(ac,ring,metal,0,0,.73,1,1,1);
  for(let i=0;i<7;i++){
    const blade=new T.Group();fan.add(blade);blade.rotation.z=i*Math.PI*2/7;
    part(blade,new T.SphereGeometry(1,16,10),metal,.12,.46,0,.21,.43,.065).rotation.z=-.45;
  }
  part(fan,new T.SphereGeometry(.18),copper,0,0,.06,1,1,.6);
  for(let i=-4;i<=4;i++)part(ac,box,metal,0,i*.19,.84,2*Math.sqrt(.85**2-(i*.19)**2),.022,.026);
  part(heat,box,metal,0,0,0,1.7,2.6,1.15);
  part(heat,box,dark,0,-.15,.6,1.46,1.86,.08);
  for(let i=0;i<6;i++)pipe(heat,[[-.52,-.82+i*.24,.68],[-.6,-.7+i*.24,.83],[.44,-.7+i*.24,.83],[.53,-.62+i*.24,.69]],copper,.069);
  part(heat,cylinder,metal,.43,1.48,0,.22,.4,.22);
  for(let i=0;i<4;i++){
    part(building,box,metal,0,-1+i*.67,0,2.6,.1,1.65);
    part(building,box,dark,0,-.7+i*.67,0,2.43,.52,1.47);
    for(let col=0;col<5;col++)part(building,box,mint,-.94+col*.47,-.72+i*.67,.746,.32,.27,.025);
  }
  part(building,box,metal,0,1.34,0,2.63,.14,1.65);
  for(let i=0;i<3;i++)pipe(water,[[-1.22,-1+i*.62,-.23],[-.65,-1+i*.62,-.23],[-.46,-.62+i*.62,.1],[.25,-.62+i*.62,.1],[.45,-.29+i*.62,.32],[1.22,-.29+i*.62,.32]],i===1?metal:copper,.13);
  const wheel=part(water,ring,mint,0,.26,.48,.32,.32,.32);
  part(wheel,box,metal,0,0,0,1.65,.12,.12);
  part(panel,box,metal,0,0,0,1.83,2.65,.7);
  part(panel,box,dark,0,0,.38,1.64,2.43,.07);
  for(let i=0;i<7;i++)for(const side of [-1,1]){
    part(panel,box,metal,side*.4,-.9+i*.30,.45,.57,.23,.16);
    part(panel,box,i%3===0?mint:dark,side*.4,-.9+i*.30,.56,.22,.14,.13);
  }
  part(inspection,box,metal,0,0,0,1.65,2.5,.15);
  part(inspection,box,dark,0,0,.1,1.48,2.33,.08);
  part(inspection,box,copper,0,1.13,.18,.65,.26,.13);
  for(let i=0;i<4;i++){
    const y=.68-i*.46;pipe(inspection,[[-.59,y,.18],[-.49,y-.09,.18],[-.31,y+.12,.18]],mint,.032);
    part(inspection,box,metal,.17,y,.17,.66,.055,.04);
  }
  // Thin stamped fins and mounting hardware catch the softbox reflections.
  const finSet=new T.InstancedMesh(box,metal,34);
  const transform=new T.Object3D();
  for(let i=0;i<34;i++){
    transform.position.set(-1.165,-1.04+i*.062,0);
    transform.scale.set(.045,.019,1.1);transform.updateMatrix();
    finSet.setMatrixAt(i,transform.matrix);
  }
  ac.add(finSet);
  const fastener=new T.CylinderGeometry(.038,.038,.019,6);
  for(const [unit,w,h,z] of [[ac,1.04,1.08,.64],[heat,.74,1.13,.59],[panel,.80,1.20,.39]]){
    for(const x of [-w,w])for(const y of [-h,h]){
      part(unit,fastener,metal,x,y,z,1,1,1).rotation.x=Math.PI/2;
    }
  }
  for(let i=0;i<3;i++){
    part(building,box,metal,-.72+i*.62,1.5,0,.48,.22,.45);
    const union=new T.CylinderGeometry(.19,.19,.18,6);
    for(const x of [-.91,.92])part(water,union,metal,x,(x<0?-1:-.29)+i*.62,x<0?-.23:.32,1,1,1).rotation.z=Math.PI/2;
  }
  return {models,fan};
}
