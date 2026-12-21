import {
  AD_FAILURE_STAGES,
  AD_MODES,
  AD_PLACEMENTS,
  BUILD_CHANNELS,
  EVENT_NAMES,
  HINT_TYPES,
  PLATFORMS,
  TRAFFIC_PATH_TYPES,
  type AnalyticsEvent,
  type EventValidationResult,
  type ValidationIssue,
} from './types';

type UnknownRecord = Record<string, unknown>;

const ISO_DATE_TIME =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const REQUIRED_COMMON_STRINGS = [
  'event_id',
  'user_id',
  'app_version',
  'level_version',
  'session_id',
] as const;

const OPTIONAL_INGRESS_STRINGS = [
  'traffic_source',
  'campaign_id',
  'content_id',
  'creator_id',
  'material_variant',
] as const;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isOneOf<T extends string>(value: unknown, allowed: readonly T[]): value is T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value);
}

class Validator {
  readonly errors: ValidationIssue[] = [];
  private readonly source: UnknownRecord;

  constructor(source: UnknownRecord) {
    this.source = source;
  }

  add(path: string, message: string): void {
    this.errors.push({ path, message });
  }

  has(path: string): boolean {
    return Object.prototype.hasOwnProperty.call(this.source, path);
  }

  raw(path: string): unknown {
    return this.source[path];
  }

  string(path: string, options: { allowEmpty?: boolean } = {}): string | undefined {
    const value = this.source[path];
    if (typeof value !== 'string') {
      this.add(path, 'must be a string');
      return undefined;
    }
    if (options.allowEmpty !== true && value.trim().length === 0) {
      this.add(path, 'must be a non-empty string');
      return undefined;
    }
    return value;
  }

  optionalString(path: string): void {
    if (!this.has(path) || this.source[path] === undefined) return;
    const value = this.source[path];
    if (typeof value !== 'string') {
      this.add(path, 'must be a string when present');
    }
  }

  enumValue<T extends string>(path: string, allowed: readonly T[]): void {
    if (!isOneOf(this.source[path], allowed)) {
      this.add(path, `must be one of: ${allowed.join(', ')}`);
    }
  }

  number(
    path: string,
    options: { integer?: boolean; min?: number; max?: number } = {},
  ): void {
    const value = this.source[path];
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      this.add(path, 'must be a finite number');
      return;
    }
    if (options.integer === true && !Number.isInteger(value)) {
      this.add(path, 'must be an integer');
    }
    if (options.min !== undefined && value < options.min) {
      this.add(path, `must be >= ${options.min}`);
    }
    if (options.max !== undefined && value > options.max) {
      this.add(path, `must be <= ${options.max}`);
    }
  }

  boolean(path: string): void {
    if (typeof this.source[path] !== 'boolean') {
      this.add(path, 'must be a boolean');
    }
  }
}

function validateCommon(v: Validator): void {
  for (const field of REQUIRED_COMMON_STRINGS) {
    v.string(field);
  }
  v.string('event_time');
  const eventTime = v.raw('event_time');
  if (typeof eventTime === 'string' && !ISO_DATE_TIME.test(eventTime)) {
    v.add('event_time', 'must be an ISO-8601 timestamp with timezone');
  }

  v.string('install_date');
  const installDate = v.raw('install_date');
  if (typeof installDate === 'string' && !ISO_DATE.test(installDate)) {
    v.add('install_date', 'must use YYYY-MM-DD');
  }

  v.enumValue('platform', PLATFORMS);
  v.enumValue('build_channel', BUILD_CHANNELS);

  if (v.has('path_type') && v.raw('path_type') !== undefined) {
    v.enumValue('path_type', TRAFFIC_PATH_TYPES);
  }
  for (const field of OPTIONAL_INGRESS_STRINGS) {
    v.optionalString(field);
  }
}

function validateSpecific(v: Validator, eventName: string): void {
  switch (eventName) {
    case 'first_open':
    case 'session_start':
      return;

    case 'session_end':
      v.number('duration_ms', { min: 0 });
      return;

    case 'tutorial_start':
      v.string('tutorial_id');
      return;

    case 'tutorial_complete':
      v.string('tutorial_id');
      v.number('duration_ms', { min: 0 });
      v.number('steps_completed', { integer: true, min: 0 });
      return;

    case 'level_start':
      v.string('level_id');
      v.number('attempt', { integer: true, min: 1 });
      return;

    case 'level_complete':
      v.string('level_id');
      v.number('attempt', { integer: true, min: 1 });
      v.number('duration_ms', { min: 0 });
      v.number('moves', { integer: true, min: 0 });
      v.number('free_hints_used', { integer: true, min: 0 });
      v.number('ad_hints_used', { integer: true, min: 0 });
      return;

    case 'level_fail':
      v.string('level_id');
      v.number('attempt', { integer: true, min: 1 });
      v.number('duration_ms', { min: 0 });
      v.number('moves', { integer: true, min: 0 });
      v.string('reason');
      return;

    case 'level_exit':
      v.string('level_id');
      v.number('attempt', { integer: true, min: 1 });
      v.number('duration_ms', { min: 0 });
      v.number('progress', { min: 0, max: 1 });
      return;

    case 'hint_request':
      v.string('level_id');
      v.number('attempt', { integer: true, min: 1 });
      v.enumValue('hint_type', HINT_TYPES);
      return;

    case 'ad_request':
    case 'ad_show':
    case 'ad_complete':
      v.enumValue('placement', AD_PLACEMENTS);
      v.string('ad_session_id');
      v.enumValue('ad_mode', AD_MODES);
      return;

    case 'ad_fill':
      v.enumValue('placement', AD_PLACEMENTS);
      v.string('ad_session_id');
      v.enumValue('ad_mode', AD_MODES);
      v.boolean('filled');
      return;

    case 'ad_fail':
      v.enumValue('placement', AD_PLACEMENTS);
      v.string('ad_session_id');
      v.enumValue('ad_mode', AD_MODES);
      v.enumValue('stage', AD_FAILURE_STAGES);
      v.optionalString('error_code');
      v.optionalString('error_type');
      return;

    case 'feedback_open':
      v.string('page');
      return;

    default:
      v.add('name', `unknown event name: ${eventName}`);
  }
}

/**
 * Validate an unknown payload against the W1 event dictionary.
 *
 * Extra fields are allowed for forward compatibility; report on required and
 * typed fields only. A valid result casts the payload to `AnalyticsEvent`.
 */
export function validateEvent(input: unknown): EventValidationResult {
  if (!isRecord(input)) {
    return { ok: false, errors: [{ path: '$', message: 'event must be an object' }] };
  }

  const v = new Validator(input);
  const name = input['name'];
  if (!isOneOf(name, EVENT_NAMES)) {
    return {
      ok: false,
      errors: [{ path: 'name', message: `must be one of: ${EVENT_NAMES.join(', ')}` }],
    };
  }

  validateCommon(v);
  validateSpecific(v, name);

  if (v.errors.length > 0) {
    return { ok: false, errors: v.errors };
  }
  return { ok: true, event: input as unknown as AnalyticsEvent };
}

export function assertValidEvent(input: unknown): AnalyticsEvent {
  const result = validateEvent(input);
  if (!result.ok) {
    const detail = result.errors.map((issue) => `${issue.path}: ${issue.message}`).join('; ');
    throw new Error(`Invalid analytics event: ${detail}`);
  }
  return result.event;
}
