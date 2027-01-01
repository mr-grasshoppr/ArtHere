'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { ZoomControls } from '@/components/ZoomControls';
import { PAGE_BG, STYLE_URL, simplifyBasemap } from '@/lib/map-basemap';
import { REGION_COLOR, REGION_HOVER_COLOR, REGION_SELECTED_COLOR } from '@/lib/map-regions';
import boulderRegions from '@/data/boulder-regions.json';

type Region = { id: string; name: string; shortName: string; level: string; labelPoint: [number, number] };
const regions = boulderRegions as unknown as {
  attribution: string;
  features: GeoJSON.Feature<GeoJSON.MultiPolygon, Region>[];
};

// Boulder's own districts; the towns around it run off the edges.
const FRAME: [number, number, number, number] = [-105.301, 39.964, -105.16, 40.094];
const LABELS: [number, number] = [9.5, 14];
// As on Portland's overview, only highways show. Boulder is far smaller, so its
// districts fill the screen closer in; streets wait until their labels go.
const STREETS_ZOOM = LABELS[1];

/**
 * The map tab for Boulder before launch, modelled on GeoMap: the same basemap
 * and neutral shapes that light up chartreuse, Boulder's districts in place of
 * Portland's quadrants. There is nobody to pin yet, so a click on a district
 * invites artists to join.
 */
export default function BoulderMap() {
  const boxRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const selectRef = useRef<(r: Region | null) => void>(() => {});
  const [hover, setHover] = useState<{ name: string; x: number; y: number } | null>(null);
  const [selected, setSelected] = useState<Region | null>(null);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const map = new maplibregl.Map({
      container: box,
      style: STYLE_URL,
      bounds: FRAME,
      fitBoundsOptions: { padding: 24 },
      minZoom: 8,
      attributionControl: false,
    });
    mapRef.current = map;

    const labels = new Map<string, HTMLElement>();
    let hoveredId: string | undefined;
    let selectedId: string | undefined;
    const setState = (id: string | undefined, state: { hover?: boolean; selected?: boolean }) => {
      if (!id || !map.getSource('regions')) return;
      map.setFeatureState({ source: 'regions', id }, state);
      const now = map.getFeatureState({ source: 'regions', id });
      const el = labels.get(id);
      if (el) el.style.color = now.hover || now.selected ? PAGE_BG : '#ffffff';
    };
    const clearHover = () => {
      setState(hoveredId, { hover: false });
      hoveredId = undefined;
      setHover(null);
    };
    selectRef.current = (r) => {
      setState(selectedId, { selected: false });
      selectedId = r?.id;
      setState(selectedId, { selected: true });
      setSelected(r);
    };

    const syncLabels = () => {
      const zoom = map.getZoom();
      const scale = 2 ** (zoom - 11.5);
      for (const el of labels.values()) {
        const base = el.dataset.level === 'area' ? 24 : 18;
        el.style.display = zoom >= LABELS[0] && zoom < LABELS[1] ? '' : 'none';
        el.style.fontSize = `${Math.round(Math.min(Math.max(base * scale, base / 2), base * 1.4))}px`;
      }
    };

    map.once('style.load', () => {
      map.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: regions.attribution }), 'bottom-left');
      simplifyBasemap(map, STREETS_ZOOM);
      // Our own labels name the places; the basemap's would double them up.
      for (const { id } of map.getStyle().layers) if (id.startsWith('place')) map.setLayerZoomRange(id, LABELS[1], 24);

      map.addSource('regions', { type: 'geojson', data: { type: 'FeatureCollection', features: regions.features }, promoteId: 'id' });
      // Under the water and streets, as on a paper map.
      map.addLayer(
        {
          id: 'regions-fill',
          type: 'fill',
          source: 'regions',
          paint: {
            'fill-color': [
              'case',
              ['boolean', ['feature-state', 'selected'], false], REGION_SELECTED_COLOR,
              ['boolean', ['feature-state', 'hover'], false], REGION_HOVER_COLOR,
              REGION_COLOR,
            ],
            'fill-opacity': ['interpolate', ['linear'], ['zoom'], 12, 1, 15, 0.4],
          },
        },
        map.getLayer('water') ? 'water' : undefined
      );
      map.addLayer({ id: 'regions-line', type: 'line', source: 'regions', paint: { 'line-color': PAGE_BG, 'line-width': 1.5 } });

      for (const { properties: r } of regions.features) {
        const el = document.createElement('div');
        el.textContent = r.shortName;
        el.dataset.level = r.level;
        Object.assign(el.style, {
          fontFamily: 'var(--font-bebas), sans-serif',
          letterSpacing: '0.04em',
          lineHeight: '1',
          color: '#ffffff',
          pointerEvents: 'none',
          whiteSpace: 'nowrap',
          transition: 'color 120ms',
        });
        labels.set(r.id, el);
        new maplibregl.Marker({ element: el }).setLngLat(r.labelPoint).addTo(map);
      }
      syncLabels();
    });
    // The credit line opens expanded; fold it to its (i) button.
    map.once('idle', () => {
      const credit = box.querySelector('.maplibregl-ctrl-attrib');
      credit?.classList.remove('maplibregl-compact-show');
      credit?.removeAttribute('open');
    });

    map.on('zoom', syncLabels);
    map.on('movestart', clearHover);
    map.on('mousemove', 'regions-fill', (e) => {
      const r = e.features?.[0]?.properties;
      if (!r) return;
      if (hoveredId !== r.id) {
        setState(hoveredId, { hover: false });
        hoveredId = String(r.id);
        setState(hoveredId, { hover: true });
      }
      map.getCanvas().style.cursor = 'pointer';
      setHover({ name: String(r.name), x: e.originalEvent.clientX, y: e.originalEvent.clientY });
    });
    map.on('mouseleave', 'regions-fill', () => {
      map.getCanvas().style.cursor = '';
      clearHover();
    });
    map.on('click', (e) => {
      const hit = map.getLayer('regions-fill') && map.queryRenderedFeatures(e.point, { layers: ['regions-fill'] })[0];
      clearHover();
      selectRef.current(hit ? regions.features.find((f) => f.properties.id === hit.properties.id)?.properties ?? null : null);
    });

    return () => {
      mapRef.current = null;
      map.remove();
    };
  }, []);

  const reset = () => {
    selectRef.current(null);
    mapRef.current?.fitBounds(FRAME, { padding: 24, duration: 800 });
  };

  return (
    <div className="absolute inset-0">
      <div className="absolute inset-0">
        <div ref={boxRef} className="w-full h-full" />
      </div>
      <div className="absolute right-5 bottom-5 z-20">
        <ZoomControls onZoomIn={() => mapRef.current?.zoomIn()} onZoomOut={() => mapRef.current?.zoomOut()} onReset={reset} />
      </div>

      {hover && (
        <div
          className="fixed z-50 pointer-events-none bg-[#111] border border-[#222] rounded-lg px-3 py-2 shadow-[0_8px_32px_rgba(0,0,0,0.6)]"
          style={{ left: hover.x + 14, top: hover.y + 14 }}
        >
          <div className="font-heading text-[0.8rem] font-bold text-white leading-tight">{hover.name}</div>
          <div className="text-[0.68rem] text-[#888] leading-snug mt-0.5">Featured artists coming soon!</div>
        </div>
      )}

      {selected && (
        <div className="absolute top-4 right-4 z-30 w-[240px] rounded-lg border border-[#222] bg-[#111] px-4 py-3 shadow-[0_8px_32px_rgba(0,0,0,0.6)]">
          <button
            type="button"
            aria-label="Close"
            onClick={() => selectRef.current(null)}
            className="absolute top-1.5 right-1.5 w-7 h-7 text-[#999] hover:text-white cursor-pointer"
          >
            ×
          </button>
          <div className="font-heading text-[0.95rem] font-bold text-white leading-tight pr-6">{selected.name}</div>
          <p className="text-[0.8rem] text-[#aaa] leading-snug mt-1">Featured artists coming soon!</p>
          <Link href="/join/artists" className="inline-block mt-2 text-[0.8rem] text-white underline underline-offset-[3px] hover:text-[#f96a9b]">
            {selected.name} artist? Join now
          </Link>
        </div>
      )}
    </div>
  );
}
