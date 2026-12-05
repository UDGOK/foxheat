module.exports = {
  async bootstrap({strapi}){
    const email=process.env.FOX_CMS_ADMIN_EMAIL?.trim().toLowerCase();
    if(process.env.FOX_RECORD_SCHEMA==='public'){
      if(!email||!process.env.FOX_CMS_INITIAL_PASSWORD)throw new Error('Set the private CMS administrator settings before publishing Strapi.');
      const users=strapi.admin.services.user;
      if(!await users.exists())await users.createFirstAdmin({email,firstname:'Fox',lastname:'CMS administrator',password:process.env.FOX_CMS_INITIAL_PASSWORD});
    }
    await require('../lib/service').initialize(strapi);
    await require('../lib/seo-defaults').seed(strapi);
  }
};
