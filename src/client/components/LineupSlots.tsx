import { useEffect, useRef, useState } from 'react';
import type { Player, SquadLineup } from '@shared/types';

const roles = ['Opener', 'Opener', 'Top order', 'Top order', 'Finisher', 'Finisher', 'All-rounder', 'Bowler', 'Bowler', 'Bowler', 'Bowler'];

export function LineupSlots({ lineup, players, size, editable, onChange }: {
  lineup: SquadLineup; players: Player[]; size: number; editable: boolean;
  onChange: (lineup: SquadLineup) => void;
}) {
  const [slots, setSlots] = useState<(string | null)[]>(() => Array.from({ length: size }, (_, i) => lineup.playingSlots?.[i] ?? (lineup.playingSlots ? null : lineup.playingXI[i] ?? null)));
  const [pick, setPick] = useState<number | null>(null);
  const [query, setQuery] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (pick !== null && !dialog.current?.open) dialog.current?.showModal();
    if (pick === null && dialog.current?.open) dialog.current.close();
  }, [pick]);
  useEffect(() => {
    if (slots.filter(Boolean).join('|') !== lineup.playingXI.join('|') || slots.length !== size) {
      setSlots(Array.from({ length: size }, (_, i) => lineup.playingSlots?.[i] ?? (lineup.playingSlots ? null : lineup.playingXI[i] ?? null)));
    }
  }, [lineup.playingXI, size, slots]);
  const byId = new Map(players.map(p => [p.id, p]));
  function update(next: (string | null)[]) {
    const ids = next.filter((id): id is string => Boolean(id));
    setSlots(next);
    onChange({ ...lineup, playingXI: ids, playingSlots: next,
      captainId: ids.includes(lineup.captainId ?? '') ? lineup.captainId : null,
      viceCaptainId: ids.includes(lineup.viceCaptainId ?? '') ? lineup.viceCaptainId : null,
      wicketkeeperId: ids.includes(lineup.wicketkeeperId ?? '') ? lineup.wicketkeeperId : ids.find(id => byId.get(id)?.isWicketkeeper) ?? null,
      impactPool: lineup.impactPool.filter(id => !ids.includes(id)),
      powerplayBowlers: lineup.powerplayBowlers.filter(id => ids.includes(id)),
      deathBowlers: lineup.deathBowlers.filter(id => ids.includes(id)),
      bowlingOrderPlan: lineup.bowlingOrderPlan.filter(id => ids.includes(id)),
    });
  }
  function place(index: number, id: string) {
    if (!editable || !byId.has(id)) return;
    const next = [...slots];
    const previous = next.indexOf(id);
    if (previous === index) return;
    if (previous >= 0) next[previous] = next[index];
    next[index] = id;
    update(next); setPick(null);
  }
  return <section className="broadcast-card lineup-slots-panel">
    <header><h2>Playing {size === 11 ? 'XI' : 'V'}</h2><small>{lineup.playingXI.length}/{size} selected</small></header>
    <p className="lineup-hint">Drag a player into a slot or use + to choose.</p>
    <div className="lineup-slots-list">{slots.map((id, index) => {
      const player = id ? byId.get(id) : undefined;
      return <div className="lineup-slot" key={index} draggable={editable && Boolean(player)}
        onDragStart={e => { if (id) e.dataTransfer.setData('text/plain', id); }}
        onDragOver={e => { if (editable) e.preventDefault(); }}
        onDrop={e => { e.preventDefault(); place(index, e.dataTransfer.getData('text/plain')); }}>
        <span className="slot-number">{index + 1}</span>
        <div className="slot-name"><small>{roles[index] ?? 'Bowler'}</small><strong>{player?.name ?? 'Empty slot'}</strong></div>
        {player && <span className="slot-rating">{player.derivedRatings.overall}</span>}
        {editable && <><button type="button" aria-label={'Choose player for slot ' + (index + 1)} onClick={() => { setQuery(''); setPick(index); }}>+</button>
          {player && <button type="button" aria-label={'Remove ' + player.name} onClick={() => update(slots.map((s, i) => i === index ? null : s))}>×</button>}</>}
      </div>;
    })}</div>
    <div className="lineup-leadership">{(['captainId', 'viceCaptainId'] as const).map(field => {
      const other = field === 'captainId' ? lineup.viceCaptainId : lineup.captainId;
      return <label key={field}>{field === 'captainId' ? 'Captain' : 'Vice-captain'}
        <select disabled={!editable} value={lineup[field] ?? ''} onChange={e => onChange({ ...lineup, [field]: e.target.value || null })}>
          <option value="">Select</option>
          {lineup.playingXI.map(id => <option key={id} value={id} disabled={id === other}>{byId.get(id)?.name ?? id}</option>)}
        </select>
      </label>;
    })}</div>
    <dialog ref={dialog} className="slot-picker" onClose={() => setPick(null)}>
      <header><h2>Choose player · Slot {(pick ?? 0) + 1}</h2><button type="button" onClick={() => setPick(null)}>Close</button></header>
      <input autoFocus placeholder="Search players" value={query} onChange={e => setQuery(e.target.value)} />
      <div className="slot-picker-list">{players.filter(p => p.name.toLowerCase().includes(query.toLowerCase())).map(p => {
        const assigned = slots.includes(p.id) && slots[pick ?? 0] !== p.id;
        return <div key={p.id}><span><strong>{p.name}</strong><small>{p.role} · OVR {p.derivedRatings.overall}</small></span>
          <button type="button" disabled={assigned} onClick={() => pick !== null && place(pick, p.id)}>{assigned ? 'In XI' : 'Add'}</button></div>;
      })}</div>
    </dialog>
  </section>;
}
