export const REACTIONS = ["❤️", "🎉", "🙏", "🔥", "😂", "👏"] as const;
export type Reaction = (typeof REACTIONS)[number];

export type ReactionCounts = Partial<Record<Reaction, number>>;
export type ReactionState = { counts: ReactionCounts; mine: Reaction[] };

export function isReaction(value: unknown): value is Reaction {
  return typeof value === "string" && (REACTIONS as readonly string[]).includes(value);
}

function bump(counts: ReactionCounts, emoji: Reaction, by: number) {
  const next = Math.max(0, (counts[emoji] ?? 0) + by);
  if (next === 0) delete counts[emoji];
  else counts[emoji] = next;
}

/**
 * One reaction per person per message.
 * - Tap the emoji you already gave: it's removed.
 * - Tap a different emoji: it replaces your old one (old count goes down, new one up).
 */
export function toggleReaction(state: ReactionState, emoji: Reaction): ReactionState {
  const counts: ReactionCounts = { ...state.counts };
  if (state.mine.includes(emoji)) {
    bump(counts, emoji, -1);
    return { counts, mine: [] };
  }
  for (const old of state.mine) bump(counts, old, -1);
  bump(counts, emoji, 1);
  return { counts, mine: [emoji] };
}

export function totalReactions(counts: ReactionCounts): number {
  return Object.values(counts).reduce((sum, n) => sum + (n ?? 0), 0);
}
