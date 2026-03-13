import { integer, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';

export const syncGraphs = pgTable('sync_graphs', {
  syncCode: text('sync_code').primaryKey(),
  graphJson: jsonb('graph_json').notNull(),
  version: integer('version').notNull().default(1),
  createdAt: timestamp('created_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export type SyncGraphRow = typeof syncGraphs.$inferSelect;
