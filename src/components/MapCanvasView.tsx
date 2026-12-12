import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Compass,
  Download,
  Loader2,
  Maximize2,
  Minus,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { ALMATY_CITY_BOUNDARY, DISTRICT_BY_ID } from '../gis/almatyGeo';
import {
  canvasToLatLng,
  detectDistrictForPoint,
  fitPolygonToViewport,
  latLngToCanvas,
  latToWorldY,
  lngToWorldX,
  nearestParkDistance,
  worldXToLng,
  worldYToLat,
} from '../gis/almatyMetrics';
import { renderAlmatyMap } from '../gis/mapRenderer';
import { subscribeTileUpdates } from '../gis/tileCache';
import type {
  CityCoverageStats,
  MapRenderConfig,
  ParkCategory,
  ParkItem,
  ViewportState,
} from '../gis/types';

interface MapCanvasViewProps {
  parks: ParkItem[];
  config: MapRenderConfig;
  stats: CityCoverageStats;
  viewport: ViewportState;
  onViewportChange: (vp: ViewportState) => void;
  onConfigChange: (patch: Partial<MapRenderConfig>) => void;
  isAddingPark: boolean;
  onCancelAddPark: () => void;
  onAddParkAt: (park: Omit<ParkItem, 'id'>) => void;
  onDeletePark: (parkId: string) => void;
  onDownloadCurrentPng: () => void;
  isExporting: boolean;
}

export function MapCanvasView({
  parks,
  config,
  stats,
  viewport,
  onViewportChange,
  onConfigChange,
  isAddingPark,
  onCancelAddPark,
  onAddParkAt,
  onDeletePark,
  onDownloadCurrentPng,
  isExporting,
}: MapCanvasViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [size, setSize] = useState({ width: 960, height: 680 });
  const [tileTick, setTileTick] = useState(0);
  const [cursorReadout, setCursorReadout] = useState<{
    lat: number;
    lng: number;
    distMeters: number;
    nearestName: string;
  } | null>(null);

  const [pendingPoint, setPendingPoint] = useState<{ lat: number; lng: number } | null>(null);
  const [newParkName, setNewParkName] = useState('');
  const [newParkCategory, setNewParkCategory] = useState<ParkCategory>('square');
  const [newParkRadius, setNewParkRadius] = useState(90);

  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    startViewport: ViewportState;
  }>({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    startViewport: viewport,
  });

  // Track container dimensions cleanly
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 100 && rect.height > 100) {
        setSize({ width: Math.round(rect.width), height: Math.round(rect.height) });
      }
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Re-render smoothly whenever external tiles finish loading
  useEffect(() => {
    let timer: number | null = null;
    const unsub = subscribeTileUpdates(() => {
      if (timer !== null) return;
      timer = window.setTimeout(() => {
        timer = null;
        setTileTick((t) => t + 1);
      }, 90);
    });
    return () => {
      unsub();
      if (timer !== null) window.clearTimeout(timer);
    };
  }, []);

  // Paint map canvas whenever viewport, parks, config, size, or tiles change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(size.width * dpr);
    canvas.height = Math.round(size.height * dpr);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    renderAlmatyMap(ctx, size.width, size.height, viewport, parks, config, stats, {
      isExport: false,
      rasterStep: 3,
    });
    ctx.restore();
  }, [size, viewport, parks, config, stats, tileTick]);

  const handleFitAlmaty = useCallback(() => {
    const fitted = fitPolygonToViewport(ALMATY_CITY_BOUNDARY, size.width, size.height, 0.08);
    onViewportChange({
      ...fitted,
      centerLng: fitted.centerLng + 0.018,
    });
    onConfigChange({ selectedDistrict: 'all', selectedParkId: null });
  }, [size.width, size.height, onViewportChange, onConfigChange]);

  const handleZoom = useCallback(
    (delta: number) => {
      onViewportChange({
        ...viewport,
        zoom: Math.max(10.5, Math.min(15.5, viewport.zoom + delta)),
      });
    },
    [viewport, onViewportChange]
  );

  const findParkAtPixel = useCallback(
    (px: number, py: number): ParkItem | null => {
      let best: ParkItem | null = null;
      let bestDist = 14;
      for (const park of parks) {
        if (config.selectedDistrict !== 'all' && park.district !== config.selectedDistrict) {
          continue;
        }
        const pt = latLngToCanvas(park.lat, park.lng, viewport, size.width, size.height);
        const d = Math.hypot(px - pt.x, py - pt.y);
        if (d < bestDist) {
          bestDist = d;
          best = park;
        }
      }
      return best;
    },
    [parks, config.selectedDistrict, viewport, size.width, size.height]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX - rect.left,
      startY: e.clientY - rect.top,
      startViewport: viewport,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    if (dragRef.current.active) {
      const dx = px - dragRef.current.startX;
      const dy = py - dragRef.current.startY;
      if (Math.hypot(dx, dy) > 4) {
        dragRef.current.moved = true;
      }
      if (dragRef.current.moved) {
        const startVp = dragRef.current.startViewport;
        const cx = lngToWorldX(startVp.centerLng, startVp.zoom) - dx;
        const cy = latToWorldY(startVp.centerLat, startVp.zoom) - dy;
        onViewportChange({
          ...startVp,
          centerLng: Math.max(76.6, Math.min(77.25, worldXToLng(cx, startVp.zoom))),
          centerLat: Math.max(43.05, Math.min(43.48, worldYToLat(cy, startVp.zoom))),
        });
        return;
      }
    }

    const latLng = canvasToLatLng(px, py, viewport, size.width, size.height);
    const { distanceMeters: dist, nearestPark } = nearestParkDistance(
      latLng.lat,
      latLng.lng,
      parks
    );
    setCursorReadout({
      lat: latLng.lat,
      lng: latLng.lng,
      distMeters: Math.round(dist),
      nearestName: nearestPark
        ? config.language === 'kz'
          ? nearestPark.nameKz
          : nearestPark.nameRu
        : '—',
    });

    const hovered = findParkAtPixel(px, py);
    const nextHoverId = hovered ? hovered.id : null;
    if (nextHoverId !== config.hoveredParkId) {
      onConfigChange({ hoveredParkId: nextHoverId });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const wasMoved = dragRef.current.moved;
    dragRef.current.active = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if capture was already released
    }

    if (wasMoved) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    if (isAddingPark) {
      const latLng = canvasToLatLng(px, py, viewport, size.width, size.height);
      setPendingPoint(latLng);
      setNewParkName('');
      return;
    }

    const hit = findParkAtPixel(px, py);
    onConfigChange({ selectedParkId: hit ? hit.id : null });
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.35 : -0.35;
    handleZoom(delta);
  };

  const handleConfirmAddPark = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingPoint) return;
    const cleanName = newParkName.trim();
    if (!cleanName) return;
    const district = detectDistrictForPoint(pendingPoint.lat, pendingPoint.lng);
    onAddParkAt({
      nameRu: cleanName,
      nameKz: cleanName,
      district,
      category: newParkCategory,
      lat: Number(pendingPoint.lat.toFixed(5)),
      lng: Number(pendingPoint.lng.toFixed(5)),
      radiusMeters: newParkRadius,
      isCustom: true,
    });
    setPendingPoint(null);
    setNewParkName('');
  };

  const selectedPark = config.selectedParkId
    ? parks.find((p) => p.id === config.selectedParkId) ?? null
    : null;

  return (
    <div
      ref={containerRef}
      data-testid="map-viewport"
      data-map-variant={config.variant}
      data-map-language={config.language}
      data-heatmap-style={config.heatmapStyle}
      className="relative flex-1 min-h-[460px] lg:min-h-0 bg-slate-200 overflow-hidden select-none"
    >
      <canvas
        ref={canvasRef}
        data-testid="almaty-map-canvas"
        aria-label={
          config.variant === 'accessibility'
            ? 'Интерактивная карта пешеходной доступности зелёных зон Алматы'
            : 'Интерактивная карта парков и скверов Алматы'
        }
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => {
          dragRef.current.active = false;
          setCursorReadout(null);
          if (config.hoveredParkId) onConfigChange({ hoveredParkId: null });
        }}
        onWheel={handleWheel}
        className={`w-full h-full block ${isAddingPark ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'}`}
      />

      {/* Left-Side Vertical Map Controls */}
      <div className="absolute left-4 top-24 flex flex-col gap-1.5 z-10">
        <div className="bg-white/95 border border-slate-200 rounded-md shadow-xs overflow-hidden flex flex-col">
          <button
            type="button"
            onClick={() => handleZoom(0.55)}
            aria-label="Приблизить карту"
            className="w-9 h-9 flex items-center justify-center text-slate-700 hover:bg-slate-100 border-b border-slate-200 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => handleZoom(-0.55)}
            aria-label="Отдалить карту"
            className="w-9 h-9 flex items-center justify-center text-slate-700 hover:bg-slate-100 border-b border-slate-200 cursor-pointer"
          >
            <Minus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleFitAlmaty}
            aria-label="Показать всю Алматы"
            title="Показать всю Алматы"
            className="w-9 h-9 flex items-center justify-center text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={onDownloadCurrentPng}
          disabled={isExporting}
          aria-label="Скачать текущую карту в PNG"
          title="Скачать текущую карту в PNG"
          className="w-9 h-9 bg-white/95 border border-slate-200 rounded-md shadow-xs flex items-center justify-center text-emerald-700 hover:bg-emerald-50 cursor-pointer"
        >
          {isExporting ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Download className="w-4 h-4" />
          )}
        </button>
      </div>

      {/* Add-Park Mode Banner */}
      {isAddingPark && !pendingPoint && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-20 bg-slate-900/95 text-white px-4 py-2 rounded-md shadow-md flex items-center gap-3 text-xs">
          <span>Кликните на любую точку Алматы, чтобы добавить парк или сквер</span>
          <button
            type="button"
            onClick={onCancelAddPark}
            className="text-slate-300 hover:text-white underline cursor-pointer"
          >
            Отмена
          </button>
        </div>
      )}

      {/* New Park Creation Dialog */}
      {pendingPoint && (
        <div
          role="dialog"
          aria-label="Новый парк на карте"
          className="absolute top-16 left-1/2 -translate-x-1/2 z-30 w-80 bg-white border border-slate-200 rounded-lg shadow-lg p-4"
        >
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-slate-900">Добавить зелёную зону</h3>
            <button
              type="button"
              aria-label="Закрыть"
              onClick={() => setPendingPoint(null)}
              className="text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <form onSubmit={handleConfirmAddPark} className="space-y-3">
            <div className="text-[11px] font-mono text-slate-500">
              {pendingPoint.lat.toFixed(4)}°N, {pendingPoint.lng.toFixed(4)}°E ·{' '}
              {DISTRICT_BY_ID[detectDistrictForPoint(pendingPoint.lat, pendingPoint.lng)].shortRu}
            </div>
            <div>
              <label htmlFor="new-park-name" className="block text-xs font-medium text-slate-700 mb-1">
                Название парка или сквера
              </label>
              <input
                id="new-park-name"
                type="text"
                required
                autoFocus
                value={newParkName}
                onChange={(e) => setNewParkName(e.target.value)}
                placeholder="Например: Сквер Достык"
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md focus:outline-none focus:border-emerald-600"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="new-park-cat" className="block text-xs font-medium text-slate-700 mb-1">
                  Тип
                </label>
                <select
                  id="new-park-cat"
                  value={newParkCategory}
                  onChange={(e) => setNewParkCategory(e.target.value as ParkCategory)}
                  className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                >
                  <option value="park">Парк</option>
                  <option value="square">Сквер</option>
                  <option value="boulevard">Бульвар</option>
                  <option value="grove">Роща</option>
                  <option value="garden">Сад</option>
                </select>
              </div>
              <div>
                <label htmlFor="new-park-rad" className="block text-xs font-medium text-slate-700 mb-1">
                  Радиус (м)
                </label>
                <input
                  id="new-park-rad"
                  type="number"
                  min={30}
                  max={450}
                  step={10}
                  value={newParkRadius}
                  onChange={(e) => setNewParkRadius(Number(e.target.value))}
                  className="w-full px-2 py-1.5 text-xs font-mono border border-slate-300 rounded-md"
                />
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPendingPoint(null)}
                className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-md cursor-pointer"
              >
                Отмена
              </button>
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer"
              >
                Сохранить метку
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Selected Park Detail Card */}
      {selectedPark && (
        <div className="absolute left-16 top-24 z-20 w-64 bg-white/96 border border-slate-200 rounded-md shadow-md p-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-slate-900">
                {config.language === 'kz' ? selectedPark.nameKz : selectedPark.nameRu}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                {DISTRICT_BY_ID[selectedPark.district].nameRu}
              </div>
            </div>
            <button
              type="button"
              aria-label="Закрыть карточку парка"
              onClick={() => onConfigChange({ selectedParkId: null })}
              className="text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-600 font-mono tabular-nums">
            <span>
              {selectedPark.lat.toFixed(4)}°N, {selectedPark.lng.toFixed(4)}°E
            </span>
            <span>R≈{selectedPark.radiusMeters} м</span>
          </div>
          <div className="mt-2 text-[11px] text-emerald-700">
            Показаны кольца {config.nearMeters} м и {config.midMeters} м
          </div>
          {selectedPark.isCustom && (
            <button
              type="button"
              onClick={() => onDeletePark(selectedPark.id)}
              className="mt-2 inline-flex items-center gap-1 text-[11px] text-red-600 hover:underline cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              <span>Удалить метку</span>
            </button>
          )}
        </div>
      )}

      {/* Subtle Bottom-Center Live Cursor Distance Readout */}
      {cursorReadout && (
        <div className="hidden md:flex absolute bottom-4 left-1/2 -translate-x-1/2 z-10 items-center gap-2.5 px-3 py-1.5 bg-white/92 border border-slate-200 rounded-md text-[11px] text-slate-700 pointer-events-none">
          <Compass className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
          <span className="font-mono tabular-nums">
            {cursorReadout.lat.toFixed(4)}°N, {cursorReadout.lng.toFixed(4)}°E
          </span>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <span>
            До ближайшего парка:{' '}
            <strong
              className={`font-mono tabular-nums ${
                cursorReadout.distMeters <= config.nearMeters
                  ? 'text-emerald-700'
                  : cursorReadout.distMeters <= config.midMeters
                    ? 'text-emerald-600'
                    : 'text-red-600'
              }`}
            >
              {cursorReadout.distMeters} м
            </strong>{' '}
            ({cursorReadout.nearestName})
          </span>
        </div>
      )}
    </div>
  );
}
