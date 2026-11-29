import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Chess } from 'chess.js';
import dotenv from 'dotenv';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import { chooseAiMove } from './src/server/chessAi.ts';
import {
  applyCustomMove,
  cloneCustomConfig,
  createCustomGameState,
  sanitizeCustomConfig,
  type CustomBoardConfig,
  type CustomGameState,
} from './src/shared/customChess.ts';
import type {
  AiDifficulty,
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
  return 'Medio';
}

function getEffectiveSeatRemainingMs(
  room: Room,
  slot: ServerPlayerSlot,
  now: number,
): number {
  if (room.timeControlMinutes === 0) return 0;

  if (room.mode === 'coop' || room.mode === 'solo') {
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
    aiDifficulty: room.aiDifficulty,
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
  };
}

function getPublicRoomsList(): PublicRoomSummary[] {
  const list: PublicRoomSummary[] = [];
  for (const room of rooms.values()) {
    if (!room.isPublic || room.status !== 'waiting' || room.mode === 'solo') continue;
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

    let winnerLabel: string;
    if (room.mode === 'coop') {
      winnerLabel = winner === room.teamColor ? 'Vuestro equipo' : 'la IA Pixel';
    } else if (room.mode === 'solo') {
      const playerName = room.seats[0]?.name || 'Jugador';
      winnerLabel = winner === room.teamColor ? playerName : 'la IA Pixel';
    } else {
      const winnerSlot = room.seats.find((s) => s?.color === winner);
      winnerLabel = winnerSlot?.name || (winner === 'w' ? 'Blancas' : 'Negras');
    }

    const msg = createSystemMessage(`¡Jaque mate! ${winnerLabel} gana la partida.`);
    appendChat(room, msg);
    broadcastRoom(room, { type: 'chat:message', message: msg });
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
    return true;
  }

  return false;
}

function resolveColor(pref: ColorPreference): PieceColor {
  if (pref === 'w' || pref === 'b') return pref;
  return crypto.randomInt(0, 2) === 0 ? 'w' : 'b';
}

function scheduleAiTurn(room: Room): void {
  if ((room.mode !== 'coop' && room.mode !== 'solo') || room.status !== 'playing') return;
  const aiColor: PieceColor = room.teamColor === 'w' ? 'b' : 'w';
  if (room.chess.turn() !== aiColor) return;

  clearAiTimer(room);
  room.isAiThinking = true;

  room.aiTimer = setTimeout(() => {
    room.aiTimer = null;
    if (
      room.status !== 'playing' ||
      (room.mode !== 'coop' && room.mode !== 'solo') ||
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
      actorName: 'IA Pixel',
    };

    room.moves.push(moveRecord);
    room.lastMove = { from: result.from, to: result.to };
    room.updatedAt = Date.now();

    evaluateChessTermination(room);

    broadcastRoom(room, {
      type: 'game:moved',
      roomState: serializeRoom(room),
      move: moveRecord,
    });
  }, 620);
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
    const mode: GameMode =
      parsed.mode === 'coop'
        ? 'coop'
        : parsed.mode === 'solo'
          ? 'solo'
          : 'versus';
    const aiDifficulty: AiDifficulty =
      parsed.aiDifficulty === 'easy' || parsed.aiDifficulty === 'hard'
        ? parsed.aiDifficulty
        : 'medium';
    const isPublic = mode === 'solo' ? false : Boolean(parsed.isPublic);

    const code = generateRoomCode();
    const color = resolveColor(parsed.preferredColor);
    const sessionId = parsed.sessionId?.trim() || crypto.randomUUID();
    const name = sanitizeName(parsed.playerName);
    const initialMs = timeControl * 60 * 1000;
    const now = Date.now();

    const introText =
      mode === 'solo'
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
      teamColor: color,
      activeCoopSeat: 0,
      startingCoopSeat: 0,
      isAiThinking: false,
      aiTimer: null,
      status: mode === 'solo' ? 'playing' : 'waiting',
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

    if (mode === 'solo' && color === 'b') {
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

    const cleanConfig = sanitizeCustomConfig(parsed.config);
    const customState = createCustomGameState(cleanConfig);
    const isPublic = Boolean(parsed.isPublic);
    const code = generateRoomCode();
    const color = resolveColor(parsed.preferredColor);
    const sessionId = parsed.sessionId?.trim() || crypto.randomUUID();
    const name = sanitizeName(parsed.playerName);
    const initialMs = timeControl * 60 * 1000;
    const now = Date.now();

    const room: Room = {
      code,
      mode: 'editor',
      isPublic,
      aiDifficulty: 'medium',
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
          `Sala personalizada ${isPublic ? 'pública ' : ''}${code} (${cleanConfig.rows}×${cleanConfig.cols}) creada por ${name}.`,
        ),
      ],
      createdAt: now,
      updatedAt: now,
      initialCustomConfig: cloneCustomConfig(cleanConfig),
      customState,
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
      if (!room.isPublic || room.status !== 'waiting' || room.mode === 'solo') continue;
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

    if (room.mode === 'solo') {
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
    if (room.status !== 'waiting' || room.mode === 'solo') return;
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
      if (room.customState.turn !== playerSlot.color) {
        sendWs(ws, { type: 'room:error', message: 'No es tu turno.' });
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
        const msg = createSystemMessage(nextState.resultReason || 'Partida terminada.');
        appendChat(room, msg);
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
    } else if (room.mode === 'solo') {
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
      if (room.mode === 'coop' || room.mode === 'solo') {
        room.teamRemainingMs = Math.max(0, room.teamRemainingMs - elapsed);
        if (room.teamRemainingMs <= 0) {
          room.status = 'finished';
          room.winner = room.teamColor === 'w' ? 'b' : 'w';
          room.resultReason = 'timeout';
          room.clockActive = false;
          clearAiTimer(room);
          const msg = createSystemMessage(
            room.mode === 'solo'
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
    room.lastMove = { from: result.from, to: result.to };

    if (room.mode === 'coop') {
      room.activeCoopSeat = room.activeCoopSeat === 0 ? 1 : 0;
    }

    const ended = evaluateChessTermination(room);
    if (!ended && (room.mode === 'coop' || room.mode === 'solo')) {
      scheduleAiTurn(room);
    }

    broadcastRoom(room, {
      type: 'game:moved',
      roomState: serializeRoom(room),
      move: moveRecord,
    });
    return;
  }

  if (parsed.type === 'game:resign') {
    if (room.status !== 'playing') return;
    clearAiTimer(room);
    const winner: PieceColor =
      room.mode === 'coop' || room.mode === 'solo'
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
        : room.mode === 'solo'
          ? `${playerSlot.name} se rindió ante la IA.`
          : `${playerSlot.name} se rindió.`;
    const msg = createSystemMessage(text);
    appendChat(room, msg);
    broadcastRoom(room, { type: 'room:sync', roomState: serializeRoom(room) });
    return;
  }

  if (parsed.type === 'game:draw_offer') {
    if (room.mode === 'coop' || room.mode === 'solo' || room.status !== 'playing') return;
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

    if (room.mode === 'solo') {
      clearAiTimer(room);
      const initialMs = room.timeControlMinutes * 60 * 1000;
      room.teamColor = room.teamColor === 'w' ? 'b' : 'w';
      room.teamRemainingMs = initialMs;
      if (room.seats[0]) {
        room.seats[0].color = room.teamColor;
        room.seats[0].remainingMs = initialMs;
      }

      room.chess = new Chess();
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

      if (room.teamColor === 'b') {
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
    if (room.mode === 'editor' && room.initialCustomConfig) {
      room.customState = createCustomGameState(cloneCustomConfig(room.initialCustomConfig));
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
        if (room.mode === 'coop' || room.mode === 'solo') {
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
                room.mode === 'solo'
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
