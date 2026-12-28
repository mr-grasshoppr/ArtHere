import { slugify } from './slug';

// Turns a pasted YouTube or Vimeo watch link into the URL to iframe. Returns
// null for anything else, so a typo never becomes an arbitrary embed.
export function storyVideoEmbedUrl(raw: string): string | null {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  const host = u.hostname.replace(/^www\./, '').replace(/^m\./, '');

  let id: string | null = null;
  if (host === 'youtu.be') {
    id = u.pathname.split('/')[1] ?? null;
  } else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (u.pathname === '/watch') id = u.searchParams.get('v');
    else {
      const m = u.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/);
      id = m?.[1] ?? null;
    }
  }
  if (id && /^[\w-]{6,20}$/.test(id)) {
    return `https://www.youtube-nocookie.com/embed/${id}`;
  }

  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const m = u.pathname.match(/^\/(?:video\/)?(\d+)(?:\/([0-9a-f]+))?/);
    if (m) {
      const hash = m[2] ?? u.searchParams.get('h');
      return `https://player.vimeo.com/video/${m[1]}${hash ? `?h=${hash}` : ''}`;
    }
  }
  return null;
}

// The #anchor for each video on /stories, so one video can be linked to
// directly. Readable from the title; an untitled video, or one whose title is
// already taken by a video above it, gets its id so anchors stay unique.
export function storyVideoAnchors(videos: { id: string; title: string }[]): string[] {
  const used = new Set<string>();
  return videos.map(({ id, title }) => {
    const slug = slugify(title);
    const anchor = !slug ? `video-${id}` : used.has(slug) ? `${slug}-${id}` : slug;
    used.add(anchor);
    return anchor;
  });
}
