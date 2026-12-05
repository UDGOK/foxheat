import Head from 'next/head';
import {catalog} from '../../components/catalog';
import {PublicPage,Call} from '../../components/PublicPage';
import {WindHero} from '../../components/WindPage';
export async function getServerSideProps({params,res}){
 const base=catalog.find(c=>c.id===params.id);
 const {services}=await require('../../server/directory')();
 const profile=services.find(s=>s.slug===params.id)||services.find(s=>s.category===params.id);
 const source=base||catalog.find(c=>c.id===profile?.category);
 if(!source)return {notFound:true};
 res.setHeader('Cache-Control','s-maxage=300, stale-while-revalidate=3600');
 return {props:{service:source,profile:profile||null,custom:!base}};
}
export default function Service({service:s,profile,custom}){
  const title=custom?profile.title:s.title,desc=custom?profile.description:s.lead;
  const metaTitle=profile?.metaTitle?.replaceAll('{city}','Glenpool'),metaDescription=profile?.metaDescription?.replaceAll('{city}','Glenpool');
  const schema={'@context':'https://schema.org','@type':'Service',name:title,serviceType:profile?.schemaServiceType||title,description:desc,provider:{'@type':'HVACBusiness',name:'Fox Heat & Air',telephone:'+19188073829'}};
  return <PublicPage title={metaTitle||title} exactTitle={!!metaTitle} description={metaDescription||desc}><Head><script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(schema).replace(/</g,'\\u003c')}}/></Head>
    <WindHero theme={s.id} kicker={<a href="/our-services">← All services</a>} title={title} description={desc}><Call/><a href={'/contact?service='+s.id}>Send a message ↗</a><a href={'/desk.html?service='+s.id}>Client booking ↗</a></WindHero>
    <section className="details"><div><h2>How Fox can help</h2><ul>{s.details.map(t=><li key={t}>{t}</li>)}</ul></div><div><h2>Before your visit</h2><p>{s.prep}</p><a href="/our-services">Browse all services ↗</a></div></section>
  </PublicPage>;
}
