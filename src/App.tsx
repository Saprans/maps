import { useCallback, useEffect, useMemo, useState } from 'react';
import { DualPngGallery } from './components/DualPngGallery';
import { MapCanvasView } from './components/MapCanvasView';
import { SidebarControls } from './components/SidebarControls';
import { TopBar } from './components/TopBar';
import {
  ALMATY_CITY_BOUNDARY,
  ALMATY_DEFAULT_VIEWPORT,
  DISTRICT_BY_ID,
} from './gis/almatyGeo';
import { computeAlmatyCoverageStats, fitPolygonToViewport } from './gis/almatyMetrics';
import { INITIAL_ALMATY_PARKS } from './gis/almatyParks';
import { generateHighResMapPng } from './gis/mapRenderer';
import type {
  DistrictId,
  ExportResolution,
  MapMode,
  MapRenderConfig,
  ParkItem,
  ViewportState,
} from './gis/types';

const CUSTOM_PARKS_STORAGE_KEY = 'almaty-green-atlas-custom-parks-v1';

function loadCustomParks(): ParkItem[] {
  try {
    const raw = window.localStorage.getItem(CUSTOM_PARKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is ParkItem =>
        item &&
        typeof item.id === 'string' &&
        typeof item.nameRu === 'string' &&
        typeof item.lat === 'number' &&
        typeof item.lng === 'number'
    );
  } catch {
    return [];
  }
}

function triggerBrowserDownload(dataUrl: string, filename: string) {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export default function App() {
  const [mode, setMode] = useState<MapMode>('both');
  const [customParks, setCustomParks] = useState<ParkItem[]>(() => loadCustomParks());
  const [viewport, setViewport] = useState<ViewportState>(ALMATY_DEFAULT_VIEWPORT);
  const [isAddingPark, setIsAddingPark] = useState(false);
  const [resolution, setResolution] = useState<ExportResolution>('hd');
  const [isExporting, setIsExporting] = useState(false);
  const [lastExportMessage, setLastExportMessage] = useState<string | null>(null);

  const [config, setConfig] = useState<MapRenderConfig>({
    variant: 'accessibility',
    basemap: 'satellite',
    heatmapStyle: 'gradient',
    language: 'ru',
    nearMeters: 500,
    midMeters: 700,
    farRedMeters: 2200,
    showDistrictBorders: true,
    showDistrictLabels: true,
    showParkMarkers: true,
    showParkLabels: false,
    showRadiusRings: false,
    showLegend: true,
    selectedDistrict: 'all',
    selectedParkId: null,
    hoveredParkId: null,
    opacity: 0.72,
  });

  const parks = useMemo(() => [...INITIAL_ALMATY_PARKS, ...customParks], [customParks]);

  useEffect(() => {
    try {
      window.localStorage.setItem(CUSTOM_PARKS_STORAGE_KEY, JSON.stringify(customParks));
    } catch {
      // Ignore storage quota issues
    }
  }, [customParks]);

  const stats = useMemo(
    () => computeAlmatyCoverageStats(parks, config.nearMeters, config.midMeters, 52),
    [parks, config.nearMeters, config.midMeters]
  );

  const handleModeChange = useCallback((nextMode: MapMode) => {
    setMode(nextMode);
    setIsAddingPark(false);
    if (nextMode === 'raw') {
      setConfig((prev) => ({
        ...prev,
        variant: 'raw',
        basemap: 'light',
      }));
    } else if (nextMode === 'accessibility') {
      setConfig((prev) => ({
        ...prev,
        variant: 'accessibility',
        basemap: 'satellite',
      }));
    }
  }, []);

  const handleConfigChange = useCallback((patch: Partial<MapRenderConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleSelectDistrict = useCallback((districtId: DistrictId | 'all') => {
    setConfig((prev) => ({
      ...prev,
      selectedDistrict: districtId,
      selectedParkId: null,
    }));
    const poly =
      districtId === 'all' ? ALMATY_CITY_BOUNDARY : DISTRICT_BY_ID[districtId].polygon;
    const vp = fitPolygonToViewport(poly, 1000, 700, 0.14);
    setViewport({
      ...vp,
      centerLng: vp.centerLng + (districtId === 'all' ? 0.018 : 0.008),
    });
  }, []);

  const handleSelectPark = useCallback((park: ParkItem) => {
    setConfig((prev) => ({ ...prev, selectedParkId: park.id }));
    setViewport({
      centerLat: park.lat,
      centerLng: park.lng,
      zoom: 13.6,
    });
  }, []);

  const handleAddParkAt = useCallback((parkInput: Omit<ParkItem, 'id'>) => {
    const created: ParkItem = {
      ...parkInput,
      id: `custom-${Date.now()}`,
      isCustom: true,
    };
    setCustomParks((prev) => [...prev, created]);
    setConfig((prev) => ({ ...prev, selectedParkId: created.id }));
    setIsAddingPark(false);
  }, []);

  const handleDeletePark = useCallback((parkId: string) => {
    setCustomParks((prev) => prev.filter((p) => p.id !== parkId));
    setConfig((prev) =>
      prev.selectedParkId === parkId ? { ...prev, selectedParkId: null } : prev
    );
  }, []);

  const handleResetCustomParks = useCallback(() => {
    setCustomParks([]);
    setConfig((prev) => ({ ...prev, selectedParkId: null }));
  }, []);

  const handleDownloadPng = useCallback((dataUrl: string, filename: string) => {
    triggerBrowserDownload(dataUrl, filename);
    setLastExportMessage(`Файл «${filename}» сохранён в загрузки.`);
  }, []);

  const handleDownloadCurrentPng = useCallback(async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      const url = await generateHighResMapPng(parks, config, stats, resolution);
      const filename =
        config.variant === 'raw'
          ? `almaty_map1_parks_${config.language}.png`
          : `almaty_map2_accessibility_${config.nearMeters}_${config.midMeters}m_${config.language}.png`;
      triggerBrowserDownload(url, filename);
      setLastExportMessage(`Карта «${filename}» успешно сохранена.`);
    } finally {
      setIsExporting(false);
    }
  }, [isExporting, parks, config, stats, resolution]);

  const handleDownloadBothPng = useCallback(async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      const map1Cfg: MapRenderConfig = {
        ...config,
        variant: 'raw',
        basemap: 'light',
        selectedDistrict: 'all',
        selectedParkId: null,
        hoveredParkId: null,
      };
      const map2Cfg: MapRenderConfig = {
        ...config,
        variant: 'accessibility',
        basemap: 'satellite',
        selectedDistrict: 'all',
        selectedParkId: null,
        hoveredParkId: null,
      };

      const [url1, url2] = await Promise.all([
        generateHighResMapPng(parks, map1Cfg, stats, resolution),
        generateHighResMapPng(parks, map2Cfg, stats, resolution),
      ]);

      const file1 = `almaty_map1_parks_${config.language}.png`;
      const file2 = `almaty_map2_accessibility_${config.nearMeters}_${config.midMeters}m_${config.language}.png`;
      triggerBrowserDownload(url1, file1);
      window.setTimeout(() => {
        triggerBrowserDownload(url2, file2);
      }, 280);
      setLastExportMessage(`Оба PNG сохранены: «${file1}» и «${file2}».`);
    } finally {
      setIsExporting(false);
    }
  }, [isExporting, parks, config, stats, resolution]);

  return (
    <div id="top" className="min-h-screen lg:h-screen flex flex-col bg-slate-50 text-slate-900">
      <TopBar
        mode={mode}
        onModeChange={handleModeChange}
        onDownloadBothPng={handleDownloadBothPng}
        isExporting={isExporting}
      />

      {mode === 'both' ? (
        <DualPngGallery
          parks={parks}
          baseConfig={config}
          stats={stats}
          resolution={resolution}
          onResolutionChange={setResolution}
          onConfigChange={handleConfigChange}
          onDownloadPng={handleDownloadPng}
          onDownloadBothPng={handleDownloadBothPng}
          isExporting={isExporting}
          lastExportMessage={lastExportMessage}
        />
      ) : (
        <div className="flex-1 flex flex-col-reverse lg:flex-row min-h-0 overflow-hidden">
          <SidebarControls
            config={config}
            onConfigChange={handleConfigChange}
            parks={parks}
            stats={stats}
            isAddingPark={isAddingPark}
            onToggleAddPark={() => setIsAddingPark((v) => !v)}
            onSelectDistrict={handleSelectDistrict}
            onSelectPark={handleSelectPark}
            onDeletePark={handleDeletePark}
            onResetCustomParks={handleResetCustomParks}
            hasCustomParks={customParks.length > 0}
          />
          <MapCanvasView
            parks={parks}
            config={config}
            stats={stats}
            viewport={viewport}
            onViewportChange={setViewport}
            onConfigChange={handleConfigChange}
            isAddingPark={isAddingPark}
            onCancelAddPark={() => setIsAddingPark(false)}
            onAddParkAt={handleAddParkAt}
            onDeletePark={handleDeletePark}
            onDownloadCurrentPng={handleDownloadCurrentPng}
            isExporting={isExporting}
          />
        </div>
      )}
    </div>
  );
}
