import { NextResponse } from "next/server";
import { getStore, NotConfiguredError, type PhotoSet } from "@/lib/server/store";
import { RATE_LIMITS } from "@/lib/limits";
import { clientIp, rateLimit } from "@/lib/rateLimit";
import { BodyTooLargeError, formDataLimited } from "@/lib/body";
import {
  MAX_PHOTO_BYTES,
  MAX_THUMB_BYTES,
  firstIssue,
  formNumber,
  formString,
  messageSchema,
  sniffImageType,
} from "@/lib/validation";

export const dynamic = "force-dynamic";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const noStore = { "Cache-Control": "no-store" };

function fail(status: number, error: string) {
  return NextResponse.json({ error }, { status, headers: noStore });
}

function serverError(err: unknown) {
  if (err instanceof NotConfiguredError) return fail(503, "Messages aren't connected yet. Please check back soon.");
  console.error(err);
  return fail(500, "Something went wrong. Please try again.");
}

export async function GET(req: Request) {
  const visitor = new URL(req.url).searchParams.get("visitor");
  try {
    const messages = await getStore().listMessages(visitor && UUID_RE.test(visitor) ? visitor : null);
    return NextResponse.json({ messages }, { headers: noStore });
  } catch (err) {
    return serverError(err);
  }
}

export async function POST(req: Request) {
  const ip = clientIp(req);
  if (!rateLimit(`msg:${ip}`, RATE_LIMITS.messagesPerIp.max, RATE_LIMITS.messagesPerIp.windowMs)) {
    return fail(429, "Lots of messages from your network right now. Please wait a few minutes and try again.");
  }

  if (!(req.headers.get("content-type") ?? "").startsWith("multipart/form-data")) {
    return fail(415, "Invalid request.");
  }
  let fd: FormData;
  try {
    // photo (2 MB) + avatar copy + text fields + multipart overhead
    fd = await formDataLimited(req, MAX_PHOTO_BYTES + MAX_THUMB_BYTES + 64 * 1024);
  } catch (err) {
    if (err instanceof BodyTooLargeError) return fail(413, "That picture is too large. Please choose a smaller one.");
    return fail(400, "Invalid request.");
  }

  // Honeypot: people never fill this field. Pretend it worked and store nothing.
  if (formString(fd, "website")) return NextResponse.json({ message: null }, { status: 200, headers: noStore });

  // Per-browser limit (tighter than the per-IP one, so guests sharing Wi-Fi don't block each other).
  const visitor = formString(fd, "visitor");
  if (UUID_RE.test(visitor) && !rateLimit(`msg-v:${visitor}`, RATE_LIMITS.messagesPerVisitor.max, RATE_LIMITS.messagesPerVisitor.windowMs)) {
    return fail(429, "You've sent a few messages already. Please wait a little and try again.");
  }

  const parsed = messageSchema.safeParse({
    name: formString(fd, "name"),
    message: formString(fd, "message"),
    memorable: formString(fd, "memorable"),
    lat: formNumber(fd, "lat"),
    lng: formNumber(fd, "lng"),
  });
  if (!parsed.success) return fail(400, firstIssue(parsed.error));

  let photo: PhotoSet | null = null;
  const file = fd.get("photo");
  if (file && typeof file !== "string" && file.size > 0) {
    if (file.size > MAX_PHOTO_BYTES) return fail(413, "That picture is too large. Please choose a smaller one.");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const type = sniffImageType(bytes);
    if (!type) return fail(415, "Please attach a JPG, PNG or WebP picture.");

    // The small avatar copy is required with every photo, so the Earth never loads full photos.
    const thumbFile = fd.get("thumb");
    if (!thumbFile || typeof thumbFile === "string" || thumbFile.size === 0) {
      return fail(400, "Please choose the picture again.");
    }
    if (thumbFile.size > MAX_THUMB_BYTES) return fail(413, "Please choose the picture again.");
    const thumbBytes = new Uint8Array(await thumbFile.arrayBuffer());
    if (sniffImageType(thumbBytes) !== "image/jpeg") return fail(415, "Please choose the picture again.");

    photo = { full: { bytes, type }, thumb: { bytes: thumbBytes, type: "image/jpeg" } };
  }

  try {
    const message = await getStore().createMessage(parsed.data, photo);
    return NextResponse.json({ message }, { status: 201, headers: noStore });
  } catch (err) {
    return serverError(err);
  }
}