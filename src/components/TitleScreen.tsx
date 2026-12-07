import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Bot,
  Globe,
  GraduationCap,
  HelpCircle,
  KeyRound,
  Lock,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Swords,
  Trophy,
  User,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { ChaosVariant } from '../shared/customChess';
import type {
  AiDifficulty,
  ColorPreference,
  GameMode,
  PublicRoomSummary,
  QuickMatchMode,
  TimeControlMinutes,
} from '../shared/types';
import { pixelSfx } from '../audio/pixelSfx';
import { MittensChallengeModal } from './MittensChallengeModal';
import { PixelCrownEmblem, PixelMittensPeek, PixelPiece } from './PixelPieces';
import { PWAInstallButton } from './PWAInstallButton';
import { SecretChaosModal } from './SecretChaosModal';
import { SecretSealModal } from './SecretSealModal';

interface TitleScreenProps {
  initialRoomCode?: string;
  initialName: string;
  isConnected: boolean;
  isConnecting: boolean;
  errorMessage: string | null;
  muted: boolean;
  unlockedCount: number;
  totalAchievements: number;
  secretModeUnlocked: boolean;
  mittensUnlocked: boolean;
  publicRooms: PublicRoomSummary[];
  onToggleMute: () => void;
  onOpenAchievements: () => void;
  onCrownSecretClick: () => void;
  onTitleSecretClick: () => void;
  onSealSolved: () => void;
  onMittensFound: () => void;
  onChallengeMittens: (
    playerName: string,
    preferredColor: ColorPreference,
    timeControlMinutes: TimeControlMinutes,
  ) => void;
  onCreateRoom: (
    playerName: string,
    mode: GameMode,
    aiDifficulty: AiDifficulty,
    preferredColor: ColorPreference,
    timeControlMinutes: TimeControlMinutes,
    isPublic: boolean,
  ) => void;
  onQuickMatch: (
    playerName: string,
    mode: QuickMatchMode,
    preferredColor: ColorPreference,
    timeControlMinutes: TimeControlMinutes,
  ) => void;
  onLaunchChaosMode: (
    playerName: string,
    variant: ChaosVariant,
    playMode: 'solo' | 'online',
    aiDifficulty: AiDifficulty,
    preferredColor: ColorPreference,
    timeControlMinutes: TimeControlMinutes,
    isPublic: boolean,
  ) => void;
  onRefreshPublicRooms: () => void;
  onJoinRoom: (roomCode: string, playerName: string) => void;
  onOpenEditor: (playerName: string) => void;
}

const TIME_OPTIONS: { value: TimeControlMinutes; label: string }[] = [
  { value: 5, label: '5 min' },
  { value: 10, label: '10 min' },
  { value: 15, label: '15 min' },
  { value: 0, label: 'Sin reloj' },
];

const AI_DIFFICULTIES: { value: AiDifficulty; label: string }[] = [
  { value: 'easy', label: 'Fácil' },
  { value: 'medium', label: 'Medio' },
  { value: 'hard', label: 'Difícil' },
];

const QUICK_MODE_OPTIONS: { value: QuickMatchMode; label: string }[] = [
  { value: 'versus', label: '1 vs 1' },
  { value: 'coop', label: 'Coop vs IA' },
  { value: 'any', label: 'Cualquiera' },
];

function getPublicRoomModeLabel(item: PublicRoomSummary): string {
  if (item.mode === 'coop') {
    const diff =
      item.aiDifficulty === 'easy'
        ? 'Fácil'
        : item.aiDifficulty === 'hard'
          ? 'Difícil'
          : 'Medio';
    return `Coop vs IA (${diff})`;
  }
  if (item.mode === 'editor') {
    if (item.isChaosMode) {
      return 'Caos Pixel (Secreto)';
    }
    return item.customSizeLabel
      ? `Editor ${item.customSizeLabel}`
      : 'Tablero Editor';
  }
  return '1 vs 1';
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  initialRoomCode = '',
  initialName,
  isConnected,
  isConnecting,
  errorMessage,
  muted,
  unlockedCount,
  totalAchievements,
  secretModeUnlocked,
  mittensUnlocked,
  publicRooms,
  onToggleMute,
  onOpenAchievements,
  onCrownSecretClick,
  onTitleSecretClick,
  onSealSolved,
  onMittensFound,
  onChallengeMittens,
  onCreateRoom,
  onQuickMatch,
  onLaunchChaosMode,
  onRefreshPublicRooms,
  onJoinRoom,
  onOpenEditor,
}) => {
  const [actionTab, setActionTab] = useState<'create' | 'join' | 'public'>(
    initialRoomCode ? 'join' : 'create',
  );
  const [playerName, setPlayerName] = useState(initialName);
  const [roomCode, setRoomCode] = useState(initialRoomCode.toUpperCase());
  const [gameMode, setGameMode] = useState<GameMode>('solo');
  const [aiDifficulty, setAiDifficulty] = useState<AiDifficulty>('medium');
  const [preferredColor, setPreferredColor] = useState<ColorPreference>('w');
  const [timeControl, setTimeControl] = useState<TimeControlMinutes>(10);
  const [isPublicRoom, setIsPublicRoom] = useState(true);
  const [quickMode, setQuickMode] = useState<QuickMatchMode>('versus');
  const [chaosMenuOpen, setChaosMenuOpen] = useState(false);
  const [sealModalOpen, setSealModalOpen] = useState(false);
  const [mittensModalOpen, setMittensModalOpen] = useState(false);
  const [bgError, setBgError] = useState(false);
  const [crownTaps, setCrownTaps] = useState(0);
  const [titleTaps, setTitleTaps] = useState(0);
  const [hardTaps, setHardTaps] = useState(0);
  const [catPeekTaps, setCatPeekTaps] = useState(0);
  const [catWhisper, setCatWhisper] = useState<string | null>(null);

  const openMittensChallenge = () => {
    pixelSfx.playMeow();
    onMittensFound();
    setCatWhisper(null);
    setMittensModalOpen(true);
  };

  useEffect(() => {
    if (initialRoomCode) {
      setActionTab('join');
      setRoomCode(initialRoomCode.toUpperCase());
    }
  }, [initialRoomCode]);

  useEffect(() => {
    if (!secretModeUnlocked) {
      setChaosMenuOpen(false);
    }
  }, [secretModeUnlocked]);

  useEffect(() => {
    if (actionTab === 'public' && isConnected) {
      onRefreshPublicRooms();
    }
  }, [actionTab, isConnected]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const safeName = playerName.trim() || 'Jugador';
    if (actionTab === 'create') {
      if (gameMode === 'editor') {
        onOpenEditor(safeName);
        return;
      }
      onCreateRoom(
        safeName,
        gameMode,
        aiDifficulty,
        preferredColor,
        timeControl,
        isPublicRoom,
      );
    } else if (actionTab === 'public') {
      onQuickMatch(safeName, quickMode, 'random', timeControl);
    } else {
      const cleanCode = roomCode.trim().toUpperCase();
      if (cleanCode.length >= 4) {
        onJoinRoom(cleanCode, safeName);
      }
    }
  };

  return (
    <div className="relative min-h-dvh w-full overflow-hidden bg-[#121118] flex flex-col justify-between">
      {/* Pixel-art key-art backdrop */}
      {!bgError ? (
        <img
          src="/src/assets/images/pixel_chess_hall_1795883032415.jpg"
          alt="Salón medieval de ajedrez en estilo pixel art"
          referrerPolicy="no-referrer"
          onError={() => setBgError(true)}
          className="absolute inset-0 w-full h-full object-cover object-right pixelated select-none pointer-events-none"
        />
      ) : (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[radial-gradient(circle_at_78%_55%,rgba(229,169,59,0.16),transparent_55%),linear-gradient(135deg,#121118_0%,#1D1B28_100%)]"
        />
      )}

      {/* Contrast scrim keeping left negative space deep & legible */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-r from-[#111017]/95 via-[#111017]/84 to-[#111017]/35"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-[#111017]/90 via-transparent to-[#111017]/60"
      />

      {/* Top-right secret square, install, achievements & audio controls */}
      <div className="relative z-10 flex flex-wrap items-center justify-end gap-2 px-6 pt-4">
        <PWAInstallButton />

        <button
          type="button"
          onClick={() => {
            if (secretModeUnlocked) {
              setChaosMenuOpen((prev) => !prev);
            } else {
              setSealModalOpen(true);
            }
          }}
          title={
            secretModeUnlocked
              ? 'Modo Secreto: Ajedrez Caos Pixel'
              : 'Sello Secreto (clic para descifrar)'
          }
          aria-label={
            secretModeUnlocked
              ? 'Abrir Modo Secreto Ajedrez Caos Pixel'
              : 'Abrir Sello Secreto'
          }
          className={`pixel-btn w-10 h-10 flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
            secretModeUnlocked
              ? chaosMenuOpen
                ? 'bg-[#9B5DE5] border-[#FFF3D1] text-[#FFF8FF]'
                : 'bg-[#2B1F3E]/95 border-[#9B5DE5] text-[#D6B4FF] hover:bg-[#3A2954]'
              : 'bg-[#232030]/90 text-[#9C95AD] hover:text-[#E5A93B]'
          }`}
        >
          {secretModeUnlocked ? (
            <Sparkles className="w-4 h-4" />
          ) : (
            <HelpCircle className="w-4 h-4" />
          )}
        </button>

        <button
          type="button"
          onClick={onOpenAchievements}
          className="pixel-btn h-10 bg-[#232030]/90 text-[#FFF3D1] px-3 flex items-center gap-2 text-xs font-medium"
        >
          <Trophy className="w-4 h-4 text-[#E5A93B]" />
          <span className="whitespace-nowrap">
            Logros ({unlockedCount}/{totalAchievements})
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Activar sonido' : 'Silenciar sonido'}
          className="pixel-btn h-10 bg-[#232030]/90 text-[#E6DFD3] px-3 flex items-center gap-2 text-xs font-medium"
        >
          {muted ? (
            <VolumeX className="w-4 h-4 text-[#A39CB3]" />
          ) : (
            <Volume2 className="w-4 h-4 text-[#E5A93B]" />
          )}
          <span className="whitespace-nowrap">{muted ? 'Silencio' : 'Sonido 8-bit'}</span>
        </button>
      </div>

      {/* Main Title & Lobby Lockup */}
      <main className="relative z-10 flex-1 flex items-center px-5 sm:px-10 lg:px-16 py-4">
        <div className="w-full max-w-[500px]">
          {/* Brand Title Lockup */}
          <div className="mb-5">
            <div className="flex items-center gap-3 mb-2.5">
              <button
                type="button"
                onClick={() => {
                  const next = crownTaps + 1;
                  setCrownTaps(next);
                  if (next >= 5) {
                    onCrownSecretClick();
                    setCrownTaps(0);
                  }
                }}
                aria-label="Emblema de Ajedrez Pixel"
                className="w-11 h-11 bg-[#242031] border-2 border-[#E5A93B] p-1.5 shadow-[0_4px_0_0_#0C0B10] shrink-0 active:translate-y-0.5 transition-transform cursor-pointer"
              >
                <PixelCrownEmblem className="w-full h-full" />
              </button>
              <h1
                onClick={() => {
                  const next = titleTaps + 1;
                  setTitleTaps(next);
                  if (next >= 7) {
                    onTitleSecretClick();
                    setTitleTaps(0);
                  }
                }}
                className="font-pixel text-3xl sm:text-4xl tracking-tight text-[#F6EFE2] leading-none text-balance select-none cursor-pointer"
              >
                AJEDREZ PIXEL
              </h1>
            </div>
            <p className="text-sm sm:text-[15px] text-[#C8C1D6] leading-relaxed max-w-md">
              Juega contra la IA, busca rival público al instante o crea una sala con código para invitar a tus amigos.
            </p>
          </div>

          {/* Interactive Lobby Surface */}
          <form onSubmit={handleSubmit} className="pixel-panel p-5 space-y-4">
            {/* Segmented Create / Code / Public Switcher */}
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#14131B] border border-[#2C283C]">
              <button
                type="button"
                onClick={() => setActionTab('create')}
                className={`py-2 px-1.5 text-xs font-semibold flex items-center justify-center gap-1 transition-colors whitespace-nowrap ${
                  actionTab === 'create'
                    ? 'bg-[#E5A93B] text-[#14131A]'
                    : 'text-[#B5AEC4] hover:text-[#F2ECE1]'
                }`}
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span>Crear</span>
              </button>
              <button
                type="button"
                onClick={() => setActionTab('join')}
                className={`py-2 px-1.5 text-xs font-semibold flex items-center justify-center gap-1 transition-colors whitespace-nowrap ${
                  actionTab === 'join'
                    ? 'bg-[#E5A93B] text-[#14131A]'
                    : 'text-[#B5AEC4] hover:text-[#F2ECE1]'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5 shrink-0" />
                <span>Código</span>
              </button>
              <button
                type="button"
                onClick={() => setActionTab('public')}
                className={`py-2 px-1.5 text-xs font-semibold flex items-center justify-center gap-1 transition-colors whitespace-nowrap ${
                  actionTab === 'public'
                    ? 'bg-[#E5A93B] text-[#14131A]'
                    : 'text-[#B5AEC4] hover:text-[#F2ECE1]'
                }`}
              >
                <Globe className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Público{publicRooms.length > 0 ? ` (${publicRooms.length})` : ''}
                </span>
              </button>
            </div>

            {/* Player Name */}
            <div>
              <label
                htmlFor="player-name-input"
                className="block text-xs font-semibold text-[#D6CFC2] mb-1.5"
              >
                Tu nombre
              </label>
              <input
                id="player-name-input"
                type="text"
                maxLength={18}
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                placeholder="Ej. Caballero99"
                className="w-full bg-[#14131B] border-2 border-[#343047] focus:border-[#E5A93B] focus:outline-none px-3 py-2 text-sm text-[#F2ECE1] placeholder-[#716A82]"
              />
            </div>

            {actionTab === 'create' ? (
              <div className="space-y-3.5">
                {/* Game Mode Selection */}
                <div>
                  <span className="block text-xs font-semibold text-[#D6CFC2] mb-1.5">
                    Modo de juego
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setGameMode('solo')}
                      className={`p-2 border-2 text-left transition-colors ${
                        gameMode === 'solo'
                          ? 'bg-[#2C283E] border-[#E5A93B] text-[#FFF3D1]'
                          : 'bg-[#16141E] border-[#2E2A3F] text-[#B0A8C0] hover:border-[#494362]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-semibold">
                        <User className="w-3.5 h-3.5 text-[#E5A93B] shrink-0" />
                        <span>1 Jugador</span>
                      </div>
                      <p className="text-[11px] text-[#9E97B0] mt-0.5 leading-tight">
                        Solo contra la IA Pixel.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setGameMode('versus')}
                      className={`p-2 border-2 text-left transition-colors ${
                        gameMode === 'versus'
                          ? 'bg-[#2C283E] border-[#E5A93B] text-[#FFF3D1]'
                          : 'bg-[#16141E] border-[#2E2A3F] text-[#B0A8C0] hover:border-[#494362]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-semibold">
                        <Swords className="w-3.5 h-3.5 text-[#E5A93B] shrink-0" />
                        <span>1 vs 1</span>
                      </div>
                      <p className="text-[11px] text-[#9E97B0] mt-0.5 leading-tight">
                        Duelo online con código o público.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setGameMode('coop')}
                      className={`p-2 border-2 text-left transition-colors ${
                        gameMode === 'coop'
                          ? 'bg-[#2C283E] border-[#E5A93B] text-[#FFF3D1]'
                          : 'bg-[#16141E] border-[#2E2A3F] text-[#B0A8C0] hover:border-[#494362]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-semibold">
                        <Users className="w-3.5 h-3.5 text-[#3FA86B] shrink-0" />
                        <span>Coop vs IA</span>
                      </div>
                      <p className="text-[11px] text-[#9E97B0] mt-0.5 leading-tight">
                        2 amigos por turnos vs IA.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setGameMode('editor')}
                      className={`p-2 border-2 text-left transition-colors ${
                        gameMode === 'editor'
                          ? 'bg-[#2C283E] border-[#E5A93B] text-[#FFF3D1]'
                          : 'bg-[#16141E] border-[#2E2A3F] text-[#B0A8C0] hover:border-[#494362]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-semibold">
                        <Pencil className="w-3.5 h-3.5 text-[#3FA86B] shrink-0" />
                        <span>Modo Editor</span>
                      </div>
                      <p className="text-[11px] text-[#9E97B0] mt-0.5 leading-tight">
                        Crea tableros y reglas.
                      </p>
                    </button>
                  </div>

                  {/* Training Mode with Coach Pixel */}
                  <button
                    type="button"
                    onClick={() => {
                      setGameMode('training');
                      setTimeControl(0);
                    }}
                    className={`mt-2 w-full p-2.5 border-2 text-left transition-colors ${
                      gameMode === 'training'
                        ? 'bg-[#1B2A32] border-[#54F0FF] text-[#E6FCFF]'
                        : 'bg-[#16141E] border-[#2E2A3F] text-[#B0A8C0] hover:border-[#3D5B66]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-semibold">
                        <GraduationCap className="w-4 h-4 text-[#54F0FF] shrink-0" />
                        <span>Modo Entrenamiento · Coach Pixel</span>
                      </div>
                      <span className="text-[10px] font-mono-tabular px-1.5 py-0.5 bg-[#111B21] border border-[#2F5B66] text-[#7BE8F5]">
                        IA Interactiva
                      </span>
                    </div>
                    <p className="text-[11px] text-[#9EB5BE] mt-1 leading-tight">
                      Retrocede jugadas, pide pistas y corrige tus errores en tiempo real con el entrenador IA.
                    </p>
                  </button>
                </div>

                {gameMode === 'editor' ? (
                  <div className="p-3 bg-[#15141C] border border-[#2D293E] text-xs text-[#C8C1D6] leading-relaxed">
                    Diseña formas libres (de 4×4 a 12×12), coloca bloques especiales y piezas, personaliza las reglas y juégalo contra la IA o en sala pública/privada.
                  </div>
                ) : (
                  <>
                    {/* AI Difficulty (shown in Coop, Solo & Training modes) */}
                    {(gameMode === 'coop' || gameMode === 'solo' || gameMode === 'training') && (
                      <div>
                        <span className="flex items-center gap-1.5 text-xs font-semibold text-[#D6CFC2] mb-1.5">
                          <Bot className="w-3.5 h-3.5 text-[#E5A93B]" />
                          <span>Dificultad de la IA</span>
                        </span>
                        <div className="grid grid-cols-3 gap-2">
                          {AI_DIFFICULTIES.map((diff) => (
                            <button
                              key={diff.value}
                              type="button"
                              onClick={() => {
                                setAiDifficulty(diff.value);
                                if (diff.value === 'hard') {
                                  const next = hardTaps + 1;
                                  if (next >= 5) {
                                    setHardTaps(0);
                                    openMittensChallenge();
                                  } else {
                                    setHardTaps(next);
                                  }
                                } else {
                                  setHardTaps(0);
                                }
                              }}
                              className={`py-1.5 px-2.5 border-2 text-xs font-medium transition-colors whitespace-nowrap ${
                                aiDifficulty === diff.value
                                  ? 'bg-[#2C283E] border-[#E5A93B] text-[#FFF3D1]'
                                  : 'bg-[#16141E] border-[#2E2A3F] text-[#B0A8C0] hover:border-[#494362]'
                              }`}
                            >
                              {diff.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Room visibility for online modes */}
                    {(gameMode === 'versus' || gameMode === 'coop') && (
                      <div>
                        <span className="block text-xs font-semibold text-[#D6CFC2] mb-1.5">
                          Visibilidad de la sala
                        </span>
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setIsPublicRoom(true)}
                            className={`py-1.5 px-2.5 border-2 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                              isPublicRoom
                                ? 'bg-[#2C283E] border-[#E5A93B] text-[#FFF3D1]'
                                : 'bg-[#16141E] border-[#2E2A3F] text-[#B0A8C0] hover:border-[#494362]'
                            }`}
                          >
                            <Globe className="w-3.5 h-3.5 text-[#3FA86B] shrink-0" />
                            <span>Pública + Código</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setIsPublicRoom(false)}
                            className={`py-1.5 px-2.5 border-2 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                              !isPublicRoom
                                ? 'bg-[#2C283E] border-[#E5A93B] text-[#FFF3D1]'
                                : 'bg-[#16141E] border-[#2E2A3F] text-[#B0A8C0] hover:border-[#494362]'
                            }`}
                          >
                            <Lock className="w-3.5 h-3.5 text-[#E5A93B] shrink-0" />
                            <span>Privada (código)</span>
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Piece Color Selection */}
                    <div>
                      <span className="block text-xs font-semibold text-[#D6CFC2] mb-1.5">
                        {gameMode === 'coop' ? 'Color de vuestro equipo' : 'Color de tus piezas'}
                      </span>
                      <div className="grid grid-cols-3 gap-2">
                        {[
                          { id: 'w' as const, label: 'Blancas', pieceColor: 'w' as const },
                          { id: 'b' as const, label: 'Negras', pieceColor: 'b' as const },
                          { id: 'random' as const, label: 'Aleatorio', pieceColor: null },
                        ].map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setPreferredColor(opt.id)}
                            className={`py-2 px-2.5 border-2 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                              preferredColor === opt.id
                                ? 'bg-[#2C283E] border-[#E5A93B] text-[#FFF3D1]'
                                : 'bg-[#16141E] border-[#2E2A3F] text-[#B0A8C0] hover:border-[#494362]'
                            }`}
                          >
                            {opt.pieceColor && (
                              <span className="w-4 h-4 inline-block shrink-0">
                                <PixelPiece type="k" color={opt.pieceColor} />
                              </span>
                            )}
                            <span>{opt.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Time Control */}
                    <div>
                      <span className="block text-xs font-semibold text-[#D6CFC2] mb-1.5">
                        {gameMode === 'coop' ? 'Reloj del equipo' : 'Ritmo de reloj'}
                      </span>
                      <div className="grid grid-cols-4 gap-1.5">
                        {TIME_OPTIONS.map((t) => (
                          <button
                            key={t.value}
                            type="button"
                            onClick={() => setTimeControl(t.value)}
                            className={`py-1.5 px-2 border-2 text-xs font-mono-tabular font-semibold transition-colors whitespace-nowrap ${
                              timeControl === t.value
                                ? 'bg-[#2C283E] border-[#E5A93B] text-[#FFF3D1]'
                                : 'bg-[#16141E] border-[#2E2A3F] text-[#B0A8C0] hover:border-[#494362]'
                            }`}
                          >
                            {t.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </div>
            ) : actionTab === 'public' ? (
              <div className="space-y-3.5">
                {/* Quick Match Preferences */}
                <div className="space-y-2.5">
                  <div>
                    <span className="block text-xs font-semibold text-[#D6CFC2] mb-1.5">
                      Partida rápida con jugador al azar
                    </span>
                    <div className="grid grid-cols-3 gap-2">
                      {QUICK_MODE_OPTIONS.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setQuickMode(opt.value)}
                          className={`py-1.5 px-2 border-2 text-xs font-medium transition-colors whitespace-nowrap ${
                            quickMode === opt.value
                              ? 'bg-[#2C283E] border-[#E5A93B] text-[#FFF3D1]'
                              : 'bg-[#16141E] border-[#2E2A3F] text-[#B0A8C0] hover:border-[#494362]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="block text-xs font-semibold text-[#D6CFC2] mb-1.5">
                      Ritmo preferido
                    </span>
                    <div className="grid grid-cols-4 gap-1.5">
                      {TIME_OPTIONS.map((t) => (
                        <button
                          key={t.value}
                          type="button"
                          onClick={() => setTimeControl(t.value)}
                          className={`py-1.5 px-2 border-2 text-xs font-mono-tabular font-semibold transition-colors whitespace-nowrap ${
                            timeControl === t.value
                              ? 'bg-[#2C283E] border-[#E5A93B] text-[#FFF3D1]'
                              : 'bg-[#16141E] border-[#2E2A3F] text-[#B0A8C0] hover:border-[#494362]'
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Live Public Rooms Directory */}
                <div className="border-t border-[#2C283C] pt-3">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-[#D6CFC2]">
                      Salas públicas abiertas ({publicRooms.length})
                    </span>
                    <button
                      type="button"
                      onClick={onRefreshPublicRooms}
                      disabled={!isConnected}
                      aria-label="Actualizar salas públicas"
                      className="text-xs text-[#BFB8CE] hover:text-[#FFF3D1] flex items-center gap-1 transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Actualizar</span>
                    </button>
                  </div>

                  {publicRooms.length === 0 ? (
                    <div className="p-3 bg-[#14131B] border border-[#2C283C] text-xs text-[#9E97B0] leading-relaxed">
                      No hay nadie esperando en salas públicas ahora mismo. Pulsa{' '}
                      <strong className="text-[#FFF3D1]">Buscar Rival Online</strong>{' '}
                      abajo para abrir una sala y esperar a que entre cualquier jugador.
                    </div>
                  ) : (
                    <div className="max-h-48 overflow-y-auto divide-y divide-[#2A2639] border border-[#2C283C] bg-[#14131B]">
                      {publicRooms.map((item) => (
                        <div
                          key={item.code}
                          className="flex items-center justify-between gap-2 px-3 py-2"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 text-xs font-semibold text-[#F2ECE1] truncate">
                              <span className="truncate">{item.hostName}</span>
                              <span className="font-mono-tabular text-[11px] text-[#E5A93B] shrink-0">
                                {item.code}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 text-[11px] text-[#9E97B0] mt-0.5 truncate">
                              <span>{getPublicRoomModeLabel(item)}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-tabular">
                                {item.timeControlMinutes > 0
                                  ? `${item.timeControlMinutes} min`
                                  : 'Sin reloj'}
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={!isConnected || isConnecting}
                            onClick={() =>
                              onJoinRoom(item.code, playerName.trim() || 'Jugador')
                            }
                            className="pixel-btn bg-[#3FA86B] text-[#0E1712] px-3 py-1.5 text-xs font-bold whitespace-nowrap shrink-0"
                          >
                            Entrar
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div>
                <label
                  htmlFor="room-code-input"
                  className="block text-xs font-semibold text-[#D6CFC2] mb-1.5"
                >
                  Código de sala (6 caracteres)
                </label>
                <input
                  id="room-code-input"
                  type="text"
                  maxLength={8}
                  value={roomCode}
                  onChange={(e) =>
                    setRoomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                  }
                  placeholder="EJ. K7M4XP"
                  className="w-full bg-[#14131B] border-2 border-[#343047] focus:border-[#E5A93B] focus:outline-none px-3 py-2.5 font-mono-tabular text-lg tracking-[0.22em] uppercase text-[#FFF3D1] placeholder-[#686178]"
                />
              </div>
            )}

            {errorMessage && (
              <div
                role="alert"
                className="px-3 py-2 bg-[#3A1C22] border border-[#D94854] text-xs text-[#FFD6D9]"
              >
                {errorMessage}
              </div>
            )}

            <button
              type="submit"
              disabled={
                (actionTab === 'create' && gameMode === 'editor'
                  ? false
                  : !isConnected || isConnecting) ||
                (actionTab === 'join' && roomCode.trim().length < 4)
              }
              className="pixel-btn w-full py-3 px-4 font-pixel text-sm bg-[#E5A93B] text-[#14131A] flex items-center justify-center gap-2"
            >
              {actionTab === 'public' && isConnected && !isConnecting && (
                <Search className="w-4 h-4 shrink-0" />
              )}
              <span>
                {actionTab === 'create' && gameMode === 'editor'
                  ? 'Abrir Editor de Tablero'
                  : !isConnected
                    ? 'Conectando al servidor...'
                    : isConnecting
                      ? 'Entrando...'
                      : actionTab === 'create'
                        ? gameMode === 'training'
                          ? 'Iniciar Entrenamiento'
                          : gameMode === 'solo'
                            ? 'Jugar contra la IA'
                            : gameMode === 'coop'
                              ? 'Crear Sala Cooperativa'
                              : 'Crear Sala y Jugar'
                        : actionTab === 'public'
                          ? 'Buscar Rival Online'
                          : 'Entrar a la Sala'}
              </span>
              {actionTab !== 'public' && <ArrowRight className="w-4 h-4 shrink-0" />}
            </button>
          </form>
        </div>
      </main>

      <footer className="relative z-10 px-6 pb-4 pt-2 flex items-center justify-between gap-4">
        <p className="text-xs text-[#9C95AD] flex flex-wrap items-center gap-x-2 gap-y-1">
          <span>Clic o arrastra para mover</span>
          <span aria-hidden="true">·</span>
          <span>Salas públicas o con código</span>
          <span aria-hidden="true">·</span>
          <span title="¡Santo infierno!">Google En Passant</span>
        </p>

        {/* Hidden Mittens corner Easter Egg */}
        <div className="flex items-center gap-2 shrink-0">
          {catWhisper && (
            <span className="text-[11px] italic text-[#E6A3AD] animate-pixel-pop">
              {catWhisper}
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              if (mittensUnlocked) {
                openMittensChallenge();
                return;
              }
              const next = catPeekTaps + 1;
              if (next === 1) {
                setCatPeekTaps(1);
                setCatWhisper('miau...');
              } else if (next === 2) {
                setCatPeekTaps(2);
                setCatWhisper('¿quieres jugar conmigo...?');
              } else {
                setCatPeekTaps(0);
                openMittensChallenge();
              }
            }}
            title={mittensUnlocked ? 'Mittens (Modo Extremo)' : '...'}
            aria-label={
              mittensUnlocked
                ? 'Desafiar a Mittens en Modo Extremo'
                : 'Ojos misteriosos en la esquina'
            }
            className={`p-1 transition-all cursor-pointer ${
              mittensUnlocked
                ? 'opacity-90 hover:opacity-100 hover:scale-110'
                : 'opacity-40 hover:opacity-95'
            }`}
          >
            <PixelMittensPeek
              awakened={mittensUnlocked || catPeekTaps > 0}
              className="w-7 h-4"
            />
          </button>
        </div>
      </footer>

      <SecretSealModal
        isOpen={sealModalOpen}
        onClose={() => setSealModalOpen(false)}
        onSolved={() => {
          onSealSolved();
          setChaosMenuOpen(true);
        }}
      />

      <SecretChaosModal
        isOpen={secretModeUnlocked && chaosMenuOpen}
        onClose={() => setChaosMenuOpen(false)}
        playerName={playerName}
        onPlayerNameChange={setPlayerName}
        isConnected={isConnected}
        isConnecting={isConnecting}
        errorMessage={errorMessage}
        onLaunchChaosMode={(
          safeName,
          variant,
          playMode,
          difficulty,
          color,
          minutes,
          isPublic,
        ) => {
          setChaosMenuOpen(false);
          onLaunchChaosMode(
            safeName,
            variant,
            playMode,
            difficulty,
            color,
            minutes,
            isPublic,
          );
        }}
      />

      <MittensChallengeModal
        isOpen={mittensModalOpen}
        onClose={() => setMittensModalOpen(false)}
        playerName={playerName}
        onPlayerNameChange={setPlayerName}
        isConnected={isConnected}
        isConnecting={isConnecting}
        errorMessage={errorMessage}
        onChallengeMittens={(safeName, color, minutes) => {
          setMittensModalOpen(false);
          onChallengeMittens(safeName, color, minutes);
        }}
      />
    </div>
  );
};
