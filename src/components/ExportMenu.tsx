import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Download,
  FileText,
  FolderCheck,
  Image as ImageIcon,
  Loader2,
  Moon,
  Printer,
} from 'lucide-react';
import type { ExportTheme } from '../utils/exportReport';

interface ExportMenuProps {
  disabled: boolean;
  isExporting: boolean;
  exportTheme: ExportTheme;
  onExportThemeChange: (theme: ExportTheme) => void;
  onlyHostsWithNotes: boolean;
  onOnlyHostsWithNotesChange: (checked: boolean) => void;
  activeFolderName?: string;
  savePdfToFolder: boolean;
  onSavePdfToFolderChange: (checked: boolean) => void;
  onExportPng: () => void;
  onExportPdf: () => void;
}

export function ExportMenu({
  disabled,
  isExporting,
  exportTheme,
  onExportThemeChange,
  onlyHostsWithNotes,
  onOnlyHostsWithNotesChange,
  activeFolderName,
  savePdfToFolder,
  onSavePdfToFolderChange,
  onExportPng,
  onExportPdf,
}: ExportMenuProps) {
  const [open, setOpen] = useState(false);
  const [alignLeft, setAlignLeft] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const toggleMenu = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next && menuRef.current) {
        const rect = menuRef.current.getBoundingClientRect();
        setAlignLeft(rect.right < 320);
      }
      return next;
    });
  };

  useEffect(() => {
    if (!open) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleAction = (fn: () => void) => {
    setOpen(false);
    fn();
  };

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        disabled={disabled || isExporting}
        onClick={toggleMenu}
        aria-haspopup="menu"
        aria-expanded={open}
        className={[
          'flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition-colors',
          disabled || isExporting
            ? 'cursor-not-allowed border-slate-800 bg-slate-900/60 text-slate-500'
            : open
              ? 'cursor-pointer border-emerald-500/60 bg-emerald-500/15 text-emerald-200'
              : 'cursor-pointer border-slate-700 bg-slate-900 text-slate-200 hover:border-emerald-500/60 hover:bg-slate-800 hover:text-emerald-200',
        ].join(' ')}
      >
        {isExporting ? (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-400" />
            <span>Exporting...</span>
          </>
        ) : (
          <>
            <Download className="h-3.5 w-3.5 text-emerald-400" />
            <span>Export</span>
            <ChevronDown
              className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-150 ${
                open ? 'rotate-180' : ''
              }`}
            />
          </>
        )}
      </button>

      {open && !isExporting && (
        <div
          role="menu"
          aria-label="Export network topology"
          className={[
            'absolute mt-2 w-76 rounded-xl border border-slate-700/90 bg-slate-900/98 p-3 shadow-[0_16px_44px_rgba(0,0,0,0.75)] backdrop-blur-xl z-50',
            alignLeft ? 'left-0 origin-top-left' : 'right-0 origin-top-right',
          ].join(' ')}
        >
          {/* Theme Toggle */}
          <div className="mb-3">
            <div className="mb-1.5 flex items-center justify-between px-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              <span>Export Theme</span>
            </div>
            <div className="space-y-1.5" role="radiogroup" aria-label="Export theme">
              <button
                type="button"
                role="radio"
                aria-checked={exportTheme === 'print'}
                onClick={() => onExportThemeChange('print')}
                className={[
                  'flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition-colors cursor-pointer',
                  exportTheme === 'print'
                    ? 'border-cyan-500/60 bg-cyan-500/15 text-slate-100'
                    : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700 hover:text-slate-200',
                ].join(' ')}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Printer className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
                  <span className="truncate font-medium">Audit / Print Mode (White)</span>
                </span>
                {exportTheme === 'print' && (
                  <Check className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
                )}
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={exportTheme === 'dark'}
                onClick={() => onExportThemeChange('dark')}
                className={[
                  'flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition-colors cursor-pointer',
                  exportTheme === 'dark'
                    ? 'border-cyan-500/60 bg-cyan-500/15 text-slate-100'
                    : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700 hover:text-slate-200',
                ].join(' ')}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Moon className="h-3.5 w-3.5 shrink-0 text-slate-300" />
                  <span className="truncate font-medium">Dark Mode (Match Screen)</span>
                </span>
                {exportTheme === 'dark' && (
                  <Check className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
                )}
              </button>
            </div>
          </div>

          <div className="my-2.5 border-t border-slate-800" />

          {/* Export Format Actions */}
          <div className="space-y-1.5">
            <button
              type="button"
              role="menuitem"
              onClick={() => handleAction(onExportPng)}
              className="flex w-full items-start gap-2.5 rounded-lg border border-transparent px-2.5 py-2 text-left transition-colors hover:border-slate-700 hover:bg-slate-800/80 cursor-pointer"
            >
              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-cyan-500/35 bg-cyan-500/15 text-cyan-300">
                <ImageIcon className="h-3.5 w-3.5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-100">
                  Export as High-Res PNG
                </div>
                <div className="text-[11px] text-slate-400">
                  Full fitted topology graph @ 3x DPI
                </div>
              </div>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => handleAction(onExportPdf)}
              className="flex w-full items-start gap-2.5 rounded-lg border border-transparent px-2.5 py-2 text-left transition-colors hover:border-slate-700 hover:bg-slate-800/80 cursor-pointer"
            >
              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-emerald-500/35 bg-emerald-500/15 text-emerald-300">
                <FileText className="h-3.5 w-3.5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-100">
                  Export as Audit PDF (Landscape)
                </div>
                <div className="text-[11px] text-slate-400">
                  Topology map + Inventory + Auditor Notes
                </div>
              </div>
            </button>

            {/* PDF Appendix B Option */}
            <label className="mt-1 flex items-center gap-2 rounded-lg border border-slate-800/90 bg-slate-950/60 px-2.5 py-2 text-[11px] text-slate-300 hover:border-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyHostsWithNotes}
                onChange={(e) => onOnlyHostsWithNotesChange(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-900 accent-cyan-400 cursor-pointer"
              />
              <span>Only include hosts with notes</span>
            </label>

            {/* Direct PDF Save to Open Folder Option */}
            {activeFolderName && (
              <label className="mt-1 flex items-center gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-2 text-[11px] text-emerald-200 hover:border-emerald-500/45 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={savePdfToFolder}
                  onChange={(e) => onSavePdfToFolderChange(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-emerald-600 bg-slate-900 accent-emerald-400 cursor-pointer"
                />
                <FolderCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                <span className="truncate">
                  Save PDF into <strong className="font-mono">{activeFolderName}/</strong>
                </span>
              </label>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
