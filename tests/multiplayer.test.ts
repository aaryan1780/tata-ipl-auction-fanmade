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
  it('assigns late managers to bot seats and lets the host remove managers and bots', () => {
    const mgr = new RoomManager({ store: new RoomStore(makeTempRoomsDir()), players, autoStartLoop: false });
    const room = mgr.createRoom({ clientId: 'host', managerName: 'Host', mode: 'sprint5' });
    expect(mgr.startAuction(room.roomCode, 'host').ok).toBe(true);
    const hostTeam = room.participants.host.franchise!;
    expect(mgr.handleBid({ roomCode: room.roomCode, clientId: 'host' }).ok).toBe(true);
    const previousBid = room.auctionState.currentBidLakhs;
    expect(mgr.joinRoom({ roomCode: room.roomCode, clientId: 'late', managerName: 'Late' }).ok).toBe(true);
    const lateTeam = room.participants.late.franchise!;
    expect(lateTeam).not.toBe(hostTeam);
    expect(room.auctionState.teams[lateTeam].isAI).toBe(false);
    expect(room.auctionState.currentBidLakhs).toBe(previousBid);
    const bot = Object.values(room.auctionState.teams).find(t => t.isAI)!.franchise;
    expect(mgr.removeBot(room.roomCode, 'late', bot).ok).toBe(false);
    expect(mgr.removeBot(room.roomCode, 'host', bot).ok).toBe(true);
    expect(room.auctionState.teams[bot].isVacant).toBe(true);
    expect(mgr.kickParticipant(room.roomCode, 'late', 'host').ok).toBe(false);
    expect(mgr.kickParticipant(room.roomCode, 'host', 'host').ok).toBe(false);
    expect(mgr.kickParticipant(room.roomCode, 'host', 'late').ok).toBe(true);
    expect(room.auctionState.teams[lateTeam].isAI).toBe(true);
    expect(mgr.joinRoom({ roomCode: room.roomCode, clientId: 'next', managerName: 'Next' }).ok).toBe(true);
    expect(room.participants.next.franchise).toBeTruthy();
  });

  it('removes a team during bidding and preserves the remaining bid and squad', () => {
    const mgr = new RoomManager({ store: new RoomStore(makeTempRoomsDir()), players, autoStartLoop: false });
    const room = mgr.createRoom({ clientId: 'host', managerName: 'Host', mode: 'sprint5' });
    expect(mgr.setFranchises(room.roomCode, 'host', ['MI', 'CSK', 'RCB', 'KKR']).ok).toBe(true);
    expect(mgr.startAuction(room.roomCode, 'host').ok).toBe(true);
    const hostTeam = room.participants.host.franchise!;
    const removed = Object.values(room.auctionState.teams).find(t => t.isAI && !t.isExcluded)!.franchise;
    expect(mgr.handleBid({ roomCode: room.roomCode, clientId: 'host' }).ok).toBe(true);
    expect(mgr.setFranchises(room.roomCode, 'host', (['MI', 'CSK', 'RCB', 'KKR'] as const).filter(c => c !== removed)).ok).toBe(true);
    expect(room.auctionState.teams[removed].isExcluded).toBe(true);
    expect(room.auctionState.highestBidder).toBe(hostTeam);
    expect(mgr.setFranchises(room.roomCode, 'host', ['MI', 'CSK', 'RCB', 'KKR']).ok).toBe(false);
  });

  it('lets only the host choose a valid bot difficulty before bidding', () => {
    const mgr = new RoomManager({ store: new RoomStore(makeTempRoomsDir()), players, autoStartLoop: false });
    const room = mgr.createRoom({ clientId: 'host', managerName: 'Host' });
    mgr.joinRoom({ roomCode: room.roomCode, clientId: 'guest', managerName: 'Guest' });
    expect(room.config.botDifficulty).toBe('medium');
    expect(mgr.updateConfig(room.roomCode, 'guest', { botDifficulty: 'legendary' }).ok).toBe(false);
    for (const botDifficulty of ['easy', 'medium', 'hard', 'legendary'] as const) {
      expect(mgr.updateConfig(room.roomCode, 'host', { botDifficulty }).ok).toBe(true);
      expect(room.auctionState.config.botDifficulty).toBe(botDifficulty);
    }
    expect(mgr.updateConfig(room.roomCode, 'host', { botDifficulty: 'invalid' as never }).ok).toBe(false);
    mgr.startAuction(room.roomCode, 'host');
    expect(mgr.updateConfig(room.roomCode, 'host', { botDifficulty: 'easy' }).ok).toBe(false);
    expect(room.config.botDifficulty).toBe('legendary');
  });

  it('archives an empty lobby immediately and lets only its host close a room', () => {
    const dir = makeTempRoomsDir();
    const closed: string[] = [];
    const mgr = new RoomManager({
      store: new RoomStore(dir), players, autoStartLoop: false,
      onRoomClosed: code => closed.push(code),
    });
    const room = mgr.createRoom({ clientId: 'host', managerName: 'Host', franchise: 'MI' });
    expect(mgr.deleteRoom(room.roomCode, 'guest').ok).toBe(false);
    expect(mgr.getRoom(room.roomCode)).not.toBeNull();
    mgr.markDisconnected(room.roomCode, 'host');
    expect(mgr.getRoom(room.roomCode)).toBeNull();
    expect(closed).toContain(room.roomCode);
    expect(new RoomStore(dir).loadAllRooms()).toHaveLength(0);

    const second = mgr.createRoom({ clientId: 'host', managerName: 'Host', franchise: 'CSK' });
    expect(mgr.deleteRoom(second.roomCode, 'host').ok).toBe(true);
    expect(mgr.getRoom(second.roomCode)).toBeNull();
  });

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

    expect(mgr.selectFranchise(room.roomCode, 'guest-2', 'MI').ok).toBe(false);
    expect(mgr.setFranchises(room.roomCode, 'guest-2', ['MI', 'CSK']).ok).toBe(false);
    expect(mgr.setFranchises(room.roomCode, 'host-1', ['MI', 'CSK']).ok).toBe(true);
    expect(room.participants['guest-2'].franchise).toBeNull();
    expect(mgr.startAuction(room.roomCode, 'host-1').ok).toBe(true);
    expect(new Set([room.participants['host-1'].franchise, room.participants['guest-2'].franchise])).toEqual(new Set(['MI', 'CSK']));
    expect(room.auctionState.teams.RCB.isExcluded).toBe(true);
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
    expect(mgr.getRoom(room.roomCode)!.auctionState.highestBidder).toBe(room.participants['guest-2'].franchise);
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
    mgr1.startAuction(room.roomCode, 'host-1');
    const guestTeam = room.participants['guest-2'].franchise!;
    mgr1.markDisconnected(room.roomCode, 'guest-2');

    // Before grace period expires, cannot replace with AI
    const tooEarly = mgr1.replaceDisconnectedWithAI(room.roomCode, 'host-1', guestTeam);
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

    const replaced = mgr2.replaceDisconnectedWithAI(room.roomCode, 'host-1', guestTeam);
    expect(replaced.ok).toBe(true);
    expect(mgr2.getRoom(room.roomCode)!.auctionState.teams[guestTeam].isAI).toBe(true);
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
