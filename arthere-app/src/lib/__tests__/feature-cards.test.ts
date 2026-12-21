/**
 * REQUIRED DESIGN FEATURES — CARDS-1: the homepage live cards fill every row.
 * See REQUIRED-DESIGN-FEATURES.md. A lone card beside an empty cell (three
 * cards in a two-column grid) shipped once at tablet width; this fails if it
 * can happen again for any number of cards at any breakpoint.
 */
import { describe, it, expect } from 'vitest';
import { CARD_BREAKPOINTS, cardColumns, cardSpan, cardGridClass, cardClasses } from '../feature-cards';

/** Place cards left to right like CSS grid does; return each row's filled cell count. */
function rows(count: number, bp: (typeof CARD_BREAKPOINTS)[number]): { cols: number; filled: number[] } {
  const cols = cardColumns(count)[bp];
  const filled: number[] = [];
  let used = 0;
  for (let i = 0; i < count; i++) {
    const span = cardSpan(i, count)[bp];
    expect(span).toBeGreaterThanOrEqual(1);
    expect(span).toBeLessThanOrEqual(cols);
    if (used + span > cols) { filled.push(used); used = 0; }
    used += span;
  }
  if (count > 0) filled.push(used);
  return { cols, filled };
}

describe('REQUIRED DESIGN FEATURES — CARDS-1 live cards fill their rows', () => {
  for (let count = 1; count <= 8; count++) {
    for (const bp of CARD_BREAKPOINTS) {
      it(`${count} card(s) at ${bp}: no empty cells`, () => {
        const { cols, filled } = rows(count, bp);
        for (const f of filled) expect(f).toBe(cols);
      });
    }
  }

  it('every class it emits is a literal from the lookup tables (Tailwind can see it)', () => {
    for (let count = 1; count <= 8; count++) {
      expect(cardGridClass(count)).not.toMatch(/undefined/);
      for (let i = 0; i < count; i++) {
        const c = cardClasses(i, count);
        expect(`${c.cell} ${c.article} ${c.media}`).not.toMatch(/undefined/);
      }
    }
  });

  it('three cards: three across on desktop, last card full width on tablet', () => {
    expect(cardColumns(3)).toEqual({ base: 1, sm: 2, lg: 3 });
    expect(cardSpan(2, 3)).toEqual({ base: 1, sm: 2, lg: 1 });
  });
});
