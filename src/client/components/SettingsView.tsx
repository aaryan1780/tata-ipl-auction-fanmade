import React, { useId } from 'react';
import { ArrowLeft, Trash2 } from 'lucide-react';
import type { UserSettings } from '@shared/types';

interface SettingsViewProps {
  settings: UserSettings;
  onUpdateSettings: (next: UserSettings) => void;
  onRequestResetSave: () => void;
  onBack: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onUpdateSettings,
  onRequestResetSave,
  onBack,
}) => {
  const timerId = useId();
  const seasonId = useId();

  return (
    <div className="mx-auto max-w-3xl px-4 py-6">
      <button
        type="button"
        onClick={onBack}
        className="mb-4 inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to Dashboard
      </button>

      <div className="broadcast-card space-y-6 rounded-2xl p-6">
        <h1 className="border-b border-slate-800 pb-4 text-3xl font-extrabold text-white">
          Simulator Settings
        </h1>

        <div className="space-y-4 text-sm">
          <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <div>
              <div className="font-semibold text-white">Broadcast Sound Cues</div>
              <div className="text-xs text-slate-400">
                Web Audio chimes for bids, hammer down, boundaries, and wickets
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.soundEnabled}
              onChange={(e) =>
                onUpdateSettings({ ...settings, soundEnabled: e.target.checked })
              }
              className="h-5 w-5 accent-amber-400"
            />
          </label>

          <label className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <div>
              <div className="font-semibold text-white">Auto-Save Solo Progress</div>
              <div className="text-xs text-slate-400">
                Automatically persist auction, squads, and tournament state to LocalStorage
              </div>
            </div>
            <input
              type="checkbox"
              checked={settings.autoSaveEnabled}
              onChange={(e) =>
                onUpdateSettings({ ...settings, autoSaveEnabled: e.target.checked })
              }
              className="h-5 w-5 accent-amber-400"
            />
          </label>

          <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="flex items-center justify-between">
              <label htmlFor={timerId} className="font-semibold text-white">
                Default Bid Timer (3–60 seconds)
              </label>
              <span className="font-mono-num font-bold text-sky-300">
                {settings.defaultTimerSeconds}s
              </span>
            </div>
            <input
              id={timerId}
              type="range"
              min={3}
              max={60}
              value={settings.defaultTimerSeconds}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  defaultTimerSeconds: Number(e.target.value),
                })
              }
              className="mt-2 w-full accent-amber-400"
            />
          </div>

          <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/70 p-4">
            <label htmlFor={seasonId} className="font-semibold text-white">
              TATA IPL Playing Regulations Year
            </label>
            <select
              id={seasonId}
              value={settings.seasonRuleYear}
              onChange={(e) =>
                onUpdateSettings({
                  ...settings,
                  seasonRuleYear: Number(e.target.value) as 2023 | 2024 | 2025,
                })
              }
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-semibold text-white"
            >
              <option value={2025}>2025 (Impact Player + Two-Bouncer Rule)</option>
              <option value={2024}>2024 (Impact Player Active)</option>
              <option value={2023}>2023 (Impact Player Debut)</option>
            </select>
          </div>
        </div>

        <div className="border-t border-slate-800 pt-5">
          <button
            type="button"
            onClick={onRequestResetSave}
            className="inline-flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/15 px-4 py-2.5 text-xs font-bold text-rose-300 hover:bg-rose-500/25"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Reset Saved Solo Progress
          </button>
        </div>
      </div>
    </div>
  );
};
