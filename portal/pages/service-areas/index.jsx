import {PublicPage} from '../../components/PublicPage';
import {WindHero} from '../../components/WindPage';
export async function getServerSideProps({res}){
  const data=await require('../../server/directory')();res.setHeader('Cache-Control','s-maxage=300, stale-while-revalidate=3600');return {props:data};
}
export default function Areas({services,areas}){return <PublicPage title="Service areas" description="Find Fox HVAC services by city and ZIP code."><WindHero title="Service areas" theme="cooling" kicker="Fox Heat & Air" description="Choose your community to see local services."/><section className="details">{areas.map(a=><div key={a.slug}><h2><a href={'/service-areas/'+a.slug}>{a.name}, {a.state}</a></h2><p>{a.postalCodes}</p>{services.filter(s=>s.areas.includes(a.slug)).map(s=><p key={s.slug}><a href={'/service-areas/'+a.slug+'/'+s.slug}>{s.title}</a></p>)}</div>)}</section></PublicPage>;}
