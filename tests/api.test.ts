// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { MemoryStore, setStoreForTests } from "@/lib/server/store";
import { resetRateLimits } from "@/lib/rateLimit";
import { RATE_LIMITS } from "@/lib/limits";
import { GET as getMessages, POST as postMessage } from "@/app/api/messages/route";
import { POST as addReaction, DELETE as removeReaction } from "@/app/api/reactions/route";

const VISITOR = "8f14e45f-ceea-467a-9f3b-1c2d3e4f5a6b";
const OTHER = "1b2c3d4e-5f60-4718-8a9b-0c1d2e3f4a5b";

function form(fields: Record<string, string | Blob>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return new Request("http://test/api/messages", { method: "POST", body: fd, headers: { "x-forwarded-for": "1.1.1.1" } });
}

const valid = { name: "Ada", message: "Happy birthday Samuel!", memorable: "His laugh.", lat: "6.5", lng: "3.4" };

function reaction(method: "POST" | "DELETE", body: unknown) {
  return new Request("http://test/api/reactions", {
    method,
    body: JSON.stringify(body),
    headers: { "content-type": "application/json", "x-forwarded-for": "2.2.2.2" },
  });
}

beforeEach(() => {
  setStoreForTests(new MemoryStore());
  resetRateLimits();
});

describe("POST /api/messages", () => {
  it("accepts a valid message and returns it", async () => {
    const res = await postMessage(form(valid));
    expect(res.status).toBe(201);
    const { message } = await res.json();
    expect(message).toMatchObject({ name: "Ada", lat: 6.5, lng: 3.4, memorable: "His laugh.", reactions: {} });

    const list = await (await getMessages(new Request("http://test/api/messages"))).json();
    expect(list.messages).toHaveLength(1);
  });

  it.each([
    ["empty name", { ...valid, name: " " }],
    ["empty message", { ...valid, message: "" }],
    ["long name", { ...valid, name: "x".repeat(61) }],
    ["long message", { ...valid, message: "x".repeat(1001) }],
    ["bad latitude", { ...valid, lat: "100" }],
    ["missing longitude", { ...valid, lng: "" }],
  ])("rejects %s", async (_, fields) => {
    const res = await postMessage(form(fields));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBeTruthy();
  });

  it("rejects a non-image upload even if it claims to be a JPEG", async () => {
    const fake = new Blob(["<html>not a photo</html>"], { type: "image/jpeg" });
    const res = await postMessage(form({ ...valid, photo: fake }));
    expect(res.status).toBe(415);
  });

  it("rejects an oversize upload", async () => {
    const big = new Blob([new Uint8Array(2 * 1024 * 1024 + 1)], { type: "image/jpeg" });
    const res = await postMessage(form({ ...valid, photo: big }));
    expect(res.status).toBe(413);
  });

  const jpeg = () => new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10])], { type: "image/jpeg" });
  const png = () => new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], { type: "image/png" });

  it("accepts a real JPEG with its avatar copy, and returns both URLs", async () => {
    const res = await postMessage(form({ ...valid, photo: jpeg(), thumb: jpeg() }));
    expect(res.status).toBe(201);
    const { message } = await res.json();
    expect(message.imageUrl).toMatch(/^data:image\/jpeg;base64,/);
    expect(message.thumbUrl).toMatch(/^data:image\/jpeg;base64,/);
  });

  it("requires the avatar copy with a photo, so the Earth never loads full photos", async () => {
    expect((await postMessage(form({ ...valid, photo: jpeg() }))).status).toBe(400);
  });

  it("only accepts a JPEG avatar copy under 64 KB", async () => {
    expect((await postMessage(form({ ...valid, photo: jpeg(), thumb: png() }))).status).toBe(415);
    const big = new Blob([new Uint8Array(64 * 1024 + 1)], { type: "image/jpeg" });
    expect((await postMessage(form({ ...valid, photo: jpeg(), thumb: big }))).status).toBe(413);
  });

  it("a message without a photo has no avatar picture", async () => {
    const { message } = await (await postMessage(form(valid))).json();
    expect(message.thumbUrl).toBeNull();
  });

  it("silently drops honeypot submissions", async () => {
    const res = await postMessage(form({ ...valid, website: "http://spam" }));
    expect(res.status).toBe(200);
    expect((await res.json()).message).toBeNull();
    const list = await (await getMessages(new Request("http://test/api/messages"))).json();
    expect(list.messages).toHaveLength(0);
  });

  it("limits one browser to a few messages at a time", async () => {
    const visitor = crypto.randomUUID();
    const max = RATE_LIMITS.messagesPerVisitor.max;
    for (let i = 0; i < max; i++) expect((await postMessage(form({ ...valid, visitor }))).status).toBe(201);
    expect((await postMessage(form({ ...valid, visitor }))).status).toBe(429);
  });

  it("lets a whole party on the same Wi-Fi (same IP) post", async () => {
    for (let guest = 0; guest < 12; guest++) {
      expect((await postMessage(form({ ...valid, visitor: crypto.randomUUID() }))).status).toBe(201);
    }
  });

  it("still caps a single IP overall", async () => {
    const max = RATE_LIMITS.messagesPerIp.max;
    for (let i = 0; i < max; i++) expect((await postMessage(form({ ...valid, visitor: crypto.randomUUID() }))).status).toBe(201);
    expect((await postMessage(form({ ...valid, visitor: crypto.randomUUID() }))).status).toBe(429);
  });
});

describe("/api/reactions", () => {
  async function newMessageId() {
    const res = await postMessage(form(valid));
    return (await res.json()).message.id as string;
  }

  it("rejects unknown emoji", async () => {
    const id = await newMessageId();
    const res = await addReaction(reaction("POST", { messageId: id, emoji: "👍", visitorId: VISITOR }));
    expect(res.status).toBe(400);
  });

  it("doesn't double-count the same visitor", async () => {
    const id = await newMessageId();
    await addReaction(reaction("POST", { messageId: id, emoji: "❤️", visitorId: VISITOR }));
    const res = await addReaction(reaction("POST", { messageId: id, emoji: "❤️", visitorId: VISITOR }));
    expect(await res.json()).toEqual({ counts: { "❤️": 1 }, mine: ["❤️"] });
  });

  it("counts different visitors and removes only your own", async () => {
    const id = await newMessageId();
    await addReaction(reaction("POST", { messageId: id, emoji: "🎉", visitorId: VISITOR }));
    await addReaction(reaction("POST", { messageId: id, emoji: "🎉", visitorId: OTHER }));
    const res = await removeReaction(reaction("DELETE", { messageId: id, emoji: "🎉", visitorId: VISITOR }));
    expect(await res.json()).toEqual({ counts: { "🎉": 1 }, mine: [] });

    const list = await (await getMessages(new Request(`http://test/api/messages?visitor=${OTHER}`))).json();
    expect(list.messages[0]).toMatchObject({ reactions: { "🎉": 1 }, mine: ["🎉"] });
  });

  it("keeps one reaction per person: switching emoji replaces it", async () => {
    const id = await newMessageId();
    await addReaction(reaction("POST", { messageId: id, emoji: "❤️", visitorId: VISITOR }));
    await addReaction(reaction("POST", { messageId: id, emoji: "🔥", visitorId: VISITOR }));
    const res = await addReaction(reaction("POST", { messageId: id, emoji: "😂", visitorId: VISITOR }));
    expect(await res.json()).toEqual({ counts: { "😂": 1 }, mine: ["😂"] });

    // someone else's reaction is untouched
    await addReaction(reaction("POST", { messageId: id, emoji: "❤️", visitorId: OTHER }));
    const list = await (await getMessages(new Request(`http://test/api/messages?visitor=${VISITOR}`))).json();
    expect(list.messages[0]).toMatchObject({ reactions: { "😂": 1, "❤️": 1 }, mine: ["😂"] });
  });

  it("returns 404 for a missing message", async () => {
    const res = await addReaction(
      reaction("POST", { messageId: "00000000-0000-4000-8000-000000000000", emoji: "❤️", visitorId: VISITOR })
    );
    expect(res.status).toBe(404);
  });
});
