/** Only allow image URLs we produce ourselves: https (Supabase Storage), data:image (local dev), blob: (previews). */
export function safeImageUrl(url: string | null | undefined): string | null {
  if (typeof url !== "string") return null;
  if (url.startsWith("https://") || url.startsWith("blob:")) return url;
  if (/^data:image\/(jpeg|png|webp);base64,/.test(url)) return url;
  return null;
}
