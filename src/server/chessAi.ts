import { Chess, type Move } from 'chess.js';
import type {
  AiDifficulty,
  MoveQuality,
  PieceColor,
  TrainingFeedback,
  TrainingSuggestedMove,
} from '../shared/types.ts';

const PIECE_VALUES: Record<string, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

// Piece-square tables from White's perspective (rank 8 at index 0 -> rank 1 at index 7)
const PAWN_PST = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [50, 50, 50, 50, 50, 50, 50, 50],
  [10, 10, 20, 30, 30, 20, 10, 10],
  [5, 5, 10, 27, 27, 10, 5, 5],
  [0, 0, 0, 24, 24, 0, 0, 0],
  [5, -5, -10, 0, 0, -10, -5, 5],
  [5, 10, 10, -22, -22, 10, 10, 5],
  [0, 0, 0, 0, 0, 0, 0, 0],
];

const KNIGHT_PST = [
  [-50, -40, -30, -30, -30, -30, -40, -50],
  [-40, -20, 0, 0, 0, 0, -20, -40],
  [-30, 0, 10, 15, 15, 10, 0, -30],
  [-30, 5, 15, 20, 20, 15, 5, -30],
  [-30, 0, 15, 20, 20, 15, 0, -30],
  [-30, 5, 10, 15, 15, 10, 5, -30],
  [-40, -20, 0, 5, 5, 0, -20, -40],
  [-50, -40, -30, -30, -30, -30, -40, -50],
];

const BISHOP_PST = [
  [-20, -10, -10, -10, -10, -10, -10, -20],
  [-10, 0, 0, 0, 0, 0, 0, -10],
  [-10, 0, 8, 12, 12, 8, 0, -10],
  [-10, 6, 6, 12, 12, 6, 6, -10],
  [-10, 0, 12, 12, 12, 12, 0, -10],
  [-10, 10, 10, 10, 10, 10, 10, -10],
  [-10, 6, 0, 0, 0, 0, 6, -10],
  [-20, -10, -10, -10, -10, -10, -10, -20],
];

const ROOK_PST = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [5, 12, 12, 12, 12, 12, 12, 5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [-5, 0, 0, 0, 0, 0, 0, -5],
  [0, 0, 0, 6, 6, 0, 0, 0],
];

const QUEEN_PST = [
  [-20, -10, -10, -5, -5, -10, -10, -20],
  [-10, 0, 0, 0, 0, 0, 0, -10],
  [-10, 0, 5, 5, 5, 5, 0, -10],
  [-5, 0, 5, 5, 5, 5, 0, -5],
  [0, 0, 5, 5, 5, 5, 0, -5],
  [-10, 5, 5, 5, 5, 5, 0, -10],
  [-10, 0, 5, 0, 0, 0, 0, -10],
  [-20, -10, -10, -5, -5, -10, -10, -20],
];

const KING_MID_PST = [
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-30, -40, -40, -50, -50, -40, -40, -30],
  [-20, -30, -30, -40, -40, -30, -30, -20],
  [-10, -20, -20, -20, -20, -20, -20, -10],
  [20, 20, 0, 0, 0, 0, 20, 20],
  [20, 30, 10, 0, 0, 10, 30, 20],
];

const KING_END_PST = [
  [-50, -40, -30, -20, -20, -30, -40, -50],
  [-30, -20, -10, 0, 0, -10, -20, -30],
  [-30, -10, 20, 30, 30, 20, -10, -30],
  [-30, -10, 30, 40, 40, 30, -10, -30],
  [-30, -10, 30, 40, 40, 30, -10, -30],
  [-30, -10, 20, 30, 30, 20, -10, -30],
  [-30, -30, 0, 0, 0, 0, -30, -30],
  [-50, -30, -30, -30, -30, -30, -30, -50],
];

const PST_MAP: Record<string, number[][]> = {
  p: PAWN_PST,
  n: KNIGHT_PST,
  b: BISHOP_PST,
  r: ROOK_PST,
  q: QUEEN_PST,
  k: KING_MID_PST,
};

// Curated opening book keyed by `<piece-placement> <side-to-move>`
const EXTREME_BOOK: Record<string, string[]> = {
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w': ['e2e4', 'd2d4', 'c2c4'],
  // vs 1. e4
  'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b': ['c7c5', 'e7e5'],
  'rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w': ['g1f3'],
  'rnbqkbnr/pp1ppppp/8/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R b': ['d7d6', 'b8c6'],
  'rnbqkbnr/pp2pppp/3p4/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R w': ['d2d4'],
  'rnbqkbnr/pp2pppp/3p4/2p5/3PP3/5N2/PPP2PPP/RNBQKB1R b': ['c5d4'],
  'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w': ['g1f3'],
  'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b': ['b8c6'],
  'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w': ['f1b5', 'f1c4'],
  'r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b': ['a7a6', 'g8f6'],
  'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b': ['g8f6', 'f8c5'],
  // vs 1. d4
  'rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b': ['g8f6', 'd7d5'],
  'rnbqkb1r/pppppppp/5n2/8/3P4/8/PPP1PPPP/RNBQKBNR w': ['c2c4'],
  'rnbqkb1r/pppppppp/5n2/8/2PP4/8/PP2PPPP/RNBQKBNR b': ['e7e6', 'g7g6'],
  'rnbqkbnr/ppp1pppp/8/3p4/3P4/8/PPP1PPPP/RNBQKBNR w': ['c2c4'],
  'rnbqkbnr/ppp1pppp/8/3p4/2PP4/8/PP2PPPP/RNBQKBNR b': ['e7e6', 'c7c6'],
  // vs 1. c4
  'rnbqkbnr/pppppppp/8/8/2P5/8/PP1PPPPP/RNBQKBNR b': ['e7e5', 'g8f6'],
};

function evaluateBoard(
  chess: Chess,
  aiColor: PieceColor,
  plyFromRoot = 0,
  enhanced = false,
): number {
  if (chess.isCheckmate()) {
    const mateScore = 99999 - plyFromRoot * 50;
    return chess.turn() === aiColor ? -mateScore : mateScore;
  }
  if (chess.isDraw()) {
    return 0;
  }

  let score = 0;
  const board = chess.board();

  let nonKingMaterial = 0;
  let aiBishops = 0;
  let oppBishops = 0;
  const whitePawnFiles = [0, 0, 0, 0, 0, 0, 0, 0];
  const blackPawnFiles = [0, 0, 0, 0, 0, 0, 0, 0];

  if (enhanced) {
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const piece = board[r][c];
        if (!piece) continue;
        if (piece.type !== 'k' && piece.type !== 'p') {
          nonKingMaterial += PIECE_VALUES[piece.type] ?? 0;
        }
        if (piece.type === 'b') {
          if (piece.color === aiColor) aiBishops++;
          else oppBishops++;
        }
        if (piece.type === 'p') {
          if (piece.color === 'w') whitePawnFiles[c]++;
          else blackPawnFiles[c]++;
        }
      }
    }
  }

  const isEndgame = enhanced && nonKingMaterial <= 2600;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (!piece) continue;
      const base = PIECE_VALUES[piece.type] ?? 0;
      const table =
        piece.type === 'k' && isEndgame ? KING_END_PST : PST_MAP[piece.type];
      const pstRow = piece.color === 'w' ? r : 7 - r;
      let positional = table ? table[pstRow][c] : 0;

      if (enhanced) {
        if (piece.type === 'r') {
          const ownPawns = piece.color === 'w' ? whitePawnFiles[c] : blackPawnFiles[c];
          const enemyPawns = piece.color === 'w' ? blackPawnFiles[c] : whitePawnFiles[c];
          if (ownPawns === 0) {
            positional += enemyPawns === 0 ? 22 : 12;
          }
          if ((piece.color === 'w' && r === 1) || (piece.color === 'b' && r === 6)) {
            positional += 18;
          }
        } else if (piece.type === 'p') {
          const ownPawns = piece.color === 'w' ? whitePawnFiles[c] : blackPawnFiles[c];
          if (ownPawns > 1) positional -= 12;

          // Passed pawn check
          const enemyFiles = piece.color === 'w' ? blackPawnFiles : whitePawnFiles;
          let hasEnemyAhead = false;
          for (let adj = Math.max(0, c - 1); adj <= Math.min(7, c + 1); adj++) {
            if (enemyFiles[adj] > 0) {
              hasEnemyAhead = true;
              break;
            }
          }
          if (!hasEnemyAhead) {
            const advancement = piece.color === 'w' ? 7 - r : r;
            positional += advancement * 8;
          }
        }
      }

      const val = base + positional;
      if (piece.color === aiColor) {
        score += val;
      } else {
        score -= val;
      }
    }
  }

  if (enhanced) {
    if (aiBishops >= 2) score += 32;
    if (oppBishops >= 2) score -= 32;
  }

  if (chess.inCheck()) {
    score += chess.turn() === aiColor ? -40 : 40;
  }

  return score;
}

function scoreMoveOrder(m: Move, pvKey?: string): number {
  if (pvKey && `${m.from}${m.to}${m.promotion || ''}` === pvKey) {
    return 100000;
  }
  let s = 0;
  if (m.captured) {
    s += 10 * (PIECE_VALUES[m.captured] ?? 100) - (PIECE_VALUES[m.piece] ?? 100);
  }
  if (m.promotion) {
    s += PIECE_VALUES[m.promotion] ?? 800;
  }
  if (m.san.includes('#')) {
    s += 50000;
  } else if (m.san.includes('+')) {
    s += 65;
  }
  if (m.flags.includes('k') || m.flags.includes('q')) {
    s += 45;
  }
  return s;
}

function orderMoves(moves: Move[], pvKey?: string): Move[] {
  return moves.sort((a, b) => scoreMoveOrder(b, pvKey) - scoreMoveOrder(a, pvKey));
}

function minimax(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
  maximizing: boolean,
  aiColor: PieceColor,
): number {
  if (depth === 0 || chess.isGameOver()) {
    return evaluateBoard(chess, aiColor);
  }

  const moves = orderMoves(chess.moves({ verbose: true }));
  if (maximizing) {
    let best = -Infinity;
    for (const move of moves) {
      chess.move(move);
      const val = minimax(chess, depth - 1, alpha, beta, false, aiColor);
      chess.undo();
      if (val > best) best = val;
      if (val > alpha) alpha = val;
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const move of moves) {
      chess.move(move);
      const val = minimax(chess, depth - 1, alpha, beta, true, aiColor);
      chess.undo();
      if (val < best) best = val;
      if (val < beta) beta = val;
      if (beta <= alpha) break;
    }
    return best;
  }
}

interface SearchContext {
  deadline: number;
  aborted: boolean;
  nodes: number;
}

function quiescence(
  chess: Chess,
  alpha: number,
  beta: number,
  maximizing: boolean,
  aiColor: PieceColor,
  qDepth: number,
  ply: number,
  ctx: SearchContext,
): number {
  ctx.nodes++;
  if ((ctx.nodes & 127) === 0 && Date.now() >= ctx.deadline) {
    ctx.aborted = true;
    return evaluateBoard(chess, aiColor, ply, true);
  }

  if (chess.isGameOver() || qDepth <= 0) {
    return evaluateBoard(chess, aiColor, ply, true);
  }

  const standPat = evaluateBoard(chess, aiColor, ply, true);
  if (maximizing) {
    if (standPat >= beta) return beta;
    if (alpha < standPat) alpha = standPat;

    const tactical = orderMoves(
      chess
        .moves({ verbose: true })
        .filter((m) => Boolean(m.captured || m.promotion)),
    );

    for (const move of tactical) {
      chess.move(move);
      const score = quiescence(
        chess,
        alpha,
        beta,
        false,
        aiColor,
        qDepth - 1,
        ply + 1,
        ctx,
      );
      chess.undo();
      if (ctx.aborted) return standPat;
      if (score >= beta) return beta;
      if (score > alpha) alpha = score;
    }
    return alpha;
  } else {
    if (standPat <= alpha) return alpha;
    if (beta > standPat) beta = standPat;

    const tactical = orderMoves(
      chess
        .moves({ verbose: true })
        .filter((m) => Boolean(m.captured || m.promotion)),
    );

    for (const move of tactical) {
      chess.move(move);
      const score = quiescence(
        chess,
        alpha,
        beta,
        true,
        aiColor,
        qDepth - 1,
        ply + 1,
        ctx,
      );
      chess.undo();
      if (ctx.aborted) return standPat;
      if (score <= alpha) return alpha;
      if (score < beta) beta = score;
    }
    return beta;
  }
}

function extremeAlphaBeta(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
  maximizing: boolean,
  aiColor: PieceColor,
  ply: number,
  ctx: SearchContext,
): number {
  ctx.nodes++;
  if ((ctx.nodes & 127) === 0 && Date.now() >= ctx.deadline) {
    ctx.aborted = true;
    return evaluateBoard(chess, aiColor, ply, true);
  }

  if (chess.isGameOver()) {
    return evaluateBoard(chess, aiColor, ply, true);
  }

  if (depth <= 0) {
    return quiescence(chess, alpha, beta, maximizing, aiColor, 4, ply, ctx);
  }

  const moves = orderMoves(chess.moves({ verbose: true }));
  if (maximizing) {
    let best = -Infinity;
    for (const move of moves) {
      chess.move(move);
      const val = extremeAlphaBeta(
        chess,
        depth - 1,
        alpha,
        beta,
        false,
        aiColor,
        ply + 1,
        ctx,
      );
      chess.undo();
      if (ctx.aborted) return best === -Infinity ? evaluateBoard(chess, aiColor, ply, true) : best;
      if (val > best) best = val;
      if (val > alpha) alpha = val;
      if (beta <= alpha) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const move of moves) {
      chess.move(move);
      const val = extremeAlphaBeta(
        chess,
        depth - 1,
        alpha,
        beta,
        true,
        aiColor,
        ply + 1,
        ctx,
      );
      chess.undo();
      if (ctx.aborted) return best === Infinity ? evaluateBoard(chess, aiColor, ply, true) : best;
      if (val < best) best = val;
      if (val < beta) beta = val;
      if (beta <= alpha) break;
    }
    return best;
  }
}

function chooseExtremeAiMove(
  chess: Chess,
  aiColor: PieceColor,
): { from: string; to: string; promotion?: 'q' | 'r' | 'b' | 'n' } | null {
  const allMoves = chess.moves({ verbose: true });
  if (allMoves.length === 0) return null;

  // Check curated opening book
  const fenParts = chess.fen().split(' ');
  const bookKey = `${fenParts[0]} ${fenParts[1]}`;
  const bookChoices = EXTREME_BOOK[bookKey];
  if (bookChoices && bookChoices.length > 0) {
    const pick = bookChoices[Math.floor(Math.random() * bookChoices.length)];
    const matched = allMoves.find(
      (m) => `${m.from}${m.to}${m.promotion || ''}` === pick,
    );
    if (matched) {
      return {
        from: matched.from,
        to: matched.to,
        promotion: matched.promotion as 'q' | 'r' | 'b' | 'n' | undefined,
      };
    }
  }

  // Count remaining pieces to scale max depth in late endgames
  let pieceCount = 0;
  for (const row of chess.board()) {
    for (const cell of row) {
      if (cell) pieceCount++;
    }
  }
  const maxDepth = pieceCount <= 10 ? 5 : 4;
  const ctx: SearchContext = {
    deadline: Date.now() + 450,
    aborted: false,
    nodes: 0,
  };

  let bestMove = orderMoves([...allMoves])[0];
  let pvKey = `${bestMove.from}${bestMove.to}${bestMove.promotion || ''}`;

  for (let depth = 2; depth <= maxDepth; depth++) {
    const rootMoves = orderMoves([...allMoves], pvKey);
    let iterBestMove = rootMoves[0];
    let iterBestScore = -Infinity;
    let alpha = -Infinity;

    for (const move of rootMoves) {
      chess.move(move);
      const score = extremeAlphaBeta(
        chess,
        depth - 1,
        alpha,
        Infinity,
        false,
        aiColor,
        1,
        ctx,
      );
      chess.undo();
      if (ctx.aborted) break;

      if (score > iterBestScore) {
        iterBestScore = score;
        iterBestMove = move;
      }
      if (score > alpha) {
        alpha = score;
      }
    }

    if (ctx.aborted) {
      break;
    }

    bestMove = iterBestMove;
    pvKey = `${bestMove.from}${bestMove.to}${bestMove.promotion || ''}`;

    // Forced mate found -> no need to spend extra time
    if (iterBestScore >= 90000) {
      break;
    }
  }

  return {
    from: bestMove.from,
    to: bestMove.to,
    promotion: bestMove.promotion as 'q' | 'r' | 'b' | 'n' | undefined,
  };
}

export function chooseAiMove(
  fen: string,
  aiColor: PieceColor,
  difficulty: AiDifficulty,
): { from: string; to: string; promotion?: 'q' | 'r' | 'b' | 'n' } | null {
  const chess = new Chess(fen);
  if (difficulty === 'extreme') {
    return chooseExtremeAiMove(chess, aiColor);
  }

  const moves = orderMoves(chess.moves({ verbose: true }));
  if (moves.length === 0) return null;

  const depth = difficulty === 'easy' ? 1 : difficulty === 'medium' ? 2 : 3;

  const scored: { move: Move; score: number }[] = [];
  for (const move of moves) {
    chess.move(move);
    const score = minimax(chess, depth - 1, -Infinity, Infinity, false, aiColor);
    chess.undo();
    scored.push({ move, score });
  }

  scored.sort((a, b) => b.score - a.score);

  let chosen = scored[0].move;
  if (difficulty === 'easy' && scored.length > 1) {
    const poolSize = Math.min(3, scored.length);
    const bestScore = scored[0].score;
    const candidates = scored
      .slice(0, poolSize)
      .filter((item) => bestScore - item.score < 220);
    if (candidates.length > 0) {
      chosen = candidates[Math.floor(Math.random() * candidates.length)].move;
    }
  } else if (difficulty === 'medium' && scored.length > 1) {
    const bestScore = scored[0].score;
    const tied = scored.filter((item) => bestScore - item.score <= 15);
    if (tied.length > 1) {
      chosen = tied[Math.floor(Math.random() * tied.length)].move;
    }
  }

  return {
    from: chosen.from,
    to: chosen.to,
    promotion: chosen.promotion as 'q' | 'r' | 'b' | 'n' | undefined,
  };
}

const PIECE_SPANISH: Record<string, string> = {
  p: 'peón',
  n: 'caballo',
  b: 'alfil',
  r: 'torre',
  q: 'reina',
  k: 'rey',
};

function scoreMovePositionForTraining(
  chess: Chess,
  playerColor: PieceColor,
  ctx: SearchContext,
): number {
  if (chess.isCheckmate()) {
    return chess.turn() === playerColor ? -99900 : 99900;
  }
  if (chess.isDraw()) {
    return 0;
  }
  return extremeAlphaBeta(chess, 1, -Infinity, Infinity, false, playerColor, 1, ctx);
}

export function getTrainingHint(
  fen: string,
  playerColor: PieceColor,
): { move: TrainingSuggestedMove; explanation: string } | null {
  const chess = new Chess(fen);
  const allMoves = orderMoves(chess.moves({ verbose: true }));
  if (allMoves.length === 0) return null;

  const ctx: SearchContext = {
    deadline: Date.now() + 260,
    aborted: false,
    nodes: 0,
  };

  let bestMove = allMoves[0];
  let bestScore = -Infinity;

  for (const m of allMoves) {
    chess.move(m);
    const s = scoreMovePositionForTraining(chess, playerColor, ctx);
    chess.undo();
    if (s > bestScore) {
      bestScore = s;
      bestMove = m;
    }
    if (ctx.aborted) break;
  }

  let explanation = `Te recomiendo ${bestMove.san} (${bestMove.from} → ${bestMove.to}) para mejorar tu posición.`;
  if (bestMove.san.includes('#')) {
    explanation = `¡Ojo! ${bestMove.san} da jaque mate directo. «¡Omae wa mou shindeiru!»`;
  } else if (bestMove.captured === 'q') {
    explanation = `¡Captura a la Reina con ${bestMove.san}! Un regalo que no se rechaza.`;
  } else if (bestMove.flags.includes('e')) {
    explanation = `Juega ${bestMove.san} al paso. (Google En Passant — ¡Santo infierno!)`;
  } else if (bestMove.captured) {
    const capName = PIECE_SPANISH[bestMove.captured] || 'pieza';
    explanation = `Con ${bestMove.san} capturas un ${capName} rival y ganas ventaja material.`;
  } else if (bestMove.san.includes('+')) {
    explanation = `${bestMove.san} da jaque y toma la iniciativa del tablero.`;
  } else if (bestMove.flags.includes('k') || bestMove.flags.includes('q')) {
    explanation = `Enrócate con ${bestMove.san} para resguardar a tu rey. «¡No pasarás!»`;
  } else if (bestMove.promotion) {
    explanation = `¡Corona con ${bestMove.san} para sumar poder masivo (>9000)!`;
  }

  return {
    move: {
      from: bestMove.from,
      to: bestMove.to,
      san: bestMove.san,
      promotion: bestMove.promotion as 'q' | 'r' | 'b' | 'n' | undefined,
    },
    explanation,
  };
}

export function analyzePlayerMove(
  fenBefore: string,
  moveSpec: { from: string; to: string; promotion?: string },
  playerColor: PieceColor,
  moveIndex: number,
): TrainingFeedback | null {
  const chess = new Chess(fenBefore);
  const legalMoves = orderMoves(chess.moves({ verbose: true }));
  if (legalMoves.length === 0) return null;

  const playedMove = legalMoves.find(
    (m) =>
      m.from === moveSpec.from &&
      m.to === moveSpec.to &&
      (!moveSpec.promotion || m.promotion === moveSpec.promotion),
  );
  if (!playedMove) return null;

  const ctx: SearchContext = {
    deadline: Date.now() + 280,
    aborted: false,
    nodes: 0,
  };

  let bestMove = legalMoves[0];
  let bestScore = -Infinity;
  let playedScore = -Infinity;

  for (const m of legalMoves) {
    chess.move(m);
    const s = scoreMovePositionForTraining(chess, playerColor, ctx);
    chess.undo();

    if (s > bestScore) {
      bestScore = s;
      bestMove = m;
    }
    if (
      m.from === playedMove.from &&
      m.to === playedMove.to &&
      m.promotion === playedMove.promotion
    ) {
      playedScore = s;
    }
    if (ctx.aborted) break;
  }

  // Ensure playedMove was always evaluated even if deadline hit early
  if (playedScore === -Infinity) {
    chess.move(playedMove);
    playedScore = scoreMovePositionForTraining(
      chess,
      playerColor,
      { deadline: Date.now() + 90, aborted: false, nodes: 0 },
    );
    chess.undo();
  }

  const cpLoss = Math.max(0, Math.round(bestScore - playedScore));

  // Inspect opponent immediate tactical threats after the player's move
  const afterChess = new Chess(fenBefore);
  afterChess.move(playedMove);

  let oppBestCapture: Move | null = null;
  let oppGivesMate = false;
  if (!afterChess.isGameOver()) {
    const oppMoves = afterChess.moves({ verbose: true });
    let maxCapVal = 0;
    for (const om of oppMoves) {
      if (om.san.includes('#')) {
        oppGivesMate = true;
      }
      if (om.captured) {
        const val = PIECE_VALUES[om.captured] ?? 0;
        if (val > maxCapVal) {
          maxCapVal = val;
          oppBestCapture = om;
        }
      }
    }
  }

  let quality: MoveQuality;
  if (afterChess.isCheckmate()) {
    quality = 'brilliant';
  } else if (cpLoss <= 18) {
    const isTacticalGem =
      Boolean(playedMove.promotion) ||
      playedMove.flags.includes('e') ||
      (playedMove.captured
        ? (PIECE_VALUES[playedMove.captured] ?? 0) >= 330
        : false) ||
      playedMove.san.includes('+');
    quality = isTacticalGem && cpLoss <= 5 ? 'brilliant' : 'good';
  } else if (cpLoss <= 95) {
    quality = 'inaccuracy';
  } else if (cpLoss <= 240) {
    quality = 'mistake';
  } else {
    quality = 'blunder';
  }

  const bestMoveInfo: TrainingSuggestedMove = {
    from: bestMove.from,
    to: bestMove.to,
    san: bestMove.san,
    promotion: bestMove.promotion as 'q' | 'r' | 'b' | 'n' | undefined,
  };

  let explanation: string;
  if (quality === 'brilliant') {
    if (afterChess.isCheckmate()) {
      explanation = `¡Jaque mate magistral con ${playedMove.san}! Nivel Gran Maestro desbloqueado.`;
    } else if (playedMove.flags.includes('e')) {
      explanation = `¡${playedMove.san} al paso! Google En Passant... ¡Santo infierno!`;
    } else if (playedMove.promotion) {
      explanation = `¡Coronación brutal con ${playedMove.san}! ¡El poder de tu peón supera los 9000!`;
    } else {
      explanation = `¡Jugada brillante (!!) con ${playedMove.san}! Precisión quirúrgica en el tablero.`;
    }
  } else if (quality === 'good') {
    if (playedMove.flags.includes('k') || playedMove.flags.includes('q')) {
      explanation = `Buen enroque (${playedMove.san}). Tu rey queda a salvo: «¡No pasarás!».`;
    } else if (playedMove.flags.includes('e')) {
      explanation = `¡${playedMove.san}! Google En Passant siempre merece respeto.`;
    } else if (playedMove.captured) {
      const capName = PIECE_SPANISH[playedMove.captured] || 'pieza';
      explanation = `Buena captura con ${playedMove.san}, eliminaste un ${capName} rival sin perder equilibrio.`;
    } else {
      explanation = `Buena jugada (${playedMove.san}). Mantienes una posición sólida.`;
    }
  } else if (oppGivesMate) {
    explanation = `¡Cuidado! ${playedMove.san} permite jaque mate rival en la siguiente jugada. «¡Es una trampa!» Retrocede y juega ${bestMove.san}.`;
  } else if (
    playedMove.piece === 'q' &&
    oppBestCapture &&
    oppBestCapture.captured === 'q' &&
    cpLoss >= 400
  ) {
    explanation = `¡Gambito Botez detectado! Con ${playedMove.san} dejaste tu Reina regalada en ${playedMove.to}. Mejor corrige jugando ${bestMove.san}.`;
  } else if (
    oppBestCapture &&
    (PIECE_VALUES[oppBestCapture.captured ?? ''] ?? 0) >= 300 &&
    cpLoss >= 140
  ) {
    const hungName = PIECE_SPANISH[oppBestCapture.captured ?? ''] || 'pieza';
    explanation = `¡Es una trampa! Con ${playedMove.san} dejas tu ${hungName} vulnerable ante ${oppBestCapture.san}. Prueba corregir con ${bestMove.san}.`;
  } else if (bestScore >= 50000 && playedScore < 50000) {
    explanation = `Dejaste escapar un jaque mate ganador con ${bestMove.san}. ¡Todavía estás a tiempo de corregirlo!`;
  } else if (bestMove.captured && cpLoss >= 90) {
    const missedName = PIECE_SPANISH[bestMove.captured] || 'pieza';
    explanation = `Pasaste por alto capturar el ${missedName} rival con ${bestMove.san}. Corrige la jugada para aprovechar esa ventaja.`;
  } else if (quality === 'inaccuracy') {
    explanation = playedMove.flags.includes('e')
      ? `¡${playedMove.san} al paso! (Google En Passant). Ligera imprecisión posicional; ${bestMove.san} daba algo más de ventaja.`
      : `Imprecisión (?!) con ${playedMove.san}. No es grave, pero ${bestMove.san} daba mejor control del tablero.`;
  } else {
    explanation = `Error con ${playedMove.san}: pierdes ventaja posicional (~${(cpLoss / 100).toFixed(1)} peones). Mejor juega ${bestMove.san}.`;
  }

  return {
    moveIndex,
    san: playedMove.san,
    quality,
    cpLoss,
    bestMove: bestMoveInfo,
    explanation,
  };
}

