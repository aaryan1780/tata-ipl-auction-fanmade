import React, { useEffect, useId, useRef, useState } from 'react';
import { X } from 'lucide-react';
import {
  AUCTION_MODE_RULES,
  FRANCHISES,
  FRANCHISE_MAP,
  formatCurrencyLakhs,
} from '@shared/constants';
import { getOverseasCount } from '@shared/auctionEngine';
import type { AuctionState, FranchiseCode, Player } from '@shared/types';
import { TeamBadge } from './TeamBadge';

interface TeamSquadsModalProps {
  open: boolean;
  auctionState: AuctionState | null;
  playerMap: ReadonlyMap<string, Player>;
  initialFranchise?: FranchiseCode;
  onClose: () => void;
}

export const TeamSquadsModal: React.FC<TeamSquadsModalProps> = ({
  open,
  auctionState,
  playerMap,
  initialFranchise = 'MI',
  onClose,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [selected, setSelected] = useState<FranchiseCode>(initialFranchise);

  useEffect(() => {
    setSelected(initialFranchise);
  }, [initialFranchise]);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (open && !dlg.open) dlg.showModal();
    else if (!open && dlg.open) dlg.close();
  }, [open]);

  if (!auctionState) return null;

  const rules = AUCTION_MODE_RULES[auctionState.config.mode];
  const team = auctionState.teams[selected];
  const osCount = getOverseasCount(team, playerMap);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="w-full max-w-4xl overflow-y-auto"
    >
      <div className="p-6">
        <div className="flex items-center justify-between border-b border-slate-700/70 pb-4">
          <h1 id={titleId} className="text-2xl font-bold text-white">
            Franchise Squads &amp; Purses
          </h1>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close team squads"
            className="rounded-lg border border-slate-700 bg-slate-800 p-2 text-slate-300 hover:bg-slate-700 hover:text-white"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Franchise Selector Strip */}
        <div className="mt-4 flex flex-wrap gap-2">
          {FRANCHISES.map((f) => {
            const t = auctionState.teams[f.code];
            const active = selected === f.code;
            return (
              <button
                key={f.code}
                type="button"
                onClick={() => setSelected(f.code)}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                  active
                    ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                    : 'border-slate-700/80 bg-slate-900/70 text-slate-300 hover:border-slate-500'
                }`}
              >
                <TeamBadge franchise={f.code} size="xs" />
                <span>{f.code}</span>
                <span className="font-mono-num text-slate-400">
                  ({t.roster.length}/{rules.maxSquad})
                </span>
              </button>
            );
          })}
        </div>

        {/* Selected Team Summary */}
        <div className="mt-5 rounded-xl border border-slate-700/80 bg-slate-900/80 p-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <TeamBadge franchise={selected} size="md" />
              <div>
                <h2 className="text-lg font-bold text-white">
                  {FRANCHISE_MAP[selected].name}
                </h2>
                <p className="text-xs text-slate-400">
                  Manager: {team.managerName}{' '}
                  {team.isAI ? `• AI (${team.aiPersonality ?? 'balanced'})` : '• Human'}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-4 text-sm">
              <div>
                <div className="text-[11px] uppercase text-slate-400">Remaining Purse</div>
                <div className="font-mono-num font-bold text-amber-300">
                  {formatCurrencyLakhs(team.purseLakhs)}
                </div>
              </div>
              <div>
                <div className="text-[11px] uppercase text-slate-400">Players</div>
                <div className="font-mono-num font-bold text-white">
                  {team.roster.length} / {rules.maxSquad} (min {rules.minSquad})
                </div>
              </div>
              <div>
                <div className="text-[11px] uppercase text-slate-400">Overseas</div>
                <div className="font-mono-num font-bold text-sky-300">
                  {osCount} / {rules.maxOverseasSquad}
                </div>
              </div>
            </div>
          </div>

          <div className="table-wrapper mt-4 max-h-80 rounded-lg border border-slate-800">
            <table className="w-full text-left text-xs">
              <caption className="visually-hidden">
                Purchased players for {FRANCHISE_MAP[selected].name}
              </caption>
              <thead className="bg-slate-800/90 text-slate-300">
                <tr>
                  <th scope="col" className="px-3 py-2">#</th>
                  <th scope="col" className="px-3 py-2">Player</th>
                  <th scope="col" className="px-3 py-2">Role</th>
                  <th scope="col" className="px-3 py-2">Country</th>
                  <th scope="col" className="px-3 py-2">OVR (EST)</th>
                  <th scope="col" className="px-3 py-2 text-right">Price</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {team.roster.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-3 py-6 text-center text-slate-500">
                      No players acquired yet.
                    </td>
                  </tr>
                ) : (
                  team.roster.map((item, idx) => {
                    const p = playerMap.get(item.playerId);
                    if (!p) return null;
                    return (
                      <tr key={item.playerId} className="hover:bg-slate-800/40">
                        <td className="px-3 py-2 font-mono-num text-slate-400">{idx + 1}</td>
                        <th scope="row" className="px-3 py-2 font-semibold text-white">
                          {p.name}
                          {p.isOverseas && (
                            <span className="ml-1.5 rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] text-sky-300">
                              OS
                            </span>
                          )}
                          {p.isWicketkeeper && (
                            <span className="ml-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-300">
                              WK
                            </span>
                          )}
                        </th>
                        <td className="px-3 py-2 text-slate-300">{p.role}</td>
                        <td className="px-3 py-2 text-slate-400">{p.country}</td>
                        <td className="px-3 py-2 font-mono-num text-emerald-300">
                          {p.derivedRatings.overall}
                        </td>
                        <td className="px-3 py-2 text-right font-mono-num font-semibold text-amber-300">
                          {formatCurrencyLakhs(item.purchasePriceLakhs)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </dialog>
  );
};
