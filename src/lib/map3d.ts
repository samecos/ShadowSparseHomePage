import type {
  Map as MapLibreMap,
  SkySpecification,
  StyleSpecification
} from 'maplibre-gl';
import { site, type MapLayerId } from './site';
import type { MapStory, MapStoryTier } from './types';

export const MAP_TIERS: Record<
  MapStoryTier,
  { name: string; short: string; color: string; tint: string }
> = {
  gx: {
    name: '广西 · 钦北防',
    short: '钦北防',
    color: '#2f7e7b',
    tint: 'rgba(47, 126, 123, 0.14)'
  },
  border: {
    name: '中越边境口岸',
    short: '边境口岸',
    color: '#b68134',
    tint: 'rgba(182, 129, 52, 0.14)'
  },
  vn: {
    name: '越南跨境延伸',
    short: '越南',
    color: '#a6463d',
    tint: 'rgba(166, 70, 61, 0.14)'
  },
  default: {
    name: '日常记忆',
    short: '日常',
    color: '#3f586a',
    tint: 'rgba(63, 88, 106, 0.14)'
  }
};

export const MAP_LEVELS: Record<1 | 2 | 3, string> = {
  3: '必游核心',
  2: '重要',
  1: '小众顺路'
};

export const MAP_SKY: SkySpecification = {
  'sky-color': '#c1d5df',
  'horizon-color': '#eef2f2',
  'fog-color': '#eaf0f0',
  'fog-ground-blend': 0.56,
  'horizon-fog-blend': 0.84,
  'sky-horizon-blend': 0.52
};

export async function loadMapLibre() {
  const maplibregl = await import('maplibre-gl');
  maplibregl.setWorkerUrl(absoluteTileUrl('/map/maplibre-gl-worker.js'));
  return maplibregl;
}

export function absoluteTileUrl(pathTemplate: string): string {
  if (/^https?:\/\//i.test(pathTemplate)) return pathTemplate;
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}${pathTemplate.startsWith('/') ? pathTemplate : `/${pathTemplate}`}`;
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function storyCoords(story: MapStory): { lat: number; lng: number } | null {
  if (
    typeof story.lat === 'number' &&
    Number.isFinite(story.lat) &&
    typeof story.lng === 'number' &&
    Number.isFinite(story.lng)
  ) {
    return { lat: story.lat, lng: story.lng };
  }
  const first = story.photos[0];
  if (first && Number.isFinite(first.lat) && Number.isFinite(first.lng)) {
    return { lat: first.lat, lng: first.lng };
  }
  return null;
}

export function storyView(story: MapStory, terrain3d = true) {
  const coords = storyCoords(story);
  if (!coords) return null;
  if (story.view) {
    return {
      center: [coords.lng, coords.lat] as [number, number],
      zoom: story.view.zoom,
      bearing: terrain3d ? story.view.bearing : 0,
      pitch: terrain3d ? story.view.pitch : 0
    };
  }
  return {
    center: [coords.lng, coords.lat] as [number, number],
    zoom: 13.4,
    bearing: 0,
    pitch: terrain3d ? 50 : 0
  };
}

export function createBaseMapStyle(
  initialLayer: MapLayerId,
  options?: { terrain3d?: boolean; exaggeration?: number }
): StyleSpecification {
  const terrain3d = options?.terrain3d ?? true;
  const exaggeration = options?.exaggeration ?? site.map.defaultExaggeration;
  const terrainUrl = absoluteTileUrl(site.map.terrainTileUrl);

  const sources: StyleSpecification['sources'] = {
    'terrain-dem': {
      type: 'raster-dem',
      tiles: [terrainUrl],
      tileSize: 512,
      maxzoom: 14,
      encoding: 'mapbox'
    },
    'hillshade-dem': {
      type: 'raster-dem',
      tiles: [terrainUrl],
      tileSize: 512,
      maxzoom: 14,
      encoding: 'mapbox'
    }
  };

  const rasterLayers: StyleSpecification['layers'] = [
    {
      id: 'background',
      type: 'background',
      paint: {
        'background-color': '#e2e9eb'
      }
    },
    {
      id: 'terrain-hillshade',
      type: 'hillshade',
      source: 'hillshade-dem',
      layout: {
        visibility: initialLayer === 'base' ? 'visible' : 'none'
      },
      paint: {
        'hillshade-illumination-direction': 315,
        'hillshade-exaggeration': 0.5,
        'hillshade-shadow-color': '#2f4556',
        'hillshade-highlight-color': '#fafbfa',
        'hillshade-accent-color': '#4d6577'
      }
    }
  ];

  for (const layer of site.map.layers) {
    const sourceId = `raster-${layer.id}`;
    sources[sourceId] = {
      type: 'raster',
      tiles: [absoluteTileUrl(layer.tileUrl)],
      tileSize: 512,
      maxzoom: site.map.maxZoom,
      attribution: layer.attribution
    };

    const saturation =
      layer.id === 'satellite' ? -0.14 : layer.id === 'topo' ? -0.06 : -0.08;
    const contrast = layer.id === 'topo' ? 0.05 : 0;

    rasterLayers.push({
      id: `layer-${layer.id}`,
      type: 'raster',
      source: sourceId,
      layout: {
        visibility: layer.id === initialLayer ? 'visible' : 'none'
      },
      paint: {
        'raster-saturation': saturation,
        'raster-contrast': contrast,
        'raster-opacity': layer.id === 'base' ? 0.84 : 1,
        'raster-fade-duration': 240
      }
    });
  }

  return {
    version: 8,
    sources,
    layers: rasterLayers,
    sky: MAP_SKY,
    ...(terrain3d ? { terrain: { source: 'terrain-dem', exaggeration } } : {})
  };
}

export function applyBaseLayer(map: MapLibreMap, layerId: MapLayerId) {
  for (const layer of site.map.layers) {
    const id = `layer-${layer.id}`;
    if (map.getLayer(id)) {
      map.setLayoutProperty(id, 'visibility', layer.id === layerId ? 'visible' : 'none');
    }
  }
  if (map.getLayer('terrain-hillshade')) {
    map.setLayoutProperty(
      'terrain-hillshade',
      'visibility',
      layerId === 'base' ? 'visible' : 'none'
    );
  }
}

export function applyTerrain3d(
  map: MapLibreMap,
  enabled: boolean,
  options?: { exaggeration?: number; animate?: boolean }
) {
  const exaggeration = options?.exaggeration ?? site.map.defaultExaggeration;
  const animate = (options?.animate ?? true) && !prefersReducedMotion();

  if (enabled) {
    map.setTerrain({ source: 'terrain-dem', exaggeration });
    if (map.getPitch() < 20) {
      map.easeTo({
        pitch: site.map.defaultPitch,
        duration: animate ? 650 : 0
      });
    }
  } else {
    map.setTerrain(null);
    map.easeTo({
      pitch: 0,
      bearing: 0,
      duration: animate ? 550 : 0
    });
  }
}

export function niceScaleBar(lat: number, zoom: number): { label: string; widthPx: number } {
  const clampedLat = Math.max(-85, Math.min(85, lat));
  const mPerPx = (156543.03392 * Math.cos((clampedLat * Math.PI) / 180)) / 2 ** zoom;
  const stepsMeters = [
    10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000, 500000,
    1000000
  ];
  let chosen = stepsMeters[stepsMeters.length - 1];
  for (const step of stepsMeters) {
    if (step / Math.max(0.01, mPerPx) >= 58) {
      chosen = step;
      break;
    }
  }
  const widthPx = Math.max(32, Math.min(130, Math.round(chosen / Math.max(0.01, mPerPx))));
  const label = chosen >= 1000 ? `${chosen / 1000} km` : `${chosen} m`;
  return { label, widthPx };
}

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const map: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#039;'
    };
    return map[character] ?? character;
  });
}

export function formatWgs84(lat: number, lng: number): string {
  const ns = lat >= 0 ? 'N' : 'S';
  const ew = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(4)}°${ns}, ${Math.abs(lng).toFixed(4)}°${ew}`;
}
