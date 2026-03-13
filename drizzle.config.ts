import 'dotenv/config';
import { defineConfig } from 'drizzle-kit';

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} is required.`);
  }
  return value;
}

function parseDatabaseUrl(databaseUrl: string) {
  const url = new URL(databaseUrl);
  const database = url.pathname.replace(/^\//, '');

  if (!database) {
    throw new Error('DATABASE_URL is missing database name in path.');
  }

  return {
    host: url.hostname,
    port: Number(url.port || 5432),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database,
  };
}

const db = parseDatabaseUrl(requireEnv('DATABASE_URL'));
const rejectUnauthorized =
  process.env.DRIZZLE_SSL_REJECT_UNAUTHORIZED !== 'false';

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    host: db.host,
    port: db.port,
    user: db.user,
    password: db.password,
    database: db.database,
    ssl: rejectUnauthorized ? 'require' : { rejectUnauthorized: false },
  },
  strict: true,
  verbose: true,
});
