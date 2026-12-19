import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { io as socketClient } from 'socket.io-client';
import modernPlayersJson from '../data/players-2023-2025.json';
import { createAppServer } from '../src/server/index.js';
import { DISCONNECT_GRACE_MS, RoomManager } from '../src/server/roomManager.js';
import { RoomStore } from '../src/server/roomStore.js';
import type { MultiplayerRoomState, Player } from '../src/shared/types.js';

const players = modernPlayersJson as Player[];
const tempDirs: string[] = [];

function makeTempRoomsDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cricpremier-rooms-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('multiplayer RoomManager & persistence', () => {
  it('prevents duplicate franchise selection and resolves concurrent bid conflicts', () => {
    const dir = makeTempRoomsDir();
    const store = new RoomStore(dir);
    const mgr = new RoomManager({ store, players, autoStartLoop: false });

    const room = mgr.createRoom({
      clientId: 'host-1',
      managerName: 'Host',
      franchise: 'MI',
      mode: 'sprint5',
      timerSeconds: 15,
    });

    const joinRes = mgr.joinRoom({
      roomCode: room.roomCode,
      clientId: 'guest-2',
      managerName: 'Guest',
    });
    expect(joinRes.ok).toBe(true);

    // Prevent picking already-claimed MI
    const dupFranchise = mgr.selectFranchise(room.roomCode, 'guest-2', 'MI');
    expect(dupFranchise.ok).toBe(false);

    // Claim CSK
    const okFranchise = mgr.selectFranchise(room.roomCode, 'guest-2', 'CSK');
    expect(okFranchise.ok).toBe(true);

    expect(mgr.startAuction(room.roomCode, 'host-1').ok).toBe(true);
    const started = mgr.getRoom(room.roomCode)!;
    const activePlayerId = started.auctionState.currentPlayerId!;

    // Host bids at expectedBidLakhs = 0
    const bid1 = mgr.handleBid({
      roomCode: room.roomCode,
      clientId: 'host-1',
      expectedPlayerId: activePlayerId,
      expectedBidLakhs: 0,
    });
    expect(bid1.ok).toBe(true);

    // Guest sends stale bid expecting currentBidLakhs = 0 -> rejected as bid conflict!
    const staleBid = mgr.handleBid({
      roomCode: room.roomCode,
      clientId: 'guest-2',
      expectedPlayerId: activePlayerId,
      expectedBidLakhs: 0,
    });
    expect(staleBid.ok).toBe(false);
    expect(staleBid.error).toContain('conflict');

    // Guest bids with updated currentBidLakhs -> accepted!
    const currentAmount = mgr.getRoom(room.roomCode)!.auctionState.currentBidLakhs;
    const validBid = mgr.handleBid({
      roomCode: room.roomCode,
      clientId: 'guest-2',
      expectedPlayerId: activePlayerId,
      expectedBidLakhs: currentAmount,
    });
    expect(validBid.ok).toBe(true);
    expect(mgr.getRoom(room.roomCode)!.auctionState.highestBidder).toBe('CSK');
  });

  it('persists rooms and history across server restarts and handles AI replacement after grace period', () => {
    const dir = makeTempRoomsDir();
    const store1 = new RoomStore(dir);
    const mgr1 = new RoomManager({ store: store1, players, autoStartLoop: false });

    const room = mgr1.createRoom({
      clientId: 'host-1',
      managerName: 'Host',
      franchise: 'RCB',
      mode: 'mega',
      timerSeconds: 12,
    });
    mgr1.joinRoom({ roomCode: room.roomCode, clientId: 'guest-2', managerName: 'Guest' });
    mgr1.selectFranchise(room.roomCode, 'guest-2', 'KKR');
    mgr1.markDisconnected(room.roomCode, 'guest-2');

    // Before grace period expires, cannot replace with AI
    const tooEarly = mgr1.replaceDisconnectedWithAI(room.roomCode, 'host-1', 'KKR');
    expect(tooEarly.ok).toBe(false);
    expect(tooEarly.error).toContain('Grace period');

    // Simulate grace period elapsed
    const loadedRoom = mgr1.getRoom(room.roomCode)!;
    loadedRoom.participants['guest-2'].disconnectedAt = Date.now() - DISCONNECT_GRACE_MS - 1000;
    store1.saveRoom(loadedRoom);

    // Reload from disk into a fresh RoomManager instance
    const store2 = new RoomStore(dir);
    const mgr2 = new RoomManager({ store: store2, players, autoStartLoop: false });
    const restored = mgr2.getRoom(room.roomCode);
    expect(restored).not.toBeNull();
    expect(mgr2.getHistory().some((h) => h.roomCode === room.roomCode)).toBe(true);

    const replaced = mgr2.replaceDisconnectedWithAI(room.roomCode, 'host-1', 'KKR');
    expect(replaced.ok).toBe(true);
    expect(mgr2.getRoom(room.roomCode)!.auctionState.teams.KKR.isAI).toBe(true);
  });

  it('synchronizes real-time room creation, join, and bids over Socket.IO', async () => {
    const dir = makeTempRoomsDir();
    const { httpServer, io, roomManager } = createAppServer({
      roomsDir: dir,
      autoStartLoop: false,
    });

    await new Promise<void>((resolve) => {
      httpServer.listen(0, '127.0.0.1', () => resolve());
    });
    const address = httpServer.address();
    const port = typeof address === 'object' && address ? address.port : 0;
    const url = `http://127.0.0.1:${port}`;

    const clientA = socketClient(url, { transports: ['websocket'] });
    const clientB = socketClient(url, { transports: ['websocket'] });

    try {
      await Promise.all([
        new Promise<void>((res) => clientA.on('connect', () => res())),
        new Promise<void>((res) => clientB.on('connect', () => res())),
      ]);

      const createAck = await new Promise<{ ok: boolean; room: MultiplayerRoomState }>((res) => {
        clientA.emit(
          'room:create',
          { clientId: 'cA', managerName: 'Alice', franchise: 'MI', mode: 'sprint5', timerSeconds: 10 },
          res
        );
      });
      expect(createAck.ok).toBe(true);
      const code = createAck.room.roomCode;

      const joinAck = await new Promise<{ ok: boolean; room: MultiplayerRoomState }>((res) => {
        clientB.emit('room:join', { roomCode: code, clientId: 'cB', managerName: 'Bob' }, res);
      });
      expect(joinAck.ok).toBe(true);

      await new Promise<{ ok: boolean }>((res) => {
        clientB.emit('room:selectFranchise', { roomCode: code, clientId: 'cB', franchise: 'CSK' }, res);
      });

      const stateAfterStart = new Promise<MultiplayerRoomState>((res) => {
        clientB.on('room:state', (st: MultiplayerRoomState) => {
          if (st.auctionState.phase === 'bidding') res(st);
        });
      });

      await new Promise<{ ok: boolean }>((res) => {
        clientA.emit('auction:start', { roomCode: code, clientId: 'cA' }, res);
      });
      const liveRoom = await stateAfterStart;
      expect(liveRoom.auctionState.phase).toBe('bidding');

      const bidAck = await new Promise<{ ok: boolean }>((res) => {
        clientB.emit(
          'auction:bid',
          {
            roomCode: code,
            clientId: 'cB',
            expectedPlayerId: liveRoom.auctionState.currentPlayerId!,
            expectedBidLakhs: 0,
          },
          res
        );
      });
      expect(bidAck.ok).toBe(true);
    } finally {
      clientA.disconnect();
      clientB.disconnect();
      roomManager.stopLoop();
      await new Promise<void>((res) => io.close(() => res()));
    }
  });
});
