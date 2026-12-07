import React, { useEffect, useState } from 'react';
import { Lock, RotateCcw, Sparkles, X } from 'lucide-react';
import { pixelSfx } from '../audio/pixelSfx';
import {
  applyCustomMove,
  createCustomGameState,
  createEmptyCustomConfig,
  DEFAULT_CUSTOM_RULES,
  type CustomBoardConfig,
  type CustomCoord,
  type CustomGameState,
  type CustomPieceType,
} from '../shared/customChess';
import { CustomChessBoard } from './CustomChessBoard';

interface SecretSealModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSolved: () => void;
}

function createSealPuzzleConfig(): CustomBoardConfig {
  const cfg = createEmptyCustomConfig(4, 4, {
    ...DEFAULT_CUSTOM_RULES,
    winCondition: 'checkmate',
    allowCastling: false,
    knightJumpWalls: true,
  });

  cfg.tiles[0][1] = 'portal';
  cfg.tiles[0][2] = 'wall';
  cfg.tiles[1][0] = 'wall';
  cfg.tiles[1][1] = 'wall';
  cfg.tiles[3][3] = 'portal';

  cfg.pieces[0][0] = { color: 'b', type: 'k', hasMoved: true };
  cfg.pieces[2][2] = { color: 'w', type: 'b', hasMoved: true };
  cfg.pieces[3][0] = { color: 'w', type: 'k', hasMoved: true };
  cfg.pieces[3][2] = { color: 'w', type: 'r', hasMoved: true };

  return cfg;
}

export const SecretSealModal: React.FC<SecretSealModalProps> = ({
  isOpen,
  onClose,
  onSolved,
}) => {
  const [puzzleState, setPuzzleState] = useState<CustomGameState>(() =>
    createCustomGameState(createSealPuzzleConfig()),
  );
  const [feedback, setFeedback] = useState<string | null>(null);
  const [solved, setSolved] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setPuzzleState(createCustomGameState(createSealPuzzleConfig()));
      setFeedback(null);
      setSolved(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleReset = () => {
    setPuzzleState(createCustomGameState(createSealPuzzleConfig()));
    setFeedback(null);
    setSolved(false);
  };

  const handleMove = (
    from: CustomCoord,
    to: CustomCoord,
    promotion?: CustomPieceType,
  ) => {
    if (solved) return;
    const { ok, nextState } = applyCustomMove(puzzleState, {
      from,
      to,
      promotion,
    });
    if (!ok) return;

    setPuzzleState(nextState);

    if (nextState.status === 'finished' && nextState.winner === 'w') {
      setSolved(true);
      setFeedback('¡Sello roto! Desbloqueaste Ajedrez Caos Pixel.');
      pixelSfx.playAchievement();
      window.setTimeout(() => {
        onSolved();
        onClose();
      }, 950);
    } else {
      pixelSfx.playMove();
      setFeedback('No es jaque mate en 1 jugada. Inténtalo de nuevo.');
      window.setTimeout(() => {
        setPuzzleState(createCustomGameState(createSealPuzzleConfig()));
        setFeedback(null);
      }, 850);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Acertijo del Sello Secreto"
      className="fixed inset-0 z-50 bg-[#0B0A10]/85 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="pixel-panel border-[#9B5DE5] w-full max-w-sm p-4 space-y-3 animate-pixel-pop"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 bg-[#221733] border-2 border-[#9B5DE5] flex items-center justify-center shrink-0">
              {solved ? (
                <Sparkles className="w-4 h-4 text-[#D6B4FF]" />
              ) : (
                <Lock className="w-4 h-4 text-[#E5A93B]" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="font-pixel text-xs sm:text-sm text-[#FFF3D1] leading-none">
                SELLO DEL CAOS
              </h2>
              <p className="text-[11px] text-[#C5B3DF] mt-1">
                Mate en 1 jugada para abrir el modo secreto
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar sello secreto"
            className="p-1.5 bg-[#252232] hover:bg-[#312D42] border border-[#38334B] text-[#E6DFD3]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-w-[260px] mx-auto">
          <CustomChessBoard
            gameState={puzzleState}
            perspective="w"
            canMove={!solved && puzzleState.turn === 'w'}
            onMove={handleMove}
          />
        </div>

        <p className="text-[11px] text-[#B5AEC4] text-center leading-snug">
          Pista: los bloques morados son portales que conectan sus extremos.
        </p>

        {feedback && (
          <div
            role="status"
            className={`px-3 py-2 border text-xs font-medium text-center ${
              solved
                ? 'bg-[#1D3326] border-[#3FA86B] text-[#B8FFE0]'
                : 'bg-[#352028] border-[#D94854] text-[#FFD6D9]'
            }`}
          >
            {feedback}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={handleReset}
            className="pixel-btn bg-[#252233] text-[#E6DFD3] px-3 py-1.5 text-xs font-medium flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reiniciar</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="pixel-btn bg-[#2C283E] text-[#FFF3D1] px-3 py-1.5 text-xs font-semibold"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
