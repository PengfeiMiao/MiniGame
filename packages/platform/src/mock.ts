import type { AdPlacement } from '@minigame/analytics';

import type {
  LifecycleListener,
  PlatformAdapter,
  RewardedAdResult,
  Unsubscribe,
} from './types';

export class PlatformNotInitializedError extends Error {
  constructor() {
    super('PlatformAdapter.init() must complete before calling this method');
    this.name = 'PlatformNotInitializedError';
  }
}

export type MockRewardedAdOutcome = Omit<RewardedAdResult, 'placement'>;

export interface MockPlatformOptions {
  launchOptions?: Record<string, string>;
  rewardedAdOutcomes?: Partial<Record<AdPlacement, MockRewardedAdOutcome>>;
  initialStorage?: Record<string, string>;
}

export interface MockTrackedEvent {
  name: string;
  properties: Record<string, unknown>;
}

/**
 * In-memory adapter for unit tests and local prototype runs.
 *
 * It intentionally has no real platform behavior. Tests can inspect tracked
 * events/storage and simulate lifecycle transitions or ad outcomes.
 */
export class MockPlatformAdapter implements PlatformAdapter {
  readonly platform = 'mock' as const;

  private initialized = false;
  private readonly launchOptions: Record<string, string>;
  private readonly storage = new Map<string, string>();
  private readonly trackedEvents: MockTrackedEvent[] = [];
  private readonly rewardedAdRequests: AdPlacement[] = [];
  private readonly rewardedAdOutcomes = new Map<AdPlacement, MockRewardedAdOutcome>();
  private readonly showListeners = new Set<LifecycleListener>();
  private readonly hideListeners = new Set<LifecycleListener>();

  constructor(options: MockPlatformOptions = {}) {
    this.launchOptions = { ...options.launchOptions };
    for (const [key, value] of Object.entries(options.initialStorage ?? {})) {
      this.storage.set(key, value);
    }
    for (const [placement, outcome] of Object.entries(options.rewardedAdOutcomes ?? {})) {
      if (outcome !== undefined) {
        this.rewardedAdOutcomes.set(placement as AdPlacement, { ...outcome });
      }
    }
  }

  async init(): Promise<void> {
    this.initialized = true;
  }

  onShow(listener: LifecycleListener): Unsubscribe {
    this.showListeners.add(listener);
    return () => {
      this.showListeners.delete(listener);
    };
  }

  onHide(listener: LifecycleListener): Unsubscribe {
    this.hideListeners.add(listener);
    return () => {
      this.hideListeners.delete(listener);
    };
  }

  getLaunchOptions(): Readonly<Record<string, string>> {
    this.ensureInitialized();
    return { ...this.launchOptions };
  }

  getStorageItem(key: string): string | null {
    this.ensureInitialized();
    return this.storage.get(key) ?? null;
  }

  setStorageItem(key: string, value: string): void {
    this.ensureInitialized();
    this.storage.set(key, value);
  }

  removeStorageItem(key: string): void {
    this.ensureInitialized();
    this.storage.delete(key);
  }

  track(eventName: string, properties: Record<string, unknown> = {}): void {
    this.ensureInitialized();
    this.trackedEvents.push({ name: eventName, properties: { ...properties } });
  }

  async showRewardedAd(placement: AdPlacement): Promise<RewardedAdResult> {
    this.ensureInitialized();
    this.rewardedAdRequests.push(placement);
    const configured = this.rewardedAdOutcomes.get(placement);
    return configured === undefined
      ? { placement, status: 'completed' }
      : { ...configured, placement };
  }

  // ---- Test / local-debug helpers (not part of PlatformAdapter) ----

  setRewardedAdOutcome(placement: AdPlacement, outcome: MockRewardedAdOutcome): void {
    this.rewardedAdOutcomes.set(placement, { ...outcome });
  }

  getTrackedEvents(): readonly MockTrackedEvent[] {
    return this.trackedEvents.map((item) => ({
      name: item.name,
      properties: { ...item.properties },
    }));
  }

  getRewardedAdRequests(): readonly AdPlacement[] {
    return [...this.rewardedAdRequests];
  }

  simulateShow(): void {
    for (const listener of Array.from(this.showListeners)) listener();
  }

  simulateHide(): void {
    for (const listener of Array.from(this.hideListeners)) listener();
  }

  private ensureInitialized(): void {
    if (!this.initialized) {
      throw new PlatformNotInitializedError();
    }
  }
}
