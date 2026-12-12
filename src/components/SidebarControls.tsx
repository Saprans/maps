import { useMemo, useState } from 'react';
import { MapPinPlus, RotateCcw, Search, Trash2, X } from 'lucide-react';
import { ALMATY_DISTRICTS, DISTRICT_BY_ID } from '../gis/almatyGeo';
import type {
  BasemapStyle,
  CityCoverageStats,
  DistrictId,
  HeatmapStyle,
  MapLanguage,
  MapRenderConfig,
  ParkItem,
} from '../gis/types';

type SidebarTab = 'layers' | 'districts' | 'parks';

interface SidebarControlsProps {
  config: MapRenderConfig;
  onConfigChange: (patch: Partial<MapRenderConfig>) => void;
  parks: ParkItem[];
  stats: CityCoverageStats;
  isAddingPark: boolean;
  onToggleAddPark: () => void;
  onSelectDistrict: (districtId: DistrictId | 'all') => void;
  onSelectPark: (park: ParkItem) => void;
  onDeletePark: (parkId: string) => void;
  onResetCustomParks: () => void;
  hasCustomParks: boolean;
}

const CATEGORY_LABELS: Record<ParkItem['category'], string> = {
  park: 'Парк',
  square: 'Сквер',
  boulevard: 'Бульвар',
  grove: 'Роща',
  garden: 'Сад',
};

export function SidebarControls({
  config,
  onConfigChange,
  parks,
  stats,
  isAddingPark,
  onToggleAddPark,
  onSelectDistrict,
  onSelectPark,
  onDeletePark,
  onResetCustomParks,
  hasCustomParks,
}: SidebarControlsProps) {
  const [activeTab, setActiveTab] = useState<SidebarTab>('layers');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredParks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return parks.filter((p) => {
      if (config.selectedDistrict !== 'all' && p.district !== config.selectedDistrict) {
        return false;
      }
      if (!q) return true;
      return (
        p.nameRu.toLowerCase().includes(q) ||
        p.nameKz.toLowerCase().includes(q) ||
        DISTRICT_BY_ID[p.district].nameRu.toLowerCase().includes(q)
      );
    });
  }, [parks, config.selectedDistrict, searchQuery]);

  const isAccessibility = config.variant === 'accessibility';

  return (
    <aside
      aria-label="Параметры карты и статистика"
      className="w-full lg:w-[336px] xl:w-[352px] bg-white border-t lg:border-t-0 lg:border-r border-slate-200 flex flex-col shrink-0 lg:h-full overflow-hidden"
    >
      {/* City Summary Strip */}
      <div className="px-4 py-3.5 border-b border-slate-200 bg-slate-50/70">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">Алматы · 8 районов</h2>
          <span className="text-xs font-mono tabular-nums text-slate-600">
            {stats.totalParks} объектов
          </span>
        </div>
        <div className="mt-2.5 grid grid-cols-3 gap-2 pt-2.5 border-t border-slate-200/80">
          <div>
            <div className="text-[11px] text-slate-500">≤ {config.nearMeters} м</div>
            <div className="text-base font-semibold font-mono tabular-nums text-emerald-700">
              {stats.nearPct}%
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">
              {config.nearMeters}–{config.midMeters} м
            </div>
            <div className="text-base font-semibold font-mono tabular-nums text-emerald-600">
              {stats.midPct}%
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500">&gt; {config.midMeters} м</div>
            <div className="text-base font-semibold font-mono tabular-nums text-red-600">
              {stats.farPct}%
            </div>
          </div>
        </div>
      </div>

      {/* Sidebar Segmented Navigation */}
      <div className="px-4 pt-3 pb-2 border-b border-slate-200">
        <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-md" role="tablist">
          {(
            [
              { id: 'layers', label: 'Слои' },
              { id: 'districts', label: 'Районы' },
              { id: 'parks', label: `Парки (${parks.length})` },
            ] as const
          ).map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(t.id)}
                className={`py-1.5 px-2 text-xs font-medium rounded transition-colors whitespace-nowrap truncate cursor-pointer ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Panel Body */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
        {activeTab === 'layers' && (
          <>
            {/* Basemap Selector */}
            <section className="space-y-2">
              <div className="text-xs font-semibold text-slate-700">Подложка карты</div>
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-md">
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
                    onClick={() => onConfigChange({ basemap: b.id })}
                    className={`py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                      config.basemap === b.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </section>

            {/* Accessibility Zone Style (Map 2) */}
            {isAccessibility && (
              <section className="space-y-2">
                <div className="text-xs font-semibold text-slate-700">Цветовая схема зон</div>
                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-md">
                  {(
                    [
                      { id: 'gradient', label: 'Плавный градиент' },
                      { id: 'discrete', label: 'Зоны (500 / 700 м)' },
                    ] as { id: HeatmapStyle; label: string }[]
                  ).map((h) => (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => onConfigChange({ heatmapStyle: h.id })}
                      className={`py-1.5 px-2 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                        config.heatmapStyle === h.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {h.label}
                    </button>
                  ))}
                </div>
              </section>
            )}

            {/* Distance Threshold Sliders */}
            <section className="space-y-3 pt-1 border-t border-slate-100">
              <div className="text-xs font-semibold text-slate-700">Радиусы доступности</div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="near-radius" className="text-slate-600">
                    Ближняя зелёная зона
                  </label>
                  <span className="font-mono tabular-nums font-medium text-emerald-700">
                    {config.nearMeters} м
                  </span>
                </div>
                <input
                  id="near-radius"
                  type="range"
                  min={250}
                  max={800}
                  step={50}
                  value={config.nearMeters}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    onConfigChange({
                      nearMeters: val,
                      midMeters: Math.max(val + 100, config.midMeters),
                    });
                  }}
                  className="w-full accent-emerald-700 cursor-pointer"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="mid-radius" className="text-slate-600">
                    Внешняя граница до красной зоны
                  </label>
                  <span className="font-mono tabular-nums font-medium text-slate-800">
                    {config.midMeters} м
                  </span>
                </div>
                <input
                  id="mid-radius"
                  type="range"
                  min={400}
                  max={1400}
                  step={50}
                  value={config.midMeters}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    onConfigChange({
                      midMeters: val,
                      nearMeters: Math.min(config.nearMeters, val - 100),
                    });
                  }}
                  className="w-full accent-emerald-700 cursor-pointer"
                />
              </div>

              {isAccessibility && (
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="layer-opacity" className="text-slate-600">
                      Непрозрачность заливки
                    </label>
                    <span className="font-mono tabular-nums text-slate-700">
                      {Math.round(config.opacity * 100)}%
                    </span>
                  </div>
                  <input
                    id="layer-opacity"
                    type="range"
                    min={0.35}
                    max={0.95}
                    step={0.05}
                    value={config.opacity}
                    onChange={(e) => onConfigChange({ opacity: Number(e.target.value) })}
                    className="w-full accent-emerald-700 cursor-pointer"
                  />
                </div>
              )}
            </section>

            {/* Legend Language */}
            <section className="space-y-2 pt-1 border-t border-slate-100">
              <div className="text-xs font-semibold text-slate-700">Язык легенды и подписей</div>
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-md">
                {(
                  [
                    { id: 'ru', label: 'Русский (RU)' },
                    { id: 'kz', label: 'Қазақша (KZ)' },
                  ] as { id: MapLanguage; label: string }[]
                ).map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => onConfigChange({ language: l.id })}
                    className={`py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                      config.language === l.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </section>

            {/* Map Overlay Checkboxes */}
            <section className="space-y-2 pt-1 border-t border-slate-100">
              <div className="text-xs font-semibold text-slate-700">Отображение слоёв</div>
              <div className="space-y-2 text-xs text-slate-700">
                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={config.showParkMarkers}
                    onChange={(e) => onConfigChange({ showParkMarkers: e.target.checked })}
                    className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                  />
                  <span>Метки парков и скверов</span>
                </label>

                {!isAccessibility && (
                  <label className="flex items-center gap-2.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={config.showRadiusRings}
                      onChange={(e) => onConfigChange({ showRadiusRings: e.target.checked })}
                      className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                    />
                    <span>
                      Кольца дальности ({config.nearMeters}–{config.midMeters} м)
                    </span>
                  </label>
                )}

                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={config.showDistrictBorders}
                    onChange={(e) => onConfigChange({ showDistrictBorders: e.target.checked })}
                    className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                  />
                  <span>Границы 8 районов</span>
                </label>

                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={config.showDistrictLabels}
                    onChange={(e) => onConfigChange({ showDistrictLabels: e.target.checked })}
                    className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                  />
                  <span>Подписи районов</span>
                </label>

                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={config.showParkLabels}
                    onChange={(e) => onConfigChange({ showParkLabels: e.target.checked })}
                    className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                  />
                  <span>Названия крупных парков</span>
                </label>

                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={config.showLegend}
                    onChange={(e) => onConfigChange({ showLegend: e.target.checked })}
                    className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                  />
                  <span>Легенда на карте и в PNG</span>
                </label>
              </div>
            </section>

            {/* Interactive Add Park Mode */}
            <section className="pt-2 border-t border-slate-100 space-y-2">
              <button
                type="button"
                onClick={onToggleAddPark}
                className={`w-full inline-flex items-center justify-center gap-2 py-2 px-3 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                  isAddingPark
                    ? 'bg-emerald-700 text-white border-emerald-700'
                    : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-50'
                }`}
              >
                <MapPinPlus className="w-4 h-4" aria-hidden="true" />
                <span>
                  {isAddingPark ? 'Кликните на карту для метки...' : 'Добавить парк на карте'}
                </span>
              </button>
              {hasCustomParks && (
                <button
                  type="button"
                  onClick={onResetCustomParks}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-3 text-xs text-slate-600 hover:text-slate-900 rounded-md hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Сбросить пользовательские метки</span>
                </button>
              )}
            </section>
          </>
        )}

        {activeTab === 'districts' && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold text-slate-700">
                Покрытие по районам Алматы
              </div>
              {config.selectedDistrict !== 'all' && (
                <button
                  type="button"
                  onClick={() => onSelectDistrict('all')}
                  className="text-xs text-emerald-700 hover:underline cursor-pointer"
                >
                  Все районы
                </button>
              )}
            </div>

            <div className="border border-slate-200 rounded-md overflow-hidden">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-medium text-slate-500">
                    <th className="py-2 px-2.5">Район</th>
                    <th className="py-2 px-1.5 text-right">Парки</th>
                    <th className="py-2 px-1.5 text-right">≤{config.nearMeters}м</th>
                    <th className="py-2 px-2.5 text-right">&gt;{config.midMeters}м</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {ALMATY_DISTRICTS.map((d) => {
                    const ds = stats.byDistrict[d.id];
                    const selected = config.selectedDistrict === d.id;
                    return (
                      <tr
                        key={d.id}
                        className={`transition-colors ${
                          selected ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-2 px-2.5">
                          <button
                            type="button"
                            onClick={() => onSelectDistrict(selected ? 'all' : d.id)}
                            className={`text-left font-medium cursor-pointer hover:text-emerald-700 ${
                              selected ? 'text-emerald-800' : 'text-slate-800'
                            }`}
                          >
                            {config.language === 'kz'
                              ? d.nameKz.replace(' ауданы', '')
                              : d.shortRu}
                          </button>
                        </td>
                        <td className="py-2 px-1.5 text-right font-mono tabular-nums text-slate-700">
                          {ds.parkCount}
                        </td>
                        <td className="py-2 px-1.5 text-right font-mono tabular-nums text-emerald-700 font-medium">
                          {ds.nearPct}%
                        </td>
                        <td className="py-2 px-2.5 text-right font-mono tabular-nums text-red-600 font-medium">
                          {ds.farPct}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <p className="text-[11px] leading-relaxed text-slate-500">
              Нажмите на любой район, чтобы приблизить его и оценить локальное покрытие парками и
              скверами.
            </p>
          </section>
        )}

        {activeTab === 'parks' && (
          <section className="space-y-3">
            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Поиск парка или сквера..."
                aria-label="Поиск парка или сквера"
                className="w-full pl-8 pr-8 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-emerald-600"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Очистить поиск"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center justify-between gap-2">
              <select
                aria-label="Фильтр по району"
                value={config.selectedDistrict}
                onChange={(e) => onSelectDistrict(e.target.value as DistrictId | 'all')}
                className="flex-1 text-xs py-1.5 px-2 border border-slate-200 rounded-md bg-white text-slate-700 focus:outline-none focus:border-emerald-600"
              >
                <option value="all">Все районы ({parks.length})</option>
                {ALMATY_DISTRICTS.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.shortRu} ({stats.byDistrict[d.id]?.parkCount ?? 0})
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={onToggleAddPark}
                title="Добавить парк кликом на карту"
                className={`inline-flex items-center gap-1 py-1.5 px-2.5 text-xs font-medium rounded-md border cursor-pointer whitespace-nowrap ${
                  isAddingPark
                    ? 'bg-emerald-700 text-white border-emerald-700'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <MapPinPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Добавить</span>
              </button>
            </div>

            {filteredParks.length === 0 ? (
              <div className="py-8 text-center space-y-2 border border-dashed border-slate-200 rounded-md">
                <p className="text-xs text-slate-500">Парки по запросу не найдены</p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    onSelectDistrict('all');
                  }}
                  className="text-xs font-medium text-emerald-700 hover:underline cursor-pointer"
                >
                  Сбросить фильтры
                </button>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 border border-slate-200 rounded-md overflow-hidden">
                {filteredParks.map((park) => {
                  const selected = config.selectedParkId === park.id;
                  return (
                    <li
                      key={park.id}
                      className={`flex items-center justify-between gap-2 px-2.5 py-2 transition-colors ${
                        selected ? 'bg-emerald-50' : 'hover:bg-slate-50'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectPark(park)}
                        className="flex-1 text-left min-w-0 cursor-pointer"
                      >
                        <div className="text-xs font-medium text-slate-900 truncate">
                          {config.language === 'kz' ? park.nameKz : park.nameRu}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">
                          {DISTRICT_BY_ID[park.district].shortRu} · {CATEGORY_LABELS[park.category]}{' '}
                          · R≈{park.radiusMeters} м
                        </div>
                      </button>
                      {park.isCustom && (
                        <button
                          type="button"
                          onClick={() => onDeletePark(park.id)}
                          aria-label={`Удалить ${park.nameRu}`}
                          className="p-1 text-slate-400 hover:text-red-600 cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}
      </div>
    </aside>
  );
}
