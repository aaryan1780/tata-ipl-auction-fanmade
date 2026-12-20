import { isBotDifficulty } from '../shared/botDifficulty.js';
import { normalizeBidTimer } from '../shared/bidTimer.js';
import {
  advanceToNextLot,
  createAuctionState,
  finishAuctionAndEnsureLegalSquads,
  markTeamPassed,
  placeBid,
  recallUnsoldPlayer,
  tickAuctionCountdown,
} from '../shared/auctionEngine.js';
import { pickAIRecallCandidate, pickNextAIBidder } from '../shared/aiManager.js';
import { FRANCHISES } from '../shared/constants.js';
import { createTournamentState, simulateLeagueStage, simulateSingleFixture } from '../shared/tournamentEngine.js';
import { evaluateAndApplyTrade, evaluateBotTradeDecision, validateSquadLineup } from '../shared/squadValidator.js';
import { SeededRNG } from '../shared/rng.js';
import { createEmptySquads } from '../shared/saveSystem.js';
import { autoBuildSquadLineup } from '../shared/squadValidator.js';
import type {
  AuctionConfig,
  AuctionMode,
  BotDifficulty,
  FranchiseCode,
  MultiplayerParticipant,
  MultiplayerRoomState,
  Player,
  SquadLineup,
  TradeProposal,
  Venue,
} from '../shared/types.js';
import { RoomStore } from './roomStore.js';

export const DISCONNECT_GRACE_MS = 15_000;

export class RoomManager {
  private readonly rooms = new Map<string, MultiplayerRoomState>();
  private readonly store: RoomStore;
  private readonly players: readonly Player[];
  private readonly playerMap: ReadonlyMap<string, Player>;
  private readonly venues: readonly Venue[];
  private readonly rng = new SeededRNG(Date.now());
  private readonly onRoomUpdate?: (room: MultiplayerRoomState) => void;
  private readonly onRoomClosed?: (roomCode: string) => void;
  private intervalHandle: ReturnType<typeof setInterval> | null = null;
  private tickCounter = 0;

  constructor(params: {
    store: RoomStore;
    players: readonly Player[];
    legacyPlayers?: readonly Player[];
    venues?: readonly Venue[];
    onRoomUpdate?: (room: MultiplayerRoomState) => void;
    onRoomClosed?: (roomCode: string) => void;
    autoStartLoop?: boolean;
  }) {
    this.store = params.store;
    this.players = params.players;
    this.playerMap = new Map([...(params.legacyPlayers ?? []), ...params.players].map((p) => [p.id, p]));
    this.venues = params.venues ?? [];
    this.onRoomUpdate = params.onRoomUpdate;
    this.onRoomClosed = params.onRoomClosed;

    // Restore persisted rooms from disk
    for (const room of this.store.loadAllRooms()) {
      room.confirmedSquads ??= [];
      room.trades ??= [];
      room.tradingLocked ??= false;
      room.tournament ??= null;
      this.rooms.set(room.roomCode, room);
    }

    if (params.autoStartLoop !== false) {
      this.startLoop();
    }
  }

  startLoop(): void {
    if (this.intervalHandle) return;
    this.intervalHandle = setInterval(() => {
      this.tickAllRooms();
    }, 1000);
  }

  stopLoop(): void {
    if (this.intervalHandle) {
      clearInterval(this.intervalHandle);
      this.intervalHandle = null;
    }
  }

  private generateRoomCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    do {
      code = '';
      for (let i = 0; i < 6; i++) {
        code += chars[this.rng.int(0, chars.length - 1)];
      }
    } while (this.rooms.has(code));
    return code;
  }

  getRoom(roomCode: string): MultiplayerRoomState | null {
    return this.rooms.get(roomCode.toUpperCase()) ?? null;
  }

  listRooms() {
    return Array.from(this.rooms.values()).map((r) => this.store.toSummary(r));
  }

  getHistory() {
    return this.store.getHistory();
  }

  private closeRoom(room: MultiplayerRoomState): void {
    this.store.archiveRoom(room.roomCode);
    this.rooms.delete(room.roomCode);
    this.onRoomClosed?.(room.roomCode);
  }

  deleteRoom(roomCode: string, hostClientId: string): { ok: boolean; error?: string } {
    const room = this.getRoom(roomCode);
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.hostClientId !== hostClientId) return { ok: false, error: 'Only the host can delete this room.' };
    this.closeRoom(room);
    return { ok: true };
  }

  private persistAndEmit(room: MultiplayerRoomState): void {
    room.updatedAt = new Date().toISOString();
    this.rooms.set(room.roomCode, room);
    this.store.saveRoom(room);
    this.onRoomUpdate?.(room);
  }

  createRoom(params: {
    clientId: string;
    managerName: string;
    franchise?: FranchiseCode | null;
    mode?: AuctionMode;
    timerSeconds?: number;
  }): MultiplayerRoomState {
    const roomCode = this.generateRoomCode();
    const mode: AuctionMode = params.mode ?? 'mega';
    const timerSeconds = normalizeBidTimer(params.timerSeconds ?? 10);
    const config: AuctionConfig = {
      mode,
      timerSeconds,
      botDifficulty: 'medium',
      seed: Math.floor(Math.random() * 1_000_000) + 1,
    };

    const auctionState = createAuctionState(config, {}, this.players);
    auctionState.phase = 'lobby';

    const now = new Date().toISOString();
    const room: MultiplayerRoomState = {
      roomCode,
      hostClientId: params.clientId,
      config,
      participants: {
        [params.clientId]: {
          clientId: params.clientId,
          managerName: params.managerName,
          franchise: null,
          isHost: true,
          isReady: false,
          connected: true,
          disconnectedAt: null,
        },
      },
      auctionState,
      squads: createEmptySquads(),
      confirmedSquads: [],
      trades: [],
      tradingLocked: false,
      tournament: null,
      chatMessages: [],
      createdAt: now,
      updatedAt: now,
    };

    this.persistAndEmit(room);
    return room;
  }

  joinRoom(params: {
    roomCode: string;
    clientId: string;
    managerName: string;
  }): { ok: boolean; room?: MultiplayerRoomState; error?: string } {
    const room = this.getRoom(params.roomCode);
    if (!room) {
      return { ok: false, error: `Room ${params.roomCode} not found.` };
    }

    const existing = room.participants[params.clientId];
    if (existing) {
      // Reconnect existing participant seamlessly
      existing.connected = true;
      existing.disconnectedAt = null;
      if (params.managerName.trim()) {
        existing.managerName = params.managerName.trim();
      }
      if (existing.franchise) {
        room.auctionState.teams[existing.franchise].isConnected = true;
        room.auctionState.teams[existing.franchise].isAI = false;
        room.auctionState.teams[existing.franchise].managerName = existing.managerName;
      }
      this.persistAndEmit(room);
      return { ok: true, room };
    }

    const participant: MultiplayerParticipant = {
      clientId: params.clientId,
      managerName: params.managerName.trim() || 'Manager',
      franchise: null,
      isHost: false,
      isReady: false,
      connected: true,
      disconnectedAt: null,
    };
    room.participants[params.clientId] = participant;
    if (room.auctionState.phase !== 'lobby') this.assignAvailableSeat(room, participant);
    this.persistAndEmit(room);
    return { ok: true, room };
  }

  markDisconnected(roomCode: string, clientId: string): void {
    const room = this.getRoom(roomCode);
    if (!room) return;
    const p = room.participants[clientId];
    if (!p) return;
    p.connected = false;
    p.disconnectedAt = Date.now();
    if (p.franchise) {
      room.auctionState.teams[p.franchise].isConnected = false;
    }
    if ((room.auctionState.phase === 'lobby' &&
        !Object.values(room.participants).some(participant => participant.connected)) ||
        (room.auctionState.phase !== 'lobby' && room.auctionState.phase !== 'completed' &&
        !Object.values(room.participants).some(participant => participant.connected && participant.franchise))) {
      this.closeRoom(room);
      return;
    }
    this.persistAndEmit(room);
  }

  private assignAvailableSeat(room: MultiplayerRoomState, participant: MultiplayerParticipant): void {
    const available = FRANCHISES.filter(f => {
      const team = room.auctionState.teams[f.code];
      return !team.isExcluded && team.isAI && !Object.values(room.participants).some(p => p.franchise === f.code);
    });
    if (!available.length) return;
    const code = this.rng.pick(available).code;
    participant.franchise = code;
    const team = room.auctionState.teams[code];
    Object.assign(team, { isAI: false, isVacant: false, isConnected: participant.connected,
      isReady: participant.isReady, managerName: participant.managerName });
  }

  setFranchises(roomCode: string, clientId: string, codes: FranchiseCode[]): { ok: boolean; error?: string } {
    const room = this.getRoom(roomCode);
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.hostClientId !== clientId) return { ok: false, error: 'Only the host can select teams.' };
    if (!Array.isArray(codes) || !codes.length || codes.some(c => !FRANCHISES.some(f => f.code === c)))
      return { ok: false, error: 'Select at least one valid franchise.' };
    const selected = new Set(codes);
    const lobby = room.auctionState.phase === 'lobby';
    if (!lobby && FRANCHISES.some(f => room.auctionState.teams[f.code].isExcluded && selected.has(f.code)))
      return { ok: false, error: 'Teams can only be added before the auction starts.' };
    const connected = Object.values(room.participants).filter(p => p.connected).length;
    if (lobby && selected.size < connected)
      return { ok: false, error: 'Keep at least one team per connected manager.' };
    for (const f of FRANCHISES) {
      const team = room.auctionState.teams[f.code];
      team.isExcluded = !selected.has(f.code);
      if (team.isExcluded) {
        for (const p of Object.values(room.participants)) if (p.franchise === f.code) p.franchise = null;
        Object.assign(team, { isAI: true, isVacant: true, isConnected: false, managerName: 'Excluded' });
      } else if (lobby) {
        Object.assign(team, { isAI: true, isVacant: false, isConnected: true, managerName: f.code + ' AI Director' });
      }
    }
    if (room.auctionState.phase === 'bidding' && room.auctionState.highestBidder &&
        room.auctionState.teams[room.auctionState.highestBidder].isExcluded) {
      const bid = room.auctionState.bidHistory.find(b => b.playerId === room.auctionState.currentPlayerId &&
        !room.auctionState.teams[b.franchise].isExcluded);
      const player = this.playerMap.get(room.auctionState.currentPlayerId ?? '');
      room.auctionState.highestBidder = bid?.franchise ?? null;
      room.auctionState.currentBidLakhs = bid?.amountLakhs ?? player?.basePriceLakhs ?? 0;
    }
    if (!lobby) for (const p of Object.values(room.participants)) {
      if (p.connected && !p.franchise) this.assignAvailableSeat(room, p);
    }
    this.persistAndEmit(room);
    return { ok: true };
  }

  selectFranchise(
    roomCode: string,
    clientId: string,
    franchise: FranchiseCode
  ): { ok: boolean; error?: string } {
    const room = this.getRoom(roomCode);
    if (!room) return { ok: false, error: 'Room not found.' };
    const participant = room.participants[clientId];
    if (!participant) return { ok: false, error: 'Participant not found.' };
    if (!FRANCHISES.some(f => f.code === franchise)) return { ok: false, error: 'Unknown franchise.' };
    if (room.auctionState.phase === 'lobby') return { ok: false, error: 'Teams are assigned randomly when the host starts.' };
    if (room.auctionState.teams[franchise].isExcluded || !room.auctionState.teams[franchise].isAI)
      return { ok: false, error: 'This team is unavailable.' };
    if (participant.franchise && participant.franchise !== franchise) {
      return { ok: false, error: 'You already manage a franchise in this auction.' };
    }

    const takenByOther = Object.values(room.participants).some(
      (p) => p.clientId !== clientId && p.franchise === franchise
    );
    if (takenByOther) {
      return { ok: false, error: `${franchise} is already taken by another manager.` };
    }

    // Release previous franchise back to AI
    if (participant.franchise && participant.franchise !== franchise) {
      const prev = room.auctionState.teams[participant.franchise];
      prev.isAI = true;
      prev.isReady = true;
      prev.managerName = `${participant.franchise} AI Director`;
    }

    participant.franchise = franchise;
    room.auctionState.teams[franchise] = {
      ...room.auctionState.teams[franchise],
      isAI: false,
      isVacant: false,
      isConnected: participant.connected,
      isReady: participant.isReady,
      managerName: participant.managerName,
    };

    this.persistAndEmit(room);
    return { ok: true };
  }

  kickParticipant(roomCode: string, hostClientId: string, targetClientId: string): { ok: boolean; error?: string } {
    const room = this.getRoom(roomCode);
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.hostClientId !== hostClientId) return { ok: false, error: 'Only the host can remove managers.' };
    if (targetClientId === hostClientId) return { ok: false, error: 'The host cannot be removed.' };
    const target = room.participants[targetClientId];
    if (!target) return { ok: false, error: 'Manager not found.' };
    if (target.franchise) {
      const team = room.auctionState.teams[target.franchise];
      team.isAI = true;
      team.isVacant = false;
      team.isConnected = true;
      team.isReady = true;
      team.managerName = `${target.franchise} AI Director`;
    }
    delete room.participants[targetClientId];
    if (room.auctionState.phase !== 'lobby') {
      for (const p of Object.values(room.participants)) {
        if (p.connected && !p.franchise) this.assignAvailableSeat(room, p);
      }
    }
    this.persistAndEmit(room);
    return { ok: true };
  }

  removeBot(roomCode: string, hostClientId: string, franchise: FranchiseCode): { ok: boolean; error?: string } {
    const room = this.getRoom(roomCode);
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.hostClientId !== hostClientId) return { ok: false, error: 'Only the host can remove bots.' };
    const team = room.auctionState.teams[franchise];
    if (!team || !team.isAI) return { ok: false, error: 'This franchise is not controlled by a bot.' };
    team.isVacant = true;
    team.managerName = 'Available seat';
    team.isReady = false;
    this.persistAndEmit(room);
    return { ok: true };
  }

  toggleReady(roomCode: string, clientId: string, ready?: boolean): { ok: boolean; error?: string } {
    const room = this.getRoom(roomCode);
    if (!room) return { ok: false, error: 'Room not found.' };
    const p = room.participants[clientId];
    if (!p) return { ok: false, error: 'Participant not found.' };
    p.isReady = ready !== undefined ? ready : !p.isReady;
    if (p.franchise) {
      room.auctionState.teams[p.franchise].isReady = p.isReady;
    }
    this.persistAndEmit(room);
    return { ok: true };
  }

  updateConfig(
    roomCode: string,
    clientId: string,
    updates: { mode?: AuctionMode; timerSeconds?: number; botDifficulty?: BotDifficulty }
  ): { ok: boolean; error?: string } {
    const room = this.getRoom(roomCode);
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.hostClientId !== clientId) {
      return { ok: false, error: 'Only the room host can change settings.' };
    }
    if (updates.botDifficulty !== undefined && !isBotDifficulty(updates.botDifficulty))
      return { ok: false, error: 'Unknown bot difficulty.' };
    if (room.auctionState.phase !== 'lobby') {
      if (updates.mode !== undefined || updates.botDifficulty !== undefined || updates.timerSeconds === undefined || !Number.isFinite(updates.timerSeconds)) {
        return { ok: false, error: 'Only the bid timer can be changed during an auction.' };
      }
      const timerSeconds = normalizeBidTimer(updates.timerSeconds);
      room.config = { ...room.config, timerSeconds };
      room.auctionState = { ...room.auctionState, config: room.config };
      this.persistAndEmit(room);
      return { ok: true };
    }

    const nextMode = updates.mode ?? room.config.mode;
    const nextTimer =
      updates.timerSeconds !== undefined
        ? normalizeBidTimer(updates.timerSeconds)
        : room.config.timerSeconds;

    room.config = { ...room.config, mode: nextMode, timerSeconds: nextTimer,
      botDifficulty: updates.botDifficulty ?? room.config.botDifficulty ?? 'medium' };
    const fresh = createAuctionState(room.config, {}, this.players);
    fresh.phase = 'lobby';
    for (const f of FRANCHISES) fresh.teams[f.code].isExcluded = room.auctionState.teams[f.code].isExcluded;
    for (const p of Object.values(room.participants)) {
      if (p.franchise) {
        fresh.teams[p.franchise] = {
          ...fresh.teams[p.franchise],
          isAI: false,
          isConnected: p.connected,
          isReady: p.isReady,
          managerName: p.managerName,
        };
      }
    }
    room.auctionState = fresh;
    this.persistAndEmit(room);
    return { ok: true };
  }

  fillAIManagers(roomCode: string, clientId: string): { ok: boolean; error?: string } {
    const room = this.getRoom(roomCode);
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.hostClientId !== clientId) {
      return { ok: false, error: 'Only host can assign AI managers.' };
    }
    for (const f of FRANCHISES) {
      const hasHuman = Object.values(room.participants).some((p) => p.franchise === f.code);
      if (!hasHuman) {
        room.auctionState.teams[f.code].isAI = true;
        room.auctionState.teams[f.code].isReady = true;
        room.auctionState.teams[f.code].isConnected = true;
      }
    }
    this.persistAndEmit(room);
    return { ok: true };
  }

  startAuction(roomCode: string, clientId: string): { ok: boolean; error?: string } {
    const room = this.getRoom(roomCode);
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.hostClientId !== clientId) {
      return { ok: false, error: 'Only the host can start the auction.' };
    }
    if (room.auctionState.phase !== 'lobby') {
      return { ok: false, error: 'Auction already started.' };
    }

    const connected = Object.values(room.participants).filter(p => p.connected);
    const selected = FRANCHISES.filter(f => !room.auctionState.teams[f.code].isExcluded);
    if (connected.length > selected.length) return { ok: false, error: 'Select enough teams for all managers.' };
    for (const p of Object.values(room.participants)) p.franchise = null;
    for (const f of selected) Object.assign(room.auctionState.teams[f.code], {
      isAI: true, isVacant: false, isConnected: true, isReady: true, managerName: f.code + ' AI Director'
    });
    for (const p of this.rng.shuffle(connected)) this.assignAvailableSeat(room, p);
    room.auctionState = {
      ...room.auctionState,
      phase: 'bidding',
      countdownRemaining: room.config.timerSeconds,
    };
    this.persistAndEmit(room);
    return { ok: true };
  }

  /**
   * Authoritative bid handler: prevents duplicate purchases, stale-lot race conditions,
   * and invalid bids (insufficient funds, squad full, overseas limit).
   */
  handleBid(params: {
    roomCode: string;
    clientId: string;
    expectedPlayerId?: string;
    expectedBidLakhs?: number;
  }): { ok: boolean; error?: string } {
    const room = this.getRoom(params.roomCode);
    if (!room) return { ok: false, error: 'Room not found.' };
    const participant = room.participants[params.clientId];
    if (!participant || !participant.franchise) {
      return { ok: false, error: 'Select a franchise before bidding.' };
    }

    const state = room.auctionState;
    if (!state.currentPlayerId) {
      return { ok: false, error: 'No active player on the block.' };
    }
    if (params.expectedPlayerId && params.expectedPlayerId !== state.currentPlayerId) {
      return { ok: false, error: 'Lot has already moved to the next player.' };
    }
    if (
      params.expectedBidLakhs !== undefined &&
      params.expectedBidLakhs !== state.currentBidLakhs
    ) {
      return {
        ok: false,
        error: 'Bid conflict: another manager placed a bid just before yours.',
      };
    }

    const player = this.playerMap.get(state.currentPlayerId);
    if (!player) return { ok: false, error: 'Player not found.' };

    const res = placeBid(state, participant.franchise, player, this.playerMap);
    if (!res.accepted) {
      return { ok: false, error: res.reason ?? 'Bid rejected.' };
    }

    room.auctionState = res.state;
    this.persistAndEmit(room);
    return { ok: true };
  }

  handlePass(roomCode: string, clientId: string): { ok: boolean; error?: string } {
    const room = this.getRoom(roomCode);
    if (!room) return { ok: false, error: 'Room not found.' };
    const p = room.participants[clientId];
    if (!p?.franchise) return { ok: false, error: 'No franchise assigned.' };
    room.auctionState = markTeamPassed(room.auctionState, p.franchise);
    this.persistAndEmit(room);
    return { ok: true };
  }

  togglePause(roomCode: string, clientId: string): { ok: boolean; error?: string } {
    const room = this.getRoom(roomCode);
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.hostClientId !== clientId) {
      return { ok: false, error: 'Only host can pause or resume.' };
    }
    room.auctionState = {
      ...room.auctionState,
      isPaused: !room.auctionState.isPaused,
    };
    this.persistAndEmit(room);
    return { ok: true };
  }

  hostNextLot(roomCode: string, clientId: string): { ok: boolean; error?: string } {
    const room = this.getRoom(roomCode);
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.hostClientId !== clientId) {
      return { ok: false, error: 'Only host can advance the lot.' };
    }
    if (
      room.auctionState.phase === 'sold_reveal' ||
      room.auctionState.phase === 'unsold_reveal'
    ) {
      room.auctionState = advanceToNextLot(room.auctionState);
      if (room.auctionState.phase === 'completed') {
        this.finalizeSquads(room);
      }
      this.persistAndEmit(room);
    }
    return { ok: true };
  }

  recallPlayer(
    roomCode: string,
    clientId: string,
    playerId: string
  ): { ok: boolean; error?: string } {
    const room = this.getRoom(roomCode);
    if (!room) return { ok: false, error: 'Room not found.' };
    const p = room.participants[clientId];
    if (!p?.franchise) return { ok: false, error: 'No franchise selected.' };

    const res = recallUnsoldPlayer(room.auctionState, p.franchise, playerId);
    if (!res.accepted) return { ok: false, error: res.reason };
    room.auctionState = res.state;
    this.persistAndEmit(room);
    return { ok: true };
  }

  completeAuction(roomCode: string, clientId: string): { ok: boolean; error?: string } {
    const room = this.getRoom(roomCode);
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.hostClientId !== clientId) {
      return { ok: false, error: 'Only host can finalize the auction.' };
    }
    room.auctionState = finishAuctionAndEnsureLegalSquads(
      room.auctionState,
      this.players,
      this.playerMap
    );
    this.finalizeSquads(room);
    this.persistAndEmit(room);
    return { ok: true };
  }

  updateSquad(roomCode: string, clientId: string, squad: SquadLineup): { ok: boolean; error?: string } {
    const room = this.getRoom(roomCode);
    if (!room || room.auctionState.phase !== 'completed') return { ok: false, error: 'Squads are not available yet.' };
    const participant = room.participants[clientId];
    const franchise = participant?.franchise;
    if (!franchise) return { ok: false, error: 'You do not manage a franchise in this room.' };
    const rosterIds = new Set(room.auctionState.teams[franchise].roster.map((item) => item.playerId));
    if (squad.playingXI.some((id) => !rosterIds.has(id))) return { ok: false, error: 'Lineup contains a player outside your squad.' };
    room.squads[franchise] = squad;
    room.confirmedSquads = room.confirmedSquads.filter((code) => code !== franchise);
    this.persistAndEmit(room);
    return { ok: true };
  }

  confirmSquad(roomCode: string, clientId: string): { ok: boolean; error?: string } {
    const room = this.getRoom(roomCode);
    if (!room || room.auctionState.phase !== 'completed') return { ok: false, error: 'Squads are not available yet.' };
    const franchise = room.participants[clientId]?.franchise;
    if (!franchise) return { ok: false, error: 'You do not manage a franchise in this room.' };
    const result = validateSquadLineup(room.squads[franchise], room.auctionState.teams[franchise].roster, this.playerMap, room.config.mode);
    if (!result.valid) return { ok: false, error: result.errors.join(' ') };
    if (!room.confirmedSquads.includes(franchise)) room.confirmedSquads.push(franchise);
    this.persistAndEmit(room);
    return { ok: true };
  }

  lockTrading(roomCode: string, clientId: string): { ok: boolean; error?: string } {
    const room = this.getRoom(roomCode);
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.hostClientId !== clientId) return { ok: false, error: 'Only the host can lock trading.' };
    room.tradingLocked = true;
    this.persistAndEmit(room);
    return { ok: true };
  }

  proposeTrade(roomCode: string, clientId: string, offer: Omit<TradeProposal, 'id' | 'status'>): { ok: boolean; error?: string } {
    const room = this.getRoom(roomCode);
    if (!room || room.auctionState.phase !== 'completed') return { ok: false, error: 'Trading is not available.' };
    if (room.tradingLocked) return { ok: false, error: 'The host has locked trading.' };
    const sender = room.participants[clientId]?.franchise;
    if (!sender || sender !== offer.fromFranchise || sender === offer.toFranchise) return { ok: false, error: 'Invalid sending franchise.' };
    if (room.auctionState.teams[offer.toFranchise]?.isExcluded) return { ok: false, error: 'That franchise is not active in this room.' };
    const trade: TradeProposal = { ...offer, id: `tr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, status: 'pending', reason: 'Awaiting the receiving team’s decision.' };
    if (room.auctionState.teams[offer.toFranchise].isAI) {
      const decision = evaluateBotTradeDecision(trade, room.auctionState.teams, this.playerMap, room.config.mode);
      if (decision.accepted && decision.updatedTeams) this.applyAcceptedTrade(room, trade, decision.updatedTeams, decision.reason);
      else { trade.status = 'rejected'; trade.reason = decision.reason; }
    }
    room.trades.push(trade);
    this.persistAndEmit(room);
    return { ok: true };
  }

  respondToTrade(roomCode: string, clientId: string, tradeId: string, decision: 'accepted' | 'rejected'): { ok: boolean; error?: string } {
    const room = this.getRoom(roomCode);
    if (!room) return { ok: false, error: 'Room not found.' };
    const trade = room.trades.find((item) => item.id === tradeId && item.status === 'pending');
    if (!trade) return { ok: false, error: 'This trade is no longer pending.' };
    const receiver = room.participants[clientId]?.franchise;
    if (receiver !== trade.toFranchise) return { ok: false, error: 'Only the receiving team can decide this offer.' };
    if (decision === 'rejected') {
      trade.status = 'rejected';
      trade.reason = 'Declined by the receiving team.';
      this.persistAndEmit(room);
      return { ok: true };
    }
    const result = evaluateAndApplyTrade(trade, room.auctionState.teams, this.playerMap, room.config.mode);
    if (!result.accepted || !result.updatedTeams) {
      trade.status = 'rejected';
      trade.reason = `Cannot complete trade: ${result.reason}`;
      this.persistAndEmit(room);
      return { ok: true };
    }
    this.applyAcceptedTrade(room, trade, result.updatedTeams, result.reason);
    this.persistAndEmit(room);
    return { ok: true };
  }

  private applyAcceptedTrade(room: MultiplayerRoomState, trade: TradeProposal,
    updatedTeams: MultiplayerRoomState['auctionState']['teams'], reason: string): void {
    room.auctionState = { ...room.auctionState, teams: updatedTeams };
    trade.status = 'accepted';
    trade.reason = reason;
    for (const [franchise, outgoing, incoming] of [
      [trade.fromFranchise, trade.offeredPlayerId, trade.requestedPlayerId],
      [trade.toFranchise, trade.requestedPlayerId, trade.offeredPlayerId],
    ] as const) {
      const lineup = room.squads[franchise];
      const replaced = (id: string | null) => id === outgoing ? incoming : id;
      const playingXI = lineup.playingXI.map((id) => id === outgoing ? incoming : id).filter((id) => room.auctionState.teams[franchise].roster.some((r) => r.playerId === id));
      room.squads[franchise] = { ...lineup, playingXI, playingSlots: lineup.playingSlots?.map((id) => id === outgoing ? incoming : id),
        captainId: replaced(lineup.captainId), viceCaptainId: replaced(lineup.viceCaptainId), wicketkeeperId: replaced(lineup.wicketkeeperId),
        impactPool: lineup.impactPool.filter((id) => id !== outgoing), powerplayBowlers: lineup.powerplayBowlers.filter((id) => id !== outgoing),
        deathBowlers: lineup.deathBowlers.filter((id) => id !== outgoing), bowlingOrderPlan: lineup.bowlingOrderPlan.filter((id) => id !== outgoing) };
    }
    room.confirmedSquads = room.confirmedSquads.filter((code) => code !== trade.fromFranchise && code !== trade.toFranchise);
    room.tournament = null;
  }

  startTournament(roomCode: string, clientId: string): { ok: boolean; error?: string } {
    const room = this.getRoom(roomCode);
    if (!room || room.auctionState.phase !== 'completed') return { ok: false, error: 'Finish the auction before starting the season.' };
    if (room.hostClientId !== clientId) return { ok: false, error: 'Only the host can start and simulate the season.' };
    const activeCodes = FRANCHISES.filter((f) => !room.auctionState.teams[f.code].isExcluded).map((f) => f.code);
    const unconfirmed = activeCodes.filter((code) => !room.auctionState.teams[code].isAI && !room.confirmedSquads.includes(code));
    if (unconfirmed.length) return { ok: false, error: `Waiting for confirmed lineups: ${unconfirmed.join(', ')}.` };
    room.tournament = createTournamentState({ id: `season_${Date.now()}`, mode: room.config.mode,
      seed: this.rng.int(1, 2_147_483_647), franchises: activeCodes });
    room.tradingLocked = true;
    this.persistAndEmit(room);
    return { ok: true };
  }

  endTournament(roomCode: string, clientId: string): { ok: boolean; error?: string } {
    const room = this.getRoom(roomCode);
    if (!room?.tournament) return { ok: false, error: 'No season is active.' };
    if (room.hostClientId !== clientId) return { ok: false, error: 'Only the host can end the season.' };
    room.tournament = null;
    room.tradingLocked = false;
    room.confirmedSquads = [];
    const empty = createEmptySquads();
    for (const franchise of FRANCHISES) {
      const team = room.auctionState.teams[franchise.code];
      room.squads[franchise.code] = team.isAI && !team.isExcluded
        ? autoBuildSquadLineup(franchise.code, team.roster, this.playerMap, room.config.mode)
        : empty[franchise.code];
      if (team.isAI && !team.isExcluded) room.confirmedSquads.push(franchise.code);
    }
    this.persistAndEmit(room);
    return { ok: true };
  }

  simulateFixture(roomCode: string, clientId: string, fixtureId: string): { ok: boolean; error?: string } {
    const room = this.getRoom(roomCode);
    if (!room?.tournament) return { ok: false, error: 'No season is active.' };
    if (room.hostClientId !== clientId) return { ok: false, error: 'Only the host can simulate matches.' };
    room.tournament = simulateSingleFixture(room.tournament, fixtureId, room.squads, this.venues, this.playerMap);
    this.persistAndEmit(room);
    return { ok: true };
  }

  simulateLeague(roomCode: string, clientId: string): { ok: boolean; error?: string } {
    const room = this.getRoom(roomCode);
    if (!room?.tournament) return { ok: false, error: 'No season is active.' };
    if (room.hostClientId !== clientId) return { ok: false, error: 'Only the host can simulate matches.' };
    room.tournament = simulateLeagueStage(room.tournament, room.squads, this.venues, this.playerMap);
    this.persistAndEmit(room);
    return { ok: true };
  }

  replaceDisconnectedWithAI(
    roomCode: string,
    hostClientId: string,
    targetFranchise: FranchiseCode
  ): { ok: boolean; error?: string } {
    const room = this.getRoom(roomCode);
    if (!room) return { ok: false, error: 'Room not found.' };
    if (room.hostClientId !== hostClientId) {
      return { ok: false, error: 'Only host can replace a disconnected manager.' };
    }

    const holder = Object.values(room.participants).find(
      (p) => p.franchise === targetFranchise
    );
    if (!holder) {
      return { ok: false, error: 'No human participant holds that franchise.' };
    }
    if (holder.connected) {
      return { ok: false, error: 'Manager is currently connected.' };
    }

    const elapsed = holder.disconnectedAt ? Date.now() - holder.disconnectedAt : 0;
    if (elapsed < DISCONNECT_GRACE_MS) {
      const waitSec = Math.ceil((DISCONNECT_GRACE_MS - elapsed) / 1000);
      return {
        ok: false,
        error: `Grace period active. Wait ${waitSec}s before replacing with AI.`,
      };
    }

    holder.franchise = null;
    room.auctionState.teams[targetFranchise] = {
      ...room.auctionState.teams[targetFranchise],
      isAI: true,
      isConnected: true,
      isReady: true,
      managerName: `${targetFranchise} AI (Sub)`,
    };
    this.persistAndEmit(room);
    return { ok: true };
  }

  sendChatMessage(
    roomCode: string,
    clientId: string,
    text: string
  ): { ok: boolean; error?: string } {
    const room = this.getRoom(roomCode);
    if (!room) return { ok: false, error: 'Room not found.' };
    const p = room.participants[clientId];
    if (!p) return { ok: false, error: 'Not a room participant.' };
    const trimmed = text.trim().slice(0, 240);
    if (!trimmed) return { ok: false, error: 'Message cannot be empty.' };

    const msg = {
      id: `chat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      clientId,
      managerName: p.managerName,
      franchise: p.franchise,
      text: trimmed,
      timestamp: Date.now(),
    };
    room.chatMessages = [...(room.chatMessages ?? []), msg].slice(-100);
    this.persistAndEmit(room);
    return { ok: true };
  }

  private finalizeSquads(room: MultiplayerRoomState): void {
    room.auctionState = finishAuctionAndEnsureLegalSquads(room.auctionState, this.players, this.playerMap);
    for (const f of FRANCHISES) {
      if (room.auctionState.teams[f.code].isAI && !room.auctionState.teams[f.code].isExcluded) {
        room.squads[f.code] = autoBuildSquadLineup(f.code, room.auctionState.teams[f.code].roster, this.playerMap, room.config.mode);
        if (!room.confirmedSquads.includes(f.code)) room.confirmedSquads.push(f.code);
      } else {
        room.squads[f.code] = createEmptySquads()[f.code];
        room.confirmedSquads = room.confirmedSquads.filter((code) => code !== f.code);
      }
    }
  }

  tickAllRooms(): void {
    this.tickCounter++;
    for (const room of this.rooms.values()) {
      const st = room.auctionState;
      if (st.phase === 'lobby' && !Object.values(room.participants).some(p => p.connected)) {
        this.closeRoom(room);
        continue;
      }
      if (st.phase !== 'lobby' && st.phase !== 'completed' &&
          !Object.values(room.participants).some(p => p.connected && p.franchise)) {
        this.closeRoom(room);
        continue;
      }
      if (st.phase === 'lobby' || st.phase === 'completed' || st.isPaused) continue;

      if (st.phase === 'bidding' && st.currentPlayerId) {
        const player = this.playerMap.get(st.currentPlayerId);
        if (!player) continue;

        let updated = tickAuctionCountdown(st, 1, player);
        let changed = updated !== st;

        // Every 2 seconds (or when plenty of timer remains), let one AI consider bidding
        if (updated.phase === 'bidding' && this.tickCounter % 2 === 0 && updated.countdownRemaining >= 2) {
          const candidate = pickNextAIBidder(updated, player, this.playerMap, this.rng);
          if (candidate) {
            const bidRes = placeBid(updated, candidate.franchise, player, this.playerMap);
            if (bidRes.accepted) {
              updated = bidRes.state;
              changed = true;
            }
          }
        }

        if (changed) {
          room.auctionState = updated;
          this.persistAndEmit(room);
        }
      } else if (st.phase === 'sold_reveal' || st.phase === 'unsold_reveal') {
        // Auto-advance after brief reveal
        const elapsed = st.lastResolution ? Date.now() - st.lastResolution.timestamp : 0;
        if (elapsed >= 2500) {
          room.auctionState = advanceToNextLot(st);
          if (room.auctionState.phase === 'completed') {
            this.finalizeSquads(room);
          }
          this.persistAndEmit(room);
        }
      } else if (st.phase === 'recall_selection') {
        const aiRecall = pickAIRecallCandidate(st, this.playerMap);
        if (aiRecall) {
          const res = recallUnsoldPlayer(st, aiRecall.franchise, aiRecall.playerId);
          if (res.accepted) {
            room.auctionState = res.state;
            this.persistAndEmit(room);
          }
        }
      }
    }
  }
}
