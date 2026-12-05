module.exports = { async bootstrap({ strapi }) { await require('../lib/service').initialize(strapi); } };
