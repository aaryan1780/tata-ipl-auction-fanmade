import { FRANCHISE_MAP } from '@shared/constants';
import type { FranchiseCode, TournamentFixture } from '@shared/types';
import { TeamBadge } from './TeamBadge';

const stages = [
  { stage: 'qualifier1', label: 'Qualifier 1', route: 'Winner → Final · Loser → Qualifier 2', teams: ['1st place', '2nd place'] },
  { stage: 'eliminator', label: 'Eliminator', route: 'Winner → Qualifier 2 · Loser eliminated', teams: ['3rd place', '4th place'] },
  { stage: 'qualifier2', label: 'Qualifier 2', route: 'Winner → Final', teams: ['Q1 loser', 'Eliminator winner'] },
  { stage: 'final', label: 'Grand Final', route: 'Winner → Champion', teams: ['Q1 winner', 'Q2 winner'] },
] as const;

export function PlayoffBracket({ fixtures, onSimulate, onWatch, isHost = true }: {
  fixtures: TournamentFixture[]; onSimulate: (id: string) => void; onWatch: (fixture: TournamentFixture) => void; isHost?: boolean;
}) {
  const team = (code: FranchiseCode | null, placeholder: string, winner?: TournamentFixture['winner']) =>
    <div className={`bracket-team ${code && winner === code ? 'bracket-winner' : ''}`}>
      {code && <TeamBadge franchise={code} size="xs" />}
      <span>{code ? FRANCHISE_MAP[code].name : placeholder}</span>
    </div>;
  return <section className="playoff-bracket" aria-label="IPL playoff bracket">
    <header><div><p>IPL playoff format</p><h2>Playoff bracket</h2></div><span>Top four qualified</span></header>
    <div className="bracket-grid">
      <svg className="bracket-lines" viewBox="0 0 1000 360" preserveAspectRatio="none" aria-hidden="true">
        <defs><marker id="bracket-arrow" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0 0 L8 4 L0 8 Z" /></marker></defs>
        <path d="M299 75 H675 V180 H701" className="bracket-direct bracket-flow" markerEnd="url(#bracket-arrow)" />
        <path d="M299 94 H322 V264 H350" className="bracket-flow" markerEnd="url(#bracket-arrow)" />
        <path d="M299 286 H350" className="bracket-flow" markerEnd="url(#bracket-arrow)" />
        <path d="M649 275 H678 V200 H701" className="bracket-direct bracket-flow" markerEnd="url(#bracket-arrow)" />
      </svg>
      {stages.map(({ stage, label, route, teams }) => {
        const fixture = fixtures.find(f => f.stage === stage);
        if (!fixture) return null;
        const ready = Boolean(fixture.homeTeam && fixture.awayTeam);
        return <article key={stage} className={`bracket-card bracket-${stage}`}>
          <div className="bracket-card-heading"><strong>{label}</strong><small>Match {fixture.matchNumber}</small></div>
          {team(fixture.homeTeam, teams[0], fixture.winner)}{team(fixture.awayTeam, teams[1], fixture.winner)}
          <p>{route}</p>
          {fixture.status === 'completed' ? <button type="button" onClick={() => onWatch(fixture)}>View scorecard</button>
            : isHost ? <button type="button" disabled={!ready} onClick={() => onSimulate(fixture.id)}>{ready ? 'Simulate match' : 'Awaiting teams'}</button>
              : <span className="text-xs text-slate-400">Waiting for host</span>}
        </article>;
      })}
    </div>
  </section>;
}
