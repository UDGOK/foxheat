import { MathUtils } from 'three';

// Move the underlying photographic plates independently of the WebGL effects.
// Keeping them in the page also preserves the composition on low-power devices.
export function photographicStage(articles) {
  const plates=articles.map(el=>el.querySelector('.scene-photo'));
  return {
    draw(drift,still,station) {
      for(let i=0;i<plates.length;i++){
        if(Math.abs(station-i-1)>1.2)continue;
        const distance=MathUtils.clamp(station-i-1,-1,1);
        const x=still?0:drift.x*5;
        const y=still?0:distance*17+drift.y*3;
        plates[i].style.transform='translate3d('+x+'px,'+y+'px,0) scale('+(still?1:1.065+distance*.02)+')';
      }
    },
  };
}
