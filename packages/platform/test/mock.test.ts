import { describe, expect, it, vi } from 'vitest';

import {
  MockPlatformAdapter,
  PlatformNotInitializedError,
} from '../src/index';

describe('MockPlatformAdapter', () => {
  it('requires init before platform calls', () => {
    const adapter = new MockPlatformAdapter();
    expect(() => adapter.getStorageItem('slot')).toThrow(PlatformNotInitializedError);
    expect(() => adapter.track('first_open')).toThrow(PlatformNotInitializedError);
    expect(() => adapter.setStorageItem('slot', '1')).toThrow(PlatformNotInitializedError);
  });

  it('manages storage and launch options without exposing mutable references', async () => {
    const adapter = new MockPlatformAdapter({
      launchOptions: { scene: '1001' },
      initialStorage: { bestLevel: '3' },
    });
    await adapter.init();

    expect(adapter.getStorageItem('bestLevel')).toBe('3');
    expect(adapter.getStorageItem('missing')).toBeNull();
    adapter.setStorageItem('bestLevel', '4');
    expect(adapter.getStorageItem('bestLevel')).toBe('4');
    adapter.removeStorageItem('bestLevel');
    expect(adapter.getStorageItem('bestLevel')).toBeNull();

    const launchOptions = adapter.getLaunchOptions() as Record<string, string>;
    launchOptions['scene'] = 'mutated';
    expect(adapter.getLaunchOptions()['scene']).toBe('1001');
  });

  it('records copied analytics properties and ignores later mutation', async () => {
    const adapter = new MockPlatformAdapter();
    await adapter.init();

    const props = { level_id: 'storage-001' };
    adapter.track('level_start', props);
    props.level_id = 'mutated';

    expect(adapter.getTrackedEvents()).toEqual([
      { name: 'level_start', properties: { level_id: 'storage-001' } },
    ]);
  });

  it('supports lifecycle subscribe/unsubscribe and simulated transitions', async () => {
    const adapter = new MockPlatformAdapter();
    await adapter.init();
    const onShow = vi.fn();
    const onHide = vi.fn();

    const unsubscribeShow = adapter.onShow(onShow);
    adapter.onHide(onHide);
    adapter.simulateShow();
    adapter.simulateHide();
    unsubscribeShow();
    adapter.simulateShow();

    expect(onShow).toHaveBeenCalledTimes(1);
    expect(onHide).toHaveBeenCalledTimes(1);
  });

  it('returns normalized rewarded ad outcomes and records requests', async () => {
    const adapter = new MockPlatformAdapter({
      rewardedAdOutcomes: { extra_chance: { status: 'skipped' } },
    });
    adapter.setRewardedAdOutcome('assist', {
      status: 'failed',
      errorCode: 'NO_FILL',
      errorMessage: 'ad server returned no fill',
    });
    await adapter.init();

    await expect(adapter.showRewardedAd('hint')).resolves.toEqual({
      placement: 'hint',
      status: 'completed',
    });
    await expect(adapter.showRewardedAd('extra_chance')).resolves.toEqual({
      placement: 'extra_chance',
      status: 'skipped',
    });
    await expect(adapter.showRewardedAd('assist')).resolves.toEqual({
      placement: 'assist',
      status: 'failed',
      errorCode: 'NO_FILL',
      errorMessage: 'ad server returned no fill',
    });
    expect(adapter.getRewardedAdRequests()).toEqual(['hint', 'extra_chance', 'assist']);
  });
});
