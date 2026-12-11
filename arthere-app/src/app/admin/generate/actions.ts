"use server";

import { put } from "@vercel/blob";
import { waitUntil } from "@vercel/functions";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/admin";
import { safeFetch } from "@/lib/safe-fetch";
import { getMediumOptions } from "@/lib/medium-options";
import { tagArtworkImage, normalizeMediumTags } from "@/lib/claude";
import { MAX_ARTWORK_IMAGES } from "@/lib/artist-options";
import { purgeStaleGeneratedFor, recordGenerated } from "@/lib/generated-images";
import { GENERATED_PREFIX, GENERATED_UPLOADER } from "@/lib/generated-url";
import {
  gatherSources,
  generateArtistDraft,
  generatePlaceDraft,
  missingFields,
  parseLinkInput,
  type ArtistDraft,
  type PlaceDraft,
} from "@/lib/profile-generator";

// "Generate from links" lives inside the editors of a freshly-created profile.
// These actions only DRAFT: they read the links and return proposed field
// values for the editor to fill in (unsaved — the admin edits, then Save).
// The one thing written immediately is imported photos for an artist, because
// artwork images are database rows tied to the existing profile.

type SourceReport = { url: string; ok: boolean; error?: string }[];

export type ArtistDraftResponse =
  | { ok: true; draft: ArtistDraft; sources: SourceReport; imagesImported: number; missing: string[] }
  | { ok: false; error: string };

export type PlaceDraftResponse =
  | { ok: true; draft: PlaceDraft; images: string[]; sources: SourceReport; missing: string[] }
  | { ok: false; error: string };

/** Download remote images into our own Blob store; failures are skipped, never fatal. */
async function importImages(urls: string[], folder: string, max: number): Promise<string[]> {
  const stored: string[] = [];
  for (const url of urls) {
    if (stored.length >= max) break;
    try {
      const f = await safeFetch(url, { maxBytes: 12 * 1024 * 1024, timeoutMs: 12_000 });
      if (!["image/jpeg", "image/png", "image/webp"].includes(f.contentType) || f.body.length < 15_000) continue;
      const ext = f.contentType === "image/png" ? "png" : f.contentType === "image/webp" ? "webp" : "jpg";
      const blob = await put(`${folder}/${Date.now()}-${stored.length}.${ext}`, f.body, {
        access: "public",
        addRandomSuffix: true,
        contentType: f.contentType,
      });
      stored.push(blob.url);
    } catch {
      /* skip this image */
    }
  }
  return stored;
}

function readInput(formData: FormData): { error: string } | { name: string; urls: string[]; notes: string } {
  const name = String(formData.get("name") ?? "").trim();
  const urls = parseLinkInput(String(formData.get("links") ?? ""));
  const notes = String(formData.get("notes") ?? "");
  if (!name) return { error: "Enter a name." };
  if (urls.length === 0 && !notes.trim()) return { error: "Add at least one link (or paste some notes) to build from." };
  return { name, urls, notes };
}

const UNREADABLE = "None of those links could be read (social sites often block it). Paste a bio or description into the notes box and try again.";

export async function draftArtistFromLinks(artistId: string, formData: FormData): Promise<ArtistDraftResponse> {
  await requireAdmin();
  const input = readInput(formData);
  if ("error" in input) return { ok: false, error: input.error };
  try {
    const artist = await prisma.artist.findUnique({
      where: { id: artistId },
      select: { slug: true, medium: true, heroImageUrl: true, _count: { select: { artworkImages: true } } },
    });
    if (!artist) return { ok: false, error: "Artist not found." };

    const { name, urls, notes } = input;
    const sources = await gatherSources(urls);
    if (!sources.some((s) => s.ok) && !notes.trim()) return { ok: false, error: UNREADABLE };
    const mediumOptions = await getMediumOptions();
    const draft = await generateArtistDraft(name, urls, sources, notes, mediumOptions);

    // Photos go straight onto the profile, up to the per-artist cap.
    const room = Math.max(0, MAX_ARTWORK_IMAGES - artist._count.artworkImages);
    const images = room ? await importImages(sources.flatMap((s) => s.images), `${GENERATED_PREFIX}/artists/${artist.slug}`, room) : [];
    await recordGenerated("artist", artistId, images);
    for (const [i, url] of images.entries()) {
      const isHero = !artist.heroImageUrl && i === 0;
      const row = await prisma.artworkImage.create({
        data: { artistId, url, sortOrder: artist._count.artworkImages + i, isHero, uploadedBy: GENERATED_UPLOADER },
      });
      if (isHero) await prisma.artist.update({ where: { id: artistId }, data: { heroImageUrl: url } });
      waitUntil(
        (async () => {
          const tags = await tagArtworkImage(url, draft.medium, mediumOptions);
          await prisma.artworkImage.update({
            where: { id: row.id },
            data: { aiTags: tags as unknown as Prisma.InputJsonValue, aiTaggedAt: new Date(), medium: normalizeMediumTags(tags.medium, mediumOptions) },
          });
        })().catch((e) => console.error("tagging failed", row.id, e))
      );
    }

    return {
      ok: true,
      draft,
      sources: sources.map(({ url, ok, error }) => ({ url, ok, error })),
      imagesImported: images.length,
      missing: missingFields("artist", draft, images.length + artist._count.artworkImages),
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Something went wrong reading those links." };
  }
}

export async function draftPlaceFromLinks(placeId: string, formData: FormData): Promise<PlaceDraftResponse> {
  await requireAdmin();
  const input = readInput(formData);
  if ("error" in input) return { ok: false, error: input.error };
  try {
    const { name, urls, notes } = input;
    const sources = await gatherSources(urls);
    if (!sources.some((s) => s.ok) && !notes.trim()) return { ok: false, error: UNREADABLE };
    const draft = await generatePlaceDraft(name, urls, sources, notes);
    // Place photos live in the editor's own state (saved with the form), so
    // just hand back the stored URLs. Earlier unsaved generations for this
    // place are cleared first, except whatever the form is showing right now.
    const folder = `places/${placeId}`;
    let keep: string[] = [];
    try {
      keep = JSON.parse(String(formData.get("keep") ?? "[]"));
    } catch {
      /* treat as nothing to keep */
    }
    await purgeStaleGeneratedFor(folder, Array.isArray(keep) ? keep.filter((k): k is string => typeof k === "string") : []);
    const images = await importImages(sources.flatMap((s) => s.images), `${GENERATED_PREFIX}/${folder}`, 4);
    await recordGenerated("place", placeId, images);
    return {
      ok: true,
      draft,
      images,
      sources: sources.map(({ url, ok, error }) => ({ url, ok, error })),
      missing: missingFields("place", draft, images.length),
    };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Something went wrong reading those links." };
  }
}
