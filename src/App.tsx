import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Save, X } from 'lucide-react';
import { parseNmapXml, type ParsedNmapScan } from './utils/nmapParser';
import type { DensityMode, LayoutMode } from './utils/graphLayout';
import {
  classifyHost,
  getOverrideValueForCategory,
  type CategoryMeta,
  type GroupingMode,
} from './utils/hostClassifier';
import {
  updateHostAnnotation,
  type HostAnnotation,
  type HostAnnotationsMap,
} from './utils/annotations';
import {
  createProjectSnapshot,
  downloadProjectFile,
  loadWorkspaceFromLocalStorage,
  parseProjectFile,
  saveWorkspaceToLocalStorage,
} from './utils/projectStorage';
import {
  derivePairedFilename,
  isFileSystemAccessSupported,
  openScanDirectory,
  readScanFolder,
  writeBlobToDirectory,
  writeTextToDirectory,
  type ScanFolderItem,
} from './utils/fileSystem';
import { matchHostQuery } from './utils/searchFilter';
import {
  exportAuditPdf,
  exportTopologyPng,
  type ExportTheme,
} from './utils/exportReport';
import { generateEnterpriseSampleXml, SAMPLE_NMAP_XML } from './data/sampleScan';
import { TopToolbar } from './components/TopToolbar';
import { DragDropOverlay, EmptyCanvasState } from './components/DropOverlay';
import { FolderSidebar } from './components/FolderSidebar';
import { NetworkMap, type NetworkMapExportHandle } from './components/NetworkMap';
import { HostDetailsDrawer } from './components/HostDetailsDrawer';

const AUTO_COMPACT_HOST_THRESHOLD = 25;

interface PendingFolderLoad {
  item: ScanFolderItem;
  preferRawXml: boolean;
}

export function App() {
  const initialSaved = useMemo(() => loadWorkspaceFromLocalStorage(), []);
  const folderSyncSupported = useMemo(() => isFileSystemAccessSupported(), []);

  const [scan, setScan] = useState<ParsedNmapScan | null>(() =>
    initialSaved ? { metadata: initialSaved.metadata, hosts: initialSaved.hosts } : null
  );
  const [scanLabel, setScanLabel] = useState<string | undefined>(
    () => initialSaved?.scanLabel
  );
  const [annotations, setAnnotations] = useState<HostAnnotationsMap>(
    () => initialSaved?.annotations ?? {}
  );
  const [layoutMode, setLayoutMode] = useState<LayoutMode>(
    () => initialSaved?.viewSettings.layoutMode ?? 'hierarchical'
  );
  const [groupingMode, setGroupingMode] = useState<GroupingMode>(
    () => initialSaved?.viewSettings.groupBy ?? 'role'
  );
  const [densityMode, setDensityMode] = useState<DensityMode>(
    () => initialSaved?.viewSettings.density ?? 'detailed'
  );
  const [collapsedGroupIds, setCollapsedGroupIds] = useState<Set<string>>(
    () => new Set(initialSaved?.viewSettings.collapsedGroupIds ?? [])
  );
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);

  // Local / Network-Shared Scan Folder State (File System Access API)
  const [folderHandle, setFolderHandle] = useState<FileSystemDirectoryHandle | null>(null);
  const [folderItems, setFolderItems] = useState<ScanFolderItem[]>([]);
  const [folderSidebarCollapsed, setFolderSidebarCollapsed] = useState(false);
  const [isRefreshingFolder, setIsRefreshingFolder] = useState(false);
  const [activeFolderItemId, setActiveFolderItemId] = useState<string | null>(null);
  const [pendingFolderLoad, setPendingFolderLoad] = useState<PendingFolderLoad | null>(null);
  const [savePdfToFolder, setSavePdfToFolder] = useState(true);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedHostId, setSelectedHostId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [statusToast, setStatusToast] = useState<string | null>(null);
  const [exportTheme, setExportTheme] = useState<ExportTheme>('print');
  const [onlyHostsWithNotes, setOnlyHostsWithNotes] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const dragCounterRef = useRef(0);
  const mapExportRef = useRef<NetworkMapExportHandle | null>(null);

  const showToast = useCallback((message: string) => {
    setStatusToast(message);
    window.setTimeout(() => {
      setStatusToast((curr) => (curr === message ? null : curr));
    }, 4000);
  }, []);

  // Debounced auto-save of the active workspace to localStorage as crash/refresh safety net
  useEffect(() => {
    if (!scan) return;
    const timer = window.setTimeout(() => {
      const snapshot = createProjectSnapshot({
        scan,
        scanLabel,
        annotations,
        groupBy: groupingMode,
        density: densityMode,
        layoutMode,
        collapsedGroupIds,
      });
      saveWorkspaceToLocalStorage(snapshot);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [scan, scanLabel, annotations, groupingMode, densityMode, layoutMode, collapsedGroupIds]);

  const loadXmlContent = useCallback((xmlText: string, label: string, folderItemId: string | null = null) => {
    try {
      const parsed = parseNmapXml(xmlText);
      if (parsed.hosts.length === 0) {
        setErrorMessage(
          `Parsed "${label}", but no hosts with status="up" were found in this scan.`
        );
        return false;
      }
      setErrorMessage(null);
      setScan(parsed);
      setScanLabel(label);
      setAnnotations({});
      setHasUnsavedChanges(false);
      setSelectedHostId(null);
      setSearchQuery('');
      setCollapsedGroupIds(new Set());
      setActiveFolderItemId(folderItemId);
      setDensityMode(
        parsed.hosts.length > AUTO_COMPACT_HOST_THRESHOLD ? 'compact' : 'detailed'
      );
      return true;
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to parse Nmap XML file.'
      );
      return false;
    }
  }, []);

  const loadProjectContent = useCallback(
    (jsonText: string, filename: string, folderItemId: string | null = null) => {
      try {
        const project = parseProjectFile(jsonText);
        if (project.hosts.length === 0) {
          setErrorMessage(
            `Loaded "${filename}", but no hosts were found in this project file.`
          );
          return false;
        }
        setErrorMessage(null);
        setScan({ metadata: project.metadata, hosts: project.hosts });
        setScanLabel(project.scanLabel ?? filename);
        setAnnotations(project.annotations);
        setGroupingMode(project.viewSettings.groupBy);
        setDensityMode(project.viewSettings.density);
        setLayoutMode(project.viewSettings.layoutMode ?? 'hierarchical');
        setCollapsedGroupIds(new Set(project.viewSettings.collapsedGroupIds ?? []));
        setHasUnsavedChanges(false);
        setSelectedHostId(null);
        setSearchQuery('');
        setActiveFolderItemId(folderItemId);
        showToast(`Loaded project ${filename}`);
        return true;
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : 'Failed to load NetMap project JSON.'
        );
        return false;
      }
    },
    [showToast]
  );

  const handleFileSelected = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const isJson =
          file.name.toLowerCase().endsWith('.json') || text.trimStart().startsWith('{');
        if (isJson) {
          loadProjectContent(text, file.name, null);
        } else {
          loadXmlContent(text, file.name, null);
        }
      } catch {
        setErrorMessage(`Could not read file "${file.name}".`);
      }
    },
    [loadProjectContent, loadXmlContent]
  );

  // Folder Operations
  const refreshFolderList = useCallback(
    async (handle: FileSystemDirectoryHandle) => {
      setIsRefreshingFolder(true);
      try {
        const items = await readScanFolder(handle);
        setFolderItems(items);
      } catch (err) {
        setErrorMessage(
          err instanceof Error
            ? `Could not read folder "${handle.name}": ${err.message}`
            : 'Could not read scan folder.'
        );
      } finally {
        setIsRefreshingFolder(false);
      }
    },
    []
  );

  const handleOpenFolder = useCallback(async () => {
    try {
      const handle = await openScanDirectory();
      if (!handle) return; // User canceled picker
      setFolderHandle(handle);
      setFolderSidebarCollapsed(false);
      setErrorMessage(null);
      await refreshFolderList(handle);
      showToast(`Opened folder ${handle.name}/`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to open scan folder.'
      );
    }
  }, [refreshFolderList, showToast]);

  const handleCloseFolder = useCallback(() => {
    setFolderHandle(null);
    setFolderItems([]);
    setActiveFolderItemId(null);
    setPendingFolderLoad(null);
  }, []);

  const executeFolderItemLoad = useCallback(
    async (item: ScanFolderItem, preferRawXml: boolean) => {
      try {
        const useProject = !preferRawXml && Boolean(item.projectFile);
        const target = useProject ? item.projectFile! : item.xmlFile ?? item.projectFile;
        if (!target) return;

        const file = await target.handle.getFile();
        const text = await file.text();
        if (useProject || target.name.toLowerCase().endsWith('.json')) {
          loadProjectContent(text, target.name, item.id);
        } else {
          const ok = loadXmlContent(text, target.name, item.id);
          if (ok) showToast(`Loaded ${target.name}`);
        }
      } catch (err) {
        setErrorMessage(
          err instanceof Error
            ? `Failed to read "${item.displayName}": ${err.message}`
            : `Failed to read "${item.displayName}".`
        );
      }
    },
    [loadProjectContent, loadXmlContent, showToast]
  );

  const handleSelectFolderEntry = useCallback(
    (item: ScanFolderItem, preferRawXml = false) => {
      if (hasUnsavedChanges) {
        setPendingFolderLoad({ item, preferRawXml });
        return;
      }
      void executeFolderItemLoad(item, preferRawXml);
    },
    [hasUnsavedChanges, executeFolderItemLoad]
  );

  const handleLoadSample = useCallback(() => {
    loadXmlContent(SAMPLE_NMAP_XML, 'corp-lan-scan.xml (Sample)', null);
  }, [loadXmlContent]);

  const handleLoadEnterpriseSample = useCallback(() => {
    loadXmlContent(
      generateEnterpriseSampleXml(),
      'enterprise-subnet-64.xml (Sample)',
      null
    );
  }, [loadXmlContent]);

  const handleGroupingChange = useCallback((mode: GroupingMode) => {
    setGroupingMode(mode);
    setCollapsedGroupIds(new Set());
  }, []);

  const handleToggleGroupCollapse = useCallback((groupId: string) => {
    setCollapsedGroupIds((prev) => {
      const next = new Set(prev);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  }, []);

  const handleUpdateAnnotation = useCallback(
    (hostIp: string, patch: Partial<HostAnnotation>) => {
      setAnnotations((prev) => updateHostAnnotation(prev, hostIp, patch));
      setHasUnsavedChanges(true);
    },
    []
  );

  const handleRecategorizeHost = useCallback(
    (hostIp: string, targetCategory: CategoryMeta) => {
      const host = scan?.hosts.find((h) => h.ip === hostIp);
      const effectiveMode: GroupingMode = groupingMode === 'os' ? 'os' : 'role';
      const autoCat = host ? classifyHost(host, effectiveMode) : null;
      const nextOverride =
        autoCat && autoCat.key === targetCategory.key
          ? undefined
          : getOverrideValueForCategory(targetCategory);

      setAnnotations((prev) =>
        updateHostAnnotation(prev, hostIp, { categoryOverride: nextOverride })
      );
      setHasUnsavedChanges(true);
      showToast(`Moved ${hostIp} → ${targetCategory.label}`);
    },
    [scan, groupingMode, showToast]
  );

  const handleSaveProject = useCallback(async (): Promise<boolean> => {
    if (!scan) return false;
    try {
      const snapshot = createProjectSnapshot({
        scan,
        scanLabel,
        annotations,
        groupBy: groupingMode,
        density: densityMode,
        layoutMode,
        collapsedGroupIds,
      });

      if (folderHandle) {
        const filename = derivePairedFilename(
          scanLabel,
          '.nmapviz.json',
          scan.metadata.startStr
        );
        await writeTextToDirectory(
          folderHandle,
          filename,
          JSON.stringify(snapshot, null, 2)
        );
        saveWorkspaceToLocalStorage(snapshot);
        setHasUnsavedChanges(false);
        await refreshFolderList(folderHandle);
        setActiveFolderItemId(
          filename.slice(0, -'.nmapviz.json'.length).toLowerCase()
        );
        showToast(`Saved ${filename} to ${folderHandle.name}/`);
        return true;
      }

      const filename = downloadProjectFile(snapshot);
      saveWorkspaceToLocalStorage(snapshot);
      setHasUnsavedChanges(false);
      showToast(`Saved ${filename}`);
      return true;
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? `Could not save project: ${err.message}`
          : 'Failed to save project.'
      );
      return false;
    }
  }, [
    scan,
    scanLabel,
    annotations,
    groupingMode,
    densityMode,
    layoutMode,
    collapsedGroupIds,
    folderHandle,
    refreshFolderList,
    showToast,
  ]);

  const handleExportPng = useCallback(async () => {
    if (!scan || isExporting) return;
    const container = mapExportRef.current?.getContainer();
    const nodes = mapExportRef.current?.getNodes() ?? [];
    if (!container || nodes.length === 0) {
      setErrorMessage('Map canvas is not ready for export.');
      return;
    }

    setIsExporting(true);
    setErrorMessage(null);
    try {
      const filename = await exportTopologyPng(container, nodes, scan, exportTheme);
      showToast(`Exported ${filename}`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? `PNG export failed: ${err.message}` : 'PNG export failed.'
      );
    } finally {
      setIsExporting(false);
    }
  }, [scan, isExporting, exportTheme, showToast]);

  const handleExportPdf = useCallback(async () => {
    if (!scan || isExporting) return;
    const container = mapExportRef.current?.getContainer();
    const nodes = mapExportRef.current?.getNodes() ?? [];
    if (!container || nodes.length === 0) {
      setErrorMessage('Map canvas is not ready for export.');
      return;
    }

    setIsExporting(true);
    setErrorMessage(null);
    try {
      const useDirectFolderSave = Boolean(folderHandle && savePdfToFolder);
      const customFilename = useDirectFolderSave
        ? derivePairedFilename(scanLabel, '.pdf', scan.metadata.startStr)
        : undefined;

      let savedToFolder = false;
      const filename = await exportAuditPdf(
        container,
        nodes,
        scan,
        scanLabel,
        exportTheme,
        {
          groupingMode,
          annotations,
          onlyHostsWithNotes,
          customFilename,
          saveBlob:
            useDirectFolderSave && folderHandle
              ? async (blob, targetName) => {
                  try {
                    await writeBlobToDirectory(folderHandle, targetName, blob);
                    savedToFolder = true;
                    return true;
                  } catch {
                    // Gracefully fall back to standard browser download if permission denied/canceled
                    return false;
                  }
                }
              : undefined,
        }
      );

      if (savedToFolder && folderHandle) {
        showToast(`Saved ${filename} to ${folderHandle.name}/`);
      } else {
        showToast(`Exported ${filename}`);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? `PDF export failed: ${err.message}` : 'PDF export failed.'
      );
    } finally {
      setIsExporting(false);
    }
  }, [
    scan,
    scanLabel,
    isExporting,
    exportTheme,
    groupingMode,
    annotations,
    onlyHostsWithNotes,
    folderHandle,
    savePdfToFolder,
    showToast,
  ]);

  // Global drag-and-drop listeners across the viewport
  useEffect(() => {
    const onDragEnter = (e: DragEvent) => {
      e.preventDefault();
      if (!e.dataTransfer?.types.includes('Files')) return;
      dragCounterRef.current += 1;
      setIsDragging(true);
    };

    const onDragOver = (e: DragEvent) => {
      e.preventDefault();
    };

    const onDragLeave = (e: DragEvent) => {
      e.preventDefault();
      dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
      if (dragCounterRef.current === 0) {
        setIsDragging(false);
      }
    };

    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      dragCounterRef.current = 0;
      setIsDragging(false);

      const file = e.dataTransfer?.files?.[0];
      if (file) {
        void handleFileSelected(file);
      }
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);

    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [handleFileSelected]);

  const selectedHost = useMemo(() => {
    if (!scan || !selectedHostId) return null;
    return scan.hosts.find((h) => h.id === selectedHostId) ?? null;
  }, [scan, selectedHostId]);

  const matchingHostCount = useMemo(() => {
    if (!scan) return 0;
    if (!searchQuery.trim()) return scan.hosts.length;
    return scan.hosts.filter((h) =>
      matchHostQuery(h, searchQuery, annotations[h.ip]).matches
    ).length;
  }, [scan, searchQuery, annotations]);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-slate-950 text-slate-100">
      <TopToolbar
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        layoutMode={layoutMode}
        onLayoutChange={setLayoutMode}
        groupingMode={groupingMode}
        onGroupingChange={handleGroupingChange}
        densityMode={densityMode}
        onDensityChange={setDensityMode}
        onFileSelected={(file) => void handleFileSelected(file)}
        onLoadSample={handleLoadSample}
        onLoadEnterpriseSample={handleLoadEnterpriseSample}
        hostsUp={scan?.hosts.length ?? 0}
        totalOpenPorts={scan?.metadata.totalOpenPorts ?? 0}
        matchingHostCount={matchingHostCount}
        hasScan={Boolean(scan)}
        scanLabel={scanLabel}
        isExporting={isExporting}
        hasUnsavedChanges={hasUnsavedChanges}
        onSaveProject={() => void handleSaveProject()}
        isFolderSyncSupported={folderSyncSupported}
        activeFolderName={folderHandle?.name}
        onOpenFolder={() => void handleOpenFolder()}
        exportTheme={exportTheme}
        onExportThemeChange={setExportTheme}
        onlyHostsWithNotes={onlyHostsWithNotes}
        onOnlyHostsWithNotesChange={setOnlyHostsWithNotes}
        savePdfToFolder={savePdfToFolder}
        onSavePdfToFolderChange={setSavePdfToFolder}
        onExportPng={() => void handleExportPng()}
        onExportPdf={() => void handleExportPdf()}
      />

      {/* Status toast */}
      {statusToast && (
        <div
          role="status"
          className="fixed bottom-16 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-emerald-500/40 bg-slate-900/95 px-3.5 py-2 text-xs text-emerald-200 shadow-xl backdrop-blur-md"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span className="font-mono">{statusToast}</span>
          <button
            type="button"
            onClick={() => setStatusToast(null)}
            className="ml-1 rounded p-0.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100 cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Dismissible error toast */}
      {errorMessage && (
        <div
          role="alert"
          className="relative z-40 flex items-center justify-between gap-3 border-b border-rose-500/40 bg-rose-950/90 px-4 py-2.5 text-xs text-rose-100"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="rounded p-1 text-rose-300 hover:bg-rose-900 hover:text-white cursor-pointer"
            aria-label="Dismiss error"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Workspace Body: Optional Left Folder Sidebar + Map Canvas + Right Details Drawer */}
      <div className="relative flex flex-1 overflow-hidden">
        {folderSyncSupported && folderHandle && (
          <FolderSidebar
            folderName={folderHandle.name}
            items={folderItems}
            activeItemId={activeFolderItemId}
            collapsed={folderSidebarCollapsed}
            isRefreshing={isRefreshingFolder}
            onToggleCollapse={() => setFolderSidebarCollapsed((c) => !c)}
            onRefresh={() => void refreshFolderList(folderHandle)}
            onCloseFolder={handleCloseFolder}
            onSelectEntry={handleSelectFolderEntry}
          />
        )}

        <main className="relative flex-1 overflow-hidden">
          {scan ? (
            <NetworkMap
              scan={scan}
              annotations={annotations}
              layoutMode={layoutMode}
              groupingMode={groupingMode}
              densityMode={densityMode}
              collapsedGroupIds={collapsedGroupIds}
              onToggleGroupCollapse={handleToggleGroupCollapse}
              onRecategorizeHost={handleRecategorizeHost}
              searchQuery={searchQuery}
              selectedHostId={selectedHostId}
              onSelectHost={setSelectedHostId}
              exportHandleRef={mapExportRef}
            />
          ) : (
            <EmptyCanvasState
              onFileSelected={(file) => void handleFileSelected(file)}
              onLoadSample={handleLoadSample}
              onLoadEnterpriseSample={handleLoadEnterpriseSample}
              isFolderSyncSupported={folderSyncSupported}
              onOpenFolder={() => void handleOpenFolder()}
            />
          )}

          <HostDetailsDrawer
            host={selectedHost}
            annotation={selectedHost ? annotations[selectedHost.ip] : undefined}
            groupingMode={groupingMode}
            onUpdateAnnotation={handleUpdateAnnotation}
            onClose={() => setSelectedHostId(null)}
          />
        </main>
      </div>

      {/* Unsaved Changes Confirmation Modal when switching scans in Folder Sidebar */}
      {pendingFolderLoad && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="unsaved-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-700/90 bg-slate-900 p-5 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-amber-500/40 bg-amber-500/15 text-amber-300">
                <AlertTriangle className="h-4.5 w-4.5" />
              </div>
              <div>
                <h2
                  id="unsaved-modal-title"
                  className="text-sm font-semibold text-slate-100"
                >
                  Unsaved Changes on Current Map
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  You have unsaved annotations or recategorizations. Would you like to save
                  before opening{' '}
                  <strong className="font-mono text-slate-200">
                    {pendingFolderLoad.item.displayName}
                  </strong>
                  ?
                </p>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingFolderLoad(null)}
                className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = pendingFolderLoad;
                  setPendingFolderLoad(null);
                  void executeFolderItemLoad(target.item, target.preferRawXml);
                }}
                className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/25 cursor-pointer"
              >
                Discard &amp; Open
              </button>
              <button
                type="button"
                onClick={async () => {
                  const target = pendingFolderLoad;
                  const saved = await handleSaveProject();
                  if (saved) {
                    setPendingFolderLoad(null);
                    await executeFolderItemLoad(target.item, target.preferRawXml);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/50 bg-cyan-500/20 px-3 py-1.5 text-xs font-semibold text-cyan-100 hover:bg-cyan-500/30 cursor-pointer"
              >
                <Save className="h-3.5 w-3.5 text-cyan-300" />
                <span>Save &amp; Open</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <DragDropOverlay visible={isDragging} />
    </div>
  );
}

export default App;
