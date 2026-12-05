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

// Fit the eyelids to the dark facet in the original 450-unit logo coordinates.
// Compress only that facet. The orange brow and cheek stretch to meet it.
const edge=[[254,274,274],[257,267,272],[260,259,270],[266,248,267],[272,242,265],[284,237,261],[299,231,258],[314,226,254],[320,224,246],[329,221,234],[338,217,223],[344,214,214]];
function animateEye(image,canvas,amount){
  const ctx=canvas.getContext('2d');
  if(!ctx)return;
  const unit=image.naturalWidth/450;
  ctx.clearRect(0,0,canvas.width,canvas.height);
  if(amount<=0)return;
  const left=253,top=201,strip=1;
  let j=0;
  for(let x=254;x<344;x+=strip){
    while(j<edge.length-2&&x>=edge[j+1][0])j++;
    const a=edge[j],b=edge[j+1],u=(x-a[0])/(b[0]-a[0]);
    const upper=a[1]+(b[1]-a[1])*u,lower=a[2]+(b[2]-a[2])*u;
    const low=lower+5,high=upper-10,fold=(lower-upper)*amount;
    const upperTo=upper+fold*.78,lowerTo=lower-fold*.22;
    const slice=(from,to,start,end)=>{
      if(to<=from||end<=start)return;
      ctx.drawImage(image,x*unit,from*unit,strip*unit,(to-from)*unit,(x-left)*2,(start-top)*2,2,(end-start)*2);
    };
    slice(high,upper,high,upperTo);
    slice(upper,lower,upperTo,lowerTo);
    slice(lower,low,lowerTo,low);
  }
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
    const limit=setTimeout(close,3700);
    const smooth=t=>t*t*(3-2*t);
    const onload=()=>{
      if(done||start)return;
      start=performance.now();box.dataset.ready='true';
      const step=now=>{
        if(done)return;
        const elapsed=now-start;
        const shut=elapsed<820?0:elapsed<1000?smooth((elapsed-820)/180):elapsed<1110?1:elapsed<1350?1-smooth((elapsed-1110)/240):0;
        if(elapsed>=810&&elapsed<=1410)animateEye(mark.current,eye.current,shut*.93);
        if(elapsed>1400)eye.current.style.visibility='hidden';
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
    <div className="fox-arrival-center"><div className="fox-emblem" aria-hidden="true"><img ref={mark} src="/fox-mark.webp" alt="" width="768" height="768"/><canvas ref={eye} className="fox-eye" width="184" height="160"/></div>
    <p>FOX <span>HEAT &amp; AIR</span></p></div>
    <div className="fox-arrival-actions">{available&&!active&&<button type="button" onClick={toggle}>Enter fullscreen</button>}<button type="button" onClick={()=>end.current?.()}>Skip intro</button>{notice&&<span role="status">{notice}</span>}</div>
  </dialog>;
}
