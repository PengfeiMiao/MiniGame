import { describe, expect, it, vi } from 'vitest';

import {
  DouyinPlatformAdapter,
  PlatformNotInitializedError,
  WechatPlatformAdapter,
  createDefaultPlatformAdapter,
  type MiniAppSdkLike,
  type RewardedVideoAdLike,
} from '../src/index';

type CloseCb = (res: { isEnded?: boolean; isCompleted?: boolean }) => void;
type ErrorCb = (err: { errCode?: number | string; errMsg?: string }) => void;

class FakeRewardedAd implements RewardedVideoAdLike {
  closeCb: CloseCb | null = null;
  errorCb: ErrorCb | null = null;
  showImpl: () => Promise<void> | void = () => undefined;
  loadImpl: (() => Promise<void> | void) | undefined = undefined;
  offCalls = 0;

  show(): Promise<void> | void {
    return this.showImpl();
  }

  load(): Promise<void> | void {
    return this.loadImpl ? this.loadImpl() : undefined;
  }

  onClose(cb: CloseCb): void {
    this.closeCb = cb;
  }

  offClose(cb: CloseCb): void {
    if (this.closeCb === cb) this.closeCb = null;
    this.offCalls++;
  }

  onError(cb: ErrorCb): void {
    this.errorCb = cb;
  }

  offError(cb: ErrorCb): void {
    if (this.errorCb === cb) this.errorCb = null;
    this.offCalls++;
  }
}

function fakeSdk(
  overrides: Partial<MiniAppSdkLike> = {},
  configureAd?: (ad: FakeRewardedAd) => void,
): MiniAppSdkLike & {
  ads: FakeRewardedAd[];
  shown: string[];
  events: Array<{ name: string; data: Record<string, unknown> | undefined }>;
  storage: Map<string, string>;
} {
  const ads: FakeRewardedAd[] = [];
  const shown: string[] = [];
  const events: Array<{ name: string; data: Record<string, unknown> | undefined }> = [];
  const storage = new Map<string, string>();
  return {
    ads,
    shown,
    events,
    storage,
    onShow: vi.fn(),
    offShow: vi.fn(),
    onHide: vi.fn(),
    offHide: vi.fn(),
    getLaunchOptionsSync: () => ({
      scene: 1001,
      query: { traffic_source: 'wechat_channels', count: 3 },
    }),
    getStorageSync: (key: string) => storage.get(key) ?? '',
    setStorageSync: (key: string, value: string) => {
      storage.set(key, value);
    },
    removeStorageSync: (key: string) => {
      storage.delete(key);
    },
    reportEvent: (name: string, data?: Record<string, unknown>) => {
      events.push({ name, data });
    },
    createRewardedVideoAd: (options: { adUnitId: string }) => {
      shown.push(options.adUnitId);
      const ad = new FakeRewardedAd();
      configureAd?.(ad);
      ads.push(ad);
      return ad;
    },
    ...overrides,
  };
}

describe('MiniApp platform adapters', () => {
  it('requires init and keeps platform identity', async () => {
    const sdk = fakeSdk();
    const wechat = new WechatPlatformAdapter({ sdk });
    const douyin = new DouyinPlatformAdapter({ sdk });
    expect(wechat.platform).toBe('wechat');
    expect(douyin.platform).toBe('douyin');
    expect(() => wechat.getStorageItem('k')).toThrow(PlatformNotInitializedError);
    await wechat.init();
    await douyin.init();
    expect(wechat.getLaunchOptions()).toEqual({
      scene: '1001',
      traffic_source: 'wechat_channels',
      count: '3',
    });
  });

  it('normalizes storage and launch options without leaking mutable values', async () => {
    const sdk = fakeSdk();
    const adapter = new WechatPlatformAdapter({ sdk });
    await adapter.init();

    expect(adapter.getStorageItem('missing')).toBeNull();
    expect(adapter.getStorageItem('empty')).toBeNull();
    adapter.setStorageItem('best', '12');
    expect(adapter.getStorageItem('best')).toBe('12');
    adapter.removeStorageItem('best');
    expect(adapter.getStorageItem('best')).toBeNull();

    const options = adapter.getLaunchOptions() as Record<string, string>;
    options.scene = 'mutated';
    expect(adapter.getLaunchOptions()['scene']).toBe('1001');
  });

  it('forwards track and lifecycle events to the SDK', async () => {
    const sdk = fakeSdk();
    const adapter = new DouyinPlatformAdapter({ sdk });
    await adapter.init();
    adapter.track('level_start', { level_id: 'storage-001' });
    expect(sdk.events).toEqual([
      { name: 'level_start', data: { level_id: 'storage-001' } },
    ]);

    const onShow = vi.fn();
    const onHide = vi.fn();
    const unsubShow = adapter.onShow(onShow);
    adapter.onHide(onHide);
    expect(sdk.onShow).toHaveBeenCalledTimes(1);
    expect(sdk.onHide).toHaveBeenCalledTimes(1);
    unsubShow();
    unsubShow();
    expect(adapter.onShow(onShow)).toBeTypeOf('function');
  });

  it('resolves rewarded ads for completed, skipped, unavailable, and error flows', async () => {
    const sdk = fakeSdk();
    const adapter = new WechatPlatformAdapter({
      sdk,
      adUnitIds: { hint: 'adunit-hint' },
    });
    await adapter.init();

    const unavailable = await adapter.showRewardedAd('assist');
    expect(unavailable.status).toBe('unavailable');

    const completedPromise = adapter.showRewardedAd('hint');
    const completedAd = sdk.ads[0]!;
    expect(sdk.shown).toEqual(['adunit-hint']);
    completedAd.closeCb?.({ isEnded: true });
    await expect(completedPromise).resolves.toEqual({ placement: 'hint', status: 'completed' });
    expect(completedAd.offCalls).toBe(2);

    const skippedPromise = adapter.showRewardedAd('hint');
    sdk.ads[1]!.closeCb?.({ isEnded: false });
    await expect(skippedPromise).resolves.toEqual({ placement: 'hint', status: 'skipped' });

    const errorPromise = adapter.showRewardedAd('hint');
    sdk.ads[2]!.errorCb?.({ errCode: 1004, errMsg: 'no fill' });
    await expect(errorPromise).resolves.toEqual({
      placement: 'hint',
      status: 'failed',
      errorCode: '1004',
      errorMessage: 'no fill',
    });
  });

  it('retries show via load once, and settles as failed if both fail', async () => {
    let attempts = 0;
    let created = 0;
    const sdk = fakeSdk({}, (ad) => {
      const index = created++;
      if (index === 0) {
        ad.showImpl = async () => {
          attempts++;
          if (attempts === 1) throw new Error('not loaded');
        };
        ad.loadImpl = async () => undefined;
      } else {
        ad.showImpl = async () => {
          throw { errCode: 500, errMsg: 'show failed' };
        };
        ad.loadImpl = async () => {
          throw { errCode: 500, errMsg: 'load failed' };
        };
      }
    });
    const adapter = new WechatPlatformAdapter({ sdk, adUnitIds: { extra_chance: 'ad-unit' } });
    await adapter.init();

    const retryPromise = adapter.showRewardedAd('extra_chance');
    const retryAd = sdk.ads[0]!;
    await vi.waitFor(() => {
      expect(attempts).toBe(2);
    });
    retryAd.closeCb?.({ isCompleted: true });
    await expect(retryPromise).resolves.toEqual({ placement: 'extra_chance', status: 'completed' });

    const failPromise = adapter.showRewardedAd('extra_chance');
    await expect(failPromise).resolves.toEqual({
      placement: 'extra_chance',
      status: 'failed',
      errorCode: '500',
      errorMessage: 'load failed',
    });
  });

  it('detects wx / tt globals with mock fallback', () => {
    const globalRecord = globalThis as Record<string, unknown>;
    delete globalRecord['wx'];
    delete globalRecord['tt'];
    expect(createDefaultPlatformAdapter().platform).toBe('mock');

    globalRecord['wx'] = fakeSdk();
    try {
      expect(createDefaultPlatformAdapter().platform).toBe('wechat');
    } finally {
      delete globalRecord['wx'];
    }
    globalRecord['tt'] = fakeSdk();
    try {
      expect(createDefaultPlatformAdapter().platform).toBe('douyin');
    } finally {
      delete globalRecord['tt'];
    }
  });
});
