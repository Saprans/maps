import type { BasemapStyle } from './types';

interface CachedTile {
  status: 'loading' | 'loaded' | 'error';
  img?: HTMLImageElement;
}

const tileStore = new Map<string, CachedTile>();
const listeners = new Set<() => void>();

export function subscribeTileUpdates(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function notifyListeners() {
  listeners.forEach((cb) => cb());
}

function buildTileUrl(basemap: Exclude<BasemapStyle, 'vector'>, z: number, x: number, y: number): string {
  if (basemap === 'satellite') {
    // Esri World Imagery sends Access-Control-Allow-Origin: * (safe for PNG canvas export)
    return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
  }
  // Esri World Street Map sends Access-Control-Allow-Origin: * with crisp streets & zero watermarks
  return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/${z}/${y}/${x}`;
}

export function getTileImage(
  basemap: Exclude<BasemapStyle, 'vector'>,
  z: number,
  x: number,
  y: number
): HTMLImageElement | null {
  const maxIdx = Math.pow(2, z);
  if (y < 0 || y >= maxIdx) return null;
  const wrappedX = ((x % maxIdx) + maxIdx) % maxIdx;
  const key = `${basemap}:${z}:${wrappedX}:${y}`;

  const existing = tileStore.get(key);
  if (existing) {
    return existing.status === 'loaded' && existing.img ? existing.img : null;
  }

  const entry: CachedTile = { status: 'loading' };
  tileStore.set(key, entry);

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.decoding = 'async';
  img.onload = () => {
    entry.status = 'loaded';
    entry.img = img;
    notifyListeners();
  };
  img.onerror = () => {
    entry.status = 'error';
  };
  img.src = buildTileUrl(basemap, z, wrappedX, y);
  return null;
}

/**
 * Preload all tiles needed for a high-res PNG export, waiting up to timeoutMs
 * so the exported PNG includes sharp satellite/street basemap tiles if reachable,
 * while gracefully falling back to our vector GIS basemap if offline.
 */
export async function preloadTilesForViewport(
  basemap: BasemapStyle,
  tileCoords: { z: number; x: number; y: number }[],
  timeoutMs = 6500
): Promise<void> {
  if (basemap === 'vector' || tileCoords.length === 0) return;

  const pending: Promise<void>[] = [];

  for (const { z, x, y } of tileCoords) {
    const maxIdx = Math.pow(2, z);
    if (y < 0 || y >= maxIdx) continue;
    const wrappedX = ((x % maxIdx) + maxIdx) % maxIdx;
    const key = `${basemap}:${z}:${wrappedX}:${y}`;
    const existing = tileStore.get(key);
    if (existing?.status === 'loaded' || existing?.status === 'error') continue;

    pending.push(
      new Promise<void>((resolve) => {
        const entry: CachedTile = existing ?? { status: 'loading' };
        tileStore.set(key, entry);
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          entry.status = 'loaded';
          entry.img = img;
          resolve();
        };
        img.onerror = () => {
          entry.status = 'error';
          resolve();
        };
        img.src = buildTileUrl(basemap, z, wrappedX, y);
      })
    );
  }

  if (pending.length === 0) return;

  await Promise.race([
    Promise.all(pending),
    new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
  ]);
}
