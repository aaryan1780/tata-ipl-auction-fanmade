import { BidTimerSelect } from './BidTimerSelect';
import React, { useEffect, useId, useRef, useState } from 'react';
import { X, Users, Play, Link2 } from 'lucide-react';
import { AUCTION_MODE_RULES } from '@shared/constants';
import type { AuctionMode, MultiplayerRoomSummary } from '@shared/types';

export type SetupModalKind = 'solo' | 'create_room' | 'join_room' | null;

interface AuctionSetupModalProps {
  kind: SetupModalKind;
  defaultMode: AuctionMode;
  defaultTimer: number;
  activeRooms: MultiplayerRoomSummary[];
  roomHistory: MultiplayerRoomSummary[];
  clientId?: string;
  onDeleteRoom?: (code: string) => void;
  serverError: string | null;
  onStartSolo: (mode: AuctionMode, timerSeconds: number) => void;
  onCreateRoom: (mode: AuctionMode, timerSeconds: number) => void;
  onJoinRoom: (roomCode: string) => void;
  onClose: () => void;
}

export const AuctionSetupModal: React.FC<AuctionSetupModalProps> = ({
  kind,
  defaultMode,
  defaultTimer,
  activeRooms,
  roomHistory,
  clientId,
  onDeleteRoom,
  serverError,
  onStartSolo,
  onCreateRoom,
  onJoinRoom,
  onClose,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const codeInputId = useId();
  const timerInputId = useId();

  const [mode, setMode] = useState<AuctionMode>(defaultMode);
  const [timerSeconds, setTimerSeconds] = useState<number>(defaultTimer);
  const [roomCode, setRoomCode] = useState('');

  useEffect(() => {
    setMode(defaultMode);
    setTimerSeconds(defaultTimer);
  }, [defaultMode, defaultTimer, kind]);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (kind && !dlg.open) dlg.showModal();
    else if (!kind && dlg.open) dlg.close();
  }, [kind]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="w-full max-w-xl overflow-y-auto"
    >
      {kind && (
        <div className="p-6">
          <div className="flex items-center justify-between border-b border-slate-700/70 pb-4">
            <h1 id={titleId} className="text-2xl font-bold text-white">
              {kind === 'solo'
                ? 'Start Solo Auction'
                : kind === 'create_room'
                ? 'Create Multiplayer Room'
                : 'Join Multiplayer Room'}
            </h1>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close setup modal"
              className="rounded-lg border border-slate-700 bg-slate-800 p-2 text-slate-300 hover:bg-slate-700 hover:text-white"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          {kind !== 'join_room' ? (
            <div className="mt-5 space-y-5">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Select Auction Format
                </div>
                <div className="mt-2 grid gap-3">
                  {(['mega', 'sprint5', 'legends'] as AuctionMode[]).map((m) => {
                    const r = AUCTION_MODE_RULES[m];
                    const selected = mode === m;
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setMode(m)}
                        className={`rounded-xl border p-3.5 text-left transition ${
                          selected
                            ? 'border-amber-400 bg-amber-500/15'
                            : 'border-slate-700/80 bg-slate-900/70 hover:border-slate-500'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-display text-lg font-bold text-white">
                            {r.label}
                          </span>
                          <span className="rounded-full bg-slate-800 px-2.5 py-0.5 font-mono-num text-xs text-amber-300">
                            ₹{r.purseLakhs / 100} Cr
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-300">{r.tagline}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor={timerInputId}
                    className="text-xs font-semibold uppercase tracking-wider text-slate-400"
                  >
                    Bid Countdown Timer
                  </label>
                  <span className="font-mono-num text-sm font-bold text-sky-300">
                    {timerSeconds}s
                  </span>
                </div>
                <BidTimerSelect id={timerInputId} value={timerSeconds} onChange={setTimerSeconds} />
              </div>

              {serverError && kind === 'create_room' && (
                <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
                  {serverError}
                </p>
              )}

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-semibold text-slate-200 hover:bg-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() =>
                    kind === 'solo'
                      ? onStartSolo(mode, timerSeconds)
                      : onCreateRoom(mode, timerSeconds)
                  }
                  className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-amber-500 to-amber-400 px-5 py-2 text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/20 hover:brightness-105"
                >
                  {kind === 'solo' ? (
                    <>
                      <Play className="h-4 w-4" aria-hidden="true" />
                      Launch Solo Auction
                    </>
                  ) : (
                    <>
                      <Users className="h-4 w-4" aria-hidden="true" />
                      Create Private Room
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-5 space-y-5">
              <div>
                <label
                  htmlFor={codeInputId}
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-400"
                >
                  Enter 6-Character Room Code
                </label>
                <div className="mt-2 flex gap-2">
                  <input
                    id={codeInputId}
                    type="text"
                    value={roomCode}
                    onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                    placeholder="e.g. K7M9P2"
                    maxLength={8}
                    className="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 font-mono-num text-base uppercase tracking-widest text-white placeholder:text-slate-600"
                  />
                  <button
                    type="button"
                    disabled={roomCode.trim().length < 4}
                    onClick={() => onJoinRoom(roomCode.trim())}
                    className="inline-flex items-center gap-2 rounded-xl bg-sky-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Link2 className="h-4 w-4" aria-hidden="true" />
                    Join
                  </button>
                </div>
              </div>

              {serverError && (
                <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
                  {serverError}
                </p>
              )}

              {activeRooms.length > 0 && (
                <div>
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-amber-300">
                    Active Server Rooms
                  </h2>
                  <div className="mt-2 space-y-2">
                    {activeRooms.map((r) => (
                      <div
                        key={r.roomCode}
                        className="flex items-center justify-between rounded-xl border border-slate-700/80 bg-slate-900/70 px-3.5 py-2.5 text-xs"
                      >
                        <div>
                          <span className="font-mono-num font-bold text-white">{r.roomCode}</span>
                          <span className="ml-2 text-slate-400">
                            Host: {r.hostName} • {AUCTION_MODE_RULES[r.mode].label} • {r.phase}
                          </span>
                        </div>
                        {r.hostClientId === clientId && onDeleteRoom && (
                          <button type="button" onClick={() => onDeleteRoom(r.roomCode)}
                            className="ml-2 rounded-lg border border-rose-500/40 px-2 py-1 text-rose-300">Close</button>
                        )}
                        <button
                          type="button"
                          onClick={() => onJoinRoom(r.roomCode)}
                          className="rounded-lg bg-slate-800 px-3 py-1 font-semibold text-sky-300 hover:bg-slate-700"
                        >
                          Enter
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {roomHistory.length > 0 && (
                <div>
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Recent Persistent Room History
                  </h2>
                  <div className="mt-2 max-h-36 space-y-1.5 overflow-y-auto">
                    {roomHistory.slice(0, 6).map((h) => (
                      <div
                        key={h.roomCode}
                        className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-[11px] text-slate-400"
                      >
                        <span>
                          <strong className="font-mono-num text-slate-200">{h.roomCode}</strong> —{' '}
                          {h.hostName} ({AUCTION_MODE_RULES[h.mode].label})
                        </span>
                        <span className="uppercase text-slate-500">{h.phase}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </dialog>
  );
};
