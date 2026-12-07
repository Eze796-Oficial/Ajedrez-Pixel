import React, { useEffect, useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import {
  Bot,
  Check,
  Copy,
  Flag,
  Globe,
  GraduationCap,
  Handshake,
  Lightbulb,
  Link2,
  Lock,
  LogOut,
  MessageSquare,
  RotateCcw,
  ScrollText,
  Trophy,
  Undo2,
  Volume2,
  VolumeX,
  Wand2,
} from 'lucide-react';
import type { CustomCoord, CustomPieceType } from '../shared/customChess';
import type {
  AiDifficulty,
  GameResultReason,
  MoveQuality,
  PieceColor,
  PlayerSlotInfo,
  RoomStatePayload,
} from '../shared/types';
import { ChatPanel } from './ChatPanel';
import { ChessBoard } from './ChessBoard';
import { CustomChessBoard } from './CustomChessBoard';
import { PixelMittensAvatar, PixelPiece, type PieceType } from './PixelPieces';

interface GameArenaProps {
  room: RoomStatePayload;
  myColor: PieceColor;
  mySeatIndex: 0 | 1;
  typingUser: string | null;
  unreadChatCount: number;
  muted: boolean;
  errorMessage: string | null;
  onToggleMute: () => void;
  onMove: (from: string, to: string, promotion?: 'q' | 'r' | 'b' | 'n') => void;
  onCustomMove?: (from: CustomCoord, to: CustomCoord, promotion?: CustomPieceType) => void;
  onSendMessage: (text: string) => void;
  onTypingChange: (isTyping: boolean) => void;
  onClearUnread: () => void;
  onResign: () => void;
  onOfferDraw: () => void;
  onRespondDraw: (accept: boolean) => void;
  onRequestRematch: () => void;
  onTogglePublic?: (isPublic: boolean) => void;
  onTrainingUndo?: () => void;
  onTrainingRetryMistake?: () => void;
  onTrainingHint?: () => void;
  onLeaveRoom: () => void;
  onOpenAchievements?: () => void;
}

const PIECE_VALUES: Record<PieceType, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const STARTING_COUNTS: Record<Exclude<PieceType, 'k'>, number> = {
  q: 1,
  r: 2,
  b: 2,
  n: 2,
  p: 8,
};

function getDifficultyLabel(diff: AiDifficulty): string {
  if (diff === 'easy') return 'Fácil';
  if (diff === 'hard') return 'Difícil';
  if (diff === 'extreme') return 'Extremo';
  return 'Medio';
}

function getTrainingQualityStyle(quality: MoveQuality): {
  label: string;
  badgeClass: string;
  cardClass: string;
} {
  if (quality === 'brilliant') {
    return {
      label: 'BRILLANTE !!',
      badgeClass: 'bg-[#173A42] border-[#54F0FF] text-[#8CF7FF]',
      cardClass: 'bg-[#132329] border-[#54F0FF]',
    };
  }
  if (quality === 'good') {
    return {
      label: 'BUENA JUGADA',
      badgeClass: 'bg-[#183324] border-[#3FA86B] text-[#7BE2A3]',
      cardClass: 'bg-[#15221C] border-[#3FA86B]',
    };
  }
  if (quality === 'inaccuracy') {
    return {
      label: 'IMPRECISIÓN ?!',
      badgeClass: 'bg-[#362C14] border-[#E5A93B] text-[#FFE08A]',
      cardClass: 'bg-[#231D13] border-[#E5A93B]',
    };
  }
  if (quality === 'mistake') {
    return {
      label: 'ERROR ?',
      badgeClass: 'bg-[#3D2216] border-[#F08A4B] text-[#FFD0B0]',
      cardClass: 'bg-[#281813] border-[#F08A4B]',
    };
  }
  return {
    label: 'ERROR GRAVE ??',
    badgeClass: 'bg-[#3F161D] border-[#D94854] text-[#FFB8BE]',
    cardClass: 'bg-[#2B1418] border-[#D94854]',
  };
}

function computeCapturedAndAdvantage(fen: string) {
  const chess = new Chess();
  try {
    chess.load(fen);
  } catch {
    return {
      capturedByWhite: [] as PieceType[],
      capturedByBlack: [] as PieceType[],
      whiteAdvantage: 0,
    };
  }

  const remaining: Record<PieceColor, Record<PieceType, number>> = {
    w: { q: 0, r: 0, b: 0, n: 0, p: 0, k: 0 },
    b: { q: 0, r: 0, b: 0, n: 0, p: 0, k: 0 },
  };

  let whiteMaterial = 0;
  let blackMaterial = 0;

  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell) continue;
      remaining[cell.color][cell.type as PieceType] += 1;
      const val = PIECE_VALUES[cell.type as PieceType];
      if (cell.color === 'w') whiteMaterial += val;
      else blackMaterial += val;
    }
  }

  const capturedByWhite: PieceType[] = [];
  const capturedByBlack: PieceType[] = [];

  for (const piece of ['q', 'r', 'b', 'n', 'p'] as const) {
    const blackLost = Math.max(0, STARTING_COUNTS[piece] - remaining.b[piece]);
    for (let i = 0; i < blackLost; i++) capturedByWhite.push(piece);

    const whiteLost = Math.max(0, STARTING_COUNTS[piece] - remaining.w[piece]);
    for (let i = 0; i < whiteLost; i++) capturedByBlack.push(piece);
  }

  return {
    capturedByWhite,
    capturedByBlack,
    whiteAdvantage: whiteMaterial - blackMaterial,
  };
}

function formatClockMs(ms: number): string {
  const clamped = Math.max(0, ms);
  const totalSeconds = Math.ceil(clamped / 1000);
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function getResultCopy(
  room: RoomStatePayload,
  reason: GameResultReason,
  winner: PieceColor | 'draw' | null,
  myColor: PieceColor,
): { title: string; subtitle: string } {
  if (winner === 'draw') {
    const reasonText =
      reason === 'stalemate'
        ? 'Empate por rey ahogado.'
        : reason === 'threefold'
          ? 'Empate por triple repetición.'
          : reason === 'insufficient'
            ? 'Empate por material insuficiente.'
            : reason === 'draw_agreement'
              ? 'Tablas acordadas por ambos jugadores.'
              : 'Empate por regla de 50 jugadas.';
    return { title: 'Tablas', subtitle: reasonText };
  }

  if (room.mode === 'editor' && room.customState?.resultReason) {
    const iWon = room.isSoloCustom ? winner === room.teamColor : winner === myColor;
    return {
      title: iWon ? '¡Victoria!' : 'Derrota',
      subtitle: room.customState.resultReason,
    };
  }

  if (room.mode === 'coop' || room.mode === 'solo' || room.mode === 'training' || room.isSoloCustom) {
    const teamWon = winner === room.teamColor;
    const isMittens = room.aiOpponent === 'mittens';
    const isTraining = room.mode === 'training';
    if (reason === 'checkmate') {
      return {
        title: teamWon
          ? isMittens
            ? '¡Derrotaste a Mittens!'
            : isTraining
              ? '¡Entrenamiento Superado!'
              : room.mode === 'solo' || room.isSoloCustom
                ? '¡Victoria contra la IA!'
                : '¡Victoria del Equipo!'
          : isMittens
            ? 'Mittens Gana'
            : isTraining
              ? 'Jaque Mate de Coach Pixel'
              : 'La IA Pixel Gana',
        subtitle: teamWon
          ? isMittens
            ? 'Lograste la hazaña imposible en Modo Extremo.'
            : isTraining
              ? '¡Excelente progreso! Superaste a Coach Pixel por jaque mate.'
              : room.mode === 'solo' || room.isSoloCustom
                ? 'Derrotaste a la IA por jaque mate.'
                : 'Derrotaron a la IA por jaque mate.'
          : isMittens
            ? '«Miau. Otro rey más para mi colección.»'
            : isTraining
              ? 'Usa «Retroceder última jugada» para volver y evitar el mate.'
              : 'La IA dio jaque mate.',
      };
    }
    if (reason === 'timeout') {
      return {
        title: 'Tiempo Agotado',
        subtitle:
          room.mode === 'solo' || isTraining || room.isSoloCustom
            ? 'Tu reloj llegó a cero.'
            : 'El reloj del equipo llegó a cero.',
      };
    }
    if (reason === 'resign') {
      return {
        title: isTraining ? 'Entrenamiento Pausado' : 'Partida Abandonada',
        subtitle:
          room.mode === 'solo' || isTraining || room.isSoloCustom
            ? isMittens
              ? 'Te rendiste ante las garras de Mittens.'
              : isTraining
                ? 'Finalizaste la sesión de entrenamiento.'
                : 'Te rendiste ante la IA.'
            : 'El equipo se rindió ante la IA.',
      };
    }
    return {
      title: teamWon ? '¡Victoria!' : isMittens ? 'Mittens Gana' : isTraining ? 'Fin del Entrenamiento' : 'Derrota ante la IA',
      subtitle: 'La partida ha finalizado.',
    };
  }

  const winnerSlot = room.seats.find((s) => s?.color === winner);
  const winnerName =
    winnerSlot?.name || (winner === 'w' ? 'Blancas' : 'Negras');
  const iWon = winner === myColor;

  if (reason === 'checkmate') {
    return {
      title: iWon ? '¡Victoria por Jaque Mate!' : 'Derrota por Jaque Mate',
      subtitle: `${winnerName} gana la partida.`,
    };
  }
  if (reason === 'timeout') {
    return {
      title: iWon ? '¡Victoria por Tiempo!' : 'Tiempo Agotado',
      subtitle: `${winnerName} gana por reloj.`,
    };
  }
  if (reason === 'resign') {
    return {
      title: iWon ? '¡Victoria por Abandono!' : 'Has Abandonado',
      subtitle: `${winnerName} gana la partida.`,
    };
  }

  return { title: 'Partida Terminada', subtitle: `${winnerName} gana.` };
}

export const GameArena: React.FC<GameArenaProps> = ({
  room,
  myColor,
  mySeatIndex,
  typingUser,
  unreadChatCount,
  muted,
  errorMessage,
  onToggleMute,
  onMove,
  onCustomMove,
  onSendMessage,
  onTypingChange,
  onClearUnread,
  onResign,
  onOfferDraw,
  onRespondDraw,
  onRequestRematch,
  onTogglePublic,
  onTrainingUndo,
  onTrainingRetryMistake,
  onTrainingHint,
  onLeaveRoom,
  onOpenAchievements,
}) => {
  const [mobileTab, setMobileTab] = useState<'board' | 'chat' | 'moves'>('board');
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);
  const [confirmResign, setConfirmResign] = useState(false);
  const [tickOffsetMs, setTickOffsetMs] = useState(0);

  const isCoop = room.mode === 'coop';
  const isTraining = room.mode === 'training';
  const isSolo = room.mode === 'solo' || isTraining || Boolean(room.isSoloCustom);
  const isMittens = room.aiOpponent === 'mittens';
  const showAiChat = isMittens || isTraining;
  const isAiMode = isCoop || isSolo;
  const oppSeatIndex: 0 | 1 = mySeatIndex === 0 ? 1 : 0;
  const mySlot = room.seats[mySeatIndex] ?? null;
  const otherSlot = room.seats[oppSeatIndex] ?? null;
  const oppColor: PieceColor = myColor === 'w' ? 'b' : 'w';

  const trainingFb = room.lastTrainingFeedback ?? null;
  const hasCorrectableError = Boolean(
    isTraining &&
      trainingFb &&
      (trainingFb.quality === 'inaccuracy' ||
        trainingFb.quality === 'mistake' ||
        trainingFb.quality === 'blunder'),
  );

  const canMoveNow = isCoop
    ? room.status === 'playing' &&
      !room.isAiThinking &&
      room.turn === room.teamColor &&
      room.activeCoopSeat === mySeatIndex
    : isSolo
      ? room.status === 'playing' && !room.isAiThinking && room.turn === myColor
      : room.status === 'playing' && room.turn === myColor;

  // Live local clock interpolation synchronized with server timestamps
  useEffect(() => {
    setTickOffsetMs(0);
    if (
      room.status !== 'playing' ||
      room.timeControlMinutes === 0 ||
      !room.clockActive ||
      (isCoop && room.isAiThinking)
    ) {
      return;
    }

    const syncAt = performance.now();
    const timer = window.setInterval(() => {
      setTickOffsetMs(performance.now() - syncAt);
    }, 250);
    return () => window.clearInterval(timer);
  }, [
    room.status,
    room.turn,
    room.clockActive,
    room.timeControlMinutes,
    room.serverNow,
    room.moves.length,
    room.isAiThinking,
    isCoop,
  ]);

  useEffect(() => {
    if (room.status !== 'playing') setConfirmResign(false);
  }, [room.status]);

  const getDisplayMs = (slot: PlayerSlotInfo | null, color: PieceColor): number => {
    if (!slot) return room.timeControlMinutes * 60 * 1000;
    const isTicking = isAiMode
      ? room.status === 'playing' &&
        room.timeControlMinutes > 0 &&
        room.clockActive &&
        !room.isAiThinking &&
        room.turn === room.teamColor
      : room.status === 'playing' &&
        room.timeControlMinutes > 0 &&
        room.clockActive &&
        room.turn === color;

    if (isTicking) {
      return Math.max(0, slot.remainingMs - tickOffsetMs);
    }
    return slot.remainingMs;
  };

  const { capturedByWhite, capturedByBlack, whiteAdvantage } = useMemo(
    () => computeCapturedAndAdvantage(room.fen),
    [room.fen],
  );

  const movePairs = useMemo(() => {
    const pairs: {
      number: number;
      white?: (typeof room.moves)[number];
      black?: (typeof room.moves)[number];
    }[] = [];
    for (let i = 0; i < room.moves.length; i += 2) {
      pairs.push({
        number: i / 2 + 1,
        white: room.moves[i],
        black: room.moves[i + 1],
      });
    }
    return pairs;
  }, [room.moves]);

  const copyToClipboard = async (kind: 'code' | 'link') => {
    const value =
      kind === 'code'
        ? room.code
        : `${window.location.origin}/?sala=${room.code}`;
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
        copied = true;
      }
    } catch {
      copied = false;
    }
    if (!copied) {
      try {
        const ta = document.createElement('textarea');
        ta.value = value;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        copied = false;
      }
    }
    if (copied) {
      setCopiedType(kind);
      window.setTimeout(() => setCopiedType(null), 1800);
    }
  };

  const handleSelectMobileTab = (tab: 'board' | 'chat' | 'moves') => {
    setMobileTab(tab);
    if (tab === 'chat') {
      onClearUnread();
    }
  };

  const renderVersusPlayerBar = (slot: PlayerSlotInfo | null, color: PieceColor) => {
    const isActiveTurn = room.status === 'playing' && room.turn === color;
    const capturedList = color === 'w' ? capturedByWhite : capturedByBlack;
    const capturedColor: PieceColor = color === 'w' ? 'b' : 'w';
    const adv = color === 'w' ? whiteAdvantage : -whiteAdvantage;
    const displayMs = getDisplayMs(slot, color);
    const isLowTime =
      room.timeControlMinutes > 0 && displayMs <= 30_000 && room.status === 'playing';

    return (
      <div
        className={`flex items-center justify-between gap-3 px-3 py-2 border-2 transition-colors ${
          isActiveTurn
            ? 'bg-[#252233] border-[#E5A93B]'
            : 'bg-[#191722] border-[#2E2A3E]'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 bg-[#121118] border border-[#353147] p-1 shrink-0">
            <PixelPiece type="k" color={color} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-sm text-[#F2ECE1] truncate">
                {slot ? slot.name : 'Esperando rival...'}
              </span>
              {slot && (
                <span
                  title={slot.connected ? 'En línea' : 'Desconectado'}
                  className={`w-2 h-2 shrink-0 ${
                    slot.connected ? 'bg-[#3FA86B]' : 'bg-[#D94854]'
                  }`}
                />
              )}
              {isActiveTurn && (
                <span className="font-pixel text-[10px] text-[#E5A93B] whitespace-nowrap">
                  {color === myColor ? 'TU TURNO' : 'TURNO RIVAL'}
                </span>
              )}
              {room.mode === 'editor' &&
                isActiveTurn &&
                room.customState?.config.rules.doubleTurn && (
                  <span className="font-mono-tabular text-[10px] text-[#BEB7CD] whitespace-nowrap">
                    ({room.customState.movesLeftInTurn} mov.)
                  </span>
                )}
            </div>

            {room.mode !== 'editor' && (
              <div className="flex items-center gap-1 min-h-[16px] mt-0.5">
                {capturedList.slice(0, 12).map((p, idx) => (
                  <span key={`${p}-${idx}`} className="w-3.5 h-3.5 inline-block">
                    <PixelPiece type={p} color={capturedColor} />
                  </span>
                ))}
                {adv > 0 && (
                  <span className="font-mono-tabular text-[11px] font-bold text-[#E5A93B] ml-1">
                    +{adv}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {room.timeControlMinutes > 0 ? (
          <div
            className={`px-2.5 py-1 border-2 font-mono-tabular text-base sm:text-lg font-bold shrink-0 ${
              isLowTime && isActiveTurn
                ? 'bg-[#3B181E] border-[#D94854] text-[#FFD3D7]'
                : isActiveTurn
                  ? 'bg-[#14131A] border-[#E5A93B] text-[#FFF3D1]'
                  : 'bg-[#14131A] border-[#2E2A3F] text-[#A8A0B8]'
            }`}
          >
            {formatClockMs(displayMs)}
          </div>
        ) : (
          <span className="text-[11px] text-[#8D869E] whitespace-nowrap shrink-0">
            Sin reloj
          </span>
        )}
      </div>
    );
  };

  const renderCoopAiBar = () => {
    const aiColor: PieceColor = room.teamColor === 'w' ? 'b' : 'w';
    const isAiTurn =
      room.status === 'playing' && (room.isAiThinking || room.turn === aiColor);
    const capturedList = aiColor === 'w' ? capturedByWhite : capturedByBlack;
    const capturedColor: PieceColor = aiColor === 'w' ? 'b' : 'w';
    const adv = aiColor === 'w' ? whiteAdvantage : -whiteAdvantage;
    const lastMittensMsg = isMittens
      ? [...room.chat].reverse().find((m) => m.senderName === 'Mittens')
      : undefined;
    const lastCoachMsg = isTraining
      ? [...room.chat].reverse().find((m) => m.senderName === 'Coach Pixel')
      : undefined;

    return (
      <div className="space-y-1.5">
        <div
          className={`flex items-center justify-between gap-3 px-3 py-2 border-2 transition-colors ${
            isMittens
              ? isAiTurn
                ? 'bg-[#2B151D] border-[#D94854]'
                : 'bg-[#1D1319] border-[#592630]'
              : isTraining
                ? isAiTurn
                  ? 'bg-[#182931] border-[#54F0FF]'
                  : 'bg-[#142026] border-[#2E5461]'
                : isAiTurn
                  ? 'bg-[#252233] border-[#E5A93B]'
                  : 'bg-[#191722] border-[#2E2A3E]'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-8 h-8 border p-1 shrink-0 flex items-center justify-center ${
                isMittens
                  ? 'bg-[#160C11] border-[#D94854]'
                  : isTraining
                    ? 'bg-[#0F1B20] border-[#54F0FF]'
                    : 'bg-[#121118] border-[#353147]'
              }`}
            >
              {isMittens ? (
                <PixelMittensAvatar intense className="w-full h-full" />
              ) : (
                <PixelPiece type="k" color={aiColor} />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-semibold text-sm text-[#F2ECE1] flex items-center gap-1.5">
                  {isTraining ? (
                    <GraduationCap className="w-3.5 h-3.5 text-[#54F0FF] shrink-0" />
                  ) : !isMittens ? (
                    <Bot className="w-3.5 h-3.5 text-[#E5A93B] shrink-0" />
                  ) : null}
                  <span
                    className={
                      isMittens
                        ? 'text-[#FFE0E3]'
                        : isTraining
                          ? 'text-[#DDFCFF]'
                          : ''
                    }
                  >
                    {isMittens ? 'Mittens' : isTraining ? 'Coach Pixel' : 'IA Pixel'}
                  </span>
                </span>
                <span
                  className={`text-[11px] ${
                    isMittens
                      ? 'text-[#FF8590] font-semibold'
                      : isTraining
                        ? 'text-[#7CE8F5] font-semibold'
                        : 'text-[#9C95AD]'
                  }`}
                >
                  · {getDifficultyLabel(room.aiDifficulty)}
                </span>
                {isAiTurn && (
                  <span
                    className={`font-pixel text-[10px] whitespace-nowrap ${
                      isMittens
                        ? 'text-[#FF6B78]'
                        : isTraining
                          ? 'text-[#54F0FF]'
                          : 'text-[#E5A93B]'
                    }`}
                  >
                    {isMittens
                      ? 'RONRONEANDO...'
                      : isTraining
                        ? 'ANALIZANDO...'
                        : 'PENSANDO...'}
                  </span>
                )}
              </div>

              {room.mode !== 'editor' && (
                <div className="flex items-center gap-1 min-h-[16px] mt-0.5">
                  {capturedList.slice(0, 12).map((p, idx) => (
                    <span key={`${p}-${idx}`} className="w-3.5 h-3.5 inline-block">
                      <PixelPiece type={p} color={capturedColor} />
                    </span>
                  ))}
                  {adv > 0 && (
                    <span className="font-mono-tabular text-[11px] font-bold text-[#E5A93B] ml-1">
                      +{adv}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          <span
            className={`text-[11px] whitespace-nowrap shrink-0 ${
              isMittens
                ? 'text-[#E69AA3]'
                : isTraining
                  ? 'text-[#7CE8F5]'
                  : 'text-[#9C95AD]'
            }`}
          >
            {isMittens
              ? 'Jefe Secreto'
              : isTraining
                ? 'Entrenador IA'
                : 'Bando IA'}
          </span>
        </div>

        {lastMittensMsg && (
          <div className="px-3 py-1.5 bg-[#1C1217] border border-[#4E232C] text-[11px] text-[#F2C9CE] italic truncate">
            Mittens: &ldquo;{lastMittensMsg.text}&rdquo;
          </div>
        )}

        {isTraining && lastCoachMsg && (
          <div className="px-3 py-1.5 bg-[#121E24] border border-[#2C5361] text-[11px] text-[#D7F7FC] leading-snug">
            <span className="font-semibold text-[#54F0FF]">Coach Pixel:</span>{' '}
            {lastCoachMsg.text}
          </div>
        )}
      </div>
    );
  };

  const renderCoopTeamBar = () => {
    const teamColor = room.teamColor;
    const isTeamTurn =
      room.status === 'playing' && !room.isAiThinking && room.turn === teamColor;
    const activeTurnName =
      room.activeCoopSeat === mySeatIndex
        ? 'TU TURNO'
        : `TURNO DE ${otherSlot?.name?.toUpperCase() || 'ALIADO'}`;

    const capturedList = teamColor === 'w' ? capturedByWhite : capturedByBlack;
    const capturedColor: PieceColor = teamColor === 'w' ? 'b' : 'w';
    const adv = teamColor === 'w' ? whiteAdvantage : -whiteAdvantage;
    const displayMs = getDisplayMs(mySlot, teamColor);
    const isLowTime =
      room.timeControlMinutes > 0 && displayMs <= 30_000 && room.status === 'playing';

    return (
      <div
        className={`flex items-center justify-between gap-3 px-3 py-2 border-2 transition-colors ${
          canMoveNow
            ? 'bg-[#262A25] border-[#3FA86B]'
            : isTeamTurn
              ? 'bg-[#252233] border-[#E5A93B]'
              : 'bg-[#191722] border-[#2E2A3E]'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 bg-[#121118] border border-[#353147] p-1 shrink-0">
            <PixelPiece type="k" color={teamColor} />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              {/* Seat 0 and Seat 1 teammates */}
              {[0, 1].map((idx) => {
                const seat = room.seats[idx];
                const isNextTeammate =
                  room.status === 'playing' && room.activeCoopSeat === idx;
                const isMe = idx === mySeatIndex;
                return (
                  <span
                    key={idx}
                    className={`inline-flex items-center gap-1 text-xs ${
                      isNextTeammate
                        ? 'text-[#FFF3D1] font-bold'
                        : 'text-[#A8A0B8] font-medium'
                    }`}
                  >
                    {seat && (
                      <span
                        title={seat.connected ? 'En línea' : 'Desconectado'}
                        className={`w-2 h-2 shrink-0 ${
                          seat.connected ? 'bg-[#3FA86B]' : 'bg-[#D94854]'
                        }`}
                      />
                    )}
                    <span className="truncate max-w-[90px]">
                      {seat ? (isMe ? `${seat.name} (Tú)` : seat.name) : 'Esperando amigo...'}
                    </span>
                    {idx === 0 && (
                      <span className="text-[#6E6780]" aria-hidden="true">
                        /
                      </span>
                    )}
                  </span>
                );
              })}

              {isTeamTurn && (
                <span
                  className={`font-pixel text-[10px] whitespace-nowrap ${
                    canMoveNow ? 'text-[#5FD38D]' : 'text-[#E5A93B]'
                  }`}
                >
                  {activeTurnName}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1 min-h-[16px] mt-0.5">
              {capturedList.slice(0, 12).map((p, idx) => (
                <span key={`${p}-${idx}`} className="w-3.5 h-3.5 inline-block">
                  <PixelPiece type={p} color={capturedColor} />
                </span>
              ))}
              {adv > 0 && (
                <span className="font-mono-tabular text-[11px] font-bold text-[#E5A93B] ml-1">
                  +{adv}
                </span>
              )}
            </div>
          </div>
        </div>

        {room.timeControlMinutes > 0 ? (
          <div
            className={`px-2.5 py-1 border-2 font-mono-tabular text-base sm:text-lg font-bold shrink-0 ${
              isLowTime && isTeamTurn
                ? 'bg-[#3B181E] border-[#D94854] text-[#FFD3D7]'
                : isTeamTurn
                  ? 'bg-[#14131A] border-[#E5A93B] text-[#FFF3D1]'
                  : 'bg-[#14131A] border-[#2E2A3F] text-[#A8A0B8]'
            }`}
          >
            {formatClockMs(displayMs)}
          </div>
        ) : (
          <span className="text-[11px] text-[#8D869E] whitespace-nowrap shrink-0">
            Sin reloj
          </span>
        )}
      </div>
    );
  };

  const resultCopy = getResultCopy(room, room.resultReason, room.winner, myColor);
  const myRematchVoted = room.rematchVotes.includes(mySeatIndex);
  const partnerRematchVoted = room.rematchVotes.includes(oppSeatIndex);

  return (
    <div className="h-dvh w-full bg-[#14131A] text-[#F2ECE1] flex flex-col overflow-hidden">
      {/* Mobile Segmented Switcher (< lg) */}
      <div
        className={`lg:hidden grid border-b-2 border-[#2C283C] bg-[#191722] shrink-0 ${
          isSolo && !showAiChat ? 'grid-cols-2' : 'grid-cols-3'
        }`}
      >
        <button
          type="button"
          onClick={() => handleSelectMobileTab('board')}
          className={`py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 ${
            mobileTab === 'board'
              ? 'bg-[#252233] text-[#E5A93B] border-b-2 border-[#E5A93B]'
              : 'text-[#A8A0B8]'
          }`}
        >
          Tablero
        </button>
        {(!isSolo || showAiChat) && (
          <button
            type="button"
            onClick={() => handleSelectMobileTab('chat')}
            className={`py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 ${
              mobileTab === 'chat'
                ? 'bg-[#252233] text-[#E5A93B] border-b-2 border-[#E5A93B]'
                : 'text-[#A8A0B8]'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>{isTraining ? 'Coach' : 'Chat'}</span>
            {unreadChatCount > 0 && (
              <span className="font-mono-tabular text-[10px] bg-[#E5A93B] text-[#14131A] px-1.5 py-0.5 font-bold">
                {unreadChatCount}
              </span>
            )}
          </button>
        )}
        <button
          type="button"
          onClick={() => handleSelectMobileTab('moves')}
          className={`py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 ${
            mobileTab === 'moves'
              ? 'bg-[#252233] text-[#E5A93B] border-b-2 border-[#E5A93B]'
              : 'text-[#A8A0B8]'
          }`}
        >
          <ScrollText className="w-3.5 h-3.5" />
          <span>Jugadas ({room.moves.length})</span>
        </button>
      </div>

      {/* Main Responsive Workspace */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row max-w-[1440px] w-full mx-auto p-2 sm:p-4 gap-3 sm:gap-4">
        {/* Left/Center Playfield Column */}
        <section
          className={`flex-1 min-h-0 flex-col items-center justify-center gap-2.5 ${
            mobileTab === 'board' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          <div className="w-full max-w-[min(86vw,560px)] lg:max-w-[min(68vh,620px)] flex flex-col gap-2">
            {/* Waiting Room Invite Strip */}
            {room.status === 'waiting' && (
              <div className="pixel-panel px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 animate-pixel-pop">
                <div>
                  <p className="font-pixel text-xs text-[#E5A93B]">
                    {isCoop
                      ? 'Esperando a tu aliado...'
                      : 'Esperando al jugador 2...'}
                  </p>
                  <p className="text-xs text-[#BFB8CE] mt-0.5 flex flex-wrap items-center gap-x-1.5">
                    <span>
                      {room.isPublic
                        ? 'Sala pública (abierta en lobby)'
                        : 'Sala privada (solo código)'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      Código:{' '}
                      <span className="font-mono-tabular font-bold text-[#FFF3D1] tracking-widest">
                        {room.code}
                      </span>
                    </span>
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {onTogglePublic && (
                    <button
                      type="button"
                      onClick={() => onTogglePublic(!room.isPublic)}
                      className="pixel-btn bg-[#232030] text-[#E6DFD3] px-2.5 py-1.5 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
                    >
                      {room.isPublic ? (
                        <>
                          <Lock className="w-3.5 h-3.5 text-[#E5A93B]" />
                          <span>Hacer Privada</span>
                        </>
                      ) : (
                        <>
                          <Globe className="w-3.5 h-3.5 text-[#3FA86B]" />
                          <span>Hacer Pública</span>
                        </>
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => copyToClipboard('code')}
                    className="pixel-btn bg-[#2C283D] text-[#F2ECE1] px-2.5 py-1.5 text-xs font-medium flex items-center gap-1.5 whitespace-nowrap"
                  >
                    {copiedType === 'code' ? (
                      <Check className="w-3.5 h-3.5 text-[#3FA86B]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedType === 'code' ? '¡Copiado!' : 'Copiar Código'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => copyToClipboard('link')}
                    className="pixel-btn bg-[#E5A93B] text-[#14131A] px-2.5 py-1.5 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                  >
                    {copiedType === 'link' ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Link2 className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedType === 'link' ? '¡Enlace listo!' : 'Copiar Enlace'}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Incoming Draw Offer Banner (Versus mode) */}
            {!isAiMode &&
              room.status === 'playing' &&
              room.drawOfferFrom &&
              room.drawOfferFrom !== myColor && (
                <div className="pixel-panel px-3.5 py-2 flex items-center justify-between gap-3 border-[#E5A93B]">
                  <p className="text-xs font-medium text-[#FFF3D1]">
                    {otherSlot?.name || 'Tu rival'} te ofrece tablas.
                  </p>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onRespondDraw(true)}
                      className="pixel-btn bg-[#3FA86B] text-[#0E1712] px-2.5 py-1 text-xs font-bold"
                    >
                      Aceptar
                    </button>
                    <button
                      type="button"
                      onClick={() => onRespondDraw(false)}
                      className="pixel-btn bg-[#2E2A3F] text-[#E6DFD3] px-2.5 py-1 text-xs font-medium"
                    >
                      Rechazar
                    </button>
                  </div>
                </div>
              )}

            {errorMessage && (
              <div
                role="alert"
                className="px-3 py-1.5 bg-[#3A1C22] border border-[#D94854] text-xs text-[#FFD6D9]"
              >
                {errorMessage}
              </div>
            )}

            {/* Top Player / AI Bar */}
            {isAiMode ? renderCoopAiBar() : renderVersusPlayerBar(otherSlot, oppColor)}

            {/* 8x8 Standard or Custom Editor Chessboard */}
            <div className="relative">
              {room.mode === 'editor' && room.customState ? (
                <CustomChessBoard
                  gameState={room.customState}
                  perspective={myColor}
                  canMove={canMoveNow}
                  onMove={(from, to, promo) => {
                    onCustomMove?.(from, to, promo);
                  }}
                />
              ) : (
                <ChessBoard
                  fen={room.fen}
                  playerColor={myColor}
                  turn={room.turn}
                  canMove={canMoveNow}
                  inCheck={room.inCheck}
                  lastMove={room.lastMove}
                  suggestedMove={isTraining ? room.trainingSuggestedMove ?? null : null}
                  onMove={onMove}
                />
              )}

              {/* Game Over Modal Overlay */}
              {room.status === 'finished' && (
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Resultado de la partida"
                  className="absolute inset-0 z-30 bg-[#0C0B10]/80 flex items-center justify-center p-4"
                >
                  <div className="pixel-panel p-5 max-w-xs w-full text-center animate-pixel-pop">
                    <div className="w-12 h-12 mx-auto mb-3 bg-[#14131B] border-2 border-[#E5A93B] p-1.5">
                      {isMittens && room.winner !== room.teamColor && room.winner !== 'draw' ? (
                        <PixelMittensAvatar intense className="w-full h-full" />
                      ) : (
                        <PixelPiece
                          type="k"
                          color={room.winner === 'b' ? 'b' : 'w'}
                        />
                      )}
                    </div>
                    <h2 className="font-pixel text-base text-[#FFF3D1] leading-snug">
                      {resultCopy.title}
                    </h2>
                    <p className="text-xs text-[#C2BAD0] mt-1.5">
                      {resultCopy.subtitle}
                    </p>
                    <p className="text-[11px] font-mono-tabular text-[#8E87A0] mt-2">
                      {room.moves.length} jugadas registradas
                    </p>

                    <div className="mt-4 space-y-2">
                      {isTraining && room.moves.length > 0 && onTrainingUndo && (
                        <button
                          type="button"
                          onClick={onTrainingUndo}
                          className="pixel-btn w-full bg-[#244E5A] border-[#54F0FF] text-[#E6FCFF] py-2.5 px-3 text-xs font-bold flex items-center justify-center gap-1.5"
                        >
                          <Undo2 className="w-3.5 h-3.5 text-[#54F0FF]" />
                          <span>Retroceder última jugada</span>
                        </button>
                      )}
                      {(isSolo || otherSlot) && (
                        <button
                          type="button"
                          onClick={onRequestRematch}
                          disabled={!isSolo && myRematchVoted}
                          className="pixel-btn w-full bg-[#E5A93B] text-[#14131A] py-2.5 px-3 text-xs font-bold flex items-center justify-center gap-1.5"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>
                            {isSolo
                              ? 'Jugar Otra Vez'
                              : myRematchVoted
                                ? isCoop
                                  ? 'Esperando a tu amigo...'
                                  : 'Esperando al rival...'
                                : partnerRematchVoted
                                  ? 'Aceptar Revancha'
                                  : 'Pedir Revancha'}
                          </span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={onLeaveRoom}
                        className="pixel-btn w-full bg-[#2A2638] text-[#E6DFD3] py-2 px-3 text-xs font-medium"
                      >
                        Salir al Inicio
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Quick Training Controls Strip directly under board for instant reach */}
            {isTraining && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onTrainingUndo?.()}
                  disabled={room.moves.length === 0}
                  className="flex-1 min-w-[110px] py-1.5 px-2.5 bg-[#19242B] hover:bg-[#22323B] disabled:opacity-45 border border-[#345663] text-xs font-semibold text-[#DCF9FD] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Undo2 className="w-3.5 h-3.5 text-[#54F0FF]" />
                  <span>Retroceder</span>
                </button>
                <button
                  type="button"
                  onClick={() => onTrainingHint?.()}
                  disabled={!canMoveNow || room.status !== 'playing'}
                  className="flex-1 min-w-[110px] py-1.5 px-2.5 bg-[#19242B] hover:bg-[#22323B] disabled:opacity-45 border border-[#345663] text-xs font-semibold text-[#FFF3D1] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Lightbulb className="w-3.5 h-3.5 text-[#E5A93B]" />
                  <span>Pedir Pista</span>
                </button>
                {hasCorrectableError && trainingFb && (
                  <button
                    type="button"
                    onClick={() => onTrainingRetryMistake?.()}
                    className="flex-1 min-w-[150px] py-1.5 px-2.5 bg-[#2A1D1A] hover:bg-[#3A2722] border border-[#F08A4B] text-xs font-bold text-[#FFE3D1] flex items-center justify-center gap-1.5 transition-colors cursor-pointer animate-pixel-pop"
                  >
                    <Wand2 className="w-3.5 h-3.5 text-[#F08A4B]" />
                    <span>
                      Corregir ({trainingFb.bestMove?.san || trainingFb.san})
                    </span>
                  </button>
                )}
              </div>
            )}

            {/* Bottom Player / Coop Team Bar */}
            {isCoop ? renderCoopTeamBar() : renderVersusPlayerBar(mySlot, myColor)}
          </div>
        </section>

        {/* Right Tactical Sidebar (Controls + Move Log + Live Chat) */}
        <aside
          className={`w-full lg:w-[380px] xl:w-[410px] min-h-0 flex-col pixel-panel overflow-hidden shrink-0 ${
            mobileTab === 'board' ? 'hidden lg:flex' : 'flex flex-1 lg:flex-none'
          }`}
        >
          {/* Room Header */}
          <div className="px-3.5 py-2.5 border-b-2 border-[#2D293D] bg-[#171520] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              {isSolo ? (
                <span
                  className={`text-xs font-semibold ${
                    isMittens
                      ? 'text-[#FF8590]'
                      : isTraining
                        ? 'text-[#54F0FF]'
                        : 'text-[#E5A93B]'
                  }`}
                >
                  {isMittens
                    ? 'Mittens · Modo Extremo'
                    : isTraining
                      ? `Entrenamiento · IA ${getDifficultyLabel(room.aiDifficulty)}`
                      : `${room.isChaosMode ? 'Caos Pixel' : '1 Jugador'} · IA ${getDifficultyLabel(room.aiDifficulty)}`}
                </span>
              ) : (
                <>
                  <span className="text-xs text-[#9C95AD]">Sala</span>
                  <button
                    type="button"
                    onClick={() => copyToClipboard('code')}
                    title="Copiar código de sala"
                    className="font-mono-tabular text-sm font-bold tracking-widest text-[#E5A93B] hover:text-[#FFF1B8] flex items-center gap-1.5"
                  >
                    <span>{room.code}</span>
                    {copiedType === 'code' ? (
                      <Check className="w-3.5 h-3.5 text-[#3FA86B]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 opacity-80" />
                    )}
                  </button>
                  <span className="text-[11px] text-[#9C95AD] whitespace-nowrap">
                    ·{' '}
                    {room.mode === 'editor'
                      ? room.isChaosMode
                        ? 'Caos Pixel'
                        : 'Personalizado'
                      : isCoop
                        ? 'Coop vs IA'
                        : '1 vs 1'}
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {!isSolo && (
                <button
                  type="button"
                  onClick={() => copyToClipboard('link')}
                  title="Copiar enlace de invitación"
                  className="p-1.5 bg-[#252232] hover:bg-[#312D42] border border-[#38334B] text-[#DCD5C9]"
                  aria-label="Copiar enlace de invitación"
                >
                  {copiedType === 'link' ? (
                    <Check className="w-3.5 h-3.5 text-[#3FA86B]" />
                  ) : (
                    <Link2 className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
              {onOpenAchievements && (
                <button
                  type="button"
                  onClick={onOpenAchievements}
                  title="Ver logros"
                  aria-label="Ver logros"
                  className="p-1.5 bg-[#252232] hover:bg-[#312D42] border border-[#38334B] text-[#E5A93B]"
                >
                  <Trophy className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={onToggleMute}
                title={muted ? 'Activar sonido' : 'Silenciar sonido'}
                aria-label={muted ? 'Activar sonido' : 'Silenciar sonido'}
                className="p-1.5 bg-[#252232] hover:bg-[#312D42] border border-[#38334B] text-[#DCD5C9]"
              >
                {muted ? (
                  <VolumeX className="w-3.5 h-3.5 text-[#9C95AD]" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5 text-[#E5A93B]" />
                )}
              </button>
              <button
                type="button"
                onClick={onLeaveRoom}
                title="Salir de la sala"
                aria-label="Salir de la sala"
                className="p-1.5 bg-[#252232] hover:bg-[#3B2128] border border-[#38334B] text-[#DCD5C9]"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Match Actions Row */}
          {room.status === 'playing' && (
            <div className="px-3 py-2 border-b border-[#282436] bg-[#191722] flex items-center justify-between gap-2 shrink-0">
              {confirmResign ? (
                <div className="flex items-center justify-between w-full gap-2">
                  <span className="text-xs text-[#FFD6D9] font-medium">
                    ¿Confirmas abandonar?
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmResign(false);
                        onResign();
                      }}
                      className="pixel-btn bg-[#D94854] text-white px-2.5 py-1 text-xs font-bold"
                    >
                      Sí, rendirse
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmResign(false)}
                      className="pixel-btn bg-[#2C283C] text-[#E6DFD3] px-2.5 py-1 text-xs"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {!isAiMode && (
                    <button
                      type="button"
                      onClick={onOfferDraw}
                      disabled={room.drawOfferFrom === myColor}
                      className="flex-1 py-1.5 px-2.5 bg-[#242131] hover:bg-[#2F2B40] disabled:opacity-50 border border-[#36324A] text-xs font-medium text-[#E2DBD0] flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <Handshake className="w-3.5 h-3.5 text-[#E5A93B]" />
                      <span>
                        {room.drawOfferFrom === myColor
                          ? 'Tablas enviadas'
                          : 'Ofrecer Tablas'}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setConfirmResign(true)}
                    className="flex-1 py-1.5 px-2.5 bg-[#242131] hover:bg-[#382127] border border-[#36324A] text-xs font-medium text-[#E2DBD0] flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <Flag className="w-3.5 h-3.5 text-[#D94854]" />
                    <span>
                      {isCoop
                        ? 'Rendirse (Equipo)'
                        : isTraining
                          ? 'Finalizar sesión'
                          : 'Rendirse'}
                    </span>
                  </button>
                </>
              )}
            </div>
          )}

          {/* Live Training Evaluation Card */}
          {isTraining && trainingFb && (
            <div
              className={`px-3 py-2.5 border-b-2 shrink-0 ${
                getTrainingQualityStyle(trainingFb.quality).cardClass
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1">
                <span
                  className={`px-1.5 py-0.5 border text-[10px] font-bold font-mono-tabular ${
                    getTrainingQualityStyle(trainingFb.quality).badgeClass
                  }`}
                >
                  {getTrainingQualityStyle(trainingFb.quality).label}
                </span>
                <span className="text-[11px] font-mono-tabular text-[#BFB8CE]">
                  Jugada: <strong className="text-[#FFF3D1]">{trainingFb.san}</strong>
                </span>
              </div>
              <p className="text-xs text-[#E6DFD3] leading-snug">
                {trainingFb.explanation}
              </p>
              {hasCorrectableError && trainingFb.bestMove && (
                <button
                  type="button"
                  onClick={() => onTrainingRetryMistake?.()}
                  className="mt-2 w-full py-1.5 px-2.5 bg-[#1B3A44] hover:bg-[#234C59] border border-[#54F0FF] text-[11px] font-bold text-[#E6FCFF] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Wand2 className="w-3.5 h-3.5 text-[#54F0FF]" />
                  <span>Corregir con {trainingFb.bestMove.san}</span>
                </button>
              )}
            </div>
          )}

          {/* Move History */}
          <div
            className={`${
              (isSolo && !showAiChat) || mobileTab === 'moves'
                ? 'flex-1 min-h-0 flex flex-col'
                : mobileTab === 'chat'
                  ? 'hidden lg:flex lg:flex-col lg:max-h-[168px]'
                  : 'flex flex-col max-h-[168px]'
            } ${isSolo && !showAiChat ? '' : 'border-b-2 border-[#2D293D]'} bg-[#16141D] shrink-0`}
          >
            <div className="px-3 py-1.5 border-b border-[#242131] flex items-center justify-between text-[11px] font-semibold text-[#9C95AD]">
              <span>Historial de jugadas</span>
              <span className="font-mono-tabular">{room.moves.length} mov.</span>
            </div>
            <div className="flex-1 overflow-y-auto pixel-scroll px-3 py-2">
              {movePairs.length === 0 ? (
                <p className="text-xs text-[#736C85] py-2 text-center">
                  Aún no hay movimientos.
                </p>
              ) : (
                <div className="space-y-1">
                  {movePairs.map((pair) => (
                    <div
                      key={pair.number}
                      className="grid grid-cols-[36px_1fr_1fr] items-center text-xs font-mono-tabular py-0.5 border-b border-[#201E2B]/60 last:border-none"
                    >
                      <span className="text-[#78718A]">{pair.number}.</span>
                      <span
                        title={pair.white?.actorName}
                        className="text-[#F2ECE1] font-medium truncate pr-1"
                      >
                        {pair.white?.san || ''}
                      </span>
                      <span
                        title={pair.black?.actorName}
                        className="text-[#C8C1D6] truncate"
                      >
                        {pair.black?.san || ''}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Integrated Real-Time Chat (Versus, Coop, Mittens & Coach Pixel Training modes) */}
          {(!isSolo || showAiChat) && (
            <div
              className={`flex-1 min-h-0 flex-col ${
                mobileTab === 'moves' ? 'hidden lg:flex' : 'flex'
              }`}
            >
              <div className="px-3 py-1.5 border-b border-[#242131] bg-[#171520] flex items-center justify-between text-[11px] font-semibold text-[#9C95AD] shrink-0">
                <span>
                  {isMittens
                    ? 'Chat con Mittens'
                    : isTraining
                      ? 'Chat con Coach Pixel'
                      : isCoop
                        ? 'Chat del equipo'
                        : 'Chat en tiempo real'}
                </span>
                <span
                  className={
                    isMittens
                      ? 'text-[#FF8590] font-medium'
                      : isTraining
                        ? 'text-[#54F0FF] font-medium'
                        : 'text-[#3FA86B] font-medium'
                  }
                >
                  {isMittens
                    ? 'Extremo'
                    : isTraining
                      ? 'Entrenador'
                      : 'En vivo'}
                </span>
              </div>
              <div className="flex-1 min-h-0">
                <ChatPanel
                  messages={room.chat}
                  mySeatIndex={mySeatIndex}
                  mode={room.mode}
                  typingUser={typingUser}
                  onSendMessage={onSendMessage}
                  onTypingChange={onTypingChange}
                />
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
