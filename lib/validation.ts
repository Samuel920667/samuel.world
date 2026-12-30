import { z } from "zod";
import { REACTIONS } from "./reactions";

export const LIMITS = { name: 60, message: 1000, memorable: 200 } as const;
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024; // server limit; the browser compresses to ~1 MB first
export const MAX_THUMB_BYTES = 64 * 1024; // the avatar copy is ~10 KB
export const ALLOWED_PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

// Strip control characters (keep newlines and tabs) before checking lengths.
const clean = (s: string) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
const stripQuotes = (s: string) => s.replace(/^["“”']+|["“”']+$/g, "").trim();

export const messageSchema = z.object({
  name: z
    .string()
    .transform(clean)
    .pipe(z.string().min(1, "Please add your name.").max(LIMITS.name, `Your name can be up to ${LIMITS.name} characters.`)),
  message: z
    .string()
    .transform(clean)
    .pipe(
      z
        .string()
        .min(1, "Please write a birthday message.")
        .max(LIMITS.message, `Your message can be up to ${LIMITS.message} characters.`)
    ),
  memorable: z
    .string()
    .optional()
    .transform((v) => stripQuotes(clean(v ?? "")))
    .pipe(z.string().max(LIMITS.memorable, `Keep it to one sentence (up to ${LIMITS.memorable} characters).`))
    .transform((v) => (v ? v : null)),
  lat: z.number({ error: "Please pick a place on the world." }).min(-90).max(90),
  lng: z.number({ error: "Please pick a place on the world." }).min(-180).max(180),
});

export type MessageInput = z.infer<typeof messageSchema>;

export const reactionSchema = z.object({
  messageId: z.uuid(),
  emoji: z.enum(REACTIONS),
  visitorId: z.uuid(),
});

/** Read a FormData field as a string ("" when missing or a file). */
export function formString(fd: FormData, key: string): string {
  const v = fd.get(key);
  return typeof v === "string" ? v : "";
}

/** Read a FormData field as a number (NaN when missing/blank, which the schema rejects). */
export function formNumber(fd: FormData, key: string): number {
  const v = formString(fd, key).trim();
  return v === "" ? NaN : Number(v);
}

export function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Please check the form.";
}

/** Check the first bytes so a renamed non-image can't pass as a photo. */
export function sniffImageType(bytes: Uint8Array): (typeof ALLOWED_PHOTO_TYPES)[number] | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  )
    return "image/png";
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  )
    return "image/webp";
  return null;
}
