import { useEffect, useState } from 'react';
import type { Player } from '@shared/types';
import { CricketIllustration } from './CricketIllustration';

interface PortraitCredit {
  src: string;
  source: string;
  author: string;
  license: string;
  licenseUrl: string;
  changes: string;
}
type Credits = Record<string, PortraitCredit>;
let creditsRequest: Promise<Credits> | undefined;
function loadCredits() {
  creditsRequest ??= fetch('/player-portraits/credits.json')
    .then(response => response.ok ? response.json() as Promise<Credits> : {})
    .catch(() => ({}));
  return creditsRequest;
}

export function PlayerPortrait({ player, showCredit = false }: { player: Player; showCredit?: boolean }) {
  const [credits, setCredits] = useState<Credits>({});
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let mounted = true;
    void loadCredits().then(data => { if (mounted) setCredits(data); });
    return () => { mounted = false; };
  }, []);
  useEffect(() => setFailed(false), [player.id]);
  const credit = credits[player.id];
  return (
    <div className="player-portrait-wrap">
      <div className="arena-portrait">
        {credit && !failed ? (
          <img src={credit.src} alt={player.name} onError={() => setFailed(true)} />
        ) : <CricketIllustration name={player.name} />}
      </div>
      {showCredit && credit && !failed && (
        <small className="portrait-credit">
          <a href={credit.source} target="_blank" rel="noreferrer">{credit.author || 'Image credit'}</a>
          {' · '}{credit.licenseUrl ? <a href={credit.licenseUrl} target="_blank" rel="noreferrer">{credit.license}</a> : credit.license} · {credit.changes}
        </small>
      )}
      {showCredit && (!credit || failed) && <small className="portrait-credit">Illustration fallback</small>}
    </div>
  );
}
