import { getCachedCities } from '@/lib/cities';
import { NavBarClient, type CityEntry, type CityNav, type NavBarTheme } from './NavBarClient';

interface Props {
  activeCitySlug?: string;
  /** 'dark' (default) = black bar for the "now playing" city pages.
   *  'light' = white bar for content/directory pages. */
  theme?: NavBarTheme;
  /** Inline city section links (city name + tabs), see CityNav. */
  cityNav?: CityNav;
}

export async function NavBar({ activeCitySlug, theme, cityNav }: Props) {
  const rawCities = await getCachedCities();

  // Demo cities (slug ending "-demo", see lib/city-scope.ts) are a gated
  // preview variant of their paired real city, not a public destination —
  // same displayName as the real city, so leaving them in would just show
  // e.g. "Portland, OR" twice in this menu.
  const cities: CityEntry[] = rawCities
    .filter(c => !c.slug.endsWith('-demo'))
    .map(c => ({
      slug: c.slug,
      name: c.name,
      state: c.state,
      displayName: c.displayName,
    }));
  // Boulder has a pre-launch page (app/cities/boulder) but no City row yet;
  // once it has one, the row takes over.
  if (!cities.some(c => c.slug === 'boulder')) {
    cities.push({ slug: 'boulder', name: 'Boulder', state: 'CO', displayName: 'Boulder, CO' });
  }

  return <NavBarClient cities={cities} activeCitySlug={activeCitySlug} theme={theme} cityNav={cityNav} />;
}
