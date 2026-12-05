import {catalog} from '../../components/catalog';
import {PublicPage,Call} from '../../components/PublicPage';
import {WindHero} from '../../components/WindPage';
export async function getStaticPaths(){return {paths:catalog.map(({id})=>({params:{id}})),fallback:false};}
export async function getStaticProps({params}){return {props:{service:catalog.find(c=>c.id===params.id)}};}
export default function Service({service:s}){
  return <PublicPage title={s.title} description={s.lead}>
    <WindHero theme={s.id} kicker={<a href="/our-services">← All services</a>} title={s.title} description={s.lead}><Call/><a href={'/contact?service='+s.id}>Send a message ↗</a><a href={'/desk.html?service='+s.id}>Client booking ↗</a></WindHero>
    <section className="details"><div><h2>How Fox can help</h2><ul>{s.details.map(t=><li key={t}>{t}</li>)}</ul></div><div><h2>Before your visit</h2><p>{s.prep}</p><a href="/our-services">Browse all services ↗</a></div></section>
  </PublicPage>;
}
