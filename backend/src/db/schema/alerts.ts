import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  timestamp,
  doublePrecision,
  integer,
  pgEnum,
  index,
} from 'drizzle-orm/pg-core';

export const alertSeverityEnum = pgEnum('alert_severity', [
  'INFO',
  'WARNING',
  'SEVERE',
  'EXTREME',
]);

export const alerts = pgTable(
  'alerts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    source: varchar('source', { length: 80 }).notNull(),
    externalId: varchar('external_id', { length: 120 }),
    alertType: varchar('alert_type', { length: 40 }).notNull(), // WEATHER | TRAFFIC | DISASTER
    severity: alertSeverityEnum('severity').default('INFO').notNull(),
    title: varchar('title', { length: 150 }).notNull(),
    description: text('description').notNull(),
    latitude: doublePrecision('latitude'),
    longitude: doublePrecision('longitude'),
    radiusMeters: integer('radius_meters'),
    issuedAt: timestamp('issued_at', { withTimezone: true }).defaultNow().notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    sourceUrl: varchar('source_url', { length: 500 }),
    isDemo: boolean('is_demo').default(false).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('alerts_expires_at_idx').on(table.expiresAt),
    index('alerts_type_idx').on(table.alertType),
  ]
);
