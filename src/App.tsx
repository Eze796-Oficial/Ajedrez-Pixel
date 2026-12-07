import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ACHIEVEMENTS,
  evaluateChatAchievement,
  evaluateGameEndAchievements,
  evaluateMoveAchievements,
  getUnlockedAchievements,
  resetAchievements,
  unlockAchievements,
  type AchievementDef,
  type UnlockedAchievementsMap,
} from './achievements/achievements';
import { pixelSfx } from './audio/pixelSfx';
import { AchievementsModal, AchievementToast } from './components/AchievementsModal';
import { BoardEditor } from './components/BoardEditor';
import { GameArena } from './components/GameArena';
import { TitleScreen } from './components/TitleScreen';
import {
  createChaosPresetConfig,
  formatCustomSquare,
  type ChaosVariant,
  type CustomBoardConfig,
  type CustomCoord,
  type CustomPieceType,
} from './shared/customChess';
import type {
  AiDifficulty,
  ClientWsMessage,
  ColorPreference,
  GameMode,
  PieceColor,
  PublicRoomSummary,
  QuickMatchMode,
  RoomStatePayload,
  ServerWsMessage,
  TimeControlMinutes,
} from './shared/types';

function getOrCreateSessionId(): string {
  try {
    const existing = sessionStorage.getItem('ajedrez_pixel_session');
    if (existing) return existing;
    const created =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    sessionStorage.setItem('ajedrez_pixel_session', created);
    return created;
  } catch {
    return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

function getSavedName(): string {
  try {
    return localStorage.getItem('ajedrez_pixel_name') || '';
  } catch {
    return '';
  }
}

function getInviteCodeFromUrl(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    return (params.get('sala') || params.get('room') || '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
  } catch {
    return '';
  }
}

const SECRET_MODE_KEY = 'ajedrez_pixel_secret_mode_v1';

function getInitialSecretUnlocked(map: UnlockedAchievementsMap): boolean {
  try {
    if (localStorage.getItem(SECRET_MODE_KEY) === '1') return true;
  } catch {
    // Ignore
  }
  return Boolean(
    map.crown_easter_egg ||
      map.title_secret ||
      map.konami_code ||
      map.secret_mode_unlocked ||
      map.secret_seal_master,
  );
}

export default function App() {
  const [wsConnected, setWsConnected] = useState(false);
  const [isConnectingRoom, setIsConnectingRoom] = useState(false);
  const [room, setRoom] = useState<RoomStatePayload | null>(null);
  const [publicRooms, setPublicRooms] = useState<PublicRoomSummary[]>([]);
  const [myColor, setMyColor] = useState<PieceColor>('w');
  const [mySeatIndex, setMySeatIndex] = useState<0 | 1>(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [typingUser, setTypingUser] = useState<string | null>(null);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [muted, setMuted] = useState(() => pixelSfx.isMuted());
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorPlayerName, setEditorPlayerName] = useState(getSavedName);
  const [unlockedAchievements, setUnlockedAchievements] =
    useState<UnlockedAchievementsMap>(() => getUnlockedAchievements());
  const [secretModeUnlocked, setSecretModeUnlocked] = useState<boolean>(() =>
    getInitialSecretUnlocked(getUnlockedAchievements()),
  );
  const [achievementsOpen, setAchievementsOpen] = useState(false);
  const [toastQueue, setToastQueue] = useState<AchievementDef[]>([]);

  const sessionIdRef = useRef<string>(getOrCreateSessionId());
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const pingIntervalRef = useRef<number | null>(null);
  const typingClearTimerRef = useRef<number | null>(null);
  const roomRef = useRef<RoomStatePayload | null>(null);
  const myColorRef = useRef<PieceColor>('w');
  const mySeatRef = useRef<0 | 1>(0);
  const inviteCode = useRef<string>(getInviteCodeFromUrl());

  useEffect(() => {
    roomRef.current = room;
  }, [room]);

  useEffect(() => {
    myColorRef.current = myColor;
  }, [myColor]);

  useEffect(() => {
    mySeatRef.current = mySeatIndex;
  }, [mySeatIndex]);

  const triggerUnlock = useCallback((ids: string[]) => {
    if (ids.length === 0) return;
    const grantsSecretMode = ids.some(
      (id) =>
        id === 'crown_easter_egg' ||
        id === 'title_secret' ||
        id === 'konami_code' ||
        id === 'secret_mode_unlocked' ||
        id === 'secret_seal_master',
    );
    const expandedIds = grantsSecretMode
      ? Array.from(new Set([...ids, 'secret_mode_unlocked']))
      : ids;
    const { map, newlyUnlocked } = unlockAchievements(expandedIds);
    if (grantsSecretMode) {
      setSecretModeUnlocked(true);
      try {
        localStorage.setItem(SECRET_MODE_KEY, '1');
      } catch {
        // Ignore
      }
    }
    if (newlyUnlocked.length === 0) return;
    setUnlockedAchievements(map);
    pixelSfx.playAchievement();
    setToastQueue((prev) => [...prev, ...newlyUnlocked]);
  }, []);

  useEffect(() => {
    if (toastQueue.length === 0) return;
    const timer = window.setTimeout(() => {
      setToastQueue((prev) => prev.slice(1));
    }, 4200);
    return () => window.clearTimeout(timer);
  }, [toastQueue]);

  // Global Konami Code Easter Egg listener
  useEffect(() => {
    const seq = [
      'ArrowUp',
      'ArrowUp',
      'ArrowDown',
      'ArrowDown',
      'ArrowLeft',
      'ArrowRight',
      'ArrowLeft',
      'ArrowRight',
      'b',
      'a',
    ];
    let idx = 0;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (key === seq[idx]) {
        idx++;
        if (idx === seq.length) {
          idx = 0;
          triggerUnlock(['konami_code']);
        }
      } else {
        idx = key === seq[0] ? 1 : 0;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [triggerUnlock]);

  const sendWs = useCallback((payload: ClientWsMessage) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    ws.send(JSON.stringify(payload));
    return true;
  }, []);

  const connectWebSocket = useCallback(() => {
    if (
      wsRef.current &&
      (wsRef.current.readyState === WebSocket.OPEN ||
        wsRef.current.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      setWsConnected(true);
      setErrorMessage(null);

      if (pingIntervalRef.current) window.clearInterval(pingIntervalRef.current);
      pingIntervalRef.current = window.setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'ping' }));
        }
      }, 25000);

      let savedRoom = roomRef.current?.code || '';
      if (!savedRoom) {
        try {
          savedRoom = sessionStorage.getItem('ajedrez_pixel_room') || '';
        } catch {
          savedRoom = '';
        }
      }
      if (savedRoom) {
        ws.send(
          JSON.stringify({
            type: 'room:reconnect',
            roomCode: savedRoom,
            sessionId: sessionIdRef.current,
          }),
        );
      }
    };

    ws.onmessage = (event) => {
      let msg: ServerWsMessage;
      try {
        msg = JSON.parse(String(event.data)) as ServerWsMessage;
      } catch {
        return;
      }

      if (msg.type === 'pong') return;

      if (msg.type === 'rooms:public_list') {
        setPublicRooms(msg.rooms);
        return;
      }

      if (msg.type === 'room:error') {
        setIsConnectingRoom(false);
        setErrorMessage(msg.message);
        if (
          msg.message.includes('expirado') ||
          msg.message.includes('No se encontró') ||
          msg.message.includes('ya no existe')
        ) {
          try {
            sessionStorage.removeItem('ajedrez_pixel_room');
          } catch {
            // Ignore
          }
          if (!roomRef.current) {
            setRoom(null);
          }
        }
        window.setTimeout(() => {
          setErrorMessage((curr) => (curr === msg.message ? null : curr));
        }, 4500);
        return;
      }

      if (msg.type === 'room:joined') {
        setIsConnectingRoom(false);
        setErrorMessage(null);
        setMyColor(msg.assignedColor);
        myColorRef.current = msg.assignedColor;
        setMySeatIndex(msg.assignedSeat);
        mySeatRef.current = msg.assignedSeat;
        sessionIdRef.current = msg.sessionId;
        setRoom(msg.roomState);
        setTypingUser(null);

        try {
          sessionStorage.setItem('ajedrez_pixel_session', msg.sessionId);
          sessionStorage.setItem('ajedrez_pixel_room', msg.roomState.code);
          const url = new URL(window.location.href);
          url.searchParams.set('sala', msg.roomState.code);
          window.history.replaceState({}, '', url.toString());
        } catch {
          // Ignore storage/history errors
        }

        if (msg.roomState.status === 'playing' && msg.roomState.moves.length === 0) {
          pixelSfx.playGameStart();
        }
        return;
      }

      if (msg.type === 'room:sync') {
        const prevRoom = roomRef.current;
        setRoom(msg.roomState);

        if (prevRoom && prevRoom.status === 'waiting' && msg.roomState.status === 'playing') {
          pixelSfx.playGameStart();
        } else if (
          prevRoom &&
          prevRoom.status === 'playing' &&
          msg.roomState.status === 'finished'
        ) {
          pixelSfx.playGameOver(msg.roomState.winner === myColorRef.current);
          triggerUnlock(
            evaluateGameEndAchievements(msg.roomState, myColorRef.current),
          );
        }
        return;
      }

      if (msg.type === 'game:moved') {
        setRoom(msg.roomState);
        if (msg.roomState.status === 'finished') {
          pixelSfx.playGameOver(msg.roomState.winner === myColorRef.current);
        } else if (msg.roomState.inCheck) {
          pixelSfx.playCheck();
        } else if (msg.move.flags.includes('k') || msg.move.flags.includes('q')) {
          pixelSfx.playCastle();
        } else if (msg.move.captured) {
          pixelSfx.playCapture();
        } else {
          pixelSfx.playMove();
        }

        const earnedMoveIds = evaluateMoveAchievements(
          msg.roomState,
          msg.move,
          myColorRef.current,
          mySeatRef.current,
        );
        const earnedEndIds =
          msg.roomState.status === 'finished'
            ? evaluateGameEndAchievements(msg.roomState, myColorRef.current)
            : [];
        triggerUnlock([...earnedMoveIds, ...earnedEndIds]);
        return;
      }

      if (msg.type === 'chat:message') {
        setRoom((prev) => {
          if (!prev) return prev;
          if (prev.chat.some((m) => m.id === msg.message.id)) return prev;
          return {
            ...prev,
            chat: [...prev.chat, msg.message],
          };
        });

        if (
          msg.message.type === 'chat' &&
          msg.message.senderSeat !== mySeatRef.current
        ) {
          pixelSfx.playChatPing();
          setUnreadChatCount((c) => c + 1);
          setTypingUser(null);
        }
        return;
      }

      if (msg.type === 'chat:typing') {
        if (msg.seatIndex === mySeatRef.current) return;
        if (typingClearTimerRef.current) {
          window.clearTimeout(typingClearTimerRef.current);
        }
        if (msg.isTyping) {
          setTypingUser(msg.name);
          typingClearTimerRef.current = window.setTimeout(() => {
            setTypingUser(null);
          }, 2500);
        } else {
          setTypingUser(null);
        }
      }
    };

    ws.onclose = () => {
      setWsConnected(false);
      if (pingIntervalRef.current) {
        window.clearInterval(pingIntervalRef.current);
        pingIntervalRef.current = null;
      }
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = window.setTimeout(() => {
        connectWebSocket();
      }, 1500);
    };
  }, []);

  useEffect(() => {
    connectWebSocket();
    return () => {
      if (reconnectTimerRef.current) window.clearTimeout(reconnectTimerRef.current);
      if (pingIntervalRef.current) window.clearInterval(pingIntervalRef.current);
      if (typingClearTimerRef.current) window.clearTimeout(typingClearTimerRef.current);
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
      }
    };
  }, [connectWebSocket, triggerUnlock]);

  const handleToggleMute = () => {
    const next = !muted;
    pixelSfx.setMuted(next);
    setMuted(next);
  };

  const persistName = (name: string) => {
    try {
      localStorage.setItem('ajedrez_pixel_name', name);
    } catch {
      // Ignore
    }
  };

  const handleCreateRoom = (
    playerName: string,
    mode: GameMode,
    aiDifficulty: AiDifficulty,
    preferredColor: ColorPreference,
    timeControlMinutes: TimeControlMinutes,
    isPublic: boolean,
  ) => {
    persistName(playerName);
    setErrorMessage(null);
    setIsConnectingRoom(true);
    const sent = sendWs({
      type: 'room:create',
      playerName,
      mode,
      aiDifficulty,
      aiOpponent: 'pixel',
      preferredColor,
      timeControlMinutes,
      isPublic,
      sessionId: sessionIdRef.current,
    });
    if (!sent) {
      setIsConnectingRoom(false);
      setErrorMessage('Sin conexión con el servidor. Reintentando...');
    }
  };

  const handleChallengeMittens = (
    playerName: string,
    preferredColor: ColorPreference,
    timeControlMinutes: TimeControlMinutes,
  ) => {
    persistName(playerName);
    setErrorMessage(null);
    setIsConnectingRoom(true);
    const sent = sendWs({
      type: 'room:create',
      playerName,
      mode: 'solo',
      aiDifficulty: 'extreme',
      aiOpponent: 'mittens',
      preferredColor,
      timeControlMinutes,
      isPublic: false,
      sessionId: sessionIdRef.current,
    });
    if (!sent) {
      setIsConnectingRoom(false);
      setErrorMessage('Sin conexión con el servidor. Reintentando...');
    }
  };

  const handleQuickMatch = (
    playerName: string,
    mode: QuickMatchMode,
    preferredColor: ColorPreference,
    timeControlMinutes: TimeControlMinutes,
  ) => {
    persistName(playerName);
    setErrorMessage(null);
    setIsConnectingRoom(true);
    const sent = sendWs({
      type: 'room:quick_match',
      playerName,
      mode,
      aiDifficulty: 'medium',
      preferredColor,
      timeControlMinutes,
      sessionId: sessionIdRef.current,
    });
    if (!sent) {
      setIsConnectingRoom(false);
      setErrorMessage('Sin conexión con el servidor. Reintentando...');
    }
  };

  const handleRefreshPublicRooms = () => {
    sendWs({ type: 'rooms:list_public' });
  };

  const handleJoinRoom = (roomCode: string, playerName: string) => {
    persistName(playerName);
    setErrorMessage(null);
    setIsConnectingRoom(true);
    const sent = sendWs({
      type: 'room:join',
      roomCode,
      playerName,
      sessionId: sessionIdRef.current,
    });
    if (!sent) {
      setIsConnectingRoom(false);
      setErrorMessage('Sin conexión con el servidor. Reintentando...');
    }
  };

  const handleMove = (
    from: string,
    to: string,
    promotion?: 'q' | 'r' | 'b' | 'n',
  ) => {
    sendWs({ type: 'game:move', from, to, promotion });
  };

  const handleCustomMove = (
    from: CustomCoord,
    to: CustomCoord,
    promotion?: CustomPieceType,
  ) => {
    const rows = room?.customState?.config.rows ?? 8;
    const validPromo =
      promotion === 'q' || promotion === 'r' || promotion === 'b' || promotion === 'n'
        ? promotion
        : undefined;
    sendWs({
      type: 'game:move',
      from: formatCustomSquare(rows, from.r, from.c),
      to: formatCustomSquare(rows, to.r, to.c),
      promotion: validPromo,
      customFrom: from,
      customTo: to,
    });
  };

  const handleOpenEditor = (playerName: string) => {
    persistName(playerName);
    setEditorPlayerName(playerName);
    setEditorOpen(true);
  };

  const handleLaunchOnlineCustomRoom = (
    config: CustomBoardConfig,
    playerName: string,
    isPublic: boolean,
  ) => {
    persistName(playerName);
    setErrorMessage(null);
    setIsConnectingRoom(true);
    const sent = sendWs({
      type: 'room:create_custom',
      playerName,
      config,
      preferredColor: config.rules.startingTurn,
      timeControlMinutes: 10,
      isPublic,
      sessionId: sessionIdRef.current,
    });
    if (sent) {
      setEditorOpen(false);
    } else {
      setIsConnectingRoom(false);
      setErrorMessage('Sin conexión con el servidor. Reintentando...');
    }
  };

  const handleLaunchChaosMode = (
    playerName: string,
    variant: ChaosVariant,
    playMode: 'solo' | 'online',
    aiDifficulty: AiDifficulty,
    preferredColor: ColorPreference,
    timeControlMinutes: TimeControlMinutes,
    isPublic: boolean,
  ) => {
    persistName(playerName);
    setErrorMessage(null);
    setIsConnectingRoom(true);
    const sent = sendWs({
      type: 'room:create_custom',
      playerName,
      config: createChaosPresetConfig(variant),
      preferredColor,
      timeControlMinutes,
      isPublic: playMode === 'online' ? isPublic : false,
      solo: playMode === 'solo',
      aiDifficulty,
      isChaosMode: true,
      chaosVariant: variant,
      sessionId: sessionIdRef.current,
    });
    if (!sent) {
      setIsConnectingRoom(false);
      setErrorMessage('Sin conexión con el servidor. Reintentando...');
    }
  };

  const handleSendMessage = (text: string) => {
    const sent = sendWs({ type: 'chat:send', text });
    if (sent && roomRef.current) {
      triggerUnlock(evaluateChatAchievement(roomRef.current, text));
    }
  };

  const handleTypingChange = (isTyping: boolean) => {
    sendWs({ type: 'chat:typing', isTyping });
  };

  const handleLeaveRoom = () => {
    sendWs({ type: 'room:leave' });
    sendWs({ type: 'rooms:list_public' });
    setRoom(null);
    setTypingUser(null);
    setUnreadChatCount(0);
    setErrorMessage(null);
    try {
      sessionStorage.removeItem('ajedrez_pixel_room');
      const url = new URL(window.location.href);
      url.searchParams.delete('sala');
      url.searchParams.delete('room');
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Ignore
    }
  };

  const unlockedCount = ACHIEVEMENTS.filter(
    (a) => Boolean(unlockedAchievements[a.id]),
  ).length;

  const handleResetAchievements = () => {
    setUnlockedAchievements(resetAchievements());
    setSecretModeUnlocked(false);
    try {
      localStorage.removeItem(SECRET_MODE_KEY);
    } catch {
      // Ignore
    }
    setToastQueue([]);
  };

  let mainView: React.ReactNode;
  if (!room && editorOpen) {
    mainView = (
      <BoardEditor
        initialName={editorPlayerName || getSavedName()}
        isConnected={wsConnected}
        muted={muted}
        onToggleMute={handleToggleMute}
        onOpenAchievements={() => setAchievementsOpen(true)}
        onUnlockAchievements={triggerUnlock}
        onLaunchOnlineRoom={handleLaunchOnlineCustomRoom}
        onExit={() => setEditorOpen(false)}
      />
    );
  } else if (!room) {
    mainView = (
      <TitleScreen
        initialRoomCode={inviteCode.current}
        initialName={getSavedName()}
        isConnected={wsConnected}
        isConnecting={isConnectingRoom}
        errorMessage={errorMessage}
        muted={muted}
        unlockedCount={unlockedCount}
        totalAchievements={ACHIEVEMENTS.length}
        secretModeUnlocked={secretModeUnlocked}
        mittensUnlocked={Boolean(unlockedAchievements.mittens_found)}
        publicRooms={publicRooms}
        onToggleMute={handleToggleMute}
        onOpenAchievements={() => setAchievementsOpen(true)}
        onCrownSecretClick={() => triggerUnlock(['crown_easter_egg'])}
        onTitleSecretClick={() => triggerUnlock(['title_secret'])}
        onSealSolved={() => triggerUnlock(['secret_seal_master'])}
        onMittensFound={() => triggerUnlock(['mittens_found'])}
        onChallengeMittens={handleChallengeMittens}
        onCreateRoom={handleCreateRoom}
        onQuickMatch={handleQuickMatch}
        onLaunchChaosMode={handleLaunchChaosMode}
        onRefreshPublicRooms={handleRefreshPublicRooms}
        onJoinRoom={handleJoinRoom}
        onOpenEditor={handleOpenEditor}
      />
    );
  } else {
    mainView = (
      <GameArena
        room={room}
        myColor={myColor}
        mySeatIndex={mySeatIndex}
        typingUser={typingUser}
        unreadChatCount={unreadChatCount}
        muted={muted}
        errorMessage={errorMessage}
        onToggleMute={handleToggleMute}
        onOpenAchievements={() => setAchievementsOpen(true)}
        onMove={handleMove}
        onCustomMove={handleCustomMove}
        onSendMessage={handleSendMessage}
        onTypingChange={handleTypingChange}
        onClearUnread={() => setUnreadChatCount(0)}
        onResign={() => sendWs({ type: 'game:resign' })}
        onOfferDraw={() => sendWs({ type: 'game:draw_offer' })}
        onRespondDraw={(accept) => sendWs({ type: 'game:draw_respond', accept })}
        onRequestRematch={() => sendWs({ type: 'game:rematch' })}
        onTogglePublic={(isPublic) => sendWs({ type: 'room:set_public', isPublic })}
        onTrainingUndo={() => sendWs({ type: 'training:undo' })}
        onTrainingRetryMistake={() => {
          sendWs({ type: 'training:retry_mistake' });
          if (roomRef.current?.mode === 'training') {
            triggerUnlock(['training_coach_fix']);
          }
        }}
        onTrainingHint={() => sendWs({ type: 'training:hint' })}
        onLeaveRoom={handleLeaveRoom}
      />
    );
  }

  return (
    <>
      {mainView}
      <AchievementsModal
        isOpen={achievementsOpen}
        unlockedMap={unlockedAchievements}
        isInEditorMode={
          editorOpen || room?.mode === 'editor' || room?.mode === 'training'
        }
        onClose={() => setAchievementsOpen(false)}
        onReset={handleResetAchievements}
      />
      <AchievementToast
        achievement={toastQueue[0] ?? null}
        onDismiss={() => setToastQueue((prev) => prev.slice(1))}
      />
    </>
  );
}
