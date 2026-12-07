import React, { useMemo, useState } from 'react';
import type { PieceColor } from '../shared/types';
import {
  formatCustomSquare,
  getLegalCustomMoves,
  isWalkableTile,
  type CustomCoord,
  type CustomGameState,
  type CustomPieceType,
} from '../shared/customChess';
import { PixelPiece, type PieceType } from './PixelPieces';

interface CustomChessBoardProps {
  gameState: CustomGameState;
  perspective: PieceColor;
  canMove: boolean;
  onMove: (from: CustomCoord, to: CustomCoord, promotion?: CustomPieceType) => void;
}

export const CustomChessBoard: React.FC<CustomChessBoardProps> = ({
  gameState,
  perspective,
  canMove,
  onMove,
}) => {
  const { config, turn, inCheck, lastMove } = gameState;
  const [selected, setSelected] = useState<CustomCoord | null>(null);
  const [pendingPromo, setPendingPromo] = useState<{
    from: CustomCoord;
    to: CustomCoord;
  } | null>(null);

  const legalMoves = useMemo(() => {
    if (!canMove) return [];
    return getLegalCustomMoves(config, turn);
  }, [canMove, config, turn]);

  const targetsForSelected = useMemo(() => {
    const map = new Map<string, { isCapture: boolean; hasPromo: boolean }>();
    if (!selected || !canMove) return map;
    for (const m of legalMoves) {
      if (m.from.r === selected.r && m.from.c === selected.c) {
        map.set(`${m.to.r}-${m.to.c}`, {
          isCapture: Boolean(m.isCapture),
          hasPromo: Boolean(m.promotion),
        });
      }
    }
    return map;
  }, [selected, canMove, legalMoves]);

  const rowOrder = useMemo(() => {
    const arr = Array.from({ length: config.rows }, (_, i) => i);
    return perspective === 'w' ? arr : arr.reverse();
  }, [config.rows, perspective]);

  const colOrder = useMemo(() => {
    const arr = Array.from({ length: config.cols }, (_, i) => i);
    return perspective === 'w' ? arr : arr.reverse();
  }, [config.cols, perspective]);

  const handleSquareClick = (r: number, c: number) => {
    if (!canMove) return;
    const key = `${r}-${c}`;
    const targetInfo = targetsForSelected.get(key);
    if (!isWalkableTile(config.tiles[r][c]) && !(selected && targetInfo)) {
      setSelected(null);
      return;
    }

    if (selected && selected.r === r && selected.c === c) {
      setSelected(null);
      return;
    }

    if (selected && targetInfo) {
      if (targetInfo.hasPromo) {
        setPendingPromo({ from: selected, to: { r, c } });
        setSelected(null);
        return;
      }
      onMove(selected, { r, c });
      setSelected(null);
      return;
    }

    const piece = config.pieces[r][c];
    if (piece && piece.color === turn) {
      setSelected({ r, c });
    } else {
      setSelected(null);
    }
  };

  return (
    <div className="relative select-none w-full">
      <div className="p-2 sm:p-3 bg-[#262331] border-2 border-[#3E3950] shadow-[inset_0_2px_0_0_#3A354B,0_8px_0_0_#0B0A10]">
        <div
          className="grid w-full border-2 border-[#0E0D14] bg-[#100F16]"
          style={{
            gridTemplateColumns: `repeat(${config.cols}, minmax(0, 1fr))`,
          }}
        >
          {rowOrder.map((r) =>
            colOrder.map((c) => {
              const tile = config.tiles[r][c];
              const piece = config.pieces[r][c];
              const isLight = (r + c) % 2 === 0;

              if (tile === 'void') {
                return (
                  <div
                    key={`${r}-${c}`}
                    aria-label={`Vacío ${formatCustomSquare(config.rows, r, c)}`}
                    className="aspect-square bg-[#100F16] border border-[#191722]/60"
                  />
                );
              }

              const targetMeta = targetsForSelected.get(`${r}-${c}`);

              if (tile === 'wall') {
                if (targetMeta) {
                  return (
                    <button
                      key={`${r}-${c}`}
                      type="button"
                      onClick={() => handleSquareClick(r, c)}
                      aria-label={`Demoler muro ${formatCustomSquare(config.rows, r, c)}`}
                      className="relative aspect-square bg-[#4A2E2B] border-2 border-[#E5A93B] shadow-[inset_2px_2px_0_0_#6B423D,inset_-2px_-2px_0_0_#291817] flex items-center justify-center p-1.5 cursor-pointer hover:brightness-115 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A93B]"
                    >
                      <div className="w-full h-full border border-[#E5A93B]/60 bg-[#3B2321] grid grid-cols-2 gap-0.5 p-0.5 opacity-85">
                        <span className="bg-[#5A3632]" />
                        <span className="bg-[#452825]" />
                        <span className="bg-[#452825]" />
                        <span className="bg-[#5A3632]" />
                      </div>
                      <span
                        aria-hidden="true"
                        className="absolute w-2.5 h-2.5 sm:w-3 sm:h-3 bg-[#E5A93B]/90 border border-[#14131A] pointer-events-none z-10"
                      />
                    </button>
                  );
                }
                return (
                  <div
                    key={`${r}-${c}`}
                    aria-label={`Muro ${formatCustomSquare(config.rows, r, c)}`}
                    className="aspect-square bg-[#2D2A3B] border border-[#14131A] shadow-[inset_2px_2px_0_0_#46415C,inset_-2px_-2px_0_0_#1A1824] flex items-center justify-center p-1.5"
                  >
                    <div className="w-full h-full border border-[#3E3952] bg-[#242130] grid grid-cols-2 gap-0.5 p-0.5 opacity-80">
                      <span className="bg-[#363147]" />
                      <span className="bg-[#2B273A]" />
                      <span className="bg-[#2B273A]" />
                      <span className="bg-[#363147]" />
                    </div>
                  </div>
                );
              }

              const isSelected = selected?.r === r && selected?.c === c;
              const isLast =
                (lastMove?.from.r === r && lastMove?.from.c === c) ||
                (lastMove?.to.r === r && lastMove?.to.c === c);
              const isCheckedKing =
                inCheck && piece?.type === 'k' && piece?.color === turn;

              let squareBg = isLight ? 'bg-[#E2D4B7]' : 'bg-[#5A6B57]';
              if (tile === 'fragile') {
                squareBg = isLight ? 'bg-[#B99E7D]' : 'bg-[#7A6650]';
              } else if (tile === 'portal') {
                squareBg = 'bg-[#3A2259]';
              } else if (tile === 'boost') {
                squareBg = isLight ? 'bg-[#4D9C76]' : 'bg-[#2C684E]';
              } else if (tile === 'goal') {
                squareBg = 'bg-[#75531B]';
              } else if (tile === 'ice') {
                squareBg = isLight ? 'bg-[#8FD4EA]' : 'bg-[#4D92B0]';
              } else if (tile === 'trap') {
                squareBg = 'bg-[#4B232B]';
              } else if (tile === 'upgrade') {
                squareBg = 'bg-[#5B3B1E]';
              }

              if (isLast) {
                squareBg = isLight ? 'bg-[#E7C97E]' : 'bg-[#868B4C]';
              }
              if (isSelected) {
                squareBg = isLight ? 'bg-[#F3D783]' : 'bg-[#A19649]';
              }

              return (
                <button
                  key={`${r}-${c}`}
                  type="button"
                  onClick={() => handleSquareClick(r, c)}
                  aria-label={`Casilla ${formatCustomSquare(config.rows, r, c)}`}
                  className={`relative aspect-square flex items-center justify-center p-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A93B] focus-visible:z-20 transition-colors duration-100 ${squareBg} ${
                    canMove && (targetMeta || piece?.color === turn)
                      ? 'cursor-pointer'
                      : 'cursor-default'
                  } ${isCheckedKing ? 'animate-check-flash bg-[#9E3535]!' : ''}`}
                >
                  {tile === 'fragile' && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-1 border border-dashed border-[#4D3B2C]/70 pointer-events-none"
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
                      className="absolute bottom-0.5 right-1 font-pixel text-[9px] text-[#B8FFE0]/85 leading-none pointer-events-none"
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
                  {isSelected && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-0 border-2 border-[#FFF1B8] pointer-events-none z-10"
                    />
                  )}

                  {targetMeta && !targetMeta.isCapture && (
                    <span
                      aria-hidden="true"
                      className="w-2.5 h-2.5 sm:w-3 sm:h-3 bg-[#14131A]/35 border border-[#FFF6DE]/40 pointer-events-none z-10"
                    />
                  )}

                  {targetMeta && targetMeta.isCapture && (
                    <span aria-hidden="true" className="absolute inset-0.5 pointer-events-none z-20">
                      <span className="absolute top-0 left-0 w-2 h-2 border-t-[3px] border-l-[3px] border-[#D94854]" />
                      <span className="absolute top-0 right-0 w-2 h-2 border-t-[3px] border-r-[3px] border-[#D94854]" />
                      <span className="absolute bottom-0 left-0 w-2 h-2 border-b-[3px] border-l-[3px] border-[#D94854]" />
                      <span className="absolute bottom-0 right-0 w-2 h-2 border-b-[3px] border-r-[3px] border-[#D94854]" />
                    </span>
                  )}

                  {piece && (
                    <div className="w-[84%] h-[84%] flex items-center justify-center">
                      <PixelPiece type={piece.type as PieceType} color={piece.color} />
                    </div>
                  )}
                </button>
              );
            }),
          )}
        </div>
      </div>

      {pendingPromo && (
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
                      onMove(pendingPromo.from, pendingPromo.to, promo);
                      setPendingPromo(null);
                    }}
                    className="pixel-btn bg-[#2B283A] hover:bg-[#38344C] p-2 flex flex-col items-center gap-1.5"
                  >
                    <div className="w-9 h-9">
                      <PixelPiece type={promo} color={turn} />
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
              onClick={() => setPendingPromo(null)}
              className="mt-3 w-full py-1.5 text-xs text-[#A39CB3] hover:text-[#F2ECE1]"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
