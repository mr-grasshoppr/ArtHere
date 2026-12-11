import { describe, expect, it } from 'vitest';
import { isGeneratedUrl } from '../generated-url';

describe('isGeneratedUrl', () => {
  it('matches only blobs under the generated/ prefix', () => {
    expect(isGeneratedUrl('https://x.public.blob.vercel-storage.com/generated/artists/a/1-abc.jpg')).toBe(true);
    expect(isGeneratedUrl('https://x.public.blob.vercel-storage.com/artists/a/generated/1.jpg')).toBe(false);
    expect(isGeneratedUrl('https://x.public.blob.vercel-storage.com/originals/places/1.jpg')).toBe(false);
    expect(isGeneratedUrl(null)).toBe(false);
    expect(isGeneratedUrl('not a url')).toBe(false);
  });
});
