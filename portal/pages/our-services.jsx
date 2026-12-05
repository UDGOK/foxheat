import {useEffect,useState} from 'react';
import {PublicPage} from '../components/PublicPage';
import {WindHero} from '../components/WindPage';
import {catalog} from '../components/catalog';
export default function Services(){
  const [index,setIndex]=useState(0);
  const [interactive,setInteractive]=useState(false);
  useEffect(()=>{setInteractive(true);},[]);
  const current=catalog[index];
  const step=d=>setIndex(i=>(i+d+catalog.length)%catalog.length);
  return <PublicPage title="Our services" description="Explore residential HVAC, commercial HVAC and building maintenance in Glenpool, Oklahoma.">
    <WindHero theme={current.id} kicker="Fox Heat & Air · Our services" title={current.title} description={current.lead}>
      <a className="wind-primary" href={'/services/'+current.id}>Explore this service ↗</a>
      <div className="wind-switch"><button disabled={!interactive} onClick={()=>step(-1)} aria-label="Previous service">←</button><span aria-live="polite">{index+1} / {catalog.length}</span><button disabled={!interactive} onClick={()=>step(1)} aria-label="Next service">→</button></div>
    </WindHero>
    <section className="wind-index"><h2>All services</h2><div className="service-links">{catalog.map(s=><a key={s.id} href={'/services/'+s.id}><span>{s.title}</span><b aria-hidden="true">↗</b></a>)}</div></section>
  </PublicPage>;
}
