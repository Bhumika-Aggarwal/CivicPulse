import { pgTable, uuid, varchar, text, integer, timestamp, jsonb, index } from 'drizzle-orm/pg-core';
import { users } from './users.js';

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
    action: varchar('action', { length: 80 }).notNull(),
    resourceType: varchar('resource_type', { length: 60 }).notNull(),
    resourceId: uuid('resource_id'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('audit_logs_actor_idx').on(table.actorId),
    index('audit_logs_created_at_idx').on(table.createdAt),
  ]
);

export const retentionRuns = pgTable('retention_runs', {
  id: uuid('id').defaultRandom().primaryKey(),
  jobName: varchar('job_name', { length: 80 }).notNull(),
  startedAt: timestamp('started_at', { withTimezone: true }).defaultNow().notNull(),
  finishedAt: timestamp('finished_at', { withTimezone: true }),
  status: varchar('status', { length: 30 }).notNull(), // RUNNING | COMPLETED | FAILED
  rowsArchived: integer('rows_archived').default(0).notNull(),
  rowsDeleted: integer('rows_deleted').default(0).notNull(),
  errorSummary: text('error_summary'),
});
