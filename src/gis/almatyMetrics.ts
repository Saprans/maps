import { ALMATY_CITY_BOUNDARY, ALMATY_DISTRICTS } from './almatyGeo';
import type {
  CityCoverageStats,
  DistrictCoverageStats,
  DistrictId,
  HeatmapStyle,
  LatLng,
  ParkItem,
  ViewportState,
} from './types';

const TILE_SIZE = 256;
const METERS_PER_DEG_LAT = 111_132.92;
const ALMATY_REF_LAT_RAD = (43.25 * Math.PI) / 180;
const METERS_PER_DEG_LNG_ALMATY = 111_319.49 * Math.cos(ALMATY_REF_LAT_RAD);

/** Convert longitude to Web Mercator pixel X at given zoom level */
export function lngToWorldX(lng: number, zoom: number): number {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  return ((lng + 180) / 360) * scale;
}

/** Convert latitude to Web Mercator pixel Y at given zoom level */
export function latToWorldY(lat: number, zoom: number): number {
  const clamped = Math.max(-85.05112878, Math.min(85.05112878, lat));
  const sinLat = Math.sin((clamped * Math.PI) / 180);
  const scale = TILE_SIZE * Math.pow(2, zoom);
  return (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale;
}

/** Inverse Web Mercator world X to longitude */
export function worldXToLng(worldX: number, zoom: number): number {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  return (worldX / scale) * 360 - 180;
}

/** Inverse Web Mercator world Y to latitude */
export function worldYToLat(worldY: number, zoom: number): number {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const n = Math.PI - (2 * Math.PI * worldY) / scale;
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
}

/** Convert WGS84 lat/lng to canvas pixel coordinates */
export function latLngToCanvas(
  lat: number,
  lng: number,
  viewport: ViewportState,
  width: number,
  height: number
): { x: number; y: number } {
  const cx = lngToWorldX(viewport.centerLng, viewport.zoom);
  const cy = latToWorldY(viewport.centerLat, viewport.zoom);
  const wx = lngToWorldX(lng, viewport.zoom);
  const wy = latToWorldY(lat, viewport.zoom);
  return {
    x: width / 2 + (wx - cx),
    y: height / 2 + (wy - cy),
  };
}

/** Convert canvas pixel coordinates to WGS84 lat/lng */
export function canvasToLatLng(
  px: number,
  py: number,
  viewport: ViewportState,
  width: number,
  height: number
): LatLng {
  const cx = lngToWorldX(viewport.centerLng, viewport.zoom);
  const cy = latToWorldY(viewport.centerLat, viewport.zoom);
  const wx = cx + (px - width / 2);
  const wy = cy + (py - height / 2);
  return {
    lat: worldYToLat(wy, viewport.zoom),
    lng: worldXToLng(wx, viewport.zoom),
  };
}

/** Ground resolution (meters per pixel) at a latitude and Web Mercator zoom */
export function metersPerPixel(lat: number, zoom: number): number {
  return (156543.03392 * Math.cos((lat * Math.PI) / 180)) / Math.pow(2, zoom);
}

/** Fast, high-accuracy metric distance in meters within Almaty (~<0.1% error vs Haversine) */
export function distanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLat = (lat2 - lat1) * METERS_PER_DEG_LAT;
  const dLng = (lng2 - lng1) * METERS_PER_DEG_LNG_ALMATY;
  return Math.hypot(dLat, dLng);
}

/**
 * Compute walking-perimeter distance in meters to the nearest park.
 * Subtracts each park's effective physical radius so distance = 0 inside the park.
 */
export function nearestParkDistance(
  lat: number,
  lng: number,
  parks: ParkItem[]
): { distanceMeters: number; nearestPark: ParkItem | null } {
  if (parks.length === 0) {
    return { distanceMeters: Infinity, nearestPark: null };
  }
  let minEdgeDist = Infinity;
  let nearest: ParkItem | null = null;
  for (let i = 0; i < parks.length; i++) {
    const p = parks[i];
    const centerDist = distanceMeters(lat, lng, p.lat, p.lng);
    const edgeDist = Math.max(0, centerDist - p.radiusMeters);
    if (edgeDist < minEdgeDist) {
      minEdgeDist = edgeDist;
      nearest = p;
    }
  }
  return { distanceMeters: minEdgeDist, nearestPark: nearest };
}

/** Standard ray-casting point-in-polygon check for [lat, lng] ring */
export function isPointInPolygon(
  lat: number,
  lng: number,
  polygon: [number, number][]
): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i][1];
    const yi = polygon[i][0];
    const xj = polygon[j][1];
    const yj = polygon[j][0];

    const intersect =
      yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/** Detect which Almaty district contains the point (falls back to nearest district center) */
export function detectDistrictForPoint(lat: number, lng: number): DistrictId {
  for (const district of ALMATY_DISTRICTS) {
    if (isPointInPolygon(lat, lng, district.polygon)) {
      return district.id;
    }
  }
  let best: DistrictId = 'almaly';
  let bestDist = Infinity;
  for (const district of ALMATY_DISTRICTS) {
    const d = distanceMeters(lat, lng, district.center.lat, district.center.lng);
    if (d < bestDist) {
      bestDist = d;
      best = district.id;
    }
  }
  return best;
}

export type AccessibilityZone = 'near' | 'mid' | 'far';

export function classifyAccessibilityZone(
  distMeters: number,
  nearMeters: number,
  midMeters: number
): AccessibilityZone {
  if (distMeters <= nearMeters) return 'near';
  if (distMeters <= midMeters) return 'mid';
  return 'far';
}

/**
 * Returns RGBA [0..255] color for a given walking distance to nearest park.
 * - 'discrete' matches the reference GIS map:
 *   0..nearMeters -> rich emerald green (#16A34A)
 *   nearMeters..midMeters -> bright light green (#86EFAC)
 *   >midMeters -> strong crimson red (#DC2626)
 * - 'gradient' smoothly transitions from deep green -> light green -> amber -> vivid red -> deep dark red
 *   ("чем дальше от парка, тем краснее").
 */
export function accessibilityColorRGBA(
  distMeters: number,
  nearMeters: number,
  midMeters: number,
  farRedMeters: number,
  style: HeatmapStyle,
  alphaScale = 0.72
): [number, number, number, number] {
  const a = Math.round(Math.max(0, Math.min(1, alphaScale)) * 255);
  const lerp = (v0: number, v1: number, t: number) => Math.round(v0 + (v1 - v0) * t);

  if (style === 'discrete') {
    if (distMeters <= nearMeters) {
      // Rich botanical emerald 0-500m (0-5 min) with gentle inner-to-edge tone
      const t = nearMeters > 0 ? Math.min(1, distMeters / nearMeters) : 0;
      return [lerp(14, 34, t), lerp(148, 185, t), lerp(76, 94, t), Math.min(245, Math.round(a * 1.04))];
    }
    if (distMeters <= midMeters) {
      // Luminous fresh mint-lime 500-700m (5-10 min)
      const span = Math.max(1, midMeters - nearMeters);
      const t = Math.min(1, (distMeters - nearMeters) / span);
      return [lerp(116, 163, t), lerp(234, 238, t), lerp(148, 128, t), Math.round(a * 0.94)];
    }
    // Red >700m (>10 min) with subtle depth darkening as distance increases (>1800m deeper crimson)
    const redT = Math.min(1, (distMeters - midMeters) / Math.max(400, farRedMeters - midMeters));
    return [
      lerp(228, 168, redT),
      lerp(56, 22, redT),
      lerp(50, 30, redT),
      Math.min(245, Math.round(a * (0.94 + redT * 0.14))),
    ];
  }

  // Smooth continuous gradient mode ("чем ближе — тем зеленее, чем дальше — тем краснее")
  // Multi-stop perceptual ramp:
  // 0m: deep rich emerald (#067a3e)
  // nearMeters (500m): vibrant leaf green (#22c55e)
  // midMeters (700m): bright chartreuse-yellow (#d9e021)
  // mid + 35% (~1150m): vivid tangerine orange (#f97316)
  // mid + 70% (~1700m): strong scarlet red (#dc2626)
  // >= farRedMeters (2200m+): deep dark crimson (#7f1019)
  if (distMeters <= nearMeters) {
    const t = nearMeters > 0 ? Math.min(1, distMeters / nearMeters) : 0;
    return [
      lerp(6, 46, t),
      lerp(132, 208, t),
      lerp(62, 88, t),
      Math.min(245, Math.round(a * 1.04)),
    ];
  }
  if (distMeters <= midMeters) {
    const span = Math.max(1, midMeters - nearMeters);
    const t = Math.min(1, (distMeters - nearMeters) / span);
    // Vibrant green -> luminous yellow-lime -> golden yellow
    return [
      lerp(46, 238, t),
      lerp(208, 204, t),
      lerp(88, 28, t),
      a,
    ];
  }
  const farSpan = Math.max(1, farRedMeters - midMeters);
  const t = Math.min(1, (distMeters - midMeters) / farSpan);
  if (t < 0.34) {
    const u = t / 0.34;
    // Golden yellow -> vivid orange
    return [lerp(238, 249, u), lerp(204, 112, u), lerp(28, 22, u), a];
  }
  if (t < 0.68) {
    const u = (t - 0.34) / 0.34;
    // Vivid orange -> strong scarlet red
    return [
      lerp(249, 220, u),
      lerp(112, 34, u),
      lerp(22, 34, u),
      Math.min(246, Math.round(a * 1.04)),
    ];
  }
  const u = (t - 0.68) / 0.32;
  // Strong scarlet red -> deep dark burgundy red (most underserved areas)
  return [
    lerp(220, 128, u),
    lerp(34, 14, u),
    lerp(34, 24, u),
    Math.min(250, Math.round(a * 1.12)),
  ];
}

/**
 * Computes deterministic city-wide and per-district walking accessibility coverage
 * by sampling a uniform geographic grid across Almaty's boundary.
 */
export function computeAlmatyCoverageStats(
  parks: ParkItem[],
  nearMeters: number,
  midMeters: number,
  gridSteps = 56
): CityCoverageStats {
  const minLat = 43.155;
  const maxLat = 43.388;
  const minLng = 76.752;
  const maxLng = 77.072;

  const accum: Record<
    DistrictId,
    { total: number; near: number; mid: number; far: number; distSum: number; parkCount: number }
  > = {
    almaly: { total: 0, near: 0, mid: 0, far: 0, distSum: 0, parkCount: 0 },
    medeu: { total: 0, near: 0, mid: 0, far: 0, distSum: 0, parkCount: 0 },
    bostandyk: { total: 0, near: 0, mid: 0, far: 0, distSum: 0, parkCount: 0 },
    auezov: { total: 0, near: 0, mid: 0, far: 0, distSum: 0, parkCount: 0 },
    turksib: { total: 0, near: 0, mid: 0, far: 0, distSum: 0, parkCount: 0 },
    zhetysu: { total: 0, near: 0, mid: 0, far: 0, distSum: 0, parkCount: 0 },
    alatau: { total: 0, near: 0, mid: 0, far: 0, distSum: 0, parkCount: 0 },
    nauryzbay: { total: 0, near: 0, mid: 0, far: 0, distSum: 0, parkCount: 0 },
  };

  for (const p of parks) {
    if (accum[p.district]) {
      accum[p.district].parkCount += 1;
    }
  }

  let cityTotal = 0;
  let cityNear = 0;
  let cityMid = 0;
  let cityFar = 0;
  let cityDistSum = 0;

  for (let row = 0; row < gridSteps; row++) {
    const lat = minLat + ((row + 0.5) / gridSteps) * (maxLat - minLat);
    for (let col = 0; col < gridSteps; col++) {
      const lng = minLng + ((col + 0.5) / gridSteps) * (maxLng - minLng);
      if (!isPointInPolygon(lat, lng, ALMATY_CITY_BOUNDARY)) continue;

      const { distanceMeters: d } = nearestParkDistance(lat, lng, parks);
      const zone = classifyAccessibilityZone(d, nearMeters, midMeters);
      const clampedD = Number.isFinite(d) ? d : 5000;

      cityTotal += 1;
      cityDistSum += clampedD;
      if (zone === 'near') cityNear += 1;
      else if (zone === 'mid') cityMid += 1;
      else cityFar += 1;

      const districtId = detectDistrictForPoint(lat, lng);
      const dAcc = accum[districtId];
      dAcc.total += 1;
      dAcc.distSum += clampedD;
      if (zone === 'near') dAcc.near += 1;
      else if (zone === 'mid') dAcc.mid += 1;
      else dAcc.far += 1;
    }
  }

  const byDistrict = {} as Record<DistrictId, DistrictCoverageStats>;
  (Object.keys(accum) as DistrictId[]).forEach((id) => {
    const a = accum[id];
    const denom = Math.max(1, a.total);
    const nearPct = Math.round((a.near / denom) * 100);
    const midPct = Math.round((a.mid / denom) * 100);
    const farPct = Math.max(0, 100 - nearPct - midPct);
    byDistrict[id] = {
      districtId: id,
      parkCount: a.parkCount,
      nearPct,
      midPct,
      farPct,
      avgDistMeters: Math.round(a.distSum / denom),
    };
  });

  const cDenom = Math.max(1, cityTotal);
  const nearPct = Math.round((cityNear / cDenom) * 100);
  const midPct = Math.round((cityMid / cDenom) * 100);
  const farPct = Math.max(0, 100 - nearPct - midPct);

  return {
    totalParks: parks.length,
    nearPct,
    midPct,
    farPct,
    avgDistMeters: Math.round(cityDistSum / cDenom),
    byDistrict,
  };
}

/** Compute ideal viewport to fit a polygon cleanly inside canvas dimensions with padding */
export function fitPolygonToViewport(
  polygon: [number, number][],
  width: number,
  height: number,
  paddingRatio = 0.08
): ViewportState {
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;

  for (const [lat, lng] of polygon) {
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
  }

  const centerLat = (minLat + maxLat) / 2;
  const centerLng = (minLng + maxLng) / 2;

  const usableW = Math.max(100, width * (1 - paddingRatio * 2));
  const usableH = Math.max(100, height * (1 - paddingRatio * 2));

  // Measure world span at zoom 0
  const spanX0 = Math.abs(lngToWorldX(maxLng, 0) - lngToWorldX(minLng, 0));
  const spanY0 = Math.abs(latToWorldY(minLat, 0) - latToWorldY(maxLat, 0));

  const zoomX = Math.log2(usableW / Math.max(1e-6, spanX0));
  const zoomY = Math.log2(usableH / Math.max(1e-6, spanY0));
  const zoom = Math.max(10, Math.min(16, Math.min(zoomX, zoomY)));

  return { centerLat, centerLng, zoom };
}
