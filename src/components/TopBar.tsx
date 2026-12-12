import { Download, Loader2 } from 'lucide-react';
import type { MapMode } from '../gis/types';

interface TopBarProps {
  mode: MapMode;
  onModeChange: (mode: MapMode) => void;
  onDownloadBothPng: () => void;
  isExporting: boolean;
}

export function TopBar({
  mode,
  onModeChange,
  onDownloadBothPng,
  isExporting,
}: TopBarProps) {
  const navItems: { id: MapMode; label: string }[] = [
    { id: 'raw', label: 'Карта 1: Парки' },
    { id: 'accessibility', label: 'Карта 2: Доступность' },
    { id: 'both', label: 'Обе PNG' },
  ];

  return (
    <header className="bg-white border-b border-slate-200 shrink-0">
      <div className="h-14 px-4 lg:px-6 flex items-center justify-between gap-4 lg:gap-8">
        {/* Zone 1: Single-element display wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onModeChange('both');
          }}
          className="font-semibold text-base lg:text-lg tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Almaty Green Atlas
        </a>

        {/* Zone 2: Clean single-line text navigation links (desktop) */}
        <nav aria-label="Режимы карты" className="hidden md:flex items-center gap-7">
          {navItems.map((item) => {
            const active = mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onModeChange(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`relative py-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded-sm ${
                  active ? 'text-emerald-700' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-0.5 bg-emerald-600"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single primary CTA */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onDownloadBothPng}
            disabled={isExporting}
            className="inline-flex items-center gap-2 px-3.5 lg:px-4 py-2 text-xs lg:text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:bg-emerald-700/60 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-1"
          >
            {isExporting ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="w-4 h-4" aria-hidden="true" />
            )}
            <span>{isExporting ? 'Экспорт...' : 'Скачать 2 PNG'}</span>
          </button>
        </div>
      </div>

      {/* Mobile mode tabs bar (zero clipping on 390px screens) */}
      <nav
        aria-label="Режимы карты (мобильный)"
        className="flex md:hidden items-center justify-around border-t border-slate-100 px-2"
      >
        {navItems.map((item) => {
          const active = mode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onModeChange(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`relative py-2.5 px-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                active ? 'text-emerald-700' : 'text-slate-600'
              }`}
            >
              {item.label}
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-1 bottom-0 h-0.5 bg-emerald-600"
                />
              )}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
