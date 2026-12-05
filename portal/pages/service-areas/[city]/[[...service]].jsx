import Head from 'next/head';
import {PublicPage,Call} from '../../../components/PublicPage';
import {WindHero} from '../../../components/WindPage';
export async function getServerSideProps({params,res}){
 const {areas,services}=await require('../../../server/directory')();
 const area=areas.find(a=>a.slug===params.city);
 const related=services.filter(s=>s.areas.includes(params.city));
 const slug=params.service||[], service=related.find(s=>s.slug===slug[0])||null;
 if(!area||slug.length>1||(slug.length&&!service))return {notFound:true};
 res.setHeader('Cache-Control','s-maxage=300, stale-while-revalidate=3600');
 return {props:{area,service,related}};
}
export default function Local({area,service,related}){
 const place=area.name+', '+area.state, heading=service?service.title+' in '+place:'Service in '+place;
 const title=(service?.metaTitle||(!service&&area.metaTitle)||heading).replaceAll('{city}',area.name);
 const description=(service?.metaDescription||(!service&&area.metaDescription)||(service?heading+'. '+service.description:area.localDescription)||heading).replaceAll('{city}',area.name);
 const path='/service-areas/'+area.slug+(service?'/'+service.slug:'');
 const url='https://www.okheatair.com'+path;
 const schema={'@context':'https://schema.org','@type':service?'Service':'CollectionPage',name:heading,url,description,...(service?{serviceType:service.schemaServiceType||service.title,areaServed:{'@type':'Place',name:place},provider:{'@type':'HVACBusiness',name:'Fox Heat & Air',telephone:'+19188073829',url:'https://www.okheatair.com'}}:{})};
 return <PublicPage title={title} exactTitle description={description}><Head><script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(schema).replace(/</g,'\\u003c')}}/></Head>
 <WindHero theme={service?.category||'cooling'} kicker={<a href="/service-areas">Service areas</a>} title={heading} description={description}><Call/><a href={'/contact?quote=1&service='+(service?.category||'general')}>Request a quote ↗</a></WindHero>
 <section className="details"><div><h2>{area.name}</h2><p>{area.localDescription}</p><p>{area.postalCodes}</p>{service&&<p><a href={'/services/'+service.slug}>Explore {service.title.toLowerCase()} ↗</a></p>}</div><div><h2>Local services</h2>{related.map(s=><p key={s.slug}><a href={'/service-areas/'+area.slug+'/'+s.slug}>{s.title}</a></p>)}</div></section></PublicPage>;
}
