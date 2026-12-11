'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import type { Map as MapLibreMap, MapMouseEvent, Marker } from 'maplibre-gl';
import {
  ChevronLeftIcon,
  HomeIcon,
  MapPinIcon,
  MinusIcon,
  MoveIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  SkipBackIcon,
  SkipForwardIcon
} from '@/components/icons';
import { readPhotoExif } from '@/lib/exif';
import { formatDate } from '@/lib/format';
import {
  applyBaseLayer,
  applyTerrain3d,
  createBaseMapStyle,
  escapeHtml,
  loadMapLibre,
  MAP_TIERS,
  niceScaleBar,
  prefersReducedMotion,
  storyCoords,
  storyView
} from '@/lib/map3d';
import { site, type MapLayerId } from '@/lib/site';
import type { MapStory, MapStoryTier, MapStoryView, Photo } from '@/lib/types';
import { useAdminSession } from '@/lib/use-admin-session';
import {
  MapDetailPanel,
  type DraftPlacement,
  type DraftStoryForm,
  type GeotaggedPhoto
} from './map-detail-panel';
import styles from './map.module.css';

type ScopeId = 'all' | 'guinan' | 'memory';
type TourPhase = 'idle' | 'fly' | 'dwell';

interface PinLabelEntry {
  id: string;
  el: HTMLElement;
  priority: number;
  order: number;
}

const GUINAN_COLLECTION = '桂南山海 · 中越跨境';
const TOUR_DWELL_SECONDS = 9;
const TIER_ORDER: MapStoryTier[] = ['gx', 'border', 'vn'];

function makePhotoId() {
  return `photo_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

function defaultDraftForm(scope: ScopeId): DraftStoryForm {
  return {
    title: '',
    subtitle: '',
    note: '',
    date: new Date().toISOString().slice(0, 10),
    locationName: '',
    collection: scope === 'guinan' ? GUINAN_COLLECTION : '',
    tier: scope === 'guinan' ? 'gx' : '',
    level: scope === 'guinan' ? '2' : ''
  };
}

export function MapExperience({
  initialStories,
  initialPhotos
}: {
  initialStories: MapStory[];
  initialPhotos: Photo[];
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const storyListRef = useRef<HTMLUListElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const maplibreRef = useRef<typeof import('maplibre-gl') | null>(null);
  const markersRef = useRef<Marker[]>([]);
  const ferryMarkersRef = useRef<Marker[]>([]);
  const pinLabelsRef = useRef<PinLabelEntry[]>([]);
  const compassNeedleRef = useRef<SVGGElement | null>(null);
  const activeProgressFillRef = useRef<HTMLElement | null>(null);
  const labelRafRef = useRef<number | null>(null);

  const [ready, setReady] = useState(false);
  const [listOpen, setListOpen] = useState(true);
  const [scope, setScope] = useState<ScopeId>('all');
  const [stories, setStories] = useState(initialStories);
  const [photos, setPhotos] = useState(initialPhotos);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedPhotoId, setSelectedPhotoId] = useState<string | null>(null);
  const [activeMapLayerId, setActiveMapLayerId] = useState<MapLayerId>(site.map.defaultLayer);
  const [terrain3d, setTerrain3d] = useState(true);
  const [scaleInfo, setScaleInfo] = useState({ label: '50 km', widthPx: 72 });
  const [pitchSteep, setPitchSteep] = useState(true);

  const [playing, setPlaying] = useState(false);
  const [tourSpeed, setTourSpeed] = useState<0.5 | 1 | 2>(1);

  const [placing, setPlacing] = useState(false);
  const [draft, setDraft] = useState<DraftPlacement | null>(null);
  const [draftImage, setDraftImage] = useState<string | null>(null);
  const [draftCamera, setDraftCamera] = useState('');
  const [draftForm, setDraftForm] = useState<DraftStoryForm>(() => defaultDraftForm('all'));

  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const { admin } = useAdminSession();

  const placingRef = useRef(false);
  const playingRef = useRef(false);
  const tourSpeedRef = useRef(tourSpeed);
  const tourPhaseRef = useRef<TourPhase>('idle');
  const startingFlightRef = useRef(false);
  const dwellRef = useRef(0);
  const terrain3dRef = useRef(terrain3d);
  const initialViewAppliedRef = useRef(false);

  const guinanStories = useMemo(
    () =>
      stories
        .filter((story) => Boolean(story.collection))
        .sort((a, b) => (a.order ?? 999) - (b.order ?? 999)),
    [stories]
  );

  const memoryStories = useMemo(
    () =>
      stories
        .filter((story) => !story.collection)
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    [stories]
  );

  const geotaggedPhotos = useMemo(
    () =>
      photos.filter(
        (photo): photo is GeotaggedPhoto =>
          typeof photo.lat === 'number' &&
          Number.isFinite(photo.lat) &&
          typeof photo.lng === 'number' &&
          Number.isFinite(photo.lng)
      ),
    [photos]
  );

  const visibleStories = useMemo(() => {
    if (scope === 'guinan') return guinanStories;
    if (scope === 'memory') return memoryStories;
    return [...guinanStories, ...memoryStories];
  }, [guinanStories, memoryStories, scope]);

  const visiblePhotos = useMemo(() => {
    if (scope === 'guinan') return [];
    return geotaggedPhotos;
  }, [geotaggedPhotos, scope]);

  const selectedStory = useMemo(
    () => stories.find((story) => story.id === selectedId) ?? null,
    [selectedId, stories]
  );

  const selectedPhoto = useMemo(
    () => geotaggedPhotos.find((photo) => photo.id === selectedPhotoId) ?? null,
    [geotaggedPhotos, selectedPhotoId]
  );

  const tourIndex = useMemo(
    () => (selectedId ? visibleStories.findIndex((story) => story.id === selectedId) : -1),
    [selectedId, visibleStories]
  );

  const visibleStoriesRef = useRef(visibleStories);
  const selectedIdRef = useRef(selectedId);
  const listOpenRef = useRef(listOpen);

  useEffect(() => {
    placingRef.current = placing;
  }, [placing]);
  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);
  useEffect(() => {
    tourSpeedRef.current = tourSpeed;
  }, [tourSpeed]);
  useEffect(() => {
    terrain3dRef.current = terrain3d;
  }, [terrain3d]);
  useEffect(() => {
    visibleStoriesRef.current = visibleStories;
  }, [visibleStories]);
  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);
  useEffect(() => {
    listOpenRef.current = listOpen;
  }, [listOpen]);

  const getMapPadding = useCallback((hasRight: boolean) => {
    const container = containerRef.current;
    const width = container?.clientWidth ?? (typeof window !== 'undefined' ? window.innerWidth : 1280);
    const height = container?.clientHeight ?? (typeof window !== 'undefined' ? window.innerHeight : 800);
    const desktop = width > 780;
    if (!desktop) {
      return {
        top: 60,
        bottom: Math.min(180, Math.round(height * 0.3)),
        left: 24,
        right: 24
      };
    }
    const maxLeft = Math.round(width * 0.3);
    const maxRight = Math.round(width * 0.3);
    return {
      top: 72,
      bottom: 60,
      left: listOpenRef.current ? Math.min(340, maxLeft) : 52,
      right: hasRight ? Math.min(392, maxRight) : 68
    };
  }, []);

  const pauseTour = useCallback(() => {
    if (playingRef.current) {
      playingRef.current = false;
      tourPhaseRef.current = 'idle';
      dwellRef.current = 0;
      setPlaying(false);
    }
  }, []);

  const updatePinLabels = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;

    const zoom = map.getZoom();
    for (const fm of ferryMarkersRef.current) {
      fm.getElement().classList.toggle(styles.ferryLabelVisible, zoom >= 8.2);
    }

    const entries = pinLabelsRef.current;
    if (entries.length === 0) return;

    const sorted = [...entries].sort((a, b) => b.priority - a.priority || a.order - b.order);
    const placed: Array<[number, number, number, number]> = [];

    for (const item of sorted) {
      const rect = item.el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;

      const box: [number, number, number, number] = [
        rect.left - 8,
        rect.top - 6,
        rect.right + 8,
        rect.bottom + 6
      ];

      let overlap = false;
      for (const other of placed) {
        if (box[0] < other[2] && box[2] > other[0] && box[1] < other[3] && box[3] > other[1]) {
          overlap = true;
          break;
        }
      }

      if (overlap && item.id !== selectedIdRef.current) {
        item.el.classList.add(styles.pinLabelHidden);
      } else {
        item.el.classList.remove(styles.pinLabelHidden);
        placed.push(box);
      }
    }
  }, []);

  const scheduleLabelUpdate = useCallback(() => {
    if (labelRafRef.current !== null) return;
    labelRafRef.current = window.requestAnimationFrame(() => {
      labelRafRef.current = null;
      updatePinLabels();
    });
  }, [updatePinLabels]);

  const flyToStory = useCallback(
    (story: MapStory, options?: { forTour?: boolean; instant?: boolean }) => {
      const map = mapRef.current;
      const view = storyView(story, terrain3dRef.current);
      setDraft(null);
      setSelectedPhotoId(null);
      setSelectedId(story.id);

      if (!map || !view) return;

      const padding = getMapPadding(true);
      const reduced = prefersReducedMotion() || options?.instant;

      if (options?.forTour) {
        tourPhaseRef.current = 'fly';
        dwellRef.current = 0;
      }

      if (reduced) {
        startingFlightRef.current = true;
        map.jumpTo({
          center: view.center,
          zoom: view.zoom,
          bearing: view.bearing,
          pitch: view.pitch,
          padding
        });
        startingFlightRef.current = false;
        if (options?.forTour) {
          tourPhaseRef.current = 'dwell';
          dwellRef.current = 0;
        }
        return;
      }

      startingFlightRef.current = true;
      map.flyTo({
        center: view.center,
        zoom: view.zoom,
        bearing: view.bearing,
        pitch: view.pitch,
        padding,
        duration: options?.forTour ? 2200 : 1450,
        curve: 1.32,
        essential: true
      });
      startingFlightRef.current = false;
    },
    [getMapPadding]
  );

  const flyToOverview = useCallback(
    (targetScope: ScopeId = scope, instant = false, hasRightOverride?: boolean) => {
      const map = mapRef.current;
      const maplibregl = maplibreRef.current;
      if (!map || !maplibregl) return;

      const list =
        targetScope === 'guinan'
          ? guinanStories
          : targetScope === 'memory'
            ? memoryStories
            : [...guinanStories, ...memoryStories];

      const points: [number, number][] = [];
      for (const s of list) {
        if (s.photos.length > 0) {
          for (const p of s.photos) points.push([p.lng, p.lat]);
        } else {
          const c = storyCoords(s);
          if (c) points.push([c.lng, c.lat]);
        }
      }
      if (targetScope !== 'guinan') {
        for (const p of geotaggedPhotos) points.push([p.lng, p.lat]);
      }

      if (points.length === 0) return;

      const bounds = new maplibregl.LngLatBounds(points[0], points[0]);
      for (const pt of points) bounds.extend(pt);

      const hasRight = hasRightOverride ?? Boolean(selectedIdRef.current || selectedPhotoId);
      const padding = getMapPadding(hasRight);
      const reduced = prefersReducedMotion() || instant;
      const targetPitch = terrain3dRef.current ? (targetScope === 'all' ? 36 : 44) : 0;
      const maxZoom = targetScope === 'memory' ? 12.6 : 11.2;

      const camera = map.cameraForBounds(bounds, { padding, maxZoom });
      if (camera && camera.center) {
        map.flyTo({
          center: camera.center,
          zoom: camera.zoom ?? maxZoom,
          pitch: targetPitch,
          bearing: 0,
          padding,
          duration: reduced ? 0 : 1250,
          curve: 1.32,
          essential: true
        });
      } else {
        map.flyTo({
          center: bounds.getCenter(),
          zoom: targetScope === 'memory' ? 11.8 : 6.4,
          pitch: targetPitch,
          bearing: 0,
          padding,
          duration: reduced ? 0 : 1250
        });
      }
    },
    [geotaggedPhotos, getMapPadding, guinanStories, memoryStories, scope, selectedPhotoId]
  );

  // Initialize MapLibre GL 3D engine
  useEffect(() => {
    let cancelled = false;

    async function initialize() {
      const maplibregl = await loadMapLibre();
      if (cancelled || containerRef.current === null) return;

      maplibreRef.current = maplibregl;
      const map = new maplibregl.Map({
        container: containerRef.current,
        style: createBaseMapStyle(site.map.defaultLayer, { terrain3d: true }),
        center: [113.5, 25.5],
        zoom: 5.2,
        minZoom: site.map.minZoom,
        maxZoom: site.map.maxZoom,
        maxPitch: 70,
        pitch: 42,
        bearing: 0,
        attributionControl: false,
        dragRotate: true,
        touchPitch: true
      });

      map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');

      map.on('click', (event: MapMouseEvent) => {
        if (placingRef.current) {
          setDraft({ lat: event.lngLat.lat, lng: event.lngLat.lng });
          setPlacing(false);
          return;
        }
        pauseTour();
        setSelectedId(null);
        setSelectedPhotoId(null);
      });

      const handleUserGesture = (event: { originalEvent?: Event }) => {
        if (event.originalEvent) pauseTour();
      };
      map.on('dragstart', handleUserGesture);
      map.on('wheel', handleUserGesture);
      map.on('rotatestart', handleUserGesture);
      map.on('pitchstart', handleUserGesture);

      map.on('moveend', () => {
        if (!startingFlightRef.current && playingRef.current && tourPhaseRef.current === 'fly') {
          tourPhaseRef.current = 'dwell';
          dwellRef.current = 0;
        }
      });

      map.on('move', () => {
        const bearing = map.getBearing();
        if (compassNeedleRef.current) {
          compassNeedleRef.current.setAttribute('transform', `rotate(${(-bearing).toFixed(1)})`);
        }
        const center = map.getCenter();
        const nextScale = niceScaleBar(center.lat, map.getZoom());
        setScaleInfo((prev) =>
          prev.label === nextScale.label && prev.widthPx === nextScale.widthPx ? prev : nextScale
        );
        setPitchSteep(map.getPitch() >= 38);
        scheduleLabelUpdate();
      });

      map.on('load', async () => {
        if (cancelled) return;

        // Load Guinan-Vietnam border & ferry vector overlays
        try {
          const response = await fetch('/map/guinan-overlays.json');
          if (response.ok && !cancelled) {
            const overlays = (await response.json()) as {
              borders: GeoJSON.FeatureCollection;
              ferries: GeoJSON.FeatureCollection;
              ferryLabels: GeoJSON.FeatureCollection;
            };

            map.addSource('guinan-borders', { type: 'geojson', data: overlays.borders });
            map.addLayer({
              id: 'guinan-border-casing',
              type: 'line',
              source: 'guinan-borders',
              layout: { 'line-cap': 'round', 'line-join': 'round' },
              paint: {
                'line-color': 'rgba(250, 251, 250, 0.85)',
                'line-width': 4
              }
            });
            map.addLayer({
              id: 'guinan-border-line',
              type: 'line',
              source: 'guinan-borders',
              layout: { 'line-cap': 'round', 'line-join': 'round' },
              paint: {
                'line-color': '#a6463d',
                'line-width': 2,
                'line-dasharray': [4, 2, 1, 2],
                'line-opacity': 0.92
              }
            });

            map.addSource('guinan-ferries', { type: 'geojson', data: overlays.ferries });
            map.addLayer({
              id: 'guinan-ferries-line',
              type: 'line',
              source: 'guinan-ferries',
              layout: { 'line-cap': 'round', 'line-join': 'round' },
              paint: {
                'line-color':
                  site.map.defaultLayer === 'satellite' ? 'rgba(255,255,255,0.88)' : '#3f586a',
                'line-width': 1.6,
                'line-dasharray': [2.5, 2.5],
                'line-opacity': 0.84
              }
            });

            // Ferry route floating labels
            const createdFerryMarkers: Marker[] = [];
            for (const feature of overlays.ferryLabels.features) {
              if (feature.geometry.type !== 'Point') continue;
              const name = String(feature.properties?.name ?? '');
              const el = document.createElement('div');
              el.className = styles.ferryLabel;
              el.innerHTML = `<span>${escapeHtml(name)}</span>`;
              const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
                .setLngLat(feature.geometry.coordinates as [number, number])
                .addTo(map);
              createdFerryMarkers.push(marker);
            }
            ferryMarkersRef.current = createdFerryMarkers;
          }
        } catch {
          // Overlays are optional visual enhancement
        }

        setReady(true);
      });

      mapRef.current = map;
    }

    initialize();

    return () => {
      cancelled = true;
      if (labelRafRef.current !== null) window.cancelAnimationFrame(labelRafRef.current);
      markersRef.current.forEach((marker) => marker.remove());
      markersRef.current = [];
      ferryMarkersRef.current.forEach((marker) => marker.remove());
      ferryMarkersRef.current = [];
      mapRef.current?.remove();
      mapRef.current = null;
      maplibreRef.current = null;
    };
  }, [pauseTour, scheduleLabelUpdate]);

  // Switch basemap instantly without reloading terrain or markers
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    applyBaseLayer(map, activeMapLayerId);
    if (map.getLayer('guinan-ferries-line')) {
      map.setPaintProperty(
        'guinan-ferries-line',
        'line-color',
        activeMapLayerId === 'satellite' ? 'rgba(255,255,255,0.88)' : '#3f586a'
      );
    }
  }, [activeMapLayerId, ready]);

  // Toggle 3D terrain elevation
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    applyTerrain3d(map, terrain3d);
  }, [ready, terrain3d]);

  // Initial overview framing & URL query param support (?scope=guinan&stop=...)
  useEffect(() => {
    if (!ready || initialViewAppliedRef.current) return;
    initialViewAppliedRef.current = true;

    const params = new URLSearchParams(window.location.search);
    const paramScope = params.get('scope');
    const paramStop = params.get('stop');

    if (paramScope === 'guinan' || paramScope === 'memory' || paramScope === 'all') {
      setScope(paramScope);
    }

    if (paramStop) {
      const target = stories.find(
        (story) => story.id === paramStop || story.id === `story_gn_${paramStop}`
      );
      if (target) {
        if (target.collection) setScope('guinan');
        flyToStory(target, { instant: true });
        return;
      }
    }

    const startScope: ScopeId =
      paramScope === 'guinan' || paramScope === 'memory' ? paramScope : 'all';
    flyToOverview(startScope, true);
  }, [flyToOverview, flyToStory, ready, stories]);

  // Auto-tour rAF loop (smooth orbital drift + dwell progress + next stop)
  useEffect(() => {
    if (!playing) {
      if (activeProgressFillRef.current) {
        activeProgressFillRef.current.style.transform = 'scaleX(0)';
      }
      return;
    }

    let rafId = 0;
    let last = performance.now();

    const stepFrame = (now: number) => {
      rafId = window.requestAnimationFrame(stepFrame);
      const dt = Math.min(0.25, Math.max(0, (now - last) / 1000));
      last = now;

      if (!playingRef.current) return;

      if (tourPhaseRef.current === 'dwell') {
        dwellRef.current += dt * tourSpeedRef.current;
        const frac = Math.min(1, Math.max(0, dwellRef.current / TOUR_DWELL_SECONDS));
        if (activeProgressFillRef.current) {
          activeProgressFillRef.current.style.transform = `scaleX(${frac.toFixed(3)})`;
        }

        const map = mapRef.current;
        if (map && terrain3dRef.current && !prefersReducedMotion()) {
          map.jumpTo({ bearing: map.getBearing() + dt * 1.45 * tourSpeedRef.current });
        }

        if (dwellRef.current >= TOUR_DWELL_SECONDS) {
          const list = visibleStoriesRef.current;
          if (list.length > 0) {
            const idx = list.findIndex((item) => item.id === selectedIdRef.current);
            const next = list[(idx + 1 + list.length) % list.length];
            flyToStory(next, { forTour: true });
          }
        }
      }
    };

    rafId = window.requestAnimationFrame(stepFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [flyToStory, playing]);

  const togglePlaying = useCallback(() => {
    if (playingRef.current) {
      pauseTour();
      return;
    }
    const list = visibleStoriesRef.current;
    if (list.length === 0) return;

    playingRef.current = true;
    setPlaying(true);

    const current = list.find((story) => story.id === selectedIdRef.current) ?? list[0];
    flyToStory(current, { forTour: true });
  }, [flyToStory, pauseTour]);

  const stepTour = useCallback(
    (delta: number) => {
      pauseTour();
      const list = visibleStoriesRef.current;
      if (list.length === 0) return;
      const idx = list.findIndex((item) => item.id === selectedIdRef.current);
      const nextIdx =
        idx < 0 ? (delta > 0 ? 0 : list.length - 1) : (idx + delta + list.length) % list.length;
      flyToStory(list[nextIdx]);
    },
    [flyToStory, pauseTour]
  );

  // Keyboard shortcuts (Space, Left/Right, H, N, S, +, -)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && /INPUT|TEXTAREA|SELECT/.test(target.tagName)) return;

      if (event.code === 'Space') {
        event.preventDefault();
        togglePlaying();
      } else if (event.code === 'ArrowRight') {
        event.preventDefault();
        stepTour(1);
      } else if (event.code === 'ArrowLeft') {
        event.preventDefault();
        stepTour(-1);
      } else if (event.key === 'h' || event.key === 'H') {
        pauseTour();
        flyToOverview(scope);
      } else if (event.key === 'n' || event.key === 'N') {
        pauseTour();
        mapRef.current?.easeTo({ bearing: 0, duration: prefersReducedMotion() ? 0 : 500 });
      } else if (event.key === 's' || event.key === 'S') {
        setListOpen((open) => !open);
      } else if (event.key === '+' || event.key === '=') {
        pauseTour();
        mapRef.current?.zoomIn({ duration: prefersReducedMotion() ? 0 : 280 });
      } else if (event.key === '-' || event.key === '_') {
        pauseTour();
        mapRef.current?.zoomOut({ duration: prefersReducedMotion() ? 0 : 280 });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [flyToOverview, pauseTour, scope, stepTour, togglePlaying]);

  // Persistence callbacks for dragging markers
  const moveStoryPin = useCallback(
    async (storyId: string, lat: number, lng: number) => {
      if (!admin) return;
      setStories((current) =>
        current.map((story) =>
          story.id === storyId
            ? {
                ...story,
                lat,
                lng,
                photos: story.collection
                  ? story.photos.map((photo) => ({ ...photo, lat, lng }))
                  : story.photos
              }
            : story
        )
      );
      const response = await fetch(`/api/map-stories/${storyId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lat, lng })
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as { error?: string };
        setError(payload.error ?? '坐标保存失败，可能登录状态已失效。');
      }
    },
    [admin]
  );

  const moveStoryPhoto = useCallback(
    async (storyId: string, photoId: string, lat: number, lng: number) => {
      if (!admin) return;
      setStories((current) =>
        current.map((story) =>
          story.id === storyId
            ? {
                ...story,
                photos: story.photos.map((photo) =>
                  photo.id === photoId ? { ...photo, lat, lng } : photo
                )
              }
            : story
        )
      );
      const response = await fetch(`/api/map-stories/${storyId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ photo: { id: photoId, lat, lng } })
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as { error?: string };
        setError(payload.error ?? '照片位置保存失败，可能登录状态已失效。');
      }
    },
    [admin]
  );

  const moveLibraryPhoto = useCallback(
    async (photoId: string, lat: number, lng: number) => {
      if (!admin) return;
      setPhotos((current) =>
        current.map((photo) => (photo.id === photoId ? { ...photo, lat, lng } : photo))
      );
      const response = await fetch(`/api/photos/${photoId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lat, lng })
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => ({}))) as { error?: string };
        setError(payload.error ?? '图库照片位置保存失败，可能登录状态已失效。');
      }
    },
    [admin]
  );

  // Render hybrid 3D stem pins & circular photo markers on MapLibre GL
  useEffect(() => {
    const map = mapRef.current;
    const maplibregl = maplibreRef.current;
    if (!ready || !map || !maplibregl) return;

    markersRef.current.forEach((marker) => marker.remove());
    markersRef.current = [];
    pinLabelsRef.current = [];

    const created: Marker[] = [];
    const labels: PinLabelEntry[] = [];

    for (const story of visibleStories) {
      const isSelected = story.id === selectedId;
      const isStemPin = Boolean(story.tier || story.photos.length === 0);

      if (isStemPin) {
        const coords = storyCoords(story);
        if (!coords) continue;

        const tier = MAP_TIERS[story.tier ?? 'default'];
        const level = story.level ?? 2;
        const stemPx = level === 3 ? 28 : level === 2 ? 20 : 14;
        const headPx = level === 3 ? 14 : level === 2 ? 12 : 10;

        const root = document.createElement('div');
        root.className = `${styles.pinMarker} ${isSelected ? styles.pinMarkerActive : ''}`;
        root.style.setProperty('--pin-color', tier.color);
        root.style.setProperty('--pin-stem', `${stemPx}px`);
        root.style.setProperty('--pin-head', `${headPx}px`);
        root.style.zIndex = isSelected ? '20' : String(level);

        const labelEl = document.createElement('div');
        labelEl.className = styles.pinLabel;
        labelEl.innerHTML =
          (typeof story.order === 'number'
            ? `<span class="${styles.pinLabelNum}">${story.order}</span>`
            : '') + `<span>${escapeHtml(story.title)}</span>`;

        const headEl = document.createElement('div');
        headEl.className = styles.pinHead;
        const stemEl = document.createElement('div');
        stemEl.className = styles.pinStem;
        const baseEl = document.createElement('div');
        baseEl.className = styles.pinBase;
        const pulseEl = document.createElement('div');
        pulseEl.className = styles.pinPulse;

        root.append(labelEl, headEl, stemEl, baseEl, pulseEl);

        let dragged = false;
        root.addEventListener('click', (event) => {
          event.stopPropagation();
          if (dragged) {
            dragged = false;
            return;
          }
          pauseTour();
          flyToStory(story);
        });

        const marker = new maplibregl.Marker({
          element: root,
          anchor: 'bottom',
          draggable: admin
        })
          .setLngLat([coords.lng, coords.lat])
          .addTo(map);

        if (admin) {
          marker.on('dragstart', () => {
            dragged = true;
            pauseTour();
          });
          marker.on('dragend', () => {
            const pos = marker.getLngLat();
            setSelectedId(story.id);
            setSelectedPhotoId(null);
            moveStoryPin(story.id, pos.lat, pos.lng);
            window.setTimeout(() => {
              dragged = false;
            }, 60);
          });
        }

        created.push(marker);
        labels.push({
          id: story.id,
          el: labelEl,
          priority: isSelected ? 1000 : 100 + level * 10,
          order: story.order ?? 999
        });
      } else {
        const showCaption = isSelected && story.photos.length === 1;
        for (const photo of story.photos) {
          const caption = photo.caption || story.title;
          const root = document.createElement('div');
          root.className = `${styles.photoMarker} ${isSelected ? styles.photoMarkerSelected : ''} ${
            showCaption ? styles.photoMarkerShowCaption : ''
          }`;
          root.style.zIndex = isSelected ? '20' : '4';
          root.innerHTML =
            `<div class="${styles.photoMarkerInner}">` +
            `<img src="${escapeHtml(photo.url)}" alt="" />` +
            `<span class="${styles.photoMarkerCaption}">${escapeHtml(caption)}</span>` +
            `</div>` +
            `<div class="${styles.photoMarkerStem}"></div>` +
            `<div class="${styles.photoMarkerDot}"></div>`;

          let dragged = false;
          root.addEventListener('click', (event) => {
            event.stopPropagation();
            if (dragged) {
              dragged = false;
              return;
            }
            pauseTour();
            flyToStory(story);
          });

          const marker = new maplibregl.Marker({
            element: root,
            anchor: 'bottom',
            draggable: admin
          })
            .setLngLat([photo.lng, photo.lat])
            .addTo(map);

          if (admin) {
            marker.on('dragstart', () => {
              dragged = true;
              pauseTour();
            });
            marker.on('dragend', () => {
              const pos = marker.getLngLat();
              setSelectedId(story.id);
              setSelectedPhotoId(null);
              moveStoryPhoto(story.id, photo.id, pos.lat, pos.lng);
              window.setTimeout(() => {
                dragged = false;
              }, 60);
            });
          }

          created.push(marker);
        }
      }
    }

    for (const photo of visiblePhotos) {
      const isSelected = photo.id === selectedPhotoId;
      const caption = photo.title || photo.locationName || '图库照片';
      const root = document.createElement('div');
      root.className = `${styles.photoMarker} ${
        isSelected ? `${styles.photoMarkerSelected} ${styles.photoMarkerShowCaption}` : ''
      }`;
      root.style.zIndex = isSelected ? '20' : '2';
      root.innerHTML =
        `<div class="${styles.photoMarkerInner}">` +
        `<img src="${escapeHtml(photo.url)}" alt="" />` +
        `<span class="${styles.photoMarkerCaption}">${escapeHtml(caption)}</span>` +
        `</div>` +
        `<div class="${styles.photoMarkerStem}"></div>` +
        `<div class="${styles.photoMarkerDot}"></div>`;

      let dragged = false;
      root.addEventListener('click', (event) => {
        event.stopPropagation();
        if (dragged) {
          dragged = false;
          return;
        }
        pauseTour();
        setDraft(null);
        setSelectedId(null);
        setSelectedPhotoId(photo.id);
        map.flyTo({
          center: [photo.lng, photo.lat],
          zoom: Math.max(map.getZoom(), 13.4),
          pitch: terrain3dRef.current ? 48 : 0,
          padding: getMapPadding(true),
          duration: prefersReducedMotion() ? 0 : 1200
        });
      });

      const marker = new maplibregl.Marker({
        element: root,
        anchor: 'bottom',
        draggable: admin
      })
        .setLngLat([photo.lng, photo.lat])
        .addTo(map);

      if (admin) {
        marker.on('dragstart', () => {
          dragged = true;
          pauseTour();
        });
        marker.on('dragend', () => {
          const pos = marker.getLngLat();
          setSelectedId(null);
          setSelectedPhotoId(photo.id);
          moveLibraryPhoto(photo.id, pos.lat, pos.lng);
          window.setTimeout(() => {
            dragged = false;
          }, 60);
        });
      }

      created.push(marker);
    }

    if (admin && draft) {
      const el = document.createElement('div');
      el.className = styles.placingMarker;
      el.textContent = '+';
      const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat([draft.lng, draft.lat])
        .addTo(map);
      created.push(marker);
    }

    markersRef.current = created;
    pinLabelsRef.current = labels;
    scheduleLabelUpdate();
  }, [
    admin,
    draft,
    flyToStory,
    getMapPadding,
    moveLibraryPhoto,
    moveStoryPhoto,
    moveStoryPin,
    pauseTour,
    ready,
    scheduleLabelUpdate,
    selectedId,
    selectedPhotoId,
    visiblePhotos,
    visibleStories
  ]);

  // Upload & CRUD handlers
  async function uploadImage(file: File) {
    const body = new FormData();
    body.append('file', file);
    const response = await fetch('/api/upload', { method: 'POST', body });
    const payload = (await response.json()) as { data?: { url?: string }; error?: string };
    if (!response.ok || !payload.data?.url) {
      throw new Error(payload.error ?? '图片上传失败。');
    }
    return payload.data.url;
  }

  async function handleDraftUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError('');
    try {
      const [url, exif] = await Promise.all([uploadImage(file), readPhotoExif(file)]);
      setDraftImage(url);
      setDraftCamera(exif.camera ?? '');
      if (exif.shotDate) {
        setDraftForm((current) => ({ ...current, date: exif.shotDate!.slice(0, 10) }));
      }
      if (typeof exif.lat === 'number' && typeof exif.lng === 'number') {
        setDraft({ lat: exif.lat, lng: exif.lng });
        mapRef.current?.flyTo({
          center: [exif.lng, exif.lat],
          zoom: Math.max(mapRef.current.getZoom(), 12.5),
          duration: prefersReducedMotion() ? 0 : 900
        });
      }
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : '图片上传失败。');
    }
    setUploading(false);
    event.target.value = '';
  }

  async function handleCreateStory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft) return;
    setSaving(true);
    setError('');

    const map = mapRef.current;
    const currentView: MapStoryView | undefined = map
      ? {
          zoom: Number(map.getZoom().toFixed(2)),
          bearing: Number(map.getBearing().toFixed(1)),
          pitch: Number(map.getPitch().toFixed(1))
        }
      : undefined;

    const nextOrder =
      draftForm.collection.trim() === GUINAN_COLLECTION
        ? guinanStories.reduce((max, item) => Math.max(max, item.order ?? 0), 0) + 1
        : undefined;

    const response = await fetch('/api/map-stories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: draftForm.title || '未命名标记',
        subtitle: draftForm.subtitle.trim() || undefined,
        note: draftForm.note,
        date: draftForm.date,
        locationName: draftForm.locationName,
        lat: draft.lat,
        lng: draft.lng,
        tags: [],
        collection: draftForm.collection.trim() || undefined,
        order: nextOrder,
        tier: draftForm.tier || undefined,
        level: draftForm.level ? (Number(draftForm.level) as 1 | 2 | 3) : undefined,
        view: currentView,
        photos: draftImage
          ? [
              {
                id: makePhotoId(),
                url: draftImage,
                caption: draftCamera,
                lat: draft.lat,
                lng: draft.lng
              }
            ]
          : []
      })
    });
    const payload = (await response.json()) as { data?: MapStory; error?: string };

    if (!response.ok || !payload.data) {
      setError(payload.error ?? '创建失败，请先登录站长后台。');
      setSaving(false);
      return;
    }

    setStories((current) => [payload.data as MapStory, ...current]);
    setSelectedId(payload.data.id);
    setSelectedPhotoId(null);
    setDraft(null);
    setDraftForm(defaultDraftForm(scope));
    setDraftImage(null);
    setDraftCamera('');
    setSaving(false);
  }

  async function handleSaveStory(storyId: string, patch: Record<string, unknown>) {
    setSaving(true);
    setError('');
    const response = await fetch(`/api/map-stories/${storyId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch)
    });
    const payload = (await response.json()) as { data?: MapStory; error?: string };
    setSaving(false);

    if (!response.ok || !payload.data) {
      setError(payload.error ?? '保存失败，请先登录站长后台。');
      return false;
    }

    setStories((current) =>
      current.map((story) => (story.id === payload.data?.id ? payload.data : story))
    );
    return true;
  }

  async function handleAddPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file || !selectedStory) return;
    setUploading(true);
    setError('');
    try {
      const [url, exif] = await Promise.all([uploadImage(file), readPhotoExif(file)]);
      const base = storyCoords(selectedStory) ?? {
        lat: site.map.center[0],
        lng: site.map.center[1]
      };
      const hasGps = typeof exif.lat === 'number' && typeof exif.lng === 'number';
      const nextPhotos = [
        ...selectedStory.photos,
        {
          id: makePhotoId(),
          url,
          caption: exif.camera ?? '',
          lat: hasGps ? exif.lat! : base.lat,
          lng: hasGps ? exif.lng! : base.lng
        }
      ];
      const ok = await handleSaveStory(selectedStory.id, { photos: nextPhotos });
      if (!ok) throw new Error('照片添加失败。');
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : '照片添加失败。');
    }
    setUploading(false);
    event.target.value = '';
  }

  async function handleCaptionChange(photoId: string, caption: string) {
    if (!selectedStory) return;
    const nextPhotos = selectedStory.photos.map((photo) =>
      photo.id === photoId ? { ...photo, caption } : photo
    );
    await handleSaveStory(selectedStory.id, { photos: nextPhotos });
  }

  async function handleRemovePhoto(photoId: string) {
    if (!selectedStory) return;
    const nextPhotos = selectedStory.photos.filter((photo) => photo.id !== photoId);
    const coords = storyCoords(selectedStory);
    if (nextPhotos.length === 0 && !coords) return;
    await handleSaveStory(selectedStory.id, {
      photos: nextPhotos,
      ...(coords ? { lat: coords.lat, lng: coords.lng } : {})
    });
  }

  async function handleDeleteStory() {
    if (!selectedStory) return;
    if (!window.confirm(`确认删除「${selectedStory.title}」吗？`)) return;

    const response = await fetch(`/api/map-stories/${selectedStory.id}`, { method: 'DELETE' });
    if (response.ok) {
      setStories((current) => current.filter((story) => story.id !== selectedStory.id));
      setSelectedId(null);
    } else {
      const payload = (await response.json()) as { error?: string };
      setError(payload.error ?? '删除失败。');
    }
  }

  function startPlacing() {
    pauseTour();
    setError('');
    setDraft(null);
    setSelectedId(null);
    setSelectedPhotoId(null);
    setDraftCamera('');
    setDraftImage(null);
    setDraftForm(defaultDraftForm(scope));
    setPlacing(true);
  }

  function handleScopeChange(nextScope: ScopeId) {
    pauseTour();
    setScope(nextScope);
    setSelectedId(null);
    setSelectedPhotoId(null);
    if (storyListRef.current) storyListRef.current.scrollTop = 0;
    flyToOverview(nextScope, false, false);
  }

  function handleCaptureView(): MapStoryView | null {
    const map = mapRef.current;
    if (!map) return null;
    return {
      zoom: Number(map.getZoom().toFixed(2)),
      bearing: Number(map.getBearing().toFixed(1)),
      pitch: Number(map.getPitch().toFixed(1))
    };
  }

  const hasRightPanel = Boolean(
    (admin && draft) ||
      (selectedStory && draft === null) ||
      (selectedPhoto && draft === null && !selectedStory)
  );

  return (
    <div
      className={`${styles.experience} ${hasRightPanel ? styles.hasRightPanel : ''} ${
        listOpen ? styles.hasLeftPanel : ''
      }`}
    >
      <div
        ref={containerRef}
        className={`${styles.map} ${placing ? styles.placing : ''}`}
        aria-label="全球三维地图"
      />

      {/* Top center basemap + 3D toggle bar */}
      <div className={styles.topBar} role="group" aria-label="地图底图与三维切换">
        {site.map.layers.map((layer) => (
          <button
            key={layer.id}
            type="button"
            className={layer.id === activeMapLayerId ? styles.topBarActive : undefined}
            aria-pressed={layer.id === activeMapLayerId}
            onClick={() => setActiveMapLayerId(layer.id)}
          >
            {layer.label}
          </button>
        ))}
        <span className={styles.topBarDivider} aria-hidden="true" />
        <button
          type="button"
          className={`${styles.topBar3dBtn} ${terrain3d ? styles.topBar3dActive : ''}`}
          aria-pressed={terrain3d}
          title={terrain3d ? '切换为 2D 平面视图' : '开启全球 3D 地形'}
          onClick={() => setTerrain3d((current) => !current)}
        >
          {terrain3d ? '3D' : '2D'}
        </button>
      </div>

      {/* Bottom-right 3D Navigation HUD */}
      <div className={styles.navHud} aria-label="三维地图控制">
        <button
          className={styles.hudBtn}
          type="button"
          title="回到全景 (H)"
          aria-label="回到全景"
          onClick={() => {
            pauseTour();
            flyToOverview(scope);
          }}
        >
          <HomeIcon size={15} />
        </button>
        <button
          className={styles.hudBtn}
          type="button"
          title="放大 (+)"
          aria-label="放大"
          onClick={() => {
            pauseTour();
            mapRef.current?.zoomIn({ duration: prefersReducedMotion() ? 0 : 280 });
          }}
        >
          <PlusIcon size={15} />
        </button>
        <button
          className={styles.hudBtn}
          type="button"
          title="缩小 (-)"
          aria-label="缩小"
          onClick={() => {
            pauseTour();
            mapRef.current?.zoomOut({ duration: prefersReducedMotion() ? 0 : 280 });
          }}
        >
          <MinusIcon size={15} />
        </button>
        {terrain3d ? (
          <button
            className={styles.hudBtn}
            type="button"
            title="切换三维俯仰角"
            aria-label="切换三维俯仰角"
            onClick={() => {
              pauseTour();
              mapRef.current?.easeTo({
                pitch: pitchSteep ? 20 : 54,
                duration: prefersReducedMotion() ? 0 : 550
              });
            }}
          >
            {pitchSteep ? '平视' : '俯瞰'}
          </button>
        ) : null}
        <button
          className={`${styles.hudBtn} ${styles.hudBtnCompass}`}
          type="button"
          title="指北针：点击回正北 (N)"
          aria-label="指北针"
          onClick={() => {
            pauseTour();
            mapRef.current?.easeTo({ bearing: 0, duration: prefersReducedMotion() ? 0 : 500 });
          }}
        >
          <svg viewBox="-12 -12 24 24" width="20" height="20" aria-hidden="true">
            <g ref={compassNeedleRef}>
              <path d="M0 -9 L3.8 1.5 L0 0 L-3.8 1.5 Z" fill="#9e3b2e" />
              <path d="M0 9 L3.8 -1.5 L0 0 L-3.8 -1.5 Z" fill="#464e57" opacity="0.6" />
            </g>
          </svg>
        </button>
      </div>

      {/* Bottom-left dynamic scale bar + hint */}
      <div className={styles.hudBottomLeft}>
        <div className={styles.scaleChip}>
          <span className={styles.scaleBar} style={{ width: scaleInfo.widthPx }} />
          <span>{scaleInfo.label}</span>
        </div>
        <p className={`${styles.hintPill} ${placing ? styles.hintPillPlacing : ''}`}>
          {placing ? (
            <>
              <MapPinIcon size={13} />
              点击三维地图任意位置放置新标记
            </>
          ) : (
            <>
              <MoveIcon size={13} />
              {admin
                ? '右键或 Ctrl+拖动旋转俯仰 · 拖拽标记调坐标 · 空格巡航'
                : '拖动平移 · 右键或 Ctrl+拖动旋转俯仰 · 空格巡航'}
            </>
          )}
        </p>
      </div>

      {/* Left Collapsible Panel */}
      {listOpen ? (
        <aside
          className={`${styles.panel} ${styles.panelLeft} ${
            selectedStory || selectedPhoto || draft ? styles.panelLeftHiddenMobile : ''
          }`}
        >
          <div className={styles.panelHeader}>
            <div className={styles.panelHeaderTop}>
              <p className="eyebrow">03 · 3D Map Atlas</p>
              <button
                className={styles.panelCollapse}
                type="button"
                onClick={() => setListOpen(false)}
                aria-label="收起目录面板"
                title="收起目录 (S)"
              >
                <ChevronLeftIcon size={14} />
              </button>
            </div>
            <div className={styles.panelHeaderTop} style={{ marginTop: 8 }}>
              <h1 className={styles.panelTitle}>山海与地图</h1>
              <span className="muted" style={{ fontSize: 11 }}>
                {stories.length} 站 · {geotaggedPhotos.length} 图
              </span>
            </div>
          </div>

          {/* Scope switcher */}
          <div className={styles.scopeTabs} role="tablist" aria-label="地图内容筛选">
            <button
              type="button"
              role="tab"
              aria-selected={scope === 'all'}
              className={`${styles.scopeTab} ${scope === 'all' ? styles.scopeTabActive : ''}`}
              onClick={() => handleScopeChange('all')}
            >
              全部
              <span className={styles.scopeCount}>{stories.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={scope === 'guinan'}
              className={`${styles.scopeTab} ${scope === 'guinan' ? styles.scopeTabActive : ''}`}
              onClick={() => handleScopeChange('guinan')}
            >
              桂南山海
              <span className={styles.scopeCount}>{guinanStories.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={scope === 'memory'}
              className={`${styles.scopeTab} ${scope === 'memory' ? styles.scopeTabActive : ''}`}
              onClick={() => handleScopeChange('memory')}
            >
              日常记忆
              <span className={styles.scopeCount}>{memoryStories.length}</span>
            </button>
          </div>

          {/* Guided 3D Auto-Tour Bar */}
          {visibleStories.length > 0 ? (
            <div className={styles.tourBar}>
              <div className={styles.tourRow}>
                <div className={styles.tourBtns}>
                  <button
                    className={styles.tourBtn}
                    type="button"
                    title="上一站 (←)"
                    aria-label="上一站"
                    onClick={() => stepTour(-1)}
                  >
                    <SkipBackIcon size={12} />
                  </button>
                  <button
                    className={`${styles.tourBtn} ${styles.tourPlay} ${
                      playing ? styles.tourPlaying : ''
                    }`}
                    type="button"
                    title="播放 / 暂停自动巡航 (空格)"
                    aria-label={playing ? '暂停自动巡航' : '开始自动巡航'}
                    onClick={togglePlaying}
                  >
                    {playing ? <PauseIcon size={13} /> : <PlayIcon size={13} />}
                  </button>
                  <button
                    className={styles.tourBtn}
                    type="button"
                    title="下一站 (→)"
                    aria-label="下一站"
                    onClick={() => stepTour(1)}
                  >
                    <SkipForwardIcon size={12} />
                  </button>
                </div>

                <div className={styles.tourInfo}>
                  <div className={styles.tourState}>
                    {playing
                      ? `巡航 · ${selectedStory?.title ?? ''}`
                      : selectedStory
                        ? selectedStory.title
                        : '三维自动巡航'}
                  </div>
                  <div className={styles.tourPos}>
                    {tourIndex >= 0 ? `${tourIndex + 1} / ${visibleStories.length}` : `共 ${visibleStories.length} 站`}
                  </div>
                </div>

                <div className={styles.speedGroup} role="group" aria-label="巡航速度">
                  {([0.5, 1, 2] as const).map((speed) => (
                    <button
                      key={speed}
                      type="button"
                      className={tourSpeed === speed ? styles.speedOn : undefined}
                      onClick={() => setTourSpeed(speed)}
                    >
                      {speed}×
                    </button>
                  ))}
                </div>
              </div>

              <div className={styles.tourProgress} aria-hidden="true">
                {visibleStories.map((story, idx) => {
                  const isCurrent = idx === tourIndex;
                  const isPast = tourIndex >= 0 && idx < tourIndex;
                  return (
                    <span
                      key={story.id}
                      className={`${styles.tourSeg} ${isCurrent ? styles.tourSegCur : ''}`}
                    >
                      <b
                        ref={isCurrent ? activeProgressFillRef : undefined}
                        className={styles.tourSegFill}
                        style={
                          isCurrent
                            ? { transform: playing ? undefined : 'scaleX(1)' }
                            : { transform: isPast ? 'scaleX(1)' : 'scaleX(0)' }
                        }
                      />
                    </span>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* Tier color legend when viewing Guinan */}
          {scope !== 'memory' && guinanStories.length > 0 ? (
            <div className={styles.legendBar}>
              {TIER_ORDER.map((tierKey) => (
                <span className={styles.legendItem} key={tierKey}>
                  <i className={styles.tierDot} style={{ background: MAP_TIERS[tierKey].color }} />
                  {MAP_TIERS[tierKey].short}
                </span>
              ))}
            </div>
          ) : null}

          {/* Scrollable Story / Guide / Photo List */}
          <ul className={styles.storyList} ref={storyListRef}>
            {visibleStories.length === 0 && visiblePhotos.length === 0 ? (
              <li className={styles.empty}>
                {admin ? '还没有标记。点下方按钮，在三维地图上落下一枚图钉。' : '还没有地图记录。'}
              </li>
            ) : (
              <>
                {/* Personal memory stories */}
                {scope !== 'guinan' && memoryStories.length > 0 ? (
                  <>
                    <li className={styles.groupLabel}>
                      <i className={styles.tierDot} style={{ background: MAP_TIERS.default.color }} />
                      <span>日常记忆</span>
                      <span>{memoryStories.length} 段</span>
                    </li>
                    {memoryStories.map((story) => (
                      <li key={story.id}>
                        <button
                          className={`${styles.storyItem} ${
                            story.id === selectedId ? styles.storyItemActive : ''
                          }`}
                          type="button"
                          onClick={() => {
                            pauseTour();
                            flyToStory(story);
                          }}
                        >
                          <span className={styles.storyThumb}>
                            {story.photos[0] ? (
                              <img src={story.photos[0].url} alt="" loading="lazy" />
                            ) : (
                              <span className={styles.storyItemDot} />
                            )}
                          </span>
                          <span className={styles.storyItemBody}>
                            <span className={styles.storyItemTitle}>{story.title}</span>
                            <span className={styles.storyItemMeta}>
                              {story.locationName || '未命名地点'} · {formatDate(story.date)}
                            </span>
                          </span>
                          <span className={styles.storyItemDot} />
                        </button>
                      </li>
                    ))}
                  </>
                ) : null}

                {/* Guinan 27 stops grouped by tier */}
                {scope !== 'memory' && guinanStories.length > 0
                  ? TIER_ORDER.map((tierKey) => {
                      const items = guinanStories.filter((story) => (story.tier ?? 'gx') === tierKey);
                      if (items.length === 0) return null;
                      return (
                        <li key={tierKey}>
                          <div className={styles.groupLabel}>
                            <i
                              className={styles.tierDot}
                              style={{ background: MAP_TIERS[tierKey].color }}
                            />
                            <span>{MAP_TIERS[tierKey].name}</span>
                            <span>{items.length} 站</span>
                          </div>
                          {items.map((story) => (
                            <button
                              key={story.id}
                              className={`${styles.storyItem} ${styles.guideItem} ${
                                story.id === selectedId ? styles.storyItemActive : ''
                              }`}
                              type="button"
                              onClick={() => {
                                pauseTour();
                                flyToStory(story);
                              }}
                            >
                              <span className={styles.guideOrder}>{story.order ?? '·'}</span>
                              <span className={styles.storyItemBody}>
                                <span className={styles.storyItemTitle}>{story.title}</span>
                                <span className={styles.storyItemMeta}>
                                  {story.locationName}
                                  {story.subtitle ? ` · ${story.subtitle}` : ''}
                                </span>
                              </span>
                              {story.level ? (
                                <span className={styles.guideStars} aria-label={`${story.level} 星`}>
                                  {'★'.repeat(story.level)}
                                </span>
                              ) : (
                                <span className={styles.storyItemDot} />
                              )}
                            </button>
                          ))}
                        </li>
                      );
                    })
                  : null}

                {/* Geotagged library photos */}
                {visiblePhotos.length > 0 ? (
                  <>
                    <li className={styles.groupLabel}>
                      <span>图库照片</span>
                      <span>{visiblePhotos.length} 张</span>
                    </li>
                    {visiblePhotos.map((photo) => (
                      <li key={photo.id}>
                        <button
                          className={`${styles.storyItem} ${
                            photo.id === selectedPhotoId ? styles.storyItemActive : ''
                          }`}
                          type="button"
                          onClick={() => {
                            pauseTour();
                            setDraft(null);
                            setSelectedId(null);
                            setSelectedPhotoId(photo.id);
                            mapRef.current?.flyTo({
                              center: [photo.lng, photo.lat],
                              zoom: Math.max(mapRef.current.getZoom(), 13.4),
                              pitch: terrain3dRef.current ? 48 : 0,
                              padding: getMapPadding(true),
                              duration: prefersReducedMotion() ? 0 : 1200
                            });
                          }}
                        >
                          <span className={styles.storyThumb}>
                            <img src={photo.url} alt="" loading="lazy" />
                          </span>
                          <span className={styles.storyItemBody}>
                            <span className={styles.storyItemTitle}>{photo.title || '未命名照片'}</span>
                            <span className={styles.storyItemMeta}>
                              {photo.locationName || '来自照片库'} · {formatDate(photo.date)}
                            </span>
                          </span>
                          <span className={styles.storyItemDot} />
                        </button>
                      </li>
                    ))}
                  </>
                ) : null}
              </>
            )}
          </ul>

          <div className={styles.panelFooter}>
            {admin ? (
              placing ? (
                <div className={styles.placementBanner}>
                  <span>在三维地图上点击目标位置</span>
                  <button className="btn btn--small" type="button" onClick={() => setPlacing(false)}>
                    取消
                  </button>
                </div>
              ) : (
                <button className="btn btn--primary" type="button" onClick={startPlacing}>
                  <PlusIcon size={14} />
                  新的地图标记
                </button>
              )
            ) : null}
            <div className={styles.panelFooterRow}>
              <span>← → 切站 · 空格巡航 · H 全景 · N 正北</span>
            </div>
          </div>
        </aside>
      ) : (
        <>
          <button
            className={styles.listToggle}
            type="button"
            onClick={() => setListOpen(true)}
          >
            <span>山海与地图</span>
            <small>{visibleStories.length} 站</small>
          </button>

          {visibleStories.length > 0 ? (
            <div className={styles.miniTour}>
              <button
                className={styles.tourBtn}
                type="button"
                aria-label="上一站"
                onClick={() => stepTour(-1)}
              >
                <SkipBackIcon size={12} />
              </button>
              <button
                className={`${styles.tourBtn} ${styles.tourPlay} ${
                  playing ? styles.tourPlaying : ''
                }`}
                type="button"
                aria-label={playing ? '暂停' : '自动巡航'}
                onClick={togglePlaying}
              >
                {playing ? <PauseIcon size={13} /> : <PlayIcon size={13} />}
              </button>
              <button
                className={styles.tourBtn}
                type="button"
                aria-label="下一站"
                onClick={() => stepTour(1)}
              >
                <SkipForwardIcon size={12} />
              </button>
              <span className={styles.miniName}>
                {selectedStory?.title ?? '三维自动巡航'}
              </span>
              <button
                className={styles.miniOpen}
                type="button"
                onClick={() => setListOpen(true)}
              >
                目录
              </button>
            </div>
          ) : null}
        </>
      )}

      {/* Right Detail / Guide / Edit / Creation / Photo Panel */}
      <MapDetailPanel
        admin={admin}
        draft={draft}
        draftForm={draftForm}
        draftImage={draftImage}
        selectedStory={selectedStory}
        selectedPhoto={selectedPhoto}
        tourIndex={tourIndex}
        tourTotal={visibleStories.length}
        saving={saving}
        uploading={uploading}
        error={error}
        onCloseDraft={() => setDraft(null)}
        onDraftFormChange={setDraftForm}
        onDraftUpload={handleDraftUpload}
        onClearDraftImage={() => setDraftImage(null)}
        onCreateStory={handleCreateStory}
        onCloseStory={() => setSelectedId(null)}
        onClosePhoto={() => setSelectedPhotoId(null)}
        onStepStory={stepTour}
        onSaveStory={handleSaveStory}
        onDeleteStory={handleDeleteStory}
        onAddPhoto={handleAddPhoto}
        onCaptionChange={handleCaptionChange}
        onRemovePhoto={handleRemovePhoto}
        onCaptureView={handleCaptureView}
      />
    </div>
  );
}
