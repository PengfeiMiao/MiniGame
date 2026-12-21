import {
  DIFFICULTY_TIERS,
  GAME_KINDS,
  SOLVER_STATUSES,
  type GridCell,
  type LevelDefinition,
  type LevelValidationIssue,
  type LevelValidationResult,
} from './types';

type UnknownRecord = Record<string, unknown>;

const ISO_DATE_TIME =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/;

const ID_PATTERN = /^(storage|parking|arrow)-(\d{3})$/;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isOneOf<T extends string>(value: unknown, allowed: readonly T[]): value is T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value);
}

class LevelValidator {
  readonly errors: LevelValidationIssue[] = [];

  add(path: string, message: string): void {
    this.errors.push({ path, message });
  }

  record(path: string, value: unknown): value is UnknownRecord {
    if (!isRecord(value)) {
      this.add(path, 'must be an object');
      return false;
    }
    return true;
  }

  nonEmptyString(path: string, value: unknown): value is string {
    if (typeof value !== 'string' || value.trim().length === 0) {
      this.add(path, 'must be a non-empty string');
      return false;
    }
    return true;
  }

  optionalString(path: string, value: unknown): void {
    if (value === undefined) return;
    if (typeof value !== 'string') {
      this.add(path, 'must be a string when present');
    }
  }

  integer(
    path: string,
    value: unknown,
    options: { min?: number; max?: number } = {},
  ): value is number {
    if (typeof value !== 'number' || !Number.isInteger(value)) {
      this.add(path, 'must be an integer');
      return false;
    }
    if (options.min !== undefined && value < options.min) {
      this.add(path, `must be >= ${options.min}`);
      return false;
    }
    if (options.max !== undefined && value > options.max) {
      this.add(path, `must be <= ${options.max}`);
      return false;
    }
    return true;
  }
}

function validateGridCells(
  v: LevelValidator,
  path: string,
  value: unknown,
  width: number,
  height: number,
): void {
  if (value === undefined) return;
  if (!Array.isArray(value)) {
    v.add(path, 'must be an array when present');
    return;
  }

  const seen = new Set<string>();
  value.forEach((cell, index) => {
    const cellPath = `${path}[${index}]`;
    if (!v.record(cellPath, cell)) return;
    const x = cell['x'];
    const y = cell['y'];
    const xOk = v.integer(`${cellPath}.x`, x, { min: 0, max: width - 1 });
    const yOk = v.integer(`${cellPath}.y`, y, { min: 0, max: height - 1 });
    if (!xOk || !yOk) return;
    const key = `${String(x)},${String(y)}`;
    if (seen.has(key)) {
      v.add(cellPath, 'duplicate cell coordinate');
    }
    seen.add(key);
  });
}

function validateSolverMeta(v: LevelValidator, value: unknown): void {
  if (!v.record('solver_meta', value)) return;

  if (!isOneOf(value['status'], SOLVER_STATUSES)) {
    v.add('solver_meta.status', `must be one of: ${SOLVER_STATUSES.join(', ')}`);
  }

  for (const field of ['min_steps', 'reference_steps'] as const) {
    const metric = value[field];
    if (metric !== undefined) {
      v.integer(`solver_meta.${field}`, metric, { min: 0 });
    }
  }

  if (value['solution'] !== undefined) {
    if (!Array.isArray(value['solution'])) {
      v.add('solver_meta.solution', 'must be an array when present');
    } else {
      value['solution'].forEach((step, index) => {
        if (!isRecord(step)) {
          v.add(`solver_meta.solution[${index}]`, 'must be an object');
        }
      });
    }
  }

  const checkedAt = value['checked_at'];
  if (checkedAt !== undefined) {
    if (typeof checkedAt !== 'string' || !ISO_DATE_TIME.test(checkedAt)) {
      v.add('solver_meta.checked_at', 'must be an ISO-8601 timestamp with timezone');
    }
  }
  v.optionalString('solver_meta.checked_by', value['checked_by']);

  if (value['status'] === 'verified') {
    if (!Array.isArray(value['solution']) || value['solution'].length === 0) {
      v.add('solver_meta.solution', 'must be a non-empty array when status is verified');
    }
    if (typeof checkedAt !== 'string' || checkedAt.length === 0) {
      v.add('solver_meta.checked_at', 'is required when status is verified');
    }
  }
}

function validateCore(v: LevelValidator, input: UnknownRecord): void {
  if (input['schema_version'] !== 1) {
    v.add('schema_version', 'must be 1');
  }

  const game = input['game'];
  const gameValid = isOneOf(game, GAME_KINDS);
  if (!gameValid) {
    v.add('game', `must be one of: ${GAME_KINDS.join(', ')}`);
  }

  const id = input['id'];
  if (typeof id !== 'string' || !ID_PATTERN.test(id)) {
    v.add('id', 'must match <storage|parking|arrow>-<3 digits>');
  } else if (gameValid) {
    const prefix = id.slice(0, id.indexOf('-'));
    if (prefix !== game) {
      v.add('id', 'prefix must match game');
    }
  }

  v.integer('version', input['version'], { min: 1 });
  v.nonEmptyString('theme', input['theme']);
  if (!isOneOf(input['difficulty_tier'], DIFFICULTY_TIERS)) {
    v.add('difficulty_tier', `must be one of: ${DIFFICULTY_TIERS.join(', ')}`);
  }

  const rules = input['rules'];
  if (!Array.isArray(rules) || rules.length === 0) {
    v.add('rules', 'must be a non-empty array');
  } else {
    const seen = new Set<string>();
    rules.forEach((rule, index) => {
      if (typeof rule !== 'string' || rule.trim().length === 0) {
        v.add(`rules[${index}]`, 'must be a non-empty string');
        return;
      }
      if (seen.has(rule)) {
        v.add(`rules[${index}]`, 'duplicate rule identifier');
      }
      seen.add(rule);
    });
  }

  let boardWidth = 0;
  let boardHeight = 0;
  const board = input['board'];
  if (v.record('board', board)) {
    const widthOk = v.integer('board.width', board['width'], { min: 1, max: 100 });
    const heightOk = v.integer('board.height', board['height'], { min: 1, max: 100 });
    if (widthOk) boardWidth = board['width'] as number;
    if (heightOk) boardHeight = board['height'] as number;
    if (widthOk && heightOk) {
      validateGridCells(
        v,
        'board.blocked_cells',
        board['blocked_cells'],
        boardWidth,
        boardHeight,
      );
    }
  }

  const goal = input['goal'];
  if (v.record('goal', goal)) {
    v.nonEmptyString('goal.type', goal['type']);
    if (goal['params'] !== undefined) {
      v.record('goal.params', goal['params']);
    }
  }

  if (!isRecord(input['content'])) {
    v.add('content', 'must be an object');
  }

  validateSolverMeta(v, input['solver_meta']);

  const authoring = input['authoring'];
  if (v.record('authoring', authoring)) {
    v.integer('authoring.expected_difficulty', authoring['expected_difficulty'], {
      min: 1,
      max: 5,
    });
    v.integer('authoring.playtest_count', authoring['playtest_count'], { min: 0 });
    v.optionalString('authoring.notes', authoring['notes']);
  }
}

export function validateLevel(input: unknown): LevelValidationResult {
  if (!isRecord(input)) {
    return { ok: false, errors: [{ path: '$', message: 'level must be an object' }] };
  }

  const v = new LevelValidator();
  validateCore(v, input);

  if (v.errors.length > 0) {
    return { ok: false, errors: v.errors };
  }
  return { ok: true, level: input as unknown as LevelDefinition };
}

/**
 * Stronger check for levels entering a test or public build.
 * Game-specific solvers must still fill in solver_meta using their own verified result.
 */
export function validatePublishableLevel(input: unknown): LevelValidationResult {
  const result = validateLevel(input);
  if (!result.ok) return result;

  const issues: LevelValidationIssue[] = [];
  const solver = result.level.solver_meta;
  if (solver.status !== 'verified') {
    issues.push({ path: 'solver_meta.status', message: 'must be verified before publishing' });
  }
  if (solver.checked_at === undefined) {
    issues.push({ path: 'solver_meta.checked_at', message: 'is required before publishing' });
  }
  if (solver.solution === undefined || solver.solution.length === 0) {
    issues.push({ path: 'solver_meta.solution', message: 'is required before publishing' });
  }

  if (issues.length > 0) {
    return { ok: false, errors: issues };
  }
  return result;
}

export function assertPublishableLevel(input: unknown): LevelDefinition {
  const result = validatePublishableLevel(input);
  if (!result.ok) {
    const detail = result.errors.map((issue) => `${issue.path}: ${issue.message}`).join('; ');
    throw new Error(`Level is not publishable: ${detail}`);
  }
  return result.level;
}

export type { GridCell };
