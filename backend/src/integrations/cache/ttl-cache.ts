export class InMemoryTtlCache<T> {
  private store = new Map<string, { value: T; expiresAtMs: number }>();

  get(key: string, nowMs = Date.now()): T | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (nowMs >= entry.expiresAtMs) {
      this.store.delete(key);
      return null;
    }
    return entry.value;
  }

  set(key: string, value: T, ttlSeconds: number, nowMs = Date.now()): void {
    this.store.set(key, {
      value,
      expiresAtMs: nowMs + Math.max(1, ttlSeconds) * 1000,
    });
  }

  clear(): void {
    this.store.clear();
  }
}

export function isAlertExpired(expiresAt: Date | string, nowMs = Date.now()): boolean {
  const expMs = typeof expiresAt === 'string' ? Date.parse(expiresAt) : expiresAt.getTime();
  return !Number.isFinite(expMs) || expMs <= nowMs;
}
