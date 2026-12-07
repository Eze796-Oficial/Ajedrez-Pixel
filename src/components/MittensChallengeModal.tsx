import React, { useEffect, useState } from 'react';
import { ArrowRight, Flame, Skull, X } from 'lucide-react';
import type { ColorPreference, TimeControlMinutes } from '../shared/types';
import { PixelMittensAvatar, PixelPiece } from './PixelPieces';

interface MittensChallengeModalProps {
  isOpen: boolean;
  onClose: () => void;
  playerName: string;
  onPlayerNameChange: (name: string) => void;
  isConnected: boolean;
  isConnecting: boolean;
  errorMessage: string | null;
  onChallengeMittens: (
    playerName: string,
    preferredColor: ColorPreference,
    timeControlMinutes: TimeControlMinutes,
  ) => void;
}

const TIME_OPTIONS: { value: TimeControlMinutes; label: string }[] = [
  { value: 3, label: '3 min' },
  { value: 5, label: '5 min' },
  { value: 10, label: '10 min' },
  { value: 0, label: 'Sin reloj' },
];

export const MittensChallengeModal: React.FC<MittensChallengeModalProps> = ({
  isOpen,
  onClose,
  playerName,
  onPlayerNameChange,
  isConnected,
  isConnecting,
  errorMessage,
  onChallengeMittens,
}) => {
  const [preferredColor, setPreferredColor] = useState<ColorPreference>('w');
  const [timeControl, setTimeControl] = useState<TimeControlMinutes>(5);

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
    onChallengeMittens(safeName, preferredColor, timeControl);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Desafío Secreto: Mittens Modo Extremo"
      className="fixed inset-0 z-50 bg-[#0B0A10]/88 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        className="pixel-panel border-[#D94854] w-full max-w-md max-h-[92dvh] overflow-y-auto p-4 sm:p-5 space-y-4 animate-pixel-pop"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-14 h-14 bg-[#1E1016] border-2 border-[#D94854] p-1.5 shadow-[0_4px_0_0_#0C0B10] shrink-0">
              <PixelMittensAvatar intense className="w-full h-full" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h2 className="font-pixel text-sm sm:text-base text-[#FFE0E3] leading-none">
                  MITTENS
                </h2>
                <span className="px-1.5 py-0.5 bg-[#D94854] text-[#FFF8F8] font-pixel text-[9px] flex items-center gap-1">
                  <Flame className="w-2.5 h-2.5" />
                  <span>EXTREMO</span>
                </span>
              </div>
              <p className="text-[11px] text-[#E6B3BA] mt-1.5 leading-snug italic">
                &ldquo;Miau... ¿seguro que quieres jugar conmigo? Me como a tus reyes antes de mi siesta.&rdquo;
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar desafío de Mittens"
            className="p-1.5 bg-[#252232] hover:bg-[#312D42] border border-[#38334B] text-[#E6DFD3] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-2.5 bg-[#26141B] border border-[#732A34] flex items-center gap-2 text-xs text-[#F5C6CB]">
          <Skull className="w-4 h-4 text-[#FF6B78] shrink-0" />
          <span>
            IA oculta de élite: apertura maestra, cálculo táctico profundo y cero piedad.
          </span>
        </div>

        <div>
          <label
            htmlFor="mittens-player-name"
            className="block text-xs font-semibold text-[#D6CFC2] mb-1.5"
          >
            Tu nombre
          </label>
          <input
            id="mittens-player-name"
            type="text"
            maxLength={18}
            value={playerName}
            onChange={(e) => onPlayerNameChange(e.target.value)}
            placeholder="Ej. Caballero99"
            className="w-full bg-[#14131B] border-2 border-[#343047] focus:border-[#D94854] focus:outline-none px-3 py-2 text-sm text-[#F2ECE1] placeholder-[#716A82]"
          />
        </div>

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
                className={`py-2 px-2 border-2 text-xs font-medium flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  preferredColor === opt.id
                    ? 'bg-[#361B23] border-[#D94854] text-[#FFE8EB]'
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
                    ? 'bg-[#361B23] border-[#D94854] text-[#FFE8EB]'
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
          className="pixel-btn w-full py-3 px-4 font-pixel text-sm bg-[#D94854] text-[#FFF8F8] flex items-center justify-center gap-2"
        >
          <span>
            {!isConnected
              ? 'Conectando al servidor...'
              : isConnecting
                ? 'Entrando...'
                : 'Desafiar a Mittens'}
          </span>
          <ArrowRight className="w-4 h-4 shrink-0" />
        </button>
      </form>
    </div>
  );
};
