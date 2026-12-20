import React from 'react';
import { FRANCHISE_MAP, formatCurrencyLakhs } from '@shared/constants';
import type { AuctionState, Player } from '@shared/types';
import { TeamBadge } from './TeamBadge';
import { PlayerPortrait } from './PlayerPortrait';

export function SoldCelebration({ resolution, player, onAdvance, isHost = false }: {
  resolution: NonNullable<AuctionState['lastResolution']>;
  player?: Player;
  onAdvance?: () => void;
  isHost?: boolean;
}) {
  const team = resolution.winningTeam;
  const isSold = resolution.status === 'sold' && Boolean(team);
  const club = team ? FRANCHISE_MAP[team] : null;
  if (isSold && !club) return null;
  const colors = ['#ff6b00', '#ffd15c', '#25d6c2', '#f05b9d', '#78aaff', club?.accentColor ?? '#ff6b00'];
  return (
    <div className={`sold-celebration ${isSold ? '' : 'unsold-celebration'}`} role="status" aria-live="polite">
      {isSold && <div className="sold-confetti" aria-hidden="true">
        {Array.from({ length: 64 }, (_, i) => (
          <i key={i} style={{
            '--x': `${(i * 37) % 100}%`,
            '--delay': `${(i % 9) * 0.045}s`,
            '--spin': `${(i % 2 ? 1 : -1) * (360 + (i % 5) * 180)}deg`,
            '--drift': `${((i * 17) % 160) - 80}px`,
            backgroundColor: colors[i % colors.length],
          } as React.CSSProperties} />
        ))}
      </div>}
      <div className="sold-celebration-card" style={{ borderColor: isSold ? club?.accentColor : '#f05b75' }}>
        <div className={`sold-kicker ${isSold ? '' : 'unsold-kicker'}`}>{isSold ? 'SOLD!' : 'UNSOLD'}</div>
        <div className="sold-name">{resolution.playerName}</div>
        {player && <div className="resolution-player-details">
          <PlayerPortrait player={player} />
          <div><p>{player.role} · {player.country}</p><span>OVR <strong>{player.derivedRatings.overall}</strong></span></div>
        </div>}
        {isSold && club && team ? <>
          <div className="sold-winner">
            <TeamBadge franchise={team} size="md" />
            <span>Sold to <strong>{club.name}</strong></span>
          </div>
          <div className="sold-price">{formatCurrencyLakhs(resolution.priceLakhs)}</div>
        </> : <>
          <div className="unsold-summary">No team placed a winning bid · Added to the unsold recall pool</div>
          {player && <div className="sold-price unsold-price">Base price {formatCurrencyLakhs(player.basePriceLakhs)}</div>}
          {isHost && onAdvance && <button type="button" className="sold-advance-button" onClick={onAdvance}>Next Player →</button>}
        </>}
      </div>
    </div>
  );
}
