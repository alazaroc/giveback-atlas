/** Profile photo rules shared by the browser (which optimizes the image) and the server (which validates it). */
export const AVATAR_SIZE = 256;
export const MAX_AVATAR_BYTES = 150 * 1024;
const WEBP_HEADER_BYTES = 12;

export function avatarKey(ownerId: string): string {
  return `avatars/${ownerId}.webp`;
}

export function avatarSrc(slug: string, version: number): string | null {
  return version > 0 ? `/api/avatar/${encodeURIComponent(slug)}?v=${version}` : null;
}

export type AvatarType = "image/webp" | "image/jpeg";

/**
 * What the stored bytes are: WebP (RIFF....WEBP) or JPEG (FF D8 FF). The browser already re-encoded the photo, as WebP
 * where it can and as JPEG where it can't (Safari and every browser on iPhone); anything else is refused.
 */
export function avatarType(bytes: Uint8Array): AvatarType | null {
  if (bytes.length < WEBP_HEADER_BYTES) return null;
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.slice(from, to));
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  return null;
}
