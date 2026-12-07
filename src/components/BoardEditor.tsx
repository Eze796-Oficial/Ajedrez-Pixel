import React, { useEffect, useState } from 'react';
import {
  Bot,
  Copy,
  Crown,
  Eraser,
  Flame,
  FolderOpen,
  Globe,
  Grid2x2,
  Lock,
  LogOut,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Shield,
  Skull,
  Sliders,
  Snowflake,
  Sparkles,
  Square,
  Trash2,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { detectCustomPreset } from '../achievements/achievements';
import { pixelSfx } from '../audio/pixelSfx';
import {
  applyCustomMove,
  chooseCustomAiMove,
  cloneCustomConfig,
  countPieces,
  createBridgePresetConfig,
  createClassicCustomConfig,
  createCrossPresetConfig,
  createCustomGameState,
  createEmptyCustomConfig,
  createFragilePresetConfig,
  createGoalRacePresetConfig,
  createPortalsPresetConfig,
  createVampireArenaPresetConfig,
  DEFAULT_PIECE_RANGES,
  isWalkableTile,
  resizeCustomConfig,
  sanitizeCustomConfig,
  type CustomBoardConfig,
  type CustomCoord,
  type CustomGameState,
  type CustomPawnRule,
  type CustomPieceRanges,
  type CustomPieceType,
  type CustomRules,
  type CustomTileType,
  type CustomWinCondition,
} from '../shared/customChess';
import type { AiDifficulty, PieceColor } from '../shared/types';
import { CustomChessBoard } from './CustomChessBoard';
import { PixelPiece, type PieceType } from './PixelPieces';

type EditorBrush =
  | { kind: 'tile'; tile: CustomTileType }
  | { kind: 'piece'; color: PieceColor; piece: CustomPieceType }
  | { kind: 'erase_piece' };

interface EditorProject {
  id: string;
  name: string;
  updatedAt: number;
  config: CustomBoardConfig;
}

interface BoardEditorProps {
  initialName: string;
  isConnected: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onOpenAchievements?: () => void;
  onUnlockAchievements?: (ids: string[]) => void;
  onLaunchOnlineRoom: (config: CustomBoardConfig, playerName: string, isPublic: boolean) => void;
  onExit: () => void;
}

const PIECE_LIST: { type: CustomPieceType; label: string }[] = [
  { type: 'k', label: 'Rey' },
  { type: 'q', label: 'Reina' },
  { type: 'r', label: 'Torre' },
  { type: 'b', label: 'Alfil' },
  { type: 'n', label: 'Caballo' },
  { type: 'p', label: 'Peón' },
];

const PIECE_RANGE_META: {
  type: keyof CustomPieceRanges;
  label: string;
  min: number;
  max: number;
  hint: string;
}[] = [
  { type: 'p', label: 'Peón', min: 1, max: 6, hint: 'casillas al avanzar' },
  { type: 'n', label: 'Caballo', min: 1, max: 3, hint: 'nivel de salto' },
  { type: 'b', label: 'Alfil', min: 1, max: 12, hint: 'casillas máx.' },
  { type: 'r', label: 'Torre', min: 1, max: 12, hint: 'casillas máx.' },
  { type: 'q', label: 'Reina', min: 1, max: 12, hint: 'casillas máx.' },
  { type: 'k', label: 'Rey', min: 1, max: 4, hint: 'casillas máx.' },
];

const STORAGE_KEY = 'ajedrez_pixel_editor_draft_v1';
const PROJECTS_STORAGE_KEY = 'ajedrez_pixel_editor_projects_v1';

function loadSavedDraft(): CustomBoardConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as CustomBoardConfig;
      if (parsed && parsed.rows >= 4 && parsed.cols >= 4 && Array.isArray(parsed.tiles)) {
        return sanitizeCustomConfig(parsed);
      }
    }
  } catch {
    // Ignore invalid storage
  }
  return createClassicCustomConfig();
}

function loadSavedProjects(): EditorProject[] {
  try {
    const raw = localStorage.getItem(PROJECTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is EditorProject =>
          Boolean(
            item &&
              typeof item === 'object' &&
              typeof item.id === 'string' &&
              typeof item.name === 'string' &&
              item.config,
          ),
      )
      .map((item) => ({
        id: item.id,
        name: item.name,
        updatedAt: typeof item.updatedAt === 'number' ? item.updatedAt : Date.now(),
        config: sanitizeCustomConfig(item.config),
      }));
  } catch {
    return [];
  }
}

function persistProjects(projects: EditorProject[]): void {
  try {
    localStorage.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(projects));
  } catch {
    // Ignore storage limits
  }
}

function formatProjectDate(ts: number): string {
  try {
    return new Date(ts).toLocaleString('es-ES', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export const BoardEditor: React.FC<BoardEditorProps> = ({
  initialName,
  isConnected,
  muted,
  onToggleMute,
  onOpenAchievements,
  onUnlockAchievements,
  onLaunchOnlineRoom,
  onExit,
}) => {
  const [config, setConfig] = useState<CustomBoardConfig>(loadSavedDraft);
  const [brush, setBrush] = useState<EditorBrush>({ kind: 'tile', tile: 'empty' });
  const [sidebarTab, setSidebarTab] = useState<'design' | 'rules' | 'projects'>('design');
  const [isPainting, setIsPainting] = useState(false);

  // Saved projects state
  const [projects, setProjects] = useState<EditorProject[]>(loadSavedProjects);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [projectNameInput, setProjectNameInput] = useState('Mi Mapa');
  const [projectStatusMsg, setProjectStatusMsg] = useState<string | null>(null);

  // Test Play state inside editor ('edit' | 'play_ai' | 'play_local')
  const [modeView, setModeView] = useState<'edit' | 'play_ai' | 'play_local'>('edit');
  const [testState, setTestState] = useState<CustomGameState | null>(null);
  const [aiDifficulty, setAiDifficulty] = useState<AiDifficulty>('medium');
  const [humanTestColor, setHumanTestColor] = useState<PieceColor>('w');
  const [aiThinking, setAiThinking] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [editStrokes, setEditStrokes] = useState(0);
  const [onlineIsPublic, setOnlineIsPublic] = useState(true);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch {
      // Ignore storage limits
    }
  }, [config]);

  useEffect(() => {
    const stop = () => setIsPainting(false);
    window.addEventListener('pointerup', stop);
    return () => window.removeEventListener('pointerup', stop);
  }, []);

  // Handle AI turn when testing vs AI
  useEffect(() => {
    if (modeView !== 'play_ai' || !testState || testState.status !== 'playing') {
      setAiThinking(false);
      return;
    }
    const aiColor: PieceColor = humanTestColor === 'w' ? 'b' : 'w';
    if (testState.turn !== aiColor) {
      setAiThinking(false);
      return;
    }

    setAiThinking(true);
    const timer = window.setTimeout(() => {
      const choice = chooseCustomAiMove(testState, aiColor, aiDifficulty);
      setAiThinking(false);
      if (!choice) return;
      const { ok, nextState } = applyCustomMove(testState, choice);
      if (ok) {
        setTestState(nextState);
        if (nextState.status === 'finished') {
          pixelSfx.playGameOver(nextState.winner === humanTestColor);
          if (nextState.winner === humanTestColor) {
            const winIds: string[] = [];
            const preset = detectCustomPreset(nextState.config);
            if (preset === 'cross') winIds.push('editor_beat_cross');
            if (preset === 'bridge') winIds.push('editor_beat_bridge');
            if (preset === 'portals') winIds.push('editor_beat_portals');
            if (preset === 'fragile') winIds.push('editor_beat_fragile');
            if (preset === 'goal_race') winIds.push('editor_beat_goal_race');
            if (preset === 'vampires') winIds.push('editor_beat_vampires');
            if (nextState.resultReason?.includes('Meta Real')) {
              winIds.push('editor_goal_win');
            }
            if (winIds.length > 0) {
              onUnlockAchievements?.(winIds);
            }
          }
        } else if (nextState.inCheck) {
          pixelSfx.playCheck();
        } else if (choice.isCapture) {
          pixelSfx.playCapture();
        } else {
          pixelSfx.playMove();
        }
      }
    }, 520);

    return () => window.clearTimeout(timer);
  }, [modeView, testState, humanTestColor, aiDifficulty, onUnlockAchievements]);

  const showProjectFlash = (msg: string) => {
    setProjectStatusMsg(msg);
    window.setTimeout(() => {
      setProjectStatusMsg((curr) => (curr === msg ? null : curr));
    }, 2200);
  };

  const handleSaveProject = (asNew: boolean) => {
    const cleanName =
      projectNameInput.trim().slice(0, 32) || `Proyecto ${projects.length + 1}`;
    const snapshot = sanitizeCustomConfig(cloneCustomConfig(config));
    const now = Date.now();

    let nextProjects: EditorProject[];
    if (!asNew && activeProjectId && projects.some((p) => p.id === activeProjectId)) {
      nextProjects = projects.map((p) =>
        p.id === activeProjectId
          ? { ...p, name: cleanName, updatedAt: now, config: snapshot }
          : p,
      );
      showProjectFlash(`Proyecto «${cleanName}» actualizado.`);
    } else {
      const newId =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${now}-${Math.random().toString(36).slice(2, 8)}`;
      const entry: EditorProject = {
        id: newId,
        name: cleanName,
        updatedAt: now,
        config: snapshot,
      };
      nextProjects = [entry, ...projects];
      setActiveProjectId(newId);
      setProjectNameInput(cleanName);
      showProjectFlash(`Proyecto «${cleanName}» guardado.`);
    }

    setProjects(nextProjects);
    persistProjects(nextProjects);
    onUnlockAchievements?.(['editor_create_map']);
  };

  const handleLoadProject = (proj: EditorProject) => {
    setValidationError(null);
    setConfig(sanitizeCustomConfig(cloneCustomConfig(proj.config)));
    setActiveProjectId(proj.id);
    setProjectNameInput(proj.name);
    setEditStrokes(1);
    setSidebarTab('design');
    showProjectFlash(`Cargado «${proj.name}».`);
  };

  const handleDuplicateProject = (proj: EditorProject) => {
    const now = Date.now();
    const newId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${now}-${Math.random().toString(36).slice(2, 8)}`;
    const copy: EditorProject = {
      id: newId,
      name: `${proj.name} (copia)`.slice(0, 32),
      updatedAt: now,
      config: sanitizeCustomConfig(cloneCustomConfig(proj.config)),
    };
    const next = [copy, ...projects];
    setProjects(next);
    persistProjects(next);
  };

  const handleDeleteProject = (id: string) => {
    const next = projects.filter((p) => p.id !== id);
    setProjects(next);
    persistProjects(next);
    if (activeProjectId === id) {
      setActiveProjectId(null);
    }
  };

  const applyBrushAt = (r: number, c: number, isInitialClick: boolean) => {
    setValidationError(null);
    const nextStrokes = editStrokes + 1;
    setEditStrokes(nextStrokes);

    const next = cloneCustomConfig(config);
    if (brush.kind === 'tile') {
      next.tiles[r][c] = brush.tile;
      if (!isWalkableTile(brush.tile)) {
        next.pieces[r][c] = null;
      }
    } else if (brush.kind === 'erase_piece') {
      next.pieces[r][c] = null;
    } else if (brush.kind === 'piece') {
      if (!isWalkableTile(next.tiles[r][c])) {
        next.tiles[r][c] = 'empty';
      }
      const curr = next.pieces[r][c];
      if (
        isInitialClick &&
        curr &&
        curr.color === brush.color &&
        curr.type === brush.piece
      ) {
        next.pieces[r][c] = null;
      } else {
        next.pieces[r][c] = {
          color: brush.color,
          type: brush.piece,
          hasMoved: false,
        };
      }
    }

    setConfig(next);

    const earned: string[] = [];
    const wCounts = countPieces(next, 'w');
    const bCounts = countPieces(next, 'b');
    if (wCounts.kings >= 2 || bCounts.kings >= 2) {
      earned.push('editor_two_kings');
    }
    if (
      brush.kind === 'piece' &&
      next.pieces[r][c] !== null &&
      wCounts.total === 1 &&
      bCounts.total === 1
    ) {
      earned.push('editor_duelo_maestro');
    }
    const allVoid = next.tiles.every((row) => row.every((t) => t === 'void'));
    if (allVoid) {
      earned.push('editor_abyss');
    }
    if (nextStrokes >= 3) {
      earned.push('editor_create_map');
    }
    if (earned.length > 0) {
      onUnlockAchievements?.(earned);
    }
  };

  const updateRules = <K extends keyof CustomRules>(key: K, val: CustomRules[K]) => {
    setEditStrokes((s) => s + 1);
    setConfig((prev) => ({
      ...prev,
      rules: {
        ...prev.rules,
        [key]: val,
      },
    }));
  };

  const updatePieceRange = (piece: keyof CustomPieceRanges, nextVal: number) => {
    const meta = PIECE_RANGE_META.find((m) => m.type === piece)!;
    const clamped = Math.max(meta.min, Math.min(meta.max, nextVal));
    setEditStrokes((s) => s + 1);
    setConfig((prev) => ({
      ...prev,
      rules: {
        ...prev.rules,
        pieceRanges: {
          ...prev.rules.pieceRanges,
          [piece]: clamped,
        },
      },
    }));
  };

  const validatePlayableBoard = (): string | null => {
    const w = countPieces(config, 'w');
    const b = countPieces(config, 'b');
    if (w.total === 0 || b.total === 0) {
      return 'Coloca al menos 1 ficha blanca y 1 ficha negra en el tablero.';
    }
    if (
      config.rules.winCondition === 'checkmate' &&
      (w.kings === 0 || b.kings === 0)
    ) {
      return 'En regla "Jaque Mate" debe haber al menos un Rey blanco y uno negro (o cambia la victoria a Capturar Rey / Eliminación).';
    }
    return null;
  };

  const startTestPlay = (target: 'play_ai' | 'play_local') => {
    const w = countPieces(config, 'w');
    const b = countPieces(config, 'b');
    const err = validatePlayableBoard();
    if (err) {
      setValidationError(err);
      if (w.total === 0 && b.total === 0) {
        onUnlockAchievements?.(['editor_abyss']);
      }
      return;
    }
    setValidationError(null);
    const launchEarned: string[] = [];
    if (editStrokes > 0) launchEarned.push('editor_create_map');
    if (w.total === 1 && b.total === 1) launchEarned.push('editor_duelo_maestro');
    if (launchEarned.length > 0) {
      onUnlockAchievements?.(launchEarned);
    }
    setHumanTestColor(config.rules.startingTurn);
    setTestState(createCustomGameState(config));
    setModeView(target);
    pixelSfx.playGameStart();
  };

  const handleCreateOnlineCustom = () => {
    const w = countPieces(config, 'w');
    const b = countPieces(config, 'b');
    const err = validatePlayableBoard();
    if (err) {
      setValidationError(err);
      if (w.total === 0 && b.total === 0) {
        onUnlockAchievements?.(['editor_abyss']);
      }
      return;
    }
    setValidationError(null);
    const launchEarned: string[] = [];
    if (editStrokes > 0) launchEarned.push('editor_create_map');
    if (w.total === 1 && b.total === 1) launchEarned.push('editor_duelo_maestro');
    if (launchEarned.length > 0) {
      onUnlockAchievements?.(launchEarned);
    }
    onLaunchOnlineRoom(config, initialName || 'Constructor', onlineIsPublic);
  };

  const handleTestMove = (
    from: CustomCoord,
    to: CustomCoord,
    promotion?: CustomPieceType,
  ) => {
    if (!testState || testState.status !== 'playing') return;
    const { ok, nextState } = applyCustomMove(testState, {
      from,
      to,
      promotion,
    });
    if (!ok) return;
    setTestState(nextState);
    const lastHist = nextState.moveHistory[nextState.moveHistory.length - 1];
    const earned: string[] = [];

    if (
      nextState.config.rules.explosionOnCapture &&
      lastHist?.notation.includes('×')
    ) {
      earned.push('editor_boom');
    }

    if (
      lastHist?.teleported &&
      (modeView === 'play_local' || lastHist.color === humanTestColor)
    ) {
      earned.push('editor_portal_jump');
    }

    if (nextState.status === 'finished') {
      pixelSfx.playGameOver(
        modeView === 'play_local' ? true : nextState.winner === humanTestColor,
      );
      if (modeView === 'play_ai' && nextState.winner === humanTestColor) {
        const preset = detectCustomPreset(nextState.config);
        if (preset === 'cross') earned.push('editor_beat_cross');
        if (preset === 'bridge') earned.push('editor_beat_bridge');
        if (preset === 'portals') earned.push('editor_beat_portals');
        if (preset === 'fragile') earned.push('editor_beat_fragile');
        if (preset === 'goal_race') earned.push('editor_beat_goal_race');
        if (preset === 'vampires') earned.push('editor_beat_vampires');
        if (nextState.resultReason?.includes('Meta Real')) {
          earned.push('editor_goal_win');
        }
      }
    } else if (nextState.inCheck) {
      pixelSfx.playCheck();
    } else if (lastHist?.notation.includes('×')) {
      pixelSfx.playCapture();
    } else {
      pixelSfx.playMove();
    }

    if (earned.length > 0) {
      onUnlockAchievements?.(earned);
    }
  };

  // TEST PLAY VIEW
  if (modeView !== 'edit' && testState) {
    const canMove =
      testState.status === 'playing' &&
      (modeView === 'play_local' || (!aiThinking && testState.turn === humanTestColor));

    return (
      <div className="h-dvh w-full bg-[#14131A] text-[#F2ECE1] flex flex-col overflow-hidden">
        <header className="px-4 py-2.5 border-b-2 border-[#2C283C] bg-[#181622] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setModeView('edit');
                setTestState(null);
              }}
              className="pixel-btn bg-[#2C283E] text-[#F2ECE1] px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5"
            >
              <Pencil className="w-3.5 h-3.5 text-[#E5A93B]" />
              <span>Volver al Editor</span>
            </button>
            <span className="text-xs text-[#BEB7CD]">
              {modeView === 'play_ai'
                ? `Prueba vs IA (${aiDifficulty === 'easy' ? 'Fácil' : aiDifficulty === 'hard' ? 'Difícil' : 'Medio'})`
                : 'Prueba 2 Jugadores Local'}
              {' · '}
              {testState.config.rows}×{testState.config.cols}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {onOpenAchievements && (
              <button
                type="button"
                onClick={onOpenAchievements}
                title="Ver logros"
                aria-label="Ver logros"
                className="p-1.5 bg-[#252232] hover:bg-[#312D42] border border-[#38334B] text-[#E5A93B]"
              >
                <Trophy className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setTestState(createCustomGameState(config));
                pixelSfx.playGameStart();
              }}
              className="pixel-btn bg-[#252233] text-[#F2ECE1] px-2.5 py-1.5 text-xs font-medium flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reiniciar</span>
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Activar sonido' : 'Silenciar sonido'}
              className="p-1.5 bg-[#252232] border border-[#38334B] text-[#DCD5C9]"
            >
              {muted ? (
                <VolumeX className="w-4 h-4 text-[#9C95AD]" />
              ) : (
                <Volume2 className="w-4 h-4 text-[#E5A93B]" />
              )}
            </button>
          </div>
        </header>

        <div className="flex-1 min-h-0 flex flex-col lg:flex-row max-w-[1440px] w-full mx-auto p-3 sm:p-4 gap-4">
          <section className="flex-1 min-h-0 flex flex-col items-center justify-center gap-2.5">
            <div className="w-full max-w-[min(88vw,580px)] lg:max-w-[min(70vh,620px)] flex flex-col gap-2">
              <div className="pixel-panel px-3.5 py-2 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 inline-block">
                    <PixelPiece type="k" color={testState.turn} />
                  </span>
                  <span className="text-xs font-semibold text-[#FFF3D1]">
                    {aiThinking
                      ? 'IA Pixel pensando...'
                      : testState.turn === 'w'
                        ? 'Turno de Blancas'
                        : 'Turno de Negras'}
                  </span>
                  {testState.movesLeftInTurn > 1 && testState.status === 'playing' && (
                    <span className="text-[11px] font-mono-tabular text-[#E5A93B]">
                      · {testState.movesLeftInTurn} mov. restantes
                    </span>
                  )}
                  {testState.inCheck && testState.status === 'playing' && (
                    <span className="font-pixel text-[10px] text-[#FF6B6B]">
                      ¡JAQUE!
                    </span>
                  )}
                </div>
                {modeView === 'play_ai' && (
                  <span className="text-[11px] text-[#9C95AD]">
                    Tú: {humanTestColor === 'w' ? 'Blancas' : 'Negras'}
                  </span>
                )}
              </div>

              <div className="relative">
                <CustomChessBoard
                  gameState={testState}
                  perspective={modeView === 'play_ai' ? humanTestColor : 'w'}
                  canMove={canMove}
                  onMove={handleTestMove}
                />

                {testState.status === 'finished' && (
                  <div
                    role="dialog"
                    aria-modal="true"
                    className="absolute inset-0 z-30 bg-[#0C0B10]/80 flex items-center justify-center p-4"
                  >
                    <div className="pixel-panel p-5 max-w-xs w-full text-center animate-pixel-pop">
                      <h2 className="font-pixel text-base text-[#FFF3D1]">
                        {testState.winner === 'draw'
                          ? 'Tablas'
                          : testState.winner === 'w'
                            ? '¡Ganan Blancas!'
                            : '¡Ganan Negras!'}
                      </h2>
                      <p className="text-xs text-[#C2BAD0] mt-1.5">
                        {testState.resultReason}
                      </p>
                      <div className="mt-4 space-y-2">
                        <button
                          type="button"
                          onClick={() => {
                            setTestState(createCustomGameState(config));
                            pixelSfx.playGameStart();
                          }}
                          className="pixel-btn w-full bg-[#E5A93B] text-[#14131A] py-2 px-3 text-xs font-bold"
                        >
                          Jugar de Nuevo
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setModeView('edit');
                            setTestState(null);
                          }}
                          className="pixel-btn w-full bg-[#2A2638] text-[#E6DFD3] py-2 px-3 text-xs font-medium"
                        >
                          Volver al Editor
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>

          <aside className="w-full lg:w-[320px] pixel-panel flex flex-col min-h-[160px] lg:min-h-0 overflow-hidden shrink-0">
            <div className="px-3 py-2 border-b border-[#2D293D] bg-[#171520] flex items-center justify-between text-xs font-semibold text-[#D6CFC2]">
              <span>Historial de jugadas</span>
              <span className="font-mono-tabular text-[#9C95AD]">
                {testState.moveHistory.length}
              </span>
            </div>
            <div className="flex-1 overflow-y-auto pixel-scroll p-3 space-y-1">
              {testState.moveHistory.length === 0 ? (
                <p className="text-xs text-[#736C85] text-center py-4">
                  Realiza el primer movimiento.
                </p>
              ) : (
                testState.moveHistory.map((m, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between text-xs font-mono-tabular py-0.5 border-b border-[#221F2D]"
                  >
                    <span className="text-[#8D869E]">{idx + 1}.</span>
                    <span className={m.color === 'w' ? 'text-[#FFF3D1]' : 'text-[#C2BAD0]'}>
                      {m.color === 'w' ? 'Blancas' : 'Negras'}
                    </span>
                    <span className="font-bold text-[#F2ECE1]">{m.notation}</span>
                  </div>
                ))
              )}
            </div>
          </aside>
        </div>
      </div>
    );
  }

  // EDITOR WORKSPACE VIEW
  const TILE_LABELS: Record<CustomTileType, string> = {
    empty: 'Casilla activa',
    void: 'Vacío (Quitar casilla)',
    wall: 'Muro sólido',
    fragile: 'Suelo frágil (se rompe al salir)',
    portal: 'Portal (teletransporta)',
    boost: 'Turbo (+1 mov. al pisar)',
    goal: 'Meta Real (gana el Rey al llegar)',
    ice: 'Hielo (desliza hasta frenar)',
    trap: 'Trampa (destruye la pieza)',
    upgrade: 'Forja Real (mejora a Reina)',
  };

  const activeBrushLabel =
    brush.kind === 'tile'
      ? TILE_LABELS[brush.tile]
      : brush.kind === 'erase_piece'
        ? 'Borrar ficha'
        : `${PIECE_LIST.find((p) => p.type === brush.piece)?.label} (${
            brush.color === 'w' ? 'Blanco' : 'Negro'
          })`;

  return (
    <div className="h-dvh w-full bg-[#14131A] text-[#F2ECE1] flex flex-col overflow-hidden">
      {/* Top Studio Bar */}
      <header className="px-4 py-2.5 border-b-2 border-[#2C283C] bg-[#181622] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <h1 className="font-pixel text-sm sm:text-base text-[#E5A93B] whitespace-nowrap">
            EDITOR DE TABLERO
          </h1>
          <span className="text-xs text-[#9C95AD] hidden sm:inline">
            · Pincel: <strong className="text-[#F2ECE1]">{activeBrushLabel}</strong>
          </span>
        </div>

        {/* Presets & Exit */}
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { label: 'Clásico 8×8', fn: createClassicCustomConfig },
            { label: 'Cruz', fn: createCrossPresetConfig },
            { label: 'Puente', fn: createBridgePresetConfig },
            { label: 'Portales', fn: createPortalsPresetConfig },
            { label: 'Hielo Frágil', fn: createFragilePresetConfig },
            { label: 'Carrera Real', fn: createGoalRacePresetConfig },
            { label: 'Vampiros', fn: createVampireArenaPresetConfig },
            {
              label: 'Vaciar',
              fn: () => createEmptyCustomConfig(config.rows, config.cols, config.rules),
            },
          ].map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => {
                setValidationError(null);
                setEditStrokes(0);
                setActiveProjectId(null);
                const nextCfg = preset.fn();
                setConfig(nextCfg);
                if (nextCfg.tiles.every((row) => row.every((t) => t === 'void'))) {
                  onUnlockAchievements?.(['editor_abyss']);
                }
              }}
              className="px-2.5 py-1.5 bg-[#242131] hover:bg-[#312D42] border border-[#38334B] text-xs text-[#E2DBD0] whitespace-nowrap"
            >
              {preset.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setSidebarTab('projects');
            }}
            title="Guardar o abrir proyectos"
            className="px-2.5 py-1.5 bg-[#2A263A] hover:bg-[#36314A] border border-[#E5A93B]/60 text-xs text-[#FFF3D1] flex items-center gap-1 whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5 text-[#E5A93B]" />
            <span className="hidden md:inline">Proyectos</span>
          </button>
          {onOpenAchievements && (
            <button
              type="button"
              onClick={onOpenAchievements}
              title="Ver logros"
              aria-label="Ver logros"
              className="p-1.5 bg-[#242131] hover:bg-[#312D42] border border-[#38334B] text-[#E5A93B]"
            >
              <Trophy className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Activar sonido' : 'Silenciar sonido'}
            className="p-1.5 bg-[#242131] hover:bg-[#312D42] border border-[#38334B] text-[#DCD5C9]"
          >
            {muted ? (
              <VolumeX className="w-4 h-4 text-[#9C95AD]" />
            ) : (
              <Volume2 className="w-4 h-4 text-[#E5A93B]" />
            )}
          </button>
          <button
            type="button"
            onClick={onExit}
            className="px-2.5 py-1.5 bg-[#242131] hover:bg-[#3B2128] border border-[#38334B] text-xs text-[#E2DBD0] flex items-center gap-1 whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Inicio</span>
          </button>
        </div>
      </header>

      {/* Main Editor Body */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row max-w-[1440px] w-full mx-auto p-3 sm:p-4 gap-4 overflow-y-auto lg:overflow-hidden">
        {/* Left: Interactive Grid Canvas */}
        <section className="flex-1 min-h-0 flex flex-col items-center justify-center gap-2.5">
          <div className="w-full max-w-[min(90vw,560px)] lg:max-w-[min(70vh,600px)]">
            <div className="p-2 sm:p-3 bg-[#262331] border-2 border-[#3E3950] shadow-[inset_0_2px_0_0_#3A354B,0_8px_0_0_#0B0A10]">
              <div
                className="grid w-full border-2 border-[#0E0D14] bg-[#100F16] select-none touch-none"
                style={{
                  gridTemplateColumns: `repeat(${config.cols}, minmax(0, 1fr))`,
                }}
              >
                {config.tiles.map((row, r) =>
                  row.map((tile, c) => {
                    const piece = config.pieces[r][c];
                    const isLight = (r + c) % 2 === 0;

                    let cellClasses = '';
                    if (tile === 'void') {
                      cellClasses =
                        'bg-[#100F16] border border-dashed border-[#2C283C] hover:border-[#E5A93B]/60';
                    } else if (tile === 'wall') {
                      cellClasses =
                        'bg-[#2D2A3B] border border-[#14131A] shadow-[inset_2px_2px_0_0_#46415C,inset_-2px_-2px_0_0_#1A1824] hover:brightness-110';
                    } else if (tile === 'fragile') {
                      cellClasses = isLight
                        ? 'bg-[#B99E7D] hover:brightness-105'
                        : 'bg-[#7A6650] hover:brightness-110';
                    } else if (tile === 'portal') {
                      cellClasses = 'bg-[#3A2259] hover:brightness-115';
                    } else if (tile === 'boost') {
                      cellClasses = isLight
                        ? 'bg-[#4D9C76] hover:brightness-105'
                        : 'bg-[#2C684E] hover:brightness-110';
                    } else if (tile === 'goal') {
                      cellClasses = 'bg-[#75531B] hover:brightness-110';
                    } else if (tile === 'ice') {
                      cellClasses = isLight
                        ? 'bg-[#8FD4EA] hover:brightness-105'
                        : 'bg-[#4D92B0] hover:brightness-110';
                    } else if (tile === 'trap') {
                      cellClasses = 'bg-[#4B232B] hover:brightness-115';
                    } else if (tile === 'upgrade') {
                      cellClasses = 'bg-[#5B3B1E] hover:brightness-115';
                    } else {
                      cellClasses = isLight
                        ? 'bg-[#E2D4B7] hover:brightness-105'
                        : 'bg-[#5A6B57] hover:brightness-110';
                    }

                    return (
                      <button
                        key={`${r}-${c}`}
                        type="button"
                        onPointerDown={() => {
                          setIsPainting(true);
                          applyBrushAt(r, c, true);
                        }}
                        onPointerEnter={() => {
                          if (isPainting && brush.kind !== 'piece') {
                            applyBrushAt(r, c, false);
                          }
                        }}
                        aria-label={`Editar celda ${r + 1},${c + 1}`}
                        className={`relative aspect-square flex items-center justify-center p-0.5 cursor-crosshair focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A93B] ${cellClasses}`}
                      >
                        {tile === 'wall' && (
                          <div className="w-[75%] h-[75%] border border-[#3E3952] bg-[#242130] grid grid-cols-2 gap-0.5 p-0.5 opacity-80 pointer-events-none">
                            <span className="bg-[#363147]" />
                            <span className="bg-[#2B273A]" />
                            <span className="bg-[#2B273A]" />
                            <span className="bg-[#363147]" />
                          </div>
                        )}
                        {tile === 'fragile' && (
                          <span
                            aria-hidden="true"
                            className="absolute inset-1 border border-dashed border-[#4D3B2C]/75 pointer-events-none"
                          />
                        )}
                        {tile === 'portal' && (
                          <span
                            aria-hidden="true"
                            className="absolute inset-1.5 border-2 border-[#47D7FF]/80 bg-[#5C318E]/40 pointer-events-none"
                          />
                        )}
                        {tile === 'boost' && (
                          <span
                            aria-hidden="true"
                            className="absolute bottom-0.5 right-1 font-pixel text-[9px] text-[#B8FFE0]/90 leading-none pointer-events-none"
                          >
                            »
                          </span>
                        )}
                        {tile === 'goal' && (
                          <span
                            aria-hidden="true"
                            className="absolute inset-1 border-2 border-[#E5A93B] pointer-events-none"
                          />
                        )}
                        {tile === 'ice' && (
                          <>
                            <span
                              aria-hidden="true"
                              className="absolute inset-1 border-t-2 border-l-2 border-[#E5FAFF]/75 pointer-events-none"
                            />
                            <span
                              aria-hidden="true"
                              className="absolute bottom-0.5 right-1 font-pixel text-[8px] text-[#DFF9FF]/90 leading-none pointer-events-none"
                            >
                              *
                            </span>
                          </>
                        )}
                        {tile === 'trap' && (
                          <>
                            <span
                              aria-hidden="true"
                              className="absolute inset-1 border-2 border-dashed border-[#D94854]/80 pointer-events-none"
                            />
                            <span
                              aria-hidden="true"
                              className="font-pixel text-[11px] text-[#FF8791]/75 leading-none pointer-events-none"
                            >
                              ×
                            </span>
                          </>
                        )}
                        {tile === 'upgrade' && (
                          <>
                            <span
                              aria-hidden="true"
                              className="absolute inset-1 border-2 border-[#FFAE42]/90 pointer-events-none"
                            />
                            <span
                              aria-hidden="true"
                              className="absolute bottom-0.5 right-1 font-pixel text-[8px] text-[#FFD48A]/90 leading-none pointer-events-none"
                            >
                              ▲
                            </span>
                          </>
                        )}
                        {isWalkableTile(tile) && piece && (
                          <div className="relative z-10 w-[84%] h-[84%] pointer-events-none">
                            <PixelPiece
                              type={piece.type as PieceType}
                              color={piece.color}
                            />
                          </div>
                        )}
                      </button>
                    );
                  }),
                )}
              </div>
            </div>
            <p className="text-[11px] text-[#9C95AD] mt-2 text-center">
              Haz clic o arrastra sobre el tablero para esculpir bloques especiales, muros o situar cualquier ficha.
            </p>
          </div>
        </section>

        {/* Right: Palette, Rules, Projects & Playtest Launch */}
        <aside className="w-full lg:w-[400px] xl:w-[430px] pixel-panel flex flex-col min-h-0 overflow-hidden shrink-0">
          {/* Tabs: Diseño | Reglas | Proyectos */}
          <div className="grid grid-cols-3 border-b-2 border-[#2D293D] bg-[#16141D] shrink-0">
            <button
              type="button"
              onClick={() => setSidebarTab('design')}
              className={`py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 ${
                sidebarTab === 'design'
                  ? 'bg-[#252233] text-[#E5A93B] border-b-2 border-[#E5A93B]'
                  : 'text-[#A8A0B8] hover:text-[#F2ECE1]'
              }`}
            >
              <Grid2x2 className="w-3.5 h-3.5" />
              <span>Tablero</span>
            </button>
            <button
              type="button"
              onClick={() => setSidebarTab('rules')}
              className={`py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 ${
                sidebarTab === 'rules'
                  ? 'bg-[#252233] text-[#E5A93B] border-b-2 border-[#E5A93B]'
                  : 'text-[#A8A0B8] hover:text-[#F2ECE1]'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Reglas</span>
            </button>
            <button
              type="button"
              onClick={() => setSidebarTab('projects')}
              className={`py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 ${
                sidebarTab === 'projects'
                  ? 'bg-[#252233] text-[#E5A93B] border-b-2 border-[#E5A93B]'
                  : 'text-[#A8A0B8] hover:text-[#F2ECE1]'
              }`}
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>Proyectos ({projects.length})</span>
            </button>
          </div>

          {/* Scrollable Tab Content */}
          <div className="flex-1 min-h-0 overflow-y-auto pixel-scroll p-3.5 space-y-4">
            {sidebarTab === 'design' ? (
              <>
                {/* Dimensions */}
                <div>
                  <span className="block text-xs font-semibold text-[#D6CFC2] mb-2">
                    Tamaño del tablero (4 a 12)
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="flex items-center justify-between bg-[#15141C] border border-[#2E2A3F] px-2.5 py-1.5">
                      <span className="text-xs text-[#BEB7CD]">Filas</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditStrokes((s) => s + 1);
                            setConfig((c) => resizeCustomConfig(c, c.rows - 1, c.cols));
                          }}
                          disabled={config.rows <= 4}
                          aria-label="Reducir filas"
                          className="p-1 bg-[#252232] disabled:opacity-40"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="font-mono-tabular text-xs font-bold w-4 text-center">
                          {config.rows}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setEditStrokes((s) => s + 1);
                            setConfig((c) => resizeCustomConfig(c, c.rows + 1, c.cols));
                          }}
                          disabled={config.rows >= 12}
                          aria-label="Aumentar filas"
                          className="p-1 bg-[#252232] disabled:opacity-40"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between bg-[#15141C] border border-[#2E2A3F] px-2.5 py-1.5">
                      <span className="text-xs text-[#BEB7CD]">Columnas</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditStrokes((s) => s + 1);
                            setConfig((c) => resizeCustomConfig(c, c.rows, c.cols - 1));
                          }}
                          disabled={config.cols <= 4}
                          aria-label="Reducir columnas"
                          className="p-1 bg-[#252232] disabled:opacity-40"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="font-mono-tabular text-xs font-bold w-4 text-center">
                          {config.cols}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setEditStrokes((s) => s + 1);
                            setConfig((c) => resizeCustomConfig(c, c.rows, c.cols + 1));
                          }}
                          disabled={config.cols >= 12}
                          aria-label="Aumentar columnas"
                          className="p-1 bg-[#252232] disabled:opacity-40"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Tile & Block Brushes */}
                <div>
                  <span className="block text-xs font-semibold text-[#D6CFC2] mb-2">
                    Bloques y casillas
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setBrush({ kind: 'tile', tile: 'empty' })}
                      className={`p-2 border-2 text-xs font-medium flex items-center gap-2 ${
                        brush.kind === 'tile' && brush.tile === 'empty'
                          ? 'bg-[#2C283E] border-[#E5A93B] text-[#FFF3D1]'
                          : 'bg-[#16141E] border-[#2E2A3F] text-[#B8B0C8]'
                      }`}
                    >
                      <Square className="w-3.5 h-3.5 text-[#E2D4B7] shrink-0" />
                      <span>Casilla normal</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setBrush({ kind: 'tile', tile: 'void' })}
                      className={`p-2 border-2 text-xs font-medium flex items-center gap-2 ${
                        brush.kind === 'tile' && brush.tile === 'void'
                          ? 'bg-[#2C283E] border-[#E5A93B] text-[#FFF3D1]'
                          : 'bg-[#16141E] border-[#2E2A3F] text-[#B8B0C8]'
                      }`}
                    >
                      <Eraser className="w-3.5 h-3.5 text-[#9C95AD] shrink-0" />
                      <span>Quitar casilla</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setBrush({ kind: 'tile', tile: 'wall' })}
                      className={`p-2 border-2 text-xs font-medium flex items-center gap-2 ${
                        brush.kind === 'tile' && brush.tile === 'wall'
                          ? 'bg-[#2C283E] border-[#E5A93B] text-[#FFF3D1]'
                          : 'bg-[#16141E] border-[#2E2A3F] text-[#B8B0C8]'
                      }`}
                    >
                      <Shield className="w-3.5 h-3.5 text-[#8A84A3] shrink-0" />
                      <span>Muro sólido</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setBrush({ kind: 'tile', tile: 'fragile' })}
                      title="Se rompe en vacío en cuanto la pieza sale de aquí"
                      className={`p-2 border-2 text-xs font-medium flex items-center gap-2 ${
                        brush.kind === 'tile' && brush.tile === 'fragile'
                          ? 'bg-[#2C283E] border-[#E5A93B] text-[#FFF3D1]'
                          : 'bg-[#16141E] border-[#2E2A3F] text-[#B8B0C8]'
                      }`}
                    >
                      <Square className="w-3.5 h-3.5 text-[#C5A482] shrink-0" />
                      <span>Suelo frágil</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setBrush({ kind: 'tile', tile: 'portal' })}
                      title="Teletransporta la pieza hacia el siguiente portal"
                      className={`p-2 border-2 text-xs font-medium flex items-center gap-2 ${
                        brush.kind === 'tile' && brush.tile === 'portal'
                          ? 'bg-[#2C283E] border-[#E5A93B] text-[#FFF3D1]'
                          : 'bg-[#16141E] border-[#2E2A3F] text-[#B8B0C8]'
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[#47D7FF] shrink-0" />
                      <span>Portal</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setBrush({ kind: 'tile', tile: 'boost' })}
                      title="Otorga +1 movimiento extra en el turno al pisarlo"
                      className={`p-2 border-2 text-xs font-medium flex items-center gap-2 ${
                        brush.kind === 'tile' && brush.tile === 'boost'
                          ? 'bg-[#2C283E] border-[#E5A93B] text-[#FFF3D1]'
                          : 'bg-[#16141E] border-[#2E2A3F] text-[#B8B0C8]'
                      }`}
                    >
                      <Zap className="w-3.5 h-3.5 text-[#5FD38D] shrink-0" />
                      <span>Casilla Turbo</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setBrush({ kind: 'tile', tile: 'goal' })}
                      title="Ganas al instante si tu Rey llega a esta casilla"
                      className={`p-2 border-2 text-xs font-medium flex items-center gap-2 ${
                        brush.kind === 'tile' && brush.tile === 'goal'
                          ? 'bg-[#2C283E] border-[#E5A93B] text-[#FFF3D1]'
                          : 'bg-[#16141E] border-[#2E2A3F] text-[#B8B0C8]'
                      }`}
                    >
                      <Crown className="w-3.5 h-3.5 text-[#E5A93B] shrink-0" />
                      <span>Meta Real</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setBrush({ kind: 'tile', tile: 'ice' })}
                      title="Desliza la pieza en la misma dirección hasta salir del hielo"
                      className={`p-2 border-2 text-xs font-medium flex items-center gap-2 ${
                        brush.kind === 'tile' && brush.tile === 'ice'
                          ? 'bg-[#2C283E] border-[#E5A93B] text-[#FFF3D1]'
                          : 'bg-[#16141E] border-[#2E2A3F] text-[#B8B0C8]'
                      }`}
                    >
                      <Snowflake className="w-3.5 h-3.5 text-[#8FD4EA] shrink-0" />
                      <span>Hielo</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setBrush({ kind: 'tile', tile: 'trap' })}
                      title="Destruye cualquier pieza que caiga encima (un solo uso)"
                      className={`p-2 border-2 text-xs font-medium flex items-center gap-2 ${
                        brush.kind === 'tile' && brush.tile === 'trap'
                          ? 'bg-[#2C283E] border-[#E5A93B] text-[#FFF3D1]'
                          : 'bg-[#16141E] border-[#2E2A3F] text-[#B8B0C8]'
                      }`}
                    >
                      <Skull className="w-3.5 h-3.5 text-[#FF8791] shrink-0" />
                      <span>Trampa</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setBrush({ kind: 'tile', tile: 'upgrade' })}
                      title="Convierte en Reina a la primera ficha aliada (no Rey) que la pise"
                      className={`p-2 border-2 text-xs font-medium flex items-center gap-2 ${
                        brush.kind === 'tile' && brush.tile === 'upgrade'
                          ? 'bg-[#2C283E] border-[#E5A93B] text-[#FFF3D1]'
                          : 'bg-[#16141E] border-[#2E2A3F] text-[#B8B0C8]'
                      }`}
                    >
                      <Flame className="w-3.5 h-3.5 text-[#FFAE42] shrink-0" />
                      <span>Forja Real</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setBrush({ kind: 'erase_piece' })}
                      className={`p-2 border-2 text-xs font-medium flex items-center gap-2 col-span-2 ${
                        brush.kind === 'erase_piece'
                          ? 'bg-[#2C283E] border-[#E5A93B] text-[#FFF3D1]'
                          : 'bg-[#16141E] border-[#2E2A3F] text-[#B8B0C8]'
                      }`}
                    >
                      <Eraser className="w-3.5 h-3.5 text-[#D94854] shrink-0" />
                      <span>Borrar ficha</span>
                    </button>
                  </div>
                </div>

                {/* White Pieces Palette */}
                <div>
                  <span className="block text-xs font-semibold text-[#D6CFC2] mb-1.5">
                    Fichas Blancas
                  </span>
                  <div className="grid grid-cols-6 gap-1.5">
                    {PIECE_LIST.map((item) => {
                      const active =
                        brush.kind === 'piece' &&
                        brush.color === 'w' &&
                        brush.piece === item.type;
                      return (
                        <button
                          key={`w-${item.type}`}
                          type="button"
                          title={`${item.label} Blanco`}
                          onClick={() =>
                            setBrush({ kind: 'piece', color: 'w', piece: item.type })
                          }
                          className={`p-1.5 border-2 aspect-square flex items-center justify-center ${
                            active
                              ? 'bg-[#2C283E] border-[#E5A93B]'
                              : 'bg-[#16141E] border-[#2E2A3F] hover:border-[#494362]'
                          }`}
                        >
                          <PixelPiece type={item.type} color="w" />
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Black Pieces Palette */}
                <div>
                  <span className="block text-xs font-semibold text-[#D6CFC2] mb-1.5">
                    Fichas Negras
                  </span>
                  <div className="grid grid-cols-6 gap-1.5">
                    {PIECE_LIST.map((item) => {
                      const active =
                        brush.kind === 'piece' &&
                        brush.color === 'b' &&
                        brush.piece === item.type;
                      return (
                        <button
                          key={`b-${item.type}`}
                          type="button"
                          title={`${item.label} Negro`}
                          onClick={() =>
                            setBrush({ kind: 'piece', color: 'b', piece: item.type })
                          }
                          className={`p-1.5 border-2 aspect-square flex items-center justify-center ${
                            active
                              ? 'bg-[#2C283E] border-[#E5A93B]'
                              : 'bg-[#16141E] border-[#2E2A3F] hover:border-[#494362]'
                          }`}
                        >
                          <PixelPiece type={item.type} color="b" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : sidebarTab === 'rules' ? (
              /* RULES TAB */
              <div className="space-y-4">
                <div>
                  <span className="block text-xs font-semibold text-[#D6CFC2] mb-1.5">
                    Condición de victoria
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'checkmate', label: 'Jaque Mate' },
                        { id: 'king_capture', label: 'Capturar Rey' },
                        { id: 'annihilation', label: 'Aniquilación' },
                      ] as { id: CustomWinCondition; label: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => updateRules('winCondition', opt.id)}
                        className={`py-2 px-1.5 border-2 text-[11px] font-semibold ${
                          config.rules.winCondition === opt.id
                            ? 'bg-[#2C283E] border-[#E5A93B] text-[#FFF3D1]'
                            : 'bg-[#16141E] border-[#2E2A3F] text-[#B8B0C8]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="block text-xs font-semibold text-[#D6CFC2] mb-1.5">
                      Turno inicial
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(['w', 'b'] as const).map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => updateRules('startingTurn', c)}
                          className={`py-1.5 px-2 border-2 text-xs font-medium ${
                            config.rules.startingTurn === c
                              ? 'bg-[#2C283E] border-[#E5A93B] text-[#FFF3D1]'
                              : 'bg-[#16141E] border-[#2E2A3F] text-[#B8B0C8]'
                          }`}
                        >
                          {c === 'w' ? 'Blancas' : 'Negras'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="block text-xs font-semibold text-[#D6CFC2] mb-1.5">
                      Movimiento peón
                    </span>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          { id: 'normal', label: 'Clásico' },
                          { id: 'omni_one', label: '4 Lados' },
                        ] as { id: CustomPawnRule; label: string }[]
                      ).map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => updateRules('pawnRule', p.id)}
                          className={`py-1.5 px-2 border-2 text-xs font-medium ${
                            config.rules.pawnRule === p.id
                              ? 'bg-[#2C283E] border-[#E5A93B] text-[#FFF3D1]'
                              : 'bg-[#16141E] border-[#2E2A3F] text-[#B8B0C8]'
                          }`}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Custom Piece Movement Ranges */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#D6CFC2]">
                      Casillas máximas por pieza
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateRules('pieceRanges', { ...DEFAULT_PIECE_RANGES })
                      }
                      className="text-[11px] text-[#E5A93B] hover:underline"
                    >
                      Restablecer
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {PIECE_RANGE_META.map((item) => {
                      const val = config.rules.pieceRanges?.[item.type] ?? item.min;
                      return (
                        <div
                          key={item.type}
                          className="bg-[#15141C] border border-[#2E2A3F] px-2.5 py-1.5 flex items-center justify-between gap-1.5"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="w-4 h-4 shrink-0">
                              <PixelPiece type={item.type} color="w" />
                            </span>
                            <div className="min-w-0">
                              <p className="text-[11px] font-semibold text-[#F2ECE1] leading-none">
                                {item.label}
                              </p>
                              <p className="text-[10px] text-[#8E87A0] truncate mt-0.5">
                                {item.hint}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => updatePieceRange(item.type, val - 1)}
                              disabled={val <= item.min}
                              aria-label={`Reducir alcance de ${item.label}`}
                              className="p-1 bg-[#252232] disabled:opacity-35"
                            >
                              <Minus className="w-2.5 h-2.5" />
                            </button>
                            <span className="font-mono-tabular text-xs font-bold w-5 text-center text-[#FFF3D1]">
                              {val}
                            </span>
                            <button
                              type="button"
                              onClick={() => updatePieceRange(item.type, val + 1)}
                              disabled={val >= item.max}
                              aria-label={`Aumentar alcance de ${item.label}`}
                              className="p-1 bg-[#252232] disabled:opacity-35"
                            >
                              <Plus className="w-2.5 h-2.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Rule toggles */}
                <div className="space-y-2">
                  {(
                    [
                      {
                        key: 'doubleTurn',
                        title: 'Doble turno',
                        desc: 'Cada jugador hace 2 movimientos seguidos por turno.',
                      },
                      {
                        key: 'captureStreak',
                        title: 'Racha al capturar',
                        desc: 'Cada vez que capturas una pieza ganas +1 movimiento extra.',
                      },
                      {
                        key: 'pieceMutate',
                        title: 'Ruleta de piezas',
                        desc: 'Al mover una pieza (no Rey), rota al siguiente tipo.',
                      },
                      {
                        key: 'breakWalls',
                        title: 'Demolición de muros',
                        desc: 'Torres y Reinas pueden destruir muros al chocar contra ellos.',
                      },
                      {
                        key: 'spawnClone',
                        title: 'Clonación al capturar',
                        desc: 'Al capturar una pieza, aparece un peón aliado en tu origen.',
                      },
                      {
                        key: 'vampireCapture',
                        title: 'Capturas vampiro',
                        desc: 'Al capturar una pieza (no Rey), tu ficha adopta su forma.',
                      },
                      {
                        key: 'wrapHorizontal',
                        title: 'Bordes conectados',
                        desc: 'El borde izquierdo y derecho están conectados en bucle.',
                      },
                      {
                        key: 'explosionOnCapture',
                        title: 'Captura atómica',
                        desc: 'Al capturar, explotan las piezas en 3×3 (salvo peones).',
                      },
                      {
                        key: 'friendlyFire',
                        title: 'Fuego amigo',
                        desc: 'Permite capturar tus propias piezas.',
                      },
                      {
                        key: 'knightJumpWalls',
                        title: 'Caballos saltan muros',
                        desc: 'Los caballos pueden cruzar sobre muros.',
                      },
                      {
                        key: 'allowCastling',
                        title: 'Permitir enroque',
                        desc: 'Rey y torre sin mover pueden enrocar en línea despejada.',
                      },
                    ] as const
                  ).map((rule) => {
                    const active = config.rules[rule.key];
                    return (
                      <button
                        key={rule.key}
                        type="button"
                        onClick={() => updateRules(rule.key, !active)}
                        className={`w-full p-2.5 border-2 text-left flex items-center justify-between gap-3 transition-colors ${
                          active
                            ? 'bg-[#252233] border-[#E5A93B]'
                            : 'bg-[#16141E] border-[#2C283C] hover:border-[#413B58]'
                        }`}
                      >
                        <div>
                          <p className="text-xs font-semibold text-[#F2ECE1]">
                            {rule.title}
                          </p>
                          <p className="text-[11px] text-[#9E97B0] mt-0.5">
                            {rule.desc}
                          </p>
                        </div>
                        <span
                          className={`px-2 py-0.5 text-[11px] font-bold shrink-0 ${
                            active
                              ? 'bg-[#E5A93B] text-[#14131A]'
                              : 'bg-[#262334] text-[#9C95AD]'
                          }`}
                        >
                          {active ? 'SÍ' : 'NO'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              /* SAVED PROJECTS TAB */
              <div className="space-y-3.5">
                <div className="p-3 bg-[#15141C] border-2 border-[#2D293E] space-y-2.5">
                  <label
                    htmlFor="editor-project-name"
                    className="block text-xs font-semibold text-[#D6CFC2]"
                  >
                    Nombre del proyecto
                  </label>
                  <input
                    id="editor-project-name"
                    type="text"
                    maxLength={32}
                    value={projectNameInput}
                    onChange={(e) => setProjectNameInput(e.target.value)}
                    placeholder="Ej. Fortaleza de Portales"
                    className="w-full bg-[#111017] border-2 border-[#343047] focus:border-[#E5A93B] focus:outline-none px-2.5 py-1.5 text-xs text-[#F2ECE1] placeholder-[#686178]"
                  />

                  <div className="grid grid-cols-2 gap-2">
                    {activeProjectId && projects.some((p) => p.id === activeProjectId) ? (
                      <>
                        <button
                          type="button"
                          onClick={() => handleSaveProject(false)}
                          className="pixel-btn bg-[#E5A93B] text-[#14131A] py-1.5 px-2.5 text-xs font-bold flex items-center justify-center gap-1.5"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>Actualizar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveProject(true)}
                          className="pixel-btn bg-[#2C283E] text-[#F2ECE1] py-1.5 px-2.5 text-xs font-semibold flex items-center justify-center gap-1.5"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Guardar nuevo</span>
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleSaveProject(true)}
                        className="col-span-2 pixel-btn bg-[#E5A93B] text-[#14131A] py-2 px-3 text-xs font-bold flex items-center justify-center gap-1.5"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>Guardar proyecto actual</span>
                      </button>
                    )}
                  </div>

                  {projectStatusMsg && (
                    <p className="text-[11px] text-[#5FD38D] font-medium">
                      {projectStatusMsg}
                    </p>
                  )}
                </div>

                <div>
                  <span className="block text-xs font-semibold text-[#D6CFC2] mb-2">
                    Proyectos guardados ({projects.length})
                  </span>
                  {projects.length === 0 ? (
                    <div className="p-4 bg-[#15141C] border border-[#2A2639] text-center text-xs text-[#8D869E]">
                      Aún no tienes proyectos guardados. Ponle un nombre arriba y guarda tu mapa para retomarlo cuando quieras.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {projects.map((proj) => {
                        const wC = countPieces(proj.config, 'w').total;
                        const bC = countPieces(proj.config, 'b').total;
                        const isActive = proj.id === activeProjectId;
                        return (
                          <div
                            key={proj.id}
                            className={`p-2.5 border-2 space-y-2 ${
                              isActive
                                ? 'bg-[#252233] border-[#E5A93B]'
                                : 'bg-[#16141E] border-[#2C283C]'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-[#FFF3D1] truncate">
                                  {proj.name}
                                </p>
                                <p className="text-[10px] text-[#9E97B0] font-mono-tabular mt-0.5">
                                  {proj.config.rows}×{proj.config.cols} · {wC}B / {bC}N ·{' '}
                                  {formatProjectDate(proj.updatedAt)}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleLoadProject(proj)}
                                className="flex-1 pixel-btn bg-[#2E2A40] text-[#FFF3D1] py-1 px-2 text-[11px] font-semibold"
                              >
                                Cargar
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDuplicateProject(proj)}
                                title="Duplicar proyecto"
                                aria-label={`Duplicar ${proj.name}`}
                                className="p-1.5 bg-[#232030] hover:bg-[#312D42] border border-[#38334B] text-[#DCD5C9]"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteProject(proj.id)}
                                title="Eliminar proyecto"
                                aria-label={`Eliminar ${proj.name}`}
                                className="p-1.5 bg-[#232030] hover:bg-[#3B2128] border border-[#38334B] text-[#FFD6D9]"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Launch / Test Footer inside Editor */}
          <div className="p-3 border-t-2 border-[#2D293D] bg-[#16141D] space-y-2 shrink-0">
            {validationError && (
              <div
                role="alert"
                className="px-2.5 py-1.5 bg-[#3A1C22] border border-[#D94854] text-[11px] text-[#FFD6D9]"
              >
                {validationError}
              </div>
            )}

            <div className="flex items-center justify-between gap-2 text-[11px] text-[#A8A0B8]">
              <span>Dificultad IA de prueba:</span>
              <div className="flex items-center gap-1">
                {(['easy', 'medium', 'hard'] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setAiDifficulty(d)}
                    className={`px-2 py-0.5 border text-[11px] ${
                      aiDifficulty === d
                        ? 'bg-[#E5A93B] border-[#E5A93B] text-[#14131A] font-bold'
                        : 'bg-[#1F1C2A] border-[#343047] text-[#BEB7CD]'
                    }`}
                  >
                    {d === 'easy' ? 'Fácil' : d === 'hard' ? 'Difícil' : 'Medio'}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => startTestPlay('play_ai')}
                className="pixel-btn bg-[#E5A93B] text-[#14131A] py-2 px-2.5 text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <Bot className="w-3.5 h-3.5" />
                <span>Probar vs IA</span>
              </button>
              <button
                type="button"
                onClick={() => startTestPlay('play_local')}
                className="pixel-btn bg-[#2C283E] text-[#F2ECE1] py-2 px-2.5 text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <Users className="w-3.5 h-3.5 text-[#3FA86B]" />
                <span>2P Local</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setOnlineIsPublic(true)}
                className={`py-1 px-2 border text-[11px] font-medium flex items-center justify-center gap-1 transition-colors ${
                  onlineIsPublic
                    ? 'bg-[#2C283E] border-[#E5A93B] text-[#FFF3D1]'
                    : 'bg-[#16141E] border-[#2E2A3F] text-[#A8A0B8]'
                }`}
              >
                <Globe className="w-3 h-3 text-[#3FA86B]" />
                <span>Sala Pública</span>
              </button>
              <button
                type="button"
                onClick={() => setOnlineIsPublic(false)}
                className={`py-1 px-2 border text-[11px] font-medium flex items-center justify-center gap-1 transition-colors ${
                  !onlineIsPublic
                    ? 'bg-[#2C283E] border-[#E5A93B] text-[#FFF3D1]'
                    : 'bg-[#16141E] border-[#2E2A3F] text-[#A8A0B8]'
                }`}
              >
                <Lock className="w-3 h-3 text-[#E5A93B]" />
                <span>Solo Código</span>
              </button>
            </div>

            <button
              type="button"
              disabled={!isConnected}
              onClick={handleCreateOnlineCustom}
              className="pixel-btn w-full bg-[#3FA86B] text-[#0E1712] py-2 px-3 text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Crear Sala Online con este Tablero</span>
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
};
