// src/lib/cache-reset.test.ts
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ deletePushSub: vi.fn() }));
vi.mock('@/lib/pushSubscriptionApi', () => api);
import { clearAppCaches } from './cache-reset';

const order: string[] = [];
const setup = (endpoint: string | null) => Object.defineProperty(navigator, 'serviceWorker', {
  configurable: true,
  value: { getRegistrations: async () => [{
    pushManager: { getSubscription: async () => (endpoint ? { endpoint, unsubscribe: async () => { order.push('unsubscribe'); return true; } } : null) },
    unregister: async () => { order.push('unregister'); return true; },
  }] },
});

describe('push row on app update (P210e)', () => {
  beforeEach(() => {
    order.length = 0;
    api.deletePushSub.mockReset().mockImplementation(async () => { order.push('delete'); return null; });
  });
  afterEach(() => vi.useRealTimers());

  it('deletes the row before the service worker goes', async () => {
    setup('https://push/1');
    expect((await clearAppCaches()).unregisteredSw).toBe(1);
    expect(api.deletePushSub).toHaveBeenCalledWith('https://push/1');
    expect(order).toEqual(['delete', 'unsubscribe', 'unregister']);
  });
  it('still updates without a subscription, on an error and on a hanging network', async () => {
    setup(null);
    expect((await clearAppCaches()).unregisteredSw).toBe(1);
    expect(api.deletePushSub).not.toHaveBeenCalled();
    setup('https://push/1');
    api.deletePushSub.mockRejectedValue(new Error('offline'));
    expect((await clearAppCaches()).unregisteredSw).toBe(1);
    vi.useFakeTimers();
    api.deletePushSub.mockReturnValue(new Promise(() => {}));
    const run = clearAppCaches();
    await vi.advanceTimersByTimeAsync(3100);
    expect((await run).unregisteredSw).toBe(1);
  });
});
