import type { AiDifficulty, PieceColor } from './types.ts';

export type CustomPieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type CustomTileType =
  | 'empty'
  | 'void'
  | 'wall'
  | 'fragile'
  | 'portal'
  | 'boost'
  | 'goal'
  | 'ice'
  | 'trap'
  | 'upgrade';
export type CustomWinCondition = 'checkmate' | 'king_capture' | 'annihilation';
export type CustomPawnRule = 'normal' | 'omni_one';

export interface CustomPieceRanges {
  p: number; // 1..6
  n: number; // 1..3
  b: number; // 1..12
  r: number; // 1..12
  q: number; // 1..12
  k: number; // 1..4
}

export interface CustomPiece {
  color: PieceColor;
  type: CustomPieceType;
  hasMoved?: boolean;
}

export interface CustomRules {
  winCondition: CustomWinCondition;
  friendlyFire: boolean;
  pawnRule: CustomPawnRule;
  knightJumpWalls: boolean;
  allowCastling: boolean;
  doubleTurn: boolean;
  explosionOnCapture: boolean;
  vampireCapture: boolean;
  wrapHorizontal: boolean;
  captureStreak: boolean;
  pieceMutate: boolean;
  breakWalls: boolean;
  spawnClone: boolean;
  startingTurn: PieceColor;
  pieceRanges: CustomPieceRanges;
}

export interface CustomBoardConfig {
  rows: number;
  cols: number;
  tiles: CustomTileType[][];
  pieces: (CustomPiece | null)[][];
  rules: CustomRules;
}

export interface CustomCoord {
  r: number;
  c: number;
}

export interface CustomMove {
  from: CustomCoord;
  to: CustomCoord;
  promotion?: CustomPieceType;
  isCapture?: boolean;
  isCastle?: boolean;
}

export interface CustomGameState {
  config: CustomBoardConfig;
  turn: PieceColor;
  movesLeftInTurn: number;
  boostUsedThisTurn?: boolean;
  status: 'playing' | 'finished';
  winner: PieceColor | 'draw' | null;
  resultReason: string | null;
  inCheck: boolean;
  lastMove: { from: CustomCoord; to: CustomCoord } | null;
  moveHistory: {
    notation: string;
    color: PieceColor;
    from: CustomCoord;
    to: CustomCoord;
    teleported?: boolean;
  }[];
}

export const DEFAULT_PIECE_RANGES: CustomPieceRanges = {
  p: 1,
  n: 1,
  b: 12,
  r: 12,
  q: 12,
  k: 1,
};

export const DEFAULT_CUSTOM_RULES: CustomRules = {
  winCondition: 'checkmate',
  friendlyFire: false,
  pawnRule: 'normal',
  knightJumpWalls: true,
  allowCastling: true,
  doubleTurn: false,
  explosionOnCapture: false,
  vampireCapture: false,
  wrapHorizontal: false,
  captureStreak: false,
  pieceMutate: false,
  breakWalls: false,
  spawnClone: false,
  startingTurn: 'w',
  pieceRanges: { ...DEFAULT_PIECE_RANGES },
};

export function isWalkableTile(tile: CustomTileType | undefined): boolean {
  return (
    tile === 'empty' ||
    tile === 'fragile' ||
    tile === 'portal' ||
    tile === 'boost' ||
    tile === 'goal' ||
    tile === 'ice' ||
    tile === 'trap' ||
    tile === 'upgrade'
  );
}

function clampRange(val: unknown, min: number, max: number, fallback: number): number {
  const n = Math.floor(Number(val));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function sanitizePieceRanges(raw?: Partial<CustomPieceRanges>): CustomPieceRanges {
  return {
    p: clampRange(raw?.p, 1, 6, DEFAULT_PIECE_RANGES.p),
    n: clampRange(raw?.n, 1, 3, DEFAULT_PIECE_RANGES.n),
    b: clampRange(raw?.b, 1, 12, DEFAULT_PIECE_RANGES.b),
    r: clampRange(raw?.r, 1, 12, DEFAULT_PIECE_RANGES.r),
    q: clampRange(raw?.q, 1, 12, DEFAULT_PIECE_RANGES.q),
    k: clampRange(raw?.k, 1, 4, DEFAULT_PIECE_RANGES.k),
  };
}

export function createEmptyCustomConfig(
  rows = 8,
  cols = 8,
  rules: CustomRules = DEFAULT_CUSTOM_RULES,
): CustomBoardConfig {
  const tiles: CustomTileType[][] = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => 'empty' as CustomTileType),
  );
  const pieces: (CustomPiece | null)[][] = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => null),
  );
  return {
    rows,
    cols,
    tiles,
    pieces,
    rules: {
      ...DEFAULT_CUSTOM_RULES,
      ...rules,
      pieceRanges: sanitizePieceRanges(rules.pieceRanges),
    },
  };
}

export function createClassicCustomConfig(): CustomBoardConfig {
  const cfg = createEmptyCustomConfig(8, 8, { ...DEFAULT_CUSTOM_RULES });
  const backRank: CustomPieceType[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
  for (let c = 0; c < 8; c++) {
    cfg.pieces[0][c] = { color: 'b', type: backRank[c], hasMoved: false };
    cfg.pieces[1][c] = { color: 'b', type: 'p', hasMoved: false };
    cfg.pieces[6][c] = { color: 'w', type: 'p', hasMoved: false };
    cfg.pieces[7][c] = { color: 'w', type: backRank[c], hasMoved: false };
  }
  return cfg;
}

export function createCrossPresetConfig(): CustomBoardConfig {
  const cfg = createEmptyCustomConfig(8, 8, {
    ...DEFAULT_CUSTOM_RULES,
    winCondition: 'king_capture',
  });
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const inCorner =
        (r < 2 && c < 2) ||
        (r < 2 && c > 5) ||
        (r > 5 && c < 2) ||
        (r > 5 && c > 5);
      if (inCorner) {
        cfg.tiles[r][c] = 'void';
      }
    }
  }
  cfg.tiles[3][3] = 'wall';
  cfg.tiles[4][4] = 'wall';
  cfg.pieces[0][3] = { color: 'b', type: 'r', hasMoved: false };
  cfg.pieces[0][4] = { color: 'b', type: 'k', hasMoved: false };
  cfg.pieces[1][2] = { color: 'b', type: 'n', hasMoved: false };
  cfg.pieces[1][3] = { color: 'b', type: 'p', hasMoved: false };
  cfg.pieces[1][4] = { color: 'b', type: 'p', hasMoved: false };
  cfg.pieces[1][5] = { color: 'b', type: 'b', hasMoved: false };

  cfg.pieces[7][3] = { color: 'w', type: 'q', hasMoved: false };
  cfg.pieces[7][4] = { color: 'w', type: 'k', hasMoved: false };
  cfg.pieces[6][2] = { color: 'w', type: 'b', hasMoved: false };
  cfg.pieces[6][3] = { color: 'w', type: 'p', hasMoved: false };
  cfg.pieces[6][4] = { color: 'w', type: 'p', hasMoved: false };
  cfg.pieces[6][5] = { color: 'w', type: 'n', hasMoved: false };
  return cfg;
}

export function createBridgePresetConfig(): CustomBoardConfig {
  const cfg = createEmptyCustomConfig(8, 8, {
    ...DEFAULT_CUSTOM_RULES,
    explosionOnCapture: true,
    winCondition: 'king_capture',
  });
  for (let c = 0; c < 8; c++) {
    if (c !== 1 && c !== 6) {
      cfg.tiles[3][c] = 'void';
      cfg.tiles[4][c] = 'void';
    }
  }
  cfg.tiles[3][4] = 'wall';
  cfg.tiles[4][3] = 'wall';

  const back: CustomPieceType[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
  for (let c = 0; c < 8; c++) {
    cfg.pieces[0][c] = { color: 'b', type: back[c], hasMoved: false };
    cfg.pieces[1][c] = { color: 'b', type: 'p', hasMoved: false };
    cfg.pieces[6][c] = { color: 'w', type: 'p', hasMoved: false };
    cfg.pieces[7][c] = { color: 'w', type: back[c], hasMoved: false };
  }
  return cfg;
}

export function createPortalsPresetConfig(): CustomBoardConfig {
  const cfg = createEmptyCustomConfig(8, 8, {
    ...DEFAULT_CUSTOM_RULES,
    winCondition: 'king_capture',
    knightJumpWalls: true,
  });

  for (let c = 1; c <= 6; c++) {
    cfg.tiles[3][c] = 'wall';
    cfg.tiles[4][c] = 'wall';
  }
  cfg.tiles[3][0] = 'boost';
  cfg.tiles[3][7] = 'boost';
  cfg.tiles[4][0] = 'boost';
  cfg.tiles[4][7] = 'boost';

  cfg.tiles[2][2] = 'portal';
  cfg.tiles[2][5] = 'portal';
  cfg.tiles[5][2] = 'portal';
  cfg.tiles[5][5] = 'portal';

  const back: CustomPieceType[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
  for (let c = 0; c < 8; c++) {
    cfg.pieces[0][c] = { color: 'b', type: back[c], hasMoved: false };
    cfg.pieces[1][c] = { color: 'b', type: 'p', hasMoved: false };
    cfg.pieces[6][c] = { color: 'w', type: 'p', hasMoved: false };
    cfg.pieces[7][c] = { color: 'w', type: back[c], hasMoved: false };
  }
  return cfg;
}

export function createFragilePresetConfig(): CustomBoardConfig {
  const cfg = createEmptyCustomConfig(8, 8, {
    ...DEFAULT_CUSTOM_RULES,
    winCondition: 'king_capture',
    captureStreak: true,
  });

  for (let r = 2; r <= 5; r++) {
    for (let c = 1; c <= 6; c++) {
      cfg.tiles[r][c] = 'fragile';
    }
  }
  cfg.tiles[3][0] = 'void';
  cfg.tiles[3][7] = 'void';
  cfg.tiles[4][0] = 'void';
  cfg.tiles[4][7] = 'void';

  cfg.tiles[2][0] = 'boost';
  cfg.tiles[2][7] = 'boost';
  cfg.tiles[5][0] = 'boost';
  cfg.tiles[5][7] = 'boost';

  const back: CustomPieceType[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
  for (let c = 0; c < 8; c++) {
    cfg.pieces[0][c] = { color: 'b', type: back[c], hasMoved: false };
    cfg.pieces[1][c] = { color: 'b', type: 'p', hasMoved: false };
    cfg.pieces[6][c] = { color: 'w', type: 'p', hasMoved: false };
    cfg.pieces[7][c] = { color: 'w', type: back[c], hasMoved: false };
  }
  return cfg;
}

export function createGoalRacePresetConfig(): CustomBoardConfig {
  const cfg = createEmptyCustomConfig(9, 7, {
    ...DEFAULT_CUSTOM_RULES,
    winCondition: 'king_capture',
    pieceRanges: { ...DEFAULT_PIECE_RANGES, k: 2 },
  });

  cfg.tiles[4][3] = 'goal';
  cfg.tiles[4][2] = 'wall';
  cfg.tiles[4][4] = 'wall';
  cfg.tiles[4][1] = 'boost';
  cfg.tiles[4][5] = 'boost';
  cfg.tiles[4][0] = 'void';
  cfg.tiles[4][6] = 'void';
  cfg.tiles[3][3] = 'fragile';
  cfg.tiles[5][3] = 'fragile';
  cfg.tiles[2][0] = 'portal';
  cfg.tiles[6][6] = 'portal';

  const back: CustomPieceType[] = ['r', 'n', 'b', 'k', 'b', 'n', 'r'];
  for (let c = 0; c < 7; c++) {
    cfg.pieces[0][c] = { color: 'b', type: back[c], hasMoved: false };
    cfg.pieces[8][c] = { color: 'w', type: back[c], hasMoved: false };
    if (c >= 1 && c <= 5) {
      cfg.pieces[1][c] = { color: 'b', type: 'p', hasMoved: false };
      cfg.pieces[7][c] = { color: 'w', type: 'p', hasMoved: false };
    }
  }
  return cfg;
}

export function createVampireArenaPresetConfig(): CustomBoardConfig {
  const cfg = createEmptyCustomConfig(8, 8, {
    ...DEFAULT_CUSTOM_RULES,
    winCondition: 'king_capture',
    vampireCapture: true,
    wrapHorizontal: true,
    pieceRanges: { ...DEFAULT_PIECE_RANGES, p: 2 },
  });

  cfg.tiles[2][3] = 'wall';
  cfg.tiles[2][4] = 'wall';
  cfg.tiles[5][3] = 'wall';
  cfg.tiles[5][4] = 'wall';

  cfg.tiles[3][3] = 'fragile';
  cfg.tiles[3][4] = 'fragile';
  cfg.tiles[4][3] = 'fragile';
  cfg.tiles[4][4] = 'fragile';

  cfg.tiles[3][0] = 'portal';
  cfg.tiles[4][7] = 'portal';
  cfg.tiles[3][7] = 'boost';
  cfg.tiles[4][0] = 'boost';

  const back: CustomPieceType[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
  for (let c = 0; c < 8; c++) {
    cfg.pieces[0][c] = { color: 'b', type: back[c], hasMoved: false };
    cfg.pieces[1][c] = { color: 'b', type: 'p', hasMoved: false };
    cfg.pieces[6][c] = { color: 'w', type: 'p', hasMoved: false };
    cfg.pieces[7][c] = { color: 'w', type: back[c], hasMoved: false };
  }
  return cfg;
}

export type ChaosVariant = 'storm' | 'siege' | 'gold_rush';

export function createChaosPresetConfig(
  variant: ChaosVariant = 'storm',
): CustomBoardConfig {
  if (variant === 'siege') {
    const cfg = createEmptyCustomConfig(8, 8, {
      ...DEFAULT_CUSTOM_RULES,
      winCondition: 'king_capture',
      breakWalls: true,
      spawnClone: true,
      knightJumpWalls: true,
      pieceRanges: { ...DEFAULT_PIECE_RANGES, p: 2 },
    });
    for (let c = 0; c < 8; c++) {
      if (c === 1 || c === 6) {
        cfg.tiles[3][c] = 'boost';
        cfg.tiles[4][c] = 'boost';
      } else {
        cfg.tiles[3][c] = 'wall';
        cfg.tiles[4][c] = 'wall';
      }
    }
    cfg.tiles[2][3] = 'upgrade';
    cfg.tiles[5][4] = 'upgrade';
    cfg.tiles[2][0] = 'trap';
    cfg.tiles[5][7] = 'trap';

    const back: CustomPieceType[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
    for (let c = 0; c < 8; c++) {
      cfg.pieces[0][c] = { color: 'b', type: back[c], hasMoved: false };
      cfg.pieces[1][c] = { color: 'b', type: 'p', hasMoved: false };
      cfg.pieces[6][c] = { color: 'w', type: 'p', hasMoved: false };
      cfg.pieces[7][c] = { color: 'w', type: back[c], hasMoved: false };
    }
    return cfg;
  }

  if (variant === 'gold_rush') {
    const cfg = createEmptyCustomConfig(8, 8, {
      ...DEFAULT_CUSTOM_RULES,
      winCondition: 'king_capture',
      captureStreak: true,
      pieceRanges: { ...DEFAULT_PIECE_RANGES, k: 2 },
    });
    cfg.tiles[3][3] = 'goal';
    cfg.tiles[4][4] = 'goal';
    cfg.tiles[3][4] = 'trap';
    cfg.tiles[4][3] = 'trap';
    for (const c of [1, 2, 5, 6]) {
      cfg.tiles[3][c] = 'ice';
      cfg.tiles[4][c] = 'ice';
    }
    cfg.tiles[2][1] = 'boost';
    cfg.tiles[2][6] = 'boost';
    cfg.tiles[5][1] = 'boost';
    cfg.tiles[5][6] = 'boost';
    cfg.tiles[3][0] = 'portal';
    cfg.tiles[4][7] = 'portal';

    const back: CustomPieceType[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
    for (let c = 0; c < 8; c++) {
      cfg.pieces[0][c] = { color: 'b', type: back[c], hasMoved: false };
      cfg.pieces[1][c] = { color: 'b', type: 'p', hasMoved: false };
      cfg.pieces[6][c] = { color: 'w', type: 'p', hasMoved: false };
      cfg.pieces[7][c] = { color: 'w', type: back[c], hasMoved: false };
    }
    return cfg;
  }

  // 'storm' default: mirrored chaos with ice, portals, traps, upgrades, pieceMutate & wrapHorizontal
  const cfg = createEmptyCustomConfig(8, 8, {
    ...DEFAULT_CUSTOM_RULES,
    winCondition: 'king_capture',
    pieceMutate: true,
    wrapHorizontal: true,
    vampireCapture: true,
  });

  const chaosTiles: CustomTileType[] = ['ice', 'portal', 'boost', 'trap', 'upgrade', 'fragile'];
  let portalCount = 0;
  for (let r = 2; r <= 3; r++) {
    for (let c = 0; c < 8; c++) {
      if ((r + c) % 2 === 0) {
        let pick = chaosTiles[Math.floor(Math.random() * chaosTiles.length)];
        if (pick === 'portal') portalCount++;
        cfg.tiles[r][c] = pick;
        cfg.tiles[7 - r][7 - c] = pick;
      }
    }
  }
  if (portalCount === 1) {
    // Ensure at least 2 portals if one spawned
    cfg.tiles[3][1] = 'portal';
    cfg.tiles[4][6] = 'portal';
  }

  const back: CustomPieceType[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
  for (let c = 0; c < 8; c++) {
    cfg.pieces[0][c] = { color: 'b', type: back[c], hasMoved: false };
    cfg.pieces[1][c] = { color: 'b', type: 'p', hasMoved: false };
    cfg.pieces[6][c] = { color: 'w', type: 'p', hasMoved: false };
    cfg.pieces[7][c] = { color: 'w', type: back[c], hasMoved: false };
  }
  return cfg;
}

export function cloneCustomConfig(cfg: CustomBoardConfig): CustomBoardConfig {
  return {
    rows: cfg.rows,
    cols: cfg.cols,
    tiles: cfg.tiles.map((row) => [...row]),
    pieces: cfg.pieces.map((row) => row.map((p) => (p ? { ...p } : null))),
    rules: {
      ...DEFAULT_CUSTOM_RULES,
      ...cfg.rules,
      pieceRanges: sanitizePieceRanges(cfg.rules?.pieceRanges),
    },
  };
}

export function resizeCustomConfig(
  cfg: CustomBoardConfig,
  newRows: number,
  newCols: number,
): CustomBoardConfig {
  const rows = Math.max(4, Math.min(12, newRows));
  const cols = Math.max(4, Math.min(12, newCols));
  const next = createEmptyCustomConfig(rows, cols, cfg.rules);
  for (let r = 0; r < Math.min(rows, cfg.rows); r++) {
    for (let c = 0; c < Math.min(cols, cfg.cols); c++) {
      next.tiles[r][c] = cfg.tiles[r][c];
      next.pieces[r][c] =
        isWalkableTile(next.tiles[r][c]) && cfg.pieces[r][c]
          ? { ...cfg.pieces[r][c]! }
          : null;
    }
  }
  return next;
}

const VALID_TILES = new Set<CustomTileType>([
  'empty',
  'void',
  'wall',
  'fragile',
  'portal',
  'boost',
  'goal',
  'ice',
  'trap',
  'upgrade',
]);

export function sanitizeCustomConfig(raw: CustomBoardConfig): CustomBoardConfig {
  const rows = Math.max(4, Math.min(12, Math.floor(Number(raw.rows) || 8)));
  const cols = Math.max(4, Math.min(12, Math.floor(Number(raw.cols) || 8)));
  const rules: CustomRules = {
    winCondition:
      raw.rules?.winCondition === 'king_capture' ||
      raw.rules?.winCondition === 'annihilation'
        ? raw.rules.winCondition
        : 'checkmate',
    friendlyFire: Boolean(raw.rules?.friendlyFire),
    pawnRule: raw.rules?.pawnRule === 'omni_one' ? 'omni_one' : 'normal',
    knightJumpWalls: raw.rules?.knightJumpWalls !== false,
    allowCastling: raw.rules?.allowCastling !== false,
    doubleTurn: Boolean(raw.rules?.doubleTurn),
    explosionOnCapture: Boolean(raw.rules?.explosionOnCapture),
    vampireCapture: Boolean(raw.rules?.vampireCapture),
    wrapHorizontal: Boolean(raw.rules?.wrapHorizontal),
    captureStreak: Boolean(raw.rules?.captureStreak),
    pieceMutate: Boolean(raw.rules?.pieceMutate),
    breakWalls: Boolean(raw.rules?.breakWalls),
    spawnClone: Boolean(raw.rules?.spawnClone),
    startingTurn: raw.rules?.startingTurn === 'b' ? 'b' : 'w',
    pieceRanges: sanitizePieceRanges(raw.rules?.pieceRanges),
  };

  const next = createEmptyCustomConfig(rows, cols, rules);
  const validPieces = new Set<CustomPieceType>(['p', 'n', 'b', 'r', 'q', 'k']);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const tile = raw.tiles?.[r]?.[c];
      next.tiles[r][c] = tile && VALID_TILES.has(tile) ? tile : 'empty';
      const p = raw.pieces?.[r]?.[c];
      if (
        isWalkableTile(next.tiles[r][c]) &&
        p &&
        (p.color === 'w' || p.color === 'b') &&
        validPieces.has(p.type)
      ) {
        next.pieces[r][c] = {
          color: p.color,
          type: p.type,
          hasMoved: Boolean(p.hasMoved),
        };
      }
    }
  }
  return next;
}

export function countPieces(config: CustomBoardConfig, color: PieceColor): {
  total: number;
  kings: number;
} {
  let total = 0;
  let kings = 0;
  for (let r = 0; r < config.rows; r++) {
    for (let c = 0; c < config.cols; c++) {
      const p = config.pieces[r][c];
      if (p && p.color === color) {
        total++;
        if (p.type === 'k') kings++;
      }
    }
  }
  return { total, kings };
}

export function createCustomGameState(rawConfig: CustomBoardConfig): CustomGameState {
  const config = sanitizeCustomConfig(rawConfig);
  const turn = config.rules.startingTurn;
  const inCheck = isColorInCheck(config, turn);
  const state: CustomGameState = {
    config,
    turn,
    movesLeftInTurn: config.rules.doubleTurn ? 2 : 1,
    boostUsedThisTurn: false,
    status: 'playing',
    winner: null,
    resultReason: null,
    inCheck,
    lastMove: null,
    moveHistory: [],
  };
  evaluateCustomGameEnd(state);
  return state;
}

function inRowBounds(cfg: CustomBoardConfig, r: number): boolean {
  return r >= 0 && r < cfg.rows;
}

function resolveCol(cfg: CustomBoardConfig, c: number): number | null {
  if (cfg.rules.wrapHorizontal) {
    return ((c % cfg.cols) + cfg.cols) % cfg.cols;
  }
  return c >= 0 && c < cfg.cols ? c : null;
}

function resolveCoord(
  cfg: CustomBoardConfig,
  r: number,
  c: number,
): CustomCoord | null {
  if (!inRowBounds(cfg, r)) return null;
  const rc = resolveCol(cfg, c);
  if (rc === null) return null;
  return { r, c: rc };
}

function isPlayable(cfg: CustomBoardConfig, r: number, c: number): boolean {
  return inRowBounds(cfg, r) && c >= 0 && c < cfg.cols && isWalkableTile(cfg.tiles[r][c]);
}

function getPseudoMovesForSquare(
  cfg: CustomBoardConfig,
  r: number,
  c: number,
  includeCastling: boolean,
): CustomMove[] {
  const piece = cfg.pieces[r]?.[c];
  if (!piece || !isPlayable(cfg, r, c)) return [];

  const moves: CustomMove[] = [];
  const { color, type } = piece;
  const {
    friendlyFire,
    pawnRule,
    knightJumpWalls,
    allowCastling,
    wrapHorizontal,
    pieceRanges,
  } = cfg.rules;
  const ranges = sanitizePieceRanges(pieceRanges);

  const canCapture = (tr: number, tc: number): boolean => {
    const target = cfg.pieces[tr]?.[tc];
    if (!target) return false;
    return friendlyFire ? true : target.color !== color;
  };

  const canLand = (tr: number, tc: number): boolean => {
    if (!isPlayable(cfg, tr, tc)) return false;
    const target = cfg.pieces[tr][tc];
    if (!target) return true;
    return friendlyFire ? true : target.color !== color;
  };

  if (type === 'p') {
    const forward = color === 'w' ? -1 : 1;
    const promoRank = color === 'w' ? 0 : cfg.rows - 1;
    const maxPush = Math.max(ranges.p, !piece.hasMoved ? 2 : 1);

    if (pawnRule === 'omni_one') {
      const dirs = [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ];
      for (const [dr, dc] of dirs) {
        const limit = ranges.p;
        for (let step = 1; step <= limit; step++) {
          const coord = resolveCoord(cfg, r + dr * step, c + dc * step);
          if (!coord || (coord.r === r && coord.c === c)) break;
          if (!isPlayable(cfg, coord.r, coord.c) || cfg.pieces[coord.r][coord.c]) break;
          moves.push({
            from: { r, c },
            to: coord,
            promotion: coord.r === promoRank ? 'q' : undefined,
          });
        }
      }
      const diags = [
        [-1, -1],
        [-1, 1],
        [1, -1],
        [1, 1],
      ];
      for (const [dr, dc] of diags) {
        const coord = resolveCoord(cfg, r + dr, c + dc);
        if (coord && isPlayable(cfg, coord.r, coord.c) && canCapture(coord.r, coord.c)) {
          moves.push({
            from: { r, c },
            to: coord,
            isCapture: true,
            promotion: coord.r === promoRank ? 'q' : undefined,
          });
        }
      }
    } else {
      for (let step = 1; step <= maxPush; step++) {
        const nr = r + forward * step;
        if (!isPlayable(cfg, nr, c) || cfg.pieces[nr][c]) break;
        moves.push({
          from: { r, c },
          to: { r: nr, c },
          promotion: nr === promoRank ? 'q' : undefined,
        });
      }

      for (const dc of [-1, 1]) {
        const coord = resolveCoord(cfg, r + forward, c + dc);
        if (coord && isPlayable(cfg, coord.r, coord.c) && canCapture(coord.r, coord.c)) {
          moves.push({
            from: { r, c },
            to: coord,
            isCapture: true,
            promotion: coord.r === promoRank ? 'q' : undefined,
          });
        }
      }
    }
    return moves;
  }

  if (type === 'n') {
    const jumps: [number, number][] = [
      [-2, -1],
      [-2, 1],
      [-1, -2],
      [-1, 2],
      [1, -2],
      [1, 2],
      [2, -1],
      [2, 1],
    ];
    if (ranges.n >= 2) {
      jumps.push(
        [-3, -1],
        [-3, 1],
        [-1, -3],
        [-1, 3],
        [1, -3],
        [1, 3],
        [3, -1],
        [3, 1],
        [-4, -2],
        [-4, 2],
        [-2, -4],
        [-2, 4],
        [2, -4],
        [2, 4],
        [4, -2],
        [4, 2],
      );
    }
    if (ranges.n >= 3) {
      jumps.push(
        [-3, -2],
        [-3, 2],
        [-2, -3],
        [-2, 3],
        [2, -3],
        [2, 3],
        [3, -2],
        [3, 2],
        [-6, -3],
        [-6, 3],
        [-3, -6],
        [-3, 6],
        [3, -6],
        [3, 6],
        [6, -3],
        [6, 3],
      );
    }

    const seenTargets = new Set<string>();
    for (const [dr, dc] of jumps) {
      const coord = resolveCoord(cfg, r + dr, c + dc);
      if (!coord || (coord.r === r && coord.c === c)) continue;
      const key = `${coord.r}-${coord.c}`;
      if (seenTargets.has(key)) continue;
      if (!canLand(coord.r, coord.c)) continue;

      if (!knightJumpWalls) {
        const step1r = Math.sign(dr);
        const step1c = Math.sign(dc);
        const mid = resolveCoord(cfg, r + step1r, c + step1c);
        if (!mid || cfg.tiles[mid.r][mid.c] === 'wall') continue;
      }

      seenTargets.add(key);
      moves.push({
        from: { r, c },
        to: coord,
        isCapture: Boolean(cfg.pieces[coord.r][coord.c]),
      });
    }
    return moves;
  }

  if (type === 'b' || type === 'r' || type === 'q') {
    const dirs: number[][] = [];
    if (type === 'b' || type === 'q') {
      dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
    }
    if (type === 'r' || type === 'q') {
      dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
    }

    const maxRange =
      type === 'b' ? ranges.b : type === 'r' ? ranges.r : ranges.q;
    const hardLimit = wrapHorizontal
      ? Math.min(maxRange, Math.max(cfg.rows, cfg.cols) - 1)
      : maxRange;

    for (const [dr, dc] of dirs) {
      for (let step = 1; step <= hardLimit; step++) {
        const coord = resolveCoord(cfg, r + dr * step, c + dc * step);
        if (!coord || (coord.r === r && coord.c === c)) break;
        if (!isPlayable(cfg, coord.r, coord.c)) {
          if (
            cfg.rules.breakWalls &&
            (type === 'r' || type === 'q') &&
            cfg.tiles[coord.r]?.[coord.c] === 'wall'
          ) {
            moves.push({ from: { r, c }, to: coord });
          }
          break;
        }
        const occupant = cfg.pieces[coord.r][coord.c];
        if (!occupant) {
          moves.push({ from: { r, c }, to: coord });
        } else {
          if (friendlyFire || occupant.color !== color) {
            moves.push({
              from: { r, c },
              to: coord,
              isCapture: true,
            });
          }
          break;
        }
      }
    }
    return moves;
  }

  if (type === 'k') {
    const kingMax = ranges.k;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        for (let step = 1; step <= kingMax; step++) {
          const coord = resolveCoord(cfg, r + dr * step, c + dc * step);
          if (!coord || (coord.r === r && coord.c === c)) break;
          if (!isPlayable(cfg, coord.r, coord.c)) break;
          const occupant = cfg.pieces[coord.r][coord.c];
          if (!occupant) {
            moves.push({ from: { r, c }, to: coord });
          } else {
            if (friendlyFire || occupant.color !== color) {
              moves.push({
                from: { r, c },
                to: coord,
                isCapture: true,
              });
            }
            break;
          }
        }
      }
    }

    if (includeCastling && allowCastling && !piece.hasMoved && !isColorInCheck(cfg, color)) {
      const opp: PieceColor = color === 'w' ? 'b' : 'w';
      for (const dir of [-1, 1]) {
        let sc = c + dir;
        while (isPlayable(cfg, r, sc)) {
          const p = cfg.pieces[r][sc];
          if (p) {
            if (p.color === color && p.type === 'r' && !p.hasMoved && Math.abs(sc - c) >= 3) {
              const pass1 = c + dir;
              const pass2 = c + dir * 2;
              if (
                isPlayable(cfg, r, pass1) &&
                isPlayable(cfg, r, pass2) &&
                !isSquareAttacked(cfg, r, pass1, opp) &&
                !isSquareAttacked(cfg, r, pass2, opp)
              ) {
                moves.push({
                  from: { r, c },
                  to: { r, c: pass2 },
                  isCastle: true,
                });
              }
            }
            break;
          }
          sc += dir;
        }
      }
    }
    return moves;
  }

  return moves;
}

export function isSquareAttacked(
  cfg: CustomBoardConfig,
  targetR: number,
  targetC: number,
  attackerColor: PieceColor,
): boolean {
  for (let r = 0; r < cfg.rows; r++) {
    for (let c = 0; c < cfg.cols; c++) {
      const p = cfg.pieces[r][c];
      if (!p || p.color !== attackerColor) continue;
      if (p.type === 'p') {
        if (cfg.rules.pawnRule === 'omni_one') {
          for (const dc of [-1, 1]) {
            for (const dr of [-1, 1]) {
              const coord = resolveCoord(cfg, r + dr, c + dc);
              if (coord && coord.r === targetR && coord.c === targetC) return true;
            }
          }
        } else {
          const dir = attackerColor === 'w' ? -1 : 1;
          for (const dc of [-1, 1]) {
            const coord = resolveCoord(cfg, r + dir, c + dc);
            if (coord && coord.r === targetR && coord.c === targetC) return true;
          }
        }
        continue;
      }
      const pseudo = getPseudoMovesForSquare(cfg, r, c, false);
      if (pseudo.some((m) => m.to.r === targetR && m.to.c === targetC)) {
        return true;
      }
    }
  }
  return false;
}

export function isColorInCheck(cfg: CustomBoardConfig, color: PieceColor): boolean {
  const opp: PieceColor = color === 'w' ? 'b' : 'w';
  for (let r = 0; r < cfg.rows; r++) {
    for (let c = 0; c < cfg.cols; c++) {
      const p = cfg.pieces[r][c];
      if (p && p.color === color && p.type === 'k') {
        if (isSquareAttacked(cfg, r, c, opp)) return true;
      }
    }
  }
  return false;
}

function findNextPortal(
  cfg: CustomBoardConfig,
  fromR: number,
  fromC: number,
): CustomCoord | null {
  const portals: CustomCoord[] = [];
  for (let r = 0; r < cfg.rows; r++) {
    for (let c = 0; c < cfg.cols; c++) {
      if (cfg.tiles[r][c] === 'portal') {
        portals.push({ r, c });
      }
    }
  }
  if (portals.length < 2) return null;
  const idx = portals.findIndex((p) => p.r === fromR && p.c === fromC);
  if (idx === -1) return null;
  return portals[(idx + 1) % portals.length];
}

function simulateBoardMove(
  cfg: CustomBoardConfig,
  move: CustomMove,
): {
  next: CustomBoardConfig;
  finalTo: CustomCoord;
  landedOnBoost: boolean;
  teleported: boolean;
} {
  const next = cloneCustomConfig(cfg);
  const moving = next.pieces[move.from.r][move.from.c];
  if (!moving) {
    return { next, finalTo: move.to, landedOnBoost: false, teleported: false };
  }

  let finalTo: CustomCoord = { ...move.to };
  let capturedPiece = next.pieces[finalTo.r][finalTo.c];
  let teleported = false;

  // Demolición: rooks & queens can smash into a wall tile and convert it into empty ground
  if (next.rules.breakWalls && next.tiles[finalTo.r][finalTo.c] === 'wall') {
    next.tiles[finalTo.r][finalTo.c] = 'empty';
  }

  // Hielo deslizante: if landing on empty ice along a straight/diagonal line, keep sliding
  if (next.tiles[finalTo.r][finalTo.c] === 'ice' && !capturedPiece) {
    const dr = move.to.r - move.from.r;
    let rawDc = move.to.c - move.from.c;
    if (next.rules.wrapHorizontal && Math.abs(rawDc) > next.cols / 2) {
      rawDc = rawDc > 0 ? rawDc - next.cols : rawDc + next.cols;
    }
    if (dr === 0 || rawDc === 0 || Math.abs(dr) === Math.abs(rawDc)) {
      const stepR = Math.sign(dr);
      const stepC = Math.sign(rawDc);
      if (stepR !== 0 || stepC !== 0) {
        const maxSlide = Math.max(next.rows, next.cols);
        for (let s = 0; s < maxSlide; s++) {
          if (next.tiles[finalTo.r][finalTo.c] !== 'ice') break;
          const cand = resolveCoord(next, finalTo.r + stepR, finalTo.c + stepC);
          if (
            !cand ||
            !isPlayable(next, cand.r, cand.c) ||
            next.pieces[cand.r][cand.c] ||
            (cand.r === move.from.r && cand.c === move.from.c)
          ) {
            break;
          }
          finalTo = cand;
        }
      }
    }
  }

  // Portal teleportation if landing on a portal with another valid portal exit
  if (next.tiles[finalTo.r][finalTo.c] === 'portal') {
    const destPortal = findNextPortal(next, finalTo.r, finalTo.c);
    if (destPortal) {
      const destOcc = next.pieces[destPortal.r][destPortal.c];
      if (!destOcc || next.rules.friendlyFire || destOcc.color !== moving.color) {
        finalTo = destPortal;
        capturedPiece = destOcc;
        teleported = true;
      }
    }
  }

  const isCapture = Boolean(capturedPiece);

  // Origin square disappears from piece; if it was fragile, tile collapses into void
  next.pieces[move.from.r][move.from.c] = null;
  if (next.tiles[move.from.r][move.from.c] === 'fragile') {
    next.tiles[move.from.r][move.from.c] = 'void';
  }

  // Clonación: capturing leaves behind an allied Pawn at origin (unless atomic explosion or fragile collapsed)
  if (
    isCapture &&
    next.rules.spawnClone &&
    !next.rules.explosionOnCapture &&
    isPlayable(next, move.from.r, move.from.c) &&
    !next.pieces[move.from.r][move.from.c]
  ) {
    next.pieces[move.from.r][move.from.c] = {
      color: moving.color,
      type: 'p',
      hasMoved: true,
    };
  }

  if (move.isCastle) {
    const dir = Math.sign(move.to.c - move.from.c);
    let rookC = move.from.c + dir;
    while (isPlayable(next, move.from.r, rookC)) {
      const cand = next.pieces[move.from.r][rookC];
      if (cand && cand.color === moving.color && cand.type === 'r') {
        next.pieces[move.from.r][rookC] = null;
        next.pieces[move.from.r][move.from.c + dir] = {
          ...cand,
          hasMoved: true,
        };
        break;
      }
      rookC += dir;
    }
  }

  let finalType: CustomPieceType = move.promotion || moving.type;
  const promoRank = moving.color === 'w' ? 0 : next.rows - 1;
  if (finalType === 'p' && finalTo.r === promoRank && !move.promotion) {
    finalType = 'q';
  }

  // Vampire Capture: transform into captured piece type (kings stay kings)
  if (
    isCapture &&
    capturedPiece &&
    next.rules.vampireCapture &&
    moving.type !== 'k' &&
    capturedPiece.type !== 'k'
  ) {
    finalType = capturedPiece.type;
  }

  // Forja Real (upgrade tile): upgrades any non-King/non-Queen piece to Queen and consumes the forge
  let wasUpgradedOnForge = false;
  if (
    finalType !== 'k' &&
    finalType !== 'q' &&
    next.tiles[finalTo.r][finalTo.c] === 'upgrade'
  ) {
    finalType = 'q';
    wasUpgradedOnForge = true;
    next.tiles[finalTo.r][finalTo.c] = 'empty';
  }

  // Ruleta de piezas (pieceMutate): cycles non-King piece type after each move
  if (
    next.rules.pieceMutate &&
    finalType !== 'k' &&
    !move.promotion &&
    !wasUpgradedOnForge
  ) {
    const mutateOrder: Record<Exclude<CustomPieceType, 'k'>, CustomPieceType> = {
      p: 'n',
      n: 'b',
      b: 'r',
      r: 'q',
      q: 'n',
    };
    finalType = mutateOrder[finalType];
  }

  next.pieces[finalTo.r][finalTo.c] = {
    color: moving.color,
    type: finalType,
    hasMoved: true,
  };

  if (isCapture && next.rules.explosionOnCapture) {
    next.pieces[finalTo.r][finalTo.c] = null;
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const er = finalTo.r + dr;
        const ec = finalTo.c + dc;
        if (!inRowBounds(next, er) || ec < 0 || ec >= next.cols) continue;
        const victim = next.pieces[er][ec];
        if (victim && victim.type !== 'p') {
          next.pieces[er][ec] = null;
        }
      }
    }
  }

  // Casilla Trampa (trap): destroys any piece landing on it and disarms itself
  if (
    next.tiles[finalTo.r][finalTo.c] === 'trap' &&
    next.pieces[finalTo.r][finalTo.c]
  ) {
    next.pieces[finalTo.r][finalTo.c] = null;
    next.tiles[finalTo.r][finalTo.c] = 'empty';
  }

  const landedOnBoost =
    next.tiles[finalTo.r][finalTo.c] === 'boost' &&
    Boolean(next.pieces[finalTo.r][finalTo.c]);

  return { next, finalTo, landedOnBoost, teleported };
}

export function getLegalCustomMoves(
  cfg: CustomBoardConfig,
  color: PieceColor,
): CustomMove[] {
  const all: CustomMove[] = [];
  const { kings } = countPieces(cfg, color);
  const enforceCheck = cfg.rules.winCondition === 'checkmate' && kings > 0;

  for (let r = 0; r < cfg.rows; r++) {
    for (let c = 0; c < cfg.cols; c++) {
      const p = cfg.pieces[r][c];
      if (!p || p.color !== color) continue;
      const pseudo = getPseudoMovesForSquare(cfg, r, c, true);
      for (const m of pseudo) {
        if (!enforceCheck) {
          all.push(m);
          continue;
        }
        const { next: after } = simulateBoardMove(cfg, m);
        if (countPieces(after, color).kings < kings) {
          continue;
        }
        if (!isColorInCheck(after, color)) {
          all.push(m);
        }
      }
    }
  }
  return all;
}

export function formatCustomSquare(rows: number, r: number, c: number): string {
  const file = String.fromCharCode(97 + c);
  const rank = String(rows - r);
  return `${file}${rank}`;
}

export function evaluateCustomGameEnd(state: CustomGameState): boolean {
  const cfg = state.config;

  // Goal tile check: if a King stands on a 'goal' tile, that side wins immediately
  for (let r = 0; r < cfg.rows; r++) {
    for (let c = 0; c < cfg.cols; c++) {
      if (cfg.tiles[r][c] === 'goal') {
        const occupant = cfg.pieces[r][c];
        if (occupant && occupant.type === 'k') {
          state.status = 'finished';
          state.winner = occupant.color;
          state.resultReason =
            occupant.color === 'w'
              ? '¡El Rey blanco alcanzó la Meta Real!'
              : '¡El Rey negro alcanzó la Meta Real!';
          return true;
        }
      }
    }
  }

  const wCounts = countPieces(cfg, 'w');
  const bCounts = countPieces(cfg, 'b');

  if (cfg.rules.winCondition === 'annihilation') {
    if (wCounts.total === 0 && bCounts.total === 0) {
      state.status = 'finished';
      state.winner = 'draw';
      state.resultReason = 'Empate por aniquilación mutua.';
      return true;
    }
    if (bCounts.total === 0) {
      state.status = 'finished';
      state.winner = 'w';
      state.resultReason = 'Blancas eliminaron todas las piezas rivales.';
      return true;
    }
    if (wCounts.total === 0) {
      state.status = 'finished';
      state.winner = 'b';
      state.resultReason = 'Negras eliminaron todas las piezas rivales.';
      return true;
    }
  } else if (cfg.rules.winCondition === 'king_capture') {
    if (wCounts.kings === 0 && bCounts.kings === 0) {
      if (bCounts.total === 0) {
        state.status = 'finished';
        state.winner = 'w';
        state.resultReason = 'Blancas ganan por eliminación.';
        return true;
      }
      if (wCounts.total === 0) {
        state.status = 'finished';
        state.winner = 'b';
        state.resultReason = 'Negras ganan por eliminación.';
        return true;
      }
    } else {
      if (bCounts.kings === 0) {
        state.status = 'finished';
        state.winner = 'w';
        state.resultReason = '¡Rey negro capturado!';
        return true;
      }
      if (wCounts.kings === 0) {
        state.status = 'finished';
        state.winner = 'b';
        state.resultReason = '¡Rey blanco capturado!';
        return true;
      }
    }
  } else {
    if (bCounts.kings === 0 && wCounts.kings > 0) {
      state.status = 'finished';
      state.winner = 'w';
      state.resultReason = '¡Rey negro destruido!';
      return true;
    }
    if (wCounts.kings === 0 && bCounts.kings > 0) {
      state.status = 'finished';
      state.winner = 'b';
      state.resultReason = '¡Rey blanco destruido!';
      return true;
    }
  }

  const legal = getLegalCustomMoves(cfg, state.turn);
  if (legal.length === 0) {
    state.status = 'finished';
    if (cfg.rules.winCondition === 'checkmate' && isColorInCheck(cfg, state.turn)) {
      state.winner = state.turn === 'w' ? 'b' : 'w';
      state.resultReason = '¡Jaque mate!';
    } else {
      state.winner = 'draw';
      state.resultReason = 'Empate por falta de movimientos legales.';
    }
    return true;
  }

  return false;
}

export function applyCustomMove(
  state: CustomGameState,
  move: CustomMove,
): { ok: boolean; nextState: CustomGameState } {
  if (state.status !== 'playing') return { ok: false, nextState: state };

  const legal = getLegalCustomMoves(state.config, state.turn);
  const matched = legal.find(
    (m) =>
      m.from.r === move.from.r &&
      m.from.c === move.from.c &&
      m.to.r === move.to.r &&
      m.to.c === move.to.c,
  );
  if (!matched) return { ok: false, nextState: state };

  const finalMove: CustomMove = {
    ...matched,
    promotion: matched.promotion ? move.promotion || matched.promotion : undefined,
  };

  const movingPiece = state.config.pieces[finalMove.from.r][finalMove.from.c];
  const { next: nextConfig, finalTo, landedOnBoost, teleported } = simulateBoardMove(
    state.config,
    finalMove,
  );

  const piecePrefix =
    movingPiece?.type === 'p' ? '' : (movingPiece?.type || '').toUpperCase();
  const fromStr = formatCustomSquare(nextConfig.rows, finalMove.from.r, finalMove.from.c);
  const toStr = formatCustomSquare(nextConfig.rows, finalTo.r, finalTo.c);
  const sep = finalMove.isCapture ? '×' : '-';
  const promoSuffix = finalMove.promotion ? `=${finalMove.promotion.toUpperCase()}` : '';
  const notation = finalMove.isCastle
    ? Math.abs(finalMove.to.c - finalMove.from.c) >= 2 && finalMove.to.c > finalMove.from.c
      ? 'O-O'
      : 'O-O-O'
    : `${piecePrefix}${fromStr}${sep}${toStr}${promoSuffix}`;

  let movesLeft = state.movesLeftInTurn - 1;
  let boostUsedThisTurn = Boolean(state.boostUsedThisTurn);

  if (landedOnBoost && !boostUsedThisTurn) {
    movesLeft += 1;
    boostUsedThisTurn = true;
  }

  if (
    finalMove.isCapture &&
    nextConfig.rules.captureStreak &&
    movesLeft < 2
  ) {
    movesLeft += 1;
  }

  const switchTurn = movesLeft <= 0;
  const nextTurn: PieceColor = switchTurn
    ? state.turn === 'w'
      ? 'b'
      : 'w'
    : state.turn;

  const nextState: CustomGameState = {
    config: nextConfig,
    turn: nextTurn,
    movesLeftInTurn: switchTurn ? (nextConfig.rules.doubleTurn ? 2 : 1) : movesLeft,
    boostUsedThisTurn: switchTurn ? false : boostUsedThisTurn,
    status: 'playing',
    winner: null,
    resultReason: null,
    inCheck: isColorInCheck(nextConfig, nextTurn),
    lastMove: { from: finalMove.from, to: finalTo },
    moveHistory: [
      ...state.moveHistory,
      {
        notation,
        color: state.turn,
        from: finalMove.from,
        to: finalTo,
        teleported,
      },
    ],
  };

  evaluateCustomGameEnd(nextState);
  return { ok: true, nextState };
}

const CUSTOM_PIECE_VALUES: Record<CustomPieceType, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 12000,
};

function evaluateCustomBoard(state: CustomGameState, aiColor: PieceColor): number {
  if (state.status === 'finished') {
    if (state.winner === aiColor) return 99999;
    if (state.winner === 'draw') return 0;
    return -99999;
  }

  let score = 0;
  const { rows, cols, pieces } = state.config;
  const centerR = (rows - 1) / 2;
  const centerC = (cols - 1) / 2;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const p = pieces[r][c];
      if (!p) continue;
      const base = CUSTOM_PIECE_VALUES[p.type];
      const distCenter = Math.abs(r - centerR) + Math.abs(c - centerC);
      const centerBonus = Math.max(0, 12 - distCenter * 2);
      const val = base + centerBonus;
      if (p.color === aiColor) score += val;
      else score -= val;
    }
  }

  if (state.inCheck) {
    score += state.turn === aiColor ? -40 : 40;
  }

  return score;
}

function customMinimax(
  state: CustomGameState,
  depth: number,
  alpha: number,
  beta: number,
  aiColor: PieceColor,
): number {
  if (depth === 0 || state.status === 'finished') {
    return evaluateCustomBoard(state, aiColor);
  }

  const moves = getLegalCustomMoves(state.config, state.turn).sort(
    (a, b) => (b.isCapture ? 1 : 0) - (a.isCapture ? 1 : 0),
  );
  if (moves.length === 0) {
    return evaluateCustomBoard(state, aiColor);
  }

  const maximizing = state.turn === aiColor;
  if (maximizing) {
    let best = -Infinity;
    for (const m of moves.slice(0, 32)) {
      const { nextState } = applyCustomMove(state, m);
      const val = customMinimax(nextState, depth - 1, alpha, beta, aiColor);
      if (val > best) best = val;
      if (val > alpha) alpha = val;
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const m of moves.slice(0, 32)) {
      const { nextState } = applyCustomMove(state, m);
      const val = customMinimax(nextState, depth - 1, alpha, beta, aiColor);
      if (val < best) best = val;
      if (val < beta) beta = val;
      if (beta <= alpha) break;
    }
    return best;
  }
}

export function chooseCustomAiMove(
  state: CustomGameState,
  aiColor: PieceColor,
  difficulty: AiDifficulty,
): CustomMove | null {
  const moves = getLegalCustomMoves(state.config, aiColor);
  if (moves.length === 0) return null;

  const depth = difficulty === 'easy' ? 1 : difficulty === 'extreme' ? 3 : 2;
  const ordered = moves.sort((a, b) => (b.isCapture ? 1 : 0) - (a.isCapture ? 1 : 0));

  const scored: { move: CustomMove; score: number }[] = [];
  for (const m of ordered.slice(0, 40)) {
    const { nextState } = applyCustomMove(state, m);
    const score = customMinimax(nextState, depth - 1, -Infinity, Infinity, aiColor);
    scored.push({ move: m, score });
  }

  scored.sort((a, b) => b.score - a.score);

  if (difficulty === 'easy' && scored.length > 1) {
    const pool = scored.slice(0, Math.min(3, scored.length));
    return pool[Math.floor(Math.random() * pool.length)].move;
  }
  const bestScore = scored[0].score;
  const tied = scored.filter((s) => bestScore - s.score <= 8);
  return tied[Math.floor(Math.random() * tied.length)].move;
}
