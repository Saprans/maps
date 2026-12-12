import {
  ALMATY_CITY_BOUNDARY,
  ALMATY_DISTRICTS,
  ALMATY_MAJOR_ROADS,
  ALMATY_ORIENTATION_LABELS,
  ALMATY_WATERWAYS,
  ANCHOR_PARK_IDS,
  DISTRICT_BY_ID,
} from './almatyGeo';
import {
  accessibilityColorRGBA,
  fitPolygonToViewport,
  latLngToCanvas,
  latToWorldY,
  lngToWorldX,
  metersPerPixel,
} from './almatyMetrics';
import { getTileImage, preloadTilesForViewport } from './tileCache';
import type {
  BasemapStyle,
  CityCoverageStats,
  ExportResolution,
  MapRenderConfig,
  ParkItem,
  ViewportState,
} from './types';

interface RectBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** Lightweight spatial label collision guard so text never overlaps on maps */
class LabelPlacer {
  private boxes: RectBox[] = [];

  reserve(x: number, y: number, w: number, h: number, pad = 4) {
    this.boxes.push({
      x1: x - pad,
      y1: y - pad,
      x2: x + w + pad,
      y2: y + h + pad,
    });
  }

  tryPlaceCentered(cx: number, cy: number, w: number, h: number, pad = 4): boolean {
    const candidate: RectBox = {
      x1: cx - w / 2 - pad,
      y1: cy - h / 2 - pad,
      x2: cx + w / 2 + pad,
      y2: cy + h / 2 + pad,
    };
    for (const b of this.boxes) {
      if (
        candidate.x1 < b.x2 &&
        candidate.x2 > b.x1 &&
        candidate.y1 < b.y2 &&
        candidate.y2 > b.y1
      ) {
        return false;
      }
    }
    this.boxes.push(candidate);
    return true;
  }
}

function tracePolygon(
  ctx: CanvasRenderingContext2D,
  polygon: [number, number][],
  viewport: ViewportState,
  width: number,
  height: number
) {
  ctx.beginPath();
  for (let i = 0; i < polygon.length; i++) {
    const pt = latLngToCanvas(polygon[i][0], polygon[i][1], viewport, width, height);
    if (i === 0) ctx.moveTo(pt.x, pt.y);
    else ctx.lineTo(pt.x, pt.y);
  }
  ctx.closePath();
}

function getRequiredTiles(
  viewport: ViewportState,
  width: number,
  height: number,
  maxTileZoom = 14
): { tileZoom: number; tiles: { z: number; x: number; y: number }[] } {
  const tileZoom = Math.max(10, Math.min(maxTileZoom, Math.round(viewport.zoom)));
  const scaleDiff = Math.pow(2, viewport.zoom - tileZoom);
  const tilePx = 256 * scaleDiff;

  const cx = lngToWorldX(viewport.centerLng, tileZoom);
  const cy = latToWorldY(viewport.centerLat, tileZoom);

  const halfWorldW = width / (2 * scaleDiff);
  const halfWorldH = height / (2 * scaleDiff);

  const minTx = Math.floor((cx - halfWorldW) / 256) - 1;
  const maxTx = Math.floor((cx + halfWorldW) / 256) + 1;
  const minTy = Math.floor((cy - halfWorldH) / 256) - 1;
  const maxTy = Math.floor((cy + halfWorldH) / 256) + 1;

  const tiles: { z: number; x: number; y: number }[] = [];
  for (let x = minTx; x <= maxTx; x++) {
    for (let y = minTy; y <= maxTy; y++) {
      if (tilePx > 0) tiles.push({ z: tileZoom, x, y });
    }
  }
  return { tileZoom, tiles };
}

/** Rich procedural Almaty topographic/urban basemap fallback */
function drawProceduralAlmatyBasemap(
  ctx: CanvasRenderingContext2D,
  viewport: ViewportState,
  width: number,
  height: number,
  basemap: BasemapStyle,
  uiScale: number
) {
  const isDark = basemap === 'satellite';

  const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
  if (isDark) {
    bgGrad.addColorStop(0, '#2e382e');
    bgGrad.addColorStop(0.55, '#28332a');
    bgGrad.addColorStop(0.82, '#2a3a2c');
    bgGrad.addColorStop(1, '#314234');
  } else {
    bgGrad.addColorStop(0, '#f0f3ee');
    bgGrad.addColorStop(0.65, '#f5f6f3');
    bgGrad.addColorStop(0.85, '#e8efe5');
    bgGrad.addColorStop(1, '#dae5d7');
  }
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Southern Zailiyskiy Alatau foothill relief contours
  const southContourLats = [43.195, 43.175, 43.155, 43.135];
  southContourLats.forEach((lat, idx) => {
    ctx.beginPath();
    for (let i = 0; i <= 24; i++) {
      const lng = 76.7 + (i / 24) * 0.48;
      const wave = Math.sin(i * 0.8 + idx * 1.4) * 0.008 + Math.cos(i * 0.35) * 0.006;
      const pt = latLngToCanvas(lat + wave, lng, viewport, width, height);
      if (i === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    }
    ctx.lineTo(width + 40, height + 40);
    ctx.lineTo(-40, height + 40);
    ctx.closePath();
    ctx.fillStyle = isDark
      ? `rgba(52, 70, 56, ${0.18 + idx * 0.05})`
      : `rgba(176, 196, 174, ${0.18 + idx * 0.06})`;
    ctx.fill();
  });

  // Subtle city grid inside boundary
  ctx.save();
  tracePolygon(ctx, ALMATY_CITY_BOUNDARY, viewport, width, height);
  ctx.fillStyle = isDark ? 'rgba(38, 44, 46, 0.55)' : 'rgba(253, 254, 252, 0.85)';
  ctx.fill();
  ctx.clip();

  ctx.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(148, 163, 184, 0.17)';
  ctx.lineWidth = 0.75 * uiScale;
  for (let lat = 43.15; lat <= 43.39; lat += 0.006) {
    const a = latLngToCanvas(lat, 76.74, viewport, width, height);
    const b = latLngToCanvas(lat, 77.08, viewport, width, height);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  for (let lng = 76.75; lng <= 77.08; lng += 0.008) {
    const a = latLngToCanvas(43.15, lng, viewport, width, height);
    const b = latLngToCanvas(43.39, lng, viewport, width, height);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.restore();
}

/** Composite live CORS-enabled basemap tiles (Esri World Imagery / Esri World Street Map) */
function drawBasemapTiles(
  ctx: CanvasRenderingContext2D,
  viewport: ViewportState,
  width: number,
  height: number,
  basemap: BasemapStyle,
  maxTileZoom: number
): number {
  if (basemap === 'vector') return 0;

  const { tileZoom, tiles } = getRequiredTiles(viewport, width, height, maxTileZoom);
  const scaleDiff = Math.pow(2, viewport.zoom - tileZoom);
  const tilePx = 256 * scaleDiff;

  const cx = lngToWorldX(viewport.centerLng, tileZoom);
  const cy = latToWorldY(viewport.centerLat, tileZoom);

  let loadedCount = 0;
  for (const { z, x, y } of tiles) {
    const img = getTileImage(basemap, z, x, y);
    if (!img) continue;
    loadedCount++;
    const drawX = width / 2 + (x * 256 - cx) * scaleDiff;
    const drawY = height / 2 + (y * 256 - cy) * scaleDiff;
    ctx.drawImage(img, drawX, drawY, tilePx + 0.8, tilePx + 0.8);
  }

  if (basemap === 'satellite' && loadedCount > 0) {
    ctx.fillStyle = 'rgba(12, 20, 17, 0.16)';
    ctx.fillRect(0, 0, width, height);
  }

  return loadedCount;
}

/**
 * Architectural figure-ground focus veil: gently dims everything outside Almaty's
 * city boundary so the viewer's eye immediately locks onto Almaty's contour.
 */
function drawOutsideCityVeil(
  ctx: CanvasRenderingContext2D,
  viewport: ViewportState,
  width: number,
  height: number,
  isDark: boolean,
  focusPolygon: [number, number][]
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, width, height);
  for (let i = 0; i < focusPolygon.length; i++) {
    const pt = latLngToCanvas(focusPolygon[i][0], focusPolygon[i][1], viewport, width, height);
    if (i === 0) ctx.moveTo(pt.x, pt.y);
    else ctx.lineTo(pt.x, pt.y);
  }
  ctx.closePath();

  ctx.fillStyle = isDark ? 'rgba(9, 15, 14, 0.44)' : 'rgba(241, 245, 249, 0.54)';
  ctx.fill('evenodd');
  ctx.restore();
}

/** Draw Almaty rivers, Sairan Lake, and major arterial roads */
function drawAlmatyInfrastructure(
  ctx: CanvasRenderingContext2D,
  viewport: ViewportState,
  width: number,
  height: number,
  options: {
    isDark: boolean;
    hasLoadedTiles: boolean;
    uiScale: number;
    overAccessibility?: boolean;
  }
) {
  const { isDark, hasLoadedTiles, uiScale, overAccessibility } = options;

  // Waterways
  for (const water of ALMATY_WATERWAYS) {
    ctx.beginPath();
    water.points.forEach(([lat, lng], i) => {
      const pt = latLngToCanvas(lat, lng, viewport, width, height);
      if (i === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    if (water.kind === 'lake') {
      ctx.closePath();
      ctx.fillStyle = overAccessibility
        ? 'rgba(56, 189, 248, 0.65)'
        : isDark
          ? 'rgba(56, 189, 248, 0.42)'
          : 'rgba(96, 165, 250, 0.65)';
      ctx.fill();
      ctx.strokeStyle = overAccessibility
        ? 'rgba(224, 242, 254, 0.85)'
        : 'rgba(37, 99, 235, 0.55)';
      ctx.lineWidth = 1.2 * uiScale;
      ctx.stroke();
    } else {
      ctx.strokeStyle = overAccessibility
        ? 'rgba(186, 230, 253, 0.42)'
        : isDark
          ? 'rgba(96, 165, 250, 0.36)'
          : hasLoadedTiles
            ? 'rgba(37, 99, 235, 0.28)'
            : 'rgba(96, 165, 250, 0.68)';
      ctx.lineWidth = (overAccessibility ? 1.5 : 1.9) * uiScale;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
  }

  // Major Almaty avenues
  const roadAlpha = overAccessibility
    ? 0.28
    : hasLoadedTiles
      ? isDark
        ? 0.22
        : 0.18
      : isDark
        ? 0.46
        : 0.72;

  for (const road of ALMATY_MAJOR_ROADS) {
    ctx.beginPath();
    road.points.forEach(([lat, lng], i) => {
      const pt = latLngToCanvas(lat, lng, viewport, width, height);
      if (i === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    const baseW = road.kind === 'highway' ? 2.1 : road.kind === 'arterial' ? 1.45 : 0.95;
    ctx.lineWidth = baseW * uiScale;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = overAccessibility
      ? `rgba(255, 255, 255, ${road.kind === 'highway' ? roadAlpha * 1.25 : roadAlpha})`
      : isDark
        ? `rgba(226, 232, 240, ${roadAlpha})`
        : road.kind === 'highway'
          ? `rgba(217, 119, 6, ${roadAlpha * 0.85})`
          : `rgba(100, 116, 139, ${roadAlpha * 0.85})`;
    ctx.stroke();
  }
}

/**
 * Draw crisp walking accessibility isochrone field with subtle topological contour lines
 * right at nearMeters (500 m) and midMeters (700 m), clipped cleanly to Almaty's boundary.
 */
function drawAccessibilityField(
  ctx: CanvasRenderingContext2D,
  parks: ParkItem[],
  viewport: ViewportState,
  width: number,
  height: number,
  config: MapRenderConfig,
  rasterStep: number
) {
  const mpp = metersPerPixel(viewport.centerLat, viewport.zoom);
  const gridW = Math.max(1, Math.ceil(width / rasterStep));
  const gridH = Math.max(1, Math.ceil(height / rasterStep));

  const offscreen = document.createElement('canvas');
  offscreen.width = gridW;
  offscreen.height = gridH;
  const octx = offscreen.getContext('2d');
  if (!octx) return;

  const imgData = octx.createImageData(gridW, gridH);
  const data = imgData.data;

  const parkPts = parks.map((p) => {
    const pt = latLngToCanvas(p.lat, p.lng, viewport, width, height);
    return {
      gx: pt.x / rasterStep,
      gy: pt.y / rasterStep,
      radPx: p.radiusMeters / (mpp * rasterStep),
    };
  });

  const metersPerGridPx = mpp * rasterStep;
  const nearM = config.nearMeters;
  const midM = config.midMeters;
  const farM = config.farRedMeters;
  const style = config.heatmapStyle;
  const alpha = config.opacity;
  const contourHalfBand = metersPerGridPx * 0.72;

  let minGx = gridW;
  let maxGx = 0;
  let minGy = gridH;
  let maxGy = 0;
  for (const [lat, lng] of ALMATY_CITY_BOUNDARY) {
    const pt = latLngToCanvas(lat, lng, viewport, width, height);
    const gx = Math.floor(pt.x / rasterStep);
    const gy = Math.floor(pt.y / rasterStep);
    if (gx < minGx) minGx = gx;
    if (gx > maxGx) maxGx = gx;
    if (gy < minGy) minGy = gy;
    if (gy > maxGy) maxGy = gy;
  }
  minGx = Math.max(0, minGx - 2);
  maxGx = Math.min(gridW - 1, maxGx + 2);
  minGy = Math.max(0, minGy - 2);
  maxGy = Math.min(gridH - 1, maxGy + 2);

  for (let gy = minGy; gy <= maxGy; gy++) {
    const rowOffset = gy * gridW;
    for (let gx = minGx; gx <= maxGx; gx++) {
      let minDistPx = Infinity;
      for (let i = 0; i < parkPts.length; i++) {
        const p = parkPts[i];
        const dx = gx - p.gx;
        const dy = gy - p.gy;
        const dist = Math.hypot(dx, dy) - p.radPx;
        if (dist < minDistPx) {
          minDistPx = dist;
          if (minDistPx <= 0) {
            minDistPx = 0;
            break;
          }
        }
      }

      const distMeters = Math.max(0, minDistPx * metersPerGridPx);
      let [r, g, b, a] = accessibilityColorRGBA(distMeters, nearM, midM, farM, style, alpha);

      // Subtle architectural contour lines at 500m & 700m (extra delicate in smooth gradient mode)
      const contourBlend = style === 'gradient' ? 0.24 : 0.44;
      if (Math.abs(distMeters - nearM) <= contourHalfBand) {
        r = Math.round(r * (1 - contourBlend) + 250 * contourBlend);
        g = Math.round(g * (1 - contourBlend) + 255 * contourBlend);
        b = Math.round(b * (1 - contourBlend) + 245 * contourBlend);
        a = Math.min(245, a + 20);
      } else if (Math.abs(distMeters - midM) <= contourHalfBand) {
        r = Math.round(r * (1 - contourBlend) + 255 * contourBlend);
        g = Math.round(g * (1 - contourBlend) + 245 * contourBlend);
        b = Math.round(b * (1 - contourBlend) + 215 * contourBlend);
        a = Math.min(248, a + 24);
      }

      const idx = (rowOffset + gx) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = a;
    }
  }

  octx.putImageData(imgData, 0, 0);

  ctx.save();
  const clipPoly =
    config.selectedDistrict !== 'all'
      ? DISTRICT_BY_ID[config.selectedDistrict].polygon
      : ALMATY_CITY_BOUNDARY;
  tracePolygon(ctx, clipPoly, viewport, width, height);
  ctx.clip();

  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(offscreen, 0, 0, width, height);
  ctx.restore();
}

/** Refined botanical park pin (crisp white disc, emerald rim, miniature pine icon) */
function drawParkMarker(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  isHighlighted: boolean,
  isMajor: boolean
) {
  ctx.save();

  ctx.shadowColor = 'rgba(15, 23, 42, 0.34)';
  ctx.shadowBlur = isHighlighted ? radius * 1.15 : radius * 0.5;
  ctx.shadowOffsetY = radius * 0.16;

  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = isHighlighted ? '#fef08a' : isMajor ? '#065f46' : '#ffffff';
  ctx.fill();

  ctx.shadowColor = 'transparent';

  ctx.lineWidth = Math.max(1.25, radius * (isMajor ? 0.26 : 0.22));
  ctx.strokeStyle = isHighlighted ? '#064e3b' : isMajor ? '#ffffff' : '#15803d';
  ctx.stroke();

  // Miniature tree glyph
  const s = radius * 0.54;
  ctx.fillStyle = isMajor && !isHighlighted ? '#ffffff' : '#15803d';
  ctx.beginPath();
  ctx.moveTo(x, y - s * 0.92);
  ctx.lineTo(x + s * 0.72, y + s * 0.35);
  ctx.lineTo(x - s * 0.72, y + s * 0.35);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = isMajor && !isHighlighted ? '#a7f3d0' : '#14532d';
  ctx.fillRect(x - s * 0.14, y + s * 0.32, s * 0.28, s * 0.42);

  ctx.restore();
}

/** Draw clean architectural Top-Left Title Plaque paired with North Arrow */
function drawTitleAndNorthPlaque(
  ctx: CanvasRenderingContext2D,
  config: MapRenderConfig,
  stats: CityCoverageStats,
  uiScale: number,
  isDark: boolean,
  placer: LabelPlacer
) {
  const isKz = config.language === 'kz';
  const isAcc = config.variant === 'accessibility';

  const padX = Math.round(14 * uiScale);
  const x = Math.round(18 * uiScale);
  const y = Math.round(18 * uiScale);
  const plaqueH = Math.round(64 * uiScale);

  const kicker = isKz
    ? isAcc
      ? 'АЛМАТЫ · 2-КАРТА'
      : 'АЛМАТЫ · 1-КАРТА'
    : isAcc
      ? 'АЛМАТЫ · КАРТА 2'
      : 'АЛМАТЫ · КАРТА 1';

  const title = isKz
    ? isAcc
      ? `Жаяу қолжетімділік (${config.nearMeters}–${config.midMeters} м)`
      : 'Саябақтар мен жасыл аймақтар'
    : isAcc
      ? `Пешеходная доступность (${config.nearMeters}–${config.midMeters} м)`
      : 'Парки, скверы и зелёный каркас';

  const subtitle = isKz
    ? `8 аудан · ${stats.totalParks} нысан`
    : `8 районов · ${stats.totalParks} парков и скверов`;

  ctx.save();
  ctx.font = `700 ${Math.round(14.5 * uiScale)}px Manrope, sans-serif`;
  const titleW = ctx.measureText(title).width;
  const arrowZoneW = Math.round(44 * uiScale);
  const plaqueW = Math.round(arrowZoneW + titleW + padX * 2.2);

  // Backing plaque
  ctx.shadowColor = 'rgba(15, 23, 42, 0.16)';
  ctx.shadowBlur = 16 * uiScale;
  ctx.shadowOffsetY = 4 * uiScale;
  ctx.fillStyle = isDark ? 'rgba(15, 23, 22, 0.90)' : 'rgba(255, 255, 255, 0.96)';
  ctx.beginPath();
  ctx.roundRect(x, y, plaqueW, plaqueH, 8 * uiScale);
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(15, 23, 42, 0.12)';
  ctx.lineWidth = 1 * uiScale;
  ctx.stroke();

  // Integrated crisp North Arrow on left side of plaque
  const nx = x + Math.round(24 * uiScale);
  const ny = y + Math.round(plaqueH / 2 + 4 * uiScale);
  const nSize = Math.round(18 * uiScale);

  ctx.font = `700 ${Math.round(10 * uiScale)}px Manrope, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = isDark ? '#a7f3d0' : '#047857';
  ctx.fillText('N', nx, ny - nSize * 0.42);

  ctx.beginPath();
  ctx.moveTo(nx, ny - nSize * 0.35);
  ctx.lineTo(nx + nSize * 0.38, ny + nSize * 0.56);
  ctx.lineTo(nx, ny + nSize * 0.34);
  ctx.lineTo(nx - nSize * 0.38, ny + nSize * 0.56);
  ctx.closePath();
  ctx.fillStyle = isDark ? '#ffffff' : '#0f172a';
  ctx.fill();

  // Vertical hairline divider
  const divX = x + arrowZoneW;
  ctx.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.14)' : '#e2e8f0';
  ctx.lineWidth = 1 * uiScale;
  ctx.beginPath();
  ctx.moveTo(divX, y + 11 * uiScale);
  ctx.lineTo(divX, y + plaqueH - 11 * uiScale);
  ctx.stroke();

  // Title text block
  const tx = divX + Math.round(12 * uiScale);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  ctx.font = `600 ${Math.round(9.5 * uiScale)}px "IBM Plex Mono", monospace`;
  ctx.fillStyle = isDark ? '#6ee7b7' : '#047857';
  ctx.fillText(kicker, tx, y + 10 * uiScale);

  ctx.font = `700 ${Math.round(14.5 * uiScale)}px Manrope, sans-serif`;
  ctx.fillStyle = isDark ? '#ffffff' : '#0f172a';
  ctx.fillText(title, tx, y + 24 * uiScale);

  ctx.font = `500 ${Math.round(10.5 * uiScale)}px "IBM Plex Sans", sans-serif`;
  ctx.fillStyle = isDark ? '#cbd5e1' : '#475569';
  ctx.fillText(subtitle, tx, y + 44 * uiScale);

  ctx.restore();

  placer.reserve(x, y, plaqueW, plaqueH, 10 * uiScale);
}

/** Compact North Arrow alone for narrow mobile viewports */
function drawCompactNorthArrow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  isDark: boolean
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.arc(0, size * 0.15, size * 0.85, 0, Math.PI * 2);
  ctx.fillStyle = isDark ? 'rgba(15, 23, 22, 0.85)' : 'rgba(255, 255, 255, 0.92)';
  ctx.fill();
  ctx.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.18)' : 'rgba(15, 23, 42, 0.14)';
  ctx.lineWidth = Math.max(1, size * 0.04);
  ctx.stroke();

  ctx.font = `700 ${Math.round(size * 0.42)}px Manrope, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = isDark ? '#6ee7b7' : '#047857';
  ctx.fillText('N', 0, -size * 0.32);

  ctx.beginPath();
  ctx.moveTo(0, -size * 0.28);
  ctx.lineTo(size * 0.34, size * 0.54);
  ctx.lineTo(0, size * 0.34);
  ctx.lineTo(-size * 0.34, size * 0.54);
  ctx.closePath();
  ctx.fillStyle = isDark ? '#ffffff' : '#0f172a';
  ctx.fill();
  ctx.restore();
}

/** Draw calibrated metric scale bar in bottom-left */
function drawScaleBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  mpp: number,
  uiScale: number,
  language: 'ru' | 'kz',
  placer: LabelPlacer
) {
  const targetPx = 140 * uiScale;
  const targetMeters = targetPx * mpp;
  const candidates = [500, 1000, 2000, 3000, 4000, 5000, 10000];
  let bestMeters = 2000;
  for (const c of candidates) {
    if (c >= targetMeters * 0.65) {
      bestMeters = c;
      break;
    }
  }
  const barPx = bestMeters / mpp;
  const pad = 10 * uiScale;
  const boxW = barPx + pad * 2 + 18 * uiScale;
  const boxH = 38 * uiScale;

  ctx.save();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
  ctx.lineWidth = 1 * uiScale;
  ctx.beginPath();
  ctx.roundRect(x, y - boxH, boxW, boxH, 6 * uiScale);
  ctx.fill();
  ctx.stroke();

  const bx = x + pad;
  const by = y - 14 * uiScale;
  const bh = 5.5 * uiScale;

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(bx, by, barPx / 2, bh);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(bx + barPx / 2, by, barPx / 2, bh);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1 * uiScale;
  ctx.strokeRect(bx, by, barPx, bh);

  const kmUnit = language === 'kz' ? 'км' : 'км';
  const midLabel = bestMeters >= 1000 ? `${bestMeters / 2000}` : `${bestMeters / 2} м`;
  const endLabel = bestMeters >= 1000 ? `${bestMeters / 1000} ${kmUnit}` : `${bestMeters} м`;

  ctx.font = `600 ${Math.round(10.5 * uiScale)}px "IBM Plex Mono", monospace`;
  ctx.fillStyle = '#0f172a';
  ctx.textBaseline = 'bottom';
  ctx.textAlign = 'left';
  ctx.fillText('0', bx, by - 3 * uiScale);
  ctx.textAlign = 'center';
  ctx.fillText(midLabel, bx + barPx / 2, by - 3 * uiScale);
  ctx.textAlign = 'right';
  ctx.fillText(endLabel, bx + barPx + 14 * uiScale, by - 3 * uiScale);

  ctx.restore();
  placer.reserve(x, y - boxH, boxW, boxH, 8 * uiScale);
}

/** Publication-grade Legend Card in top-right with miniature proportional bar chart */
function drawLegendBox(
  ctx: CanvasRenderingContext2D,
  width: number,
  config: MapRenderConfig,
  stats: CityCoverageStats,
  uiScale: number,
  placer: LabelPlacer
) {
  const isKz = config.language === 'kz';
  const isAcc = config.variant === 'accessibility';
  const boxW = Math.round((isAcc ? 294 : 284) * uiScale);
  const pad = Math.round(16 * uiScale);
  const x = width - boxW - Math.round(18 * uiScale);
  const y = Math.round(18 * uiScale);

  const boxH = Math.round(
    (isAcc
      ? config.heatmapStyle === 'discrete'
        ? 258
        : 278
      : config.showRadiusRings
        ? 294
        : 274) * uiScale
  );

  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.16)';
  ctx.shadowBlur = 18 * uiScale;
  ctx.shadowOffsetY = 4 * uiScale;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.beginPath();
  ctx.roundRect(x, y, boxW, boxH, 8 * uiScale);
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.13)';
  ctx.lineWidth = 1 * uiScale;
  ctx.stroke();

  let cy = y + pad;
  const lx = x + pad;
  const innerW = boxW - pad * 2;

  // Legend heading
  ctx.fillStyle = '#0f172a';
  ctx.font = `700 ${Math.round(12.5 * uiScale)}px Manrope, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(isKz ? 'Шартты белгілер' : 'Условные обозначения', lx, cy);
  cy += Math.round(20 * uiScale);

  // Hairline divider
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1 * uiScale;
  ctx.beginPath();
  ctx.moveTo(lx, cy);
  ctx.lineTo(lx + innerW, cy);
  ctx.stroke();
  cy += Math.round(11 * uiScale);

  // Park marker hierarchy legend rows
  drawParkMarker(ctx, lx + 8 * uiScale, cy + 6 * uiScale, 6.5 * uiScale, false, true);
  ctx.fillStyle = '#0f172a';
  ctx.font = `500 ${Math.round(10.8 * uiScale)}px "IBM Plex Sans", sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.fillText(
    isKz ? 'Ірі саябақтар, бақтар, тоғайлар' : 'Крупные парки, сады и рощи',
    lx + 23 * uiScale,
    cy + 6 * uiScale
  );
  cy += Math.round(20 * uiScale);

  drawParkMarker(ctx, lx + 8 * uiScale, cy + 6 * uiScale, 5.5 * uiScale, false, false);
  ctx.fillStyle = '#334155';
  ctx.fillText(
    isKz ? 'Аудандық скверлер мен бульварлар' : 'Районные скверы и бульвары',
    lx + 23 * uiScale,
    cy + 6 * uiScale
  );
  cy += Math.round(21 * uiScale);

  if (isAcc) {
    // Visual stacked city-coverage proportion bar
    ctx.fillStyle = '#475569';
    ctx.font = `600 ${Math.round(10.2 * uiScale)}px "IBM Plex Sans", sans-serif`;
    ctx.textBaseline = 'top';
    ctx.fillText(
      isKz ? 'Қала аумағының қамтылуы:' : 'Баланс доступности территории:',
      lx,
      cy
    );
    cy += Math.round(16 * uiScale);

    const barH = Math.round(9 * uiScale);
    const wNear = Math.max(2, (stats.nearPct / 100) * innerW);
    const wMid = Math.max(2, (stats.midPct / 100) * innerW);
    const wFar = Math.max(0, innerW - wNear - wMid);

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(lx, cy, innerW, barH, 4 * uiScale);
    ctx.clip();
    ctx.fillStyle = '#15803d';
    ctx.fillRect(lx, cy, wNear, barH);
    ctx.fillStyle = '#86efac';
    ctx.fillRect(lx + wNear, cy, wMid, barH);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(lx + wNear + wMid, cy, wFar, barH);
    ctx.restore();
    cy += barH + Math.round(12 * uiScale);

    if (config.heatmapStyle === 'discrete') {
      const rows = [
        {
          color: '#15803d',
          label: `0–${config.nearMeters} м (0–5 мин)`,
          pct: `${stats.nearPct}%`,
        },
        {
          color: '#86efac',
          label: `${config.nearMeters}–${config.midMeters} м (5–10 мин)`,
          pct: `${stats.midPct}%`,
        },
        {
          color: '#dc2626',
          label: isKz
            ? `> ${config.midMeters} м (тапшылық)`
            : `> ${config.midMeters} м (дефицит)`,
          pct: `${stats.farPct}%`,
        },
      ];

      for (const row of rows) {
        ctx.fillStyle = row.color;
        ctx.beginPath();
        ctx.roundRect(lx, cy + 1 * uiScale, 16 * uiScale, 11 * uiScale, 2 * uiScale);
        ctx.fill();
        ctx.strokeStyle = 'rgba(15,23,42,0.16)';
        ctx.lineWidth = 0.7 * uiScale;
        ctx.stroke();

        ctx.fillStyle = '#0f172a';
        ctx.font = `500 ${Math.round(10.8 * uiScale)}px "IBM Plex Sans", sans-serif`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(row.label, lx + 23 * uiScale, cy);

        ctx.fillStyle = '#0f172a';
        ctx.font = `600 ${Math.round(10.8 * uiScale)}px "IBM Plex Mono", monospace`;
        ctx.textAlign = 'right';
        ctx.fillText(row.pct, lx + innerW, cy);
        ctx.textAlign = 'left';
        cy += Math.round(20 * uiScale);
      }
    } else {
      // Rich smooth gradient ramp matching exact multi-stop distance shader
      const barGradH = Math.round(15 * uiScale);
      const grad = ctx.createLinearGradient(lx, 0, lx + innerW, 0);
      grad.addColorStop(0, '#06843e');
      grad.addColorStop(0.22, '#2ed058');
      grad.addColorStop(0.36, '#eecc1c');
      grad.addColorStop(0.56, '#f97016');
      grad.addColorStop(0.78, '#dc2222');
      grad.addColorStop(1, '#800e18');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(lx, cy, innerW, barGradH, 4 * uiScale);
      ctx.fill();
      ctx.strokeStyle = 'rgba(15,23,42,0.18)';
      ctx.lineWidth = 0.75 * uiScale;
      ctx.stroke();

      cy += barGradH + Math.round(5 * uiScale);
      ctx.fillStyle = '#334155';
      ctx.font = `600 ${Math.round(9.5 * uiScale)}px "IBM Plex Mono", monospace`;
      ctx.textBaseline = 'top';
      ctx.textAlign = 'left';
      ctx.fillText('0 м', lx, cy);
      ctx.textAlign = 'center';
      ctx.fillText(`${config.nearMeters}м`, lx + innerW * 0.24, cy);
      ctx.fillText(`${config.midMeters}м`, lx + innerW * 0.42, cy);
      ctx.fillText('1.5 км', lx + innerW * 0.72, cy);
      ctx.textAlign = 'right';
      ctx.fillText('2.2+ км', lx + innerW, cy);
      ctx.textAlign = 'left';
      cy += Math.round(15 * uiScale);

      // Intuitive directional caption
      ctx.font = `500 ${Math.round(9.8 * uiScale)}px "IBM Plex Sans", sans-serif`;
      ctx.fillStyle = '#047857';
      ctx.fillText(isKz ? '← Паркке жақын' : '← Ближе к парку', lx, cy);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#b91c1c';
      ctx.fillText(isKz ? 'Алыс (тапшылық) →' : 'Дальше (краснее) →', lx + innerW, cy);
      ctx.textAlign = 'left';
      cy += Math.round(19 * uiScale);

      // Compact exact percentage summary line
      ctx.fillStyle = '#0f172a';
      ctx.font = `500 ${Math.round(10.2 * uiScale)}px "IBM Plex Mono", monospace`;
      ctx.fillText(
        `≤${config.nearMeters}м: ${stats.nearPct}%  ·  ${config.nearMeters}–${config.midMeters}м: ${stats.midPct}%  ·  >${config.midMeters}м: ${stats.farPct}%`,
        lx,
        cy
      );
      cy += Math.round(17 * uiScale);
    }

    // Divider before city border + average distance
    cy += Math.round(4 * uiScale);
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1 * uiScale;
    ctx.beginPath();
    ctx.moveTo(lx, cy);
    ctx.lineTo(lx + innerW, cy);
    ctx.stroke();
    cy += Math.round(10 * uiScale);

    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2 * uiScale;
    ctx.setLineDash([4 * uiScale, 3 * uiScale]);
    ctx.beginPath();
    ctx.moveTo(lx, cy + 5 * uiScale);
    ctx.lineTo(lx + 18 * uiScale, cy + 5 * uiScale);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#0f172a';
    ctx.font = `500 ${Math.round(10.5 * uiScale)}px "IBM Plex Sans", sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.fillText(
      isKz ? 'Алматы шекарасы · контурлар 500/700 м' : 'Граница Алматы · изолинии 500/700 м',
      lx + 24 * uiScale,
      cy + 5 * uiScale
    );
    cy += Math.round(20 * uiScale);

    ctx.fillStyle = '#64748b';
    ctx.font = `500 ${Math.round(10 * uiScale)}px "IBM Plex Mono", monospace`;
    ctx.textBaseline = 'top';
    ctx.fillText(
      isKz
        ? `Орташа қашықтық: ${stats.avgDistMeters} м`
        : `Среднее расстояние до парка: ${stats.avgDistMeters} м`,
      lx,
      cy
    );
  } else {
    // Map 1 Legend: Optional radius ring + 8 districts mini bar chart
    if (config.showRadiusRings) {
      ctx.beginPath();
      ctx.arc(lx + 8 * uiScale, cy + 6 * uiScale, 6 * uiScale, 0, Math.PI * 2);
      ctx.strokeStyle = '#15803d';
      ctx.lineWidth = 1.4 * uiScale;
      ctx.setLineDash([3 * uiScale, 2 * uiScale]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#0f172a';
      ctx.font = `500 ${Math.round(10.5 * uiScale)}px "IBM Plex Sans", sans-serif`;
      ctx.textBaseline = 'middle';
      ctx.fillText(
        isKz
          ? `Радиус ${config.nearMeters}–${config.midMeters} м`
          : `Контуры ${config.nearMeters}–${config.midMeters} м`,
        lx + 23 * uiScale,
        cy + 6 * uiScale
      );
      cy += Math.round(20 * uiScale);
    }

    ctx.fillStyle = '#475569';
    ctx.font = `600 ${Math.round(10.2 * uiScale)}px "IBM Plex Sans", sans-serif`;
    ctx.textBaseline = 'top';
    ctx.fillText(
      isKz ? 'Аудандар бойынша (саны):' : 'Количество по районам:',
      lx,
      cy
    );
    cy += Math.round(17 * uiScale);

    const sortedDistricts = [...ALMATY_DISTRICTS].sort(
      (a, b) => (stats.byDistrict[b.id]?.parkCount ?? 0) - (stats.byDistrict[a.id]?.parkCount ?? 0)
    );
    const maxCount = Math.max(1, ...sortedDistricts.map((d) => stats.byDistrict[d.id]?.parkCount ?? 0));

    sortedDistricts.forEach((d) => {
      const count = stats.byDistrict[d.id]?.parkCount ?? 0;
      const name = isKz ? d.nameKz.replace(' ауданы', '') : d.shortRu;
      const barStart = lx + Math.round(106 * uiScale);
      const barMaxW = innerW - Math.round(134 * uiScale);
      const barW = Math.max(4 * uiScale, (count / maxCount) * barMaxW);

      ctx.fillStyle = '#1e293b';
      ctx.font = `500 ${Math.round(10.2 * uiScale)}px "IBM Plex Sans", sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(name, lx, cy + 5 * uiScale);

      // Track
      ctx.fillStyle = '#f1f5f9';
      ctx.beginPath();
      ctx.roundRect(barStart, cy + 2 * uiScale, barMaxW, 6 * uiScale, 3 * uiScale);
      ctx.fill();

      // Filled green bar
      ctx.fillStyle = '#15803d';
      ctx.beginPath();
      ctx.roundRect(barStart, cy + 2 * uiScale, barW, 6 * uiScale, 3 * uiScale);
      ctx.fill();

      ctx.fillStyle = '#0f172a';
      ctx.font = `600 ${Math.round(10.2 * uiScale)}px "IBM Plex Mono", monospace`;
      ctx.textAlign = 'right';
      ctx.fillText(String(count), lx + innerW, cy + 5 * uiScale);
      ctx.textAlign = 'left';

      cy += Math.round(18 * uiScale);
    });

    cy += Math.round(4 * uiScale);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.8 * uiScale;
    ctx.setLineDash([4 * uiScale, 3 * uiScale]);
    ctx.beginPath();
    ctx.moveTo(lx, cy + 6 * uiScale);
    ctx.lineTo(lx + 18 * uiScale, cy + 6 * uiScale);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#334155';
    ctx.font = `500 ${Math.round(10.2 * uiScale)}px "IBM Plex Sans", sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.fillText(
      isKz ? 'Алматы қаласының шекарасы' : 'Граница г. Алматы и районов',
      lx + 24 * uiScale,
      cy + 6 * uiScale
    );
  }

  ctx.restore();
  placer.reserve(x, y, boxW, boxH, 10 * uiScale);
}

/** Main unified GIS Canvas Renderer for interactive viewports & high-res PNG exports */
export function renderAlmatyMap(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  viewport: ViewportState,
  parks: ParkItem[],
  config: MapRenderConfig,
  stats: CityCoverageStats,
  options?: { isExport?: boolean; rasterStep?: number }
): { loadedTiles: number } {
  const isExport = options?.isExport ?? false;
  const uiScale = isExport ? Math.max(1, width / 1200) : 1;
  const rasterStep = options?.rasterStep ?? (isExport ? 2 : 3);
  const isDark = config.basemap === 'satellite';
  const mpp = metersPerPixel(viewport.centerLat, viewport.zoom);
  const placer = new LabelPlacer();

  const focusPolygon =
    config.selectedDistrict !== 'all'
      ? DISTRICT_BY_ID[config.selectedDistrict].polygon
      : ALMATY_CITY_BOUNDARY;

  ctx.save();
  ctx.clearRect(0, 0, width, height);

  // 1. Procedural Almaty topographic/urban basemap (always ready)
  drawProceduralAlmatyBasemap(ctx, viewport, width, height, config.basemap, uiScale);

  // 2. Live CORS-safe basemap tiles (Esri World Imagery / Esri World Street Map)
  const maxTileZoom = isExport ? 12 : 14;
  const loadedTiles = drawBasemapTiles(ctx, viewport, width, height, config.basemap, maxTileZoom);

  // 3. Architectural outside-city veil so Almaty's silhouette pops cleanly
  drawOutsideCityVeil(ctx, viewport, width, height, isDark, focusPolygon);

  // 4. Base waterways & arterial roads (underneath Map 1 layers)
  if (config.variant === 'raw') {
    drawAlmatyInfrastructure(ctx, viewport, width, height, {
      isDark,
      hasLoadedTiles: loadedTiles > 0,
      uiScale,
    });
  }

  const activeParks =
    config.selectedDistrict === 'all'
      ? parks
      : parks.filter((p) => p.district === config.selectedDistrict);

  // 5. Variant-specific analytical layer
  if (config.variant === 'accessibility') {
    drawAccessibilityField(ctx, parks, viewport, width, height, config, rasterStep);

    // Subtle crisp avenues & rivers ABOVE the accessibility heatfield so streets are instantly recognizable
    ctx.save();
    tracePolygon(ctx, focusPolygon, viewport, width, height);
    ctx.clip();
    drawAlmatyInfrastructure(ctx, viewport, width, height, {
      isDark: true,
      hasLoadedTiles: loadedTiles > 0,
      uiScale,
      overAccessibility: true,
    });
    ctx.restore();
  } else {
    // Map 1 (Raw Parks): Luminous emerald footprints proportional to real park size
    for (const park of activeParks) {
      const pt = latLngToCanvas(park.lat, park.lng, viewport, width, height);
      const parkRadPx = Math.max(5 * uiScale, park.radiusMeters / mpp);

      // Soft botanical halo around major parks so green corridors read at a glance
      const grad = ctx.createRadialGradient(pt.x, pt.y, parkRadPx * 0.2, pt.x, pt.y, parkRadPx * 1.35);
      grad.addColorStop(0, isDark ? 'rgba(34, 197, 94, 0.50)' : 'rgba(21, 128, 61, 0.36)');
      grad.addColorStop(0.72, isDark ? 'rgba(34, 197, 94, 0.22)' : 'rgba(22, 163, 74, 0.16)');
      grad.addColorStop(1, 'rgba(22, 163, 74, 0)');

      ctx.beginPath();
      ctx.arc(pt.x, pt.y, parkRadPx * 1.35, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();

      // Crisp inner footprint ring
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, parkRadPx, 0, Math.PI * 2);
      ctx.strokeStyle = isDark ? 'rgba(134, 239, 172, 0.65)' : 'rgba(21, 128, 61, 0.48)';
      ctx.lineWidth = 1.0 * uiScale;
      ctx.stroke();

      // Optional 500m / 700m distance rings (off by default on Map 1 for clean viewing)
      if (config.showRadiusRings) {
        const nearRadPx = (park.radiusMeters + config.nearMeters) / mpp;
        const midRadPx = (park.radiusMeters + config.midMeters) / mpp;

        ctx.beginPath();
        ctx.arc(pt.x, pt.y, nearRadPx, 0, Math.PI * 2);
        ctx.strokeStyle = isDark ? 'rgba(74, 222, 128, 0.50)' : 'rgba(21, 128, 61, 0.34)';
        ctx.lineWidth = 1.05 * uiScale;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(pt.x, pt.y, midRadPx, 0, Math.PI * 2);
        ctx.strokeStyle = isDark ? 'rgba(251, 191, 36, 0.42)' : 'rgba(217, 119, 6, 0.32)';
        ctx.lineWidth = 0.95 * uiScale;
        ctx.setLineDash([4 * uiScale, 4 * uiScale]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  }

  // 6. District boundaries
  if (config.showDistrictBorders) {
    for (const district of ALMATY_DISTRICTS) {
      const isSelected = config.selectedDistrict === district.id;
      tracePolygon(ctx, district.polygon, viewport, width, height);
      ctx.strokeStyle = isSelected
        ? '#0f172a'
        : isDark || config.variant === 'accessibility'
          ? 'rgba(255, 255, 255, 0.42)'
          : 'rgba(30, 41, 59, 0.38)';
      ctx.lineWidth = (isSelected ? 2.2 : 1.0) * uiScale;
      ctx.setLineDash(isSelected ? [] : [5 * uiScale, 4 * uiScale]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  // 7. Outer Almaty city boundary (signature crisp dashed frame with subtle casing)
  ctx.save();
  tracePolygon(ctx, ALMATY_CITY_BOUNDARY, viewport, width, height);
  if (isDark || config.variant === 'accessibility') {
    ctx.strokeStyle = 'rgba(9, 15, 14, 0.78)';
    ctx.lineWidth = 4.5 * uiScale;
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.3 * uiScale;
    ctx.setLineDash([8 * uiScale, 5 * uiScale]);
    ctx.stroke();
    ctx.setLineDash([]);
  } else {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 4.2 * uiScale;
    ctx.stroke();

    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.1 * uiScale;
    ctx.setLineDash([8 * uiScale, 5 * uiScale]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();

  // 8. Reserve Chrome Areas in LabelPlacer BEFORE placing map labels so zero labels hide under UI
  const isCompactViewport = !isExport && width < 560;
  if (!isCompactViewport) {
    drawTitleAndNorthPlaque(ctx, config, stats, uiScale, isDark, placer);
  } else {
    drawCompactNorthArrow(ctx, 36, 44, 22, isDark);
    placer.reserve(10, 14, 54, 58, 4);
  }

  drawScaleBar(
    ctx,
    Math.round(18 * uiScale),
    height - Math.round(18 * uiScale),
    mpp,
    isCompactViewport ? 0.85 : uiScale,
    config.language,
    placer
  );

  if (config.showLegend && !isCompactViewport) {
    drawLegendBox(ctx, width, config, stats, uiScale, placer);
  }

  if (!isCompactViewport) {
    ctx.save();
    ctx.font = `500 ${Math.round(9.8 * uiScale)}px "IBM Plex Mono", monospace`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    const caption =
      config.language === 'kz'
        ? 'Алматы қ. · WGS84 (43.25°N, 76.92°E)'
        : 'г. Алматы · WGS84 (43.25°N, 76.92°E)';
    const capW = ctx.measureText(caption).width + 14 * uiScale;
    const capH = 22 * uiScale;
    const capX = width - capW - 18 * uiScale;
    const capY = height - capH - 18 * uiScale;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.90)';
    ctx.beginPath();
    ctx.roundRect(capX, capY, capW, capH, 5 * uiScale);
    ctx.fill();
    ctx.fillStyle = '#334155';
    ctx.fillText(caption, width - 25 * uiScale, height - 23 * uiScale);
    ctx.restore();
    placer.reserve(capX, capY, capW, capH, 6 * uiScale);
  }

  // 9. Focus radius circles for hovered or selected park (like 2GIS highlight!)
  const focusParkId = config.hoveredParkId || config.selectedParkId;
  if (focusParkId) {
    const fp = parks.find((p) => p.id === focusParkId);
    if (fp) {
      const pt = latLngToCanvas(fp.lat, fp.lng, viewport, width, height);
      const nearRadPx = (fp.radiusMeters + config.nearMeters) / mpp;
      const midRadPx = (fp.radiusMeters + config.midMeters) / mpp;

      ctx.save();
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, nearRadPx, 0, Math.PI * 2);
      ctx.strokeStyle = '#15803d';
      ctx.lineWidth = 2.2 * uiScale;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(pt.x, pt.y, midRadPx, 0, Math.PI * 2);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.0 * uiScale;
      ctx.setLineDash([6 * uiScale, 4 * uiScale]);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.font = `600 ${Math.round(10.5 * uiScale)}px "IBM Plex Mono", monospace`;
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3 * uiScale;
      ctx.textAlign = 'center';
      ctx.strokeText(`${config.nearMeters} м`, pt.x, pt.y - nearRadPx - 5 * uiScale);
      ctx.fillText(`${config.nearMeters} м`, pt.x, pt.y - nearRadPx - 5 * uiScale);
      ctx.strokeText(`${config.midMeters} м`, pt.x, pt.y - midRadPx - 5 * uiScale);
      ctx.fillText(`${config.midMeters} м`, pt.x, pt.y - midRadPx - 5 * uiScale);
      ctx.restore();
    }
  }

  // 10. Park markers across Almaty (clean size hierarchy)
  if (config.showParkMarkers) {
    const baseR =
      (config.variant === 'accessibility'
        ? viewport.zoom >= 13
          ? 6.4
          : 4.9
        : viewport.zoom >= 13
          ? 7.2
          : 5.4) * uiScale;

    // Draw smaller squares first, major iconic parks on top
    const orderedParks = [...activeParks].sort((a, b) => a.radiusMeters - b.radiusMeters);

    for (const park of orderedParks) {
      const pt = latLngToCanvas(park.lat, park.lng, viewport, width, height);
      const isHighlighted =
        park.id === config.selectedParkId || park.id === config.hoveredParkId;
      const isMajor = park.radiusMeters >= 165 || ANCHOR_PARK_IDS.has(park.id);
      const r = baseR * (isMajor ? 1.24 : 0.92) * (isHighlighted ? 1.35 : 1);

      drawParkMarker(ctx, pt.x, pt.y, r, isHighlighted, isMajor);
    }
  }

  // 11. District labels (clean pill-free architectural typography with crisp halo)
  if (config.showDistrictLabels) {
    const isKz = config.language === 'kz';
    const useLightText = isDark || config.variant === 'accessibility';

    for (const district of ALMATY_DISTRICTS) {
      const pt = latLngToCanvas(district.center.lat, district.center.lng, viewport, width, height);
      const ds = stats.byDistrict[district.id];
      const baseName = isKz ? district.nameKz.replace(' ауданы', '') : district.shortRu;
      const mainLabel = baseName.toUpperCase();
      const subLabel =
        config.variant === 'raw'
          ? `${ds?.parkCount ?? 0} ${isKz ? 'нысан' : 'зон'}`
          : `≤${config.midMeters}м: ${(ds?.nearPct ?? 0) + (ds?.midPct ?? 0)}%`;

      ctx.save();
      ctx.font = `700 ${Math.round(11.2 * uiScale)}px Manrope, sans-serif`;
      const tw = ctx.measureText(mainLabel).width;
      const th = Math.round(24 * uiScale);

      // Always place district names cleanly and reserve their space in placer
      placer.reserve(pt.x - tw / 2, pt.y - th / 2, tw, th, 4 * uiScale);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 4.2 * uiScale;
      ctx.strokeStyle = useLightText ? 'rgba(9, 15, 14, 0.92)' : 'rgba(255, 255, 255, 0.96)';
      ctx.strokeText(mainLabel, pt.x, pt.y - 5 * uiScale);
      ctx.fillStyle = useLightText ? '#ffffff' : '#0f172a';
      ctx.fillText(mainLabel, pt.x, pt.y - 5 * uiScale);

      // Subtle district metric subtitle right underneath
      ctx.font = `600 ${Math.round(9.4 * uiScale)}px "IBM Plex Mono", monospace`;
      ctx.lineWidth = 3.4 * uiScale;
      ctx.strokeText(subLabel, pt.x, pt.y + 8 * uiScale);
      ctx.fillStyle = useLightText ? '#a7f3d0' : '#047857';
      ctx.fillText(subLabel, pt.x, pt.y + 8 * uiScale);
      ctx.restore();
    }
  }

  // 12. Collision-free iconic anchor park labels (so viewer immediately recognizes key Almaty parks!)
  const showAnchorLabels =
    config.showParkLabels || (config.variant === 'raw' && !isCompactViewport);

  if (config.showParkMarkers && (showAnchorLabels || focusParkId)) {
    const isKz = config.language === 'kz';
    const useLightText = isDark && config.variant === 'accessibility';

    for (const park of activeParks) {
      const isHighlighted =
        park.id === config.selectedParkId || park.id === config.hoveredParkId;
      const isAnchor = ANCHOR_PARK_IDS.has(park.id);
      const shouldTry =
        isHighlighted ||
        (config.showParkLabels && (isAnchor || viewport.zoom >= 12.8)) ||
        (showAnchorLabels && isAnchor);

      if (!shouldTry) continue;

      const pt = latLngToCanvas(park.lat, park.lng, viewport, width, height);
      const rawName = isKz ? park.nameKz : park.nameRu;
      // Shorten overly long official names slightly for clean cartographic elegance
      const label = rawName
        .replace('Центральный парк (ЦПКиО)', 'ЦПКиО им. Горького')
        .replace('Парк им. 28 гвардейцев-панфиловцев', '28 панфиловцев')
        .replace('Парк Первого Президента РК', 'Парк Первого Президента')
        .replace('Главный Ботанический сад', 'Ботанический сад')
        .replace('Family Park (Семейный парк)', 'Family Park')
        .replace('Парк «Желтоксан» (Майлина)', 'Парк «Желтоксан»')
        .replace('Парк у театра «Алатау» (Нуркент)', 'Парк «Алатау»')
        .replace('Парк «Шугыла» (у акимата)', 'Парк «Шугыла»');

      ctx.save();
      ctx.font = `${isHighlighted ? 700 : 600} ${Math.round((isHighlighted ? 11.2 : 9.8) * uiScale)}px "IBM Plex Sans", sans-serif`;
      const tw = ctx.measureText(label).width;
      const th = Math.round(13 * uiScale);
      const ly = pt.y + Math.round(12 * uiScale);

      if (isHighlighted || placer.tryPlaceCentered(pt.x, ly, tw, th, 4 * uiScale)) {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 3.2 * uiScale;
        ctx.strokeStyle = useLightText ? 'rgba(9, 15, 14, 0.90)' : 'rgba(255, 255, 255, 0.96)';
        ctx.strokeText(label, pt.x, ly);
        ctx.fillStyle = isHighlighted ? '#064e3b' : useLightText ? '#ecfdf5' : '#065f46';
        ctx.fillText(label, pt.x, ly);
      }
      ctx.restore();
    }
  }

  // 13. Sparse, collision-free Almaty orientation labels (key avenues, Airport, Zailiyskiy Alatau)
  if (!isCompactViewport) {
    const isKz = config.language === 'kz';
    const useLight = isDark || config.variant === 'accessibility';

    for (const item of ALMATY_ORIENTATION_LABELS) {
      // On light street map tiles, roads already have native street names; show nature & airport anchors
      if (config.variant === 'raw' && loadedTiles > 0 && item.kind === 'road') continue;

      const pt = latLngToCanvas(item.lat, item.lng, viewport, width, height);
      const text = isKz ? item.labelKz : item.labelRu;
      ctx.save();
      const fontSize = Math.round((item.kind === 'nature' ? 11.5 : 9.5) * uiScale);
      ctx.font = `${item.kind === 'nature' ? 'italic 600' : '500'} ${fontSize}px "IBM Plex Sans", sans-serif`;
      const tw = ctx.measureText(text).width;
      const th = Math.round(12 * uiScale);

      if (placer.tryPlaceCentered(pt.x, pt.y, tw, th, 6 * uiScale)) {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.lineWidth = 3 * uiScale;
        ctx.strokeStyle = useLight ? 'rgba(9, 15, 14, 0.80)' : 'rgba(255, 255, 255, 0.92)';
        ctx.strokeText(text, pt.x, pt.y);
        ctx.fillStyle =
          item.kind === 'nature'
            ? useLight
              ? 'rgba(226, 232, 240, 0.85)'
              : 'rgba(71, 85, 105, 0.85)'
            : useLight
              ? 'rgba(241, 245, 249, 0.82)'
              : 'rgba(51, 65, 85, 0.78)';
        ctx.fillText(text, pt.x, pt.y);
      }
      ctx.restore();
    }
  }

  ctx.restore();
  return { loadedTiles };
}

/**
 * Generates a crisp, publication-ready high-resolution PNG Data URL
 * framed cleanly around the entire city of Almaty.
 */
export async function generateHighResMapPng(
  parks: ParkItem[],
  config: MapRenderConfig,
  stats: CityCoverageStats,
  resolution: ExportResolution = 'hd'
): Promise<string> {
  const width = resolution === 'uhd' ? 3200 : 2400;
  const height = resolution === 'uhd' ? 2133 : 1600;

  const viewport = fitPolygonToViewport(
    config.selectedDistrict !== 'all'
      ? DISTRICT_BY_ID[config.selectedDistrict].polygon
      : ALMATY_CITY_BOUNDARY,
    width,
    height,
    0.085
  );

  // Shift center slightly right so the top-right Legend never covers eastern Medeu/Turksib
  const exportViewport: ViewportState = {
    ...viewport,
    centerLng: viewport.centerLng + 0.022,
  };

  // Preload basemap tiles cleanly at zoom <= 12 so every tile across Almaty finishes loading
  const { tiles } = getRequiredTiles(exportViewport, width, height, 12);
  await preloadTilesForViewport(config.basemap, tiles, 7500);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  renderAlmatyMap(ctx, width, height, exportViewport, parks, config, stats, {
    isExport: true,
    rasterStep: resolution === 'uhd' ? 3 : 2,
  });

  return canvas.toDataURL('image/png');
}
