export type ScreenPoint = { id: string; x: number; y: number; facing: number };

/**
 * Decide which avatars are "in front" when they overlap on screen.
 * Avatars that face the viewer most directly win; any avatar closer than
 * `minDistance` to a winner is marked as faded (returned in the set).
 */
export function fadedByOverlap(points: ScreenPoint[], minDistance: number): Set<string> {
  const faded = new Set<string>();
  const kept: ScreenPoint[] = [];
  const sorted = [...points].sort((a, b) => b.facing - a.facing);
  const min2 = minDistance * minDistance;
  for (const p of sorted) {
    let clash = false;
    for (const k of kept) {
      const dx = p.x - k.x;
      const dy = p.y - k.y;
      if (dx * dx + dy * dy < min2) {
        clash = true;
        break;
      }
    }
    if (clash) faded.add(p.id);
    else kept.push(p);
  }
  return faded;
}

/** Wrap-around step through a list (used by the chat modal's prev/next). */
export function stepIndex(index: number, dir: 1 | -1, length: number): number {
  if (length <= 0) return -1;
  return (((index + dir) % length) + length) % length;
}
