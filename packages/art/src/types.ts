export const ART_GAMES = ['storage', 'parking', 'arrow'] as const;
export type ArtGame = (typeof ART_GAMES)[number];

export const ART_CATEGORIES = [
  'bg',
  'item',
  'vehicle',
  'token',
  'prop',
  'fx',
  'icon',
] as const;
export type ArtCategory = (typeof ART_CATEGORIES)[number];

/** Logical direction -> screen facing; see docs/specs/3D预渲染资产管线.md §3.2. */
export const ART_DIRECTIONS = ['se', 'sw', 'nw', 'ne'] as const;
export type ArtDirection = (typeof ART_DIRECTIONS)[number];

export const ART_TEXTURE_KINDS = ['atlas', 'background', 'single'] as const;
export type ArtTextureKind = (typeof ART_TEXTURE_KINDS)[number];

export const ART_Z_ORDER_MODES = ['iso_row_col', 'layer_bg', 'layer_fx', 'fixed'] as const;
export type ArtZOrderMode = (typeof ART_Z_ORDER_MODES)[number];

export const ART_SHADOW_MODES = ['runtime_blob', 'baked', 'none'] as const;
export type ArtShadowMode = (typeof ART_SHADOW_MODES)[number];

export interface ArtTexture {
  /** Runtime image file name, e.g. storage_atlas_props_01.png`.
   * Standalone backgrounds/singles may keep the `@2x` density suffix. */
  file: string;
  kind: ArtTextureKind;
  width: number;
  height: number;
  /** Compressed runtime bytes (PNG/WebP as shipped). */
  bytes: number;
}

export interface ArtFrame {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ArtFootprint {
  /** Number of logical grid columns. */
  cols: number;
  /** Number of logical grid rows. */
  rows: number;
}

export interface ArtSprite {
  /** `<game>_<category>_<element>[_<variant...>]`; must be globally unique. */
  id: string;
  game: ArtGame;
  category: ArtCategory;
  /** Must reference one of `textures[].file`. */
  file: string;
  /** Rect inside the referenced texture, in pixels. */
  frame: ArtFrame;
  /** On-canvas display size at the 720×1280 design resolution. */
  logical_size: [number, number];
  /** Normalized anchor [0..1, 0..1]; bottom-center is [0.5, 1]. */
  pivot: [number, number];
  footprint?: ArtFootprint;
  /** Required for vehicle/token; null for direction-less props/backgrounds. */
  direction: ArtDirection | null;
  z_order: ArtZOrderMode;
  shadow: ArtShadowMode;
  source_blend: string;
  license: string;
}

export interface ArtManifest {
  schema_version: 1;
  game: ArtGame;
  generated_at?: string;
  textures: ArtTexture[];
  sprites: ArtSprite[];
}

export interface ArtValidationIssue {
  path: string;
  message: string;
}

export type ArtValidationResult =
  | { ok: true; manifest: ArtManifest }
  | { ok: false; errors: ArtValidationIssue[] };

export interface ArtBudget {
  /** Maximum runtime image files (backgrounds + atlases + FX/UI). */
  maxTextures: number;
  /** Maximum compressed art payload in bytes. */
  maxArtBytes: number;
  /** Maximum single texture edge in pixels. */
  maxTextureSide: number;
}

export type ArtBudgetOverrides = Partial<ArtBudget>;

/** Internal targets from docs/specs/3D预渲染资产管线.md §5.4. */
export const ART_GAME_BUDGETS: Record<ArtGame, ArtBudget> = {
  storage: { maxTextures: 4, maxArtBytes: 2_000_000, maxTextureSide: 2048 },
  parking: { maxTextures: 5, maxArtBytes: 2_500_000, maxTextureSide: 2048 },
  arrow: { maxTextures: 4, maxArtBytes: 1_800_000, maxTextureSide: 2048 },
};

/** Hard project limits from minigame-performance. */
export const ART_HARD_LIMITS = {
  maxTextures: 30,
  maxTextureSide: 2048,
} as const;
