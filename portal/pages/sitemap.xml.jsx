const origin='https://www.okheatair.com';
export async function getServerSideProps({res}){
 const {areas,services}=await require('../server/directory')();
 const {catalog}=require('../components/catalog');
 const urls=new Set(['/','/our-services','/about','/contact','/customer-testimonials','/service-areas',...catalog.map(s=>'/services/'+s.id)]);
 const slug=x=>typeof x==='string'&&/^[a-z0-9_-]+$/i.test(x);
 for(const a of areas)if(slug(a.slug))urls.add('/service-areas/'+a.slug);
 for(const s of services)if(slug(s.slug)){urls.add('/services/'+s.slug);for(const city of s.areas.filter(slug))urls.add('/service-areas/'+city+'/'+s.slug);}
 res.setHeader('Content-Type','application/xml');res.setHeader('Cache-Control','public, s-maxage=300, stale-while-revalidate=3600');
 res.end('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+[...urls].map(path=>'<url><loc>'+origin+path+'</loc></url>').join('')+'</urlset>');
 return {props:{}};
}
export default function Sitemap(){return null;}
