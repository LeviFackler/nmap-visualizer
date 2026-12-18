import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ChevronDown,
  FolderOpen,
  GitFork,
  Layers,
  LayoutGrid,
  Orbit,
  Radar,
  Rows3,
  Save,
  Search,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import type { DensityMode, LayoutMode } from '../utils/graphLayout';
import type { GroupingMode } from '../utils/hostClassifier';
import type { ExportTheme } from '../utils/exportReport';
import { ExportMenu } from './ExportMenu';

interface TopToolbarProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  layoutMode: LayoutMode;
  onLayoutChange: (mode: LayoutMode) => void;
  groupingMode: GroupingMode;
  onGroupingChange: (mode: GroupingMode) => void;
  densityMode: DensityMode;
  onDensityChange: (mode: DensityMode) => void;
  onFileSelected: (file: File) => void;
  onLoadSample: () => void;
  onLoadEnterpriseSample: () => void;
  hostsUp: number;
  totalOpenPorts: number;
  matchingHostCount: number;
  hasScan: boolean;
  scanLabel?: string;
  isExporting: boolean;
  hasUnsavedChanges: boolean;
  onSaveProject: () => void;
  isFolderSyncSupported: boolean;
  activeFolderName?: string;
  onOpenFolder: () => void;
  exportTheme: ExportTheme;
  onExportThemeChange: (theme: ExportTheme) => void;
  onlyHostsWithNotes: boolean;
  onOnlyHostsWithNotesChange: (checked: boolean) => void;
  savePdfToFolder: boolean;
  onSavePdfToFolderChange: (checked: boolean) => void;
  onExportPng: () => void;
  onExportPdf: () => void;
}

export function TopToolbar({
  searchQuery,
  onSearchChange,
  layoutMode,
  onLayoutChange,
  groupingMode,
  onGroupingChange,
  densityMode,
  onDensityChange,
  onFileSelected,
  onLoadSample,
  onLoadEnterpriseSample,
  hostsUp,
  totalOpenPorts,
  matchingHostCount,
  hasScan,
  scanLabel,
  isExporting,
  hasUnsavedChanges,
  onSaveProject,
  isFolderSyncSupported,
  activeFolderName,
  onOpenFolder,
  exportTheme,
  onExportThemeChange,
  onlyHostsWithNotes,
  onOnlyHostsWithNotesChange,
  savePdfToFolder,
  onSavePdfToFolderChange,
  onExportPng,
  onExportPdf,
}: TopToolbarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const sampleMenuRef = useRef<HTMLDivElement>(null);
  const [sampleMenuOpen, setSampleMenuOpen] = useState(false);

  useEffect(() => {
    if (!sampleMenuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (sampleMenuRef.current && !sampleMenuRef.current.contains(e.target as Node)) {
        setSampleMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSampleMenuOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, [sampleMenuOpen]);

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
              className="hidden max-w-[165px] truncate text-[11px] text-slate-400 2xl:block"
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
      <div className="relative order-3 w-full sm:order-none sm:min-w-[190px] sm:flex-1 sm:max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          disabled={!hasScan}
          placeholder={
            hasScan
              ? 'Filter IP, name, notes, port (443), or service...'
              : 'Load an Nmap XML or .nmapviz.json project...'
          }
          aria-label="Search hosts by IP, custom name, notes, hostname, port, or service"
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

      {/* Right: Group By + Density + Layout + Export + Upload + Load Sample */}
      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {hasScan && (
          <>
            {/* Group By Selector */}
            <div className="flex h-9 items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/90 px-2.5">
              <Layers className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
              <label
                htmlFor="group-by-select"
                className="hidden text-[11px] font-medium text-slate-400 xl:inline"
              >
                Group:
              </label>
              <select
                id="group-by-select"
                aria-label="Group By"
                value={groupingMode}
                onChange={(e) => onGroupingChange(e.target.value as GroupingMode)}
                className="bg-transparent text-xs font-medium text-slate-100 focus:outline-none cursor-pointer pr-1"
              >
                <option value="role" className="bg-slate-900 text-slate-100">
                  Device Role
                </option>
                <option value="os" className="bg-slate-900 text-slate-100">
                  OS Family
                </option>
                <option value="flat" className="bg-slate-900 text-slate-100">
                  Flat Subnet
                </option>
              </select>
            </div>

            {/* Density Toggle (Detailed vs Compact) */}
            <div
              className="flex items-center rounded-lg border border-slate-800 bg-slate-900/90 p-0.5"
              role="group"
              aria-label="Node density mode"
            >
              <button
                type="button"
                onClick={() => onDensityChange('detailed')}
                className={[
                  'flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium transition-colors cursor-pointer',
                  densityMode === 'detailed'
                    ? 'bg-cyan-500/20 text-cyan-300 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200',
                ].join(' ')}
                title="Detailed Host Cards"
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span className="hidden xl:inline">Detailed</span>
              </button>
              <button
                type="button"
                onClick={() => onDensityChange('compact')}
                className={[
                  'flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium transition-colors cursor-pointer',
                  densityMode === 'compact'
                    ? 'bg-cyan-500/20 text-cyan-300 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200',
                ].join(' ')}
                title="Compact Host Pills (Auto-enabled >25 hosts)"
              >
                <Rows3 className="h-3.5 w-3.5" />
                <span className="hidden xl:inline">Compact</span>
              </button>
            </div>

            {/* Layout Toggle (Hierarchical vs Radial) */}
            <div
              className="flex items-center rounded-lg border border-slate-800 bg-slate-900/90 p-0.5"
              role="group"
              aria-label="Graph layout mode"
            >
              <button
                type="button"
                onClick={() => onLayoutChange('hierarchical')}
                className={[
                  'flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium transition-colors cursor-pointer',
                  layoutMode === 'hierarchical'
                    ? 'bg-cyan-500/20 text-cyan-300 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200',
                ].join(' ')}
                title="Hierarchical Layout"
              >
                <GitFork className="h-3.5 w-3.5" />
                <span className="hidden 2xl:inline">Hierarchical</span>
              </button>
              <button
                type="button"
                onClick={() => onLayoutChange('radial')}
                className={[
                  'flex items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium transition-colors cursor-pointer',
                  layoutMode === 'radial'
                    ? 'bg-cyan-500/20 text-cyan-300 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200',
                ].join(' ')}
                title="Radial Layout"
              >
                <Orbit className="h-3.5 w-3.5" />
                <span className="hidden 2xl:inline">Radial</span>
              </button>
            </div>

            {/* Save Project Button with Unsaved Indicator */}
            <button
              type="button"
              onClick={onSaveProject}
              title={
                activeFolderName
                  ? hasUnsavedChanges
                    ? `Save directly into ${activeFolderName}/ — Unsaved changes`
                    : `Save directly into ${activeFolderName}/`
                  : hasUnsavedChanges
                    ? 'Save Project (.nmapviz.json) — Unsaved changes'
                    : 'Save Project (.nmapviz.json)'
              }
              className={[
                'relative flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors cursor-pointer',
                hasUnsavedChanges
                  ? 'border-amber-500/50 bg-amber-500/10 text-amber-200 hover:border-amber-400/70 hover:bg-amber-500/20'
                  : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-cyan-500/60 hover:bg-slate-800 hover:text-cyan-200',
              ].join(' ')}
            >
              <Save className="h-3.5 w-3.5 text-cyan-400" />
              <span>Save Project</span>
              {hasUnsavedChanges && (
                <span
                  aria-label="Unsaved changes"
                  title="Unsaved changes"
                  className="ml-0.5 h-2 w-2 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.95)]"
                />
              )}
            </button>

            {/* Export Menu */}
            <ExportMenu
              disabled={!hasScan}
              isExporting={isExporting}
              exportTheme={exportTheme}
              onExportThemeChange={onExportThemeChange}
              onlyHostsWithNotes={onlyHostsWithNotes}
              onOnlyHostsWithNotesChange={onOnlyHostsWithNotesChange}
              activeFolderName={activeFolderName}
              savePdfToFolder={savePdfToFolder}
              onSavePdfToFolderChange={onSavePdfToFolderChange}
              onExportPng={onExportPng}
              onExportPdf={onExportPdf}
            />
          </>
        )}

        {/* Open Scan Folder (File System Access API with graceful unsupported fallback) */}
        {isFolderSyncSupported ? (
          <button
            type="button"
            onClick={onOpenFolder}
            title={
              activeFolderName
                ? `Active folder: ${activeFolderName} (click to switch folder)`
                : 'Open a local or network-shared scan folder for direct side-by-side saving'
            }
            className={[
              'flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors cursor-pointer',
              activeFolderName
                ? 'border-emerald-500/45 bg-emerald-500/12 text-emerald-200 hover:border-emerald-400/70 hover:bg-emerald-500/20'
                : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-cyan-500/60 hover:bg-slate-800 hover:text-cyan-200',
            ].join(' ')}
          >
            <FolderOpen className="h-3.5 w-3.5 text-cyan-400" />
            <span>{activeFolderName ? 'Switch Folder' : 'Open Scan Folder'}</span>
          </button>
        ) : (
          <button
            type="button"
            disabled
            title="Folder sync requires Chrome, Edge, or Brave"
            aria-label="Open Folder (requires Chrome, Edge, or Brave)"
            className="flex h-9 cursor-not-allowed items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-800 bg-slate-900/50 px-3 text-xs font-medium text-slate-500"
          >
            <FolderOpen className="h-3.5 w-3.5 text-slate-600" />
            <span>Open Folder</span>
          </button>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept=".xml,.json,text/xml,application/xml,application/json"
          onChange={handleInputChange}
          className="hidden"
        />

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-700 bg-slate-900 px-3 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-500/60 hover:bg-slate-800 hover:text-cyan-200 cursor-pointer"
        >
          <Upload className="h-3.5 w-3.5 text-cyan-400" />
          <span>Upload XML / JSON</span>
        </button>

        {/* Split Sample Scan Button */}
        <div ref={sampleMenuRef} className="relative flex items-center">
          <button
            type="button"
            onClick={onLoadSample}
            className="flex h-9 items-center gap-1.5 whitespace-nowrap rounded-l-lg border border-cyan-500/40 bg-cyan-500/15 px-3 text-xs font-semibold text-cyan-200 transition-colors hover:bg-cyan-500/25 hover:text-white cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
            <span>Load Sample Scan</span>
          </button>
          <button
            type="button"
            onClick={() => setSampleMenuOpen((o) => !o)}
            aria-label="Choose sample scan size"
            aria-expanded={sampleMenuOpen}
            className="flex h-9 items-center justify-center rounded-r-lg border border-l-0 border-cyan-500/40 bg-cyan-500/15 px-2 text-cyan-300 transition-colors hover:bg-cyan-500/25 hover:text-white cursor-pointer"
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </button>

          {sampleMenuOpen && (
            <div
              role="menu"
              className="absolute right-0 top-full mt-2 w-60 rounded-xl border border-slate-700/90 bg-slate-900/98 p-1.5 shadow-[0_16px_40px_rgba(0,0,0,0.75)] backdrop-blur-xl z-50"
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setSampleMenuOpen(false);
                  onLoadSample();
                }}
                className="flex w-full flex-col rounded-lg px-2.5 py-2 text-left hover:bg-slate-800/80 cursor-pointer"
              >
                <span className="text-xs font-semibold text-slate-100">
                  Lab Subnet Sample (5 Hosts)
                </span>
                <span className="text-[11px] text-slate-400">
                  Router, Linux, Windows DC, IoT + DMZ trace
                </span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setSampleMenuOpen(false);
                  onLoadEnterpriseSample();
                }}
                className="flex w-full flex-col rounded-lg px-2.5 py-2 text-left hover:bg-slate-800/80 cursor-pointer"
              >
                <span className="text-xs font-semibold text-emerald-300">
                  Enterprise Subnet (64 Hosts)
                </span>
                <span className="text-[11px] text-slate-400">
                  Auto-compact grouped grid for audit PDF
                </span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
