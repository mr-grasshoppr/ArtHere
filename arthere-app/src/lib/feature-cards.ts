/**
 * Layout for the homepage "How We Do It" live cards (CARDS-1 in
 * REQUIRED-DESIGN-FEATURES.md): at every breakpoint the cards fill their rows,
 * so a lone card never sits beside an empty cell. When the count doesn't
 * divide evenly, the last card stretches across the leftover space and lays
 * out side by side (image | text) so it doesn't turn into a giant photo.
 *
 * Tailwind only generates classes it can see as literals, so every class
 * comes from the lookup tables below rather than being built from numbers.
 */

export const CARD_BREAKPOINTS = ['base', 'sm', 'lg'] as const;
export type CardBreakpoint = (typeof CARD_BREAKPOINTS)[number];

/** Columns at each breakpoint for `count` cards. */
export function cardColumns(count: number): Record<CardBreakpoint, number> {
  const sm = count >= 2 ? 2 : 1;
  // Three across only fits when there are exactly three; otherwise stay at two
  // (four across at the 1000px page width makes cramped cards).
  const lg = count === 3 ? 3 : sm;
  return { base: 1, sm, lg };
}

/** How many columns the card at `index` spans at each breakpoint. */
export function cardSpan(index: number, count: number): Record<CardBreakpoint, number> {
  const cols = cardColumns(count);
  const span = (n: number) => {
    const rem = count % n;
    return index === count - 1 && rem !== 0 ? n - rem + 1 : 1;
  };
  return { base: 1, sm: span(cols.sm), lg: span(cols.lg) };
}

const GRID_COLS: Record<'sm' | 'lg', Record<number, string>> = {
  sm: { 1: 'sm:grid-cols-1', 2: 'sm:grid-cols-2' },
  lg: { 1: 'lg:grid-cols-1', 2: 'lg:grid-cols-2', 3: 'lg:grid-cols-3' },
};
const COL_SPAN: Record<'sm' | 'lg', Record<number, string>> = {
  sm: { 1: 'sm:col-span-1', 2: 'sm:col-span-2' },
  lg: { 1: 'lg:col-span-1', 2: 'lg:col-span-2', 3: 'lg:col-span-3' },
};

/** Class for the grid wrapper. */
export function cardGridClass(count: number): string {
  const c = cardColumns(count);
  return `grid grid-cols-1 ${GRID_COLS.sm[c.sm]} ${GRID_COLS.lg[c.lg]}`;
}

/**
 * Classes for one card: `cell` goes on the grid item, `article` on the card,
 * `media` on the image box. A card spanning more than one column switches to
 * image-beside-text at that breakpoint.
 */
export function cardClasses(index: number, count: number): { cell: string; article: string; media: string } {
  const s = cardSpan(index, count);
  const wideSm = s.sm > 1;
  const wideLg = s.lg > 1;
  const cell = `${COL_SPAN.sm[s.sm]} ${COL_SPAN.lg[s.lg]}`;
  const article = [
    wideSm ? 'sm:grid sm:grid-cols-2' : '',
    wideLg ? 'lg:grid lg:grid-cols-2' : wideSm ? 'lg:block' : '',
  ].join(' ').trim();
  const media = [
    'aspect-[16/9]',
    wideSm ? 'sm:aspect-auto sm:h-full sm:min-h-[280px]' : 'sm:aspect-[4/3]',
    wideLg ? 'lg:aspect-auto lg:h-full lg:min-h-[280px]' : wideSm ? 'lg:aspect-[4/3] lg:h-auto lg:min-h-0' : '',
  ].join(' ').trim();
  return { cell, article, media };
}
