// Anonymous, random ID stored in this browser so a visitor can toggle their own reactions.
// It is not linked to a name or any personal details.
const KEY = "samuels-world-visitor";
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

let memo: string | null = null;

export function getVisitorId(): string {
  if (memo) return memo;
  try {
    const existing = localStorage.getItem(KEY);
    if (existing && UUID_RE.test(existing)) return (memo = existing);
    const id = crypto.randomUUID();
    localStorage.setItem(KEY, id);
    return (memo = id);
  } catch {
    return (memo = crypto.randomUUID());
  }
}
