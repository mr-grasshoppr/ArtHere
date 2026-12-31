'use client';

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { DirectoryCallout } from '@/components/DirectoryCallout';
import { Pattern, GradientPortrait, type PatternKind } from './Pattern';
import styles from './GhostStage.module.css';

// The map library only downloads once someone opens the map.
const BoulderMap = dynamic(() => import('./BoulderMap'), { ssr: false });

type View = 'artwork' | 'artists' | 'map';
/** In the order of a live city's tabs. Happenings is named but not open yet. */
const TABS = ['artwork', 'artists', 'happenings', 'map'] as const;

/** How long each view stays up before the page swaps to the other. */
const HOLD_MS = 9000;

const REDUCED = '(prefers-reduced-motion: reduce)';
const subscribeReduced = (cb: () => void) => {
  const mq = window.matchMedia(REDUCED);
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
};

/**
 * The artwork wall: d dots, t triangles, q quarter circles, a capital for a
 * wide tile. The same pattern never touches itself above, below or beside,
 * loop included. PHONE is each tile's place in the three-column order, where
 * the same tiles need a different order to stay apart.
 *
 * The logo takes four cells and a wide tile two, so it is 36 cells: whole
 * rows at both 3 and 4 columns, which keeps the loop seamless. Change one
 * tile and both orders need solving again (and --rows in the CSS).
 */
const TILES = 'dttqdtqdQdtdtqdqDqtqTdtqdqdtq';
const PHONE = [1, 0, 2, 3, 7, 4, 5, 11, 20, 15, 8, 17, 12, 9, 19, 10, 6, 14, 18, 16, 13, 24, 22, 21, 26, 25, 28, 23, 27];
const ARTWORK = [...TILES].map((tile, i) => {
  const kind = tile.toLowerCase() as PatternKind;
  // Which one of its kind this is, so each is a new variation.
  const n = [...TILES.slice(0, i).toLowerCase()].filter(t => t === kind).length;
  return { kind, n, wide: tile !== kind, phone: PHONE[i] };
});
/** Whole rows at 3, 4 and 6 columns, and taller than any screen. */
const ARTISTS = Array.from({ length: 48 }, (_, i) => i);

/**
 * Two moving views that take turns, and a map that opens from its tab: the artwork page (dark, with the logo
 * moving up among the tiles) and the artists page (light, with the same header as a live city's
 * artists page). Using the header holds the page on the view it's on.
 *
 * The site nav comes in dark and light from the page, since NavBar is a
 * server component.
 */
export function GhostStage({ darkNav, lightNav }: { darkNav: React.ReactNode; lightNav: React.ReactNode }) {
  const [view, setView] = useState<View>('artwork');
  // Bumped each time the artwork comes back, to start its wall at the logo.
  const [run, setRun] = useState(0);
  const [mapOpened, setMapOpened] = useState(false);
  const [held, setHeld] = useState(false);
  const reduced = useSyncExternalStore(subscribeReduced, () => window.matchMedia(REDUCED).matches, () => false);

  const show = useCallback((next: View) => {
    if (next === 'artwork' && view !== 'artwork') setRun(n => n + 1);
    if (next === 'map') setMapOpened(true);
    setView(next);
  }, [view]);

  useEffect(() => {
    if (held || reduced) return;
    const id = setTimeout(() => show(view === 'artwork' ? 'artists' : 'artwork'), HOLD_MS);
    return () => clearTimeout(id);
  }, [held, reduced, view, show]);

  const light = view === 'artists';
  const shown = (v: View) => `${styles.view} ${view === v ? '' : styles.hidden}`;

  return (
    <div className={styles.stage}>
      {/* Opening the menu holds the view, so it can't swap away mid-use. */}
      <div onClickCapture={() => setHeld(true)}>
        <div className={`relative z-[200] ${styles.view} ${light ? styles.hidden : ''}`}>{darkNav}</div>
        <div className={`relative z-[200] ${shown('artists')}`}>{lightNav}</div>
      </div>

      <nav className="fixed top-0 right-[58px] sm:right-[70px] h-14 z-[201] flex items-center gap-7" aria-label="Boulder">
        <Link
          href="/cities/boulder"
          className={`font-display text-[1.2rem] sm:text-[1.35rem] leading-none tracking-[0.05em] no-underline transition-colors duration-1000 ${light ? 'text-[#1a1a1a]' : 'text-white'}`}
        >
          <span className="relative top-[0.13em]">Boulder, CO</span>
        </Link>
        {/* On a phone the tabs get a row of their own, as on a live city. */}
        <div
          className={`max-sm:fixed max-sm:top-14 max-sm:inset-x-0 max-sm:h-7 max-sm:px-[18px] max-sm:justify-end flex items-center gap-5 sm:gap-7 transition-colors duration-1000 ${light ? 'max-sm:bg-white' : 'max-sm:bg-black'}`}
        >
        {TABS.map(v => v === 'happenings' ? (
          <span
            key={v}
            aria-disabled="true"
            title="Coming soon"
            className={`cursor-default text-[0.88rem] leading-none font-light pb-[3px] mt-[3.5px] border-b-[1.5px] border-transparent transition-colors duration-1000 ${light ? 'text-[#1a1a1a]/35' : 'text-white/35'}`}
          >
            {v}
          </span>
        ) : (
          <button
            key={v}
            type="button"
            aria-pressed={view === v}
            onClick={() => { show(v); setHeld(true); }}
            className={`cursor-pointer bg-transparent text-[0.88rem] leading-none font-light pb-[3px] mt-[3.5px] border-b-[1.5px] transition-colors duration-1000 ${
              light
                ? view === v ? 'text-[#1a1a1a] border-[#1a1a1a]/60' : 'text-[#1a1a1a]/60 border-transparent'
                : view === v ? 'text-white border-white/60' : 'text-white/60 border-transparent'
            }`}
          >
            {v}
          </button>
        ))}
        </div>
      </nav>

      <div className={`${styles.page} ${styles.artworkPage} ${shown('artwork')}`}>
        <Wall key={run} logo>
          <div className={styles.logoSpace} />
          {ARTWORK.map(({ kind, n, wide, phone }) => (
            <div
              key={`${kind}${n}`}
              className={`${styles.piece} ${wide ? styles.wide : ''}`}
              style={{ '--phone': phone } as React.CSSProperties}
            >
              <Pattern kind={kind} n={n} wide={wide} />
            </div>
          ))}
        </Wall>
      </div>

      <div className={`${styles.page} ${styles.artistsPage} ${shown('artists')}`}>
        <DirectoryCallout cityName="Boulder" />
        <Wall>
          {ARTISTS.map(n => (
            <div key={n} className={styles.artist}>
              <div className={styles.photo}><GradientPortrait n={n} /></div>
              <span className={styles.line} />
              <span className={styles.line} />
            </div>
          ))}
        </Wall>
      </div>

      <div className={`${styles.page} ${styles.mapPage} ${shown('map')}`}>{mapOpened && <BoulderMap />}</div>
    </div>
  );
}

/**
 * Stand-ins, not listings, so hidden from screen readers. The logo rides on
 * its own track, moving in step with the tiles, so it can sit above the fade.
 */
function Wall({ logo, children }: { logo?: boolean; children: React.ReactNode }) {
  return (
    <div className={styles.wall} aria-hidden="true">
      <div className={styles.track}>
        <div className={styles.grid}>{children}</div>
        <div className={styles.grid}>{children}</div>
      </div>
      <div className={styles.fade} />
      {logo && (
        <div className={`${styles.track} ${styles.logoTrack}`}>
          <Logo />
          <Logo />
        </div>
      )}
    </div>
  );
}

function Logo() {
  return (
    <div className={styles.logoLap}>
      <div className={styles.logo}>
        <div className={styles.mark}>
          <div className={styles.markArt}>
            <div className={styles.gradient}>
              <div />
              <div />
            </div>
          </div>
          <div className={styles.markCity} />
        </div>
      </div>
    </div>
  );
}
