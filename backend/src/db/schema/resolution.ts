import { pgTable, uuid, varchar, text, timestamp } from 'drizzle-orm/pg-core';
import { complaints } from './complaints.js';
import { assignments } from './assignments.js';
import { users } from './users.js';

export const resolutionEvidence = pgTable('resolution_evidence', {
  id: uuid('id').defaultRandom().primaryKey(),
  complaintId: uuid('complaint_id')
    .references(() => complaints.id, { onDelete: 'cascade' })
    .notNull(),
  assignmentId: uuid('assignment_id').references(() => assignments.id, { onDelete: 'set null' }),
  workerId: uuid('worker_id')
    .references(() => users.id)
    .notNull(),
  secureUrl: varchar('secure_url', { length: 500 }).notNull(),
  publicId: varchar('public_id', { length: 255 }).notNull(),
  note: text('note').notNull(),
  submittedAt: timestamp('submitted_at', { withTimezone: true }).defaultNow().notNull(),
});
