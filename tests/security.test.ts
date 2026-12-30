// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import { MemoryStore, setStoreForTests } from "@/lib/server/store";
import { clientIp, resetRateLimits } from "@/lib/rateLimit";
import { readBodyLimited, BodyTooLargeError } from "@/lib/body";
import { safeImageUrl } from "@/lib/url";
import { RATE_LIMITS } from "@/lib/limits";
import { POST as postMessage } from "@/app/api/messages/route";
import { POST as addReaction } from "@/app/api/reactions/route";

beforeEach(() => {
  setStoreForTests(new MemoryStore());
  resetRateLimits();
});

describe("request size limits", () => {
  it("rejects a body whose declared size is too big, without reading it", async () => {
    const req = new Request("http://t/", { method: "POST", body: "x", headers: { "content-length": "999999999" } });
    await expect(readBodyLimited(req, 1000)).rejects.toBeInstanceOf(BodyTooLargeError);
  });

  it("stops reading a streamed body once it passes the limit", async () => {
    const req = new Request("http://t/", { method: "POST", body: new Uint8Array(5000) });
    req.headers.delete("content-length");
    await expect(readBodyLimited(req, 1000)).rejects.toBeInstanceOf(BodyTooLargeError);
  });

  it("refuses a 5 MB message upload with 413", async () => {
    const fd = new FormData();
    fd.set("name", "A");
    fd.set("message", "Hi");
    fd.set("lat", "0");
    fd.set("lng", "0");
    fd.set("photo", new Blob([new Uint8Array(5 * 1024 * 1024)], { type: "image/jpeg" }));
    const res = await postMessage(new Request("http://t/api/messages", { method: "POST", body: fd }));
    expect(res.status).toBe(413);
  });

  it("refuses messages that aren't multipart forms", async () => {
    const res = await postMessage(
      new Request("http://t/api/messages", { method: "POST", body: "{}", headers: { "content-type": "application/json" } })
    );
    expect(res.status).toBe(415);
  });

  it("refuses an oversized reaction body", async () => {
    const res = await addReaction(
      new Request("http://t/api/reactions", { method: "POST", body: "x".repeat(10_000), headers: { "content-type": "application/json" } })
    );
    expect(res.status).toBe(413);
  });
});

describe("client IP", () => {
  it("prefers headers set by Vercel over a spoofable x-forwarded-for", () => {
    const req = new Request("http://t/", {
      headers: { "x-forwarded-for": "6.6.6.6", "x-vercel-forwarded-for": "1.2.3.4" },
    });
    expect(clientIp(req)).toBe("1.2.3.4");
  });

  it("falls back to x-forwarded-for, then 'local'", () => {
    expect(clientIp(new Request("http://t/", { headers: { "x-forwarded-for": "9.9.9.9, 10.0.0.1" } }))).toBe("9.9.9.9");
    expect(clientIp(new Request("http://t/"))).toBe("local");
  });
});

describe("reaction inflation", () => {
  it("one IP can't pile up the same emoji forever with made-up visitor IDs", async () => {
    const cap = RATE_LIMITS.sameEmojiPerIpPerMessage.max;
    const fd = new FormData();
    fd.set("name", "Ada");
    fd.set("message", "Happy birthday");
    fd.set("lat", "1");
    fd.set("lng", "2");
    const created = await postMessage(new Request("http://t/api/messages", { method: "POST", body: fd }));
    const { message } = await created.json();

    const statuses: number[] = [];
    for (let i = 0; i < cap + 3; i++) {
      const res = await addReaction(
        new Request("http://t/api/reactions", {
          method: "POST",
          headers: { "content-type": "application/json", "x-real-ip": "5.5.5.5" },
          body: JSON.stringify({ messageId: message.id, emoji: "❤️", visitorId: crypto.randomUUID() }),
        })
      );
      statuses.push(res.status);
    }
    expect(statuses.filter((s) => s === 200)).toHaveLength(cap); // a room of friends can all react
    expect(statuses.slice(cap)).toEqual([429, 429, 429]);
  });
});

describe("image URLs", () => {
  it("allows only our own kinds of image URL", () => {
    expect(safeImageUrl("https://abc.supabase.co/storage/v1/object/public/photos/x.jpg")).toBeTruthy();
    expect(safeImageUrl("data:image/jpeg;base64,AAAA")).toBeTruthy();
    expect(safeImageUrl("blob:http://localhost/123")).toBeTruthy();
    expect(safeImageUrl("javascript:alert(1)")).toBeNull();
    expect(safeImageUrl("data:text/html;base64,PHNjcmlwdD4=")).toBeNull();
    expect(safeImageUrl("http://insecure.example/x.jpg")).toBeNull();
    expect(safeImageUrl(null)).toBeNull();
  });
});
