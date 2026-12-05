import { isAlertExpired } from '../cache/ttl-cache.js';
import { ContextualAlertItem } from '../traffic/traffic.service.js';

export const DISASTER_DISCLAIMER =
  'CivicPulse is an operational civic prototype and NOT an official emergency-response or civil-defense authority.';

/**
 * Controlled regional disaster context fixtures clearly labeled DEMO DATA (PRD §8.3 & Rule 11).
 */
export function getDemoDisasterAlerts(nowMs = Date.now()): ContextualAlertItem[] {
  const issued = new Date(nowMs - 90 * 60 * 1000).toISOString();
  const expires = new Date(nowMs + 8 * 60 * 60 * 1000).toISOString();

  const items: ContextualAlertItem[] = [
    {
      id: 'demo-disaster-1',
      source: 'Regional Advisory Fixture (DEMO DATA)',
      alertType: 'DISASTER',
      severity: 'WARNING',
      title: 'DEMO DATA: Localized Urban Waterlogging Watch',
      description:
        'Low-lying underpasses near Lalbagh West Gate may experience standing water during peak rain spells.',
      latitude: 12.9612,
      longitude: 77.5892,
      radiusMeters: 900,
      issuedAt: issued,
      expiresAt: expires,
      sourceUrl: 'https://ndma.gov.in/',
      isDemo: true,
    },
  ];

  return items.filter((a) => !isAlertExpired(a.expiresAt, nowMs));
}
