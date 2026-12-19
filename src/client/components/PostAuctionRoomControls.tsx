import type { FranchiseCode, MultiplayerRoomState } from '@shared/types';
import { FRANCHISES } from '@shared/constants';
import { RoomParticipants } from './RoomParticipants';

export function PostAuctionRoomControls({ room, clientId, onKick, onRemoveBot, onSetTeams, allowTeamRemoval }: {
  room: MultiplayerRoomState; clientId: string; onKick: (id: string) => void;
  onRemoveBot: (code: FranchiseCode) => void; onSetTeams: (codes: FranchiseCode[]) => void; allowTeamRemoval: boolean;
}) {
  const host = room.hostClientId === clientId;
  const active = FRANCHISES.filter(f => !room.auctionState.teams[f.code].isExcluded);
  return <details className="post-room-controls">
    <summary>Room managers · {Object.values(room.participants).filter(p => p.connected).length} connected</summary>
    <RoomParticipants room={room} clientId={clientId} onKick={onKick} onRemoveBot={onRemoveBot} />
    {host && allowTeamRemoval && <div className="post-team-controls"><strong>Participating teams</strong>
      {active.map(f => <div key={f.code}><span>{f.name}</span>
        <button disabled={active.length <= 1} type="button" onClick={() => {
          if (window.confirm('Remove ' + f.name + ' from the season?')) onSetTeams(active.filter(x => x.code !== f.code).map(x => x.code));
        }}>Remove team</button></div>)}
    </div>}
  </details>;
}
