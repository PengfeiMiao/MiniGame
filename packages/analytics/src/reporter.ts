import { validateEvent } from './validate';
import {
  TRAFFIC_PATH_TYPES,
  type AnalyticsEvent,
  type BuildChannel,
  type EventName,
  type Platform,
  type TrafficPathType,
} from './types';

/**
 * Client-side event reporter.
 *
 * Assembles the common event envelope required by the event dictionary
 * (packages/analytics/src/types.ts), validates each event with validateEvent()
 * and forwards it through PlatformAdapter.track() (the backend boundary).
 * No platform SDK calls live here.
 */

export const ANALYTICS_STORAGE_KEYS = {
  installDate: 'analytics.install_date',
  userId: 'analytics.user_id',
  firstOpenSent: 'analytics.first_open_sent',
  sessionCounter: 'analytics.session_counter',
} as const;

export interface AnalyticsBackend {
  getStorageItem(key: string): string | null;
  setStorageItem(key: string, value: string): void;
  track(eventName: string, properties?: Record<string, unknown>): void;
}

export interface AnalyticsReporterOptions {
  platform: Platform;
  buildChannel: BuildChannel;
  appVersion: string;
  levelVersion: string;
  backend: AnalyticsBackend;
  now?: () => Date;
  randomId?: (prefix: string) => string;
}

export type AnalyticsEmitResult =
  | { ok: true; event: AnalyticsEvent }
  | { ok: false; errors: { path: string; message: string }[] };

const INGRESS_KEYS = [
  'traffic_source',
  'path_type',
  'campaign_id',
  'content_id',
  'creator_id',
  'material_variant',
] as const;

function defaultRandomId(prefix: string): string {
  const random = Math.random().toString(36).slice(2, 10);
  const stamp = Date.now().toString(36);
  return `${prefix}-${stamp}-${random}`;
}

function formatLocalDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export class AnalyticsReporter {
  private readonly options: AnalyticsReporterOptions;
  private readonly now: () => Date;
  private readonly randomId: (prefix: string) => string;
  private readonly sessionId: string;
  private readonly installDate: string;
  private readonly userId: string;
  private readonly ingress: Record<string, string>;
  private readonly sessionStartedAt: number;
  private firstOpenSent: boolean;

  constructor(options: AnalyticsReporterOptions) {
    this.options = options;
    this.now = options.now ?? (() => new Date());
    this.randomId = options.randomId ?? defaultRandomId;

    const installed = options.backend.getStorageItem(ANALYTICS_STORAGE_KEYS.installDate);
    if (installed && /^\d{4}-\d{2}-\d{2}$/.test(installed)) {
      this.installDate = installed;
    } else {
      this.installDate = formatLocalDate(this.now());
      options.backend.setStorageItem(ANALYTICS_STORAGE_KEYS.installDate, this.installDate);
    }

    const storedUser = options.backend.getStorageItem(ANALYTICS_STORAGE_KEYS.userId);
    if (storedUser) {
      this.userId = storedUser;
    } else {
      this.userId = this.randomId('user');
      options.backend.setStorageItem(ANALYTICS_STORAGE_KEYS.userId, this.userId);
    }

    this.sessionId = this.randomId('session');
    this.sessionStartedAt = this.now().getTime();
    this.firstOpenSent = options.backend.getStorageItem(ANALYTICS_STORAGE_KEYS.firstOpenSent) === '1';
    this.ingress = this.readIngress(this.now());
  }

  /** Emit first_open on the very first run, then session_start. */
  startSession(): void {
    if (!this.firstOpenSent) {
      const result = this.track('first_open');
      if (result.ok) {
        this.firstOpenSent = true;
        this.options.backend.setStorageItem(ANALYTICS_STORAGE_KEYS.firstOpenSent, '1');
      }
    }
    this.track('session_start');
  }

  /** Emit session_end using the elapsed session duration. */
  endSession(): void {
    const duration = Math.max(0, this.now().getTime() - this.sessionStartedAt);
    this.track('session_end', { duration_ms: duration });
  }

  track(name: EventName, properties: Record<string, unknown> = {}): AnalyticsEmitResult {
    const eventTime = this.now().toISOString();
    const eventId = this.randomId('evt');
    const candidate: Record<string, unknown> = {
      ...this.ingress,
      ...properties,
      name,
      event_id: eventId,
      event_time: eventTime,
      user_id: this.userId,
      platform: this.options.platform,
      build_channel: this.options.buildChannel,
      app_version: this.options.appVersion,
      level_version: this.options.levelVersion,
      session_id: this.sessionId,
      install_date: this.installDate,
    };
    const validation = validateEvent(candidate);
    if (!validation.ok) {
      return { ok: false, errors: validation.errors };
    }
    const event = candidate as unknown as AnalyticsEvent;
    this.options.backend.track(name, event as unknown as Record<string, unknown>);
    return { ok: true, event };
  }

  private readIngress(now: Date): Record<string, string> {
    void now;
    const raw = this.options.backend.getStorageItem('analytics.ingress');
    if (!raw) return {};
    try {
      const parsed: unknown = JSON.parse(raw);
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
      const record = parsed as Record<string, unknown>;
      const ingress: Record<string, string> = {};
      for (const key of INGRESS_KEYS) {
        const value = record[key];
        if (typeof value !== 'string' || value.trim().length === 0) continue;
        if (key === 'path_type' && !(TRAFFIC_PATH_TYPES as readonly string[]).includes(value)) {
          continue;
        }
        ingress[key] = value;
      }
      return ingress;
    } catch {
      return {};
    }
  }
}

/** Store ingress attribution captured from platform launch options for later sessions. */
export function storeIngressAttribution(
  backend: AnalyticsBackend,
  launchOptions: Readonly<Record<string, string>>,
): void {
  const ingress: Record<string, string> = {};
  for (const key of INGRESS_KEYS) {
    const value = launchOptions[key];
    if (typeof value !== 'string' || value.trim().length === 0) continue;
    if (key === 'path_type' && !(TRAFFIC_PATH_TYPES as readonly string[]).includes(value)) continue;
    ingress[key] = value;
  }
  if (Object.keys(ingress).length === 0) return;
  backend.setStorageItem('analytics.ingress', JSON.stringify(ingress));
}

export function isTrafficPathType(value: string): value is TrafficPathType {
  return (TRAFFIC_PATH_TYPES as readonly string[]).includes(value);
}
