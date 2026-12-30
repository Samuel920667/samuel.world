"use client";

import { useEffect, useRef, useState } from "react";
import { compressImage, createThumbnail } from "@/lib/image";
import { getVisitorId } from "@/lib/visitor";
import { lockScroll, unlockScroll } from "@/lib/scroll";
import { LIMITS } from "@/lib/fieldLimits"; // not @/lib/validation: that pulls zod into the browser
import type { LatLng } from "@/lib/geo";
import type { Message } from "@/lib/types";
import styles from "./MessageSheet.module.css";

type Props = {
  at: LatLng | null; // open when set
  onClose: () => void;
  onSaved: (m: Message) => void;
  onDraft: (d: { name: string; previewUrl: string | null }) => void;
};

export function formatPlace({ lat, lng }: LatLng): string {
  const la = `${Math.abs(lat).toFixed(1)}° ${lat >= 0 ? "N" : "S"}`;
  const lo = `${Math.abs(lng).toFixed(1)}° ${lng >= 0 ? "E" : "W"}`;
  return `${la} · ${lo}`;
}

export default function MessageSheet({ at, onClose, onSaved, onDraft }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [thumb, setThumb] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [invalid, setInvalid] = useState<{ name?: boolean; message?: boolean }>({});
  const open = at !== null;

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      lockScroll();
      d.scrollTop = 0;
      return () => unlockScroll();
    }
    if (!open && d.open) d.close();
  }, [open]);

  useEffect(() => {
    onDraft({ name, previewUrl });
  }, [name, previewUrl, onDraft]);

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  function clearPhoto() {
    setPhoto(null);
    setThumb(null);
    setPreviewUrl(null);
    if (fileInput.current) fileInput.current.value = "";
  }

  function reset() {
    form.current?.reset();
    clearPhoto();
    setName("");
    setStatus("");
    setInvalid({});
  }

  async function onPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return clearPhoto();
    setPreparing(true);
    setStatus("");
    try {
      const blob = await compressImage(file);
      setThumb(await createThumbnail(blob));
      setPhoto(blob);
      setPreviewUrl(URL.createObjectURL(blob));
    } catch (err) {
      clearPhoto();
      setStatus(err instanceof Error ? err.message : "We couldn't read that picture.");
    } finally {
      setPreparing(false);
    }
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!at || busy) return;
    const fd = new FormData(e.currentTarget);
    const n = String(fd.get("name") ?? "").trim();
    const m = String(fd.get("message") ?? "").trim();
    setInvalid({ name: !n, message: !m });
    if (!n || !m) {
      setStatus(!n ? "Please add your name." : "Please write a birthday message.");
      (e.currentTarget.elements.namedItem(!n ? "name" : "message") as HTMLElement | null)?.focus();
      return;
    }

    fd.delete("photo");
    if (photo && thumb) {
      fd.set("photo", photo, "photo.jpg");
      fd.set("thumb", thumb, "thumb.jpg");
    }
    fd.set("visitor", getVisitorId());
    fd.set("lat", String(at.lat));
    fd.set("lng", String(at.lng));

    setBusy(true);
    setStatus("");
    try {
      const res = await fetch("/api/messages", { method: "POST", body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Your message couldn't be sent. Please try again.");
      if (data.message) onSaved(data.message as Message);
      reset();
      onClose();
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      className={styles.sheet}
      aria-labelledby="sheet-title"
      data-lenis-prevent
      onClose={onClose}
      onCancel={(e) => {
        if (busy) e.preventDefault();
      }}
    >
      <div className={styles.inner}>
        <div className={styles.top}>
          <p className="caps">Psalm 65:11</p>
          <button type="button" className={styles.close} onClick={onClose} aria-label="Close" disabled={busy}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M5 5l14 14M19 5L5 19" />
            </svg>
          </button>
        </div>

        <h2 id="sheet-title" className={styles.title}>
          A message for Samuel
        </h2>
        {at && <p className={`${styles.place} caps`}>Pinned at {formatPlace(at)}</p>}

        <form ref={form} onSubmit={onSubmit} noValidate className={styles.form}>
          <label className={styles.field}>
            <span className="caps">Your name</span>
            <input
              name="name"
              type="text"
              maxLength={LIMITS.name}
              autoComplete="name"
              required
              aria-invalid={invalid.name || undefined}
              onChange={(e) => {
                setName(e.target.value);
                setInvalid((v) => ({ ...v, name: false }));
              }}
            />
          </label>

          <label className={styles.field}>
            <span className="caps">Your birthday message</span>
            <textarea
              name="message"
              rows={4}
              maxLength={LIMITS.message}
              required
              aria-invalid={invalid.message || undefined}
              onChange={() => setInvalid((v) => ({ ...v, message: false }))}
            />
          </label>

          <label className={styles.field}>
            <span className="caps">In one sentence, what&rsquo;s most memorable about Samuel?</span>
            <input name="memorable" type="text" maxLength={LIMITS.memorable} />
          </label>

          <div className={styles.field}>
            <span className="caps">
              A picture <em>(optional)</em>
            </span>
            <label className={styles.drop}>
              <input ref={fileInput} type="file" name="photo" accept="image/*" onChange={onPhoto} />
              {previewUrl ? (
                <img src={previewUrl} alt="Your chosen picture" />
              ) : (
                <span className={styles.dropText}>{preparing ? "Preparing your picture…" : "Choose a picture"}</span>
              )}
            </label>
            {previewUrl && (
              <button type="button" className={`${styles.textBtn} caps`} onClick={clearPhoto}>
                Remove picture
              </button>
            )}
          </div>

          {/* Spam trap: hidden from people, bots fill it in. */}
          <input className={styles.hp} type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />

          <div className="btn-row">
            <button className="btn" type="submit" disabled={busy || preparing}>
              {busy ? "Sending…" : "Send my message"}
            </button>
            <button className="btn ghost" type="button" onClick={onClose} disabled={busy}>
              Cancel
            </button>
          </div>
          <p className={styles.status} role="status" aria-live="polite">
            {status}
          </p>
        </form>
      </div>
    </dialog>
  );
}
