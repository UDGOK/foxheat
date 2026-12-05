const path = require('node:path');

module.exports = {
  outputFileTracingRoot: path.resolve(__dirname, '..'),
  turbopack: { root: path.resolve(__dirname, '..') },
  serverExternalPackages: ['knex', 'pg'],
  async redirects() {
    return [{ source: '/index.html', destination: '/', permanent: false }];
  },
};
