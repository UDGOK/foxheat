'use strict';
const area={name:'Glenpool',slug:'glenpool',state:'OK',postalCodes:'74033',localDescription:'Fox Heat & Air serves homes and commercial properties in Glenpool.'};
const services=[
 ['AC repair','ac-repair','cooling','Request a cooling diagnosis when the system runs but the house stays warm. Include the affected rooms and any thermostat messages.'],
 ['Heat pump service','heat-pumps','heating','Tell Fox whether your heat pump is struggling in heating mode, cooling mode, or both so dispatch can plan the visit.'],
 ['Furnace installation','furnace-installation','heating','Plan a furnace replacement with Fox. Share the existing equipment location, fuel type, and preferred project dates.']
].map(([title,slug,category,description])=>({title,slug,category,description,schemaServiceType:title}));
async function seed(strapi){
 const settings=strapi.store({type:'core',name:'fox-service-directory'});
 if(await settings.get({key:'seeded'}))return;
 const cities=strapi.documents('api::service-area.service-area'),profiles=strapi.documents('api::service-profile.service-profile');
 let city=await cities.findFirst({filters:{slug:area.slug}});
 if(!city)city=await cities.create({status:'published',data:area});
 for(const item of services)if(!await profiles.findFirst({filters:{slug:item.slug}}))
   await profiles.create({status:'published',data:{...item,areas:{connect:[city.documentId]}}});
 await settings.set({key:'seeded',value:true});
}
module.exports={area,services,seed};
