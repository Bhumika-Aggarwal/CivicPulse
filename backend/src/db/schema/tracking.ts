import { pgTable, uuid, varchar, boolean, timestamp, doublePrecision, real, index } from 'drizzle-orm/pg-core';
import { complaints } from './complaints.js';
import { assignments } from './assignments.js';
import { users } from './users.js';

export const locationSessions = pgTable(
  'location_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    complaintId: uuid('complaint_id')
      .references(() => complaints.id, { onDelete: 'cascade' })
      .notNull(),
    assignmentId: uuid('assignment_id')
      .references(() => assignments.id, { onDelete: 'cascade' })
      .notNull(),
    workerId: uuid('worker_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    startedAt: timestamp('started_at', { withTimezone: true }).defaultNow().notNull(),
    endedAt: timestamp('ended_at', { withTimezone: true }),
    startLatitude: doublePrecision('start_latitude'),
    startLongitude: doublePrecision('start_longitude'),
    arrivalLatitude: doublePrecision('arrival_latitude'),
    arrivalLongitude: doublePrecision('arrival_longitude'),
    endLatitude: doublePrecision('end_latitude'),
    endLongitude: doublePrecision('end_longitude'),
    archiveKey: varchar('archive_key', { length: 500 }),
    retentionUntil: timestamp('retention_until', { withTimezone: true }),
  },
  (table) => [
    index('location_sessions_worker_active_idx').on(table.workerId, table.isActive),
    index('location_sessions_assignment_idx').on(table.assignmentId),
  ]
);

export const locationPoints = pgTable(
  'location_points',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    sessionId: uuid('session_id')
      .references(() => locationSessions.id, { onDelete: 'cascade' })
      .notNull(),
    latitude: doublePrecision('latitude').notNull(),
    longitude: doublePrecision('longitude').notNull(),
    accuracyM: real('accuracy_m'),
    recordedAt: timestamp('recorded_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('location_points_session_recorded_idx').on(table.sessionId, table.recordedAt),
  ]
);
