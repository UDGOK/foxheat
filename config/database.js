const path = require('node:path');
module.exports = ({ env }) => {
  const client = env('DATABASE_CLIENT', process.env.NODE_ENV === 'production' ? 'postgres' : 'sqlite');
  const connection = client === 'sqlite'
    ? { filename: path.resolve(__dirname, '..', env('DATABASE_FILENAME', '.tmp/data.db')) }
    : { connectionString: env('DATABASE_URL'), host: env('DATABASE_HOST', 'localhost'), port: env.int('DATABASE_PORT', 5432),
        database: env('DATABASE_NAME', 'strapi'), user: env('DATABASE_USERNAME', 'strapi'), password: env('DATABASE_PASSWORD'),
        schema: env('DATABASE_SCHEMA', 'public'), ssl: env.bool('DATABASE_SSL', false) && { rejectUnauthorized: env.bool('DATABASE_SSL_REJECT_UNAUTHORIZED', true) } };
  return { connection: { client, connection, ...(client === 'sqlite' ? { useNullAsDefault: true } : {}) } };
};
