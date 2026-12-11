// Pure helpers (safe for client components) for images pulled in by
// "Generate from links" — see generated-images.ts for the cleanup side.
export const GENERATED_PREFIX = 'generated';
export const GENERATED_UPLOADER = 'generated';
// Once the artist/place submits their page the imported photos are accepted.
export const GENERATED_APPROVED_UPLOADER = 'generated-approved';

export function isGeneratedUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    return new URL(url).pathname.startsWith(`/${GENERATED_PREFIX}/`);
  } catch {
    return false;
  }
}
