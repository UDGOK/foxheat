import {catalog} from '../../components/catalog';
import {PublicPage,Call} from '../../components/PublicPage';
import ServiceScene from '../../components/ServiceScene';
export async function getStaticPaths(){return {paths:catalog.map(({id})=>({params:{id}})),fallback:false};}
export async function getStaticProps({params}){return {props:{service:catalog.find(c=>c.id===params.id)}};}
export default function Service({service:s}){
  return <PublicPage title={s.title} description={s.lead}><div className="field-story"><section><a className="overline" href="/our-services">← All services</a><h1>{s.title}</h1><p className="lead">{s.lead}</p><div className="field-actions"><Call/><a href={'/desk.html?service='+s.id}>Client booking ↗</a></div></section><ServiceScene id={s.id}/></div><section className="details"><div><h2>How Fox can help</h2><ul>{s.details.map(t=><li key={t}>{t}</li>)}</ul></div><div><h2>Before your visit</h2><p>{s.prep}</p></div></section></PublicPage>;
}
