import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

const DEFAULT_CENTER = [10.7769, 106.7009]; // Ho Chi Minh City fallback view

export function hasValidCoords(cinema) {
  return (
    cinema &&
    typeof cinema.latitude === 'number' &&
    typeof cinema.longitude === 'number' &&
    Number.isFinite(cinema.latitude) &&
    Number.isFinite(cinema.longitude) &&
    Math.abs(cinema.latitude) <= 90 &&
    Math.abs(cinema.longitude) <= 180
  );
}

export function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function createCinemaMarkerIcon(isActive, label) {
  const safeLabel = String(label || '').replace(/[<>&"']/g, '');
  return L.divIcon({
    className: 'ute-map-pin-wrapper',
    iconSize: isActive ? [38, 38] : [28, 28],
    iconAnchor: isActive ? [19, 19] : [14, 14],
    html: isActive
      ? `<div title="${safeLabel}" style="position:relative;width:38px;height:38px;display:flex;align-items:center;justify-content:center;">
           <span style="position:absolute;inset:0;border-radius:9999px;background:rgba(215,25,50,0.32);animation:ping 1.8s cubic-bezier(0,0,0.2,1) infinite;"></span>
           <span style="position:relative;width:22px;height:22px;border-radius:9999px;background:#D71932;border:2.5px solid #F5F3EF;box-shadow:0 4px 14px rgba(215,25,50,0.6);"></span>
         </div>`
      : `<div title="${safeLabel}" style="width:28px;height:28px;display:flex;align-items:center;justify-content:center;">
           <span style="width:16px;height:16px;border-radius:9999px;background:#1F1F26;border:2px solid #F5F3EF;box-shadow:0 2px 8px rgba(0,0,0,0.65);transition:transform .2s;"></span>
         </div>`,
  });
}

function createUserLocationIcon() {
  return L.divIcon({
    className: 'ute-user-pin',
    iconSize: [20, 20],
    iconAnchor: [10, 10],
    html: `<div style="width:20px;height:20px;border-radius:9999px;background:#38BDF8;border:3px solid #FFFFFF;box-shadow:0 0 12px rgba(56,189,248,0.8);"></div>`,
  });
}

/**
 * Reusable interactive Leaflet + OpenStreetMap component.
 * Never re-initializes the map instance when selected cinema changes.
 */
export default function CinemaLeafletMap({
  cinemas = [],
  selectedId = null,
  onSelectCinema,
  userCoords = null,
  pickerMode = false,
  pickerCoords = null,
  onPickCoords,
  className = 'w-full h-full min-h-[380px]',
  zoom = 13,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markersLayerRef = useRef(null);
  const pickerMarkerRef = useRef(null);
  const userMarkerRef = useRef(null);
  const onSelectRef = useRef(onSelectCinema);
  const onPickRef = useRef(onPickCoords);

  onSelectRef.current = onSelectCinema;
  onPickRef.current = onPickCoords;

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return undefined;

    const initialCenter =
      pickerMode && hasValidCoords(pickerCoords)
        ? [pickerCoords.latitude, pickerCoords.longitude]
        : DEFAULT_CENTER;

    const map = L.map(containerRef.current, {
      center: initialCenter,
      zoom: pickerMode && hasValidCoords(pickerCoords) ? 15 : zoom,
      zoomControl: true,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
    }).addTo(map);

    const layerGroup = L.layerGroup().addTo(map);
    mapRef.current = map;
    markersLayerRef.current = layerGroup;

    if (pickerMode) {
      map.on('click', (e) => {
        onPickRef.current?.({
          latitude: Number(e.latlng.lat.toFixed(6)),
          longitude: Number(e.latlng.lng.toFixed(6)),
        });
      });
    }

    // Ensure Leaflet measures container properly after layout transitions
    const resizeTimer = setTimeout(() => {
      map.invalidateSize();
    }, 220);

    return () => {
      clearTimeout(resizeTimer);
      map.remove();
      mapRef.current = null;
      markersLayerRef.current = null;
      pickerMarkerRef.current = null;
      userMarkerRef.current = null;
    };
  }, [pickerMode]);

  // Update discovery markers & fly smoothly to selected cinema
  useEffect(() => {
    const map = mapRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer || pickerMode) return;

    layer.clearLayers();
    const validCinemas = cinemas.filter(hasValidCoords);

    validCinemas.forEach((cinema) => {
      const isActive = String(cinema.id) === String(selectedId);
      const marker = L.marker([cinema.latitude, cinema.longitude], {
        icon: createCinemaMarkerIcon(isActive, cinema.name),
        zIndexOffset: isActive ? 500 : 0,
      });
      marker.on('click', () => {
        onSelectRef.current?.(cinema);
      });
      marker.bindTooltip(cinema.name, {
        direction: 'top',
        offset: [0, -14],
        opacity: 0.95,
      });
      marker.addTo(layer);
    });

    const selected = validCinemas.find((c) => String(c.id) === String(selectedId));
    if (selected) {
      map.flyTo([selected.latitude, selected.longitude], 15, {
        duration: 0.85,
        easeLinearity: 0.25,
      });
    } else if (validCinemas.length > 0) {
      const bounds = L.latLngBounds(validCinemas.map((c) => [c.latitude, c.longitude]));
      map.fitBounds(bounds, { padding: [48, 48], maxZoom: 14 });
    }
  }, [cinemas, selectedId, pickerMode]);

  // Update draggable picker marker (Admin mode)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !pickerMode) return;

    if (!hasValidCoords(pickerCoords)) {
      if (pickerMarkerRef.current) {
        pickerMarkerRef.current.remove();
        pickerMarkerRef.current = null;
      }
      return;
    }

    const latlng = [pickerCoords.latitude, pickerCoords.longitude];
    if (!pickerMarkerRef.current) {
      const marker = L.marker(latlng, {
        draggable: true,
        icon: createCinemaMarkerIcon(true, 'Vị trí rạp'),
      }).addTo(map);
      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        onPickRef.current?.({
          latitude: Number(pos.lat.toFixed(6)),
          longitude: Number(pos.lng.toFixed(6)),
        });
      });
      pickerMarkerRef.current = marker;
    } else {
      pickerMarkerRef.current.setLatLng(latlng);
    }
    map.flyTo(latlng, Math.max(map.getZoom(), 15), { duration: 0.65 });
  }, [pickerMode, pickerCoords?.latitude, pickerCoords?.longitude]);

  // Update user location marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map || pickerMode) return;

    if (!userCoords || !Number.isFinite(userCoords.latitude) || !Number.isFinite(userCoords.longitude)) {
      if (userMarkerRef.current) {
        userMarkerRef.current.remove();
        userMarkerRef.current = null;
      }
      return;
    }

    const latlng = [userCoords.latitude, userCoords.longitude];
    if (!userMarkerRef.current) {
      userMarkerRef.current = L.marker(latlng, {
        icon: createUserLocationIcon(),
        zIndexOffset: 400,
      })
        .bindTooltip('Vị trí của bạn', { direction: 'top', offset: [0, -10] })
        .addTo(map);
    } else {
      userMarkerRef.current.setLatLng(latlng);
    }
  }, [userCoords, pickerMode]);

  return (
    <div className={`relative bg-[#101014] overflow-hidden ${className}`}>
      <div ref={containerRef} className="w-full h-full z-0" />
    </div>
  );
}
