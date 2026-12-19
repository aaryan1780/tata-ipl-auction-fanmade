import React from 'react';
import { FRANCHISE_MAP, formatCurrencyLakhs } from '@shared/constants';
import type { AuctionState, Player } from '@shared/types';
import { TeamBadge } from './TeamBadge';

export function SoldCelebration({ resolution, player }: {
  resolution: NonNullable<AuctionState['lastResolution']>;
  player?: Player;
}) {
  const team = resolution.winningTeam;
  if (resolution.status !== 'sold' || !team) return null;
  const club = FRANCHISE_MAP[team];
  const colors = ['#ff6b00', '#ffd15c', '#25d6c2', '#f05b9d', '#78aaff', club.accentColor];
  return (
    <div className="sold-celebration" role="status" aria-live="polite">
      <div className="sold-confetti" aria-hidden="true">
        {Array.from({ length: 64 }, (_, i) => (
          <i key={i} style={{
            '--x': `${(i * 37) % 100}%`,
            '--delay': `${(i % 9) * 0.045}s`,
            '--spin': `${(i % 2 ? 1 : -1) * (360 + (i % 5) * 180)}deg`,
            '--drift': `${((i * 17) % 160) - 80}px`,
            backgroundColor: colors[i % colors.length],
          } as React.CSSProperties} />
        ))}
      </div>
      <div className="sold-celebration-card" style={{ borderColor: club.accentColor }}>
        <div className="sold-kicker">SOLD!</div>
        <div className="sold-name">{resolution.playerName}</div>
        {player && <p>{player.role} · {player.country}</p>}
        <div className="sold-winner">
          <TeamBadge franchise={team} size="md" />
          <span>Sold to <strong>{club.name}</strong></span>
        </div>
        <div className="sold-price">{formatCurrencyLakhs(resolution.priceLakhs)}</div>
      </div>
    </div>
  );
}
