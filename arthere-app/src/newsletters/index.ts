import yearInReview2026 from './year-in-review.json';

// Every newsletter issue, newest first. Files are written by
// scripts/newsletter/prepare.mts; images live in public/newsletters/<slug>/.
export interface Newsletter {
  slug: string;
  subject: string;
  preheader: string;
  html: string;
}

export const NEWSLETTERS: Newsletter[] = [yearInReview2026];

export function getNewsletter(slug: string): Newsletter | null {
  return NEWSLETTERS.find((n) => n.slug === slug) ?? null;
}
