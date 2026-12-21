import { describe, expect, it } from 'vitest';

import { assertValidEvent, validateEvent, type AnalyticsEvent } from '../src/index';

const base = {
  event_id: 'evt-001',
  event_time: '2026-12-21T08:00:00.000Z',
  user_id: 'anon-user-1',
  platform: 'wechat',
  build_channel: 'test',
  app_version: '0.1.0',
  level_version: '0.1.0',
  session_id: 'session-1',
  install_date: '2026-12-21',
  name: 'first_open',
} as const;

function event(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return { ...base, ...overrides };
}

describe('validateEvent', () => {
  it('accepts first_open with optional traffic attribution', () => {
    const result = validateEvent(
      event({
        traffic_source: 'wechat_channels',
        path_type: 'self_content',
        campaign_id: 'campaign-1',
        content_id: 'video-1',
        material_variant: 'before_after',
      }),
    );
    expect(result.ok).toBe(true);
  });

  it('accepts all core in-game event shapes', () => {
    const events: Array<Record<string, unknown>> = [
      event({ name: 'session_start' }),
      event({ name: 'session_end', duration_ms: 45000 }),
      event({ name: 'tutorial_start', tutorial_id: 'tutorial-1' }),
      event({
        name: 'tutorial_complete',
        tutorial_id: 'tutorial-1',
        duration_ms: 12000,
        steps_completed: 3,
      }),
      event({ name: 'level_start', level_id: 'storage-001', attempt: 1 }),
      event({
        name: 'level_complete',
        level_id: 'storage-001',
        attempt: 1,
        duration_ms: 30000,
        moves: 12,
        free_hints_used: 1,
        ad_hints_used: 0,
      }),
      event({
        name: 'level_fail',
        level_id: 'storage-001',
        attempt: 2,
        duration_ms: 8000,
        moves: 7,
        reason: 'no_space',
      }),
      event({
        name: 'level_exit',
        level_id: 'storage-001',
        attempt: 2,
        duration_ms: 2000,
        progress: 0.5,
      }),
      event({
        name: 'hint_request',
        level_id: 'storage-001',
        attempt: 1,
        hint_type: 'ad',
      }),
      event({ name: 'feedback_open', page: 'level_result' }),
    ];

    for (const item of events) {
      const result = validateEvent(item);
      expect(result.ok, JSON.stringify(result)).toBe(true);
    }
  });

  it('accepts ad lifecycle events', () => {
    const events: Array<Record<string, unknown>> = [
      event({ name: 'ad_request', placement: 'hint', ad_session_id: 'ad-1', ad_mode: 'real' }),
      event({
        name: 'ad_fill',
        placement: 'hint',
        ad_session_id: 'ad-1',
        ad_mode: 'real',
        filled: false,
      }),
      event({ name: 'ad_show', placement: 'hint', ad_session_id: 'ad-1', ad_mode: 'real' }),
      event({ name: 'ad_complete', placement: 'hint', ad_session_id: 'ad-1', ad_mode: 'real' }),
      event({
        name: 'ad_fail',
        placement: 'extra_chance',
        ad_session_id: 'ad-2',
        ad_mode: 'real',
        stage: 'show',
        error_code: '1004',
        error_type: 'no_fill',
      }),
    ];

    for (const item of events) {
      expect(validateEvent(item).ok).toBe(true);
    }

    const invalidMode = validateEvent(
      event({ name: 'ad_complete', placement: 'hint', ad_session_id: 'ad-3' }),
    );
    expect(invalidMode.ok).toBe(false);
    if (!invalidMode.ok) {
      expect(invalidMode.errors).toEqual(
        expect.arrayContaining([expect.objectContaining({ path: 'ad_mode' })]),
      );
    }
  });

  it('rejects non-object input and unknown event names', () => {
    expect(validateEvent(null).ok).toBe(false);
    expect(validateEvent([]).ok).toBe(false);
    expect(validateEvent(event({ name: 'unknown_event' })).ok).toBe(false);
  });

  it('reports missing common fields and invalid enums', () => {
    const invalid = event({ platform: 'web', build_channel: 'production' });
    delete invalid['user_id'];

    const result = validateEvent(invalid);
    expect(result.ok).toBe(false);
    if (result.ok) return;

    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: 'user_id' }),
        expect.objectContaining({ path: 'platform' }),
        expect.objectContaining({ path: 'build_channel' }),
      ]),
    );
  });

  it('rejects malformed timestamps and dates', () => {
    const result = validateEvent(
      event({ event_time: '2026-12-21 08:00:00', install_date: '21/12/2026' }),
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: 'event_time' }),
        expect.objectContaining({ path: 'install_date' }),
      ]),
    );
  });

  it('rejects invalid optional traffic attribution', () => {
    const result = validateEvent(event({ path_type: 'affiliate', content_id: 42 }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: 'path_type' }),
        expect.objectContaining({ path: 'content_id' }),
      ]),
    );
  });

  it('rejects invalid event-specific fields', () => {
    const result = validateEvent(
      event({
        name: 'level_complete',
        level_id: 'storage-001',
        attempt: 0,
        duration_ms: -1,
        moves: 1.5,
        free_hints_used: 0,
        ad_hints_used: 0,
      }),
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: 'attempt' }),
        expect.objectContaining({ path: 'duration_ms' }),
        expect.objectContaining({ path: 'moves' }),
      ]),
    );
  });

  it('assertValidEvent returns typed event or throws with details', () => {
    const valid = assertValidEvent(event({ name: 'first_open' })) satisfies AnalyticsEvent;
    expect(valid.name).toBe('first_open');
    expect(() => assertValidEvent(event({ name: 'first_open', platform: 'web' }))).toThrow(
      /platform/,
    );
  });
});
