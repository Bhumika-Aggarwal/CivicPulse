import { isAlertExpired } from '../cache/ttl-cache.js';

export interface ContextualAlertItem {
  id: string;
  source: string;
  alertType: 'WEATHER' | 'TRAFFIC' | 'DISASTER';
  severity: 'INFO' | 'WARNING' | 'SEVERE' | 'EXTREME';
  title: string;
  description: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  issuedAt: string;
  expiresAt: string;
  sourceUrl?: string;
  isDemo: boolean;
}

/**
 * Traffic provider is not selected for live commercial feeds (PRD §8.2 & Rule 11).
 * Returns controlled demonstration fixtures clearly labeled isDemo: true.
 */
export function getTrafficContextAlerts(nowMs = Date.now()): ContextualAlertItem[] {
  const issued = new Date(nowMs - 45 * 60 * 1000).toISOString();
  const expires = new Date(nowMs + 4 * 60 * 60 * 1000).toISOString();

  const items: ContextualAlertItem[] = [
    {
      id: 'demo-traffic-1',
      source: 'CivicPulse Traffic Fixture (DEMO DATA)',
      alertType: 'TRAFFIC',
      severity: 'WARNING',
      title: 'DEMO DATA: Heavy Congestion on MG Road Junction',
      description: 'Lane restriction near metro pillar repair. Expect +15 min worker transit delay.',
      latitude: 12.9752,
      longitude: 77.6083,
      radiusMeters: 450,
      issuedAt: issued,
      expiresAt: expires,
      isDemo: true,
    },
    {
      id: 'demo-traffic-2',
      source: 'CivicPulse Traffic Fixture (DEMO DATA)',
      alertType: 'TRAFFIC',
      severity: 'SEVERE',
      title: 'DEMO DATA: Partial Diversion on Outer Ring Service Lane',
      description: 'Utility excavation blocking eastbound shoulder; municipal crew diversion active.',
      latitude: 12.9352,
      longitude: 77.6946,
      radiusMeters: 600,
      issuedAt: issued,
      expiresAt: expires,
      isDemo: true,
    },
  ];

  return items.filter((a) => !isAlertExpired(a.expiresAt, nowMs));
}
