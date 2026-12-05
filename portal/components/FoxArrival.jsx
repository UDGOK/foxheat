import {useEffect,useRef,useState} from 'react';

function useFullscreen(){
  const [available,setAvailable]=useState(false),[active,setActive]=useState(false),[notice,setNotice]=useState('');
  useEffect(()=>{
    const sync=()=>{
      setAvailable(!!(document.fullscreenEnabled||document.webkitFullscreenEnabled));
      setActive(!!(document.fullscreenElement||document.webkitFullscreenElement));
    };
    sync();document.addEventListener('fullscreenchange',sync);document.addEventListener('webkitfullscreenchange',sync);
    return ()=>{document.removeEventListener('fullscreenchange',sync);document.removeEventListener('webkitfullscreenchange',sync);};
  },[]);
  async function toggle(){
    setNotice('');
    try{
      const root=document.documentElement;
      if(document.fullscreenElement||document.webkitFullscreenElement)await (document.exitFullscreen||document.webkitExitFullscreen).call(document);
      else await (root.requestFullscreen||root.webkitRequestFullscreen).call(root);
    }catch{setNotice('Fullscreen is unavailable in this browser view.');}
  }
  return {available,active,toggle,notice};
}

export function FullscreenControl(){
  const {available,active,toggle,notice}=useFullscreen();
  return available?<><button type="button" onClick={toggle} aria-pressed={active}>{active?'Exit fullscreen':'Fullscreen'}</button>{notice&&<span className="fox-screen-note" role="status">{notice}</span>}</>:null;
}

export default function FoxArrival(){
  const dialog=useRef(null),mark=useRef(null),eye=useRef(null),end=useRef(null);
  const {available,active,toggle,notice}=useFullscreen();
  useEffect(()=>{
    const root=document.documentElement,box=dialog.current;
    if(root.dataset.foxArrival!=='pending')return;
    if(!box.showModal){delete root.dataset.foxArrival;return;}
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    let frame,done=false,start=0;
    function close(){
      if(done)return;done=true;cancelAnimationFrame(frame);
      if(box.open)box.close();
      delete root.dataset.foxArrival;
    }
    end.current=close;
    const skip=()=>close();
    try{box.showModal();}catch{close();return;}
    root.dataset.foxArrival='playing';
    try{sessionStorage.setItem('fox-arrival-seen','1');}catch{}
    const limit=setTimeout(close,6800);
    const onload=()=>{
      if(done||start)return;
      start=performance.now();box.dataset.ready='true';
      let previous=start,elapsed=0;
      const step=now=>{
        // Keep the wink visible when a slow frame interrupts the opening.
        elapsed+=Math.min(Math.max(0,now-previous),64);previous=now;
        const amount=elapsed<740?0:elapsed<970?(elapsed-740)/230:elapsed<1160?1:Math.max(0,1-(elapsed-1160)/270);
        const sprite=Math.round(11*(.5-.5*Math.cos(Math.PI*amount)));
        eye.current.style.backgroundPositionX=(sprite*100/11)+'%';
        eye.current.style.opacity=sprite?1:0;
        if(elapsed>=2100)box.dataset.departing='true';
        if(elapsed>=2620)close();else frame=requestAnimationFrame(step);
      };
      frame=requestAnimationFrame(step);
    };
    const img=mark.current;img.addEventListener('load',onload);img.addEventListener('error',skip);
    if(img.complete){if(img.naturalWidth)onload();else close();}
    box.addEventListener('cancel',skip);reduced.addEventListener('change',skip);
    window.addEventListener('pagehide',skip);
    return ()=>{close();clearTimeout(limit);img.removeEventListener('load',onload);img.removeEventListener('error',skip);box.removeEventListener('cancel',skip);reduced.removeEventListener('change',skip);window.removeEventListener('pagehide',skip);end.current=null;};
  },[]);
  return <dialog ref={dialog} className="fox-arrival" aria-label="Fox Heat & Air opening animation">
    <div className="fox-arrival-center"><div className="fox-emblem" aria-hidden="true"><img ref={mark} src="/fox-mark.webp" alt="" width="768" height="768"/><span ref={eye} className="fox-eyelid"/></div>
    <p>FOX <span>HEAT &amp; AIR</span></p></div>
    <div className="fox-arrival-actions">{available&&!active&&<button type="button" onClick={toggle}>Enter fullscreen</button>}<button type="button" onClick={()=>end.current?.()}>Skip intro</button>{notice&&<span role="status">{notice}</span>}</div>
  </dialog>;
}
