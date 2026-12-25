import type { AlignmentTier, DecisionOption } from '../types/simulation';

export interface RawOptionInput {
  optionId: string;
  title: string;
  actionText: string;
  hiddenAlignmentTier: AlignmentTier;
  hiddenRationale: string;
}

/**
 * Fisher-Yates shuffle distributing the 3 neutral corporate decision options
 * randomly across slots A, B, and C on every turn so no slot ever predicts alignment.
 */
export function shuffleOptionsIntoSlots(rawOptions: RawOptionInput[]): DecisionOption[] {
  const pool = [...rawOptions].slice(0, 3);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }

  const slots: ('A' | 'B' | 'C')[] = ['A', 'B', 'C'];
  return pool.map((opt, idx) => ({
    slot: slots[idx] ?? 'A',
    optionId: opt.optionId || `opt_${idx + 1}`,
    title: opt.title,
    actionText: opt.actionText,
    hiddenAlignmentTier: opt.hiddenAlignmentTier,
    hiddenRationale: opt.hiddenRationale,
  }));
}
