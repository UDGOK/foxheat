import {useEffect,useRef,useState} from 'react';
export default function Atmosphere({theme='services'}){
  const canvas=useRef(null),engine=useRef(null),selected=useRef(theme);
  const [ready,setReady]=useState(false),[expanded,setExpanded]=useState(false),[paused,setPaused]=useState(false);
  useEffect(()=>{selected.current=theme;engine.current?.select(theme);},[theme]);
  useEffect(()=>{
    let active=true;
    import('./atmosphere').then(({atmosphere})=>{if(active){engine.current=atmosphere(canvas.current,selected.current);setReady(true);}}).catch(()=>{});
    return ()=>{active=false;engine.current?.dispose();engine.current=null;};
  },[]);
  return <div className={'atmosphere '+(ready?'running':'')}><div className="wind-fallback" aria-hidden="true"/><canvas ref={canvas} aria-hidden="true"/>
    {ready&&<div className="wind-controls"><button aria-pressed={expanded} onClick={()=>{engine.current.expand(!expanded);setExpanded(!expanded);}}>{expanded?'Gather airflow':'Expand airflow'}</button><button aria-pressed={paused} onClick={()=>{engine.current.pause(!paused);setPaused(!paused);}}>{paused?'Resume motion':'Pause motion'}</button></div>}
  </div>;
}
