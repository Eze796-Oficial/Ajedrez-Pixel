import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Chess } from 'chess.js';
import dotenv from 'dotenv';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import {
  analyzePlayerMove,
  chooseAiMove,
  getTrainingHint,
} from './src/server/chessAi.ts';
import {
  applyCustomMove,
  chooseCustomAiMove,
  cloneCustomConfig,
  createChaosPresetConfig,
  createCustomGameState,
  formatCustomSquare,
  sanitizeCustomConfig,
  type ChaosVariant,
  type CustomBoardConfig,
  type CustomGameState,
} from './src/shared/customChess.ts';
import type {
  AiDifficulty,
  AiOpponent,
  ChatMessage,
  ClientWsMessage,
  ColorPreference,
  GameMode,
  GameResultReason,
  GameStatus,
  MoveRecord,
  PieceColor,
  PlayerSlotInfo,
  PublicRoomSummary,
  QuickMatchMode,
  RoomStatePayload,
  ServerWsMessage,
  TimeControlMinutes,
  TrainingFeedback,
  TrainingSuggestedMove,
} from './src/shared/types.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const ROOM_CHARSET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_IDLE_TTL_MS = 30 * 60 * 1000;

interface ServerPlayerSlot {
  seatIndex: 0 | 1;
  sessionId: string;
  name: string;
  color: PieceColor;
  connected: boolean;
  remainingMs: number;
  ws: WebSocket | null;
}

interface Room {
  code: string;
  mode: GameMode;
  isPublic: boolean;
  aiDifficulty: AiDifficulty;
  aiOpponent: AiOpponent;
  teamColor: PieceColor;
  activeCoopSeat: 0 | 1;
  startingCoopSeat: 0 | 1;
  isAiThinking: boolean;
  aiTimer: NodeJS.Timeout | null;
  status: GameStatus;
  chess: Chess;
  timeControlMinutes: TimeControlMinutes;
  clockActive: boolean;
  lastTurnTimestamp: number | null;
  seats: [ServerPlayerSlot | null, ServerPlayerSlot | null];
  teamRemainingMs: number;
  aiRemainingMs: number;
  moves: MoveRecord[];
  lastMove: { from: string; to: string } | null;
  winner: PieceColor | 'draw' | null;
  resultReason: GameResultReason;
  drawOfferFrom: PieceColor | null;
  rematchVotes: Set<0 | 1>;
  chat: ChatMessage[];
  createdAt: number;
  updatedAt: number;
  initialCustomConfig?: CustomBoardConfig | null;
  customState?: CustomGameState | null;
  isSoloCustom?: boolean;
  isChaosMode?: boolean;
  chaosVariant?: ChaosVariant;
  fenHistory: string[];
  lastTrainingFeedback: TrainingFeedback | null;
  trainingSuggestedMove: TrainingSuggestedMove | null;
  isCorrectingMistake?: boolean;
}

interface SocketMeta {
  roomCode: string | null;
  seatIndex: 0 | 1 | null;
  sessionId: string | null;
}

const rooms = new Map<string, Room>();
const socketMeta = new WeakMap<WebSocket, SocketMeta>();
let activeWss: WebSocketServer | null = null;

function sanitizeName(raw: string): string {
  const cleaned = raw.trim().replace(/\s+/g, ' ').slice(0, 18);
  return cleaned || 'Jugador';
}

function generateRoomCode(): string {
  for (let attempt = 0; attempt < 25; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      const idx = crypto.randomInt(0, ROOM_CHARSET.length);
      code += ROOM_CHARSET[idx];
    }
    if (!rooms.has(code)) {
      return code;
    }
  }
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

function createSystemMessage(text: string): ChatMessage {
  return {
    id: crypto.randomUUID(),
    senderName: 'Sistema',
    senderColor: 'system',
    senderSeat: 'system',
    text,
    timestamp: Date.now(),
    type: 'system',
  };
}

function appendChat(room: Room, message: ChatMessage): void {
  room.chat.push(message);
  if (room.chat.length > 120) {
    room.chat = room.chat.slice(room.chat.length - 120);
  }
}

function getDifficultyLabel(diff: AiDifficulty): string {
  if (diff === 'easy') return 'Fácil';
  if (diff === 'hard') return 'Difícil';
  if (diff === 'extreme') return 'Extremo';
  return 'Medio';
}

function getAiDisplayName(room: Room): string {
  if (room.aiOpponent === 'mittens') return 'Mittens';
  if (room.mode === 'training') return 'Coach Pixel';
  return 'IA Pixel';
}

const MITTENS_OPENERS = [
  'Miau. Me encanta escuchar el tic-tac de tu reloj... vamos a jugar.',
  'Purrr... qué peones tan tiernos tienes. Sería una lástima comérmelos.',
  'Miau~ No me subestimes por mis bigotes. «Aquí viene un nuevo retador»... o una nueva presa.',
];

const MITTENS_CAPTURE_LINES = [
  'Miau. Esa pieza parecía deliciosa.',
  'Purrr... un juguete menos para ti.',
  '¡Zarpazo limpio! Miau~',
  '«¡Es una trampa!»... lástima que caíste tarde.',
];

const MITTENS_QUEEN_LINES = [
  'Miau~ Qué reina tan sabrosa acabas de regalarme. ¿Gambito Botez?',
  'Adiós a tu majestad... «el pastel es una mentira», pero mi ataque es real.',
];

const MITTENS_CHECK_LINES = [
  'Jaque. ¿Escuchas ese ronroneo?',
  'Miau... tu rey huele a miedo. «¡No pasarás!»... ah sí, ya pasé.',
  'Cuidado con las garras. Jaque.',
];

const MITTENS_MIDGAME_TAUNTS = [
  'Miau. ¿Estás seguro de que querías mover ahí?',
  'Purrr... he calculado tus próximos 14 errores. Mi nivel supera los 9000.',
  'Un humano más, una siesta más. Google en passant, por cierto.',
  'Tus torres tiemblan. ¿Crees que puedes hacer un speedrun contra mí?',
];

function pickRandomLine(lines: string[]): string {
  return lines[Math.floor(Math.random() * lines.length)];
}

function createMittensChatMessage(room: Room, text: string): ChatMessage {
  const aiColor: PieceColor = room.teamColor === 'w' ? 'b' : 'w';
  return {
    id: crypto.randomUUID(),
    senderName: 'Mittens',
    senderColor: aiColor,
    senderSeat: 1,
    text,
    timestamp: Date.now(),
    type: 'chat',
  };
}

function createCoachChatMessage(room: Room, text: string): ChatMessage {
  const aiColor: PieceColor = room.teamColor === 'w' ? 'b' : 'w';
  return {
    id: crypto.randomUUID(),
    senderName: 'Coach Pixel',
    senderColor: aiColor,
    senderSeat: 1,
    text,
    timestamp: Date.now(),
    type: 'chat',
  };
}

function getEffectiveSeatRemainingMs(
  room: Room,
  slot: ServerPlayerSlot,
  now: number,
): number {
  if (room.timeControlMinutes === 0) return 0;

  if (room.mode === 'coop' || room.mode === 'solo' || room.mode === 'training') {
    if (
      room.status !== 'playing' ||
      !room.clockActive ||
      room.isAiThinking ||
      room.chess.turn() !== room.teamColor ||
      room.lastTurnTimestamp === null
    ) {
      return room.teamRemainingMs;
    }
    const elapsed = Math.max(0, now - room.lastTurnTimestamp);
    return Math.max(0, room.teamRemainingMs - elapsed);
  }

  const activeTurn =
    room.mode === 'editor' && room.customState
      ? room.customState.turn
      : room.chess.turn();

  if (
    room.status !== 'playing' ||
    !room.clockActive ||
    activeTurn !== slot.color ||
    room.lastTurnTimestamp === null
  ) {
    return slot.remainingMs;
  }
  const elapsed = Math.max(0, now - room.lastTurnTimestamp);
  return Math.max(0, slot.remainingMs - elapsed);
}

function serializeRoom(room: Room): RoomStatePayload {
  const now = Date.now();
  const seats: (PlayerSlotInfo | null)[] = room.seats.map((slot) =>
    slot
      ? {
          seatIndex: slot.seatIndex,
          name: slot.name,
          color: slot.color,
          connected: slot.connected,
          remainingMs: getEffectiveSeatRemainingMs(room, slot, now),
        }
      : null,
  );

  return {
    code: room.code,
    mode: room.mode,
    isPublic: room.isPublic,
    isSoloCustom: Boolean(room.isSoloCustom),
    isChaosMode: Boolean(room.isChaosMode),
    aiDifficulty: room.aiDifficulty,
    aiOpponent: room.aiOpponent,
    teamColor: room.teamColor,
    activeCoopSeat: room.activeCoopSeat,
    isAiThinking: room.isAiThinking,
    status: room.status,
    fen: room.chess.fen(),
    turn:
      room.mode === 'editor' && room.customState
        ? room.customState.turn
        : room.chess.turn(),
    inCheck:
      room.mode === 'editor' && room.customState
        ? room.customState.inCheck
        : room.chess.inCheck(),
    isCheckmate: room.chess.isCheckmate(),
    isDraw: room.chess.isDraw(),
    winner: room.winner,
    resultReason: room.resultReason,
    timeControlMinutes: room.timeControlMinutes,
    clockActive: room.clockActive,
    serverNow: now,
    lastTurnTimestamp: room.lastTurnTimestamp,
    seats,
    aiRemainingMs: room.aiRemainingMs,
    moves: room.moves,
    lastMove: room.lastMove,
    drawOfferFrom: room.drawOfferFrom,
    rematchVotes: Array.from(room.rematchVotes),
    chat: room.chat,
    customState: room.customState ?? null,
    lastTrainingFeedback: room.lastTrainingFeedback ?? null,
    trainingSuggestedMove: room.trainingSuggestedMove ?? null,
  };
}

function getPublicRoomsList(): PublicRoomSummary[] {
  const list: PublicRoomSummary[] = [];
  for (const room of rooms.values()) {
    if (
      !room.isPublic ||
      room.status !== 'waiting' ||
      room.mode === 'solo' ||
      room.mode === 'training' ||
      room.isSoloCustom
    ) {
      continue;
    }
    const s0 = room.seats[0];
    const s1 = room.seats[1];
    const host = s0 && !s1 ? s0 : s1 && !s0 ? s1 : null;
    if (!host || !host.connected) continue;

    const customSizeLabel =
      room.mode === 'editor' && room.initialCustomConfig
        ? `${room.initialCustomConfig.rows}×${room.initialCustomConfig.cols}`
        : undefined;

    list.push({
      code: room.code,
      mode: room.mode,
      aiDifficulty: room.mode === 'coop' ? room.aiDifficulty : undefined,
      hostName: host.name,
      hostColor: host.color,
      timeControlMinutes: room.timeControlMinutes,
      createdAt: room.createdAt,
      customSizeLabel,
      isChaosMode: Boolean(room.isChaosMode),
    });
  }
  list.sort((a, b) => b.createdAt - a.createdAt);
  return list;
}

function broadcastPublicRooms(): void {
  if (!activeWss) return;
  const payload: ServerWsMessage = {
    type: 'rooms:public_list',
    rooms: getPublicRoomsList(),
  };
  const serialized = JSON.stringify(payload);
  for (const client of activeWss.clients) {
    if (client.readyState !== WebSocket.OPEN) continue;
    const meta = socketMeta.get(client);
    if (meta?.roomCode) continue;
    client.send(serialized);
  }
}

function sendWs(ws: WebSocket | null, payload: ServerWsMessage): void {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  ws.send(JSON.stringify(payload));
}

function broadcastRoom(
  room: Room,
  payload: ServerWsMessage,
  excludeSeat?: 0 | 1,
): void {
  for (const slot of room.seats) {
    if (!slot) continue;
    if (excludeSeat !== undefined && excludeSeat === slot.seatIndex) continue;
    if (slot.ws && slot.ws.readyState === WebSocket.OPEN) {
      sendWs(slot.ws, payload);
    }
  }
}

function clearAiTimer(room: Room): void {
  if (room.aiTimer) {
    clearTimeout(room.aiTimer);
    room.aiTimer = null;
  }
  room.isAiThinking = false;
}

function detachSocketFromPreviousRoom(ws: WebSocket): void {
  const meta = socketMeta.get(ws);
  if (!meta || !meta.roomCode || meta.seatIndex === null) return;
  const prevRoom = rooms.get(meta.roomCode);
  let shouldBroadcastPublic = false;
  if (prevRoom) {
    const slot = prevRoom.seats[meta.seatIndex];
    if (slot && slot.ws === ws) {
      slot.ws = null;
      slot.connected = false;
      prevRoom.updatedAt = Date.now();
      shouldBroadcastPublic = prevRoom.isPublic;
      broadcastRoom(prevRoom, { type: 'room:sync', roomState: serializeRoom(prevRoom) });
    }
  }
  socketMeta.set(ws, { roomCode: null, seatIndex: null, sessionId: meta.sessionId });
  if (shouldBroadcastPublic) {
    broadcastPublicRooms();
  }
}

function evaluateChessTermination(room: Room): boolean {
  if (room.chess.isCheckmate()) {
    const winner: PieceColor = room.chess.turn() === 'w' ? 'b' : 'w';
    room.status = 'finished';
    room.winner = winner;
    room.resultReason = 'checkmate';
    room.clockActive = false;
    clearAiTimer(room);

    const aiLabel =
      room.aiOpponent === 'mittens'
        ? 'Mittens'
        : room.mode === 'training'
          ? 'Coach Pixel'
          : 'la IA Pixel';
    let winnerLabel: string;
    if (room.mode === 'coop') {
      winnerLabel = winner === room.teamColor ? 'Vuestro equipo' : aiLabel;
    } else if (room.mode === 'solo' || room.mode === 'training') {
      const playerName = room.seats[0]?.name || 'Jugador';
      winnerLabel = winner === room.teamColor ? playerName : aiLabel;
    } else {
      const winnerSlot = room.seats.find((s) => s?.color === winner);
      winnerLabel = winnerSlot?.name || (winner === 'w' ? 'Blancas' : 'Negras');
    }

    const msg = createSystemMessage(`¡Jaque mate! ${winnerLabel} gana la partida.`);
    appendChat(room, msg);
    broadcastRoom(room, { type: 'chat:message', message: msg });

    if (room.mode === 'training') {
      const coachTip =
        winner === room.teamColor
          ? '¡Excelente mate! Ganaste el entrenamiento. «¡La victoria es tuya!»'
          : 'Te dieron jaque mate, pero no pasa nada: puedes pulsar «Retroceder» para analizar dónde cambió la partida.';
      const coachMsg = createCoachChatMessage(room, coachTip);
      appendChat(room, coachMsg);
      broadcastRoom(room, { type: 'chat:message', message: coachMsg });
    }

    if (room.aiOpponent === 'mittens') {
      const catText =
        winner === room.teamColor
          ? '¿¡M-miau?! Imposible... nadie derrota a mis garras... ¡debo haber tenido lag!'
          : 'Miau. Tu rey ya no tiene dónde esconderse. «GG EZ», humano.';
      const catMsg = createMittensChatMessage(room, catText);
      appendChat(room, catMsg);
      broadcastRoom(room, { type: 'chat:message', message: catMsg });
    }
    return true;
  }

  if (room.chess.isDraw()) {
    room.status = 'finished';
    room.winner = 'draw';
    room.clockActive = false;
    clearAiTimer(room);
    if (room.chess.isStalemate()) {
      room.resultReason = 'stalemate';
    } else if (room.chess.isThreefoldRepetition()) {
      room.resultReason = 'threefold';
    } else if (room.chess.isInsufficientMaterial()) {
      room.resultReason = 'insufficient';
    } else {
      room.resultReason = 'fifty_move';
    }
    const msg = createSystemMessage('La partida terminó en tablas.');
    appendChat(room, msg);
    broadcastRoom(room, { type: 'chat:message', message: msg });
    if (room.aiOpponent === 'mittens') {
      const catMsg = createMittensChatMessage(
        room,
        'Hmph... tablas. Tuviste suerte de sobrevivir esta vez, miau.',
      );
      appendChat(room, catMsg);
      broadcastRoom(room, { type: 'chat:message', message: catMsg });
    }
    return true;
  }

  return false;
}

function resolveColor(pref: ColorPreference): PieceColor {
  if (pref === 'w' || pref === 'b') return pref;
  return crypto.randomInt(0, 2) === 0 ? 'w' : 'b';
}

function scheduleAiTurn(room: Room): void {
  if (room.status !== 'playing') return;

  if (room.mode === 'editor' && room.isSoloCustom && room.customState) {
    const aiColor: PieceColor = room.teamColor === 'w' ? 'b' : 'w';
    if (room.customState.turn !== aiColor) return;

    clearAiTimer(room);
    room.isAiThinking = true;

    room.aiTimer = setTimeout(() => {
      room.aiTimer = null;
      if (
        room.status !== 'playing' ||
        room.mode !== 'editor' ||
        !room.isSoloCustom ||
        !room.customState ||
        room.customState.turn !== aiColor
      ) {
        room.isAiThinking = false;
        return;
      }

      const aiChoice = chooseCustomAiMove(room.customState, aiColor, room.aiDifficulty);
      room.isAiThinking = false;

      if (!aiChoice) {
        room.status = 'finished';
        room.winner = room.teamColor;
        room.resultReason = 'checkmate';
        room.clockActive = false;
        broadcastRoom(room, { type: 'room:sync', roomState: serializeRoom(room) });
        return;
      }

      const { ok, nextState } = applyCustomMove(room.customState, aiChoice);
      if (!ok) {
        broadcastRoom(room, { type: 'room:sync', roomState: serializeRoom(room) });
        return;
      }

      room.customState = nextState;
      if (room.timeControlMinutes > 0) {
        room.clockActive = true;
        room.lastTurnTimestamp = Date.now();
      }

      const lastHist = nextState.moveHistory[nextState.moveHistory.length - 1];
      const rows = nextState.config.rows;
      const fromSq = formatCustomSquare(rows, aiChoice.from.r, aiChoice.from.c);
      const toSq = formatCustomSquare(rows, aiChoice.to.r, aiChoice.to.c);

      const moveRecord: MoveRecord = {
        san: lastHist?.notation || `${fromSq}-${toSq}`,
        from: fromSq,
        to: toSq,
        color: aiColor,
        piece: 'p',
        flags: '',
        actorName: getAiDisplayName(room),
      };

      room.moves.push(moveRecord);
      room.lastMove = { from: fromSq, to: toSq };
      room.updatedAt = Date.now();

      if (nextState.status === 'finished') {
        room.status = 'finished';
        room.winner = nextState.winner;
        room.resultReason = 'checkmate';
        room.clockActive = false;
        const msg = createSystemMessage(nextState.resultReason || 'Partida terminada.');
        appendChat(room, msg);
      } else if (nextState.turn === aiColor) {
        scheduleAiTurn(room);
      }

      broadcastRoom(room, {
        type: 'game:moved',
        roomState: serializeRoom(room),
        move: moveRecord,
      });
    }, 560);
    return;
  }

  if (room.mode !== 'coop' && room.mode !== 'solo' && room.mode !== 'training') return;
  const aiColor: PieceColor = room.teamColor === 'w' ? 'b' : 'w';
  if (room.chess.turn() !== aiColor) return;

  clearAiTimer(room);
  room.isAiThinking = true;
  const delayMs = room.aiOpponent === 'mittens' ? 320 : room.mode === 'training' ? 460 : 620;

  room.aiTimer = setTimeout(() => {
    room.aiTimer = null;
    if (
      room.status !== 'playing' ||
      (room.mode !== 'coop' && room.mode !== 'solo' && room.mode !== 'training') ||
      room.chess.turn() !== aiColor
    ) {
      room.isAiThinking = false;
      return;
    }

    const aiChoice = chooseAiMove(room.chess.fen(), aiColor, room.aiDifficulty);
    room.isAiThinking = false;

    if (!aiChoice) {
      evaluateChessTermination(room);
      broadcastRoom(room, { type: 'room:sync', roomState: serializeRoom(room) });
      return;
    }

    const result = room.chess.move({
      from: aiChoice.from,
      to: aiChoice.to,
      promotion: aiChoice.promotion,
    });

    if (!result) {
      broadcastRoom(room, { type: 'room:sync', roomState: serializeRoom(room) });
      return;
    }

    room.fenHistory.push(room.chess.fen());

    if (room.timeControlMinutes > 0) {
      room.clockActive = true;
      room.lastTurnTimestamp = Date.now();
    }

    const moveRecord: MoveRecord = {
      san: result.san,
      from: result.from,
      to: result.to,
      color: result.color,
      piece: result.piece,
      captured: result.captured,
      promotion: result.promotion,
      flags: result.flags,
      actorName: getAiDisplayName(room),
    };

    room.moves.push(moveRecord);
    room.lastMove = { from: result.from, to: result.to };
    room.updatedAt = Date.now();

    const ended = evaluateChessTermination(room);

    if (room.mode === 'training') {
      if (ended && room.resultReason === 'checkmate') {
        const coachMateMsg = createCoachChatMessage(
          room,
          '¡Jaque mate! Pero estamos entrenando: pulsa «Retroceder última jugada» para volver atrás y defender ese punto.',
        );
        appendChat(room, coachMateMsg);
        broadcastRoom(room, { type: 'chat:message', message: coachMateMsg });
      } else if (!ended && room.chess.inCheck()) {
        const coachCheckMsg = createCoachChatMessage(
          room,
          '¡Jaque a tu Rey! Protege al monarca... recuerda: «¡No pasarás!» solo funciona si bloqueas o escapas bien.',
        );
        appendChat(room, coachCheckMsg);
        broadcastRoom(room, { type: 'chat:message', message: coachCheckMsg });
      }
    }

    if (!ended && room.aiOpponent === 'mittens') {
      let taunt: string | null = null;
      if (result.captured === 'q') {
        taunt = pickRandomLine(MITTENS_QUEEN_LINES);
      } else if (room.chess.inCheck()) {
        taunt = pickRandomLine(MITTENS_CHECK_LINES);
      } else if (result.captured && Math.random() < 0.6) {
        taunt = pickRandomLine(MITTENS_CAPTURE_LINES);
      } else if (room.moves.length >= 8 && room.moves.length % 10 === 0) {
        taunt = pickRandomLine(MITTENS_MIDGAME_TAUNTS);
      }
      if (taunt) {
        const catMsg = createMittensChatMessage(room, taunt);
        appendChat(room, catMsg);
        broadcastRoom(room, { type: 'chat:message', message: catMsg });
      }
    }

    broadcastRoom(room, {
      type: 'game:moved',
      roomState: serializeRoom(room),
      move: moveRecord,
    });
  }, delayMs);
}

function handleMessage(ws: WebSocket, rawData: string): void {
  let parsed: ClientWsMessage;
  try {
    parsed = JSON.parse(rawData) as ClientWsMessage;
  } catch {
    sendWs(ws, { type: 'room:error', message: 'Mensaje inválido.' });
    return;
  }

  if (parsed.type === 'ping') {
    sendWs(ws, { type: 'pong' });
    return;
  }

  if (parsed.type === 'rooms:list_public') {
    sendWs(ws, { type: 'rooms:public_list', rooms: getPublicRoomsList() });
    return;
  }

  const joinOpenSeat = (
    room: Room,
    openSeatIndex: 0 | 1,
    playerName: string,
    incomingSessionId: string,
  ) => {
    const otherSeat = room.seats[openSeatIndex === 0 ? 1 : 0];
    const assignedColor: PieceColor =
      room.mode === 'coop'
        ? room.teamColor
        : otherSeat?.color === 'w'
          ? 'b'
          : 'w';

    const name = sanitizeName(playerName);
    const initialMs = room.timeControlMinutes * 60 * 1000;

    room.seats[openSeatIndex] = {
      seatIndex: openSeatIndex,
      sessionId: incomingSessionId,
      name,
      color: assignedColor,
      connected: true,
      remainingMs: initialMs,
      ws,
    };

    const bothPresent = Boolean(room.seats[0] && room.seats[1]);
    if (bothPresent && room.status === 'waiting') {
      room.status = 'playing';
    }
    room.updatedAt = Date.now();

    const joinText =
      room.mode === 'coop'
        ? `${name} se unió al equipo (${assignedColor === 'w' ? 'Blancas' : 'Negras'}). ¡Turnos alternados contra IA Pixel!`
        : `${name} se unió con ${assignedColor === 'w' ? 'Blancas' : 'Negras'}. ¡Comienza la partida!`;
    const joinMsg = createSystemMessage(joinText);
    appendChat(room, joinMsg);

    socketMeta.set(ws, {
      roomCode: room.code,
      seatIndex: openSeatIndex,
      sessionId: incomingSessionId,
    });

    if (room.mode === 'coop' && room.status === 'playing' && room.teamColor === 'b') {
      scheduleAiTurn(room);
    }

    sendWs(ws, {
      type: 'room:joined',
      roomState: serializeRoom(room),
      assignedColor,
      assignedSeat: openSeatIndex,
      sessionId: incomingSessionId,
    });
    broadcastRoom(
      room,
      { type: 'room:sync', roomState: serializeRoom(room) },
      openSeatIndex,
    );
    if (room.isPublic) {
      broadcastPublicRooms();
    }
  };

  if (parsed.type === 'room:create') {
    detachSocketFromPreviousRoom(ws);

    const allowedTimes: TimeControlMinutes[] = [0, 3, 5, 10, 15];
    const timeControl: TimeControlMinutes = allowedTimes.includes(parsed.timeControlMinutes)
      ? parsed.timeControlMinutes
      : 10;
    const isMittens = parsed.aiOpponent === 'mittens' || parsed.aiDifficulty === 'extreme';
    const mode: GameMode = isMittens
      ? 'solo'
      : parsed.mode === 'training'
        ? 'training'
        : parsed.mode === 'coop'
          ? 'coop'
          : parsed.mode === 'solo'
            ? 'solo'
            : 'versus';
    const aiDifficulty: AiDifficulty = isMittens
      ? 'extreme'
      : parsed.aiDifficulty === 'easy' || parsed.aiDifficulty === 'hard'
        ? parsed.aiDifficulty
        : 'medium';
    const aiOpponent: AiOpponent = isMittens ? 'mittens' : 'pixel';
    const isPublic = mode === 'solo' || mode === 'training' ? false : Boolean(parsed.isPublic);

    const code = generateRoomCode();
    const color = resolveColor(parsed.preferredColor);
    const sessionId = parsed.sessionId?.trim() || crypto.randomUUID();
    const name = sanitizeName(parsed.playerName);
    const initialMs = timeControl * 60 * 1000;
    const now = Date.now();
    const freshChess = new Chess();

    const introText = isMittens
      ? '¡Desafío Secreto! Has entrado al tablero de Mittens (Modo Extremo).'
      : mode === 'training'
        ? `Dojo de Entrenamiento (vs Coach Pixel ${getDifficultyLabel(aiDifficulty)}) iniciado.`
        : mode === 'solo'
          ? `Partida individual (vs IA ${getDifficultyLabel(aiDifficulty)}) iniciada.`
          : mode === 'coop'
            ? `Sala cooperativa ${isPublic ? 'pública ' : ''}${code} (vs IA ${getDifficultyLabel(aiDifficulty)}) creada por ${name}.`
            : isPublic
              ? `Sala pública ${code} creada por ${name}. Visible en Salas Abiertas y también por código.`
              : `Sala privada ${code} creada por ${name}. Comparte el código para iniciar el duelo.`;

    const room: Room = {
      code,
      mode,
      isPublic,
      aiDifficulty,
      aiOpponent,
      teamColor: color,
      activeCoopSeat: 0,
      startingCoopSeat: 0,
      isAiThinking: false,
      aiTimer: null,
      status: mode === 'solo' || mode === 'training' ? 'playing' : 'waiting',
      chess: freshChess,
      timeControlMinutes: timeControl,
      clockActive: false,
      lastTurnTimestamp: null,
      seats: [null, null],
      teamRemainingMs: initialMs,
      aiRemainingMs: initialMs,
      moves: [],
      lastMove: null,
      winner: null,
      resultReason: null,
      drawOfferFrom: null,
      rematchVotes: new Set<0 | 1>(),
      chat: [createSystemMessage(introText)],
      createdAt: now,
      updatedAt: now,
      fenHistory: [freshChess.fen()],
      lastTrainingFeedback: null,
      trainingSuggestedMove: null,
      isCorrectingMistake: false,
    };

    if (isMittens) {
      appendChat(room, createMittensChatMessage(room, pickRandomLine(MITTENS_OPENERS)));
    } else if (mode === 'training') {
      appendChat(
        room,
        createCoachChatMessage(
          room,
          '¡Bienvenido al Dojo! Soy Coach Pixel. Analizaré tus jugadas en vivo: puedes retroceder, pedir pistas y corregir errores. Como dicen en Reddit: «Google En Passant» y ¡a entrenar!',
        ),
      );
    }

    room.seats[0] = {
      seatIndex: 0,
      sessionId,
      name,
      color,
      connected: true,
      remainingMs: initialMs,
      ws,
    };

    rooms.set(code, room);
    socketMeta.set(ws, { roomCode: code, seatIndex: 0, sessionId });

    if ((mode === 'solo' || mode === 'training') && color === 'b') {
      scheduleAiTurn(room);
    }

    sendWs(ws, {
      type: 'room:joined',
      roomState: serializeRoom(room),
      assignedColor: color,
      assignedSeat: 0,
      sessionId,
    });
    if (isPublic) {
      broadcastPublicRooms();
    }
    return;
  }

  if (parsed.type === 'room:create_custom') {
    detachSocketFromPreviousRoom(ws);

    const allowedTimes: TimeControlMinutes[] = [0, 3, 5, 10, 15];
    const timeControl: TimeControlMinutes = allowedTimes.includes(parsed.timeControlMinutes)
      ? parsed.timeControlMinutes
      : 10;

    const isSoloCustom = Boolean(parsed.solo);
    const isChaosMode = Boolean(parsed.isChaosMode);
    const chaosVariant: ChaosVariant | undefined =
      parsed.chaosVariant === 'siege' ||
      parsed.chaosVariant === 'gold_rush' ||
      parsed.chaosVariant === 'storm'
        ? parsed.chaosVariant
        : undefined;
    const aiDifficulty: AiDifficulty =
      parsed.aiDifficulty === 'easy' || parsed.aiDifficulty === 'hard'
        ? parsed.aiDifficulty
        : 'medium';

    const cleanConfig = sanitizeCustomConfig(
      isChaosMode && chaosVariant ? createChaosPresetConfig(chaosVariant) : parsed.config,
    );
    const customState = createCustomGameState(cleanConfig);
    const isPublic = isSoloCustom ? false : Boolean(parsed.isPublic);
    const code = generateRoomCode();
    const color = resolveColor(parsed.preferredColor);
    const sessionId = parsed.sessionId?.trim() || crypto.randomUUID();
    const name = sanitizeName(parsed.playerName);
    const initialMs = timeControl * 60 * 1000;
    const now = Date.now();

    const introText = isChaosMode
      ? isSoloCustom
        ? `¡Ajedrez Caos Pixel (vs IA ${getDifficultyLabel(aiDifficulty)}) iniciado!`
        : `Sala secreta Caos Pixel ${isPublic ? 'pública ' : ''}${code} creada por ${name}.`
      : `Sala personalizada ${isPublic ? 'pública ' : ''}${code} (${cleanConfig.rows}×${cleanConfig.cols}) creada por ${name}.`;

    const room: Room = {
      code,
      mode: 'editor',
      isPublic,
      isSoloCustom,
      isChaosMode,
      chaosVariant,
      aiDifficulty,
      aiOpponent: 'pixel',
      teamColor: color,
      activeCoopSeat: 0,
      startingCoopSeat: 0,
      isAiThinking: false,
      aiTimer: null,
      status: isSoloCustom ? 'playing' : 'waiting',
      chess: new Chess(),
      timeControlMinutes: timeControl,
      clockActive: false,
      lastTurnTimestamp: null,
      seats: [null, null],
      teamRemainingMs: initialMs,
      aiRemainingMs: initialMs,
      moves: [],
      lastMove: null,
      winner: null,
      resultReason: null,
      drawOfferFrom: null,
      rematchVotes: new Set<0 | 1>(),
      chat: [createSystemMessage(introText)],
      createdAt: now,
      updatedAt: now,
      initialCustomConfig: cloneCustomConfig(cleanConfig),
      customState,
      fenHistory: [new Chess().fen()],
      lastTrainingFeedback: null,
      trainingSuggestedMove: null,
      isCorrectingMistake: false,
    };

    room.seats[0] = {
      seatIndex: 0,
      sessionId,
      name,
      color,
      connected: true,
      remainingMs: initialMs,
      ws,
    };

    rooms.set(code, room);
    socketMeta.set(ws, { roomCode: code, seatIndex: 0, sessionId });

    if (isSoloCustom && customState.turn !== color) {
      scheduleAiTurn(room);
    }

    sendWs(ws, {
      type: 'room:joined',
      roomState: serializeRoom(room),
      assignedColor: color,
      assignedSeat: 0,
      sessionId,
    });
    if (isPublic) {
      broadcastPublicRooms();
    }
    return;
  }

  if (parsed.type === 'room:quick_match') {
    detachSocketFromPreviousRoom(ws);

    const incomingSessionId = parsed.sessionId?.trim() || crypto.randomUUID();
    const desiredMode: QuickMatchMode =
      parsed.mode === 'coop' || parsed.mode === 'any' ? parsed.mode : 'versus';
    const allowedTimes: TimeControlMinutes[] = [0, 3, 5, 10, 15];
    const timeControl: TimeControlMinutes = allowedTimes.includes(parsed.timeControlMinutes)
      ? parsed.timeControlMinutes
      : 10;

    // Look for an open, connected public room matching the requested mode
    const candidates: Room[] = [];
    for (const room of rooms.values()) {
      if (
        !room.isPublic ||
        room.status !== 'waiting' ||
        room.mode === 'solo' ||
        room.mode === 'training'
      )
        continue;
      if (desiredMode !== 'any' && room.mode !== desiredMode) continue;
      if (room.seats.some((s) => s?.sessionId === incomingSessionId)) continue;
      const hasOpenSeat = !room.seats[0] || !room.seats[1];
      const hostConnected = Boolean(room.seats[0]?.connected || room.seats[1]?.connected);
      if (hasOpenSeat && hostConnected) {
        candidates.push(room);
      }
    }

    if (candidates.length > 0) {
      candidates.sort((a, b) => {
        const aTimeMatch = a.timeControlMinutes === timeControl ? 1 : 0;
        const bTimeMatch = b.timeControlMinutes === timeControl ? 1 : 0;
        if (aTimeMatch !== bTimeMatch) return bTimeMatch - aTimeMatch;
        return a.createdAt - b.createdAt;
      });
      const target = candidates[0];
      const openSeatIndex: 0 | 1 = !target.seats[0] ? 0 : 1;
      joinOpenSeat(target, openSeatIndex, parsed.playerName, incomingSessionId);
      return;
    }

    // No opponent waiting yet: create a public room with a real code so anyone can match or join
    const fallbackMode: GameMode = desiredMode === 'coop' ? 'coop' : 'versus';
    const aiDifficulty: AiDifficulty =
      parsed.aiDifficulty === 'easy' || parsed.aiDifficulty === 'hard'
        ? parsed.aiDifficulty
        : 'medium';
    const code = generateRoomCode();
    const color = resolveColor(parsed.preferredColor);
    const name = sanitizeName(parsed.playerName);
    const initialMs = timeControl * 60 * 1000;
    const now = Date.now();

    const room: Room = {
      code,
      mode: fallbackMode,
      isPublic: true,
      aiDifficulty,
      aiOpponent: 'pixel',
      teamColor: color,
      activeCoopSeat: 0,
      startingCoopSeat: 0,
      isAiThinking: false,
      aiTimer: null,
      status: 'waiting',
      chess: new Chess(),
      timeControlMinutes: timeControl,
      clockActive: false,
      lastTurnTimestamp: null,
      seats: [null, null],
      teamRemainingMs: initialMs,
      aiRemainingMs: initialMs,
      moves: [],
      lastMove: null,
      winner: null,
      resultReason: null,
      drawOfferFrom: null,
      rematchVotes: new Set<0 | 1>(),
      chat: [
        createSystemMessage(
          `Buscando rival online en sala pública ${code}. También puedes compartir el código con un amigo.`,
        ),
      ],
      createdAt: now,
      updatedAt: now,
      fenHistory: [new Chess().fen()],
      lastTrainingFeedback: null,
      trainingSuggestedMove: null,
      isCorrectingMistake: false,
    };

    room.seats[0] = {
      seatIndex: 0,
      sessionId: incomingSessionId,
      name,
      color,
      connected: true,
      remainingMs: initialMs,
      ws,
    };

    rooms.set(code, room);
    socketMeta.set(ws, { roomCode: code, seatIndex: 0, sessionId: incomingSessionId });

    sendWs(ws, {
      type: 'room:joined',
      roomState: serializeRoom(room),
      assignedColor: color,
      assignedSeat: 0,
      sessionId: incomingSessionId,
    });
    broadcastPublicRooms();
    return;
  }

  if (parsed.type === 'room:join' || parsed.type === 'room:reconnect') {
    const code = parsed.roomCode.trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) {
      sendWs(ws, {
        type: 'room:error',
        message: `No se encontró ninguna sala con el código "${code}".`,
      });
      return;
    }

    const incomingSessionId = parsed.sessionId?.trim() || crypto.randomUUID();

    // Check if reconnecting to an existing seat
    for (const seat of room.seats) {
      if (seat && seat.sessionId === incomingSessionId) {
        detachSocketFromPreviousRoom(ws);
        seat.ws = ws;
        seat.connected = true;
        if (parsed.type === 'room:join' && parsed.playerName.trim()) {
          seat.name = sanitizeName(parsed.playerName);
        }
        room.updatedAt = Date.now();
        socketMeta.set(ws, {
          roomCode: code,
          seatIndex: seat.seatIndex,
          sessionId: incomingSessionId,
        });

        sendWs(ws, {
          type: 'room:joined',
          roomState: serializeRoom(room),
          assignedColor: seat.color,
          assignedSeat: seat.seatIndex,
          sessionId: incomingSessionId,
        });
        broadcastRoom(
          room,
          { type: 'room:sync', roomState: serializeRoom(room) },
          seat.seatIndex,
        );
        if (room.isPublic && room.status === 'waiting') {
          broadcastPublicRooms();
        }
        return;
      }
    }

    if (parsed.type === 'room:reconnect') {
      sendWs(ws, {
        type: 'room:error',
        message: 'Tu sesión en esta sala ha expirado.',
      });
      return;
    }

    if (room.mode === 'solo' || room.mode === 'training' || room.isSoloCustom) {
      sendWs(ws, {
        type: 'room:error',
        message: 'Esta sala es una partida de 1 jugador.',
      });
      return;
    }

    // Find open seat
    const openSeatIndex: 0 | 1 | null = !room.seats[0] ? 0 : !room.seats[1] ? 1 : null;
    if (openSeatIndex === null) {
      sendWs(ws, {
        type: 'room:error',
        message: `La sala ${code} ya tiene 2 jugadores activos.`,
      });
      return;
    }

    detachSocketFromPreviousRoom(ws);
    joinOpenSeat(room, openSeatIndex, parsed.playerName, incomingSessionId);
    return;
  }

  // Subsequent events require an active room & player seat
  const meta = socketMeta.get(ws);
  if (!meta || !meta.roomCode || meta.seatIndex === null) {
    sendWs(ws, { type: 'room:error', message: 'No estás conectado a ninguna sala.' });
    return;
  }

  const room = rooms.get(meta.roomCode);
  if (!room) {
    sendWs(ws, { type: 'room:error', message: 'La sala ya no existe.' });
    return;
  }

  const playerSlot = room.seats[meta.seatIndex];
  if (!playerSlot || playerSlot.sessionId !== meta.sessionId) {
    sendWs(ws, { type: 'room:error', message: 'Sesión de jugador no válida.' });
    return;
  }

  room.updatedAt = Date.now();

  if (parsed.type === 'room:leave') {
    const leaveMsg = createSystemMessage(`${playerSlot.name} salió de la sala.`);
    appendChat(room, leaveMsg);
    const leavingSeat = meta.seatIndex;
    const wasPublic = room.isPublic;
    detachSocketFromPreviousRoom(ws);
    if (room.status === 'waiting') {
      room.seats[leavingSeat] = null;
      if (!room.seats[0] && !room.seats[1]) {
        clearAiTimer(room);
        rooms.delete(room.code);
      }
    }
    broadcastRoom(room, { type: 'chat:message', message: leaveMsg });
    if (wasPublic) {
      broadcastPublicRooms();
    }
    return;
  }

  if (parsed.type === 'room:set_public') {
    if (
      room.status !== 'waiting' ||
      room.mode === 'solo' ||
      room.mode === 'training' ||
      room.isSoloCustom
    )
      return;
    const nextPublic = Boolean(parsed.isPublic);
    if (room.isPublic === nextPublic) return;
    room.isPublic = nextPublic;
    const visMsg = createSystemMessage(
      nextPublic
        ? 'Sala abierta al público: cualquiera puede unirse desde Salas Abiertas o con el código.'
        : 'Sala cambiada a privada: solo se puede entrar con el código o enlace.',
    );
    appendChat(room, visMsg);
    broadcastRoom(room, { type: 'room:sync', roomState: serializeRoom(room) });
    broadcastPublicRooms();
    return;
  }

  if (parsed.type === 'chat:send') {
    const cleanText = parsed.text.trim().slice(0, 300);
    if (!cleanText) return;
    const chatMsg: ChatMessage = {
      id: crypto.randomUUID(),
      senderName: playerSlot.name,
      senderColor: playerSlot.color,
      senderSeat: playerSlot.seatIndex,
      text: cleanText,
      timestamp: Date.now(),
      type: 'chat',
    };
    appendChat(room, chatMsg);
    broadcastRoom(room, { type: 'chat:message', message: chatMsg });

    if (room.mode === 'training') {
      const low = cleanText.toLowerCase();
      let coachReply = '';
      if (low.includes('en passant')) {
        coachReply = '¡Santo infierno! Una jugada tan rara como legendaria: peón contra peón al paso.';
      } else if (low.includes('no pasaras') || low.includes('no pasarás')) {
        coachReply = '¡Gandalf aprobaría tu defensa en el centro! Mantén tus piezas conectadas.';
      } else if (low.includes('pista') || low.includes('ayuda') || low.includes('sugerencia') || low.includes('que hago') || low.includes('qué hago')) {
        if (room.status === 'playing' && room.chess.turn() === room.teamColor) {
          const hint = getTrainingHint(room.chess.fen(), room.teamColor);
          if (hint) {
            room.trainingSuggestedMove = hint.move;
            coachReply = `${hint.explanation} (Te lo dejé marcado en cian).`;
            broadcastRoom(room, { type: 'room:sync', roomState: serializeRoom(room) });
          } else {
            coachReply = 'En esta posición ya no quedan movimientos legales.';
          }
        } else {
          coachReply = 'Espera tu turno o pulsa «Retroceder» para analizar otra jugada.';
        }
      } else if (low.includes('error') || low.includes('opinas') || low.includes('mal') || low.includes('analisis') || low.includes('análisis')) {
        if (room.lastTrainingFeedback) {
          const fb = room.lastTrainingFeedback;
          coachReply = fb.bestMove
            ? `Sobre ${fb.san}: ${fb.explanation} Si quieres, pulsa «Corregir» para intentar ${fb.bestMove.san}.`
            : `Sobre ${fb.san}: ${fb.explanation}`;
        } else {
          coachReply = 'Haz una jugada primero para que pueda evaluar tus amenazas, capturas y errores.';
        }
      } else if (low.includes('gracias')) {
        coachReply = '¡De nada! Como en cualquier gran RPG, subir de nivel cuesta práctica... y menos gambitos Botez.';
      } else if (room.lastTrainingFeedback && (room.lastTrainingFeedback.quality === 'mistake' || room.lastTrainingFeedback.quality === 'blunder' || room.lastTrainingFeedback.quality === 'inaccuracy')) {
        coachReply = `Recuerda que tienes pendiente revisar ${room.lastTrainingFeedback.san}. Puedes usar «Corregir» o «Retroceder» en cualquier momento.`;
      } else {
        coachReply = 'Aquí estoy observando cada casilla. Pregúntame por tu último error, pídeme una «pista» o sigue jugando.';
      }

      const replyMsg = createCoachChatMessage(room, coachReply);
      appendChat(room, replyMsg);
      broadcastRoom(room, { type: 'chat:message', message: replyMsg });
    } else if (room.aiOpponent === 'mittens') {
      const catMsg = createMittensChatMessage(
        room,
        pickRandomLine([
          'Miau~ Hablar no salvará a tu rey.',
          'Purrr... ¿intentas negociar con una gata de nivel extremo?',
          '«El pastel es una mentira», y tu ventaja también. Miau.',
        ]),
      );
      appendChat(room, catMsg);
      broadcastRoom(room, { type: 'chat:message', message: catMsg });
    }
    return;
  }

  if (parsed.type === 'chat:typing') {
    broadcastRoom(
      room,
      {
        type: 'chat:typing',
        seatIndex: playerSlot.seatIndex,
        name: playerSlot.name,
        isTyping: Boolean(parsed.isTyping),
      },
      playerSlot.seatIndex,
    );
    return;
  }

  if (parsed.type === 'game:move') {
    if (room.status !== 'playing') {
      sendWs(ws, { type: 'room:error', message: 'La partida aún no está en curso.' });
      return;
    }

    if (room.mode === 'editor' && room.customState) {
      if (room.isAiThinking || room.customState.turn !== playerSlot.color) {
        sendWs(ws, {
          type: 'room:error',
          message: room.isAiThinking ? 'Es el turno de la IA.' : 'No es tu turno.',
        });
        return;
      }
      if (!parsed.customFrom || !parsed.customTo) {
        sendWs(ws, { type: 'room:error', message: 'Coordenadas inválidas.' });
        return;
      }

      const now = Date.now();
      if (room.timeControlMinutes > 0 && room.clockActive && room.lastTurnTimestamp !== null) {
        const elapsed = Math.max(0, now - room.lastTurnTimestamp);
        playerSlot.remainingMs = Math.max(0, playerSlot.remainingMs - elapsed);
        if (playerSlot.remainingMs <= 0) {
          const oppColor: PieceColor = playerSlot.color === 'w' ? 'b' : 'w';
          room.status = 'finished';
          room.winner = oppColor;
          room.resultReason = 'timeout';
          room.clockActive = false;
          clearAiTimer(room);
          const msg = createSystemMessage(`Tiempo agotado para ${playerSlot.name}.`);
          appendChat(room, msg);
          broadcastRoom(room, { type: 'room:sync', roomState: serializeRoom(room) });
          return;
        }
      }

      const { ok, nextState } = applyCustomMove(room.customState, {
        from: parsed.customFrom,
        to: parsed.customTo,
        promotion: parsed.promotion,
      });

      if (!ok) {
        sendWs(ws, { type: 'room:error', message: 'Movimiento ilegal.' });
        sendWs(ws, { type: 'room:sync', roomState: serializeRoom(room) });
        return;
      }

      room.customState = nextState;
      room.drawOfferFrom = null;
      if (room.timeControlMinutes > 0) {
        room.clockActive = true;
        room.lastTurnTimestamp = now;
      }

      const lastHistory = nextState.moveHistory[nextState.moveHistory.length - 1];
      const moveRecord: MoveRecord = {
        san: lastHistory?.notation || `${parsed.from}-${parsed.to}`,
        from: parsed.from,
        to: parsed.to,
        color: playerSlot.color,
        piece: 'p',
        flags: '',
        actorName: playerSlot.name,
      };
      room.moves.push(moveRecord);
      room.lastMove = { from: parsed.from, to: parsed.to };

      if (nextState.status === 'finished') {
        room.status = 'finished';
        room.winner = nextState.winner;
        room.resultReason = 'checkmate';
        room.clockActive = false;
        clearAiTimer(room);
        const msg = createSystemMessage(nextState.resultReason || 'Partida terminada.');
        appendChat(room, msg);
      } else if (room.isSoloCustom && nextState.turn !== playerSlot.color) {
        scheduleAiTurn(room);
      }

      broadcastRoom(room, {
        type: 'game:moved',
        roomState: serializeRoom(room),
        move: moveRecord,
      });
      return;
    }

    if (room.mode === 'coop') {
      if (room.isAiThinking || room.chess.turn() !== room.teamColor) {
        sendWs(ws, { type: 'room:error', message: 'Es el turno de la IA.' });
        return;
      }
      if (playerSlot.seatIndex !== room.activeCoopSeat) {
        const activePartner = room.seats[room.activeCoopSeat]?.name || 'tu aliado';
        sendWs(ws, {
          type: 'room:error',
          message: `En este turno juega ${activePartner}.`,
        });
        return;
      }
    } else if (room.mode === 'solo' || room.mode === 'training') {
      if (room.isAiThinking || room.chess.turn() !== playerSlot.color) {
        sendWs(ws, { type: 'room:error', message: 'Es el turno de la IA.' });
        return;
      }
    } else if (room.chess.turn() !== playerSlot.color) {
      sendWs(ws, { type: 'room:error', message: 'No es tu turno.' });
      return;
    }

    const now = Date.now();
    if (room.timeControlMinutes > 0 && room.clockActive && room.lastTurnTimestamp !== null) {
      const elapsed = Math.max(0, now - room.lastTurnTimestamp);
      if (room.mode === 'coop' || room.mode === 'solo' || room.mode === 'training') {
        room.teamRemainingMs = Math.max(0, room.teamRemainingMs - elapsed);
        if (room.teamRemainingMs <= 0) {
          room.status = 'finished';
          room.winner = room.teamColor === 'w' ? 'b' : 'w';
          room.resultReason = 'timeout';
          room.clockActive = false;
          clearAiTimer(room);
          const msg = createSystemMessage(
            room.mode === 'solo' || room.mode === 'training'
              ? `¡Tiempo agotado para ${playerSlot.name}!`
              : '¡Tiempo agotado para vuestro equipo!',
          );
          appendChat(room, msg);
          broadcastRoom(room, { type: 'room:sync', roomState: serializeRoom(room) });
          return;
        }
      } else {
        playerSlot.remainingMs = Math.max(0, playerSlot.remainingMs - elapsed);
        if (playerSlot.remainingMs <= 0) {
          const oppColor: PieceColor = playerSlot.color === 'w' ? 'b' : 'w';
          room.status = 'finished';
          room.winner = oppColor;
          room.resultReason = 'timeout';
          room.clockActive = false;
          const msg = createSystemMessage(`Tiempo agotado para ${playerSlot.name}.`);
          appendChat(room, msg);
          broadcastRoom(room, { type: 'room:sync', roomState: serializeRoom(room) });
          return;
        }
      }
    }

    const fenBefore = room.chess.fen();
    let result;
    try {
      result = room.chess.move({
        from: parsed.from,
        to: parsed.to,
        promotion: parsed.promotion,
      });
    } catch {
      result = null;
    }

    if (!result) {
      sendWs(ws, { type: 'room:error', message: 'Movimiento ilegal.' });
      sendWs(ws, { type: 'room:sync', roomState: serializeRoom(room) });
      return;
    }

    room.drawOfferFrom = null;

    if (room.timeControlMinutes > 0) {
      room.clockActive = true;
      room.lastTurnTimestamp = now;
    }

    const moveRecord: MoveRecord = {
      san: result.san,
      from: result.from,
      to: result.to,
      color: result.color,
      piece: result.piece,
      captured: result.captured,
      promotion: result.promotion,
      flags: result.flags,
      actorName: playerSlot.name,
      actorSeat: playerSlot.seatIndex,
    };

    room.moves.push(moveRecord);
    room.fenHistory.push(room.chess.fen());
    room.lastMove = { from: result.from, to: result.to };

    if (room.mode === 'coop') {
      room.activeCoopSeat = room.activeCoopSeat === 0 ? 1 : 0;
    }

    if (room.mode === 'training') {
      room.trainingSuggestedMove = null;
      const moveIdx = room.moves.length - 1;
      const feedback = analyzePlayerMove(
        fenBefore,
        {
          from: result.from,
          to: result.to,
          promotion: result.promotion as 'q' | 'r' | 'b' | 'n' | undefined,
        },
        playerSlot.color,
        moveIdx,
      );
      room.lastTrainingFeedback = feedback;

      const wasCorrecting = Boolean(room.isCorrectingMistake);
      room.isCorrectingMistake = false;

      if (feedback) {
        if (wasCorrecting && (feedback.quality === 'good' || feedback.quality === 'brilliant')) {
          appendChat(
            room,
            createCoachChatMessage(
              room,
              `¡Excelente corrección con ${result.san}! Cambiaste el desliz por una jugada precisa. «Ahora estás jugando con portales mentales».`,
            ),
          );
        } else if (
          feedback.quality !== 'good' ||
          feedback.explanation.includes('En Passant') ||
          feedback.explanation.includes('9000') ||
          feedback.explanation.includes('pasarás')
        ) {
          appendChat(room, createCoachChatMessage(room, feedback.explanation));
        } else if (room.moves.length <= 2 || room.moves.length % 4 === 0) {
          appendChat(room, createCoachChatMessage(room, feedback.explanation));
        }
      }
    }

    const ended = evaluateChessTermination(room);
    if (!ended && (room.mode === 'coop' || room.mode === 'solo' || room.mode === 'training')) {
      scheduleAiTurn(room);
    }

    broadcastRoom(room, {
      type: 'game:moved',
      roomState: serializeRoom(room),
      move: moveRecord,
    });
    return;
  }

  if (parsed.type === 'training:undo') {
    if (room.mode !== 'training' || room.moves.length === 0) return;
    clearAiTimer(room);

    const lastMovedByPlayer =
      room.moves[room.moves.length - 1]?.color === room.teamColor;
    const pliesToUndo =
      !lastMovedByPlayer && room.moves.length >= 2 ? 2 : 1;
    const targetLen = Math.max(0, room.moves.length - pliesToUndo);
    const targetFen = room.fenHistory[targetLen] || new Chess().fen();

    room.chess = new Chess(targetFen);
    room.moves = room.moves.slice(0, targetLen);
    room.fenHistory = room.fenHistory.slice(0, targetLen + 1);
    const prevMove = room.moves[room.moves.length - 1];
    room.lastMove = prevMove ? { from: prevMove.from, to: prevMove.to } : null;
    room.status = 'playing';
    room.winner = null;
    room.resultReason = null;
    room.drawOfferFrom = null;
    room.clockActive = false;
    room.lastTurnTimestamp = null;
    room.lastTrainingFeedback = null;
    room.trainingSuggestedMove = null;
    room.isCorrectingMistake = false;

    appendChat(
      room,
      createCoachChatMessage(
        room,
        'Retrocedimos en la línea temporal. ¡Tienes otra oportunidad para elegir tu jugada!',
      ),
    );
    if (room.chess.turn() !== room.teamColor) {
      scheduleAiTurn(room);
    }
    broadcastRoom(room, { type: 'room:sync', roomState: serializeRoom(room) });
    return;
  }

  if (parsed.type === 'training:retry_mistake') {
    if (room.mode !== 'training' || room.moves.length === 0) return;
    clearAiTimer(room);

    const fb = room.lastTrainingFeedback;
    let targetLen: number;
    if (fb && fb.moveIndex >= 0 && fb.moveIndex < room.moves.length) {
      targetLen = fb.moveIndex;
    } else {
      const lastPlayerIdx = [...room.moves]
        .reverse()
        .findIndex((m) => m.color === room.teamColor);
      targetLen =
        lastPlayerIdx >= 0 ? room.moves.length - 1 - lastPlayerIdx : Math.max(0, room.moves.length - 1);
    }

    const targetFen = room.fenHistory[targetLen] || new Chess().fen();
    room.chess = new Chess(targetFen);
    room.moves = room.moves.slice(0, targetLen);
    room.fenHistory = room.fenHistory.slice(0, targetLen + 1);
    const prevMove = room.moves[room.moves.length - 1];
    room.lastMove = prevMove ? { from: prevMove.from, to: prevMove.to } : null;
    room.status = 'playing';
    room.winner = null;
    room.resultReason = null;
    room.drawOfferFrom = null;
    room.clockActive = false;
    room.lastTurnTimestamp = null;

    let suggestion = fb?.bestMove ?? null;
    if (!suggestion) {
      const hint = getTrainingHint(targetFen, room.teamColor);
      suggestion = hint?.move ?? null;
    }
    room.trainingSuggestedMove = suggestion;
    room.isCorrectingMistake = true;

    const coachMsg =
      fb && suggestion
        ? `Rebobinamos justo antes de ${fb.san}. Juega ${suggestion.san} (${suggestion.from} → ${suggestion.to}) marcado en cian para corregir el error.`
        : 'Posición restaurada. Observa la jugada recomendada en el tablero.';

    appendChat(room, createCoachChatMessage(room, coachMsg));
    if (room.chess.turn() !== room.teamColor) {
      scheduleAiTurn(room);
    }
    broadcastRoom(room, { type: 'room:sync', roomState: serializeRoom(room) });
    return;
  }

  if (parsed.type === 'training:hint') {
    if (
      room.mode !== 'training' ||
      room.status !== 'playing' ||
      room.isAiThinking ||
      room.chess.turn() !== room.teamColor
    ) {
      return;
    }
    const hint = getTrainingHint(room.chess.fen(), room.teamColor);
    if (!hint) return;
    room.trainingSuggestedMove = hint.move;
    appendChat(room, createCoachChatMessage(room, `Pista: ${hint.explanation}`));
    broadcastRoom(room, { type: 'room:sync', roomState: serializeRoom(room) });
    return;
  }

  if (parsed.type === 'game:resign') {
    if (room.status !== 'playing') return;
    clearAiTimer(room);
    const winner: PieceColor =
      room.mode === 'coop' ||
      room.mode === 'solo' ||
      room.mode === 'training' ||
      room.isSoloCustom
        ? room.teamColor === 'w'
          ? 'b'
          : 'w'
        : playerSlot.color === 'w'
          ? 'b'
          : 'w';
    room.status = 'finished';
    room.winner = winner;
    room.resultReason = 'resign';
    room.clockActive = false;
    room.drawOfferFrom = null;

    const text =
      room.mode === 'coop'
        ? `${playerSlot.name} rindió la partida cooperativa ante la IA.`
        : room.mode === 'solo' || room.mode === 'training' || room.isSoloCustom
          ? room.aiOpponent === 'mittens'
            ? `${playerSlot.name} se rindió ante Mittens.`
            : room.mode === 'training'
              ? `${playerSlot.name} finalizó el entrenamiento.`
              : `${playerSlot.name} se rindió ante la IA.`
          : `${playerSlot.name} se rindió.`;
    const msg = createSystemMessage(text);
    appendChat(room, msg);
    if (room.aiOpponent === 'mittens') {
      appendChat(
        room,
        createMittensChatMessage(room, '¿Ya te rindes? Apenas estaba afilando mis garras. Miau~'),
      );
    } else if (room.mode === 'training') {
      appendChat(
        room,
        createCoachChatMessage(
          room,
          'Buena sesión de práctica. Puedes usar «Retroceder» o pedir revancha cuando quieras.',
        ),
      );
    }
    broadcastRoom(room, { type: 'room:sync', roomState: serializeRoom(room) });
    return;
  }

  if (parsed.type === 'game:draw_offer') {
    if (
      room.mode === 'coop' ||
      room.mode === 'solo' ||
      room.mode === 'training' ||
      room.isSoloCustom ||
      room.status !== 'playing'
    )
      return;
    if (room.drawOfferFrom === playerSlot.color) return;
    room.drawOfferFrom = playerSlot.color;

    const msg = createSystemMessage(`${playerSlot.name} ofreció tablas.`);
    appendChat(room, msg);
    broadcastRoom(room, { type: 'room:sync', roomState: serializeRoom(room) });
    return;
  }

  if (parsed.type === 'game:draw_respond') {
    if (
      room.mode === 'coop' ||
      room.mode === 'solo' ||
      room.mode === 'training' ||
      room.isSoloCustom ||
      room.status !== 'playing' ||
      !room.drawOfferFrom ||
      room.drawOfferFrom === playerSlot.color
    ) {
      return;
    }

    if (parsed.accept) {
      room.status = 'finished';
      room.winner = 'draw';
      room.resultReason = 'draw_agreement';
      room.clockActive = false;
      room.drawOfferFrom = null;
      const msg = createSystemMessage('Tablas acordadas por ambos jugadores.');
      appendChat(room, msg);
    } else {
      room.drawOfferFrom = null;
      const msg = createSystemMessage(`${playerSlot.name} rechazó la oferta de tablas.`);
      appendChat(room, msg);
    }
    broadcastRoom(room, { type: 'room:sync', roomState: serializeRoom(room) });
    return;
  }

  if (parsed.type === 'game:rematch') {
    if (room.status !== 'finished') return;

    if (room.mode === 'solo' || room.mode === 'training' || room.isSoloCustom) {
      clearAiTimer(room);
      const initialMs = room.timeControlMinutes * 60 * 1000;
      room.teamColor = room.teamColor === 'w' ? 'b' : 'w';
      room.teamRemainingMs = initialMs;
      if (room.seats[0]) {
        room.seats[0].color = room.teamColor;
        room.seats[0].remainingMs = initialMs;
      }

      room.chess = new Chess();
      room.fenHistory = [room.chess.fen()];
      room.lastTrainingFeedback = null;
      room.trainingSuggestedMove = null;
      room.isCorrectingMistake = false;
      if (room.mode === 'editor') {
        const nextCfg =
          room.isChaosMode && room.chaosVariant === 'storm'
            ? createChaosPresetConfig('storm')
            : room.initialCustomConfig
              ? cloneCustomConfig(room.initialCustomConfig)
              : null;
        if (nextCfg) {
          room.initialCustomConfig = cloneCustomConfig(nextCfg);
          room.customState = createCustomGameState(nextCfg);
        }
      }
      room.status = 'playing';
      room.clockActive = false;
      room.lastTurnTimestamp = null;
      room.moves = [];
      room.lastMove = null;
      room.winner = null;
      room.resultReason = null;
      room.drawOfferFrom = null;
      room.rematchVotes.clear();

      const msg = createSystemMessage(
        `¡Nueva partida! Juegas con ${room.teamColor === 'w' ? 'Blancas' : 'Negras'}.`,
      );
      appendChat(room, msg);
      if (room.aiOpponent === 'mittens') {
        appendChat(
          room,
          createMittensChatMessage(room, '¿Otra vez? Purrr... me encantan las presas persistentes.'),
        );
      } else if (room.mode === 'training') {
        appendChat(
          room,
          createCoachChatMessage(
            room,
            `¡Nueva ronda de entrenamiento con ${room.teamColor === 'w' ? 'Blancas' : 'Negras'}! Esta vez será aún mejor.`,
          ),
        );
      }

      const needAiMove =
        room.mode === 'editor' && room.customState
          ? room.customState.turn !== room.teamColor
          : room.teamColor === 'b';
      if (needAiMove) {
        scheduleAiTurn(room);
      }

      if (room.seats[0]?.ws) {
        sendWs(room.seats[0].ws, {
          type: 'room:joined',
          roomState: serializeRoom(room),
          assignedColor: room.teamColor,
          assignedSeat: 0,
          sessionId: room.seats[0].sessionId,
        });
      }
      return;
    }

    if (!room.seats[0] || !room.seats[1]) return;

    room.rematchVotes.add(playerSlot.seatIndex);
    if (room.rematchVotes.size === 1) {
      const msg = createSystemMessage(`${playerSlot.name} solicita revancha.`);
      appendChat(room, msg);
      broadcastRoom(room, { type: 'room:sync', roomState: serializeRoom(room) });
      return;
    }

    clearAiTimer(room);
    const initialMs = room.timeControlMinutes * 60 * 1000;

    if (room.mode === 'coop') {
      room.teamColor = room.teamColor === 'w' ? 'b' : 'w';
      room.startingCoopSeat = room.startingCoopSeat === 0 ? 1 : 0;
      room.activeCoopSeat = room.startingCoopSeat;
      room.teamRemainingMs = initialMs;
      for (const s of room.seats) {
        if (s) {
          s.color = room.teamColor;
          s.remainingMs = initialMs;
        }
      }
    } else {
      const s0 = room.seats[0];
      const s1 = room.seats[1];
      s0.color = s0.color === 'w' ? 'b' : 'w';
      s1.color = s1.color === 'w' ? 'b' : 'w';
      s0.remainingMs = initialMs;
      s1.remainingMs = initialMs;
    }

    room.chess = new Chess();
    if (room.mode === 'editor') {
      const nextCfg =
        room.isChaosMode && room.chaosVariant === 'storm'
          ? createChaosPresetConfig('storm')
          : room.initialCustomConfig
            ? cloneCustomConfig(room.initialCustomConfig)
            : null;
      if (nextCfg) {
        room.initialCustomConfig = cloneCustomConfig(nextCfg);
        room.customState = createCustomGameState(nextCfg);
      }
    }
    room.status = 'playing';
    room.clockActive = false;
    room.lastTurnTimestamp = null;
    room.moves = [];
    room.lastMove = null;
    room.winner = null;
    room.resultReason = null;
    room.drawOfferFrom = null;
    room.rematchVotes.clear();

    const rematchText =
      room.mode === 'coop'
        ? `¡Revancha iniciada! Vuestro equipo juega con ${room.teamColor === 'w' ? 'Blancas' : 'Negras'}.`
        : '¡Revancha aceptada! Colores alternados.';
    const msg = createSystemMessage(rematchText);
    appendChat(room, msg);

    if (room.mode === 'coop' && room.teamColor === 'b') {
      scheduleAiTurn(room);
    }

    const payload = serializeRoom(room);
    for (const seat of room.seats) {
      if (seat?.ws) {
        sendWs(seat.ws, {
          type: 'room:joined',
          roomState: payload,
          assignedColor: seat.color,
          assignedSeat: seat.seatIndex,
          sessionId: seat.sessionId,
        });
      }
    }
  }
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      activeRooms: rooms.size,
      publicRooms: getPublicRoomsList().length,
    });
  });

  app.get('/api/room/:code', (req, res) => {
    const code = String(req.params.code || '').trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) {
      res.status(404).json({ exists: false, message: 'Sala no encontrada' });
      return;
    }
    const openSeats = (!room.seats[0] ? 1 : 0) + (!room.seats[1] ? 1 : 0);
    res.json({
      exists: true,
      code: room.code,
      mode: room.mode,
      isPublic: room.isPublic,
      status: room.status,
      openSeats,
      timeControlMinutes: room.timeControlMinutes,
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });
  activeWss = wss;

  wss.on('connection', (ws) => {
    socketMeta.set(ws, { roomCode: null, seatIndex: null, sessionId: null });
    sendWs(ws, { type: 'rooms:public_list', rooms: getPublicRoomsList() });

    ws.on('message', (data) => {
      handleMessage(ws, data.toString());
    });

    ws.on('close', () => {
      detachSocketFromPreviousRoom(ws);
    });
  });

  // Authoritative clock & idle room cleanup loop
  setInterval(() => {
    const now = Date.now();
    let removedPublicRoom = false;
    for (const [code, room] of rooms.entries()) {
      const bothDisconnected =
        (!room.seats[0] || !room.seats[0].connected) &&
        (!room.seats[1] || !room.seats[1].connected);

      if (bothDisconnected && now - room.updatedAt > ROOM_IDLE_TTL_MS) {
        if (room.isPublic) removedPublicRoom = true;
        clearAiTimer(room);
        rooms.delete(code);
        continue;
      }

      if (
        room.status === 'playing' &&
        room.timeControlMinutes > 0 &&
        room.clockActive &&
        room.lastTurnTimestamp !== null
      ) {
        if (room.mode === 'coop' || room.mode === 'solo' || room.mode === 'training') {
          if (!room.isAiThinking && room.chess.turn() === room.teamColor) {
            const elapsed = Math.max(0, now - room.lastTurnTimestamp);
            const remaining = Math.max(0, room.teamRemainingMs - elapsed);
            if (remaining <= 0) {
              room.teamRemainingMs = 0;
              room.status = 'finished';
              room.winner = room.teamColor === 'w' ? 'b' : 'w';
              room.resultReason = 'timeout';
              room.clockActive = false;
              clearAiTimer(room);
              const msg = createSystemMessage(
                room.mode === 'solo' || room.mode === 'training'
                  ? `¡Tiempo agotado para ${room.seats[0]?.name || 'Jugador'}!`
                  : '¡Tiempo agotado para vuestro equipo!',
              );
              appendChat(room, msg);
              broadcastRoom(room, { type: 'room:sync', roomState: serializeRoom(room) });
            }
          }
        } else {
          const turnColor =
            room.mode === 'editor' && room.customState
              ? room.customState.turn
              : room.chess.turn();
          const activeSlot = room.seats.find((s) => s?.color === turnColor);
          if (activeSlot) {
            const remaining = getEffectiveSeatRemainingMs(room, activeSlot, now);
            if (remaining <= 0) {
              activeSlot.remainingMs = 0;
              const winner: PieceColor = turnColor === 'w' ? 'b' : 'w';
              room.status = 'finished';
              room.winner = winner;
              room.resultReason = 'timeout';
              room.clockActive = false;
              room.drawOfferFrom = null;
              const msg = createSystemMessage(`¡Tiempo agotado para ${activeSlot.name}!`);
              appendChat(room, msg);
              broadcastRoom(room, { type: 'room:sync', roomState: serializeRoom(room) });
            }
          }
        }
      }
    }
    if (removedPublicRoom) {
      broadcastPublicRooms();
    }
  }, 500);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Ajedrez Pixel server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
