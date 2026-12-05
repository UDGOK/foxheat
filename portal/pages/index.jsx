import ShareMeta from '../components/ShareMeta';
import Head from 'next/head';
import {useEffect,useRef,useState} from 'react';
import {SiteNav,SiteFooter} from '../components/SiteNav';
import {catalog,phone,phoneHref} from '../components/catalog';
import {chapters,elements} from '../components/elements';
import ElementStage from '../components/ElementStage';
import FoxArrival, {FullscreenControl} from '../components/FoxArrival';
import useFlight from '../components/useFlight';

export default function Home(){
  const [selected,select]=useState(0),[active,setActive]=useState(-1),[paused,pause]=useState(false);
  const [playing,setPlaying]=useFlight();
  const progress=useRef(0);
  const hero=elements[selected], index=active<0?selected:chapters[active].element;
  useEffect(()=>{
    const sections=Array.from(document.querySelectorAll('.chapter'));
    function read(){
      const guide=innerHeight*.54;
      let current=-1, travel=0;
      sections.forEach((section,i)=>{
        const rect=section.getBoundingClientRect();
        if(rect.top<=guide){current=i;travel=(guide-rect.top)/rect.height;}
      });
      progress.current=Math.min(1,travel);
      setActive(current);
    }
    let frame=0;
    const schedule=()=>{if(!frame)frame=requestAnimationFrame(()=>{frame=0;read();});};
    read();window.addEventListener('scroll',schedule,{passive:true});window.addEventListener('resize',schedule);
    return ()=>{cancelAnimationFrame(frame);window.removeEventListener('scroll',schedule);window.removeEventListener('resize',schedule);};
  },[]);
  const warm=[2,3,4].includes(selected);
  const booking=selected===0?'cooling':hero.service;
  return <div className="element-site">
    <Head><title>Fox Heat &amp; Air | HVAC &amp; Building Maintenance in Glenpool, OK</title>
      <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify({
        '@context':'https://schema.org','@type':'HVACBusiness','@id':'https://www.okheatair.com/#business',
        name:'Fox Heat & Air',url:'https://www.okheatair.com/',telephone:phoneHref.slice(4),
        logo:'https://www.okheatair.com/fox-mark.webp',areaServed:{'@type':'City',name:'Glenpool, Oklahoma'}
      })}}/><meta name="description" content="Heating, cooling, duct cleaning and building maintenance in Glenpool, Oklahoma. Explore the elements and schedule service with Fox Heat & Air."/><meta name="theme-color" content="#081210"/><link rel="icon" href="/icon.png"/><link rel="stylesheet" href="/field.css"/><link rel="stylesheet" href="/elements.css"/><link rel="stylesheet" href="/fox-arrival.css"/><script src="/fox-arrival-start.js" /><link rel="preload" as="image" href="/elements/air.webp"/></Head>
    <ShareMeta title="Fox Heat & Air" description="Heating, cooling and building maintenance in Glenpool, Oklahoma."/>
    <FoxArrival/>
    <SiteNav/>
    <main id="main-content" tabIndex={-1}>
      <div className="element-tour">
        <div className="element-sticky"><ElementStage index={index} paused={paused} progress={progress}/></div>
        <section className="opening" id="start" data-tone={hero.id}>
          <div className="element-intro">
            <p className="place">Fox Heat &amp; Air <span/> Glenpool, Oklahoma</p>
            <h1 key={hero.id}>{hero.line}<br/><em>{hero.word}</em></h1>
            <p className="intro-line">Heating, cooling, and cleaner air for your home or building.</p>
            <div className="element-actions"><a className="book" href={'/desk.html?service='+booking}>Schedule service ↗</a><a href={phoneHref}>{phone}</a></div>
          </div>
          <div className="hero-console"><div role="group" aria-label="Choose an element" className="element-switch">{elements.map((e,i)=><button key={e.id} aria-pressed={selected===i} onClick={()=>select(i)} data-tone={e.id}>{e.name}</button>)}</div>
          <div className="comfort-settings"><label>Comfort dial <input aria-label="Comfort dial" type="range" min="0" max="1" value={Number(warm)} aria-valuetext={warm?'Heating':'Cooling'} onChange={e=>select(e.target.value==='1'?3:1)}/><b>{warm?'Heating':'Cooling'}</b></label><button aria-pressed={paused} onClick={()=>pause(!paused)}>{paused?'Resume motion':'Pause motion'}</button><FullscreenControl/></div></div>
          <div className="journey-controls"><a className="scroll-cue" href="#cooling">Scroll through the elements ↓</a><button className="flight-toggle" data-playing={playing} onClick={()=>setPlaying(!playing)}>{playing?'Pause tour':'Play guided tour'}</button></div>
        </section>
        {chapters.map((chapter,i)=>{
          const e=elements[chapter.element];
          return <section className="chapter" id={chapter.id} key={chapter.id} data-tone={e.id}>
            <div className="chapter-copy"><p className="place"><span/>{e.name} / Fox services</p><h2>{chapter.title}</h2><p>{chapter.text}</p>
              <div className="element-actions"><a className="book" href={'/desk.html?service='+e.service}>Request service ↗</a><a href={'/services/'+e.service}>Service details ↗</a></div>
              <a className="down-link" href={i+1<chapters.length?'#'+chapters[i+1].id:'#all-services'}>{i+1<chapters.length?'Next · '+elements[chapters[i+1].element].name:'All Fox services'} ↓</a></div>
          </section>;
        })}
        
      </div>
      <section id="all-services" className="service-index"><p className="place">Residential &amp; commercial</p><h2>How can we help?</h2><div>{catalog.map(s=><a key={s.id} id={['inspection','electrical'].includes(s.id)?s.id:undefined} href={'/services/'+s.id}>{s.title}<span>↗</span></a>)}</div></section>
    </main><SiteFooter/>
  </div>;
}
