import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema';

let dbInstance: ReturnType<typeof drizzle<typeof schema>> | null = null;

export function getDb() {
  if (dbInstance) {
    return dbInstance;
  }

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required to use sync APIs.');
  }

  const rejectUnauthorized =
    process.env.DRIZZLE_SSL_REJECT_UNAUTHORIZED !== 'false';

  const client = postgres(databaseUrl, {
    prepare: false,
    ssl: rejectUnauthorized ? 'require' : { rejectUnauthorized: false },
  });

  dbInstance = drizzle(client, { schema });
  return dbInstance;
}
