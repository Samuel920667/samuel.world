import type { ReactionCounts, Reaction } from "./reactions";

export type Message = {
  id: string;
  name: string;
  message: string;
  memorable: string | null;
  /** Full photo (up to ~1 MB), only loaded in the chat window. */
  imageUrl: string | null;
  /** ~10 KB square copy used for avatars on the Earth. */
  thumbUrl: string | null;
  lat: number;
  lng: number;
  createdAt: string;
  reactions: ReactionCounts;
  mine: Reaction[];
};
