'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import 'maplibre-gl/dist/maplibre-gl.css';
import { PAGE_BG, STYLE_URL, simplifyBasemap } from '@/lib/map-basemap';
import { PLACE_PIN_COLOR } from '@/lib/map-regions';
import type { PlacePin } from '@/lib/place-pins';

// Close enough to read the cross streets around a single pin.
const STREET_ZOOM = 14.5;

/**
 * A small map on a place's own page with a pin at each of its addresses, in
 * the same style as the city map. The map library is only downloaded once the
 * map is about to scroll into view, so it doesn't slow the page down.
 */
export function PlaceMiniMap({
  name,
  pins,
  fullMapHref,
}: {
  name: string;
  pins: PlacePin[];
  /** The city's own map page, linked from a pill over the map's corner. */
  fullMapHref?: string;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  // Page revalidation hands over a new but equal array; only rebuild on real changes.
  const pinsKey = JSON.stringify(pins);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const places = JSON.parse(pinsKey) as PlacePin[];
    let cancelled = false;
    let cleanup = () => {};

    const build = async () => {
      const { default: maplibregl } = await import('maplibre-gl');
      if (cancelled) return;
      const map = new maplibregl.Map({
        container: box,
        style: STYLE_URL,
        center: [places[0].lng, places[0].lat],
        zoom: STREET_ZOOM,
        attributionControl: false,
        // Scrolling the page past the map must not zoom it.
        cooperativeGestures: true,
      });
      cleanup = () => map.remove();
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
      map.once('style.load', () => {
        simplifyBasemap(map, 0);
        map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left');
      });
      // The credit line opens expanded once the tiles report it; fold it to
      // its (i) button so it doesn't cover the map.
      map.once('idle', () => {
        const credit = box.querySelector('.maplibregl-ctrl-attrib');
        credit?.classList.remove('maplibregl-compact-show');
        credit?.removeAttribute('open');
      });

      // Every pin in view, and again when the box changes size (a rotated
      // phone), until the visitor moves the map themselves.
      const bounds = new maplibregl.LngLatBounds();
      places.forEach((p) => bounds.extend([p.lng, p.lat]));
      const frame = () => map.fitBounds(bounds, { padding: 56, maxZoom: STREET_ZOOM, duration: 0 });
      frame();
      map.on('resize', frame);
      map.on('movestart', (e) => {
        if (e.originalEvent) map.off('resize', frame);
      });
      box.addEventListener('click', () => map.off('resize', frame), { once: true });

      for (const p of places) {
        const dot = document.createElement('div');
        dot.setAttribute('role', 'img');
        dot.title = p.label ? `${name}, ${p.label}` : name;
        Object.assign(dot.style, {
          width: '18px',
          height: '18px',
          borderRadius: '9999px',
          background: PLACE_PIN_COLOR,
          border: '2px solid #fff',
        });
        new maplibregl.Marker({ element: dot }).setLngLat([p.lng, p.lat]).addTo(map);
        dot.setAttribute('aria-label', dot.title);
      }
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        void build();
      },
      { rootMargin: '300px' }
    );
    observer.observe(box);

    return () => {
      cancelled = true;
      observer.disconnect();
      cleanup();
    };
  }, [name, pinsKey]);

  return (
    <div className="relative">
      <div
        ref={boxRef}
        role="region"
        aria-label={`Map showing ${name}`}
        className="h-[220px] sm:h-[260px] w-full overflow-hidden rounded-md"
        style={{ background: PAGE_BG }}
      />
      {fullMapHref && (
        <Link
          href={fullMapHref}
          className="absolute bottom-3 right-3 z-10 rounded-full bg-[#bdd349] px-3 py-1.5 text-[0.75rem] font-medium leading-none text-[#1a1a1a] shadow-md transition-colors hover:bg-[#1a1a1a] hover:text-white"
        >
          See full map
        </Link>
      )}
    </div>
  );
}
