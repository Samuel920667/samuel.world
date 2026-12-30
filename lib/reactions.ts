export const REACTIONS = ["❤️", "🎉", "🙏", "🔥", "😂", "👏"] as const;
export type Reaction = (typeof REACTIONS)[number];

export type ReactionCounts = Partial<Record<Reaction, number>>;
export type ReactionState = { counts: ReactionCounts; mine: Reaction[] };

export function isReaction(value: unknown): value is Reaction {
  return typeof value === "string" && (REACTIONS as readonly string[]).includes(value);
}

/**
 * Toggle one reaction for the current visitor, returning a new state.
 * Tapping a reaction you already gave removes it.
 */
export function toggleReaction(state: ReactionState, emoji: Reaction): ReactionState {
  const has = state.mine.includes(emoji);
  const current = state.counts[emoji] ?? 0;
  const next = Math.max(0, current + (has ? -1 : 1));
  const counts: ReactionCounts = { ...state.counts };
  if (next === 0) delete counts[emoji];
  else counts[emoji] = next;
  return {
    counts,
    mine: has ? state.mine.filter((e) => e !== emoji) : [...state.mine, emoji],
  };
}

export function totalReactions(counts: ReactionCounts): number {
  return Object.values(counts).reduce((sum, n) => sum + (n ?? 0), 0);
}
