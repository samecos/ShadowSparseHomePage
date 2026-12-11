'use client';

import { useEffect, useMemo, useRef } from 'react';
import type { CSSProperties } from 'react';
import type { Map as MapLibreMap, Marker } from 'maplibre-gl';
import { createBaseMapStyle, escapeHtml, loadMapLibre, prefersReducedMotion } from '@/lib/map3d';
import { site } from '@/lib/site';
import type { Photo } from '@/lib/types';
import styles from './region-album.module.css';

type GeotaggedPhoto = Photo & { lat: number; lng: number };

interface CityGroup {
  key: string;
  label: string;
  items: Photo[];
}

export function RegionAlbum({
  photos,
  onOpenPhoto
}: {
  photos: Photo[];
  onOpenPhoto: (photoId: string, list: Photo[]) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const onOpenPhotoRef = useRef(onOpenPhoto);

  useEffect(() => {
    onOpenPhotoRef.current = onOpenPhoto;
  }, [onOpenPhoto]);

  const geotagged = useMemo(
    () =>
      photos.filter(
        (photo): photo is GeotaggedPhoto => photo.lat !== undefined && photo.lng !== undefined
      ),
    [photos]
  );

  const groups = useMemo(() => {
    const map = new Map<string, CityGroup>();
    photos.forEach((photo) => {
      const key = photo.region?.adcode ?? 'unlocated';
      const label = photo.region ? `${photo.region.province} · ${photo.region.city}` : '未定位';
      const existing = map.get(key);
      if (existing) existing.items.push(photo);
      else map.set(key, { key, label, items: [photo] });
    });
    return [...map.values()].sort((a, b) =>
      a.key === 'unlocated' ? 1 : b.key === 'unlocated' ? -1 : b.items.length - a.items.length
    );
  }, [photos]);

  const geoKey = geotagged.map((photo) => photo.id).join(',');

  useEffect(() => {
    let cancelled = false;
    let map: MapLibreMap | null = null;
    const markers: Marker[] = [];

    async function initialize() {
      const maplibregl = await loadMapLibre();
      if (cancelled || containerRef.current === null) return;

      map = new maplibregl.Map({
        container: containerRef.current,
        style: createBaseMapStyle(site.map.defaultLayer, { terrain3d: true }),
        center: [site.map.center[1], site.map.center[0]],
        zoom: 4,
        minZoom: site.map.minZoom,
        maxZoom: site.map.maxZoom,
        maxPitch: 68,
        pitch: 42,
        attributionControl: false
      });

      map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-left');
      map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-right');

      map.on('load', () => {
        if (cancelled || !map) return;

        geotagged.forEach((photo) => {
          const el = document.createElement('div');
          el.className = styles.marker;
          el.innerHTML = `<div class="${styles.markerInner}"><img src="${escapeHtml(photo.url)}" alt="" /></div>`;
          el.addEventListener('click', (event) => {
            event.stopPropagation();
            onOpenPhotoRef.current(photo.id, geotagged);
          });
          const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
            .setLngLat([photo.lng, photo.lat])
            .addTo(map!);
          markers.push(marker);
        });

        if (geotagged.length > 1) {
          const bounds = new maplibregl.LngLatBounds(
            [geotagged[0].lng, geotagged[0].lat],
            [geotagged[0].lng, geotagged[0].lat]
          );
          for (const photo of geotagged) bounds.extend([photo.lng, photo.lat]);
          map.fitBounds(bounds, {
            padding: 56,
            maxZoom: 13,
            pitch: 42,
            duration: prefersReducedMotion() ? 0 : 700
          });
        } else if (geotagged.length === 1) {
          map.flyTo({
            center: [geotagged[0].lng, geotagged[0].lat],
            zoom: 12.5,
            pitch: 44,
            duration: prefersReducedMotion() ? 0 : 700
          });
        }
      });
    }

    initialize();
    return () => {
      cancelled = true;
      markers.forEach((marker) => marker.remove());
      map?.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geoKey]);

  if (photos.length === 0) {
    return <div className="empty">还没有照片。</div>;
  }

  return (
    <div className={styles.regionAlbum}>
      <div ref={containerRef} className={styles.map} aria-label="照片三维地图" />
      {groups.map((group) => (
        <section key={group.key} className={styles.cityGroup}>
          <h2 className={styles.cityHead}>
            {group.label}
            <span className={styles.cityCount}>{group.items.length}</span>
          </h2>
          <div className={styles.cityGrid}>
            {group.items.map((photo, index) => (
              <button
                key={photo.id}
                type="button"
                className={styles.photoTile}
                style={{ '--stagger': String(Math.min(index, 8)) } as CSSProperties}
                onClick={() => onOpenPhoto(photo.id, group.items)}
                aria-label={photo.title || photo.locationName || '查看照片'}
              >
                <img src={photo.url} alt={photo.title || ''} loading="lazy" />
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
