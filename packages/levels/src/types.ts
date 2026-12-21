export const GAME_KINDS = ['storage', 'parking', 'arrow'] as const;
export type GameKind = (typeof GAME_KINDS)[number];

export const DIFFICULTY_TIERS = ['tutorial', 'intermediate', 'challenge'] as const;
export type DifficultyTier = (typeof DIFFICULTY_TIERS)[number];

export const SOLVER_STATUSES = ['pending', 'verified', 'failed'] as const;
export type SolverStatus = (typeof SOLVER_STATUSES)[number];

export interface GridCell {
  /** Zero-based column from the left. */
  x: number;
  /** Zero-based row from the top. */
  y: number;
}

export interface BoardDefinition {
  width: number;
  height: number;
  blocked_cells?: GridCell[];
}

export interface GoalDefinition {
  /** Game-specific goal identifier frozen in the gameplay spec. */
  type: string;
  params?: Record<string, unknown>;
}

/** Game-specific move/state payload; detailed shape is owned by each game's solver. */
export type SolverStep = Record<string, unknown>;

export interface SolverMeta {
  status: SolverStatus;
  min_steps?: number;
  reference_steps?: number;
  solution?: SolverStep[];
  /** ISO-8601 timestamp with timezone, required when status is verified. */
  checked_at?: string;
  checked_by?: string;
}

export interface AuthoringMeta {
  /** Expected difficulty from 1 (easiest) to 5 (hardest). */
  expected_difficulty: number;
  playtest_count: number;
  notes?: string;
}

/**
 * Unified level envelope v1.
 *
 * `content` holds game-specific elements (items, vehicles, arrows, constraints).
 * Game-specific content validation and solver implementations land in W2+.
 */
export interface LevelDefinition {
  schema_version: 1;
  /** `<game>-<3 digits>`, e.g. storage-001. Prefix must match `game`. */
  id: string;
  game: GameKind;
  /** Content revision, starts at 1 and increments on any data change. */
  version: number;
  theme: string;
  difficulty_tier: DifficultyTier;
  /** Rule identifiers configured for this level; must be unique. */
  rules: string[];
  board: BoardDefinition;
  goal: GoalDefinition;
  content: Record<string, unknown>;
  solver_meta: SolverMeta;
  authoring: AuthoringMeta;
}

export interface LevelValidationIssue {
  path: string;
  message: string;
}

export type LevelValidationResult =
  | { ok: true; level: LevelDefinition }
  | { ok: false; errors: LevelValidationIssue[] };
