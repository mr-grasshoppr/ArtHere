import { del, list } from '@vercel/blob';
import { prisma } from '@/lib/db';
import { GENERATED_APPROVED_UPLOADER, GENERATED_PREFIX, GENERATED_UPLOADER, isGeneratedUrl } from '@/lib/generated-url';

// Images pulled in by "Generate from links" are stored under this blob prefix
// and (for artists) carry ArtworkImage.uploadedBy = "generated". They're copies
// of pictures on the artist's/place's own sites — unlike real uploads there is
// no original to preserve, the source is still where we found it — so when one
// is replaced or removed we delete the stored copy instead of letting it pile
// up. Real uploads are never touched by anything in this file.
//
// Lifecycle (GeneratedImage table): generated -> approved. Once the artist or
// place submits their page the imported photos are approved and kept like any
// other image; only unapproved ones are ever deleted.
/** Record freshly imported photos as generated (unapproved). */
export async function recordGenerated(ownerType: 'artist' | 'place', ownerId: string, urls: string[]): Promise<void> {
  if (urls.length === 0) return;
  await prisma.generatedImage.createMany({ data: urls.map((url) => ({ url, ownerType, ownerId })), skipDuplicates: true });
}

/**
 * The owner submitted their page: accept every generated photo still on it.
 * Artist rows are re-tagged uploadedBy "generated" -> "generated-approved".
 * Best-effort — must never break the submission it rides on.
 */
export async function approveGeneratedImages(ownerType: 'artist' | 'place', ownerId: string): Promise<void> {
  try {
    const now = new Date();
    if (ownerType === 'artist') {
      const rows = await prisma.artworkImage.findMany({ where: { artistId: ownerId, uploadedBy: GENERATED_UPLOADER }, select: { id: true, url: true } });
      if (rows.length === 0) return;
      await prisma.artworkImage.updateMany({ where: { id: { in: rows.map((r) => r.id) } }, data: { uploadedBy: GENERATED_APPROVED_UPLOADER } });
      await prisma.generatedImage.updateMany({ where: { url: { in: rows.map((r) => r.url) }, approvedAt: null }, data: { approvedAt: now } });
    } else {
      const place = await prisma.place.findUnique({ where: { id: ownerId }, select: { heroImageUrl: true, thumbnailImageUrl: true, galleryImages: true } });
      if (!place) return;
      const urls = [place.heroImageUrl, place.thumbnailImageUrl, ...place.galleryImages].filter(isGeneratedUrl) as string[];
      if (urls.length === 0) return;
      await prisma.generatedImage.updateMany({ where: { url: { in: urls }, approvedAt: null }, data: { approvedAt: now } });
    }
  } catch (e) {
    console.error('[generated-images] approve failed', ownerType, ownerId, e);
  }
}

async function isApproved(url: string): Promise<boolean> {
  const [row, tagged] = await Promise.all([
    prisma.generatedImage.findUnique({ where: { url }, select: { approvedAt: true } }),
    prisma.artworkImage.count({ where: { url, uploadedBy: GENERATED_APPROVED_UPLOADER } }),
  ]);
  return !!row?.approvedAt || tagged > 0;
}

async function isReferenced(url: string): Promise<boolean> {
  const [img, artist, place] = await Promise.all([
    prisma.artworkImage.count({ where: { url } }),
    prisma.artist.count({ where: { OR: [{ heroImageUrl: url }, { bioPhotoUrl: url }] } }),
    prisma.place.count({ where: { OR: [{ heroImageUrl: url }, { thumbnailImageUrl: url }, { galleryImages: { has: url } }] } }),
  ]);
  return img + artist + place > 0;
}

/** Delete any unapproved generated image in `urls` that nothing references any more. Best-effort; never throws. */
export async function purgeUnusedGenerated(urls: (string | null | undefined)[]): Promise<number> {
  let removed = 0;
  for (const url of new Set(urls.filter(isGeneratedUrl) as string[])) {
    try {
      if ((await isApproved(url)) || (await isReferenced(url))) continue;
      await del(url);
      await prisma.generatedImage.deleteMany({ where: { url } });
      removed++;
    } catch (e) {
      console.error('[generated-images] could not purge', url, e);
    }
  }
  return removed;
}

/**
 * Before a fresh generation for a place: clear earlier generated copies that
 * were never saved (a previous run the admin abandoned or regenerated over).
 * `keep` is whatever the editor currently shows, saved or not.
 */
export async function purgeStaleGeneratedFor(folder: string, keep: string[]): Promise<void> {
  try {
    const { blobs } = await list({ prefix: `${GENERATED_PREFIX}/${folder}/` });
    await purgeUnusedGenerated(blobs.map((b) => b.url).filter((u) => !keep.includes(u)));
  } catch (e) {
    console.error('[generated-images] stale sweep failed', folder, e);
  }
}
