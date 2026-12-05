import {useRef,useState} from 'react';
import ElementStage from './ElementStage';

const themes={
  cooling:1,heating:3,'duct-cleaning':0,maintenance:4,plumbing:5,electrical:4,inspection:1,
  services:0,about:0,contact:3,stories:2
};
export default function Atmosphere({theme='services'}){
  const progress=useRef(0),[paused,setPaused]=useState(false),[close,setClose]=useState(false);
  return <div className={'atmosphere element-study'+(close?' close-up':'')}>
    <ElementStage index={themes[theme]??0} paused={paused} progress={progress}/>
    <div className="wind-controls"><button aria-pressed={close} onClick={()=>setClose(!close)}>{close?'Wide view':'Closer view'}</button><button aria-pressed={paused} onClick={()=>setPaused(!paused)}>{paused?'Resume motion':'Pause motion'}</button></div>
  </div>;
}
