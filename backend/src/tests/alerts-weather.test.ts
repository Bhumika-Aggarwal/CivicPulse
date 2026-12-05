import { describe, it, expect, beforeEach } from 'vitest';
import { InMemoryTtlCache, isAlertExpired } from '../integrations/cache/ttl-cache.js';
import { clearWeatherCache, getWeatherContext } from '../integrations/weather/weather.service.js';
import { getTrafficContextAlerts } from '../integrations/traffic/traffic.service.js';
import { getDemoDisasterAlerts } from '../integrations/disaster/disaster.service.js';

describe('Alerts, TTL Cache & Graceful Weather Adapter', () => {
  beforeEach(() => {
    clearWeatherCache();
  });

  it('expires TTL cache entries after configured duration', () => {
    const cache = new InMemoryTtlCache<string>();
    const t0 = 1_700_000_000_000;

    cache.set('k1', 'value-1', 600, t0);
    expect(cache.get('k1', t0 + 500_000)).toBe('value-1');
    expect(cache.get('k1', t0 + 601_000)).toBeNull();
  });

  it('evaluates alert expiration accurately', () => {
    const now = 1_700_000_000_000;
    expect(isAlertExpired(new Date(now - 1000), now)).toBe(true);
    expect(isAlertExpired(new Date(now + 60000), now)).toBe(false);
    expect(isAlertExpired('invalid-date', now)).toBe(true);
  });

  it('caches Open-Meteo weather context and serves cached copy on subsequent calls', async () => {
    let fetchCalls = 0;
    const mockFetch: typeof fetch = async () => {
      fetchCalls += 1;
      return new Response(
        JSON.stringify({
          current: {
            temperature_2m: 27.4,
            precipitation: 1.2,
            wind_speed_10m: 14.5,
            weather_code: 61,
          },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    };

    const first = await getWeatherContext(12.9716, 77.5946, mockFetch);
    expect(first.status).toBe('available');
    expect(first.cached).toBe(false);
    expect(first.data?.temperatureC).toBe(27.4);
    expect(first.data?.conditionLabel).toBe('Rain');

    const second = await getWeatherContext(12.9716, 77.5946, mockFetch);
    expect(second.status).toBe('available');
    expect(second.cached).toBe(true);
    expect(fetchCalls).toBe(1);
  });

  it('fails gracefully without throwing when weather provider is down', async () => {
    const failingFetch: typeof fetch = async () => {
      throw new Error('Network unreachable');
    };

    const res = await getWeatherContext(12.9716, 77.5946, failingFetch);
    expect(res.status).toBe('unavailable');
    expect(res.data).toBeNull();
    expect(res.errorReason).toContain('core complaint operations unaffected');
  });

  it('labels demo traffic and disaster alerts explicitly with isDemo: true', () => {
    const traffic = getTrafficContextAlerts();
    const disasters = getDemoDisasterAlerts();
    expect(traffic.length).toBeGreaterThan(0);
    expect(traffic.every((t) => t.isDemo === true)).toBe(true);
    expect(disasters.length).toBeGreaterThan(0);
    expect(disasters.every((d) => d.isDemo === true)).toBe(true);
  });
});
