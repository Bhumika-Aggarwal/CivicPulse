import { Request, Response } from 'express';
import { gt, lte, eq, desc } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/client.js';
import { alerts } from '../../db/schema/alerts.js';
import { getWeatherContext } from '../../integrations/weather/weather.service.js';
import { getTrafficContextAlerts, ContextualAlertItem } from '../../integrations/traffic/traffic.service.js';
import { DISASTER_DISCLAIMER, getDemoDisasterAlerts } from '../../integrations/disaster/disaster.service.js';
import { logger } from '../../config/logger.js';

const alertsQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90).default(12.9716),
  lng: z.coerce.number().min(-180).max(180).default(77.5946),
  type: z.enum(['WEATHER', 'TRAFFIC', 'DISASTER']).optional(),
});

export async function getActiveAlerts(req: Request, res: Response): Promise<void> {
  const parsed = alertsQuerySchema.safeParse(req.query);
  const { lat, lng, type } = parsed.success
    ? parsed.data
    : { lat: 12.9716, lng: 77.5946, type: undefined };

  // 1. Fetch contextual weather (fails gracefully if offline/timeout)
  const weather = await getWeatherContext(lat, lng);

  // 2. Query persisted non-expired alerts from DB if reachable
  let persistedAlerts: ContextualAlertItem[] = [];
  try {
    const now = new Date();
    const rows = await db
      .select()
      .from(alerts)
      .where(gt(alerts.expiresAt, now))
      .orderBy(desc(alerts.issuedAt))
      .limit(50);

    persistedAlerts = rows.map((r) => ({
      id: r.id,
      source: r.source,
      alertType: (r.alertType as ContextualAlertItem['alertType']) || 'DISASTER',
      severity: r.severity,
      title: r.title,
      description: r.description,
      latitude: r.latitude ?? lat,
      longitude: r.longitude ?? lng,
      radiusMeters: r.radiusMeters ?? 500,
      issuedAt: r.issuedAt.toISOString(),
      expiresAt: r.expiresAt.toISOString(),
      sourceUrl: r.sourceUrl ?? undefined,
      isDemo: r.isDemo,
    }));
  } catch (err) {
    logger.warn({ err }, 'Alerts DB lookup skipped (standby mode); serving contextual fixtures.');
  }

  // 3. Combine with labeled demo traffic & disaster fixtures
  const allAlerts: ContextualAlertItem[] = [
    ...persistedAlerts,
    ...getTrafficContextAlerts(),
    ...getDemoDisasterAlerts(),
  ];

  // Add contextual weather advisory if Open-Meteo flagged rain/wind/storm
  if (weather.status === 'available' && weather.data?.isAdvisoryWorthy) {
    allAlerts.unshift({
      id: `weather-${Math.floor(Date.now() / 600000)}`,
      source: weather.provider,
      alertType: 'WEATHER',
      severity: 'WARNING',
      title: `Weather Advisory: ${weather.data.conditionLabel}`,
      description: `Precipitation ${weather.data.precipitationMm}mm, Wind ${weather.data.windSpeedKmh} km/h. Field crews exercise caution.`,
      latitude: lat,
      longitude: lng,
      radiusMeters: 2500,
      issuedAt: weather.fetchedAt,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      isDemo: false,
    });
  }

  const filtered = type ? allAlerts.filter((a) => a.alertType === type) : allAlerts;

  res.json({
    success: true,
    data: {
      weather,
      alerts: filtered,
      disclaimer: DISASTER_DISCLAIMER,
    },
  });
}

export async function getAlertById(req: Request, res: Response): Promise<void> {
  const { alertId } = req.params;

  const fixture = [...getTrafficContextAlerts(), ...getDemoDisasterAlerts()].find(
    (a) => a.id === alertId
  );
  if (fixture) {
    res.json({ success: true, data: { alert: fixture, disclaimer: DISASTER_DISCLAIMER } });
    return;
  }

  try {
    const [row] = await db.select().from(alerts).where(eq(alerts.id, alertId)).limit(1);
    if (!row) {
      res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Alert not found.' } });
      return;
    }
    res.json({ success: true, data: { alert: row, disclaimer: DISASTER_DISCLAIMER } });
  } catch {
    res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'Alert not found.' } });
  }
}

export async function purgeExpiredAlerts(_req: Request, res: Response): Promise<void> {
  try {
    const now = new Date();
    const deleted = await db.delete(alerts).where(lte(alerts.expiresAt, now)).returning({ id: alerts.id });
    logger.info({ deletedCount: deleted.length }, 'Purged expired alerts');
    res.json({
      success: true,
      data: {
        purgedCount: deleted.length,
        purgedAt: now.toISOString(),
      },
    });
  } catch (error) {
    logger.error({ error }, 'Error purging expired alerts');
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Failed to purge expired alerts.' },
    });
  }
}
