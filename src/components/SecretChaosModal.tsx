import React, { useEffect, useState } from 'react';
import { ArrowRight, Bot, Flame, Globe, Lock, Sparkles, X } from 'lucide-react';
import type { ChaosVariant } from '../shared/customChess';
import type {
  AiDifficulty,
  ColorPreference,
  TimeControlMinutes,
} from '../shared/types';
import { PixelPiece } from './PixelPieces';

interface SecretChaosModalProps {
  isOpen: boolean;
  onClose: () => void;
  playerName: string;
  onPlayerNameChange: (name: string) => void;
  isConnected: boolean;
  isConnecting: boolean;
  errorMessage: string | null;
  onLaunchChaosMode: (
    playerName: string,
    variant: ChaosVariant,
    playMode: 'solo' | 'online',
    aiDifficulty: AiDifficulty,
    preferredColor: ColorPreference,
    timeControlMinutes: TimeControlMinutes,
    isPublic: boolean,
  ) => void;
}

const AI_DIFFICULTIES: { value: AiDifficulty; label: string }[] = [
  { value: 'easy', label: 'Fácil' },
  { value: 'medium', label: 'Medio' },
  { value: 'hard', label: 'Difícil' },
];

const TIME_OPTIONS: { value: TimeControlMinutes; label: string }[] = [
  { value: 5, label: '5 min' },
  { value: 10, label: '10 min' },
  { value: 15, label: '15 min' },
  { value: 0, label: 'Sin reloj' },
];

const CHAOS_VARIANTS: {
  id: ChaosVariant;
  title: string;
  desc: string;
}[] = [
  {
    id: 'storm',
    title: 'Tormenta Caótica',
    desc: 'Hielo, trampas, forjas y ruleta de piezas en cada jugada.',
  },
  {
    id: 'siege',
    title: 'Asedio Demoledor',
    desc: 'Muros destructibles, forjas reales y clonación al capturar.',
  },
  {
    id: 'gold_rush',
    title: 'Fiebre Dorada',
    desc: 'Doble Meta Real central protegida por hielo y trampas.',
  },
];

export const SecretChaosModal: React.FC<SecretChaosModalProps> = ({
  isOpen,
  onClose,
  playerName,
  onPlayerNameChange,
  isConnected,
  isConnecting,
  errorMessage,
  onLaunchChaosMode,
}) => {
  const [chaosVariant, setChaosVariant] = useState<ChaosVariant>('storm');
  const [chaosPlayMode, setChaosPlayMode] = useState<'solo' | 'online'>('solo');
  const [aiDifficulty, setAiDifficulty] = useState<AiDifficulty>('medium');
  const [preferredColor, setPreferredColor] = useState<ColorPreference>('w');
  const [timeControl, setTimeControl] = useState<TimeControlMinutes>(10);
  const [isPublicRoom, setIsPublicRoom] = useState(true);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const safeName = playerName.trim() || 'Jugador';
    onLaunchChaosMode(
      safeName,
      chaosVariant,
      chaosPlayMode,
      aiDifficulty,
      preferredColor,
      timeControl,
      isPublicRoom,
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Menú secreto Ajedrez Caos Pixel"
      className="fixed inset-0 z-50 bg-[#0B0A10]/85 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        className="pixel-panel border-[#9B5DE5] w-full max-w-md max-h-[92dvh] overflow-y-auto p-4 sm:p-5 space-y-3.5 animate-pixel-pop"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 bg-[#221733] border-2 border-[#9B5DE5] flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4 text-[#D6B4FF]" />
            </div>
            <div className="min-w-0">
              <h2 className="font-pixel text-xs sm:text-sm text-[#E9D8FF] leading-none">
                AJEDREZ CAOS PIXEL
              </h2>
              <p className="text-[11px] text-[#C5B3DF] mt-1">
                Modo secreto · Reglas extremas y bloques especiales
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar menú secreto"
            className="p-1.5 bg-[#252232] hover:bg-[#312D42] border border-[#38334B] text-[#E6DFD3] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div>
          <label
            htmlFor="chaos-player-name-input"
            className="block text-xs font-semibold text-[#D6CFC2] mb-1.5"
          >
            Tu nombre
          </label>
          <input
            id="chaos-player-name-input"
            type="text"
            maxLength={18}
            value={playerName}
            onChange={(e) => onPlayerNameChange(e.target.value)}
            placeholder="Ej. Caballero99"
            className="w-full bg-[#14131B] border-2 border-[#343047] focus:border-[#9B5DE5] focus:outline-none px-3 py-2 text-sm text-[#F2ECE1] placeholder-[#716A82]"
          />
        </div>

        {/* Chaos Variant Selector */}
        <div>
          <span className="block text-xs font-semibold text-[#D6CFC2] mb-1.5">
            Variante del Caos
          </span>
          <div className="space-y-1.5">
            {CHAOS_VARIANTS.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setChaosVariant(v.id)}
                className={`w-full p-2 border-2 text-left transition-colors ${
                  chaosVariant === v.id
                    ? 'bg-[#2B1F3E] border-[#9B5DE5] text-[#FFF3D1]'
                    : 'bg-[#16141E] border-[#2E2A3F] text-[#B0A8C0] hover:border-[#494362]'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <Flame className="w-3.5 h-3.5 text-[#D6B4FF] shrink-0" />
                  <span>{v.title}</span>
                </div>
                <p className="text-[11px] text-[#9E97B0] mt-0.5 leading-tight">
                  {v.desc}
                </p>
              </button>
            ))}
          </div>
        </div>

        {/* Play Solo vs AI or Online */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setChaosPlayMode('solo')}
            className={`py-1.5 px-2.5 border-2 text-xs font-medium flex items-center justify-center gap-1.5 whitespace-nowrap ${
              chaosPlayMode === 'solo'
                ? 'bg-[#2B1F3E] border-[#9B5DE5] text-[#FFF3D1]'
                : 'bg-[#16141E] border-[#2E2A3F] text-[#B0A8C0]'
            }`}
          >
            <Bot className="w-3.5 h-3.5 text-[#D6B4FF] shrink-0" />
            <span>1 Jugador vs IA</span>
          </button>
          <button
            type="button"
            onClick={() => setChaosPlayMode('online')}
            className={`py-1.5 px-2.5 border-2 text-xs font-medium flex items-center justify-center gap-1.5 whitespace-nowrap ${
              chaosPlayMode === 'online'
                ? 'bg-[#2B1F3E] border-[#9B5DE5] text-[#FFF3D1]'
                : 'bg-[#16141E] border-[#2E2A3F] text-[#B0A8C0]'
            }`}
          >
            <Globe className="w-3.5 h-3.5 text-[#3FA86B] shrink-0" />
            <span>Duelo Online</span>
          </button>
        </div>

        {chaosPlayMode === 'solo' ? (
          <div>
            <span className="flex items-center gap-1.5 text-xs font-semibold text-[#D6CFC2] mb-1.5">
              <Bot className="w-3.5 h-3.5 text-[#D6B4FF]" />
              <span>Dificultad de la IA</span>
            </span>
            <div className="grid grid-cols-3 gap-2">
              {AI_DIFFICULTIES.map((diff) => (
                <button
                  key={diff.value}
                  type="button"
                  onClick={() => setAiDifficulty(diff.value)}
                  className={`py-1.5 px-2.5 border-2 text-xs font-medium transition-colors whitespace-nowrap ${
                    aiDifficulty === diff.value
                      ? 'bg-[#2B1F3E] border-[#9B5DE5] text-[#FFF3D1]'
                      : 'bg-[#16141E] border-[#2E2A3F] text-[#B0A8C0] hover:border-[#494362]'
                  }`}
                >
                  {diff.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setIsPublicRoom(true)}
              className={`py-1.5 px-2.5 border-2 text-xs font-medium flex items-center justify-center gap-1.5 whitespace-nowrap ${
                isPublicRoom
                  ? 'bg-[#2B1F3E] border-[#9B5DE5] text-[#FFF3D1]'
                  : 'bg-[#16141E] border-[#2E2A3F] text-[#B0A8C0]'
              }`}
            >
              <Globe className="w-3.5 h-3.5 text-[#3FA86B] shrink-0" />
              <span>Pública + Código</span>
            </button>
            <button
              type="button"
              onClick={() => setIsPublicRoom(false)}
              className={`py-1.5 px-2.5 border-2 text-xs font-medium flex items-center justify-center gap-1.5 whitespace-nowrap ${
                !isPublicRoom
                  ? 'bg-[#2B1F3E] border-[#9B5DE5] text-[#FFF3D1]'
                  : 'bg-[#16141E] border-[#2E2A3F] text-[#B0A8C0]'
              }`}
            >
              <Lock className="w-3.5 h-3.5 text-[#D6B4FF] shrink-0" />
              <span>Privada (código)</span>
            </button>
          </div>
        )}

        <div>
          <span className="block text-xs font-semibold text-[#D6CFC2] mb-1.5">
            Color de tus piezas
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
                className={`py-1.5 px-2 border-2 text-xs font-medium flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  preferredColor === opt.id
                    ? 'bg-[#2B1F3E] border-[#9B5DE5] text-[#FFF3D1]'
                    : 'bg-[#16141E] border-[#2E2A3F] text-[#B0A8C0]'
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

        <div>
          <span className="block text-xs font-semibold text-[#D6CFC2] mb-1.5">
            Ritmo de reloj
          </span>
          <div className="grid grid-cols-4 gap-1.5">
            {TIME_OPTIONS.map((t) => (
              <button
                key={t.value}
                type="button"
                onClick={() => setTimeControl(t.value)}
                className={`py-1.5 px-2 border-2 text-xs font-mono-tabular font-semibold transition-colors whitespace-nowrap ${
                  timeControl === t.value
                    ? 'bg-[#2B1F3E] border-[#9B5DE5] text-[#FFF3D1]'
                    : 'bg-[#16141E] border-[#2E2A3F] text-[#B0A8C0] hover:border-[#494362]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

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
          disabled={!isConnected || isConnecting}
          className="pixel-btn w-full py-3 px-4 font-pixel text-sm bg-[#9B5DE5] text-[#FFF8FF] flex items-center justify-center gap-2"
        >
          <span>
            {!isConnected
              ? 'Conectando al servidor...'
              : isConnecting
                ? 'Entrando...'
                : chaosPlayMode === 'solo'
                  ? 'Desatar Caos vs IA'
                  : 'Crear Sala Caos Online'}
          </span>
          <ArrowRight className="w-4 h-4 shrink-0" />
        </button>
      </form>
    </div>
  );
};
