'use client';

import { useEffect, useRef, useState } from 'react';
import type { GeoJSONSource, Map as MapLibreMap, Marker } from 'maplibre-gl';
import {
  applyBaseLayer,
  applyTerrain3d,
  createBaseMapStyle,
  escapeHtml,
  loadMapLibre,
  prefersReducedMotion
} from '@/lib/map3d';
import { site, type MapLayerId } from '@/lib/site';
import styles from './trip-map.module.css';

export interface TripMapPoint {
  id: string;
  label: string;
  lat: number;
  lng: number;
}

export function TripMap({
  points,
  editable = false,
  selectedId = null,
  onSelectPoint,
  onMovePoint
}: {
  points: TripMapPoint[];
  editable?: boolean;
  selectedId?: string | null;
  onSelectPoint?: (id: string) => void;
  onMovePoint?: (id: string, lat: number, lng: number) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const maplibreRef = useRef<typeof import('maplibre-gl') | null>(null);
  const markersRef = useRef<Marker[]>([]);
  const fittedKeyRef = useRef('');
  const onSelectPointRef = useRef(onSelectPoint);
  const onMovePointRef = useRef(onMovePoint);

  const [ready, setReady] = useState(false);
  const [activeMapLayerId, setActiveMapLayerId] = useState<MapLayerId>(site.map.defaultLayer);
  const [terrain3d, setTerrain3d] = useState(true);

  useEffect(() => {
    onSelectPointRef.current = onSelectPoint;
  }, [onSelectPoint]);

  useEffect(() => {
    onMovePointRef.current = onMovePoint;
  }, [onMovePoint]);

  useEffect(() => {
    let cancelled = false;

    async function initialize() {
      const maplibregl = await loadMapLibre();
      if (cancelled || !containerRef.current) return;

      maplibreRef.current = maplibregl;
      const map = new maplibregl.Map({
        container: containerRef.current,
        style: createBaseMapStyle(site.map.defaultLayer, { terrain3d: true }),
        center: [site.map.center[1], site.map.center[0]],
        zoom: site.map.zoom,
        minZoom: site.map.minZoom,
        maxZoom: site.map.maxZoom,
        maxPitch: 68,
        pitch: 46,
        bearing: 0,
        attributionControl: false
      });

      map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-left');
      map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');

      map.on('click', () => {
        onSelectPointRef.current?.('');
      });

      map.on('load', () => {
        if (cancelled) return;
        map.addSource('trip-route', {
          type: 'geojson',
          data: { type: 'FeatureCollection', features: [] }
        });
        map.addLayer({
          id: 'trip-route-line',
          type: 'line',
          source: 'trip-route',
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: {
            'line-color': '#3f586a',
            'line-width': 2.2,
            'line-dasharray': [2.5, 2.5],
            'line-opacity': 0.78
          }
        });
        setReady(true);
      });

      mapRef.current = map;
    }

    initialize();

    return () => {
      cancelled = true;
      markersRef.current.forEach((marker) => marker.remove());
      markersRef.current = [];
      mapRef.current?.remove();
      mapRef.current = null;
      maplibreRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    applyBaseLayer(map, activeMapLayerId);
    if (map.getLayer('trip-route-line')) {
      map.setPaintProperty(
        'trip-route-line',
        'line-color',
        activeMapLayerId === 'satellite' ? 'rgba(250, 251, 250, 0.88)' : '#3f586a'
      );
    }
  }, [activeMapLayerId, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    applyTerrain3d(map, terrain3d);
  }, [ready, terrain3d]);

  useEffect(() => {
    const container = containerRef.current;
    if (!ready || !container) return;

    const observer = new ResizeObserver(() => {
      mapRef.current?.resize();
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !selectedId) return;
    const point = points.find((item) => item.id === selectedId);
    if (point) {
      map.flyTo({
        center: [point.lng, point.lat],
        zoom: Math.max(map.getZoom(), 12.6),
        pitch: terrain3d ? 50 : 0,
        duration: prefersReducedMotion() ? 0 : 950
      });
    }
  }, [points, ready, selectedId, terrain3d]);

  useEffect(() => {
    const map = mapRef.current;
    const maplibregl = maplibreRef.current;
    if (!ready || !map || !maplibregl) return;

    // Update draped route polyline
    const source = map.getSource('trip-route') as GeoJSONSource | undefined;
    if (source) {
      source.setData({
        type: 'FeatureCollection',
        features:
          points.length >= 2
            ? [
                {
                  type: 'Feature',
                  properties: {},
                  geometry: {
                    type: 'LineString',
                    coordinates: points.map((p) => [p.lng, p.lat])
                  }
                }
              ]
            : []
      });
    }

    markersRef.current.forEach((marker) => marker.remove());
    markersRef.current = [];

    const created: Marker[] = [];
    points.forEach((point, index) => {
      const selected = point.id === selectedId;
      const root = document.createElement('div');
      root.className = `${styles.marker} ${editable ? styles.markerDraggable : ''} ${
        selected ? styles.markerSelected : ''
      }`;
      root.style.zIndex = selected ? '20' : '2';
      root.innerHTML =
        `<span class="${styles.markerTip}">${escapeHtml(point.label)}</span>` +
        `<span class="${styles.markerInner}">${index + 1}</span>` +
        `<span class="${styles.markerStem}"></span>`;

      let dragged = false;
      root.addEventListener('click', (event) => {
        event.stopPropagation();
        if (dragged) {
          dragged = false;
          return;
        }
        onSelectPointRef.current?.(point.id);
      });

      const marker = new maplibregl.Marker({
        element: root,
        anchor: 'bottom',
        draggable: editable
      })
        .setLngLat([point.lng, point.lat])
        .addTo(map);

      if (editable) {
        marker.on('dragstart', () => {
          dragged = true;
        });
        marker.on('dragend', () => {
          const position = marker.getLngLat();
          onSelectPointRef.current?.(point.id);
          onMovePointRef.current?.(point.id, position.lat, position.lng);
          window.setTimeout(() => {
            dragged = false;
          }, 60);
        });
      }

      created.push(marker);
    });
    markersRef.current = created;

    const fitKey = points.map((point) => point.id).join('|');
    if (fitKey && fitKey !== fittedKeyRef.current) {
      fittedKeyRef.current = fitKey;
      if (points.length > 1) {
        const bounds = new maplibregl.LngLatBounds(
          [points[0].lng, points[0].lat],
          [points[0].lng, points[0].lat]
        );
        for (const p of points) bounds.extend([p.lng, p.lat]);
        map.fitBounds(bounds, {
          padding: 48,
          maxZoom: site.map.zoom,
          pitch: terrain3d ? 46 : 0,
          duration: prefersReducedMotion() ? 0 : 800
        });
      } else {
        map.flyTo({
          center: [points[0].lng, points[0].lat],
          zoom: Math.max(site.map.zoom, 13),
          pitch: terrain3d ? 48 : 0,
          duration: prefersReducedMotion() ? 0 : 800
        });
      }
    }
  }, [editable, points, ready, selectedId, terrain3d]);

  return (
    <div className={styles.wrapper}>
      <div className={styles.map} ref={containerRef} aria-label="旅行三维地图" />
      <div className={styles.layerSwitch} role="group" aria-label="切换地图底图与三维">
        {site.map.layers.map((layer) => (
          <button
            key={layer.id}
            type="button"
            className={layer.id === activeMapLayerId ? styles.layerSwitchActive : undefined}
            aria-pressed={layer.id === activeMapLayerId}
            onClick={() => setActiveMapLayerId(layer.id)}
          >
            {layer.label}
          </button>
        ))}
        <span className={styles.layerDivider} aria-hidden="true" />
        <button
          type="button"
          className={terrain3d ? styles.layerSwitchActive : undefined}
          aria-pressed={terrain3d}
          onClick={() => setTerrain3d((current) => !current)}
        >
          {terrain3d ? '3D' : '2D'}
        </button>
      </div>
      {editable && points.length > 0 ? (
        <p className={styles.hint}>拖动编号标记可直接调整坐标 · 右键拖旋转三维</p>
      ) : null}
      {points.length === 0 ? <p className={styles.empty}>添加地点后，这里会出现三维行程地图。</p> : null}
    </div>
  );
}
