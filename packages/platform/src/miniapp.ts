import type { AdPlacement, Platform } from '@minigame/analytics';

import { MockPlatformAdapter } from './mock';
import { PlatformNotInitializedError } from './mock';
import type {
  LifecycleListener,
  PlatformAdapter,
  RewardedAdResult,
  Unsubscribe,
} from './types';

/** Minimal structural view of wx / tt rewarded-video APIs used by the adapters. */
export interface RewardedVideoAdLike {
  show(): Promise<void> | void;
  load?(): Promise<void> | void;
  onClose(cb: (res: { isEnded?: boolean; isCompleted?: boolean }) => void): void;
  offClose?(cb: (res: { isEnded?: boolean; isCompleted?: boolean }) => void): void;
  onError(cb: (err: { errCode?: number | string; errMsg?: string }) => void): void;
  offError?(cb: (err: { errCode?: number | string; errMsg?: string }) => void): void;
}

export interface LaunchOptionsLike {
  scene?: number | string;
  query?: Record<string, unknown>;
}

/** Minimal structural subset shared by WeChat `wx` and Douyin `tt` miniapp SDKs. */
export interface MiniAppSdkLike {
  onShow?(cb: () => void): void;
  offShow?(cb: () => void): void;
  onHide?(cb: () => void): void;
  offHide?(cb: () => void): void;
  getLaunchOptionsSync?(): LaunchOptionsLike;
  getStorageSync?(key: string): unknown;
  setStorageSync?(key: string, value: string): void;
  removeStorageSync?(key: string): void;
  reportEvent?(eventId: string, data?: Record<string, unknown>): void;
  createRewardedVideoAd?(options: { adUnitId: string }): RewardedVideoAdLike;
}

export interface MiniAppAdapterOptions {
  /** Real ad unit ids per placement; missing ids resolve as `unavailable`. */
  adUnitIds?: Partial<Record<AdPlacement, string>> | undefined;
  /** Injectable SDK (defaults to the global `wx` / `tt` at construction). */
  sdk?: MiniAppSdkLike | undefined;
}

function readGlobalSdk(name: 'wx' | 'tt'): MiniAppSdkLike | undefined {
  const candidate = (globalThis as Record<string, unknown>)[name];
  return candidate && typeof candidate === 'object' ? (candidate as MiniAppSdkLike) : undefined;
}

/**
 * Shared WeChat / Douyin adapter implementing the single PlatformAdapter boundary.
 * Prototype code must never branch on `wx` / `tt` directly.
 */
export class MiniAppPlatformAdapter implements PlatformAdapter {
  readonly platform: Platform;

  protected readonly sdk: MiniAppSdkLike | undefined;
  private readonly adUnitIds: Partial<Record<AdPlacement, string>>;
  private initialized = false;
  private readonly showBridges = new Map<LifecycleListener, () => void>();
  private readonly hideBridges = new Map<LifecycleListener, () => void>();

  constructor(platform: Platform, options: MiniAppAdapterOptions = {}) {
    this.platform = platform;
    this.sdk = options.sdk;
    this.adUnitIds = { ...(options.adUnitIds ?? {}) };
  }

  async init(): Promise<void> {
    if (!this.sdk) {
      throw new Error(`${this.platform} miniapp SDK is not available`);
    }
    this.initialized = true;
  }

  onShow(listener: LifecycleListener): Unsubscribe {
    this.ensureInitialized();
    const bridge = (): void => listener();
    this.showBridges.set(listener, bridge);
    this.sdk?.onShow?.(bridge);
    return () => {
      const current = this.showBridges.get(listener);
      if (!current) return;
      this.showBridges.delete(listener);
      try {
        this.sdk?.offShow?.(current);
      } catch {
        // Ignore platform unsubscribe errors.
      }
    };
  }

  onHide(listener: LifecycleListener): Unsubscribe {
    this.ensureInitialized();
    const bridge = (): void => listener();
    this.hideBridges.set(listener, bridge);
    this.sdk?.onHide?.(bridge);
    return () => {
      const current = this.hideBridges.get(listener);
      if (!current) return;
      this.hideBridges.delete(listener);
      try {
        this.sdk?.offHide?.(current);
      } catch {
        // Ignore platform unsubscribe errors.
      }
    };
  }

  getLaunchOptions(): Readonly<Record<string, string>> {
    this.ensureInitialized();
    const result: Record<string, string> = {};
    let raw: LaunchOptionsLike | undefined;
    try {
      raw = this.sdk?.getLaunchOptionsSync?.();
    } catch {
      raw = undefined;
    }
    if (!raw) return result;
    for (const [key, value] of Object.entries(raw.query ?? {})) {
      if (value !== null && value !== undefined) result[key] = String(value);
    }
    if (raw.scene !== undefined && raw.scene !== null) result.scene = String(raw.scene);
    return result;
  }

  getStorageItem(key: string): string | null {
    this.ensureInitialized();
    let value: unknown;
    try {
      value = this.sdk?.getStorageSync?.(key);
    } catch {
      return null;
    }
    if (value === null || value === undefined || value === '') return null;
    return typeof value === 'string' ? value : String(value);
  }

  setStorageItem(key: string, value: string): void {
    this.ensureInitialized();
    try {
      this.sdk?.setStorageSync?.(key, value);
    } catch {
      // Storage failures must not crash gameplay.
    }
  }

  removeStorageItem(key: string): void {
    this.ensureInitialized();
    try {
      this.sdk?.removeStorageSync?.(key);
    } catch {
      // Storage failures must not crash gameplay.
    }
  }

  track(eventName: string, properties: Record<string, unknown> = {}): void {
    this.ensureInitialized();
    try {
      this.sdk?.reportEvent?.(eventName, properties);
    } catch {
      // Analytics failures must not crash gameplay.
    }
  }

  async showRewardedAd(placement: AdPlacement): Promise<RewardedAdResult> {
    this.ensureInitialized();
    const adUnitId = this.adUnitIds[placement];
    if (!adUnitId || !this.sdk?.createRewardedVideoAd) {
      return {
        placement,
        status: 'unavailable',
        errorMessage: `No rewarded video ad configured for placement "${placement}"`,
      };
    }

    let ad: RewardedVideoAdLike;
    try {
      ad = this.sdk.createRewardedVideoAd({ adUnitId });
    } catch (error) {
      const err = error as { errCode?: number | string; errMsg?: string; message?: string };
      return {
        placement,
        status: 'failed',
        ...(err?.errCode !== undefined ? { errorCode: String(err.errCode) } : {}),
        errorMessage: err?.errMsg ?? err?.message ?? 'createRewardedVideoAd failed',
      };
    }

    return new Promise<RewardedAdResult>((resolve) => {
      let settled = false;
      const onClose = (res: { isEnded?: boolean; isCompleted?: boolean }): void => {
        const completed = res?.isEnded === true || res?.isCompleted === true;
        finish({ placement, status: completed ? 'completed' : 'skipped' });
      };
      const onError = (err: { errCode?: number | string; errMsg?: string }): void => {
        finish({
          placement,
          status: 'failed',
          ...(err?.errCode !== undefined ? { errorCode: String(err.errCode) } : {}),
          ...(err?.errMsg !== undefined ? { errorMessage: err.errMsg } : {}),
        });
      };
      const finish = (result: RewardedAdResult): void => {
        if (settled) return;
        settled = true;
        try {
          ad.offClose?.(onClose);
          ad.offError?.(onError);
        } catch {
          // Ignore cleanup errors from SDK implementations.
        }
        resolve(result);
      };

      try {
        ad.onClose(onClose);
        ad.onError(onError);
      } catch (error) {
        const err = error as { errCode?: number | string; errMsg?: string; message?: string };
        finish({
          placement,
          status: 'failed',
          ...(err?.errCode !== undefined ? { errorCode: String(err.errCode) } : {}),
          errorMessage: err?.errMsg ?? err?.message ?? 'ad listener setup failed',
        });
        return;
      }

      const start = async (): Promise<void> => {
        try {
          await ad.show();
        } catch (showError) {
          if (typeof ad.load === 'function') {
            try {
              await ad.load();
              await ad.show();
              return;
            } catch (retryError) {
              const err = retryError as { errCode?: number | string; errMsg?: string; message?: string };
              finish({
                placement,
                status: 'failed',
                ...(err?.errCode !== undefined ? { errorCode: String(err.errCode) } : {}),
                errorMessage: err?.errMsg ?? err?.message ?? 'rewarded ad show failed',
              });
              return;
            }
          }
          const err = showError as { errCode?: number | string; errMsg?: string; message?: string };
          finish({
            placement,
            status: 'failed',
            ...(err?.errCode !== undefined ? { errorCode: String(err.errCode) } : {}),
            errorMessage: err?.errMsg ?? err?.message ?? 'rewarded ad show failed',
          });
        }
      };
      void start();
    });
  }

  private ensureInitialized(): void {
    if (!this.initialized) {
      throw new PlatformNotInitializedError();
    }
  }
}

export class WechatPlatformAdapter extends MiniAppPlatformAdapter {
  constructor(options: MiniAppAdapterOptions = {}) {
    super('wechat', { ...options, sdk: options.sdk ?? readGlobalSdk('wx') });
  }
}

export class DouyinPlatformAdapter extends MiniAppPlatformAdapter {
  constructor(options: MiniAppAdapterOptions = {}) {
    super('douyin', { ...options, sdk: options.sdk ?? readGlobalSdk('tt') });
  }
}

export interface CreateDefaultPlatformOptions {
  adUnitIds?: Partial<Record<AdPlacement, string>> | undefined;
}

/**
 * Detect the current runtime host and return the matching adapter.
 * Hosts without `wx`/`tt` (browser preview, unit tests) fall back to the mock.
 */
export function createDefaultPlatformAdapter(
  options: CreateDefaultPlatformOptions = {},
): PlatformAdapter {
  const wx = readGlobalSdk('wx');
  if (wx) return new WechatPlatformAdapter({ adUnitIds: options.adUnitIds, sdk: wx });
  const tt = readGlobalSdk('tt');
  if (tt) return new DouyinPlatformAdapter({ adUnitIds: options.adUnitIds, sdk: tt });
  return new MockPlatformAdapter();
}
