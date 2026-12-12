import { useEffect, useState } from 'react';
import { Check, Download, Expand, Loader2, RefreshCw, X } from 'lucide-react';
import { ALMATY_DISTRICTS } from '../gis/almatyGeo';
import { generateHighResMapPng } from '../gis/mapRenderer';
import type {
  BasemapStyle,
  CityCoverageStats,
  ExportResolution,
  HeatmapStyle,
  MapLanguage,
  MapRenderConfig,
  ParkItem,
} from '../gis/types';

interface DualPngGalleryProps {
  parks: ParkItem[];
  baseConfig: MapRenderConfig;
  stats: CityCoverageStats;
  resolution: ExportResolution;
  onResolutionChange: (res: ExportResolution) => void;
  onConfigChange: (patch: Partial<MapRenderConfig>) => void;
  onDownloadPng: (dataUrl: string, filename: string) => void;
  onDownloadBothPng: () => void;
  isExporting: boolean;
  lastExportMessage: string | null;
}

export function DualPngGallery({
  parks,
  baseConfig,
  stats,
  resolution,
  onResolutionChange,
  onConfigChange,
  onDownloadPng,
  onDownloadBothPng,
  isExporting,
  lastExportMessage,
}: DualPngGalleryProps) {
  const [map1Basemap, setMap1Basemap] = useState<BasemapStyle>('light');
  const [map2Basemap, setMap2Basemap] = useState<BasemapStyle>('satellite');
  const [map1Rings, setMap1Rings] = useState<boolean>(false);
  const [map1Url, setMap1Url] = useState<string | null>(null);
  const [map2Url, setMap2Url] = useState<string | null>(null);
  const [rendering, setRendering] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const [lightbox, setLightbox] = useState<{
    title: string;
    url: string;
    which: 'map1' | 'map2';
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    setRendering(true);

    const map1Config: MapRenderConfig = {
      ...baseConfig,
      variant: 'raw',
      basemap: map1Basemap,
      showRadiusRings: map1Rings,
      showDistrictBorders: true,
      showDistrictLabels: true,
      showParkMarkers: true,
      showLegend: true,
      selectedDistrict: 'all',
      selectedParkId: null,
      hoveredParkId: null,
    };

    const map2Config: MapRenderConfig = {
      ...baseConfig,
      variant: 'accessibility',
      basemap: map2Basemap,
      showDistrictBorders: true,
      showDistrictLabels: true,
      showParkMarkers: true,
      showLegend: true,
      selectedDistrict: 'all',
      selectedParkId: null,
      hoveredParkId: null,
    };

    Promise.all([
      generateHighResMapPng(parks, map1Config, stats, 'hd'),
      generateHighResMapPng(parks, map2Config, stats, 'hd'),
    ])
      .then(([url1, url2]) => {
        if (cancelled) return;
        setMap1Url(url1);
        setMap2Url(url2);
        setRendering(false);
      })
      .catch(() => {
        if (!cancelled) setRendering(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    parks,
    baseConfig.nearMeters,
    baseConfig.midMeters,
    baseConfig.farRedMeters,
    baseConfig.heatmapStyle,
    baseConfig.language,
    baseConfig.opacity,
    baseConfig.showParkLabels,
    stats,
    map1Basemap,
    map2Basemap,
    map1Rings,
    refreshKey,
  ]);

  useEffect(() => {
    if (!lightbox) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightbox(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightbox]);

  const handleDownloadSingle = async (which: 'map1' | 'map2') => {
    if (which === 'map1') {
      if (resolution === 'hd' && map1Url) {
        onDownloadPng(map1Url, `almaty_map1_parks_${baseConfig.language}.png`);
        return;
      }
      const url = await generateHighResMapPng(
        parks,
        {
          ...baseConfig,
          variant: 'raw',
          basemap: map1Basemap,
          showRadiusRings: map1Rings,
          selectedDistrict: 'all',
          selectedParkId: null,
          hoveredParkId: null,
        },
        stats,
        resolution
      );
      onDownloadPng(url, `almaty_map1_parks_${baseConfig.language}.png`);
    } else {
      if (resolution === 'hd' && map2Url) {
        onDownloadPng(
          map2Url,
          `almaty_map2_accessibility_${baseConfig.nearMeters}_${baseConfig.midMeters}m_${baseConfig.language}.png`
        );
        return;
      }
      const url = await generateHighResMapPng(
        parks,
        {
          ...baseConfig,
          variant: 'accessibility',
          basemap: map2Basemap,
          selectedDistrict: 'all',
          selectedParkId: null,
          hoveredParkId: null,
        },
        stats,
        resolution
      );
      onDownloadPng(
        url,
        `almaty_map2_accessibility_${baseConfig.nearMeters}_${baseConfig.midMeters}m_${baseConfig.language}.png`
      );
    }
  };

  const sortedDistricts = [...ALMATY_DISTRICTS].sort((a, b) => {
    const sa = stats.byDistrict[a.id];
    const sb = stats.byDistrict[b.id];
    return sb.nearPct + sb.midPct - (sa.nearPct + sa.midPct);
  });

  return (
    <main className="flex-1 overflow-y-auto bg-slate-50">
      <div className="max-w-[1440px] mx-auto px-4 lg:px-8 py-6 space-y-6">
        {/* Toolbar Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-4 border-b border-slate-200">
          <div className="space-y-1">
            <h1 className="text-xl lg:text-2xl font-bold tracking-tight text-slate-900">
              Две итоговые PNG-карты г. Алматы
            </h1>
            <p className="text-sm text-slate-600">
              Все 8 районов · {stats.totalParks} парков и скверов · зоны {baseConfig.nearMeters}–
              {baseConfig.midMeters} м · покрытие ≤{baseConfig.midMeters} м:{' '}
              <span className="font-mono tabular-nums font-medium text-emerald-700">
                {stats.nearPct + stats.midPct}%
              </span>
              , дефицит &gt;{baseConfig.midMeters} м:{' '}
              <span className="font-mono tabular-nums font-medium text-red-600">
                {stats.farPct}%
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Language Switcher */}
            <div className="flex items-center p-1 bg-slate-200/70 rounded-md">
              {(['ru', 'kz'] as MapLanguage[]).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => onConfigChange({ language: lang })}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                    baseConfig.language === lang
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {lang.toUpperCase()}
                </button>
              ))}
            </div>

            {/* Heatmap Style Switcher */}
            <div className="flex items-center p-1 bg-slate-200/70 rounded-md">
              {(
                [
                  { id: 'gradient', label: 'Градиент (зелёный → красный)' },
                  { id: 'discrete', label: 'Зоны 500/700 м' },
                ] as { id: HeatmapStyle; label: string }[]
              ).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => onConfigChange({ heatmapStyle: st.id })}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                    baseConfig.heatmapStyle === st.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            {/* Resolution Switcher */}
            <div className="flex items-center p-1 bg-slate-200/70 rounded-md">
              {(
                [
                  { id: 'hd', label: '2400×1600' },
                  { id: 'uhd', label: '3200×2133 4K' },
                ] as { id: ExportResolution; label: string }[]
              ).map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onResolutionChange(r.id)}
                  className={`px-2.5 py-1 text-xs font-mono font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                    resolution === r.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setRefreshKey((k) => k + 1)}
              aria-label="Перерисовать обе PNG"
              title="Обновить рендер карт"
              className="p-2 text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-md cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${rendering ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {lastExportMessage && (
          <div
            role="status"
            className="flex items-center gap-2 px-3.5 py-2 bg-emerald-50 border border-emerald-200 rounded-md text-xs text-emerald-900"
          >
            <Check className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{lastExportMessage}</span>
          </div>
        )}

        {/* Side-by-Side High-Res PNG Sheets */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-stretch">
          {/* Card 1: Raw Parks Map */}
          <article className="bg-white border border-slate-200 rounded-lg overflow-hidden flex flex-col">
            <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  PNG 1 · Сырая карта парков и скверов Алматы
                </h2>
                <p className="text-xs text-slate-500">
                  Зелёный каркас города, ключевые парки и статистика по 8 районам
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {map1Url && (
                  <button
                    type="button"
                    onClick={() =>
                      setLightbox({
                        title: 'PNG 1 · Сырая карта парков и скверов Алматы',
                        url: map1Url,
                        which: 'map1',
                      })
                    }
                    aria-label="Развернуть PNG 1 на весь экран"
                    title="Открыть крупно"
                    className="p-1.5 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
                  >
                    <Expand className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleDownloadSingle('map1')}
                  disabled={rendering || !map1Url}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Скачать PNG 1</span>
                </button>
              </div>
            </div>

            <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
              <label className="inline-flex items-center gap-2 text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={map1Rings}
                  onChange={(e) => setMap1Rings(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-700"
                />
                <span>
                  Контуры дальности ({baseConfig.nearMeters}–{baseConfig.midMeters} м)
                </span>
              </label>

              <div className="flex items-center gap-1">
                {(
                  [
                    { id: 'light', label: 'Карта' },
                    { id: 'satellite', label: 'Спутник' },
                    { id: 'vector', label: 'Схема' },
                  ] as { id: BasemapStyle; label: string }[]
                ).map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setMap1Basemap(b.id)}
                    className={`px-2 py-0.5 text-[11px] rounded cursor-pointer ${
                      map1Basemap === b.id
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative aspect-[3/2] bg-slate-100 flex items-center justify-center">
              {map1Url ? (
                <button
                  type="button"
                  onClick={() =>
                    setLightbox({
                      title: 'PNG 1 · Сырая карта парков и скверов Алматы',
                      url: map1Url,
                      which: 'map1',
                    })
                  }
                  aria-label="Увеличить PNG 1"
                  className="w-full h-full block cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600"
                >
                  <img
                    src={map1Url}
                    alt="PNG 1 — Сырая карта парков и скверов Алматы"
                    className="w-full h-full object-contain"
                  />
                </button>
              ) : (
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Генерация карты парков Алматы...</span>
                </div>
              )}
            </div>
          </article>

          {/* Card 2: Accessibility 500-700m Red Map */}
          <article className="bg-white border border-slate-200 rounded-lg overflow-hidden flex flex-col">
            <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  PNG 2 · Пешеходная доступность ({baseConfig.nearMeters}–{baseConfig.midMeters} м →
                  красный)
                </h2>
                <p className="text-xs text-slate-500">
                  Чем ближе к парку — тем зеленее, чем дальше — тем насыщеннее красный
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {map2Url && (
                  <button
                    type="button"
                    onClick={() =>
                      setLightbox({
                        title: `PNG 2 · Пешеходная доступность (${baseConfig.nearMeters}–${baseConfig.midMeters} м)`,
                        url: map2Url,
                        which: 'map2',
                      })
                    }
                    aria-label="Развернуть PNG 2 на весь экран"
                    title="Открыть крупно"
                    className="p-1.5 text-slate-600 hover:text-slate-900 border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
                  >
                    <Expand className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleDownloadSingle('map2')}
                  disabled={rendering || !map2Url}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Скачать PNG 2</span>
                </button>
              </div>
            </div>

            <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="text-slate-600 font-mono tabular-nums">
                ≤{baseConfig.nearMeters}м: {stats.nearPct}% · {baseConfig.nearMeters}–
                {baseConfig.midMeters}м: {stats.midPct}% · &gt;{baseConfig.midMeters}м:{' '}
                {stats.farPct}%
              </span>

              <div className="flex items-center gap-1">
                {(
                  [
                    { id: 'satellite', label: 'Спутник' },
                    { id: 'light', label: 'Карта' },
                    { id: 'vector', label: 'Схема' },
                  ] as { id: BasemapStyle; label: string }[]
                ).map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setMap2Basemap(b.id)}
                    className={`px-2 py-0.5 text-[11px] rounded cursor-pointer ${
                      map2Basemap === b.id
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative aspect-[3/2] bg-slate-900 flex items-center justify-center">
              {map2Url ? (
                <button
                  type="button"
                  onClick={() =>
                    setLightbox({
                      title: `PNG 2 · Пешеходная доступность (${baseConfig.nearMeters}–${baseConfig.midMeters} м)`,
                      url: map2Url,
                      which: 'map2',
                    })
                  }
                  aria-label="Увеличить PNG 2"
                  className="w-full h-full block cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-500"
                >
                  <img
                    src={map2Url}
                    alt="PNG 2 — Карта пешеходной доступности зелёных зон Алматы"
                    className="w-full h-full object-contain"
                  />
                </button>
              ) : (
                <div className="flex items-center gap-2 text-xs text-slate-300">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Расчёт зон 500–700 м по Алматы...</span>
                </div>
              )}
            </div>
          </article>
        </div>

        {/* Clean 8-District Executive Breakdown Strip */}
        <section
          aria-label="Сводка по 8 районам Алматы"
          className="bg-white border border-slate-200 rounded-lg px-4 lg:px-5 py-4 space-y-3"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">
              Обеспеченность зелёными зонами по районам Алматы
            </h2>
            <span className="text-xs text-slate-500">
              Доля территории в пешей доступности ≤{baseConfig.midMeters} м vs красная зона &gt;
              {baseConfig.midMeters} м
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-3.5">
            {sortedDistricts.map((d) => {
              const ds = stats.byDistrict[d.id];
              const okPct = ds.nearPct + ds.midPct;
              return (
                <div key={d.id} className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-900 truncate">
                      {baseConfig.language === 'kz'
                        ? d.nameKz.replace(' ауданы', '')
                        : d.shortRu}
                    </span>
                    <span className="font-mono tabular-nums text-[11px] text-slate-500 shrink-0">
                      {ds.parkCount} зон ·{' '}
                      <strong className="text-emerald-700 font-semibold">{okPct}%</strong>
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full overflow-hidden flex bg-slate-100">
                    <div
                      style={{ width: `${ds.nearPct}%` }}
                      className="bg-emerald-600 h-full"
                      title={`0–${baseConfig.nearMeters} м: ${ds.nearPct}%`}
                    />
                    <div
                      style={{ width: `${ds.midPct}%` }}
                      className="bg-emerald-300 h-full"
                      title={`${baseConfig.nearMeters}–${baseConfig.midMeters} м: ${ds.midPct}%`}
                    />
                    <div
                      style={{ width: `${ds.farPct}%` }}
                      className="bg-red-500/85 h-full"
                      title={`>${baseConfig.midMeters} м: ${ds.farPct}%`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Bottom Export Bar */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pt-1">
          <p className="text-xs text-slate-500">
            Нажмите на любую карту для просмотра в полном размере. Обе PNG содержат заголовок,
            легенду, масштабную линейку и стрелку севера.
          </p>
          <button
            type="button"
            onClick={onDownloadBothPng}
            disabled={isExporting || rendering}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-md whitespace-nowrap cursor-pointer"
          >
            {isExporting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            <span>Скачать оба PNG ({resolution === 'uhd' ? '3200×2133' : '2400×1600'})</span>
          </button>
        </div>
      </div>

      {/* Fullscreen Lightbox Inspection Modal */}
      {lightbox && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightbox.title}
          onClick={() => setLightbox(null)}
          className="fixed inset-0 z-50 bg-slate-950/88 backdrop-blur-xs flex flex-col p-4 lg:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex items-center justify-between gap-4 pb-3 text-white"
          >
            <h2 className="text-sm lg:text-base font-semibold truncate">{lightbox.title}</h2>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => handleDownloadSingle(lightbox.which)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-600 rounded-md cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Скачать PNG</span>
              </button>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                aria-label="Закрыть просмотр"
                className="p-1.5 text-slate-300 hover:text-white rounded-md hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex-1 min-h-0 flex items-center justify-center"
          >
            <img
              src={lightbox.url}
              alt={lightbox.title}
              className="max-w-full max-h-full object-contain rounded-md shadow-2xl"
            />
          </div>
        </div>
      )}
    </main>
  );
}
