import type { AdPlacement, Platform } from '@minigame/analytics';

export type LifecycleListener = () => void;
export type Unsubscribe = () => void;

export type RewardedAdStatus = 'completed' | 'skipped' | 'unavailable' | 'failed';

/**
 * Reward is only granted when status is `completed`.
 * Real adapters translate platform callbacks into this normalized result.
 */
export interface RewardedAdResult {
  placement: AdPlacement;
  status: RewardedAdStatus;
  errorCode?: string;
  errorMessage?: string;
}

/**
 * Single boundary between gameplay code and platform SDKs.
 *
 * Prototypes must not branch on WeChat/Douyin globals outside implementations
 * of this interface.
 */
export interface PlatformAdapter {
  readonly platform: Platform;

  init(): Promise<void>;

  /** App returned to foreground. */
  onShow(listener: LifecycleListener): Unsubscribe;
  /** App moved to background. */
  onHide(listener: LifecycleListener): Unsubscribe;

  getLaunchOptions(): Readonly<Record<string, string>>;

  getStorageItem(key: string): string | null;
  setStorageItem(key: string, value: string): void;
  removeStorageItem(key: string): void;

  track(eventName: string, properties?: Record<string, unknown>): void;

  /**
   * Present a user-initiated rewarded video ad and resolve when the flow ends.
   * This must never reject for ordinary outcomes such as skipped/unavailable;
   * use `status: 'failed'` for recoverable ad errors.
   */
  showRewardedAd(placement: AdPlacement): Promise<RewardedAdResult>;
}
