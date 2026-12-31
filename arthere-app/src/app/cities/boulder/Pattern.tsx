import { useId } from 'react';

/**
 * Stand-in artwork for Boulder's pre-launch page: patterns cut out of the
 * logo's own gradient image, so no real artist's work is used.
 */
const GRADIENT = { href: '/images/logo-gradient-background.jpg', width: 2321, height: 634 };

/**
 * Where each colour sits in that image, two spots apiece, as x y width height.
 * Each layer of a tile is cropped to a different colour, so that neighbouring
 * shapes stand apart.
 */
const CROPS = {
  pink: ['340 20 350 350', '1490 20 350 350'],
  green: ['840 170 240 240', '1980 170 240 240'],
  lime: ['960 390 240 240', '1060 400 230 230'],
  blush: ['590 0 170 170', '1750 0 170 170'],
};
type Colour = keyof typeof CROPS;

/** [ground, first shape, second shape] */
const COLOURS: [Colour, Colour, Colour][] = [
  ['green', 'pink', 'lime'],
  ['pink', 'green', 'lime'],
  ['lime', 'pink', 'green'],
  ['green', 'lime', 'pink'],
  ['pink', 'lime', 'green'],
  ['lime', 'green', 'pink'],
  ['green', 'pink', 'blush'],
  ['pink', 'green', 'blush'],
];

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

/** Calls draw for every size-by-size box in a w-by-100 tile. */
const boxes = (w: number, size: number, draw: (x: number, y: number) => React.ReactNode) =>
  range(w / size).flatMap(x => range(100 / size).map(y => (
    <g key={`${x}-${y}`} transform={`translate(${x * size} ${y * size}) scale(${size / 25})`}>{draw(x, y)}</g>
  )));

/**
 * The shapes are drawn in 25-unit boxes. The gradient has to span the tile,
 * not the box, so every shape is painted white into a mask, one per colour.
 * `pick` says which of the two colours is being drawn: 0 or 1.
 */
type Draw = (w: number, variant: number, pick: 0 | 1) => React.ReactNode;

/** Box size per variation: the usual, large, the usual, small. */
const SIZES = [25, 50, 25, 20];

const QUARTERS = ['M0 0h25a25 25 0 0 1-25 25Z', 'M25 0v25a25 25 0 0 1-25-25Z', 'M25 25h-25a25 25 0 0 1 25-25Z', 'M0 25v-25a25 25 0 0 1 25 25Z'];

/**
 * Quarter circles, one to every box, four boxes square. The letter says which
 * corner the quarter's point sits in (a top left, b top right, c bottom right,
 * d bottom left) and a capital is the accent colour. Neighbours run together
 * into leaves, domes, pies and S-curves, so most are lower case.
 */
const BLOCKS = [
  ['AdcB', 'ccCc', 'aBcd', 'CacA'],
  ['cdAc', 'badC', 'Dcda', 'acBc'],
  ['dcDa', 'Abcd', 'cdba', 'bCaD'],
  ['caCd', 'dBac', 'cdcB', 'Abda'],
];
/** Four blocks to a square tile, so every tile's circles are the same size. */
const LAYOUTS = [[0, 1, 2, 3], [2, 0, 3, 1], [1, 3, 0, 2], [3, 2, 1, 0]];

const DRAW: Draw[] = [
  // Checkerboard with a dot in the open boxes, or in every box
  (w, v, pick) => boxes(w, SIZES[v % 4], (x, y) => {
    const filled = (x + y) % 2 === 1;
    const r = v % 3 === 1 ? 10 : 7;
    if (filled) return pick === 0 ? <path d={v % 2 ? `M0 0h25v25h-25ZM${12.5 - r} 12.5a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0-${2 * r} 0Z` : 'M0 0h25v25h-25Z'} fillRule="evenodd" /> : null;
    return pick === 1 ? <circle cx="12.5" cy="12.5" r={r} /> : null;
  }),
  // Triangles along the diagonals. The colour has to change partway along a
  // diagonal, or the tile turns into plain stripes.
  (w, v, pick) => boxes(w, v % 4 === 3 ? 20 : 25, (x, y) => {
    const first = [(x * 2 + y) % 3 > 0, (Math.floor(x / 2) + Math.floor(y / 2)) % 2 === 0, (x + y * 2) % 3 > 0, y % 2 === 0][v % 4];
    return first === (pick === 0) ? <path d={(x + y) % 2 ? 'M0 0h25L0 25Z' : 'M25 25H0L25 0Z'} /> : null;
  }),
  // Quarter circles; a wide tile runs on into the next layout
  (w, v, pick) => boxes(w, 12.5, (x, y) => {
    const layout = LAYOUTS[(v + Math.floor(x / 8)) % LAYOUTS.length];
    const quarter = BLOCKS[layout[Math.floor(y / 4) * 2 + (Math.floor(x / 4) % 2)]][y % 4][x % 4];
    const turn = 'abcd'.indexOf(quarter);
    return (turn < 0) === (pick === 1) ? <path d={QUARTERS['abcd'.indexOf(quarter.toLowerCase())]} /> : null;
  }),
];

/** Dots, triangles or quarter circles. */
export type PatternKind = 'd' | 't' | 'q';

/** The nth tile of its kind: each one a new variation, direction and colours. */
export function Pattern({ kind, n, wide }: { kind: PatternKind; n: number; wide?: boolean }) {
  const uid = useId();
  const w = wide ? 200 : 100;
  const which = 'dtq'.indexOf(kind);
  const draw = DRAW[which];
  const variant = n % 4;
  const round = n + Math.floor(n / 4);
  // Square tiles can turn any way; a wide one only end over end.
  const turn = wide ? (round % 2) * 180 : (round % 4) * 90;
  const scheme = (n * 3 + which * 2) % COLOURS.length;
  const id = (part: string) => `${uid}${part}`;
  return (
    <svg viewBox={`0 0 ${w} 100`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        {([0, 1] as const).map(pick => (
          // The hairline stroke closes the seams between touching shapes.
          <mask key={pick} id={id(`m${pick}`)} maskUnits="userSpaceOnUse" x="0" y="0" width={w} height="100">
            <g fill="#fff" stroke="#fff" strokeWidth="0.3" transform={`rotate(${turn} ${w / 2} 50)`}>{draw(w, variant, pick)}</g>
          </mask>
        ))}
      </defs>
      {COLOURS[scheme].map((colour, i) => (
        <g key={colour} mask={i ? `url(#${id(`m${i - 1}`)})` : undefined}>
          <svg width={w} height="100" viewBox={CROPS[colour][(round + i) % 2]} preserveAspectRatio="xMidYMid slice">
            <image {...GRADIENT} />
          </svg>
        </g>
      ))}
    </svg>
  );
}

// The brand colours, and a deeper or lighter step of each.
const G = '#07b26b';
const P = '#f96a9b';
const C = '#bdd349';
const G_DEEP = '#04754a';
const P_DEEP = '#e0357a';
const P_PALE = '#ffc4d8';
const C_PALE = '#eaf3a6';

/** [background, figure] for the portraits, each a gradient. */
const PORTRAITS: [string, string][][] = [
  [[G, C], [P_DEEP, P]],
  [[P, P_PALE], [G, G_DEEP]],
  [[C_PALE, C], [P, P_DEEP]],
  [[G_DEEP, G], [C_PALE, C]],
  [[P_DEEP, P], [C_PALE, C]],
  [[C, G], [P_PALE, P]],
  [[P, C], [G, G_DEEP]],
];

/** A stand-in portrait: a plain figure in one gradient, on another. */
export function GradientPortrait({ n }: { n: number }) {
  const uid = useId();
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        {PORTRAITS[n % PORTRAITS.length].map(([from, to], i) => (
          // The figure's gradient starts at its head, so both ends show.
          <linearGradient key={i} id={`${uid}${i}`} gradientUnits="userSpaceOnUse" x1={i ? 32 : 0} y1={i ? 26 : 0} x2={i ? 72 : 100} y2="100">
            <stop stopColor={from} />
            <stop offset="1" stopColor={to} />
          </linearGradient>
        ))}
      </defs>
      <rect width="100" height="100" fill={`url(#${uid}0)`} />
      <g fill={`url(#${uid}1)`}>
        <circle cx="50" cy="43" r="17" />
        <path d="M14 104c0-27 15-39 36-39s36 12 36 39Z" />
      </g>
    </svg>
  );
}
