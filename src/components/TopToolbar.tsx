import { useRef } from 'react';
import {
  Activity,
  GitFork,
  Orbit,
  Radar,
  Search,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import type { LayoutMode } from '../utils/graphLayout';
import type { ExportTheme } from '../utils/exportReport';
import { ExportMenu } from './ExportMenu';

interface TopToolbarProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  layoutMode: LayoutMode;
  onLayoutChange: (mode: LayoutMode) => void;
  onFileSelected: (file: File) => void;
  onLoadSample: () => void;
  hostsUp: number;
  totalOpenPorts: number;
  matchingHostCount: number;
  hasScan: boolean;
  scanLabel?: string;
  isExporting: boolean;
  exportTheme: ExportTheme;
  onExportThemeChange: (theme: ExportTheme) => void;
  onExportPng: () => void;
  onExportPdf: () => void;
}

export function TopToolbar({
  searchQuery,
  onSearchChange,
  layoutMode,
  onLayoutChange,
  onFileSelected,
  onLoadSample,
  hostsUp,
  totalOpenPorts,
  matchingHostCount,
  hasScan,
  scanLabel,
  isExporting,
  exportTheme,
  onExportThemeChange,
  onExportPng,
  onExportPdf,
}: TopToolbarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onFileSelected(file);
      e.target.value = '';
    }
  };

  return (
    <header className="relative z-40 flex min-h-[60px] shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-slate-800/90 bg-slate-950/95 px-4 py-2 backdrop-blur-md">
      {/* Left: Brand & Stats Pill */}
      <div className="flex items-center gap-3 shrink-0">
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-cyan-500/40 bg-cyan-500/15 text-cyan-300 shadow-[0_0_16px_rgba(34,211,238,0.18)]">
            <Radar className="h-4.5 w-4.5" />
          </div>
          <div className="leading-tight">
            <h1 className="whitespace-nowrap text-sm font-semibold tracking-tight text-slate-100">
              NetMap <span className="font-mono text-xs font-normal text-cyan-400">// XML</span>
            </h1>
            <p
              className="hidden max-w-[170px] truncate text-[11px] text-slate-400 xl:block"
              title={scanLabel ?? 'Nmap Topology Visualizer'}
            >
              {scanLabel ? scanLabel : 'Nmap Topology Visualizer'}
            </p>
          </div>
        </div>

        {/* Summary Stats Pill */}
        {hasScan && (
          <div
            className="flex items-center gap-2.5 whitespace-nowrap rounded-full border border-slate-800 bg-slate-900/90 px-3 py-1 text-xs"
            aria-label="Scan summary statistics"
          >
            <span className="flex items-center gap-1.5 text-slate-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.9)]" />
              <strong className="font-mono text-slate-100">{hostsUp}</strong>
              <span className="text-slate-400">{hostsUp === 1 ? 'Host Up' : 'Hosts Up'}</span>
            </span>
            <span className="h-3.5 w-px bg-slate-800" />
            <span className="flex items-center gap-1.5 text-slate-300">
              <Activity className="h-3.5 w-3.5 text-cyan-400" />
              <strong className="font-mono text-cyan-300">{totalOpenPorts}</strong>
              <span className="text-slate-400">Open Ports</span>
            </span>
          </div>
        )}
      </div>

      {/* Center: Live Search Bar */}
      <div className="relative order-3 w-full sm:order-none sm:min-w-[210px] sm:flex-1 sm:max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          disabled={!hasScan}
          placeholder={
            hasScan
              ? 'Filter by IP, hostname, port (443), or service (ssh)...'
              : 'Load an Nmap XML scan to filter hosts...'
          }
          aria-label="Search hosts by IP, hostname, port, or service"
          className="h-9 w-full rounded-lg border border-slate-800 bg-slate-900/90 pl-9 pr-20 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500/70 focus:outline-none focus:ring-2 focus:ring-cyan-500/20 disabled:cursor-not-allowed disabled:opacity-50"
        />
        {searchQuery && hasScan && (
          <div className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center gap-1.5">
            <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
              {matchingHostCount}/{hostsUp}
            </span>
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100 cursor-pointer"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Right: Layout Toggle + Upload + Load Sample */}
      <div className="flex items-center gap-2 shrink-0">
        {hasScan && (
          <div
            className="flex items-center rounded-lg border border-slate-800 bg-slate-900/90 p-0.5"
            role="group"
            aria-label="Graph layout mode"
          >
            <button
              type="button"
              onClick={() => onLayoutChange('hierarchical')}
              className={[
                'flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                layoutMode === 'hierarchical'
                  ? 'bg-cyan-500/20 text-cyan-300 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200',
              ].join(' ')}
              title="Hierarchical (Dagre) Layout"
            >
              <GitFork className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Hierarchical</span>
            </button>
            <button
              type="button"
              onClick={() => onLayoutChange('radial')}
              className={[
                'flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer',
                layoutMode === 'radial'
                  ? 'bg-cyan-500/20 text-cyan-300 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200',
              ].join(' ')}
              title="Radial Layout"
            >
              <Orbit className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Radial</span>
            </button>
          </div>
        )}

        {hasScan && (
          <ExportMenu
            disabled={!hasScan}
            isExporting={isExporting}
            exportTheme={exportTheme}
            onExportThemeChange={onExportThemeChange}
            onExportPng={onExportPng}
            onExportPdf={onExportPdf}
          />
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept=".xml,text/xml,application/xml"
          onChange={handleInputChange}
          className="hidden"
        />

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-700 bg-slate-900 px-3 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-500/60 hover:bg-slate-800 hover:text-cyan-200 cursor-pointer"
        >
          <Upload className="h-3.5 w-3.5 text-cyan-400" />
          <span>Upload XML</span>
        </button>

        <button
          type="button"
          onClick={onLoadSample}
          className="flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 text-xs font-semibold text-cyan-200 transition-colors hover:bg-cyan-500/25 hover:text-white cursor-pointer"
        >
          <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
          <span>Load Sample Scan</span>
        </button>
      </div>
    </header>
  );
}
