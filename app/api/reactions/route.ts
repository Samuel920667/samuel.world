import { NextResponse } from "next/server";
import { getStore, NotConfiguredError } from "@/lib/server/store";
import { clientIp, rateLimit } from "@/lib/rateLimit";
import { RATE_LIMITS } from "@/lib/limits";
import { reactionSchema } from "@/lib/validation";
import { BodyTooLargeError, jsonLimited } from "@/lib/body";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "no-store" };

function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status, headers: noStore });
}

async function handle(req: Request, on: boolean) {
  const ip = clientIp(req);
  if (!rateLimit(`react:${ip}`, RATE_LIMITS.reactionsPerIp.max, RATE_LIMITS.reactionsPerIp.windowMs)) {
    return fail(429, "Slow down a little, then try again.");
  }
  let body: unknown;
  try {
    body = await jsonLimited(req, 2 * 1024); // a reaction is ~150 bytes
  } catch (err) {
    if (err instanceof BodyTooLargeError) return fail(413, "Invalid request.");
    return fail(400, "Invalid request.");
  }
  const parsed = reactionSchema.safeParse(body);
  if (!parsed.success) return fail(400, "That reaction isn't available.");

  const { messageId, emoji, visitorId } = parsed.data;
  if (!rateLimit(`react-v:${visitorId}`, RATE_LIMITS.reactionsPerVisitor.max, RATE_LIMITS.reactionsPerVisitor.windowMs)) {
    return fail(429, "Slow down a little, then try again.");
  }
  // Visitor IDs are made up by the browser, so one person could mint many and inflate a count.
  // Cap how many times one IP can add the same emoji to the same message in a day
  // (high enough for a room of friends on the same Wi-Fi).
  const same = RATE_LIMITS.sameEmojiPerIpPerMessage;
  if (on && !rateLimit(`react-add:${ip}:${messageId}:${emoji}`, same.max, same.windowMs)) {
    return fail(429, "That reaction is busy right now. Try again later.");
  }
  try {
    const state = await getStore().setReaction(messageId, emoji, visitorId, on);
    if (!state) return fail(404, "That message no longer exists.");
    return NextResponse.json(state, { headers: noStore });
  } catch (err) {
    if (err instanceof NotConfiguredError) return fail(503, "Reactions aren't connected yet.");
    console.error(err);
    return fail(500, "Something went wrong. Please try again.");
  }
}

export function POST(req: Request) {
  return handle(req, true);
}

export function DELETE(req: Request) {
  return handle(req, false);
}
