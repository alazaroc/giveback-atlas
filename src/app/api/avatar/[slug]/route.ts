import { avatarType } from "@/lib/avatar/avatar";
import { getAvatar, isAvatarStorageConfigured } from "@/lib/backend/avatarStorage";
import { anonClient, currentUser, userClient } from "@/lib/backend/server";

const PUBLIC_CACHE = "public, max-age=31536000, immutable";
const OWNER_CACHE = "private, max-age=300";

type Row = { owner_id: string; avatar_version: number } | null;

/**
 * Photo of a published profile, or of the signed-in owner's own profile before it is published.
 * RLS decides: anon sees only published rows, the owner sees their own. The URL carries `?v=<version>`.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  if (!isAvatarStorageConfigured()) return new Response(null, { status: 404 });
  const { slug } = await params;
  const select = "owner_id, avatar_version";
  let row = (await anonClient().from("profiles").select(select).eq("slug", slug).maybeSingle()).data as Row;
  let cache = PUBLIC_CACHE;
  if (!row) {
    const user = await currentUser().catch(() => null);
    if (user) {
      row = (await userClient(user.token).from("profiles").select(select).eq("slug", slug).eq("owner_id", user.id).maybeSingle())
        .data as Row;
      cache = OWNER_CACHE;
    }
  }
  if (!row || row.avatar_version < 1) return new Response(null, { status: 404 });
  const bytes = await getAvatar(row.owner_id).catch((error: Error) => {
    console.error("avatar read failed", error.message);
    return null;
  });
  if (!bytes) return new Response(null, { status: 404 });
  return new Response(Buffer.from(bytes), {
    headers: { "content-type": avatarType(bytes) ?? "image/webp", "cache-control": cache, "x-content-type-options": "nosniff" },
  });
}
