/**
 * S3 upload for vendor/baker images — same bucket the backend already uses for AI Cake Studio
 * images, under its own `bakers-images/` prefix so it never collides with `ai-studio/...`.
 *
 * Storage structure:
 *   pranajiva-innovations/
 *   └── bakers-images/
 *       └── {bakerId}/
 *           ├── profile_{uuid}.{ext}   — single "most recent wins" image, shown small, not enlarged
 *           ├── banner_{uuid}.{ext}    — single "most recent wins" image, shown at the top of the page
 *           └── {uuid}.{ext}           — generic gallery images, no prefix, many per baker
 *
 * Public-read, unlike the private customer uploads in the backend — these are meant to eventually
 * show on a public vendor page.
 */

import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3"
import crypto from "crypto"

let s3Client: S3Client | null = null

function getS3Client(): S3Client {
  if (s3Client) return s3Client

  const region = process.env.S3_REGION
  const accessKeyId = process.env.S3_ACCESS_KEY_ID
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY
  if (!region || !accessKeyId || !secretAccessKey) {
    throw new Error("S3_REGION, S3_ACCESS_KEY_ID, and S3_SECRET_ACCESS_KEY must be set")
  }

  s3Client = new S3Client({ region, credentials: { accessKeyId, secretAccessKey } })
  return s3Client
}

function buildPublicUrl(s3Key: string): string {
  const bucket = process.env.S3_BUCKET || "pranajiva-innovations"
  const region = process.env.S3_REGION || "eu-north-1"
  const baseUrl = process.env.S3_URL || `https://${bucket}.s3.${region}.amazonaws.com`
  return `${baseUrl}/${s3Key}`
}

export type BakerImagePurpose = "profile" | "banner" | "generic"

const EXTENSION_BY_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
}

export const MAX_BAKER_IMAGE_BYTES = 8 * 1024 * 1024

export interface BakerImageUploadResult {
  s3Key: string
  url: string
}

/**
 * Uploads one baker vendor image. Internal ops tool, not a public upload surface, so validation is
 * proportionate — real size cap and an allowed-mime-type check, but not the full magic-byte
 * sniffing used for public customer uploads (lower risk profile: only logged-in ops staff can reach
 * this at all).
 */
export async function uploadBakerImage(
  bakerId: string,
  purpose: BakerImagePurpose,
  buffer: Buffer,
  mimeType: string
): Promise<BakerImageUploadResult> {
  if (buffer.length === 0) throw new Error("Uploaded file is empty.")
  if (buffer.length > MAX_BAKER_IMAGE_BYTES) {
    throw new Error(`Image must be under ${MAX_BAKER_IMAGE_BYTES / (1024 * 1024)}MB.`)
  }
  const extension = EXTENSION_BY_MIME[mimeType]
  if (!extension) throw new Error("File must be a JPEG, PNG, or WEBP image.")

  const uuid = crypto.randomUUID()
  const filename = purpose === "generic" ? `${uuid}.${extension}` : `${purpose}_${uuid}.${extension}`
  const s3Key = `bakers-images/${bakerId}/${filename}`

  const client = getS3Client()
  await client.send(
    new PutObjectCommand({
      Bucket: process.env.S3_BUCKET || "pranajiva-innovations",
      Key: s3Key,
      Body: buffer,
      ContentType: mimeType,
      CacheControl: "public, max-age=31536000, immutable",
      ACL: "public-read",
    })
  )

  return { s3Key, url: buildPublicUrl(s3Key) }
}

/**
 * Uploads the image on a site-wide announcement.
 *
 * Its own function rather than a reused baker upload because the key prefix is what makes an object
 * findable later — an announcement banner filed under `bakers-images/` is a thing nobody will ever
 * locate again, and these are published to every visitor on the site.
 *
 * Same validation as above, and the same reasoning: only signed-in ops staff can reach this.
 */
export async function uploadAnnouncementImage(
  buffer: Buffer,
  mimeType: string
): Promise<BakerImageUploadResult> {
  if (buffer.length === 0) throw new Error("Uploaded file is empty.")
  if (buffer.length > MAX_BAKER_IMAGE_BYTES) {
    throw new Error(`Image must be under ${MAX_BAKER_IMAGE_BYTES / (1024 * 1024)}MB.`)
  }
  const extension = EXTENSION_BY_MIME[mimeType]
  if (!extension) throw new Error("File must be a JPEG, PNG, or WEBP image.")

  const s3Key = `announcements/${crypto.randomUUID()}.${extension}`

  const client = getS3Client()
  await client.send(
    new PutObjectCommand({
      Bucket: process.env.S3_BUCKET || "pranajiva-innovations",
      Key: s3Key,
      Body: buffer,
      ContentType: mimeType,
      CacheControl: "public, max-age=31536000, immutable",
      ACL: "public-read",
    })
  )

  return { s3Key, url: buildPublicUrl(s3Key) }
}

/**
 * Uploads a PranaJiva homepage photograph (OPS → Homepage: hero and campaign images), under its own
 * `homepage/` prefix for the same reason announcements have one: the prefix is what makes an
 * object findable later. Same validation; only signed-in ops staff can reach this.
 */
export async function uploadHomepageImage(buffer: Buffer, mimeType: string): Promise<BakerImageUploadResult> {
  if (buffer.length === 0) throw new Error("Uploaded file is empty.")
  if (buffer.length > MAX_BAKER_IMAGE_BYTES) {
    throw new Error(`Image must be under ${MAX_BAKER_IMAGE_BYTES / (1024 * 1024)}MB.`)
  }
  const extension = EXTENSION_BY_MIME[mimeType]
  if (!extension) throw new Error("File must be a JPEG, PNG, or WEBP image.")

  const s3Key = `homepage/${crypto.randomUUID()}.${extension}`
  await getS3Client().send(
    new PutObjectCommand({
      Bucket: process.env.S3_BUCKET || "pranajiva-innovations",
      Key: s3Key,
      Body: buffer,
      ContentType: mimeType,
      CacheControl: "public, max-age=31536000, immutable",
      ACL: "public-read",
    })
  )
  return { s3Key, url: buildPublicUrl(s3Key) }
}

/**
 * Uploads an image shared on the team board.
 *
 * Its own prefix for the same reason announcements have one: the key is what makes an object
 * identifiable a year later, and board attachments are the one category here that is genuinely
 * disposable — a prefix means they can be found and expired without touching anything that is not.
 *
 * Same validation and the same reasoning as the others: only signed-in ops staff can reach this.
 */
export async function uploadBoardImage(
  buffer: Buffer,
  mimeType: string
): Promise<BakerImageUploadResult> {
  if (buffer.length === 0) throw new Error("Uploaded file is empty.")
  if (buffer.length > MAX_BAKER_IMAGE_BYTES) {
    throw new Error(`Image must be under ${MAX_BAKER_IMAGE_BYTES / (1024 * 1024)}MB.`)
  }
  const extension = EXTENSION_BY_MIME[mimeType]
  if (!extension) throw new Error("File must be a JPEG, PNG, or WEBP image.")

  const s3Key = `board/${crypto.randomUUID()}.${extension}`

  const client = getS3Client()
  await client.send(
    new PutObjectCommand({
      Bucket: process.env.S3_BUCKET || "pranajiva-innovations",
      Key: s3Key,
      Body: buffer,
      ContentType: mimeType,
      CacheControl: "public, max-age=31536000, immutable",
      ACL: "public-read",
    })
  )

  return { s3Key, url: buildPublicUrl(s3Key) }
}

/**
 * Uploads a PranaJiva product photograph.
 *
 * Filed under `products/{handle}/` because that is where the existing catalogue photography
 * already lives — `products/beetroot-face-pack/jar-100g-front.png` and so on. Matching it means a
 * photograph uploaded from OPS sits beside the ones uploaded before OPS could do it, and the
 * bucket stays browsable by product rather than becoming a pile of UUIDs.
 *
 * ── Why the size cap is lower than it looks ───────────────────────────────────────────────────
 * The existing product PNGs are 1.1 MB to 1.9 MB, and they are the reason every WhatsApp share of
 * a product arrived without a picture for weeks. The storefront now composes its own 1200x630
 * preview from whatever is here, so a large original is no longer fatal — but there is still no
 * reason to carry print masters on a web page, and 8 MB is the cap the other uploads use.
 *
 * Same validation and reasoning as the uploads above: only signed-in ops staff can reach this.
 */
export async function uploadProductImage(
  handle: string,
  buffer: Buffer,
  mimeType: string
): Promise<BakerImageUploadResult> {
  if (buffer.length === 0) throw new Error("Uploaded file is empty.")
  if (buffer.length > MAX_BAKER_IMAGE_BYTES) {
    throw new Error(`Image must be under ${MAX_BAKER_IMAGE_BYTES / (1024 * 1024)}MB.`)
  }
  const extension = EXTENSION_BY_MIME[mimeType]
  if (!extension) throw new Error("File must be a JPEG, PNG, or WEBP image.")

  /* The handle reaches here from a database row, but it is part of an object key, so it is
     constrained here too rather than trusted to be well-formed. */
  const safeHandle = handle.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "")
  if (!safeHandle) throw new Error("That product has no usable handle to file the image under.")

  const s3Key = `products/${safeHandle}/${crypto.randomUUID()}.${extension}`

  const client = getS3Client()
  await client.send(
    new PutObjectCommand({
      Bucket: process.env.S3_BUCKET || "pranajiva-innovations",
      Key: s3Key,
      Body: buffer,
      ContentType: mimeType,
      CacheControl: "public, max-age=31536000, immutable",
      ACL: "public-read",
    })
  )

  return { s3Key, url: buildPublicUrl(s3Key) }
}

/* ── GEO evidence: private screenshots ───────────────────────────────────────────────────────────
   Screenshots of consumer-app answers (OPS → Search & AI → GEO). Private ACL, never a public URL:
   OPS serves them through its own signed-in route (app/api/geo/evidence/[id]) after checking the
   bytes still match the SHA-256 recorded when they were uploaded. */

export async function putPrivateObject(key: string, body: Buffer, contentType: string): Promise<void> {
  await getS3Client().send(
    new PutObjectCommand({
      Bucket: process.env.S3_BUCKET || "pranajiva-innovations",
      Key: key,
      Body: body,
      ContentType: contentType,
      ACL: "private",
      CacheControl: "private, no-store",
    })
  )
}

export async function getPrivateObject(key: string): Promise<Buffer> {
  const { GetObjectCommand } = await import("@aws-sdk/client-s3")
  const out = await getS3Client().send(new GetObjectCommand({ Bucket: process.env.S3_BUCKET || "pranajiva-innovations", Key: key }))
  const bytes = await out.Body?.transformToByteArray()
  if (!bytes) throw new Error("Empty object")
  return Buffer.from(bytes)
}
