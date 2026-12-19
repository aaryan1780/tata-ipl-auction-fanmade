import type { BotDifficulty } from './types.js';

export const BOT_DIFFICULTIES: readonly BotDifficulty[] = ['easy', 'medium', 'hard', 'legendary'];
export const BOT_DIFFICULTY_DESCRIPTIONS: Record<BotDifficulty, string> = {
  easy: 'Lower bid limits and less focus on squad gaps.',
  medium: 'Balanced bidding and squad planning.',
  hard: 'Sharper valuations and stronger focus on squad needs.',
  legendary: 'Highly targeted bidding with the most precise valuations.',
};

export function isBotDifficulty(value: unknown): value is BotDifficulty {
  return typeof value === 'string' && BOT_DIFFICULTIES.includes(value as BotDifficulty);
}
