module.exports = ({ env }) => ({
  host: env('HOST', '0.0.0.0'), port: env.int('PORT', 1337),
  app: { keys: env.array('APP_KEYS') },
  cron: { enabled: true, tasks: {
    generateMaintenance: { task: ({ strapi }) => require('../lib/service').maintenance(strapi), options: { rule: '*/15 * * * *', tz: 'America/Chicago' } }
  } }
});
