import type { FranchiseCode, MultiplayerRoomState } from '@shared/types';
import { FRANCHISES } from '@shared/constants';
import { TeamBadge } from './TeamBadge';

export function RoomParticipants({ room, clientId, onKick, onRemoveBot }: {
  room: MultiplayerRoomState; clientId?: string;
  onKick?: (id: string) => void; onRemoveBot?: (code: FranchiseCode) => void;
}) {
  const host = room.hostClientId === clientId;
  return <div className="participant-list">
    <h3>Managers</h3>
    {Object.values(room.participants).map(p => <div className="participant-row" key={p.clientId}>
      {p.franchise && <TeamBadge franchise={p.franchise} size="xs" />}
      <span className="participant-name"><strong>{p.managerName}</strong><small>{p.isHost ? 'Host' : p.connected ? 'Connected' : 'Disconnected'}</small></span>
      {host && !p.isHost && onKick && <button type="button" onClick={() => {
        if (window.confirm(`Remove ${p.managerName} from the room? A bot will take over their franchise.`)) onKick(p.clientId);
      }}>Kick</button>}
    </div>)}
    <h3>Bot franchises</h3>
    {FRANCHISES.filter(f => room.auctionState.teams[f.code].isAI && !room.auctionState.teams[f.code].isExcluded).map(f => {
      const team = room.auctionState.teams[f.code];
      return <div className="participant-row" key={f.code}>
        <TeamBadge franchise={f.code} size="xs" />
        <span className="participant-name"><strong>{f.name}</strong><small>{team.isVacant ? 'Available seat' : 'Bot manager'}</small></span>
        {host && !team.isVacant && onRemoveBot && <button type="button" onClick={() => {
          if (window.confirm(`Remove the ${f.code} bot? Its squad and bids will be kept for the next manager.`)) onRemoveBot(f.code);
        }}>Remove bot</button>}
      </div>;
    })}
  </div>;
}
