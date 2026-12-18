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

/** True when the bytes start like a WebP file (RIFF....WEBP). The browser already re-encoded it; this rejects anything else. */
export function isWebp(bytes: Uint8Array): boolean {
  if (bytes.length < WEBP_HEADER_BYTES) return false;
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.slice(from, to));
  return ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP";
}
