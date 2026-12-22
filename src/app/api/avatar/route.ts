import { NextResponse } from "next/server";
import { MAX_AVATAR_BYTES, avatarType } from "@/lib/avatar/avatar";
import { deleteAvatar, isAvatarStorageConfigured, putAvatar } from "@/lib/backend/avatarStorage";
import { currentUser, userClient } from "@/lib/backend/server";
import { RateLimiter } from "@/lib/rateLimit";

const limiter = new RateLimiter(20, 10 * 60 * 1000);

const fail = (message: string, status: number) => NextResponse.json({ error: message }, { status });

async function setVersion(token: string, ownerId: string, next: (current: number) => number): Promise<number | null> {
  const db = userClient(token);
  const { data, error } = await db.from("profiles").select("avatar_version").eq("owner_id", ownerId).single();
  if (error || !data) return null;
  const version = next((data as { avatar_version: number }).avatar_version);
  const update = await db.from("profiles").update({ avatar_version: version }).eq("owner_id", ownerId);
  return update.error ? null : version;
}

/** Stores the signed-in user's photo. The browser sends an already optimized WebP or JPEG; we only check it and keep it. */
export async function PUT(request: Request) {
  if (!isAvatarStorageConfigured()) return fail("Profile photos aren't available here yet.", 503);
  const user = await currentUser().catch(() => null);
  if (!user) return fail("Sign in to change your photo.", 401);
  if (!limiter.take(`u:${user.id}`).ok) return fail("Too many changes. Try again in a few minutes.", 429);

  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length === 0 || bytes.length > MAX_AVATAR_BYTES) return fail("That photo is too large.", 413);
  const type = avatarType(bytes);
  if (!type) return fail("That photo couldn't be read. Try another one.", 415);

  const version = await setVersion(user.token, user.id, (current) => current + 1);
  if (version === null) return fail("Create your profile first.", 409);
  try {
    await putAvatar(user.id, bytes, type);
  } catch (error) {
    console.error("avatar upload failed", (error as Error).message);
    await setVersion(user.token, user.id, (current) => Math.max(0, current - 1));
    return fail("We couldn't save your photo. Try again.", 500);
  }
  return NextResponse.json({ version });
}

export async function DELETE() {
  if (!isAvatarStorageConfigured()) return fail("Profile photos aren't available here yet.", 503);
  const user = await currentUser().catch(() => null);
  if (!user) return fail("Sign in to change your photo.", 401);
  await deleteAvatar(user.id).catch((error: Error) => console.error("avatar delete failed", error.message));
  const version = await setVersion(user.token, user.id, () => 0);
  return version === null ? fail("We couldn't remove your photo.", 500) : NextResponse.json({ version: 0 });
}
