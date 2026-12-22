import { DEFAULT_OBJECT_POSITION, PLACE_HERO_OBJECT_POSITION } from '@/lib/focal-style';
import Link from 'next/link';
import type { CSSProperties } from 'react';
import type { Place, ArtistPlace, Artist, PlaceLink, PlaceListedArtist, PlaceLocation, PlaceRelationship } from '@prisma/client';
import { NavBar } from '@/components/NavBar';
import { cityNavFor } from '@/lib/city-nav';
import { SiteFooter } from '@/components/SiteFooter';
import { TechSupportLink } from '@/components/TechSupportLink';
import { FadeImage } from '@/components/FadeImage';
import { PlaceMiniMap } from '@/components/PlaceMiniMap';
import { miniMapPins } from '@/lib/place-pins';
import { PhotoCredit } from '@/components/PhotoCredit';
import { Lightbox } from '@/components/Lightbox';
import { PLACE_RELATIONSHIP_ORDER, RELATIONSHIP_LABELS, linkTypeLabel } from '@/lib/artist-options';
import { EventCard } from '@/components/EventCard';
import { EventCarouselTile } from '@/components/EventCarouselTile';
import type { PublicEvent } from '@/lib/event-queries';

export type PlaceWithArtists = Place & {
  artists: (ArtistPlace & { artist: Artist })[];
  links: PlaceLink[];
  listedArtists: PlaceListedArtist[];
  locations: PlaceLocation[];
};

interface Props {
  place: PlaceWithArtists;
  /** When set, in-app links stay inside the /cities/<slug>/… tree. */
  citySlug?: string;
  cityDisplayName: string;
  /** url → object-position string, from auto-detected image focal points. */
  focals?: Map<string, CSSProperties>;
  /** Self-service "view my page" mode — swaps site nav/footer for a minimal
   *  bar back to the editor, so an org previewing their own page isn't one
   *  click away from browsing the rest of the site. */
  preview?: boolean;
  /** Upcoming published events at this place. */
  events?: PublicEvent[];
  /** Upcoming + past events for the bottom-of-page carousel (always shown). */
  carouselEvents?: PublicEvent[];
}

/**
 * Full place page body — shared by /places/[slug] and
 * /cities/[slug]/places/[placeSlug] so the two routes can't drift apart.
 */
export function PlaceProfilePage({ place, citySlug, cityDisplayName, focals, preview, events, carouselEvents }: Props) {
  const pins = miniMapPins(place);
  const metaParts = [place.neighborhood].filter(Boolean) as string[];
  // Auto-detected focal point per image, falling back to center.
  const styleOf = (url: string, fallback: CSSProperties = { objectPosition: DEFAULT_OBJECT_POSITION }) =>
    focals?.get(url) ?? fallback;

  const artistHref = (slug: string) =>
    citySlug ? `/cities/${citySlug}/artists/${slug}` : `/artists/${slug}`;
  const communityHref = citySlug ? `/cities/${citySlug}/community` : null;
  // Only artists with an Art Here profile appear: each connected themselves
  // and confirmed how they relate to the place. Names a place has typed in
  // stay in its editor (and are never shown here) until the artist joins.
  // A title the place or artist wrote (e.g. "Founder") replaces the default
  // label for any relationship.
  const affiliation = (relationship: PlaceRelationship, custom: string | null) =>
    custom?.trim() || (relationship === 'OTHER' ? null : relationship === 'IN_SHOP' ? 'In shop' : RELATIONSHIP_LABELS[relationship]);
  // An artist can hold several roles here (student, then member, then
  // instructor…): one tile, with every role listed under the name.
  const artistEntries = (() => {
    const byArtist = new Map<string, { key: string; name: string; artist: Artist; labels: string[] }>();
    for (const relationship of PLACE_RELATIONSHIP_ORDER) {
      for (const rel of place.artists.filter(r => r.relationship === relationship)) {
        const entry = byArtist.get(rel.artist.id) ?? { key: `l-${rel.artist.id}`, name: rel.artist.name, artist: rel.artist, labels: [] };
        const label = affiliation(relationship, rel.relationshipLabel);
        if (label && !entry.labels.includes(label)) entry.labels.push(label);
        byArtist.set(rel.artist.id, entry);
      }
    }
    return [...byArtist.values()].map(e => ({ ...e, label: e.labels.join(' · ') || null }));
  })();
  const linkCls =
    'text-[#999] underline underline-offset-4 decoration-[#ddd] hover:text-[#1a1a1a] hover:decoration-[#aaa] transition-colors';

  return (
    <div className="min-h-screen bg-white text-[#1a1a1a] pt-14">
      {preview ? (
        <div className="sticky top-0 z-50 flex items-center justify-between gap-3 bg-[#1a1a1a] text-white text-sm px-5 py-3">
          <span>Previewing your page</span>
          <Link href="/place/edit" className="underline underline-offset-2 hover:no-underline flex-shrink-0">
            ← Back to editor
          </Link>
        </div>
      ) : (
        <NavBar
          activeCitySlug={citySlug}
          theme="light"
          cityNav={citySlug ? cityNavFor(citySlug, cityDisplayName) : undefined}
        />
      )}

      {!place.inDirectory && (
        <div className="bg-[#f062a4]/10 border-b border-[#f062a4]/25 text-[#a84573] text-[0.82rem] text-center py-2 px-4">
          Preview: not yet live in the Community directory.
        </div>
      )}

      {/* Hero image — fixed 21:9 aspect (not viewport-relative height) so the
          crop framed in the admin/self-service editor, which previews the
          same 21:9 ratio, actually matches what renders here. */}
      {place.heroImageUrl && (
        <section className="relative w-full aspect-[21/9] max-h-[420px] min-h-[200px] overflow-hidden bg-[#f4f4f0]">
          <Lightbox src={place.heroImageUrl} alt={place.name} trackKind="place_photo">
            <FadeImage
              src={place.heroImageUrl}
              alt={place.name}
              fill
              sizes="100vw"
              className="object-cover"
              style={styleOf(place.heroImageUrl, { objectPosition: PLACE_HERO_OBJECT_POSITION })}
              priority
            />
          </Lightbox>
        </section>
      )}

      {/* Identity block */}
      <div className="max-w-[980px] mx-auto px-5 sm:px-10 pt-10">
        <h1 className="font-heading text-[1.35rem] sm:text-[1.6rem] font-bold tracking-[-0.01em] leading-tight mb-1.5">
          {place.name}
        </h1>
        {metaParts.length > 0 && (
          <div className="text-[0.88rem] text-[#888] font-light">{metaParts.join(' · ')}</div>
        )}
      </div>

      {/* Description + quote + links — full content width, so the text edges line up with the photo row below */}
      {(place.description || place.quote || place.links.length > 0) && (
        <section className="max-w-[980px] mx-auto px-5 sm:px-10 pt-7 pb-10">
          <div className="text-[1.05rem] text-[#444] font-light leading-[1.8]">
            {place.quote && (
              <blockquote className="italic border-l-2 border-[#ccc] pl-5 mb-[18px] text-[#888] text-[0.92rem]">
                &ldquo;{place.quote}&rdquo;
                {place.quoteAttribution && (
                  <footer className="not-italic mt-1.5 text-[#aaa]">{place.quoteAttribution}</footer>
                )}
              </blockquote>
            )}
            {place.description && <p className="mb-[18px]">{place.description}</p>}
            {place.links.length > 0 && (
              <p className="text-[#999] text-[0.9rem] text-right">
                <span className="mr-3 text-black italic">Learn more <span aria-hidden="true">→</span></span>
                {place.links.map((link, i) => (
                  <span key={link.id}>
                    {i > 0 && ' · '}
                    <a href={link.url} target="_blank" rel="noopener noreferrer" className={linkCls}>
                      {link.label ?? linkTypeLabel(link.type)}
                    </a>
                  </span>
                ))}
              </p>
            )}
          </div>
        </section>
      )}

      {/* Gallery */}
      {place.galleryImages.length > 0 && (
        <div className="max-w-[980px] mx-auto px-5 sm:px-10 pb-10 grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-2.5">
          {place.galleryImages.map((url, i) => (
            <div
              key={url}
              className="relative aspect-square overflow-hidden rounded-md bg-[#f4f4f0] group"
            >
              <Lightbox src={url} alt={`${place.name} photo ${i + 1}`} trackKind="place_photo">
                <FadeImage
                  src={url}
                  alt={`${place.name} photo ${i + 1}`}
                  fill
                  sizes="(max-width: 640px) 100vw, 33vw"
                  className="object-cover group-hover:scale-[1.03]"
                  style={styleOf(url)}
                />
              </Lightbox>
            </div>
          ))}
        </div>
      )}

      {/* One attribution note under all the photos */}
      {(place.heroImageUrl || place.galleryImages.length > 0) && (
        <div className={`max-w-[980px] mx-auto px-5 sm:px-10 pb-10 ${place.galleryImages.length > 0 ? '-mt-7' : 'pt-3'}`}>
          <PhotoCredit name={place.name} />
        </div>
      )}

      {/* Mini-map: only for places with an exact address that show on the city map */}
      {pins.length > 0 && (
        <section className="max-w-[980px] mx-auto px-5 sm:px-10 pb-10">
          <div className="text-[0.82rem] font-medium uppercase tracking-[0.18em] text-[#555] mb-4">
            {pins.length > 1 ? 'Locations' : 'Location'}
          </div>
          <PlaceMiniMap
            name={place.name}
            pins={pins}
            fullMapHref={citySlug ? `/cities/${citySlug}/map` : undefined}
          />
        </section>
      )}

      {/* Events — plain upcoming grid, or the upcoming + past carousel when available */}
      {!(carouselEvents && carouselEvents.length > 0) && events && events.length > 0 && (
        <section className="bg-[#f7f6f3] mt-10">
          <div className="max-w-[980px] mx-auto px-5 sm:px-10 pt-4 pb-10">
            <div className="text-[0.82rem] font-medium uppercase tracking-[0.18em] text-[#555] mb-8">Upcoming happenings</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-8">
              {events.map(e => (
                <EventCard key={e.id} event={e} />
              ))}
            </div>
          </div>
        </section>
      )}

      {carouselEvents && carouselEvents.length > 0 && (
        <section className="bg-[#f7f6f3] mt-10">
          <div className="max-w-[980px] mx-auto px-5 sm:px-10 pt-4 pb-10">
            <div className="text-[0.82rem] font-medium uppercase tracking-[0.18em] text-[#555] mb-8">Happenings</div>
            <div className="flex flex-col gap-3">
              {carouselEvents.slice(0, 6).map(e => (
                <EventCarouselTile key={e.id} event={e} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Artists here — artists with a profile, each with how they confirmed their connection to the place */}
      {artistEntries.length > 0 && (
        <section className="max-w-[980px] mx-auto px-5 sm:px-10 pt-4 pb-10">
          <div className="text-[0.82rem] font-medium uppercase tracking-[0.18em] text-[#555] mb-8">Artists here</div>
          <div className="flex flex-wrap gap-x-6 gap-y-6 items-start">
              {artistEntries.flatMap(e => {
                const photo = e.artist.bioPhotoUrl ?? e.artist.heroImageUrl;
                return [
                  <Link
                    key={e.key}
                    href={artistHref(e.artist.slug)}
                    className="group flex flex-col items-center w-[104px] text-center"
                  >
                    <span className="relative block w-[84px] h-[84px] rounded-full overflow-hidden bg-[#f4f4f0]">
                      {photo && (
                        <FadeImage
                          src={photo}
                          alt={e.name}
                          fill
                          sizes="84px"
                          className="object-cover group-hover:scale-[1.05]"
                          style={styleOf(photo)}
                        />
                      )}
                    </span>
                    <span className="mt-1.5 text-[0.75rem] text-[#666] leading-snug group-hover:text-[#1a1a1a] transition-colors">
                      {e.name}
                    </span>
                    {e.label && <span className="text-[0.68rem] text-[#bbb] font-light leading-snug">{e.label}</span>}
                  </Link>,
                ];
              })}
          </div>
        </section>
      )}

      {!preview && communityHref && (
        <Link
          href={communityHref}
          className="inline-block mx-5 sm:ml-10 my-10 text-[#888] text-[0.88rem] no-underline hover:text-[#1a1a1a] transition-colors"
        >
          ← {cityDisplayName} Places
        </Link>
      )}

      {!preview && <SiteFooter />}
      <TechSupportLink />
    </div>
  );
}
