import { BidTimerSelect } from './BidTimerSelect';
import { normalizeBidTimer } from '@shared/bidTimer';
import { useEffect, useRef, useState } from 'react';
import { Users, X } from 'lucide-react';
import type { AuctionState, FranchiseCode, MultiplayerRoomState, UserSettings } from '@shared/types';
import { RoomParticipants } from './RoomParticipants';
import { announcementPreview, preferredAnnouncerVoice, speakAnnouncement, useSpeechVoices } from '../hooks/useAuctionAnnouncer';

export function RoomSettingsDialog({ auction, room, isHost, settings, onSettings, onTimer, onEnd, onClose, clientId, onKick, onRemoveBot }: {
  auction: AuctionState; room?: MultiplayerRoomState | null; isHost: boolean; settings: UserSettings;
  onSettings: (settings: UserSettings) => void; onTimer: (seconds: number) => void;
  onEnd: () => void; onClose: () => void;
  clientId?: string; onKick?: (id: string) => void; onRemoveBot?: (code: FranchiseCode) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [participants, setParticipants] = useState(false);
  const [timer, setTimer] = useState(normalizeBidTimer(auction.config.timerSeconds));
  const voices = useSpeechVoices();
  useEffect(() => { dialog.current?.showModal(); }, []);
  return <dialog ref={dialog} className="room-settings-dialog" onCancel={e => { e.preventDefault(); onClose(); }}>
    <header><h2>Room &amp; audio settings</h2><button type="button" onClick={onClose} aria-label="Close settings"><X size={20} /></button></header>
    <div className="room-settings-body">
      <div className="settings-tile"><small>Manager name</small><strong>{room?.participants[room.hostClientId]?.managerName ?? Object.values(auction.teams).find(t => !t.isAI)?.managerName ?? 'Manager'}</strong></div>
      <div className="settings-actions"><button type="button" onClick={() => setParticipants(!participants)}><Users size={16} /> Participants</button>
        {isHost && <button type="button" className="danger" onClick={() => { if (window.confirm('End bidding and finalize all squads now?')) { onEnd(); onClose(); } }}>End auction</button>}</div>
      {participants && (room ? <RoomParticipants room={room} clientId={clientId} onKick={onKick} onRemoveBot={onRemoveBot} />
        : <p className="settings-tile">Solo auction with bot franchises.</p>)}
      <div className="settings-tile"><label htmlFor="room-timer"><strong>Bid timer</strong> <span>{timer} seconds</span></label>
        <BidTimerSelect id="room-timer" value={timer} disabled={!isHost} onChange={setTimer} />
        {isHost && timer !== auction.config.timerSeconds && <button type="button" onClick={() => onTimer(timer)}>Apply timer</button>}
      </div>
      <div className="settings-tile"><label className="settings-toggle"><strong>Voice auctioneer</strong>
        <input type="checkbox" checked={Boolean(settings.announcerEnabled)} onChange={e => onSettings({ ...settings, announcerEnabled: e.target.checked })} /></label>
        <label className="settings-toggle"><span>Final call announcement</span><input type="checkbox" checked={settings.announcerFinalCall ?? true}
          onChange={e => onSettings({ ...settings, announcerFinalCall: e.target.checked })} /></label>
        <label className="settings-toggle"><span>Speaking speed</span><span>{(settings.announcerRate ?? 1.05).toFixed(2)}×</span></label>
        <input aria-label="Speaking speed" type="range" min={0.7} max={1.5} step={0.05} value={settings.announcerRate ?? 1.05}
          onChange={e => onSettings({ ...settings, announcerRate: Number(e.target.value) })} />
        <select aria-label="Auctioneer voice" value={settings.announcerVoiceURI ?? ''} onChange={e => onSettings({ ...settings, announcerVoiceURI: e.target.value })}>
          <option value="">Prefer female English voice</option>{voices.filter(v => /^en/i.test(v.lang)).map(v => <option key={v.voiceURI} value={v.voiceURI}>{v.name} ({v.lang})</option>)}
        </select>
        <button type="button" onClick={() => speakAnnouncement(announcementPreview(), preferredAnnouncerVoice(voices, settings.announcerVoiceURI), settings.announcerRate)}>Preview voice</button>
      </div>
      <label className="settings-tile settings-toggle"><strong>Sound cues</strong><input type="checkbox" checked={settings.soundEnabled}
        onChange={e => onSettings({ ...settings, soundEnabled: e.target.checked })} /></label>
      <label className="settings-tile settings-toggle"><span>Unsold sound</span><input type="checkbox" checked={settings.unsoldSoundEnabled ?? true}
        onChange={e => onSettings({ ...settings, unsoldSoundEnabled: e.target.checked })} /></label>
    </div>
  </dialog>;
}
