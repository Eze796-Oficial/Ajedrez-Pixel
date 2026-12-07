import React from 'react';
import type { PieceColor } from '../shared/types';

export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

// 16x16 pixel-art sprite matrices
// O = outline, H = highlight, M = midtone, S = shadow, A = accent gem/trim
const PIECE_MATRICES: Record<PieceType, string[]> = {
  p: [
    '................',
    '................',
    '......OOOO......',
    '.....OHMMMO.....',
    '.....OHMMMO.....',
    '.....OMMMMO.....',
    '......OOOO......',
    '.....OHHHSO.....',
    '......OMMO......',
    '.....OHMMSO.....',
    '.....OMMMSO.....',
    '....OHMMSSSO....',
    '....OSSSSSSO....',
    '...OOHMMMMMOO...',
    '...OOOOOOOOOO...',
    '................',
  ],
  r: [
    '................',
    '...OO..OO..OO...',
    '...OHOOHOOOHO...',
    '...OHMMMMMMSO...',
    '...OHMMMMMMSO...',
    '....OSSSSSSO....',
    '....OHMMMMSO....',
    '....OHMMMMSO....',
    '....OHMMMMSO....',
    '....OHMMMMSO....',
    '....OMMMSSSO....',
    '...OOHMMMMSSO...',
    '...OHMMMMMSSO...',
    '..OOHMMMMMSSOO..',
    '..OOOOOOOOOOOO..',
    '................',
  ],
  n: [
    '................',
    '......OOOO......',
    '....OOHMMOO.....',
    '...OHMMAMMMO....',
    '..OHMMMMMMMOO...',
    '.OHMMMMMMMSMO...',
    '.OSSSSOMMMMSO...',
    '......OHMMMSO...',
    '.....OHMMMSSO...',
    '....OHMMMMSSO...',
    '....OHMMMMSSO...',
    '...OOHMMMMSSO...',
    '...OHMMMMMSSO...',
    '..OOHMMMMMSSOO..',
    '..OOOOOOOOOOOO..',
    '................',
  ],
  b: [
    '................',
    '.......OO.......',
    '......OAAO......',
    '......OOOO......',
    '.....OHMMMO.....',
    '....OHMHOSSO....',
    '....OHMHSSSO....',
    '....OMMMSSSO....',
    '.....OMMSSO.....',
    '....OHAAASSO....',
    '.....OMMSSO.....',
    '....OHMMMSSO....',
    '...OOHMMMMSSO...',
    '..OOHMMMMMSSOO..',
    '..OOOOOOOOOOOO..',
    '................',
  ],
  q: [
    '................',
    '..OO...OO...OO..',
    '..OAO..OAO..OAO.',
    '..OHOOOHOOOOHO..',
    '..OHMHMMMMMMSO..',
    '...OHMMMMMMSO...',
    '...OHMAAAMSSO...',
    '....OMMMMSSO....',
    '....OHMMMSSO....',
    '....OMMMSSSO....',
    '....OMMMSSSO....',
    '...OOHMMMMSSO...',
    '...OHMMMMMSSO...',
    '..OOHMMMMMSSOO..',
    '..OOOOOOOOOOOO..',
    '................',
  ],
  k: [
    '.......OO.......',
    '......OAAO......',
    '.....OAAAHO.....',
    '......OAAO......',
    '....OOOOOOOO....',
    '...OHMMMMMMSO...',
    '...OHMMAMMMMSO..',
    '....OHMMMMSO....',
    '....OHMMMSSO....',
    '....OMMMSSSO....',
    '....OMAAASSO....',
    '...OOHMMMMSSO...',
    '...OHMMMMMSSO...',
    '..OOHMMMMMSSOO..',
    '..OOOOOOOOOOOO..',
    '................',
  ],
};

const PALETTES: Record<PieceColor, Record<string, string>> = {
  w: {
    O: '#14111B',
    H: '#FFF9E8',
    M: '#E8D5B0',
    S: '#B49164',
    A: '#E5A93B',
  },
  b: {
    O: '#0D0B12',
    H: '#6F7394',
    M: '#3D4059',
    S: '#252738',
    A: '#D94854',
  },
};

interface PixelPieceProps {
  type: PieceType;
  color: PieceColor;
  className?: string;
}

export const PixelPiece: React.FC<PixelPieceProps> = React.memo(({ type, color, className = 'w-full h-full' }) => {
  const matrix = PIECE_MATRICES[type];
  const palette = PALETTES[color];

  return (
    <svg
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      className={`select-none pointer-events-none drop-shadow-[0_2px_0_rgba(12,11,16,0.55)] ${className}`}
      aria-hidden="true"
    >
      {matrix.map((row, y) => {
        const rects: React.ReactNode[] = [];
        let x = 0;
        while (x < row.length) {
          const ch = row[x];
          if (ch === '.') {
            x++;
            continue;
          }
          let span = 1;
          while (x + span < row.length && row[x + span] === ch) {
            span++;
          }
          rects.push(
            <rect
              key={`${y}-${x}`}
              x={x}
              y={y}
              width={span}
              height={1}
              fill={palette[ch]}
            />,
          );
          x += span;
        }
        return rects;
      })}
    </svg>
  );
});

PixelPiece.displayName = 'PixelPiece';

export const PixelCrownEmblem: React.FC<{ className?: string }> = ({ className = 'w-10 h-10' }) => {
  const crown = [
    '................',
    '.......OO.......',
    '......OAAO......',
    '..OO..OAAO..OO..',
    '.OAAO.OHAO.OAAO.',
    '.OHOOOHOHOOOHO..',
    '.OHMMMMAMMMMSO..',
    '.OHMMAAAAAAMSO..',
    '..OHMMMMMMMSO...',
    '..OSSSSSSSSSO...',
    '..OAAAAAAAAAO...',
    '..OOOOOOOOOOO...',
    '................',
    '................',
    '................',
    '................',
  ];
  const palette: Record<string, string> = {
    O: '#0C0B10',
    H: '#FFF2B8',
    M: '#E5A93B',
    S: '#A86E1A',
    A: '#D94854',
  };
  return (
    <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={className} aria-hidden="true">
      {crown.map((row, y) =>
        row.split('').map((ch, x) =>
          ch === '.' ? null : (
            <rect key={`${y}-${x}`} x={x} y={y} width={1} height={1} fill={palette[ch]} />
          ),
        ),
      )}
    </svg>
  );
};

export const PixelMittensAvatar: React.FC<{
  className?: string;
  intense?: boolean;
}> = ({ className = 'w-10 h-10', intense = false }) => {
  const cat = [
    '..OO........OO..',
    '.OPPO......OPPO.',
    '.OPPMOOOOOOMPPO.',
    '.OMMMMMMMMMMMMO.',
    '.OMMMMSMMMMSMMO.',
    '.OMMMOOOOOOMMMO.',
    '.OMMOEEMMOEEMMO.',
    '.OMMOEKMMOEKMMO.',
    '.OMMMOOOOOOMMMO.',
    '.OWWMNNRRNNMWWO.',
    '..OWMMMMMMMMWO..',
    '...OOMMMMMMOO...',
    '....OOORROOO....',
    '...ORRRRRRRRO...',
    '...OOOOOOOOOO...',
    '................',
  ];
  const palette: Record<string, string> = {
    O: '#0B0910',
    M: '#D8CFC2',
    S: '#9A8E83',
    W: '#F7F1E8',
    P: '#E58A99',
    N: '#E97C8E',
    R: intense ? '#D94854' : '#B83645',
    E: intense ? '#FF4D5A' : '#4CE08A',
    K: '#121018',
  };
  return (
    <svg viewBox="0 0 16 16" shapeRendering="crispEdges" className={className} aria-hidden="true">
      {cat.map((row, y) =>
        row.split('').map((ch, x) =>
          ch === '.' ? null : (
            <rect key={`${y}-${x}`} x={x} y={y} width={1} height={1} fill={palette[ch]} />
          ),
        ),
      )}
    </svg>
  );
};

export const PixelMittensPeek: React.FC<{
  className?: string;
  awakened?: boolean;
}> = ({ className = 'w-7 h-5', awakened = false }) => {
  const peek = [
    '..OO......OO..',
    '.OPPO....OPPO.',
    '.OMMOOOOOOMMO.',
    '.OMMMMMMMMMMO.',
    '.OMEEOMMOEEOM.',
    '.OMEKOMMOEKOM.',
    '.OMMMMMMMMMMO.',
    '..OMMMNNMMMO..',
  ];
  const palette: Record<string, string> = {
    O: '#09080E',
    M: awakened ? '#4A4358' : '#262234',
    P: awakened ? '#D96B7C' : '#3C2D42',
    E: awakened ? '#FF4D5A' : '#5FD38D',
    K: '#0B0910',
    N: awakened ? '#E97C8E' : '#3E3349',
  };
  return (
    <svg viewBox="0 0 14 8" shapeRendering="crispEdges" className={className} aria-hidden="true">
      {peek.map((row, y) =>
        row.split('').map((ch, x) =>
          ch === '.' ? null : (
            <rect key={`${y}-${x}`} x={x} y={y} width={1} height={1} fill={palette[ch]} />
          ),
        ),
      )}
    </svg>
  );
};

