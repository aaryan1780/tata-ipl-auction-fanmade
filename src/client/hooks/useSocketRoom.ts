import { useCallback, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type {
  AuctionMode,
  FranchiseCode,
  MultiplayerRoomState,
  MultiplayerRoomSummary,
} from '@shared/types';

function getOrCreateClientId(): string {
  if (typeof window === 'undefined') return 'ssr-client';
  const key = 'cricpremier_client_id';
  let id = window.localStorage.getItem(key);
  if (!id) {
    id = `mgr_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;
    window.localStorage.setItem(key, id);
  }
  return id;
}

export function useSocketRoom() {
  const socketRef = useRef<Socket | null>(null);
  const [clientId] = useState<string>(() => getOrCreateClientId());
  const [connected, setConnected] = useState(false);
  const [room, setRoom] = useState<MultiplayerRoomState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeRooms, setActiveRooms] = useState<MultiplayerRoomSummary[]>([]);
  const [roomHistory, setRoomHistory] = useState<MultiplayerRoomSummary[]>([]);

  const ensureSocket = useCallback(() => {
    if (socketRef.current) return socketRef.current;
    const sock = io({
      transports: ['websocket', 'polling'],
      autoConnect: true,
      reconnection: true,
    });
    sock.on('connect', () => {
      setConnected(true);
      setError(null);
    });
    sock.on('disconnect', () => {
      setConnected(false);
    });
    sock.on('connect_error', () => {
      setConnected(false);
      setError('Multiplayer server unreachable. Solo mode remains available offline.');
    });
    sock.on('room:state', (nextRoom: MultiplayerRoomState) => {
      setRoom(nextRoom);
    });
    socketRef.current = sock;
    return sock;
  }, []);

  useEffect(() => {
    return () => {
      socketRef.current?.disconnect();
      socketRef.current = null;
    };
  }, []);

  const refreshRoomsList = useCallback(async () => {
    try {
      const res = await fetch('/api/rooms');
      if (!res.ok) return;
      const data = (await res.json()) as {
        active: MultiplayerRoomSummary[];
        history: MultiplayerRoomSummary[];
      };
      setActiveRooms(data.active ?? []);
      setRoomHistory(data.history ?? []);
    } catch {
      // Ignore when offline
    }
  }, []);

  const emitWithAck = useCallback(
    <T extends { ok?: boolean; error?: string }>(event: string, payload: unknown): Promise<T> => {
      return new Promise((resolve) => {
        const sock = ensureSocket();
        sock.emit(event, payload, (res: T) => {
          if (res?.error) setError(res.error);
          else setError(null);
          resolve(res);
        });
      });
    },
    [ensureSocket]
  );

  const createRoom = useCallback(
    async (params: {
      managerName: string;
      franchise: FranchiseCode;
      mode: AuctionMode;
      timerSeconds: number;
    }) => {
      const res = await emitWithAck<{ ok: boolean; room?: MultiplayerRoomState; error?: string }>(
        'room:create',
        { clientId, ...params }
      );
      if (res.ok && res.room) setRoom(res.room);
      return res;
    },
    [clientId, emitWithAck]
  );

  const joinRoom = useCallback(
    async (roomCode: string, managerName: string) => {
      const res = await emitWithAck<{ ok: boolean; room?: MultiplayerRoomState; error?: string }>(
        'room:join',
        { roomCode: roomCode.trim().toUpperCase(), clientId, managerName }
      );
      if (res.ok && res.room) setRoom(res.room);
      return res;
    },
    [clientId, emitWithAck]
  );

  const selectFranchise = useCallback(
    async (franchise: FranchiseCode) => {
      if (!room) return;
      await emitWithAck('room:selectFranchise', {
        roomCode: room.roomCode,
        clientId,
        franchise,
      });
    },
    [clientId, emitWithAck, room]
  );

  const toggleReady = useCallback(async () => {
    if (!room) return;
    await emitWithAck('room:toggleReady', { roomCode: room.roomCode, clientId });
  }, [clientId, emitWithAck, room]);

  const updateConfig = useCallback(
    async (updates: { mode?: AuctionMode; timerSeconds?: number }) => {
      if (!room) return;
      await emitWithAck('room:updateConfig', { roomCode: room.roomCode, clientId, ...updates });
    },
    [clientId, emitWithAck, room]
  );

  const fillAI = useCallback(async () => {
    if (!room) return;
    await emitWithAck('room:fillAI', { roomCode: room.roomCode, clientId });
  }, [clientId, emitWithAck, room]);

  const startAuction = useCallback(async () => {
    if (!room) return;
    await emitWithAck('auction:start', { roomCode: room.roomCode, clientId });
  }, [clientId, emitWithAck, room]);

  const placeMultiplayerBid = useCallback(async () => {
    if (!room) return;
    return emitWithAck<{ ok: boolean; error?: string }>('auction:bid', {
      roomCode: room.roomCode,
      clientId,
      expectedPlayerId: room.auctionState.currentPlayerId ?? undefined,
      expectedBidLakhs: room.auctionState.currentBidLakhs,
    });
  }, [clientId, emitWithAck, room]);

  const passLot = useCallback(async () => {
    if (!room) return;
    await emitWithAck('auction:pass', { roomCode: room.roomCode, clientId });
  }, [clientId, emitWithAck, room]);

  const togglePause = useCallback(async () => {
    if (!room) return;
    await emitWithAck('auction:togglePause', { roomCode: room.roomCode, clientId });
  }, [clientId, emitWithAck, room]);

  const nextLot = useCallback(async () => {
    if (!room) return;
    await emitWithAck('auction:nextLot', { roomCode: room.roomCode, clientId });
  }, [clientId, emitWithAck, room]);

  const recallPlayer = useCallback(
    async (playerId: string) => {
      if (!room) return;
      await emitWithAck('auction:recall', { roomCode: room.roomCode, clientId, playerId });
    },
    [clientId, emitWithAck, room]
  );

  const completeAuction = useCallback(async () => {
    if (!room) return;
    await emitWithAck('auction:complete', { roomCode: room.roomCode, clientId });
  }, [clientId, emitWithAck, room]);

  const replaceWithAI = useCallback(
    async (targetFranchise: FranchiseCode) => {
      if (!room) return;
      await emitWithAck('room:replaceWithAI', {
        roomCode: room.roomCode,
        clientId,
        targetFranchise,
      });
    },
    [clientId, emitWithAck, room]
  );

  const sendChatMessage = useCallback(
    async (text: string) => {
      if (!room || !text.trim()) return;
      return emitWithAck<{ ok: boolean; error?: string }>('room:chat', {
        roomCode: room.roomCode,
        clientId,
        text,
      });
    },
    [clientId, emitWithAck, room]
  );

  const leaveRoom = useCallback(() => {
    socketRef.current?.disconnect();
    socketRef.current = null;
    setRoom(null);
    setConnected(false);
  }, []);

  return {
    clientId,
    connected,
    room,
    error,
    setError,
    activeRooms,
    roomHistory,
    refreshRoomsList,
    createRoom,
    joinRoom,
    selectFranchise,
    toggleReady,
    updateConfig,
    fillAI,
    startAuction,
    placeMultiplayerBid,
    passLot,
    togglePause,
    nextLot,
    recallPlayer,
    completeAuction,
    replaceWithAI,
    sendChatMessage,
    leaveRoom,
  };
}
