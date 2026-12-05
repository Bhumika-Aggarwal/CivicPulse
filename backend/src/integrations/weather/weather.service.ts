import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { InMemoryTtlCache } from '../cache/ttl-cache.js';

export interface WeatherContext {
  status: 'available' | 'unavailable';
  provider: string;
  attribution: string;
  cached: boolean;
  fetchedAt: string;
  data: {
    latitude: number;
    longitude: number;
    temperatureC: number;
    precipitationMm: number;
    windSpeedKmh: number;
    weatherCode: number;
    conditionLabel: string;
    isAdvisoryWorthy: boolean;
  } | null;
  errorReason?: string;
}

const weatherCache = new InMemoryTtlCache<WeatherContext>();

function describeWmoWeatherCode(code: number): string {
  if (code === 0) return 'Clear Sky';
  if (code <= 3) return 'Partly Cloudy';
  if (code <= 48) return 'Fog / Mist';
  if (code <= 57) return 'Drizzle';
  if (code <= 67) return 'Rain';
  if (code <= 77) return 'Snow / Hail';
  if (code <= 82) return 'Rain Showers';
  if (code >= 95) return 'Thunderstorm';
  return 'Variable Conditions';
}

export async function getWeatherContext(
  latitude: number,
  longitude: number,
  fetcher: typeof fetch = fetch
): Promise<WeatherContext> {
  const cacheKey = `weather:${latitude.toFixed(2)},${longitude.toFixed(2)}`;
  const cached = weatherCache.get(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  const baseUrl = env.WEATHER_API_BASE_URL || 'https://api.open-meteo.com/v1';
  const url = `${baseUrl}/forecast?latitude=${encodeURIComponent(
    latitude
  )}&longitude=${encodeURIComponent(
    longitude
  )}&current=temperature_2m,precipitation,weather_code,wind_speed_10m&timezone=UTC`;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);

  try {
    const response = await fetcher(url, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`Open-Meteo HTTP ${response.status}`);
    }

    const json = (await response.json()) as {
      current?: {
        temperature_2m?: number;
        precipitation?: number;
        wind_speed_10m?: number;
        weather_code?: number;
      };
    };

    const current = json.current;
    if (!current || typeof current.temperature_2m !== 'number') {
      throw new Error('Malformed Open-Meteo current payload');
    }

    const weatherCode = Number(current.weather_code ?? 0);
    const precipitationMm = Number(current.precipitation ?? 0);
    const windSpeedKmh = Number(current.wind_speed_10m ?? 0);

    const result: WeatherContext = {
      status: 'available',
      provider: 'Open-Meteo',
      attribution: 'Weather data by Open-Meteo.com (contextual only)',
      cached: false,
      fetchedAt: new Date().toISOString(),
      data: {
        latitude,
        longitude,
        temperatureC: current.temperature_2m,
        precipitationMm,
        windSpeedKmh,
        weatherCode,
        conditionLabel: describeWmoWeatherCode(weatherCode),
        isAdvisoryWorthy: precipitationMm >= 5 || windSpeedKmh >= 40 || weatherCode >= 95,
      },
    };

    weatherCache.set(cacheKey, result, env.ALERT_CACHE_TTL_SECONDS);
    return result;
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Weather provider unavailable';
    logger.warn({ err: msg }, 'Weather provider unreachable; returning graceful unavailable state');

    return {
      status: 'unavailable',
      provider: 'Open-Meteo',
      attribution: 'Weather data by Open-Meteo.com',
      cached: false,
      fetchedAt: new Date().toISOString(),
      data: null,
      errorReason: 'Weather provider currently unreachable; core complaint operations unaffected.',
    };
  } finally {
    clearTimeout(timeout);
  }
}

export function clearWeatherCache(): void {
  weatherCache.clear();
}
