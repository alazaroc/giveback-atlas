import "server-only";
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { avatarKey, type AvatarType } from "../avatar/avatar";

const CACHE_SECONDS = 31_536_000;

/** One private bucket for every user's photo, connected through the Amplify S3 integration (BUCKET_NAME / BUCKET_REGION). */
export function isAvatarStorageConfigured(): boolean {
  return !!process.env.BUCKET_NAME && !!process.env.BUCKET_REGION;
}

function client(): S3Client {
  return new S3Client({ region: process.env.BUCKET_REGION });
}

export async function putAvatar(ownerId: string, bytes: Uint8Array, type: AvatarType): Promise<void> {
  await client().send(
    new PutObjectCommand({
      Bucket: process.env.BUCKET_NAME,
      Key: avatarKey(ownerId),
      Body: bytes,
      ContentType: type,
      CacheControl: `public, max-age=${CACHE_SECONDS}, immutable`,
    }),
  );
}

export async function getAvatar(ownerId: string): Promise<Uint8Array | null> {
  try {
    const result = await client().send(new GetObjectCommand({ Bucket: process.env.BUCKET_NAME, Key: avatarKey(ownerId) }));
    return (await result.Body?.transformToByteArray()) ?? null;
  } catch (error) {
    if ((error as { name?: string }).name === "NoSuchKey") return null;
    throw error;
  }
}

/** Idempotent: deleting a photo that doesn't exist succeeds. */
export async function deleteAvatar(ownerId: string): Promise<void> {
  await client().send(new DeleteObjectCommand({ Bucket: process.env.BUCKET_NAME, Key: avatarKey(ownerId) }));
}
