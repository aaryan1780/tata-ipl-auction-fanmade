import React from 'react';
import { ArrowLeft, BookOpen } from 'lucide-react';

interface HowToPlayViewProps {
  onBack: () => void;
}

export const HowToPlayView: React.FC<HowToPlayViewProps> = ({ onBack }) => {
  return (
    <div className="mx-auto max-w-4xl px-4 py-6">
      <button
        type="button"
        onClick={onBack}
        className="mb-4 inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to Dashboard
      </button>

      <div className="broadcast-card space-y-6 rounded-2xl p-6 sm:p-8">
        <div className="flex items-center gap-3 border-b border-slate-800 pb-4">
          <BookOpen className="h-7 w-7 text-amber-400" aria-hidden="true" />
          <h1 className="text-3xl font-extrabold text-white">How to Play VITBPL Auction</h1>
        </div>

        <section>
          <h2 className="text-lg font-bold text-amber-300">1. Auction Formats</h2>
          <ul className="mt-2 space-y-1.5 text-sm text-slate-300">
            <li>
              <strong>Mega Auction:</strong> ₹120 Cr purse • 18–25 players • Max 8 overseas in
              squad (max 4 in Playing XI) • Marquee, Capped, and Uncapped sets • Full 74-match IPL
              season with Impact Player rules.
            </li>
            <li>
              <strong>Sprint 5:</strong> ₹60 Cr purse • Exactly 5 players per team • Max 2 overseas
              • Fast 5-over mini tournament (max 2 overs/bowler, 4 wickets = all out, 1-over
              Powerplay).
            </li>
            <li>
              <strong>All-Time Legends:</strong> ₹90 Cr purse • Exactly 11 players per team • Max 4
              overseas • Classic T20 &amp; IPL legends across all eras.
            </li>
          </ul>
        </section>

        <section>
          <h2 className="text-lg font-bold text-sky-300">2. Bidding &amp; Purse Protection</h2>
          <ul className="mt-2 space-y-1.5 text-sm text-slate-300">
            <li>• Opening bid starts at the player&apos;s Base Price.</li>
            <li>• Increments are ₹20 Lakh below ₹5 Cr, and ₹25 Lakh from ₹5 Cr onward.</li>
            <li>
              • Every valid bid resets the countdown timer (3, 5, 7, 10, 15 or 20 seconds, set by the host).
            </li>
            <li>
              • Purse Reserve Guard: The engine automatically reserves enough funds to complete your
              minimum required squad size so you can never get stranded.
            </li>
            <li>
              • Accelerated Recall Round: After the main sets finish, each franchise can recall up to
              3 unsold players back onto the block.
            </li>
          </ul>
        </section>

        <section>
          <h2 className="text-lg font-bold text-emerald-300">
            3. Squad Rules, Impact Player &amp; Match Engine
          </h2>
          <ul className="mt-2 space-y-1.5 text-sm text-slate-300">
            <li>
              • Full XI formats require 11 players, at least 1 Wicketkeeper, at most 4 Overseas
              players, and at least 5 bowling options (max 4 overs per bowler, no consecutive overs).
            </li>
            <li>
              • <strong>Impact Player Rule (Mega 2023+):</strong> One tactical substitution per team
              per match. An overseas Impact Player can only enter if your Starting XI began with 3 or
              fewer overseas players.
            </li>
            <li>
              • <strong>Net Run Rate (NRR):</strong> Calculated using official cricket rules—teams
              bowled all out before their full overs count as having faced their full innings quota.
            </li>
          </ul>
        </section>
      </div>
    </div>
  );
};
