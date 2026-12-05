import {useEffect,useState} from 'react';

export default function useFlight(){
  const [playing,setPlaying]=useState(false);
  useEffect(()=>{
    if(!playing)return;
    const stops=[document.querySelector('.opening'),...document.querySelectorAll('.chapter')];
    let frame,last,elapsed=0;
    let index=stops.findIndex(el=>el.getBoundingClientRect().top>innerHeight*.12);
    if(index<0)index=0;
    let origin=scrollY;
    const smooth=t=>t*t*(3-2*t);
    function tick(now){
      if(last!==undefined)elapsed+=now-last;
      last=now;
      const destination=stops[index].getBoundingClientRect().top+scrollY;
      window.scrollTo({top:origin+(destination-origin)*smooth(Math.min(1,elapsed/3000)),behavior:'instant'});
      if(elapsed>=6300){
        if(index===stops.length-1){setPlaying(false);return;}
        origin=scrollY;index++;elapsed=0;
      }
      frame=requestAnimationFrame(tick);
    }
    const stop=()=>setPlaying(false);
    const key=e=>{if(['Escape','PageDown','PageUp','ArrowDown','ArrowUp','Home','End',' '].includes(e.key))stop();};
    const hide=()=>{if(document.hidden)stop();};
    const click=e=>{if(e.target.closest('a,button,input')&&!e.target.closest('.flight-control,.explore,.play-from'))stop();};
    window.addEventListener('wheel',stop,{passive:true});window.addEventListener('touchstart',stop,{passive:true});
    window.addEventListener('keydown',key);document.addEventListener('click',click);document.addEventListener('visibilitychange',hide);
    frame=requestAnimationFrame(tick);
    return ()=>{cancelAnimationFrame(frame);window.removeEventListener('wheel',stop);window.removeEventListener('touchstart',stop);window.removeEventListener('keydown',key);document.removeEventListener('click',click);document.removeEventListener('visibilitychange',hide);};
  },[playing]);
  return [playing,setPlaying];
}
