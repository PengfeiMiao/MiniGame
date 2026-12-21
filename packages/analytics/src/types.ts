export const PLATFORMS = ['mock', 'wechat', 'douyin'] as const;
export type Platform = (typeof PLATFORMS)[number];

export const BUILD_CHANNELS = ['dev', 'internal', 'test', 'public'] as const;
export type BuildChannel = (typeof BUILD_CHANNELS)[number];

export const TRAFFIC_PATH_TYPES = [
  'self_content',
  'creator_cps',
  'issuer_plan',
  'organic_other',
  'paid',
] as const;
export type TrafficPathType = (typeof TRAFFIC_PATH_TYPES)[number];

export const AD_PLACEMENTS = ['hint', 'extra_chance', 'assist'] as const;
export type AdPlacement = (typeof AD_PLACEMENTS)[number];

export const HINT_TYPES = ['free', 'ad'] as const;
export type HintType = (typeof HINT_TYPES)[number];

export const AD_FAILURE_STAGES = ['request', 'fill', 'show', 'complete'] as const;
export type AdFailureStage = (typeof AD_FAILURE_STAGES)[number];

export const AD_MODES = ['mock', 'real'] as const;
export type AdMode = (typeof AD_MODES)[number];

export const EVENT_NAMES = [
  'first_open',
  'session_start',
  'session_end',
  'tutorial_start',
  'tutorial_complete',
  'level_start',
  'level_complete',
  'level_fail',
  'level_exit',
  'hint_request',
  'ad_request',
  'ad_fill',
  'ad_show',
  'ad_complete',
  'ad_fail',
  'feedback_open',
] as const;
export type EventName = (typeof EVENT_NAMES)[number];

export interface IngressProperties {
  traffic_source?: string;
  path_type?: TrafficPathType;
  campaign_id?: string;
  content_id?: string;
  creator_id?: string;
  material_variant?: string;
}

/**
 * Common properties shared by every event.
 *
 * `user_id` is an anonymous, app-scoped identifier; never put account names,
 * phone numbers, or other personal data here.
 */
export interface CommonProperties extends IngressProperties {
  event_id: string;
  /** ISO-8601 timestamp with timezone, e.g. 2026-12-21T08:00:00.000Z. */
  event_time: string;
  user_id: string;
  platform: Platform;
  /** dev / internal / test / public must stay separated in reporting. */
  build_channel: BuildChannel;
  app_version: string;
  level_version: string;
  session_id: string;
  /** YYYY-MM-DD in the reporting timezone. */
  install_date: string;
}

type EventBase<TName extends EventName> = CommonProperties & { name: TName };

export type FirstOpenEvent = EventBase<'first_open'>;
export type SessionStartEvent = EventBase<'session_start'>;
export type SessionEndEvent = EventBase<'session_end'> & {
  duration_ms: number;
};

export type TutorialStartEvent = EventBase<'tutorial_start'> & {
  tutorial_id: string;
};

export type TutorialCompleteEvent = EventBase<'tutorial_complete'> & {
  tutorial_id: string;
  duration_ms: number;
  steps_completed: number;
};

export type LevelStartEvent = EventBase<'level_start'> & {
  level_id: string;
  attempt: number;
};

export type LevelCompleteEvent = EventBase<'level_complete'> & {
  level_id: string;
  attempt: number;
  duration_ms: number;
  moves: number;
  free_hints_used: number;
  ad_hints_used: number;
};

export type LevelFailEvent = EventBase<'level_fail'> & {
  level_id: string;
  attempt: number;
  duration_ms: number;
  moves: number;
  reason: string;
};

export type LevelExitEvent = EventBase<'level_exit'> & {
  level_id: string;
  attempt: number;
  duration_ms: number;
  /** Progress ratio at exit, from 0 to 1. */
  progress: number;
};

export type HintRequestEvent = EventBase<'hint_request'> & {
  level_id: string;
  attempt: number;
  hint_type: HintType;
};

export type AdRequestEvent = EventBase<'ad_request'> & {
  placement: AdPlacement;
  ad_session_id: string;
  ad_mode: AdMode;
};

export type AdFillEvent = EventBase<'ad_fill'> & {
  placement: AdPlacement;
  ad_session_id: string;
  ad_mode: AdMode;
  filled: boolean;
};

export type AdShowEvent = EventBase<'ad_show'> & {
  placement: AdPlacement;
  ad_session_id: string;
  ad_mode: AdMode;
};

export type AdCompleteEvent = EventBase<'ad_complete'> & {
  placement: AdPlacement;
  ad_session_id: string;
  ad_mode: AdMode;
};

export type AdFailEvent = EventBase<'ad_fail'> & {
  placement: AdPlacement;
  ad_session_id: string;
  ad_mode: AdMode;
  stage: AdFailureStage;
  error_code?: string;
  error_type?: string;
};

export type FeedbackOpenEvent = EventBase<'feedback_open'> & {
  page: string;
};

export type AnalyticsEvent =
  | FirstOpenEvent
  | SessionStartEvent
  | SessionEndEvent
  | TutorialStartEvent
  | TutorialCompleteEvent
  | LevelStartEvent
  | LevelCompleteEvent
  | LevelFailEvent
  | LevelExitEvent
  | HintRequestEvent
  | AdRequestEvent
  | AdFillEvent
  | AdShowEvent
  | AdCompleteEvent
  | AdFailEvent
  | FeedbackOpenEvent;

export interface ValidationIssue {
  path: string;
  message: string;
}

export type EventValidationResult =
  | { ok: true; event: AnalyticsEvent }
  | { ok: false; errors: ValidationIssue[] };
