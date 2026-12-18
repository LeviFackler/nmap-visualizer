import {
  CheckCircle2,
  FileCode2,
  FileJson2,
  FolderOpen,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  X,
} from 'lucide-react';
import type { ScanFolderItem } from '../utils/fileSystem';

interface FolderSidebarProps {
  folderName: string;
  items: ScanFolderItem[];
  activeItemId: string | null;
  collapsed: boolean;
  isRefreshing: boolean;
  onToggleCollapse: () => void;
  onRefresh: () => void;
  onCloseFolder: () => void;
  onSelectEntry: (
    item: ScanFolderItem,
    preferRawXml?: boolean
  ) => void;
}

export function FolderSidebar({
  folderName,
  items,
  activeItemId,
  collapsed,
  isRefreshing,
  onToggleCollapse,
  onRefresh,
  onCloseFolder,
  onSelectEntry,
}: FolderSidebarProps) {
  if (collapsed) {
    return (
      <aside
        aria-label="Scan folder sidebar (collapsed)"
        className="relative z-20 flex h-full w-11 shrink-0 flex-col items-center justify-between border-r border-slate-800/90 bg-slate-950/95 py-3 backdrop-blur-md"
      >
        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={onToggleCollapse}
            title={`Expand folder "${folderName}"`}
            aria-label="Expand folder sidebar"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-800 bg-slate-900 text-cyan-400 transition-colors hover:border-cyan-500/60 hover:text-cyan-200 cursor-pointer"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
          <span
            className="rounded-full bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300"
            title={`${items.length} scan file${items.length === 1 ? '' : 's'}`}
          >
            {items.length}
          </span>
        </div>

        <button
          type="button"
          onClick={onCloseFolder}
          title="Close folder"
          aria-label="Close folder"
          className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-800 hover:text-slate-200 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </aside>
    );
  }

  return (
    <aside
      aria-label="Scan folder workspace sidebar"
      className="relative z-20 flex h-full w-72 shrink-0 flex-col border-r border-slate-800/90 bg-slate-950/95 backdrop-blur-md"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-800/90 bg-slate-900/70 px-3 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-cyan-500/35 bg-cyan-500/15 text-cyan-300">
            <FolderOpen className="h-3.5 w-3.5" />
          </div>
          <div className="min-w-0 leading-tight">
            <div className="flex items-center gap-1.5">
              <span
                className="truncate text-xs font-semibold text-slate-100"
                title={folderName}
              >
                {folderName}
              </span>
              <span className="shrink-0 rounded-full bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                {items.length}
              </span>
            </div>
            <div className="text-[10px] text-slate-400">Scan Workspace</div>
          </div>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            title="Refresh folder"
            aria-label="Refresh folder"
            className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-800 hover:text-cyan-300 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={onToggleCollapse}
            title="Collapse sidebar"
            aria-label="Collapse folder sidebar"
            className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-200 cursor-pointer"
          >
            <PanelLeftClose className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onCloseFolder}
            title="Close folder"
            aria-label="Close folder"
            className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-800 hover:text-rose-300 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* File List */}
      <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
        {items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/40 px-3.5 py-6 text-center">
            <p className="text-xs font-medium text-slate-300">No scan files found</p>
            <p className="mt-1 text-[11px] text-slate-500">
              Place Nmap <code className="font-mono text-slate-400">.xml</code> or{' '}
              <code className="font-mono text-slate-400">.nmapviz.json</code> files in this
              folder and click refresh.
            </p>
          </div>
        ) : (
          items.map((item) => {
            const isActive = item.id === activeItemId;
            const isPaired = Boolean(item.xmlFile && item.projectFile);
            const isProjectOnly = !item.xmlFile && Boolean(item.projectFile);

            return (
              <div
                key={item.id}
                className={[
                  'group rounded-lg border transition-colors',
                  isActive
                    ? 'border-cyan-500/60 bg-cyan-500/12 shadow-[0_0_16px_rgba(34,211,238,0.08)]'
                    : 'border-slate-800/80 bg-slate-900/55 hover:border-slate-700 hover:bg-slate-900/95',
                ].join(' ')}
              >
                <button
                  type="button"
                  onClick={() => onSelectEntry(item, false)}
                  className="flex w-full items-start gap-2.5 px-2.5 py-2 text-left cursor-pointer"
                >
                  <div
                    className={[
                      'mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border',
                      item.hasProject
                        ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                        : 'border-slate-700 bg-slate-800/80 text-cyan-300',
                    ].join(' ')}
                  >
                    {item.hasProject ? (
                      <FileJson2 className="h-3.5 w-3.5" />
                    ) : (
                      <FileCode2 className="h-3.5 w-3.5" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div
                      className="truncate font-mono text-xs font-medium text-slate-100"
                      title={item.displayName}
                    >
                      {item.displayName}
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      {isPaired ? (
                        <span className="inline-flex items-center gap-1 rounded border border-emerald-500/35 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">
                          <CheckCircle2 className="h-2.5 w-2.5" />
                          Project Saved
                        </span>
                      ) : isProjectOnly ? (
                        <span className="inline-flex items-center gap-1 rounded border border-cyan-500/35 bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-medium text-cyan-300">
                          Saved Project
                        </span>
                      ) : (
                        <span className="rounded border border-slate-700/80 bg-slate-950/70 px-1.5 py-0.5 text-[10px] text-slate-400">
                          Nmap XML
                        </span>
                      )}
                    </div>
                  </div>
                </button>

                {isPaired && (
                  <div className="flex items-center justify-between border-t border-slate-800/70 px-2.5 py-1 text-[10px] text-slate-500">
                    <span className="truncate font-mono" title={item.projectFile?.name}>
                      + {item.projectFile?.name}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectEntry(item, true);
                      }}
                      title="Load original raw .xml scan (ignores saved project annotations)"
                      className="shrink-0 pl-2 text-slate-400 hover:text-cyan-300 cursor-pointer"
                    >
                      Raw XML
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Footer status */}
      <div className="border-t border-slate-800/90 bg-slate-900/50 px-3 py-2 text-[10px] text-slate-400">
        <div className="flex items-center gap-1.5 truncate">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
          <span className="truncate">
            Direct save → <strong className="font-mono text-slate-200">{folderName}/</strong>
          </span>
        </div>
      </div>
    </aside>
  );
}
