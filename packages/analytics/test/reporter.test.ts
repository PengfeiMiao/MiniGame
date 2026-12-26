import { describe, expect, it } from 'vitest';

import {
  ANALYTICS_STORAGE_KEYS,
  AnalyticsReporter,
  storeIngressAttribution,
  type AnalyticsBackend,
} from '../src/index';

class FakeBackend implements AnalyticsBackend {
  storage = new Map<string, string>();
  tracked: { name: string; properties: Record<string, unknown> }[] = [];

  getStorageItem(key: string): string | null {
    return this.storage.get(key) ?? null;
  }

  setStorageItem(key: string, value: string): void {
    this.storage.set(key, value);
  }

  track(eventName: string, properties: Record<string, unknown> = {}): void {
    this.tracked.push({ name: eventName, properties });
  }
}

function createReporter(backend: FakeBackend, overrides: Partial<ConstructorParameters<typeof AnalyticsReporter>[0]> = {}) {
  let counter = 0;
  let current = new Date('2026-12-26T10:00:00.000Z');
  const reporter = new AnalyticsReporter({
    platform: 'mock',
    buildChannel: 'dev',
    appVersion: '0.1.0',
    levelVersion: '0.1.0',
    backend,
    now: () => new Date(current.getTime()),
    randomId: (prefix) => `${prefix}-${++counter}`,
    ...overrides,
  });
  return {
    reporter,
    advance(ms: number) {
      current = new Date(current.getTime() + ms);
    },
  };
}

describe('AnalyticsReporter', () => {
  it('emits first_open once, then session_start with a valid common envelope', () => {
    const backend = new FakeBackend();
    const { reporter } = createReporter(backend);
    reporter.startSession();
    expect(backend.tracked.map((item) => item.name)).toEqual(['first_open', 'session_start']);
    expect(backend.storage.get(ANALYTICS_STORAGE_KEYS.firstOpenSent)).toBe('1');

    const event = backend.tracked[0]!.properties;
    expect(event).toMatchObject({
      name: 'first_open',
      event_id: 'evt-3',
      event_time: '2026-12-26T10:00:00.000Z',
      user_id: 'user-1',
      platform: 'mock',
      build_channel: 'dev',
      app_version: '0.1.0',
      level_version: '0.1.0',
      session_id: 'session-2',
      install_date: '2026-12-26',
    });
    expect(backend.tracked[1]!.properties).toMatchObject({ name: 'session_start', session_id: 'session-2' });
  });

  it('does not repeat first_open on a later launch and reuses the anonymous user id', () => {
    const backend = new FakeBackend();
    const first = createReporter(backend);
    first.reporter.startSession();
    const firstUserId = backend.tracked[0]!.properties['user_id'];
    first.advance(5000);
    first.reporter.endSession();
    expect(backend.tracked.at(-1)).toMatchObject({
      name: 'session_end',
      properties: { duration_ms: 5000 },
    });

    backend.tracked = [];
    const second = createReporter(backend);
    second.reporter.startSession();
    expect(backend.tracked.map((item) => item.name)).toEqual(['session_start']);
    expect(backend.tracked[0]!.properties['user_id']).toBe(firstUserId);
  });

  it('validates event-specific properties and rejects malformed payloads', () => {
    const backend = new FakeBackend();
    const { reporter, advance } = createReporter(backend);
    reporter.startSession();
    advance(1200);

    const ok = reporter.track('level_complete', {
      level_id: 'storage-001',
      attempt: 1,
      duration_ms: 1200,
      moves: 3,
      free_hints_used: 0,
      ad_hints_used: 0,
    });
    expect(ok.ok).toBe(true);
    expect(backend.tracked.at(-1)!.name).toBe('level_complete');

    const bad = reporter.track('level_complete', {
      level_id: 'storage-001',
      attempt: 0,
      duration_ms: -1,
      moves: 3,
    });
    expect(bad.ok).toBe(false);
    // first_open + session_start + the accepted level_complete; the invalid event is dropped.
    expect(backend.tracked).toHaveLength(3);
    expect(reporter.track('hint_request', { level_id: 'storage-001', attempt: 1, hint_type: 'free' }).ok).toBe(true);
    expect(backend.tracked.at(-1)!.name).toBe('hint_request');
  });

  it('attaches stored ingress attribution and ignores invalid path types', () => {
    const backend = new FakeBackend();
    storeIngressAttribution(backend, {
      traffic_source: 'wechat_channels',
      path_type: 'self_content',
      campaign_id: 'camp-1',
      content_id: 'video-1',
    });
    const { reporter } = createReporter(backend);
    reporter.startSession();
    expect(backend.tracked[0]!.properties).toMatchObject({
      traffic_source: 'wechat_channels',
      path_type: 'self_content',
      campaign_id: 'camp-1',
      content_id: 'video-1',
    });

    const backend2 = new FakeBackend();
    storeIngressAttribution(backend2, { path_type: 'not_a_path', traffic_source: 'x' });
    const second = createReporter(backend2);
    second.reporter.startSession();
    expect(backend2.tracked[0]!.properties['path_type']).toBeUndefined();
    expect(backend2.tracked[0]!.properties['traffic_source']).toBe('x');
  });

  it('allows overriding platform and build channel', () => {
    const backend = new FakeBackend();
    const { reporter } = createReporter(backend, { platform: 'wechat', buildChannel: 'test' });
    reporter.startSession();
    expect(backend.tracked[0]!.properties).toMatchObject({ platform: 'wechat', build_channel: 'test' });
  });
});
