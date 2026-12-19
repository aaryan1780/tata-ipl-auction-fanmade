import fs from 'node:fs';
import path from 'node:path';
import type { MultiplayerRoomState, MultiplayerRoomSummary } from '../shared/types.js';

export class RoomStore {
  private readonly dirPath: string;
  private readonly historyPath: string;

  constructor(dirPath: string = path.resolve(process.cwd(), 'data', 'rooms')) {
    this.dirPath = dirPath;
    this.historyPath = path.join(this.dirPath, 'history.json');
    fs.mkdirSync(this.dirPath, { recursive: true });
  }

  private roomFile(roomCode: string): string {
    const clean = roomCode.replace(/[^A-Z0-9]/gi, '').toUpperCase();
    return path.join(this.dirPath, `${clean}.json`);
  }

  saveRoom(room: MultiplayerRoomState): void {
    const file = this.roomFile(room.roomCode);
    fs.writeFileSync(file, JSON.stringify(room, null, 2), 'utf-8');
    this.upsertHistory(this.toSummary(room));
  }

  archiveRoom(roomCode: string): void {
    const file = this.roomFile(roomCode);
    const archive = path.join(this.dirPath, 'archive');
    fs.mkdirSync(archive, { recursive: true });
    if (fs.existsSync(file)) {
      fs.renameSync(file, path.join(archive, `${roomCode}-${Date.now()}.json`));
    }
    const history = this.getHistory().filter(room => room.roomCode !== roomCode);
    fs.writeFileSync(this.historyPath, JSON.stringify(history, null, 2), 'utf-8');
  }

  loadRoom(roomCode: string): MultiplayerRoomState | null {
    const file = this.roomFile(roomCode);
    if (!fs.existsSync(file)) return null;
    try {
      return JSON.parse(fs.readFileSync(file, 'utf-8')) as MultiplayerRoomState;
    } catch {
      return null;
    }
  }

  loadAllRooms(): MultiplayerRoomState[] {
    if (!fs.existsSync(this.dirPath)) return [];
    const rooms: MultiplayerRoomState[] = [];
    for (const file of fs.readdirSync(this.dirPath)) {
      if (!file.endsWith('.json') || file === 'history.json') continue;
      try {
        const parsed = JSON.parse(
          fs.readFileSync(path.join(this.dirPath, file), 'utf-8')
        ) as MultiplayerRoomState;
        if (parsed?.roomCode) rooms.push(parsed);
      } catch {
        // skip corrupted file
      }
    }
    return rooms;
  }

  getHistory(): MultiplayerRoomSummary[] {
    if (!fs.existsSync(this.historyPath)) return [];
    try {
      return JSON.parse(fs.readFileSync(this.historyPath, 'utf-8')) as MultiplayerRoomSummary[];
    } catch {
      return [];
    }
  }

  private upsertHistory(summary: MultiplayerRoomSummary): void {
    const history = this.getHistory().filter((h) => h.roomCode !== summary.roomCode);
    history.unshift(summary);
    fs.writeFileSync(
      this.historyPath,
      JSON.stringify(history.slice(0, 50), null, 2),
      'utf-8'
    );
  }

  toSummary(room: MultiplayerRoomState): MultiplayerRoomSummary {
    const participants = Object.values(room.participants);
    const host = participants.find((p) => p.clientId === room.hostClientId);
    const humanCount = participants.filter((p) => p.franchise !== null).length;
    const aiCount = Object.values(room.auctionState.teams).filter((t) => t.isAI).length;
    return {
      roomCode: room.roomCode,
      hostName: host?.managerName ?? 'Host',
      hostClientId: room.hostClientId,
      mode: room.config.mode,
      timerSeconds: room.config.timerSeconds,
      phase: room.auctionState.phase,
      humanCount,
      aiCount,
      createdAt: room.createdAt,
      updatedAt: room.updatedAt,
    };
  }
}
