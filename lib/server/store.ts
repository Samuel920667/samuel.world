import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Message } from "@/lib/types";
import type { MessageInput } from "@/lib/validation";
import { REACTIONS, isReaction, type Reaction, type ReactionCounts, type ReactionState } from "@/lib/reactions";

export type Photo = { bytes: Uint8Array; type: "image/jpeg" | "image/png" | "image/webp" };
/** A photo plus its small avatar copy (always JPEG). */
export type PhotoSet = { full: Photo; thumb: Photo };

export interface Store {
  listMessages(visitorId: string | null): Promise<Message[]>;
  createMessage(input: MessageInput, photo: PhotoSet | null): Promise<Message>;
  /** Returns null when the message doesn't exist. */
  setReaction(messageId: string, emoji: Reaction, visitorId: string, on: boolean): Promise<ReactionState | null>;
}

export class NotConfiguredError extends Error {
  constructor() {
    super("Supabase is not connected yet.");
  }
}

const BUCKET = "photos";
const EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;

/** The avatar copy sits next to the full photo: "<id>.jpg" -> "<id>-thumb.jpg". */
export function thumbPathFor(imagePath: string): string {
  return imagePath.replace(/\.[a-z0-9]+$/i, "") + "-thumb.jpg";
}

/* ---------------- Supabase ---------------- */

type Row = {
  id: string;
  name: string;
  message: string;
  memorable: string | null;
  image_path: string | null;
  lat: number;
  lng: number;
  created_at: string;
};

class SupabaseStore implements Store {
  constructor(private db: SupabaseClient) {}

  private photoUrl(path: string | null) {
    return path ? this.db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl : null;
  }

  private toMessage(row: Row, state?: ReactionState): Message {
    return {
      id: row.id,
      name: row.name,
      message: row.message,
      memorable: row.memorable,
      imageUrl: this.photoUrl(row.image_path),
      thumbUrl: row.image_path ? this.photoUrl(thumbPathFor(row.image_path)) : null,
      lat: row.lat,
      lng: row.lng,
      createdAt: row.created_at,
      reactions: state?.counts ?? {},
      mine: state?.mine ?? [],
    };
  }

  private async reactionStates(ids: string[], visitorId: string | null): Promise<Map<string, ReactionState>> {
    const map = new Map<string, ReactionState>();
    if (!ids.length) return map;
    for (const id of ids) map.set(id, { counts: {}, mine: [] });

    const { data: counts, error } = await this.db
      .from("reaction_counts")
      .select("message_id, emoji, count")
      .in("message_id", ids);
    if (error) throw error;
    for (const c of counts ?? []) {
      if (isReaction(c.emoji)) map.get(c.message_id)!.counts[c.emoji] = Number(c.count);
    }

    if (visitorId) {
      const { data: mine, error: e2 } = await this.db
        .from("reactions")
        .select("message_id, emoji")
        .eq("visitor_id", visitorId)
        .in("message_id", ids);
      if (e2) throw e2;
      for (const r of mine ?? []) if (isReaction(r.emoji)) map.get(r.message_id)!.mine.push(r.emoji);
    }
    return map;
  }

  async listMessages(visitorId: string | null) {
    const { data, error } = await this.db
      .from("messages")
      .select("id, name, message, memorable, image_path, lat, lng, created_at")
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) throw error;
    const rows = (data ?? []) as Row[];
    const states = await this.reactionStates(rows.map((r) => r.id), visitorId);
    return rows.map((r) => this.toMessage(r, states.get(r.id)));
  }

  async createMessage(input: MessageInput, photo: PhotoSet | null) {
    const id = crypto.randomUUID();
    let image_path: string | null = null;
    const uploaded: string[] = [];
    if (photo) {
      image_path = `${id}.${EXT[photo.full.type]}`;
      const files: [string, Photo][] = [
        [image_path, photo.full],
        [thumbPathFor(image_path), photo.thumb],
      ];
      for (const [path, p] of files) {
        const { error } = await this.db.storage
          .from(BUCKET)
          .upload(path, p.bytes, { contentType: p.type, upsert: false, cacheControl: "31536000" });
        if (error) {
          if (uploaded.length) await this.db.storage.from(BUCKET).remove(uploaded);
          throw error;
        }
        uploaded.push(path);
      }
    }
    const { data, error } = await this.db
      .from("messages")
      .insert({ id, ...input, image_path })
      .select("id, name, message, memorable, image_path, lat, lng, created_at")
      .single();
    if (error) {
      if (uploaded.length) await this.db.storage.from(BUCKET).remove(uploaded);
      throw error;
    }
    return this.toMessage(data as Row);
  }

  async setReaction(messageId: string, emoji: Reaction, visitorId: string, on: boolean) {
    if (on) {
      // One reaction per person per message: picking a new emoji replaces the old one.
      // (The database also enforces this with a unique index; see supabase/setup.sql.)
      for (let attempt = 0; attempt < 2; attempt++) {
        const { error: clearError } = await this.db
          .from("reactions")
          .delete()
          .eq("message_id", messageId)
          .eq("visitor_id", visitorId)
          .neq("emoji", emoji);
        if (clearError) throw clearError;

        const { error } = await this.db
          .from("reactions")
          .upsert({ message_id: messageId, emoji, visitor_id: visitorId }, {
            onConflict: "message_id,emoji,visitor_id",
            ignoreDuplicates: true,
          });
        if (!error) break;
        if (error.code === "23503") return null; // message doesn't exist
        // 23505: two quick taps raced and another emoji slipped in first; clear it and try once more.
        if (error.code !== "23505" || attempt === 1) throw error;
      }
    } else {
      const { error } = await this.db
        .from("reactions")
        .delete()
        .match({ message_id: messageId, emoji, visitor_id: visitorId });
      if (error) throw error;
      const { count } = await this.db.from("messages").select("id", { count: "exact", head: true }).eq("id", messageId);
      if (!count) return null;
    }
    const states = await this.reactionStates([messageId], visitorId);
    return states.get(messageId) ?? { counts: {}, mine: [] };
  }
}

/* ---------------- In-memory (local development without Supabase) ---------------- */

type MemoryMessage = Omit<Message, "reactions" | "mine">;

export class MemoryStore implements Store {
  private messages: MemoryMessage[] = [];
  private reactions = new Map<string, Map<Reaction, Set<string>>>();

  private state(id: string, visitorId: string | null): ReactionState {
    const byEmoji = this.reactions.get(id);
    const counts: ReactionCounts = {};
    const mine: Reaction[] = [];
    if (byEmoji) {
      for (const e of REACTIONS) {
        const set = byEmoji.get(e);
        if (set?.size) counts[e] = set.size;
        if (visitorId && set?.has(visitorId)) mine.push(e);
      }
    }
    return { counts, mine };
  }

  async listMessages(visitorId: string | null) {
    return this.messages.map((m) => {
      const s = this.state(m.id, visitorId);
      return { ...m, reactions: s.counts, mine: s.mine };
    });
  }

  async createMessage(input: MessageInput, photo: PhotoSet | null) {
    const dataUrl = (p: Photo) => `data:${p.type};base64,${Buffer.from(p.bytes).toString("base64")}`;
    const m: MemoryMessage = {
      id: crypto.randomUUID(),
      ...input,
      imageUrl: photo ? dataUrl(photo.full) : null,
      thumbUrl: photo ? dataUrl(photo.thumb) : null,
      createdAt: new Date().toISOString(),
    };
    this.messages.unshift(m);
    return { ...m, reactions: {}, mine: [] };
  }

  async setReaction(messageId: string, emoji: Reaction, visitorId: string, on: boolean) {
    if (!this.messages.some((m) => m.id === messageId)) return null;
    let byEmoji = this.reactions.get(messageId);
    if (!byEmoji) this.reactions.set(messageId, (byEmoji = new Map()));
    let set = byEmoji.get(emoji);
    if (!set) byEmoji.set(emoji, (set = new Set()));
    if (on) {
      // one reaction per person per message: drop any other emoji first
      for (const [e, others] of byEmoji) if (e !== emoji) others.delete(visitorId);
      set.add(visitorId);
    } else {
      set.delete(visitorId);
    }
    return this.state(messageId, visitorId);
  }
}

/* ---------------- Selection ---------------- */

const globalForStore = globalThis as unknown as { __samuelStore?: Store };

export function getStore(): Store {
  if (globalForStore.__samuelStore) return globalForStore.__samuelStore;
  const url = process.env.SUPABASE_URL;
  // New Supabase secret key (sb_secret_...). The legacy service_role key still works as a fallback.
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (key && /^sb_publishable_/.test(key)) {
    // A publishable key has no privileges here and would make every save fail with a confusing error.
    throw new Error("SUPABASE_SECRET_KEY is set to a publishable key. Use the sb_secret_... key.");
  }
  if (url && key) {
    const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    return (globalForStore.__samuelStore = new SupabaseStore(db));
  }
  if (process.env.NODE_ENV !== "production") {
    console.warn("[samuels-world] SUPABASE_URL / SUPABASE_SECRET_KEY not set: using a temporary in-memory store.");
    return (globalForStore.__samuelStore = new MemoryStore());
  }
  throw new NotConfiguredError();
}

/** Test hook. */
export function setStoreForTests(store: Store | undefined) {
  globalForStore.__samuelStore = store;
}
