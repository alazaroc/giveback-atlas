const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  hellip: "…",
  mdash: "—",
  ndash: "–",
  rsquo: "’",
  lsquo: "‘",
  rdquo: "”",
  ldquo: "“",
  bull: "•",
  middot: "·",
  laquo: "«",
  raquo: "»",
  copy: "©",
};

function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
    if (entity[0] === "#") {
      const code = entity[1].toLowerCase() === "x" ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : "";
    }
    return NAMED_ENTITIES[entity.toLowerCase()] ?? match;
  });
}

function stripTags(html: string): string {
  return html.replace(/<(script|style|noscript|template)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]*>/g, " ");
}

/**
 * Turns untrusted HTML or text into short plain text: drops scripts, styles and tags,
 * decodes entities, removes control characters and collapses whitespace.
 */
export function toPlainText(input: unknown, maxLength: number): string {
  if (typeof input !== "string") return "";
  // Feeds often carry HTML that is itself entity-encoded (even twice, e.g. "&amp;apos;"):
  // strip, decode, strip again, then decode what is left. The result is plain text, never HTML.
  const text = decodeEntities(stripTags(decodeEntities(stripTags(input.slice(0, 200_000)))))
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b-\u200f\u202a-\u202e]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return truncate(stripReadMore(text), maxLength);
}

/** Feeds often end an excerpt with a "Read more…" or "Continue reading" teaser. It is a dead end here, so it goes. */
const READ_MORE_TAIL =
  /\s*(?:[.…]+\s*)?(?:\[?\s*(?:read|continue reading|keep reading|view|see) (?:more|the full (?:post|article)|on [\w .]+)\b[^\n]*|(?:leer más|seguir leyendo)\b[^\n]*)$/i;

const WORDPRESS_TAIL = /\s*The post .{3,200} appeared first on .{1,100}$/i;

export function stripReadMore(text: string): string {
  const stripped = text.replace(WORDPRESS_TAIL, "").replace(READ_MORE_TAIL, "").trimEnd();
  return stripped.length >= 20 || stripped === text ? stripped : text;
}

export function truncate(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  const cut = text.slice(0, maxLength - 1);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > maxLength * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

/** Returns YYYY-MM-DD for a parseable date string, or null. */
export function toIsoDate(input: unknown): string | null {
  if (typeof input !== "string" || !input) return null;
  const time = Date.parse(input);
  if (Number.isNaN(time)) return null;
  const year = new Date(time).getUTCFullYear();
  if (year < 1990 || year > 2100) return null;
  return new Date(time).toISOString().slice(0, 10);
}
