import React, { useRef, useState } from 'react';
import { ArrowRight, Radio, Users, Trophy, Gavel, ShieldCheck, Pencil } from 'lucide-react';
import { AUCTION_MODE_RULES, AUCTION_POOL_SIZE, FRANCHISES } from '@shared/constants';
import type { AuctionMode, SavedGameState } from '@shared/types';
import { TeamBadge } from './TeamBadge';

interface MainMenuProps {
  managerName: string;
  onManagerNameChange: (name: string) => void;
  savedGame: SavedGameState | null;
  onCreateAuction: () => void;
  onJoinAuction: () => void;
  onPlaySolo: () => void;
  onSelectMode: (mode: AuctionMode) => void;
  onContinueSaved: () => void;
  onResetSave: () => void;
  onOpenDatabase: () => void;
  onOpenSquads: () => void;
  onOpenTournament: () => void;
  onOpenHowToPlay: () => void;
  onOpenSettings: () => void;
}

const modes: AuctionMode[] = ['mega', 'sprint5', 'legends'];
const descriptions: Record<AuctionMode, string> = {
  mega: 'Full mega-auction experience with marquee and uncapped sets.',
  sprint5: 'A fast five-player auction for a quick mini tournament.',
  legends: 'Draft an all-time XI from T20 greats.',
};

export const MainMenu: React.FC<MainMenuProps> = props => {
  const [mode, setMode] = useState<AuctionMode>('mega');
  const setupRef = useRef<HTMLElement>(null);
  const goToSetup = () => setupRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  const hasSave = Boolean(props.savedGame?.auctionState || props.savedGame?.tournament);
  const selectMode = (next: AuctionMode) => { setMode(next); props.onSelectMode(next); };
  return (
    <div className="home-console">
      <section className="home-landing">
        <svg className="landing-cricket-art landing-cricket-left" viewBox="0 0 240 180" fill="none" aria-hidden="true">
          <path d="M-20 151 Q85 100 243 142 M-15 163 Q90 116 248 154 M-12 176 Q95 132 252 166" stroke="currentColor" strokeWidth="1.5"/>
          <path d="M27 132 L27 37 M21 37 L63 37 M23 32 L63 32 M27 27 L63 27 M35 27 L35 41 M45 27 L45 41 M55 27 L55 41" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
          <path d="M27 48 L18 136 M27 48 L36 130 M21 92 L33 92 M19 112 L35 112" stroke="currentColor" strokeWidth="1.5"/>
        </svg>
        <svg className="landing-cricket-art landing-cricket-right" viewBox="0 0 240 180" fill="none" aria-hidden="true">
          <circle cx="141" cy="86" r="51" stroke="currentColor" strokeWidth="2"/>
          <path d="M107 48 C151 65 126 107 175 125 M113 43 C157 61 133 103 181 119 M101 55 C143 70 120 112 168 132" stroke="currentColor" strokeWidth="2"/>
          <path d="M112 56 L120 53 M120 62 L128 58 M126 70 L135 65 M130 79 L139 74 M134 88 L143 83 M137 98 L146 93 M141 107 L150 102 M148 115 L157 110 M157 121 L166 116" stroke="currentColor" strokeWidth="1.5"/>
          <path d="M61 104 L91 104 M49 116 L91 116 M68 128 L101 128" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
        </svg>
        <p className="home-eyebrow">Free · Multiplayer · No download</p>
        <h1>Play the live <em>IPL mega auction</em> simulator with friends</h1>
        <p className="home-landing-copy">Build your dream squad, bid live with friends and simulate a full T20 season. Play right in your browser.</p>
        <div className="landing-actions">
          <button className="home-primary" onClick={goToSetup}>Create an auction room <ArrowRight size={16} /></button>
          <button className="landing-join" onClick={props.onJoinAuction}><Radio size={16} /> Join a room</button>
        </div>
        <button className="landing-code" onClick={props.onJoinAuction}>Have a room code? Join with code</button>
        <div className="landing-facts">
          <div><Users size={17} /><span><strong>404</strong> Players</span></div>
          <div><Gavel size={17} /><span><strong>10</strong> Franchises</span></div>
          <div><Trophy size={17} /><span><strong>3</strong> Auction formats</span></div>
        </div>
        <small>Fan-made · Not affiliated with the IPL, BCCI or any franchise</small>
      </section>
      <section className="home-intro" ref={setupRef} id="auction-arena">
        <p className="home-eyebrow">Private room</p>
        <h1>Start your own auction</h1>
        <p>Playing as <strong>{props.managerName || 'Team Director'}</strong>. Pick an auction and create a room, or enter a code to join friends.</p>
      </section>
      <div className="home-setup">
        <section className="home-panel">
          <div className="home-panel-part">
            <div className="home-section-heading"><h2>Franchises</h2></div>
            <div className="home-teams home-teams-display" aria-label="Available franchises">
              {FRANCHISES.map(f => <div key={f.code} className="home-team-display" title={f.name}>
                <TeamBadge franchise={f.code} size="sm" variant="crest" />
                <strong>{f.code}</strong>
              </div>)}
            </div>
          </div>
          <div className="home-panel-part">
            <div className="home-section-heading"><h2>Manager identity</h2></div>
            <div className="home-manager home-manager-identity">
              <span className="manager-emblem" aria-hidden="true">
                <span>{(props.managerName.trim() || 'T')[0].toUpperCase()}</span>
              </span>
              <div className="manager-identity-fields">
                <div className="manager-identity-meta">
                  <span className="manager-status"><ShieldCheck size={13} /> Guest manager</span>
                  <span className="manager-edit-hint"><Pencil size={12} /> Editable</span>
                </div>
                <label className="home-manager-name">Manager name
                  <input value={props.managerName} placeholder="Enter your name" maxLength={28}
                    onChange={e => props.onManagerNameChange(e.target.value)} />
                </label>
              </div>
            </div>
          </div>
        </section>
        <section className="home-panel">
          <div className="home-tabs">
            <button type="button" aria-current="page">Create room</button>
            <button type="button" onClick={props.onJoinAuction}>Join room</button>
            <button type="button" onClick={props.onOpenSquads}>Squads &amp; history</button>
          </div>
          <div className="home-panel-part">
            <h2 className="home-muted-heading">Choose your auction</h2>
            <div className="home-modes">
              {modes.map(m => {
                const r = AUCTION_MODE_RULES[m];
                return <button type="button" key={m} aria-pressed={mode === m} onClick={() => selectMode(m)}>
                  <strong>{r.label}</strong><span>{AUCTION_POOL_SIZE[m]} players · ₹{r.purseLakhs / 100} Cr</span>
                </button>;
              })}
            </div>
            <div className="home-rules">
              <strong>{AUCTION_MODE_RULES[mode].label} rules</strong>
              <p>{AUCTION_MODE_RULES[mode].matchOvers} overs · {AUCTION_MODE_RULES[mode].maxSquad} maximum squad · Max {AUCTION_MODE_RULES[mode].maxOverseasSquad} overseas</p>
              <button type="button" onClick={props.onOpenHowToPlay}>How it works →</button>
            </div>
            <button className="home-primary" type="button" onClick={props.onCreateAuction}>Launch Auction Room →</button>
            <button className="home-secondary" type="button" onClick={props.onPlaySolo}>Play solo</button>
          </div>
        </section>
      </div>
      <section className="home-formats">
        <p className="home-eyebrow">Pick your pace</p>
        <h2>Auctions to choose from</h2>
        <p>From a full mega draft to a quick sprint. Every format ends in a simulated season.</p>
        <div className="home-format-grid">
          {modes.map(m => {
            const r = AUCTION_MODE_RULES[m];
            return <article className="home-panel home-format" key={m}>
              <h3>{r.label}</h3><p>{descriptions[m]}</p>
              <dl>
                {[['Players', String(AUCTION_POOL_SIZE[m])], ['Squad', r.minSquad === r.maxSquad ? String(r.maxSquad) : '18–25'], ['Overseas', 'Max ' + r.maxOverseasSquad], ['Purse', '₹' + r.purseLakhs / 100 + ' Cr']].map(([label, value]) =>
                  <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
              </dl>
              <button type="button" className="home-secondary" onClick={() => { selectMode(m); props.onCreateAuction(); }}>Create room</button>
            </article>;
          })}
        </div>
      </section>
      <section className="home-links" aria-label="Game tools">
        <button onClick={props.onOpenDatabase}>Player database</button>
        <button onClick={props.onOpenSquads}>My squads</button>
        <button onClick={props.onOpenTournament}>Tournament</button>
        <button onClick={props.onOpenSettings}>Settings</button>
        {hasSave && <><button onClick={props.onContinueSaved}>Resume game</button><button onClick={props.onResetSave}>Reset save</button></>}
      </section>
      <section className="home-cta">
        <h2>Ready to build your dream T20 squad?</h2>
        <p>It runs in the browser on any phone or laptop. Start a room in seconds.</p>
        <div><button className="home-primary" onClick={props.onCreateAuction}>Start an auction now</button>
          <button className="home-secondary" onClick={props.onOpenHowToPlay}>Read the rules &amp; guide</button></div>
      </section>
    </div>
  );
};
