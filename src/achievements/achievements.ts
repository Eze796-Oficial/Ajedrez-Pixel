import type { CustomBoardConfig } from '../shared/customChess';
import type { GameMode, MoveRecord, PieceColor, RoomStatePayload } from '../shared/types';

export type AchievementIconKind = 'p' | 'n' | 'b' | 'r' | 'q' | 'k' | 'crown' | 'mittens';
export type AchievementCategory = 'official' | 'editor' | 'secret';

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  category: AchievementCategory;
  secret?: boolean;
  secretHint?: string;
  icon: AchievementIconKind;
  iconColor: PieceColor;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  // Official mode achievements (blocked in Modo Editor)
  {
    id: 'first_capture',
    title: 'Primera Captura',
    description: 'Captura tu primera pieza enemiga en una partida oficial.',
    category: 'official',
    icon: 'p',
    iconColor: 'w',
  },
  {
    id: 'queen_hunter',
    title: 'Cazador de Reinas',
    description: 'Captura a la Reina rival en una partida oficial.',
    category: 'official',
    icon: 'q',
    iconColor: 'b',
  },
  {
    id: 'castling',
    title: 'Fortaleza Real',
    description: 'Realiza un enroque corto o largo para resguardar a tu Rey.',
    category: 'official',
    icon: 'r',
    iconColor: 'w',
  },
  {
    id: 'king_march',
    title: 'Rey Peregrino',
    description: 'Lleva a tu Rey hasta la última fila del bando contrario.',
    category: 'official',
    icon: 'k',
    iconColor: 'w',
  },
  {
    id: 'promotion',
    title: 'Coronación',
    description: 'Promociona un peón al alcanzar el otro extremo del tablero.',
    category: 'official',
    icon: 'q',
    iconColor: 'w',
  },
  {
    id: 'check_master',
    title: 'Bajo Asedio',
    description: 'Da 5 o más jaques en una misma partida oficial.',
    category: 'official',
    icon: 'b',
    iconColor: 'b',
  },
  {
    id: 'speed_5min_win',
    title: 'Reloj de 5 Minutos',
    description: 'Gana una partida oficial (vs amigo o IA) con reloj de 5 minutos.',
    category: 'official',
    icon: 'r',
    iconColor: 'b',
  },
  {
    id: 'versus_win',
    title: 'Maestro del Duelo',
    description: 'Gana una partida online 1 vs 1.',
    category: 'official',
    icon: 'k',
    iconColor: 'b',
  },
  {
    id: 'coop_win',
    title: 'Victoria en Equipo',
    description: 'Derrota a la IA en modo Cooperativo junto a tu amigo.',
    category: 'official',
    icon: 'b',
    iconColor: 'w',
  },
  {
    id: 'hard_ai_win',
    title: 'Desafío Supremo',
    description: 'Vence a la IA Pixel en dificultad Difícil (1 Jugador o Coop).',
    category: 'official',
    icon: 'q',
    iconColor: 'b',
  },
  {
    id: 'quick_mate',
    title: 'Jaque Relámpago',
    description: 'Gana una partida oficial por jaque mate en 10 jugadas o menos.',
    category: 'official',
    icon: 'n',
    iconColor: 'w',
  },
  {
    id: 'endurance_40',
    title: 'Batalla Épica',
    description: 'Completa una partida oficial de 40 o más jugadas sin rendirte.',
    category: 'official',
    icon: 'r',
    iconColor: 'w',
  },
  {
    id: 'chatterbox_10',
    title: 'Cronista del Chat',
    description: 'Envía 10 o más mensajes en el chat durante partidas oficiales.',
    category: 'official',
    icon: 'p',
    iconColor: 'w',
  },
  {
    id: 'lone_enemy_king',
    title: 'Rey Solitario',
    description: 'Deja al equipo rival con únicamente su Rey como última ficha en el tablero.',
    category: 'official',
    icon: 'k',
    iconColor: 'b',
  },

  // Modo Editor achievements (achievable inside Modo Editor)
  {
    id: 'editor_create_map',
    title: 'Arquitecto Pixel',
    description: 'Crea un mapa personalizado en el Modo Editor.',
    category: 'editor',
    icon: 'r',
    iconColor: 'w',
  },
  {
    id: 'editor_beat_cross',
    title: 'Conquistador de la Cruz',
    description: 'Pásate el mapa «Cruz» en el Modo Editor (ganando vs IA u online).',
    category: 'editor',
    icon: 'b',
    iconColor: 'w',
  },
  {
    id: 'editor_beat_bridge',
    title: 'Señor del Puente',
    description: 'Pásate el mapa «Puente» en el Modo Editor (ganando vs IA u online).',
    category: 'editor',
    icon: 'k',
    iconColor: 'b',
  },
  {
    id: 'editor_two_kings',
    title: 'que a pasado aqui',
    description: 'Añade 2 o más reyes del mismo bando al tablero en el Modo Editor.',
    category: 'editor',
    icon: 'k',
    iconColor: 'w',
  },
  {
    id: 'editor_boom',
    title: '¡Kaboom!',
    description: 'Activa «Explosión al capturar» y realiza una captura explosiva en el Editor.',
    category: 'editor',
    icon: 'q',
    iconColor: 'b',
  },
  {
    id: 'editor_duelo_maestro',
    title: 'Duelo Maestro',
    description: 'Pon exactamente 2 fichas (1 blanca y 1 negra) en el campo de batalla del Modo Editor.',
    category: 'editor',
    icon: 'n',
    iconColor: 'w',
  },
  {
    id: 'editor_beat_portals',
    title: 'Viajero Dimensional',
    description: 'Pásate el mapa «Portales» en el Modo Editor (ganando vs IA u online).',
    category: 'editor',
    icon: 'b',
    iconColor: 'b',
  },
  {
    id: 'editor_beat_fragile',
    title: 'Pies Ligeros',
    description: 'Pásate el mapa «Hielo Frágil» en el Modo Editor (ganando vs IA u online).',
    category: 'editor',
    icon: 'n',
    iconColor: 'w',
  },
  {
    id: 'editor_beat_goal_race',
    title: 'Carrera a la Meta',
    description: 'Pásate el mapa «Carrera Real» en el Modo Editor (ganando vs IA u online).',
    category: 'editor',
    icon: 'crown',
    iconColor: 'w',
  },
  {
    id: 'editor_beat_vampires',
    title: 'Señor de la Noche',
    description: 'Pásate el mapa «Vampiros» en el Modo Editor (ganando vs IA u online).',
    category: 'editor',
    icon: 'q',
    iconColor: 'b',
  },
  {
    id: 'editor_goal_win',
    title: 'Conquista de la Meta',
    description: 'Gana una partida en el Editor llevando a tu Rey hasta una casilla Meta Real.',
    category: 'editor',
    icon: 'k',
    iconColor: 'w',
  },

  // Secret Easter Eggs
  {
    id: 'en_passant',
    title: '¡Al Paso! (Santo Infierno)',
    description: 'Google En Passant: capturaste un peón rival con la jugada especial al paso.',
    category: 'secret',
    secret: true,
    secretHint: 'Una captura especial que solo ocurre entre peones... (Google En Passant)',
    icon: 'p',
    iconColor: 'b',
  },
  {
    id: 'knight_promo',
    title: 'Corazón de Caballo',
    description: '«¡Es peligroso ir solo, toma esto!»: coronaste un peón eligiendo un Caballo.',
    category: 'secret',
    secret: true,
    secretHint: 'A veces la pieza menos obvia al coronar es la más elegante...',
    icon: 'n',
    iconColor: 'b',
  },
  {
    id: 'scholar_mate',
    title: 'Mate del Pastor',
    description: 'Gana una partida oficial por jaque mate en 4 turnos o menos.',
    category: 'secret',
    secret: true,
    secretHint: 'La celada más rápida y famosa de los primeros 4 turnos...',
    icon: 'b',
    iconColor: 'w',
  },
  {
    id: 'crown_easter_egg',
    title: 'Secreto de la Corona',
    description: 'Tocaste 5 veces la corona dorada en la pantalla inicial.',
    category: 'secret',
    secret: true,
    secretHint: 'Un emblema dorado en la pantalla de inicio guarda un secreto...',
    icon: 'crown',
    iconColor: 'w',
  },
  {
    id: 'title_secret',
    title: 'Eco del Título',
    description: 'Pulsaste 7 veces sobre el título «AJEDREZ PIXEL» en el menú.',
    category: 'secret',
    secret: true,
    secretHint: 'Las letras gigantes del menú principal también esconden algo...',
    icon: 'crown',
    iconColor: 'b',
  },
  {
    id: 'konami_code',
    title: 'Código Ancestral',
    description: 'Introdujiste la secuencia clásica ↑ ↑ ↓ ↓ ← → ← → B A.',
    category: 'secret',
    secret: true,
    secretHint: '↑ ↑ ↓ ↓ ... un truco inmortal de los videojuegos clásicos.',
    icon: 'n',
    iconColor: 'w',
  },
  {
    id: 'royal_salute',
    title: 'Súbdito Fiel',
    description: 'Escribiste «Larga vida al rey» en el chat de una partida oficial.',
    category: 'secret',
    secret: true,
    secretHint: 'Envía un saludo digno de la realeza en el chat...',
    icon: 'crown',
    iconColor: 'w',
  },
  {
    id: 'chat_gg',
    title: 'Honor de Caballero',
    description: 'Escribiste «gg» o «buena partida» al acabar una partida oficial.',
    category: 'secret',
    secret: true,
    secretHint: 'Un gesto de deportividad en el chat cuando termina el duelo...',
    icon: 'k',
    iconColor: 'b',
  },
  {
    id: 'editor_abyss',
    title: 'Al Abismo',
    description: 'Dejaste el tablero sin casillas jugables o intentaste jugar sin ninguna ficha en el Editor.',
    category: 'secret',
    secret: true,
    secretHint: '¿Qué pasa si quitas todas las casillas o intentas iniciar una partida con el tablero vacío?',
    icon: 'p',
    iconColor: 'b',
  },
  {
    id: 'two_queens',
    title: 'Doble Majestad',
    description: 'Ten 2 o más Reinas de tu color al mismo tiempo en una partida oficial.',
    category: 'secret',
    secret: true,
    secretHint: '¿Quién dijo que un reino solo puede tener una Reina en el tablero?',
    icon: 'q',
    iconColor: 'w',
  },
  {
    id: 'editor_portal_jump',
    title: '¡Pensando con Portales!',
    description: 'Teletransporta una de tus piezas usando un bloque Portal en el Modo Editor.',
    category: 'secret',
    secret: true,
    secretHint: 'Un bloque morado brillante en el Editor puede enviarte al otro lado del tablero...',
    icon: 'r',
    iconColor: 'w',
  },
  {
    id: 'secret_mode_unlocked',
    title: 'Portón Secreto',
    description: 'Desbloqueaste el modo secreto Ajedrez Caos Pixel gracias a un Easter Egg.',
    category: 'secret',
    secret: true,
    secretHint: 'Descubre alguno de los secretos ocultos del menú principal...',
    icon: 'crown',
    iconColor: 'w',
  },
  {
    id: 'secret_chaos_win',
    title: 'Señor del Caos',
    description: 'Gana una partida en el modo secreto Ajedrez Caos Pixel.',
    category: 'secret',
    secret: true,
    secretHint: 'Alcanza la victoria en el modo secreto oculto...',
    icon: 'q',
    iconColor: 'b',
  },
  {
    id: 'secret_seal_master',
    title: 'Maestro del Sello',
    description: 'Resolviste el acertijo de Portal en 1 jugada del botón secreto superior.',
    category: 'secret',
    secret: true,
    secretHint: 'Un misterioso cuadrado junto a los Logros guarda un mate en 1...',
    icon: 'r',
    iconColor: 'b',
  },
  {
    id: 'mittens_found',
    title: '¿Miau?',
    description: 'Despertaste a Mittens, la rival secreta del Modo Extremo.',
    category: 'secret',
    secret: true,
    secretHint: 'Unos ojitos observan desde las sombras o más allá de «Difícil»...',
    icon: 'mittens',
    iconColor: 'b',
  },
  {
    id: 'mittens_draw',
    title: 'Sobreviviente de Garras',
    description: 'Lograste arrancarle unas tablas a Mittens en Modo Extremo.',
    category: 'secret',
    secret: true,
    secretHint: 'Sobrevive al tablero de la gatita imposible sin caer vencido...',
    icon: 'mittens',
    iconColor: 'w',
  },
  {
    id: 'mittens_win',
    title: 'Domador de Mittens',
    description: 'Derrotaste a Mittens en Modo Extremo. ¡Leyenda absoluta del tablero!',
    category: 'secret',
    secret: true,
    secretHint: '¿De verdad es posible vencer a Mittens en su modo extremo?',
    icon: 'mittens',
    iconColor: 'w',
  },
  {
    id: 'training_coach_fix',
    title: '¡El Pastel No Era Mentira!',
    description: 'Rebobinaste un error con Coach Pixel para jugar la corrección en Entrenamiento.',
    category: 'secret',
    secret: true,
    secretHint: 'Usa «Corregir error» en el Modo Entrenamiento tras un desliz...',
    icon: 'b',
    iconColor: 'w',
  },
  {
    id: 'training_win',
    title: 'Graduado del Dojo',
    description: 'Venciste a Coach Pixel en una sesión completa del Modo Entrenamiento.',
    category: 'secret',
    secret: true,
    secretHint: 'Completa el Modo Entrenamiento venciendo a tu propio maestro IA...',
    icon: 'crown',
    iconColor: 'w',
  },
  {
    id: 'botez_gambit',
    title: 'Gambito Botez',
    description: 'Perdiste o dejaste colgada a tu Reina... un clásico meme inmortal del ajedrez.',
    category: 'secret',
    secret: true,
    secretHint: 'Sacrificio «involuntario» de la pieza más poderosa del tablero...',
    icon: 'q',
    iconColor: 'b',
  },
];

const STORAGE_KEY = 'ajedrez_pixel_achievements_v1';
const CHAT_COUNT_KEY = 'ajedrez_pixel_chat_count_v1';

export type UnlockedAchievementsMap = Record<string, number>;

export function getUnlockedAchievements(): UnlockedAchievementsMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const clean: UnlockedAchievementsMap = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'number' && Number.isFinite(v)) {
        clean[k] = v;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

function saveUnlockedAchievements(map: UnlockedAchievementsMap): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function getOfficialChatCount(): number {
  try {
    const raw = localStorage.getItem(CHAT_COUNT_KEY);
    const n = Number(raw);
    return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
  } catch {
    return 0;
  }
}

export function incrementOfficialChatCount(): number {
  const next = getOfficialChatCount() + 1;
  try {
    localStorage.setItem(CHAT_COUNT_KEY, String(next));
  } catch {
    // Ignore
  }
  return next;
}

export function unlockAchievements(ids: string[]): {
  map: UnlockedAchievementsMap;
  newlyUnlocked: AchievementDef[];
} {
  const current = getUnlockedAchievements();
  if (ids.length === 0) {
    return { map: current, newlyUnlocked: [] };
  }

  const now = Date.now();
  const newlyUnlocked: AchievementDef[] = [];
  const next: UnlockedAchievementsMap = { ...current };

  for (const id of ids) {
    if (next[id]) continue;
    const def = ACHIEVEMENTS.find((a) => a.id === id);
    if (!def) continue;
    next[id] = now;
    newlyUnlocked.push(def);
  }

  if (newlyUnlocked.length > 0) {
    saveUnlockedAchievements(next);
  }

  return { map: next, newlyUnlocked };
}

export function resetAchievements(): UnlockedAchievementsMap {
  saveUnlockedAchievements({});
  try {
    localStorage.removeItem(CHAT_COUNT_KEY);
  } catch {
    // Ignore
  }
  return {};
}

export type CustomPresetId =
  | 'cross'
  | 'bridge'
  | 'portals'
  | 'fragile'
  | 'goal_race'
  | 'vampires';

export function detectCustomPreset(
  cfg: CustomBoardConfig,
): CustomPresetId | null {
  if (!cfg.tiles) return null;

  // Check Goal Race ("Carrera Real"): 9x7 with goal at [4][3], walls at [4][2]&[4][4], boost at [4][1]&[4][5]
  if (
    cfg.rows === 9 &&
    cfg.cols === 7 &&
    cfg.tiles[4]?.[3] === 'goal' &&
    cfg.tiles[4]?.[2] === 'wall' &&
    cfg.tiles[4]?.[4] === 'wall' &&
    cfg.tiles[4]?.[1] === 'boost' &&
    cfg.tiles[4]?.[5] === 'boost' &&
    cfg.tiles[4]?.[0] === 'void' &&
    cfg.tiles[4]?.[6] === 'void'
  ) {
    return 'goal_race';
  }

  if (cfg.rows !== 8 || cfg.cols !== 8) return null;

  // Check Portals ("Portales"): central walls [3..4][1..6], flank boosts, 4 portals
  let matchesPortals =
    cfg.tiles[2]?.[2] === 'portal' &&
    cfg.tiles[2]?.[5] === 'portal' &&
    cfg.tiles[5]?.[2] === 'portal' &&
    cfg.tiles[5]?.[5] === 'portal' &&
    cfg.tiles[3]?.[0] === 'boost' &&
    cfg.tiles[3]?.[7] === 'boost' &&
    cfg.tiles[4]?.[0] === 'boost' &&
    cfg.tiles[4]?.[7] === 'boost';
  for (let c = 1; c <= 6 && matchesPortals; c++) {
    if (cfg.tiles[3]?.[c] !== 'wall' || cfg.tiles[4]?.[c] !== 'wall') {
      matchesPortals = false;
    }
  }
  if (matchesPortals) {
    return 'portals';
  }

  // Check Vampires ("Vampiros"): vampireCapture + wrapHorizontal + portals [3][0],[4][7] + walls [2][3..4],[5][3..4]
  if (
    cfg.rules?.vampireCapture &&
    cfg.rules?.wrapHorizontal &&
    cfg.tiles[3]?.[0] === 'portal' &&
    cfg.tiles[4]?.[7] === 'portal' &&
    cfg.tiles[2]?.[3] === 'wall' &&
    cfg.tiles[2]?.[4] === 'wall' &&
    cfg.tiles[5]?.[3] === 'wall' &&
    cfg.tiles[5]?.[4] === 'wall'
  ) {
    return 'vampires';
  }

  // Check Fragile Ice ("Hielo Frágil"): captureStreak + flank voids + corner boosts + interior fragile/void
  let matchesFragile =
    Boolean(cfg.rules?.captureStreak) &&
    cfg.tiles[3]?.[0] === 'void' &&
    cfg.tiles[3]?.[7] === 'void' &&
    cfg.tiles[4]?.[0] === 'void' &&
    cfg.tiles[4]?.[7] === 'void' &&
    cfg.tiles[2]?.[0] === 'boost' &&
    cfg.tiles[2]?.[7] === 'boost' &&
    cfg.tiles[5]?.[0] === 'boost' &&
    cfg.tiles[5]?.[7] === 'boost';
  for (let r = 2; r <= 5 && matchesFragile; r++) {
    for (let c = 1; c <= 6; c++) {
      const t = cfg.tiles[r]?.[c];
      if (t !== 'fragile' && t !== 'void') {
        matchesFragile = false;
        break;
      }
    }
  }
  if (matchesFragile) {
    return 'fragile';
  }

  // Check Cross ("Cruz"): 4 corners (2x2 each) are 'void', center arms non-void, walls at [3][3] & [4][4]
  let matchesCross = true;
  for (let r = 0; r < 8 && matchesCross; r++) {
    for (let c = 0; c < 8; c++) {
      const inCorner =
        (r < 2 && c < 2) ||
        (r < 2 && c > 5) ||
        (r > 5 && c < 2) ||
        (r > 5 && c > 5);
      const tile = cfg.tiles[r]?.[c];
      if (inCorner) {
        if (tile !== 'void') {
          matchesCross = false;
          break;
        }
      } else if (tile === 'void') {
        matchesCross = false;
        break;
      }
    }
  }
  if (
    matchesCross &&
    cfg.tiles[3]?.[3] === 'wall' &&
    cfg.tiles[4]?.[4] === 'wall'
  ) {
    return 'cross';
  }

  // Check Bridge ("Puente"): rows 3 & 4 have void except bridge columns 1 & 6 and walls [3][4]/[4][3]
  const matchesBridge =
    cfg.tiles[3]?.[1] === 'empty' &&
    cfg.tiles[3]?.[6] === 'empty' &&
    cfg.tiles[4]?.[1] === 'empty' &&
    cfg.tiles[4]?.[6] === 'empty' &&
    cfg.tiles[3]?.[0] === 'void' &&
    cfg.tiles[3]?.[7] === 'void' &&
    cfg.tiles[4]?.[0] === 'void' &&
    cfg.tiles[4]?.[7] === 'void' &&
    cfg.tiles[3]?.[4] === 'wall' &&
    cfg.tiles[4]?.[3] === 'wall';

  if (matchesBridge) {
    return 'bridge';
  }

  return null;
}

export function evaluateMoveAchievements(
  room: RoomStatePayload,
  move: MoveRecord,
  myColor: PieceColor,
  mySeatIndex: 0 | 1,
): string[] {
  // Training mode isolates official achievements so undo/retry cannot farm them
  if (room.mode === 'training') {
    const trainingUnlocked: string[] = [];
    if (room.lastTrainingFeedback?.explanation.includes('Gambito Botez')) {
      trainingUnlocked.push('botez_gambit');
    }
    return trainingUnlocked;
  }

  // Editor rooms only unlock Editor-specific achievements
  if (room.mode === 'editor') {
    const editorUnlocked: string[] = [];
    if (move.color === myColor) {
      if (
        room.customState?.config.rules.explosionOnCapture &&
        move.san.includes('×')
      ) {
        editorUnlocked.push('editor_boom');
      }
      const lastCustomMove =
        room.customState?.moveHistory[room.customState.moveHistory.length - 1];
      if (lastCustomMove?.teleported) {
        editorUnlocked.push('editor_portal_jump');
      }
    }
    return editorUnlocked;
  }

  const unlocked: string[] = [];

  // Board-state checks across official modes (valid even when teammate moves in Coop)
  if (room.fen && room.moves.length > 0) {
    const boardPart = room.fen.split(' ')[0] || '';
    const oppColor: PieceColor = myColor === 'w' ? 'b' : 'w';
    const oppPieces: string[] = [];
    let myQueens = 0;

    for (const ch of boardPart) {
      if ((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z')) {
        const pieceColor: PieceColor = ch === ch.toUpperCase() ? 'w' : 'b';
        if (pieceColor === oppColor) {
          oppPieces.push(ch);
        } else if (ch.toLowerCase() === 'q') {
          myQueens++;
        }
      }
    }

    if (oppPieces.length === 1 && oppPieces[0].toLowerCase() === 'k') {
      unlocked.push('lone_enemy_king');
    }
    if (myQueens >= 2) {
      unlocked.push('two_queens');
    }
  }

  const isMyMove =
    move.color === myColor &&
    (room.mode !== 'coop' || move.actorSeat === undefined || move.actorSeat === mySeatIndex);

  if (move.captured === 'q' && move.color !== myColor) {
    unlocked.push('botez_gambit');
  }

  if (!isMyMove) return unlocked;

  if (move.captured) {
    unlocked.push('first_capture');
    if (move.captured === 'q') {
      unlocked.push('queen_hunter');
    }
  }

  if (move.flags.includes('k') || move.flags.includes('q')) {
    unlocked.push('castling');
  }

  if (move.flags.includes('e')) {
    unlocked.push('en_passant');
  }

  if (
    move.piece === 'k' &&
    ((move.color === 'w' && move.to.endsWith('8')) ||
      (move.color === 'b' && move.to.endsWith('1')))
  ) {
    unlocked.push('king_march');
  }

  if (move.promotion) {
    unlocked.push('promotion');
    if (move.promotion === 'n') {
      unlocked.push('knight_promo');
    }
  }

  const myChecks = room.moves.filter(
    (m) =>
      m.color === myColor &&
      (room.mode !== 'coop' || m.actorSeat === undefined || m.actorSeat === mySeatIndex) &&
      (m.san.includes('+') || m.san.includes('#')),
  ).length;
  if (myChecks >= 5) {
    unlocked.push('check_master');
  }

  return unlocked;
}

export function evaluateGameEndAchievements(
  room: RoomStatePayload,
  myColor: PieceColor,
): string[] {
  if (room.status !== 'finished') return [];

  if (room.mode === 'training') {
    return room.winner === room.teamColor ? ['training_win'] : [];
  }

  // Editor & Secret Chaos rooms only unlock Editor/Secret-specific achievements
  if (room.mode === 'editor') {
    if (room.winner === myColor && room.customState) {
      const editorEnded: string[] = [];
      if (room.isChaosMode) {
        editorEnded.push('secret_chaos_win');
      }
      const preset = detectCustomPreset(room.customState.config);
      if (preset === 'cross') editorEnded.push('editor_beat_cross');
      if (preset === 'bridge') editorEnded.push('editor_beat_bridge');
      if (preset === 'portals') editorEnded.push('editor_beat_portals');
      if (preset === 'fragile') editorEnded.push('editor_beat_fragile');
      if (preset === 'goal_race') editorEnded.push('editor_beat_goal_race');
      if (preset === 'vampires') editorEnded.push('editor_beat_vampires');
      if (room.customState.resultReason?.includes('Meta Real')) {
        editorEnded.push('editor_goal_win');
      }
      return editorEnded;
    }
    return [];
  }

  const unlocked: string[] = [];

  if (room.moves.length >= 40 && room.resultReason !== 'resign') {
    unlocked.push('endurance_40');
  }

  if (
    room.aiOpponent === 'mittens' &&
    room.winner === 'draw' &&
    room.resultReason !== 'draw_agreement'
  ) {
    unlocked.push('mittens_draw');
  }

  const iWon =
    room.mode === 'coop' || room.mode === 'solo'
      ? room.winner === room.teamColor
      : room.winner === myColor;

  if (!iWon) return unlocked;

  if (room.aiOpponent === 'mittens') {
    unlocked.push('mittens_win');
  }

  if (room.mode === 'versus') {
    unlocked.push('versus_win');
  } else if (room.mode === 'coop') {
    unlocked.push('coop_win');
  }

  if (room.timeControlMinutes === 5) {
    unlocked.push('speed_5min_win');
  }

  if (
    (room.mode === 'coop' || room.mode === 'solo') &&
    (room.aiDifficulty === 'hard' || room.aiDifficulty === 'extreme')
  ) {
    unlocked.push('hard_ai_win');
  }

  if (room.resultReason === 'checkmate' && room.moves.length <= 20) {
    unlocked.push('quick_mate');
  }

  if (room.resultReason === 'checkmate' && room.moves.length <= 8) {
    unlocked.push('scholar_mate');
  }

  return unlocked;
}

export function evaluateChatAchievement(
  room: Pick<RoomStatePayload, 'mode' | 'status'>,
  text: string,
): string[] {
  // Anti-cheat: chat achievements are for official modes
  if (room.mode === 'editor' || room.mode === 'training') return [];

  const unlocked: string[] = [];
  const trimmed = text.trim();
  if (!trimmed) return unlocked;

  const sentCount = incrementOfficialChatCount();
  if (sentCount >= 10) {
    unlocked.push('chatterbox_10');
  }

  const normalized = trimmed
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (normalized.includes('larga vida al rey')) {
    unlocked.push('royal_salute');
  }

  if (
    room.status === 'finished' &&
    (normalized === 'gg' ||
      normalized.startsWith('gg ') ||
      normalized.includes('buena partida'))
  ) {
    unlocked.push('chat_gg');
  }

  return unlocked;
}
