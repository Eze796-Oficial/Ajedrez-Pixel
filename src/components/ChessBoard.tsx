import React, { useMemo, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import type { PieceColor, TrainingSuggestedMove } from '../shared/types';
import { PixelPiece, type PieceType } from './PixelPieces';

interface ChessBoardProps {
  fen: string;
  playerColor: PieceColor;
  turn: PieceColor;
  canMove: boolean;
  inCheck: boolean;
  lastMove: { from: string; to: string } | null;
  suggestedMove?: TrainingSuggestedMove | null;
  onMove: (from: string, to: string, promotion?: 'q' | 'r' | 'b' | 'n') => void;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

export const ChessBoard: React.FC<ChessBoardProps> = ({
  fen,
  playerColor,
  turn,
  canMove,
  inCheck,
  lastMove,
  suggestedMove = null,
  onMove,
}) => {
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [dragFrom, setDragFrom] = useState<Square | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: Square;
    to: Square;
  } | null>(null);

  const chess = useMemo(() => {
    const instance = new Chess();
    try {
      instance.load(fen);
    } catch {
      // Fallback to default board if FEN invalid
    }
    return instance;
  }, [fen]);

  const isMyTurn = canMove;

  const legalTargets = useMemo(() => {
    const activeSquare = dragFrom ?? selectedSquare;
    if (!activeSquare || !isMyTurn) return new Map<Square, { isCapture: boolean; isPromotion: boolean }>();
    const moves = chess.moves({ square: activeSquare, verbose: true });
    const map = new Map<Square, { isCapture: boolean; isPromotion: boolean }>();
    for (const m of moves) {
      map.set(m.to, {
        isCapture: Boolean(m.captured) || m.flags.includes('e'),
        isPromotion: Boolean(m.promotion),
      });
    }
    return map;
  }, [chess, selectedSquare, dragFrom, isMyTurn]);

  const orderedRanks = useMemo(
    () => (playerColor === 'w' ? [...RANKS] : [...RANKS].reverse()),
    [playerColor],
  );
  const orderedFiles = useMemo(
    () => (playerColor === 'w' ? [...FILES] : [...FILES].reverse()),
    [playerColor],
  );

  const tryCommitMove = (from: Square, to: Square) => {
    const moves = chess.moves({ square: from, verbose: true });
    const matching = moves.filter((m) => m.to === to);
    if (matching.length === 0) return false;

    const needsPromotion = matching.some((m) => Boolean(m.promotion));
    if (needsPromotion) {
      setPendingPromotion({ from, to });
      setSelectedSquare(null);
      setDragFrom(null);
      return true;
    }

    onMove(from, to);
    setSelectedSquare(null);
    setDragFrom(null);
    return true;
  };

  const handleSquareClick = (sq: Square) => {
    if (!isMyTurn) return;

    if (selectedSquare === sq) {
      setSelectedSquare(null);
      return;
    }

    if (selectedSquare && legalTargets.has(sq)) {
      tryCommitMove(selectedSquare, sq);
      return;
    }

    const piece = chess.get(sq);
    if (piece && piece.color === playerColor) {
      setSelectedSquare(sq);
    } else {
      setSelectedSquare(null);
    }
  };

  const handleDragStart = (sq: Square, e: React.DragEvent<HTMLButtonElement>) => {
    if (!isMyTurn) {
      e.preventDefault();
      return;
    }
    const piece = chess.get(sq);
    if (!piece || piece.color !== playerColor) {
      e.preventDefault();
      return;
    }
    setDragFrom(sq);
    setSelectedSquare(sq);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', sq);
  };

  const handleDrop = (targetSq: Square, e: React.DragEvent<HTMLButtonElement>) => {
    e.preventDefault();
    const fromSq = (dragFrom || (e.dataTransfer.getData('text/plain') as Square)) ?? null;
    setDragFrom(null);
    if (!fromSq || !isMyTurn || fromSq === targetSq) return;
    tryCommitMove(fromSq, targetSq);
  };

  const board = chess.board();

  return (
    <div className="relative select-none">
      {/* Outer pixel-art wooden & obsidian board frame */}
      <div className="p-2 sm:p-3 bg-[#262331] border-2 border-[#3E3950] shadow-[inset_0_2px_0_0_#3A354B,0_8px_0_0_#0B0A10]">
        <div className="relative grid grid-cols-8 aspect-square w-full border-2 border-[#0E0D14]">
          {orderedRanks.map((rank, rIdx) => {
            const boardRowIndex = RANKS.indexOf(rank);
            return orderedFiles.map((file, fIdx) => {
              const boardColIndex = FILES.indexOf(file);
              const sq = `${file}${rank}` as Square;
              const isLight = (boardRowIndex + boardColIndex) % 2 === 0;
              const cell = board[boardRowIndex]?.[boardColIndex] ?? null;

              const isSelected = selectedSquare === sq;
              const isLastFrom = lastMove?.from === sq;
              const isLastTo = lastMove?.to === sq;
              const isSuggestedFrom = suggestedMove?.from === sq;
              const isSuggestedTo = suggestedMove?.to === sq;
              const targetMeta = legalTargets.get(sq);
              const isCheckedKing =
                inCheck && cell?.type === 'k' && cell?.color === turn;

              let squareBg = isLight ? 'bg-[#E2D4B7]' : 'bg-[#5A6B57]';
              if (isLastFrom || isLastTo) {
                squareBg = isLight ? 'bg-[#E7C97E]' : 'bg-[#868B4C]';
              }
              if (isSuggestedFrom || isSuggestedTo) {
                squareBg = isLight ? 'bg-[#8EE5EA]' : 'bg-[#2C7B88]';
              }
              if (isSelected) {
                squareBg = isLight ? 'bg-[#F3D783]' : 'bg-[#A19649]';
              }

              const showRankLabel = fIdx === 0;
              const showFileLabel = rIdx === 7;
              const coordColor = isLight ? 'text-[#5A6B57]' : 'text-[#E2D4B7]';

              const canDrag = Boolean(isMyTurn && cell && cell.color === playerColor);

              return (
                <button
                  key={sq}
                  type="button"
                  draggable={canDrag}
                  onClick={() => handleSquareClick(sq)}
                  onDragStart={(e) => handleDragStart(sq, e)}
                  onDragOver={(e) => {
                    if (isMyTurn && dragFrom) e.preventDefault();
                  }}
                  onDrop={(e) => handleDrop(sq, e)}
                  onDragEnd={() => setDragFrom(null)}
                  aria-label={`Casilla ${sq}${cell ? `, ${cell.color === 'w' ? 'blanca' : 'negra'}` : ''}`}
                  className={`relative flex items-center justify-center aspect-square p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A93B] focus-visible:z-20 transition-colors duration-100 ${squareBg} ${
                    canDrag ? 'cursor-grab active:cursor-grabbing' : isMyTurn && targetMeta ? 'cursor-pointer' : 'cursor-default'
                  } ${isCheckedKing ? 'animate-check-flash bg-[#9E3535]!' : ''}`}
                >
                  {/* Rank & File coordinates */}
                  {showRankLabel && (
                    <span
                      className={`absolute top-0.5 left-1 font-mono-tabular text-[10px] leading-none font-bold pointer-events-none opacity-80 ${coordColor}`}
                    >
                      {rank}
                    </span>
                  )}
                  {showFileLabel && (
                    <span
                      className={`absolute bottom-0.5 right-1 font-mono-tabular text-[10px] leading-none font-bold pointer-events-none opacity-80 ${coordColor}`}
                    >
                      {file}
                    </span>
                  )}

                  {/* Coach Pixel suggested move border */}
                  {(isSuggestedFrom || isSuggestedTo) && (
                    <span
                      aria-hidden="true"
                      className={`absolute inset-0 pointer-events-none z-10 border-2 ${
                        isSuggestedTo ? 'border-[#54F0FF] animate-pulse' : 'border-dashed border-[#A6FAFF]'
                      }`}
                    />
                  )}

                  {/* Selected pixel corner highlight */}
                  {isSelected && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-0 border-2 border-[#FFF1B8] pointer-events-none z-10"
                    />
                  )}

                  {/* Legal move pip (empty square) */}
                  {targetMeta && !targetMeta.isCapture && (
                    <span
                      aria-hidden="true"
                      className="w-3 h-3 sm:w-3.5 sm:h-3.5 bg-[#14131A]/35 border border-[#FFF6DE]/40 pointer-events-none z-10"
                    />
                  )}

                  {/* Legal capture pixel corner brackets */}
                  {targetMeta && targetMeta.isCapture && (
                    <span aria-hidden="true" className="absolute inset-0.5 pointer-events-none z-20">
                      <span className="absolute top-0 left-0 w-2.5 h-2.5 border-t-[3px] border-l-[3px] border-[#D94854]" />
                      <span className="absolute top-0 right-0 w-2.5 h-2.5 border-t-[3px] border-r-[3px] border-[#D94854]" />
                      <span className="absolute bottom-0 left-0 w-2.5 h-2.5 border-b-[3px] border-l-[3px] border-[#D94854]" />
                      <span className="absolute bottom-0 right-0 w-2.5 h-2.5 border-b-[3px] border-r-[3px] border-[#D94854]" />
                    </span>
                  )}

                  {/* Piece sprite */}
                  {cell && (
                    <div className="w-[84%] h-[84%] flex items-center justify-center transition-transform duration-150 ease-out">
                      <PixelPiece type={cell.type as PieceType} color={cell.color} />
                    </div>
                  )}
                </button>
              );
            });
          })}
        </div>
      </div>

      {/* Pawn Promotion Picker */}
      {pendingPromotion && (
        <div
          className="absolute inset-0 z-30 flex items-center justify-center bg-[#0C0B10]/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Elegir promoción de peón"
        >
          <div className="pixel-panel p-4 max-w-xs w-full animate-pixel-pop">
            <p className="font-pixel text-sm text-[#E5A93B] text-center mb-3">
              Promover peón
            </p>
            <div className="grid grid-cols-4 gap-2">
              {(['q', 'r', 'b', 'n'] as const).map((promo) => {
                const labels: Record<typeof promo, string> = {
                  q: 'Reina',
                  r: 'Torre',
                  b: 'Alfil',
                  n: 'Caballo',
                };
                return (
                  <button
                    key={promo}
                    type="button"
                    onClick={() => {
                      onMove(pendingPromotion.from, pendingPromotion.to, promo);
                      setPendingPromotion(null);
                    }}
                    className="pixel-btn bg-[#2B283A] hover:bg-[#38344C] p-2 flex flex-col items-center gap-1.5"
                  >
                    <div className="w-10 h-10">
                      <PixelPiece type={promo} color={playerColor} />
                    </div>
                    <span className="text-[11px] font-medium text-[#F2ECE1]">
                      {labels[promo]}
                    </span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setPendingPromotion(null)}
              className="mt-3 w-full py-1.5 text-xs text-[#A39CB3] hover:text-[#F2ECE1] transition-colors"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
