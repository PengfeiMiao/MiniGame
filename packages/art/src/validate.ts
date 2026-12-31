import {
  ART_CATEGORIES,
  ART_DIRECTIONS,
  ART_GAME_BUDGETS,
  ART_GAMES,
  ART_HARD_LIMITS,
  ART_SHADOW_MODES,
  ART_TEXTURE_KINDS,
  ART_Z_ORDER_MODES,
  type ArtBudgetOverrides,
  type ArtCategory,
  type ArtGame,
  type ArtManifest,
  type ArtValidationIssue,
  type ArtValidationResult,
} from './types';

type UnknownRecord = Record<string, unknown>;

const ISO_DATE_TIME =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/;

const FILE_NAME_PATTERN = /^[a-z0-9][a-z0-9_]*(@(?:1x|1\.5x|2x))?\.(?:png|jpg)$/;

export interface ValidateArtManifestOptions {
  /** Test-only / higher-level override of the per-game internal budget. */
  budget?: ArtBudgetOverrides;
}

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isOneOf<T extends string>(value: unknown, allowed: readonly T[]): value is T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function spriteIdPattern(game: ArtGame, category: ArtCategory): RegExp {
  return new RegExp(`^${game}_${category}_[a-z0-9]+(?:_[a-z0-9]+)*$`);
}

class ArtValidator {
  readonly errors: ArtValidationIssue[] = [];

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

function validateTextures(
  v: ArtValidator,
  input: UnknownRecord,
  game: ArtGame,
  maxSide: number,
): Map<string, UnknownRecord> {
  const byFile = new Map<string, UnknownRecord>();
  const textures = input['textures'];
  if (!Array.isArray(textures) || textures.length === 0) {
    v.add('textures', 'must be a non-empty array');
    return byFile;
  }

  textures.forEach((texture, index) => {
    const path = `textures[${index}]`;
    if (!v.record(path, texture)) return;

    const fileOk = v.nonEmptyString(`${path}.file`, texture['file']);
    if (fileOk) {
      const file = texture['file'] as string;
      if (!FILE_NAME_PATTERN.test(file)) {
        v.add(`${path}.file`, 'must be lowercase snake_case .png or .jpg (optional @1x/@1.5x/@2x suffix)');
      }
      if (!file.startsWith(`${game}_`)) {
        v.add(`${path}.file`, `must start with ${game}_`);
      }
      if (byFile.has(file)) {
        v.add(`${path}.file`, 'duplicate texture file');
      }
      byFile.set(file, texture);
    }

    const kindOk = isOneOf(texture['kind'], ART_TEXTURE_KINDS);
    if (!kindOk) {
      v.add(`${path}.kind`, `must be one of: ${ART_TEXTURE_KINDS.join(', ')}`);
    } else if (kindOk && texture['kind'] === 'atlas' && typeof texture['file'] === 'string') {
      const atlasPattern = new RegExp(`^${game}_atlas_[a-z0-9]+_[0-9]{2}\\.png$`);
      if (!atlasPattern.test(texture['file'])) {
        v.add(`${path}.file`, `atlas files must match ${game}_atlas_<group>_<NN>.png`);
      }
    }

    v.integer(`${path}.width`, texture['width'], { min: 1, max: maxSide });
    v.integer(`${path}.height`, texture['height'], { min: 1, max: maxSide });
    v.integer(`${path}.bytes`, texture['bytes'], { min: 0 });
  });

  return byFile;
}

function validateSprites(
  v: ArtValidator,
  input: UnknownRecord,
  game: ArtGame,
  texturesByFile: Map<string, UnknownRecord>,
): void {
  const sprites = input['sprites'];
  if (!Array.isArray(sprites) || sprites.length === 0) {
    v.add('sprites', 'must be a non-empty array');
    return;
  }

  const seenIds = new Set<string>();
  sprites.forEach((sprite, index) => {
    const path = `sprites[${index}]`;
    if (!v.record(path, sprite)) return;

    const idOk = v.nonEmptyString(`${path}.id`, sprite['id']);
    if (idOk) {
      const id = sprite['id'] as string;
      if (seenIds.has(id)) v.add(`${path}.id`, 'duplicate sprite id');
      seenIds.add(id);
    }

    if (sprite['game'] !== game) {
      v.add(`${path}.game`, `must match manifest game (${game})`);
    }

    const category = sprite['category'];
    const categoryOk = isOneOf(category, ART_CATEGORIES);
    if (!categoryOk) {
      v.add(`${path}.category`, `must be one of: ${ART_CATEGORIES.join(', ')}`);
    } else if (idOk) {
      const id = sprite['id'] as string;
      if (!spriteIdPattern(game, category).test(id)) {
        v.add(`${path}.id`, `must match <${game}>_${category}_<element>[_<variant>]`);
      }
    }

    const file = sprite['file'];
    let texture: UnknownRecord | undefined;
    if (v.nonEmptyString(`${path}.file`, file)) {
      texture = texturesByFile.get(file as string);
      if (texture === undefined) {
        v.add(`${path}.file`, 'must reference a file listed in textures');
      }
    }

    const frame = sprite['frame'];
    if (v.record(`${path}.frame`, frame)) {
      const xOk = v.integer(`${path}.frame.x`, frame['x'], { min: 0 });
      const yOk = v.integer(`${path}.frame.y`, frame['y'], { min: 0 });
      const wOk = v.integer(`${path}.frame.w`, frame['w'], { min: 1 });
      const hOk = v.integer(`${path}.frame.h`, frame['h'], { min: 1 });
      if (xOk && yOk && wOk && hOk && texture !== undefined) {
        const tw = texture['width'];
        const th = texture['height'];
        if (typeof tw === 'number' && typeof th === 'number') {
          if ((frame['x'] as number) + (frame['w'] as number) > tw) {
            v.add(`${path}.frame`, 'frame exceeds texture width');
          }
          if ((frame['y'] as number) + (frame['h'] as number) > th) {
            v.add(`${path}.frame`, 'frame exceeds texture height');
          }
        }
      }
    }

    const logical = sprite['logical_size'];
    if (!Array.isArray(logical) || logical.length !== 2) {
      v.add(`${path}.logical_size`, 'must be [width, height]');
    } else if (!isFiniteNumber(logical[0]) || !isFiniteNumber(logical[1]) || logical[0] <= 0 || logical[1] <= 0) {
      v.add(`${path}.logical_size`, 'width and height must be positive finite numbers');
    }

    const pivot = sprite['pivot'];
    if (!Array.isArray(pivot) || pivot.length !== 2) {
      v.add(`${path}.pivot`, 'must be [x, y] normalized');
    } else {
      const px = pivot[0];
      const py = pivot[1];
      if (!isFiniteNumber(px) || !isFiniteNumber(py) || px < 0 || px > 1 || py < 0 || py > 1) {
        v.add(`${path}.pivot`, 'pivot values must be within [0, 1]');
      }
    }

    if (sprite['footprint'] !== undefined) {
      const footprint = sprite['footprint'];
      if (v.record(`${path}.footprint`, footprint)) {
        v.integer(`${path}.footprint.cols`, footprint['cols'], { min: 1 });
        v.integer(`${path}.footprint.rows`, footprint['rows'], { min: 1 });
      }
    }

    const direction = sprite['direction'];
    const directionOk = direction === null || isOneOf(direction, ART_DIRECTIONS);
    if (!directionOk) {
      v.add(`${path}.direction`, `must be null or one of: ${ART_DIRECTIONS.join(', ')}`);
    }
    if (categoryOk && directionOk) {
      if ((category === 'vehicle' || category === 'token') && direction === null) {
        v.add(`${path}.direction`, `is required for category ${category}`);
      }
      if ((category === 'bg' || category === 'fx' || category === 'icon') && direction !== null) {
        v.add(`${path}.direction`, `must be null for category ${category}`);
      }
    }

    if (!isOneOf(sprite['z_order'], ART_Z_ORDER_MODES)) {
      v.add(`${path}.z_order`, `must be one of: ${ART_Z_ORDER_MODES.join(', ')}`);
    }
    if (!isOneOf(sprite['shadow'], ART_SHADOW_MODES)) {
      v.add(`${path}.shadow`, `must be one of: ${ART_SHADOW_MODES.join(', ')}`);
    }

    v.nonEmptyString(`${path}.source_blend`, sprite['source_blend']);
    v.nonEmptyString(`${path}.license`, sprite['license']);
  });
}

function validateBudget(
  v: ArtValidator,
  input: UnknownRecord,
  game: ArtGame,
  options: ValidateArtManifestOptions,
): void {
  const base = ART_GAME_BUDGETS[game];
  const budget = {
    maxTextures: options.budget?.maxTextures ?? base.maxTextures,
    maxArtBytes: options.budget?.maxArtBytes ?? base.maxArtBytes,
    maxTextureSide: options.budget?.maxTextureSide ?? base.maxTextureSide,
  };

  if (budget.maxTextureSide > ART_HARD_LIMITS.maxTextureSide) {
    v.add('budget.maxTextureSide', `must not exceed hard limit ${ART_HARD_LIMITS.maxTextureSide}`);
  }

  const textures = input['textures'];
  if (Array.isArray(textures)) {
    if (textures.length > budget.maxTextures) {
      v.add('textures', `texture count ${textures.length} exceeds ${game} budget ${budget.maxTextures}`);
    }
    if (textures.length > ART_HARD_LIMITS.maxTextures) {
      v.add('textures', `texture count exceeds hard limit ${ART_HARD_LIMITS.maxTextures}`);
    }
    let totalBytes = 0;
    let bytesKnown = true;
    for (const texture of textures) {
      if (!isRecord(texture)) { bytesKnown = false; continue; }
      const bytes = texture['bytes'];
      if (typeof bytes === 'number' && Number.isFinite(bytes)) totalBytes += bytes;
      else bytesKnown = false;
    }
    if (bytesKnown && totalBytes > budget.maxArtBytes) {
      v.add('textures', `total bytes ${totalBytes} exceeds ${game} budget ${budget.maxArtBytes}`);
    }
  }
}

function validateCore(
  v: ArtValidator,
  input: UnknownRecord,
  options: ValidateArtManifestOptions,
): void {
  if (input['schema_version'] !== 1) {
    v.add('schema_version', 'must be 1');
  }

  const game = input['game'];
  if (!isOneOf(game, ART_GAMES)) {
    v.add('game', `must be one of: ${ART_GAMES.join(', ')}`);
    return;
  }

  if (input['generated_at'] !== undefined) {
    const generatedAt = input['generated_at'];
    if (typeof generatedAt !== 'string' || !ISO_DATE_TIME.test(generatedAt)) {
      v.add('generated_at', 'must be an ISO-8601 timestamp with timezone');
    }
  }

  const maxSide = Math.min(
    options.budget?.maxTextureSide ?? ART_GAME_BUDGETS[game].maxTextureSide,
    ART_HARD_LIMITS.maxTextureSide,
  );
  const texturesByFile = validateTextures(v, input, game, maxSide);
  validateSprites(v, input, game, texturesByFile);
  validateBudget(v, input, game, options);
}

export function validateArtManifest(
  input: unknown,
  options: ValidateArtManifestOptions = {},
): ArtValidationResult {
  if (!isRecord(input)) {
    return { ok: false, errors: [{ path: '$', message: 'manifest must be an object' }] };
  }

  const v = new ArtValidator();
  validateCore(v, input, options);
  if (v.errors.length > 0) {
    return { ok: false, errors: v.errors };
  }
  return { ok: true, manifest: input as unknown as ArtManifest };
}

export function assertValidArtManifest(
  input: unknown,
  options: ValidateArtManifestOptions = {},
): ArtManifest {
  const result = validateArtManifest(input, options);
  if (!result.ok) {
    const detail = result.errors.map((issue) => `${issue.path}: ${issue.message}`).join('; ');
    throw new Error(`Art manifest is invalid: ${detail}`);
  }
  return result.manifest;
}
