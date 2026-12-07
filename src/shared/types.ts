import type {
  ChaosVariant,
  CustomBoardConfig,
  CustomGameState,
} from './customChess.ts';

export type PieceColor = 'w' | 'b';
export type ColorPreference = PieceColor | 'random';
export type TimeControlMinutes = 0 | 3 | 5 | 10 | 15;
export type GameMode = 'versus' | 'coop' | 'solo' | 'editor' | 'training';
export type AiDifficulty = 'easy' | 'medium' | 'hard' | 'extreme';
export type AiOpponent = 'pixel' | 'mittens';
export type GameStatus = 'waiting' | 'playing' | 'finished';
export type MoveQuality = 'brilliant' | 'good' | 'inaccuracy' | 'mistake' | 'blunder';

export interface TrainingSuggestedMove {
  from: string;
  to: string;
  san: string;
  promotion?: 'q' | 'r' | 'b' | 'n';
}

export interface TrainingFeedback {
  moveIndex: number;
  san: string;
  quality: MoveQuality;
  cpLoss: number;
  bestMove?: TrainingSuggestedMove;
  explanation: string;
}

export type GameResultReason =
  | 'checkmate'
  | 'stalemate'
  | 'threefold'
  | 'insufficient'
  | 'fifty_move'
  | 'resign'
  | 'timeout'
  | 'draw_agreement'
  | null;

export interface PlayerSlotInfo {
  seatIndex: 0 | 1;
  name: string;
  color: PieceColor;
  connected: boolean;
  remainingMs: number;
}

export interface MoveRecord {
  san: string;
  from: string;
  to: string;
  color: PieceColor;
  piece: string;
  captured?: string;
  promotion?: string;
  flags: string;
  actorName?: string;
  actorSeat?: 0 | 1;
}

export interface ChatMessage {
  id: string;
  senderName: string;
  senderColor: PieceColor | 'system';
  senderSeat?: 0 | 1 | 'system';
  text: string;
  timestamp: number;
  type: 'chat' | 'system';
}

export interface PublicRoomSummary {
  code: string;
  mode: GameMode;
  aiDifficulty?: AiDifficulty;
  hostName: string;
  hostColor: PieceColor;
  timeControlMinutes: TimeControlMinutes;
  createdAt: number;
  customSizeLabel?: string;
  isChaosMode?: boolean;
}

export interface RoomStatePayload {
  code: string;
  mode: GameMode;
  isPublic: boolean;
  isSoloCustom?: boolean;
  isChaosMode?: boolean;
  aiDifficulty: AiDifficulty;
  aiOpponent?: AiOpponent;
  teamColor: PieceColor;
  activeCoopSeat: 0 | 1;
  isAiThinking: boolean;
  status: GameStatus;
  fen: string;
  turn: PieceColor;
  inCheck: boolean;
  isCheckmate: boolean;
  isDraw: boolean;
  winner: PieceColor | 'draw' | null;
  resultReason: GameResultReason;
  timeControlMinutes: TimeControlMinutes;
  clockActive: boolean;
  serverNow: number;
  lastTurnTimestamp: number | null;
  seats: (PlayerSlotInfo | null)[];
  aiRemainingMs: number;
  moves: MoveRecord[];
  lastMove: { from: string; to: string } | null;
  drawOfferFrom: PieceColor | null;
  rematchVotes: (0 | 1)[];
  chat: ChatMessage[];
  customState?: CustomGameState | null;
  lastTrainingFeedback?: TrainingFeedback | null;
  trainingSuggestedMove?: TrainingSuggestedMove | null;
}

export type QuickMatchMode = 'versus' | 'coop' | 'any';

export type ClientWsMessage =
  | {
      type: 'room:create';
      playerName: string;
      mode: GameMode;
      aiDifficulty?: AiDifficulty;
      aiOpponent?: AiOpponent;
      preferredColor: ColorPreference;
      timeControlMinutes: TimeControlMinutes;
      isPublic?: boolean;
      sessionId: string;
    }
  | {
      type: 'room:create_custom';
      playerName: string;
      config: CustomBoardConfig;
      preferredColor: ColorPreference;
      timeControlMinutes: TimeControlMinutes;
      isPublic?: boolean;
      solo?: boolean;
      aiDifficulty?: AiDifficulty;
      isChaosMode?: boolean;
      chaosVariant?: ChaosVariant;
      sessionId: string;
    }
  | {
      type: 'room:quick_match';
      playerName: string;
      mode: QuickMatchMode;
      aiDifficulty?: AiDifficulty;
      preferredColor: ColorPreference;
      timeControlMinutes: TimeControlMinutes;
      sessionId: string;
    }
  | {
      type: 'room:set_public';
      isPublic: boolean;
    }
  | {
      type: 'rooms:list_public';
    }
  | {
      type: 'room:join';
      roomCode: string;
      playerName: string;
      sessionId: string;
    }
  | {
      type: 'room:reconnect';
      roomCode: string;
      sessionId: string;
    }
  | {
      type: 'game:move';
      from: string;
      to: string;
      promotion?: 'q' | 'r' | 'b' | 'n';
      customFrom?: { r: number; c: number };
      customTo?: { r: number; c: number };
    }
  | {
      type: 'game:resign';
    }
  | {
      type: 'game:draw_offer';
    }
  | {
      type: 'game:draw_respond';
      accept: boolean;
    }
  | {
      type: 'game:rematch';
    }
  | {
      type: 'chat:send';
      text: string;
    }
  | {
      type: 'chat:typing';
      isTyping: boolean;
    }
  | {
      type: 'room:leave';
    }
  | {
      type: 'training:undo';
    }
  | {
      type: 'training:retry_mistake';
    }
  | {
      type: 'training:hint';
    }
  | {
      type: 'ping';
    };

export type ServerWsMessage =
  | {
      type: 'room:joined';
      roomState: RoomStatePayload;
      assignedColor: PieceColor;
      assignedSeat: 0 | 1;
      sessionId: string;
    }
  | {
      type: 'room:sync';
      roomState: RoomStatePayload;
    }
  | {
      type: 'rooms:public_list';
      rooms: PublicRoomSummary[];
    }
  | {
      type: 'game:moved';
      roomState: RoomStatePayload;
      move: MoveRecord;
    }
  | {
      type: 'chat:message';
      message: ChatMessage;
    }
  | {
      type: 'chat:typing';
      seatIndex: 0 | 1;
      name: string;
      isTyping: boolean;
    }
  | {
      type: 'room:error';
      message: string;
    }
  | {
      type: 'pong';
    };
