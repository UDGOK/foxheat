'use strict';
module.exports={
 async index(ctx){
   const fields=['title','slug','category','description','metaTitle','metaDescription','schemaServiceType'];
   const areaFields=['name','slug','state','postalCodes','localDescription','metaTitle','metaDescription'];
   const [services,areas]=await Promise.all([
     strapi.documents('api::service-profile.service-profile').findMany({status:'published',fields,populate:{areas:{fields:['slug']}}}),
     strapi.documents('api::service-area.service-area').findMany({status:'published',fields:areaFields})
   ]);
   const published=new Set(areas.map(area=>area.slug));
   ctx.set('Cache-Control','public, max-age=60');
   ctx.body={services:services.map(({areas:links,...service})=>({...service,areas:links.map(a=>a.slug).filter(slug=>published.has(slug))})),areas};
 }
};
