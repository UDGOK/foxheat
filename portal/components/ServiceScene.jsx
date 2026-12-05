import {useEffect,useRef,useState} from 'react';

export default function ServiceScene({id}){
  const ref=useRef(null),engine=useRef(null),[ready,setReady]=useState(false);
  useEffect(()=>{
    let active=true;setReady(false);
    import('./survey').then(({survey})=>{
      if(active){engine.current=survey(ref.current,id);setReady(true);}
    }).catch(()=>{});
    return ()=>{active=false;engine.current?.dispose();engine.current=null;};
  },[id]);
  return <div className={'service-stage '+(ready?'is-ready':'')}><img src={'/scenes/'+(id==='duct-cleaning'?'cooling':id)+'.webp'} alt=""/><canvas ref={ref} aria-hidden="true"/>{ready&&<button type="button" onClick={()=>engine.current?.scan()}>Scan equipment ↻</button>}</div>;
}
