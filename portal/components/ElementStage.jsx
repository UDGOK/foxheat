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
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    let loading=false,started=false;
    function start(){
      if(started||loading||reduced.matches||navigator.connection?.saveData)return;
      const context=target.getContext('webgl2',{alpha:true,antialias:false,powerPreference:'low-power'});
      if(!context)return;
      loading=true;
      import('./element-world').then(({elementWorld})=>{
        if(live&&!reduced.matches){
          engine.current=elementWorld(target,()=>({...state.current,progress:progress.current}),on=>{if(live)setReady(on);},context);
          started=true;
        }
      }).catch(lost).finally(()=>{loading=false;});
    }
    const preferences=()=>{if(!document.documentElement.dataset.foxArrival)start();};
    reduced.addEventListener('change',preferences);
    const root=document.documentElement;
    let observer;
    if(root.dataset.foxArrival){
      observer=new MutationObserver(()=>{
        if(!root.dataset.foxArrival){observer.disconnect();start();}
      });
      observer.observe(root,{attributes:true,attributeFilter:['data-fox-arrival']});
    }else start();
    return ()=>{observer?.disconnect();reduced.removeEventListener('change',preferences);live=false;target.removeEventListener('webglcontextlost',lost);engine.current?.dispose();engine.current=null;};
  },[progress]);
  return <div className="element-stage" aria-hidden="true" data-element={elements[index].id}>
    <div className="material-plate"/>
    <canvas ref={canvas} data-ready={ready}/>
  </div>;
}

