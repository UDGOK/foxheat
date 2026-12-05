import * as T from 'three';

const ease=(value,a,b)=>T.MathUtils.smoothstep(value,a,b);
const clamp=T.MathUtils.clamp;
const colors=[0x8ff8df,0x96e7ff,0xff965d,0xe3bf86,0x7bdbd7,0xc4b4ff,0x94f5bc];

// A chapter begins with an establishing shot. The first half of its scroll
// opens the equipment; the second half carries the lens to the next station.
export function scrollScenes(anchors,models){
  const rest=group=>group.children.map(mesh=>({mesh,at:mesh.position.clone()}));
  const grille=rest(models[0]).filter(({at})=>Math.abs(at.z-.84)<.01);
  const rings=rest(models[0]).filter(({at})=>Math.abs(at.z-.73)<.01);
  const coils=rest(models[1]).filter(({mesh})=>mesh.geometry?.type==='TubeGeometry');
  const floors=rest(models[2]);
  const pipes=rest(models[3]).filter(({mesh})=>mesh.geometry?.type==='TubeGeometry');
  const switches=rest(models[4]).filter(({at})=>at.z>.4);
  const marks=rest(models[5]).filter(({at,mesh})=>mesh.geometry?.type==='TubeGeometry'||(at.z>.16&&at.z<.19));
  const tint=new T.Color(),other=new T.Color();
  return function pose(raw,still,camera,rim){
    const station=Math.min(6,Math.floor(raw));
    const local=clamp(raw-station,0,1);
    const reveal=still?0:ease(local,0,.5);
    const exit=still?0:ease(local,.48,1);
    const travel=station+(station===6?0:exit);
    const push=still?0:reveal*(1-exit);
    const arc=Math.sin(exit*Math.PI);
    camera.position.z=7-travel*10-push*(station===0?2.3:1.45);
    camera.position.x=arc*(station%2?-.9:.72)+push*.23;
    camera.position.y=arc*.36+push*.13;
    camera.rotation.set(-arc*.055,-arc*.13,arc*.033);
    const lens=42+arc*13-push*5;
    if(Math.abs(camera.fov-lens)>.01){camera.fov=lens;camera.updateProjectionMatrix();}
    rim.color.copy(tint.setHex(colors[station]).lerp(other.setHex(colors[Math.min(6,station+1)]),exit));
    for(const [i,node] of anchors.entries()){
      if(i===station||node.dataset.scrubActive==='true'){
        const fraction=i===station?local:0;
        node.dataset.scrubActive=String(i===station);
        node.style.setProperty('--reveal',String(still?0:ease(fraction,0,.5)));
        node.style.setProperty('--chapter-progress',String(fraction));
      }
    }
    const amount=i=>still?0:ease(raw-i,0,.50)*(1-ease(raw-i,.75,1));
    const cool=amount(1),heat=amount(2),building=amount(3),water=amount(4),power=amount(5),scan=amount(6);
    for(const {mesh,at} of grille)mesh.position.set(at.x-.52*cool,at.y,at.z+1.05*cool);
    for(const {mesh,at} of rings)mesh.position.z=at.z+.48*cool;
    for(const {mesh,at} of coils)mesh.position.set(at.x+.38*heat,at.y,at.z+.92*heat);
    for(const {mesh,at} of floors)mesh.position.y=at.y+building*(Math.floor((at.y+1.31)/.67)-1.5)*.37;
    pipes.forEach(({mesh,at},i)=>mesh.position.set(at.x,at.y+(i-1)*.34*water,at.z+(i-1)*.55*water));
    for(const {mesh,at} of switches)mesh.position.set(at.x+Math.sign(at.x)*power*.31,at.y,at.z+power*(at.z>.55?.92:.45));
    for(const {mesh,at} of marks)mesh.position.z=at.z+scan*.46;
    return {travel,reveal:push,station};
  };
}
