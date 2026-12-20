import cors from 'cors';
import express from 'express';
import fs from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { Server as SocketIOServer } from 'socket.io';
import { importCricsheetMatchesIntoPlayers, type CricsheetMatchJSON } from '../shared/playerDb.js';
import type { BotDifficulty, AuctionMode, FranchiseCode, Player, Venue } from '../shared/types.js';
import { buildReferencePool } from '../shared/referencePlayers.js';
import { RoomManager } from './roomManager.js';
import { RoomStore } from './roomStore.js';

export function loadServerData(rootDir: string = process.cwd()) {
  const modernPath = path.join(rootDir, 'data', 'players-2023-2025.json');
  const legendsPath = path.join(rootDir, 'data', 'legends.json');
  const venuesPath = path.join(rootDir, 'data', 'venues.json');

  const modern: Player[] = JSON.parse(fs.readFileSync(modernPath, 'utf-8'));
  const legends: Player[] = JSON.parse(fs.readFileSync(legendsPath, 'utf-8'));
  const venues: Venue[] = JSON.parse(fs.readFileSync(venuesPath, 'utf-8'));
  const reference = JSON.parse(fs.readFileSync(path.join(rootDir, 'data', 'reference-player-list.json'), 'utf-8')) as string[][][];
  const modernPool = buildReferencePool(reference[0], modern, 'modern');
  const legendsPool = buildReferencePool(reference[1], legends, 'legends');
  return { modern: modernPool, legends: legendsPool, allPlayers: [...modernPool, ...legendsPool], legacyPlayers: [...modern, ...legends], venues };
}

export function createAppServer(options?: {
  port?: number;
  roomsDir?: string;
  autoStartLoop?: boolean;
}) {
  const app = express();
  const allowedOrigins = (process.env.CLIENT_ORIGIN ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  const corsOrigin: string | string[] = allowedOrigins.length ? allowedOrigins : '*';
  app.use(cors({ origin: corsOrigin }));
  app.use(express.json({ limit: '15mb' }));

  const httpServer = createServer(app);
  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: corsOrigin,
      methods: ['GET', 'POST'],
    },
  });

  const data = loadServerData();
  const store = new RoomStore(options?.roomsDir ?? process.env.ROOMS_DIR);
  const roomManager = new RoomManager({
    store,
    players: data.allPlayers,
    legacyPlayers: data.legacyPlayers,
    venues: data.venues,
    autoStartLoop: options?.autoStartLoop ?? true,
    onRoomUpdate: (room) => {
      io.to(room.roomCode).emit('room:state', room);
    },
    onRoomClosed: (roomCode) => io.to(roomCode).emit('room:closed', { roomCode }),
  });

  // REST API endpoints
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      playersCount: data.allPlayers.length,
      venuesCount: data.venues.length,
      activeRooms: roomManager.listRooms().length,
    });
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({
      active: roomManager.listRooms(),
      history: roomManager.getHistory(),
    });
  });

  app.get('/api/rooms/:code', (req, res) => {
    const room = roomManager.getRoom(req.params.code);
    if (!room) {
      res.status(404).json({ error: 'Room not found' });
      return;
    }
    res.json(room);
  });

  app.post('/api/players/import-cricsheet', (req, res) => {
    try {
      const payload = req.body as { matches?: CricsheetMatchJSON[] | CricsheetMatchJSON };
      const matches = Array.isArray(payload.matches)
        ? payload.matches
        : payload.matches
        ? [payload.matches]
        : [];
      const result = importCricsheetMatchesIntoPlayers(data.allPlayers, matches);
      res.json({
        processedMatches: result.processedMatches,
        matchedCount: result.matchedCount,
        updatedPlayers: result.updatedPlayers,
      });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  // Serve built client static files in production
  const distClient = path.resolve(process.cwd(), 'dist', 'client');
  if (fs.existsSync(distClient)) {
    app.use(express.static(distClient));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
        next();
        return;
      }
      res.sendFile(path.join(distClient, 'index.html'));
    });
  }

  // Socket.IO real-time authoritative handlers
  io.on('connection', (socket) => {
    let boundRoomCode: string | null = null;
    let boundClientId: string | null = null;

    socket.on('room:delete', (
      payload: { roomCode: string; clientId: string },
      ack?: (res: unknown) => void
    ) => {
      ack?.(roomManager.deleteRoom(payload.roomCode, payload.clientId));
    });

    socket.on('room:kick', (payload: { roomCode: string; clientId: string; targetClientId: string }, ack?: (res: unknown) => void) => {
      ack?.(roomManager.kickParticipant(payload.roomCode, payload.clientId, payload.targetClientId));
    });
    socket.on('room:setFranchises', (payload: { roomCode: string; clientId: string; codes: FranchiseCode[] }, ack?: (res: unknown) => void) => {
      ack?.(roomManager.setFranchises(payload.roomCode, payload.clientId, payload.codes));
    });

    socket.on('room:removeBot', (payload: { roomCode: string; clientId: string; franchise: FranchiseCode }, ack?: (res: unknown) => void) => {
      ack?.(roomManager.removeBot(payload.roomCode, payload.clientId, payload.franchise));
    });

    socket.on('room:updateSquad', (payload: { roomCode: string; clientId: string; squad: import('../shared/types.js').SquadLineup }, ack?: (res: unknown) => void) => {
      ack?.(roomManager.updateSquad(payload.roomCode, payload.clientId, payload.squad));
    });
    socket.on('room:confirmSquad', (payload: { roomCode: string; clientId: string }, ack?: (res: unknown) => void) => {
      ack?.(roomManager.confirmSquad(payload.roomCode, payload.clientId));
    });
    socket.on('room:lockTrading', (payload: { roomCode: string; clientId: string }, ack?: (res: unknown) => void) => {
      ack?.(roomManager.lockTrading(payload.roomCode, payload.clientId));
    });
    socket.on('trade:propose', (payload: { roomCode: string; clientId: string; proposal: import('../shared/types.js').TradeProposal }, ack?: (res: unknown) => void) => {
      ack?.(roomManager.proposeTrade(payload.roomCode, payload.clientId, payload.proposal));
    });
    socket.on('trade:respond', (payload: { roomCode: string; clientId: string; tradeId: string; decision: 'accepted' | 'rejected' }, ack?: (res: unknown) => void) => {
      ack?.(roomManager.respondToTrade(payload.roomCode, payload.clientId, payload.tradeId, payload.decision));
    });
    socket.on('tournament:start', (payload: { roomCode: string; clientId: string }, ack?: (res: unknown) => void) => {
      ack?.(roomManager.startTournament(payload.roomCode, payload.clientId));
    });
    socket.on('tournament:simulateFixture', (payload: { roomCode: string; clientId: string; fixtureId: string }, ack?: (res: unknown) => void) => {
      ack?.(roomManager.simulateFixture(payload.roomCode, payload.clientId, payload.fixtureId));
    });
    socket.on('tournament:simulateLeague', (payload: { roomCode: string; clientId: string }, ack?: (res: unknown) => void) => {
      ack?.(roomManager.simulateLeague(payload.roomCode, payload.clientId));
    });
    socket.on('tournament:end', (payload: { roomCode: string; clientId: string }, ack?: (res: unknown) => void) => {
      ack?.(roomManager.endTournament(payload.roomCode, payload.clientId));
    });

    socket.on(
      'room:create',
      (
        payload: {
          clientId: string;
          managerName: string;
          franchise?: FranchiseCode | null;
          mode?: AuctionMode;
          timerSeconds?: number;
        },
        ack?: (res: unknown) => void
      ) => {
        const room = roomManager.createRoom(payload);
        boundRoomCode = room.roomCode;
        boundClientId = payload.clientId;
        socket.join(room.roomCode);
        ack?.({ ok: true, room });
      }
    );

    socket.on(
      'room:join',
      (
        payload: { roomCode: string; clientId: string; managerName: string },
        ack?: (res: unknown) => void
      ) => {
        const res = roomManager.joinRoom(payload);
        if (res.ok && res.room) {
          boundRoomCode = res.room.roomCode;
          boundClientId = payload.clientId;
          socket.join(res.room.roomCode);
        }
        ack?.(res);
      }
    );

    socket.on(
      'room:selectFranchise',
      (
        payload: { roomCode: string; clientId: string; franchise: FranchiseCode },
        ack?: (res: unknown) => void
      ) => {
        ack?.(roomManager.selectFranchise(payload.roomCode, payload.clientId, payload.franchise));
      }
    );

    socket.on(
      'room:toggleReady',
      (
        payload: { roomCode: string; clientId: string; ready?: boolean },
        ack?: (res: unknown) => void
      ) => {
        ack?.(roomManager.toggleReady(payload.roomCode, payload.clientId, payload.ready));
      }
    );

    socket.on(
      'room:updateConfig',
      (
        payload: {
          roomCode: string;
          clientId: string;
          mode?: AuctionMode;
          timerSeconds?: number;
          botDifficulty?: BotDifficulty;
        },
        ack?: (res: unknown) => void
      ) => {
        ack?.(
          roomManager.updateConfig(payload.roomCode, payload.clientId, {
            mode: payload.mode,
            timerSeconds: payload.timerSeconds,
            botDifficulty: payload.botDifficulty,
          })
        );
      }
    );

    socket.on(
      'room:fillAI',
      (payload: { roomCode: string; clientId: string }, ack?: (res: unknown) => void) => {
        ack?.(roomManager.fillAIManagers(payload.roomCode, payload.clientId));
      }
    );

    socket.on(
      'auction:start',
      (payload: { roomCode: string; clientId: string }, ack?: (res: unknown) => void) => {
        ack?.(roomManager.startAuction(payload.roomCode, payload.clientId));
      }
    );

    socket.on(
      'auction:bid',
      (
        payload: {
          roomCode: string;
          clientId: string;
          expectedPlayerId?: string;
          expectedBidLakhs?: number;
        },
        ack?: (res: unknown) => void
      ) => {
        ack?.(roomManager.handleBid(payload));
      }
    );

    socket.on(
      'auction:pass',
      (payload: { roomCode: string; clientId: string }, ack?: (res: unknown) => void) => {
        ack?.(roomManager.handlePass(payload.roomCode, payload.clientId));
      }
    );

    socket.on(
      'auction:togglePause',
      (payload: { roomCode: string; clientId: string }, ack?: (res: unknown) => void) => {
        ack?.(roomManager.togglePause(payload.roomCode, payload.clientId));
      }
    );

    socket.on(
      'auction:nextLot',
      (payload: { roomCode: string; clientId: string }, ack?: (res: unknown) => void) => {
        ack?.(roomManager.hostNextLot(payload.roomCode, payload.clientId));
      }
    );

    socket.on(
      'auction:recall',
      (
        payload: { roomCode: string; clientId: string; playerId: string },
        ack?: (res: unknown) => void
      ) => {
        ack?.(roomManager.recallPlayer(payload.roomCode, payload.clientId, payload.playerId));
      }
    );

    socket.on(
      'auction:complete',
      (payload: { roomCode: string; clientId: string }, ack?: (res: unknown) => void) => {
        ack?.(roomManager.completeAuction(payload.roomCode, payload.clientId));
      }
    );

    socket.on(
      'room:replaceWithAI',
      (
        payload: { roomCode: string; clientId: string; targetFranchise: FranchiseCode },
        ack?: (res: unknown) => void
      ) => {
        ack?.(
          roomManager.replaceDisconnectedWithAI(
            payload.roomCode,
            payload.clientId,
            payload.targetFranchise
          )
        );
      }
    );

    socket.on(
      'room:chat',
      (
        payload: { roomCode: string; clientId: string; text: string },
        ack?: (res: unknown) => void
      ) => {
        ack?.(roomManager.sendChatMessage(payload.roomCode, payload.clientId, payload.text));
      }
    );

    socket.on('disconnect', () => {
      if (boundRoomCode && boundClientId) {
        roomManager.markDisconnected(boundRoomCode, boundClientId);
      }
    });
  });

  return { app, httpServer, io, roomManager, store };
}

// Start server directly when executed as main entrypoint
const isDirectRun =
  process.argv[1] &&
  (process.argv[1].endsWith('index.ts') || process.argv[1].endsWith('index.js'));

if (isDirectRun) {
  const port = Number(process.env.PORT ?? 3001);
  const { httpServer } = createAppServer({ port });
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`VITBPL Auction server listening on http://localhost:${port}`);
  });
}
