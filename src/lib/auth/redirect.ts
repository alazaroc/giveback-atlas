/** A same-origin path from `?next=`, or the fallback. Rejects absolute and protocol-relative URLs. */
export function safeNext(next: string | null | undefined, fallback: string): string {
  return next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : fallback;
}
