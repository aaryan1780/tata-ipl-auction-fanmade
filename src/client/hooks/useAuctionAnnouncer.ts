import { useCallback, useEffect, useRef, useState } from 'react';
import { FRANCHISE_MAP } from '@shared/constants';
import type { AuctionState, Player } from '@shared/types';
import { spokenPlayerName } from './playerPronunciation';

export function spokenPrice(lakhs: number) {
  const crore = Math.floor(lakhs / 100);
  const remainder = Math.round(lakhs % 100);
  return [crore ? `${crore} crore` : '', remainder ? `${remainder} lakh` : ''].filter(Boolean).join(' and ') || 'zero';
}

export function announcementPreview() {
  return `Welcome to the auction. Next up, ${spokenPlayerName('Virat Kohli')}. The bidding is open!`;
}

export function useSpeechVoices() {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  useEffect(() => {
    if (!('speechSynthesis' in window)) return;
    const synth = window.speechSynthesis;
    const update = () => setVoices(synth.getVoices());
    update();
    synth.addEventListener('voiceschanged', update);
    return () => synth.removeEventListener('voiceschanged', update);
  }, []);
  return voices;
}

// Browsers expose voice names and languages, but do not expose a gender field.
export function preferredAnnouncerVoice(voices: SpeechSynthesisVoice[], uri?: string) {
  return voices.find(v => v.voiceURI === uri && /^en/i.test(v.lang)) ??
    voices.find(v => /^en-IN/i.test(v.lang) && /female|heera|neerja|aditi|raveena|swara|veena/i.test(v.name)) ??
    voices.find(v => /^en-IN/i.test(v.lang)) ??
    voices.find(v => /^en/i.test(v.lang) && /female|samantha|zira|susan|victoria|google.*female|aria|jenny|sonia|libby/i.test(v.name)) ??
    voices.find(v => /^en/i.test(v.lang));
}

export function speakAnnouncement(text: string, voice?: SpeechSynthesisVoice, rate = 1.05) {
  if (!('speechSynthesis' in window)) return;
  const synth = window.speechSynthesis;
  synth.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  if (voice) { utterance.voice = voice; utterance.lang = voice.lang; }
  else utterance.lang = 'en-IN';
  utterance.rate = Math.max(0.7, Math.min(1.5, rate));
  synth.speak(utterance);
}

export function useAuctionAnnouncer(
  auction: AuctionState | null,
  players: ReadonlyMap<string, Player>,
  enabled: boolean,
  voiceURI?: string,
  rate = 1.05,
  finalCall = true,
) {
  const voices = useSpeechVoices();
  const previous = useRef('');
  const lastSpoken = useRef(0);
  const voice = preferredAnnouncerVoice(voices, voiceURI);
  const preview = useCallback(() => speakAnnouncement(announcementPreview(), voice, rate), [voice, rate]);
  const finalCallKey = useRef('');
  useEffect(() => {
    if (!enabled || !finalCall || !auction || auction.isPaused || auction.phase !== 'bidding' || !auction.currentPlayerId) return;
    const key = `${auction.currentPlayerId}|${auction.currentBidLakhs}|${auction.highestBidder}`;
    if (auction.countdownRemaining > 3) { finalCallKey.current = ''; return; }
    if (auction.countdownRemaining > 0 && finalCallKey.current !== key) {
      finalCallKey.current = key;
      speakAnnouncement('Final call.', voice, rate);
    }
  }, [auction, enabled, finalCall, voice, rate]);
  useEffect(() => {
    if (!enabled || !auction || auction.isPaused || auction.phase === 'lobby' || auction.phase === 'completed') {
      previous.current = '';
      if ('speechSynthesis' in window) window.speechSynthesis.cancel();
      return;
    }
    const player = auction.currentPlayerId ? players.get(auction.currentPlayerId) : undefined;
    const key = [auction.currentPlayerId, auction.phase, auction.currentBidLakhs, auction.highestBidder].join('|');
    if (key === previous.current) return;
    const old = previous.current;
    previous.current = key;
    let message = '';
    if (auction.phase === 'sold_reveal' && auction.lastResolution?.winningTeam) {
      const r = auction.lastResolution;
      const team = FRANCHISE_MAP[r.winningTeam!].name;
      message = `Sold! ${spokenPlayerName(r.playerName)} to ${team} for ${spokenPrice(r.priceLakhs)}.`;
    } else if (auction.phase === 'unsold_reveal') {
      const name = auction.lastResolution?.playerName ?? player?.name ?? 'Player';
      message = `${spokenPlayerName(name)} goes unsold.`;
    } else if (auction.phase === 'bidding' && player) {
      if (!old || old.split('|')[0] !== auction.currentPlayerId) {
        message = `Next up, ${spokenPlayerName(player.name)}. Base price ${spokenPrice(player.basePriceLakhs)}.`;
      } else if (auction.highestBidder && Date.now() - lastSpoken.current > 1400) {
        const team = FRANCHISE_MAP[auction.highestBidder].name;
        message = `${team} bids ${spokenPrice(auction.currentBidLakhs)}.`;
      }
    }
    if (message) { lastSpoken.current = Date.now(); speakAnnouncement(message, voice, rate); }
  }, [auction, players, enabled, voice, rate]);
  useEffect(() => () => {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  }, []);
  return { preview, supported: typeof window !== 'undefined' && 'speechSynthesis' in window };
}
