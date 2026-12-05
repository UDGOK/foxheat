import {useEffect,useRef,useState} from 'react';
import {elements} from './elements';

export default function ElementStage({index,paused,progress}){
  const canvas=useRef(null), engine=useRef(null), state=useRef({index,paused});
  const [ready,setReady]=useState(false);
  useEffect(()=>{state.current={index,paused};engine.current?.wake();},[index,paused]);
  useEffect(()=>{
    let live=true;
    const target=canvas.current;
    const lost=()=>setReady(false);
    target.addEventListener('webglcontextlost',lost);
    const start=()=>import('./element-world').then(({elementWorld})=>{
      if(live)engine.current=elementWorld(target,()=>({...state.current,progress:progress.current}),on=>{if(live)setReady(on);});
    }).catch(lost);
    const root=document.documentElement;
    let observer;
    if(root.dataset.foxArrival){
      observer=new MutationObserver(()=>{
        if(!root.dataset.foxArrival){observer.disconnect();start();}
      });
      observer.observe(root,{attributes:true,attributeFilter:['data-fox-arrival']});
    }else start();
    return ()=>{observer?.disconnect();live=false;target.removeEventListener('webglcontextlost',lost);engine.current?.dispose();engine.current=null;};
  },[progress]);
  return <div className="element-stage" aria-hidden="true" data-element={elements[index].id}>
    <div className="material-plate" style={{backgroundImage:'url(/elements/'+elements[index].id+'.webp)'}}/>
    <canvas ref={canvas} style={{opacity:ready?1:0}}/>
  </div>;
}

