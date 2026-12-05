import {useState} from 'react';
import {catalog} from '../../components/catalog';
import {PublicPage,Call} from '../../components/PublicPage';
import {WindHero} from '../../components/WindPage';
import ServiceScene from '../../components/ServiceScene';
export async function getStaticPaths(){return {paths:catalog.map(({id})=>({params:{id}})),fallback:false};}
export async function getStaticProps({params}){return {props:{service:catalog.find(c=>c.id===params.id)}};}
export default function Service({service:s}){
  const [inspect,setInspect]=useState(false);
  return <PublicPage title={s.title} description={s.lead}>
    <WindHero theme={s.id} kicker={<a href="/our-services">← All services</a>} title={s.title} description={s.lead}><Call/><a href={'/desk.html?service='+s.id}>Client booking ↗</a></WindHero>
    <section className="details"><div><h2>How Fox can help</h2><ul>{s.details.map(t=><li key={t}>{t}</li>)}</ul></div><div><h2>Before your visit</h2><p>{s.prep}</p><button className="inspect-toggle" aria-expanded={inspect} aria-controls="equipment-study" onClick={()=>setInspect(!inspect)}>{inspect?'Close equipment view':'Inspect equipment in 3D'} ↗</button></div></section>
    <div id="equipment-study">{inspect&&<ServiceScene id={s.id}/>}</div>
  </PublicPage>;
}
