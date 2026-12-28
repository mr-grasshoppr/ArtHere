'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { clearMapCameras } from '@/lib/map-camera';

export interface CityEntry {
  slug: string;
  displayName: string | null;
  name: string;
  state: string | null;
}

export type NavBarTheme = 'dark' | 'light';

/**
 * A city's section links, shown inline in the bar between the logo and the
 * menu: "Portland, OR  artwork  artists  places  map". The city name and the
 * first tab point at the same page, so the name is the home link and the
 * tabs are where you are within it.
 */
export interface CityNav {
  cityLabel: string;
  cityHref: string;
  tabs: { label: string; href: string }[];
}

interface Props {
  cities: CityEntry[];
  activeCitySlug?: string;
  /** 'dark' (default) = black bar for the "now playing" city pages.
   *  'light' = white bar for content/directory pages. */
  theme?: NavBarTheme;
  cityNav?: CityNav;
}

export function NavBarClient({ cities, activeCitySlug, theme = 'dark', cityNav }: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  // One submenu at a time: they fly out over the same spot.
  const [submenu, setSubmenu] = useState<'join' | 'cities' | null>(null);
  const pathname = usePathname();
  const isLight = theme === 'light';

  const activeCity = cities.find(c => c.slug === activeCitySlug);
  const activeCityLabel = activeCity
    ? (activeCity.displayName ?? `${activeCity.name}${activeCity.state ? `, ${activeCity.state}` : ''}`)
    : null;

  // Subscribe lands on the newsletter sign-up in the homepage's follow band.
  const joinLinks = [
    { label: 'Artists', href: '/join/artists' },
    { label: 'Places', href: '/join/places' },
    { label: 'Partners', href: '/join/organizations' },
    { label: 'Subscribe', href: '/#subscribe' },
  ];

  function closeAll() {
    setMenuOpen(false);
    setSubmenu(null);
  }

  return (
    <>
      {/* Overlay to close menu on outside click */}
      {menuOpen && (
        <div className="fixed inset-0 z-[150]" onClick={closeAll} aria-hidden />
      )}

      <div
        className={`fixed top-0 left-0 right-0 h-14 z-[200] flex items-center px-[18px] gap-3 ${
          isLight
            ? 'bg-white/[0.97] backdrop-blur-[10px] border-b border-[#eee]'
            : 'bg-black'
        }`}
        style={{ height: 56 }}
        // Going anywhere through the nav bar — a tab, the logo, the menu —
        // starts the map tab's views fresh next time (lib/map-camera.ts).
        onClickCapture={(e) => {
          if ((e.target as HTMLElement).closest('a')) clearMapCameras();
        }}
      >
        {/* Logo */}
        <Link href="/" onClick={closeAll} className="flex-shrink-0 opacity-90 hover:opacity-100 transition-opacity">
          <Image
            src={isLight ? '/images/arthere-logo-dark.png' : '/images/arthere-logo-white.png'}
            alt="Art Here"
            width={120}
            height={38}
            className="h-[38px] w-auto"
            priority
          />
        </Link>

        {/* City section links — the city name goes home, the tabs go to the
            sections. Pushed to the right, next to the menu, so the logo
            stands alone on the left. Everything is centred on the bar, with
            the Bebas city name nudged down (its caps sit high in the em box)
            so its ink centre lands on the tabs' — measured, not eyeballed.
            On phones (under the sm breakpoint) the city name is dropped —
            the four tabs alone are all that fits beside the logo and menu. */}
        {cityNav && (
          <nav className="hidden sm:flex items-center gap-7 ml-auto mr-6 min-w-0 overflow-x-auto [scrollbar-width:none]">
            <Link
              href={cityNav.cityHref}
              className={`font-display flex-shrink-0 text-[1.35rem] leading-none tracking-[0.05em] no-underline transition-opacity hover:opacity-60 hidden sm:block ${
                isLight ? 'text-[#1a1a1a]' : 'text-white'
              }`}
            >
              <span className="relative top-[0.13em]">{cityNav.cityLabel}</span>
            </Link>
            {cityNav.tabs.map(tab => {
              // Tabs may carry a query (artwork's ?browse); active is by path.
              const isActive = pathname === tab.href.split('?')[0];
              return (
                <Link
                  key={tab.label}
                  href={tab.href}
                  className={`flex-shrink-0 no-underline text-[0.88rem] leading-none font-light tracking-[0.01em] pb-[3px] mt-[3.5px] transition-colors duration-200 border-b-[1.5px] border-transparent ${
                    isLight
                      ? 'text-[#1a1a1a]/55 hover:text-[#1a1a1a] hover:border-[#1a1a1a]/60'
                      : 'text-white/55 hover:text-white hover:border-white/60'
                  }`}
                  style={
                    isActive
                      ? isLight
                        ? { color: '#1a1a1a', borderColor: 'rgba(26,26,26,0.6)' }
                        : { color: '#fff', borderColor: 'rgba(255,255,255,0.6)' }
                      : undefined
                  }
                >
                  {tab.label}
                </Link>
              );
            })}
          </nav>
        )}

        {/* Phones: the city name sits beside the menu; the section tabs get
            their own bar underneath (below). */}
        {cityNav && (
          <Link
            href={cityNav.cityHref}
            onClick={closeAll}
            className={`sm:hidden ml-auto font-display flex-shrink-0 text-[1.2rem] leading-none tracking-[0.05em] no-underline ${
              isLight ? 'text-[#1a1a1a]' : 'text-white'
            }`}
          >
            <span className="relative top-[0.13em]">{cityNav.cityLabel}</span>
          </Link>
        )}

        {/* Hamburger menu */}
        <div className={`relative flex-shrink-0 z-[210]${cityNav ? ' sm:ml-0' : ' ml-auto'}`}>
          <button
            className="bg-transparent border-none cursor-pointer p-1 flex flex-col gap-1"
            onClick={e => { e.stopPropagation(); setMenuOpen(o => !o); if (menuOpen) setSubmenu(null); }}
            aria-label="Menu"
            aria-expanded={menuOpen}
          >
            <span
              className={`block w-[18px] h-[1.5px] transition-all duration-[250ms] ${isLight ? 'bg-[#1a1a1a]' : 'bg-white/85'}`}
              style={menuOpen ? { transform: 'translateY(5.5px) rotate(45deg)' } : undefined}
            />
            <span
              className={`block w-[18px] h-[1.5px] transition-all duration-[250ms] ${isLight ? 'bg-[#1a1a1a]' : 'bg-white/85'}`}
              style={menuOpen ? { opacity: 0 } : undefined}
            />
            <span
              className={`block w-[18px] h-[1.5px] transition-all duration-[250ms] ${isLight ? 'bg-[#1a1a1a]' : 'bg-white/85'}`}
              style={menuOpen ? { transform: 'translateY(-5.5px) rotate(-45deg)' } : undefined}
            />
          </button>

          {menuOpen && (
            <div
              className={`absolute top-[calc(100%+8px)] right-0 rounded-md min-w-[160px] ${
                isLight
                  ? 'bg-white border border-[#eee] shadow-[0_4px_20px_rgba(0,0,0,0.08)]'
                  : 'bg-[#1a1a1a] border border-[#333] shadow-[0_4px_20px_rgba(0,0,0,0.5)]'
              }`}
            >
              <Link
                href="/#about"
                className={`block px-5 py-[13px] text-[0.9rem] transition-colors ${
                  isLight
                    ? 'text-[#444] border-b border-[#f0f0f0] hover:bg-[#fafafa] hover:text-[#1a1a1a]'
                    : 'text-[#ccc] border-b border-[#222] hover:bg-[#222] hover:text-white'
                }`}
                onClick={closeAll}
              >
                About Us
              </Link>
              {/* Join Us submenu: same flyout as Cities below. */}
              <div className="relative">
                <button
                  className={`w-full flex justify-between items-center px-5 py-[13px] text-[0.9rem] transition-colors bg-transparent border-none border-b cursor-pointer font-[inherit] ${
                    isLight
                      ? 'text-[#444] border-[#f0f0f0] hover:bg-[#fafafa] hover:text-[#1a1a1a]'
                      : 'text-[#ccc] border-[#222] hover:bg-[#222] hover:text-white'
                  }`}
                  onClick={e => { e.stopPropagation(); setSubmenu(s => (s === 'join' ? null : 'join')); }}
                  aria-expanded={submenu === 'join'}
                >
                  Join Us
                  <span className={`text-[0.65rem] ${isLight ? 'text-[#ccc]' : 'text-[#555]'}`}>
                    &#9664;
                  </span>
                </button>

                {submenu === 'join' && (
                  <div
                    className={`absolute top-0 right-full mr-1 rounded-md min-w-[160px] ${
                      isLight
                        ? 'bg-white border border-[#eee] shadow-[0_4px_20px_rgba(0,0,0,0.08)]'
                        : 'bg-[#1a1a1a] border border-[#333] shadow-[0_4px_20px_rgba(0,0,0,0.5)]'
                    }`}
                  >
                    {joinLinks.map(({ label, href }) => (
                      <Link
                        key={href}
                        href={href}
                        className={`block px-5 py-[13px] text-[0.9rem] transition-colors no-underline ${
                          isLight
                            ? 'text-[#444] hover:bg-[#fafafa] hover:text-[#1a1a1a]'
                            : 'text-[#ccc] hover:bg-[#222] hover:text-white'
                        }`}
                        onClick={closeAll}
                      >
                        {label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
              {/* Cities submenu — flies out to the left of the main panel,
                  since the panel itself is anchored to the right edge of
                  the screen (a rightward flyout would run off-viewport). */}
              <div className="relative">
                <button
                  className={`w-full flex justify-between items-center px-5 py-[13px] text-[0.9rem] transition-colors bg-transparent border-none border-b cursor-pointer font-[inherit] ${
                    isLight
                      ? 'text-[#444] border-[#f0f0f0] hover:bg-[#fafafa] hover:text-[#1a1a1a]'
                      : 'text-[#ccc] border-[#222] hover:bg-[#222] hover:text-white'
                  }`}
                  onClick={e => { e.stopPropagation(); setSubmenu(s => (s === 'cities' ? null : 'cities')); }}
                  aria-expanded={submenu === 'cities'}
                >
                  Cities
                  <span className={`text-[0.65rem] ${isLight ? 'text-[#ccc]' : 'text-[#555]'}`}>
                    &#9664;
                  </span>
                </button>

                {submenu === 'cities' && (
                  <div
                    className={`absolute top-0 right-full mr-1 rounded-md min-w-[160px] ${
                      isLight
                        ? 'bg-white border border-[#eee] shadow-[0_4px_20px_rgba(0,0,0,0.08)]'
                        : 'bg-[#1a1a1a] border border-[#333] shadow-[0_4px_20px_rgba(0,0,0,0.5)]'
                    }`}
                  >
                    {cities.map(city => {
                      const label = city.displayName ?? `${city.name}${city.state ? `, ${city.state}` : ''}`;
                      return (
                        <Link
                          key={city.slug}
                          href={`/cities/${city.slug}`}
                          className={`block px-5 py-[13px] text-[0.9rem] transition-colors no-underline ${
                            isLight
                              ? 'text-[#444] hover:bg-[#fafafa] hover:text-[#1a1a1a]'
                              : 'text-[#ccc] hover:bg-[#222] hover:text-white'
                          }`}
                          onClick={closeAll}
                        >
                          {label}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
              <Link
                href="/my-art-here"
                className={`block px-5 py-[13px] text-[0.9rem] transition-colors border-b ${
                  isLight
                    ? 'text-[#444] border-[#f0f0f0] hover:bg-[#fafafa] hover:text-[#1a1a1a]'
                    : 'text-[#ccc] border-[#222] hover:bg-[#222] hover:text-white'
                }`}
                onClick={closeAll}
              >
                My Art Here
              </Link>
              <Link
                href="/stories"
                className={`block px-5 py-[13px] text-[0.9rem] transition-colors border-b ${
                  isLight
                    ? 'text-[#444] border-[#f0f0f0] hover:bg-[#fafafa] hover:text-[#1a1a1a]'
                    : 'text-[#ccc] border-[#222] hover:bg-[#222] hover:text-white'
                }`}
                onClick={closeAll}
              >
                Art Stories
              </Link>
              <Link
                href="/survey?src=nav_menu"
                className={`block px-5 py-[13px] text-[0.9rem] transition-colors ${
                  isLight
                    ? 'text-[#444] border-b border-[#f0f0f0] hover:bg-[#fafafa] hover:text-[#1a1a1a]'
                    : 'text-[#ccc] border-b border-[#222] hover:bg-[#222] hover:text-white'
                }`}
                onClick={closeAll}
              >
                Take the Survey
              </Link>
              <Link
                href="/faq"
                className={`block px-5 py-[13px] text-[0.9rem] transition-colors border-b ${
                  isLight
                    ? 'text-[#444] border-[#f0f0f0] hover:bg-[#fafafa] hover:text-[#1a1a1a]'
                    : 'text-[#ccc] border-[#222] hover:bg-[#222] hover:text-white'
                }`}
                onClick={closeAll}
              >
                FAQ
              </Link>

              <Link
                href="/contact"
                className={`block px-5 py-[13px] text-[0.9rem] transition-colors ${
                  isLight
                    ? 'text-[#444] hover:bg-[#fafafa] hover:text-[#1a1a1a]'
                    : 'text-[#ccc] hover:bg-[#222] hover:text-white'
                }`}
                onClick={closeAll}
              >
                Contact Us
              </Link>
            </div>
          )}
        </div>

      </div>

      {/* Phones: the section tabs in a bar of their own under the header. The
          page offsets that assume a 56px header (top padding, sticky bars,
          the artwork grid, the map) grow by the bar's 28px via --subnav-h. */}
      {cityNav && (
        <>
          <style>{`@media (max-width:639px){:root{--subnav-h:28px}.pt-14{padding-top:5.25rem}.sticky.top-14{top:5.25rem}}`}</style>
          <nav
            className="sm:hidden fixed top-14 left-0 right-0 h-7 z-[199] flex items-center justify-end-safe gap-3 min-[340px]:gap-5 px-3 min-[340px]:px-[18px] bg-black overflow-x-auto [scrollbar-width:none]"
            onClickCapture={(e) => {
              if ((e.target as HTMLElement).closest('a')) clearMapCameras();
            }}
          >
            {cityNav.tabs.map(tab => {
              const isActive = pathname === tab.href.split('?')[0];
              return (
                <Link
                  key={tab.label}
                  href={tab.href}
                  onClick={closeAll}
                  className="flex-shrink-0 no-underline text-[0.68rem] min-[340px]:text-[0.8rem] leading-none font-light tracking-[0.01em] pb-[2px] border-b-[1.5px] border-transparent text-[#bbb]"
                  style={isActive ? { color: '#fff', borderColor: 'rgba(255,255,255,0.7)' } : undefined}
                >
                  {tab.label}
                </Link>
              );
            })}
          </nav>
        </>
      )}
    </>
  );
}
