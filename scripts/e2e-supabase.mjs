// End-to-end check through the running site (http://localhost:3000) against the real Supabase.
// Creates one test message with a tiny photo, reacts, un-reacts, then deletes everything it made.
// Run: node scripts/e2e-supabase.mjs
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const env = Object.fromEntries(
  readFileSync(".env.local", "utf8")
    .split(/\r?\n/)
    .filter((l) => /^\s*[A-Z_]+\s*=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim().replace(/^["']|["']$/g, "")])
);
const db = createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY ?? env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

// 1x1 white JPEG
const JPEG = Buffer.from(
  "/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////2wBDAf//////////////////////////////////////////////////////////////////////////////////////wAARCAABAAEDASIAAhEBAxEB/8QAFAABAAAAAAAAAAAAAAAAAAAAA//EABQQAQAAAAAAAAAAAAAAAAAAAAD/xAAUAQEAAAAAAAAAAAAAAAAAAAAA/8QAFBEBAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AH//Z",
  "base64"
);
const visitor = crypto.randomUUID();
let ok = true;
const report = (pass, label, detail = "") => {
  if (!pass) ok = false;
  console.log(`${pass ? "OK  " : "FAIL"}  ${label}${detail ? `  (${detail})` : ""}`);
};

let id = null;
let imagePath = null;
try {
  const fd = new FormData();
  fd.set("name", "Connection test");
  fd.set("message", "Testing the Supabase connection. This will be deleted.");
  fd.set("memorable", "Nothing, just a test");
  fd.set("lat", "6.5");
  fd.set("lng", "3.4");
  fd.set("photo", new Blob([JPEG], { type: "image/jpeg" }), "t.jpg");
  fd.set("thumb", new Blob([JPEG], { type: "image/jpeg" }), "thumb.jpg");
  fd.set("visitor", visitor);
  let r = await fetch(`${BASE}/api/messages`, { method: "POST", body: fd });
  const created = await r.json();
  id = created.message?.id ?? null;
  report(r.status === 201 && !!id, "save message with photo", `HTTP ${r.status}`);
  const img = created.message?.imageUrl ?? "";
  report(img.includes(".supabase.co/storage/"), "photo stored in Supabase Storage");
  imagePath = img.split("/photos/")[1] ?? null;
  if (img) {
    const p = await fetch(img);
    report(p.ok && (p.headers.get("content-type") ?? "").startsWith("image/"), "photo loads by its public URL", `HTTP ${p.status}`);
  }

  r = await fetch(`${BASE}/api/reactions`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ messageId: id, emoji: "🎉", visitorId: visitor }),
  });
  const added = await r.json();
  report(r.ok && added.counts?.["🎉"] === 1 && added.mine?.includes("🎉"), "add reaction", JSON.stringify(added));

  // switching emoji must replace the old one (one reaction per person)
  r = await fetch(`${BASE}/api/reactions`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ messageId: id, emoji: "❤️", visitorId: visitor }),
  });
  const switched = await r.json();
  report(r.ok && switched.counts?.["❤️"] === 1 && !switched.counts?.["🎉"] && switched.mine?.length === 1, "switch emoji replaces the old one", JSON.stringify(switched));
  r = await fetch(`${BASE}/api/reactions`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ messageId: id, emoji: "🎉", visitorId: visitor }),
  });
  await r.json();

  r = await fetch(`${BASE}/api/messages?visitor=${visitor}`);
  const list = (await r.json()).messages ?? [];
  const mine = list.find((m) => m.id === id);
  report(!!mine && mine.reactions?.["🎉"] === 1 && mine.mine?.includes("🎉"), "message list shows it with the reaction");

  r = await fetch(`${BASE}/api/reactions`, {
    method: "DELETE",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ messageId: id, emoji: "🎉", visitorId: visitor }),
  });
  const removed = await r.json();
  report(r.ok && !removed.counts?.["🎉"] && !removed.mine?.length, "remove reaction", JSON.stringify(removed));
} catch (err) {
  report(false, "unexpected error", err.message);
} finally {
  if (id) {
    const { error } = await db.from("messages").delete().eq("id", id);
    report(!error, "cleanup: test message deleted", error?.message);
  }
  if (imagePath) {
    const thumbPath = imagePath.replace(/\.[a-z0-9]+$/i, "") + "-thumb.jpg";
    const { error } = await db.storage.from("photos").remove([imagePath, thumbPath]);
    report(!error, "cleanup: test photo and avatar copy deleted", error?.message);
  }
}
process.exit(ok ? 0 : 1);
