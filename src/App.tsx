import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, X } from 'lucide-react';
import { parseNmapXml, type ParsedNmapScan } from './utils/nmapParser';
import type { DensityMode, LayoutMode } from './utils/graphLayout';
import type { GroupingMode } from './utils/hostClassifier';
import { matchHostQuery } from './utils/searchFilter';
import {
  exportAuditPdf,
  exportTopologyPng,
  type ExportTheme,
} from './utils/exportReport';
import { generateEnterpriseSampleXml, SAMPLE_NMAP_XML } from './data/sampleScan';
import { TopToolbar } from './components/TopToolbar';
import { DragDropOverlay, EmptyCanvasState } from './components/DropOverlay';
import { NetworkMap, type NetworkMapExportHandle } from './components/NetworkMap';
import { HostDetailsDrawer } from './components/HostDetailsDrawer';

const AUTO_COMPACT_HOST_THRESHOLD = 25;

export function App() {
  const [scan, setScan] = useState<ParsedNmapScan | null>(null);
  const [scanLabel, setScanLabel] = useState<string | undefined>(undefined);
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('hierarchical');
  const [groupingMode, setGroupingMode] = useState<GroupingMode>('role');
  const [densityMode, setDensityMode] = useState<DensityMode>('detailed');
  const [collapsedGroupIds, setCollapsedGroupIds] = useState<Set<string>>(() => new Set());
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedHostId, setSelectedHostId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [exportSuccess, setExportSuccess] = useState<string | null>(null);
  const [exportTheme, setExportTheme] = useState<ExportTheme>('print');
  const [isExporting, setIsExporting] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const dragCounterRef = useRef(0);
  const mapExportRef = useRef<NetworkMapExportHandle | null>(null);

  const loadXmlContent = useCallback((xmlText: string, label: string) => {
    try {
      const parsed = parseNmapXml(xmlText);
      if (parsed.hosts.length === 0) {
        setErrorMessage(
          `Parsed "${label}", but no hosts with status="up" were found in this scan.`
        );
        return;
      }
      setErrorMessage(null);
      setScan(parsed);
      setScanLabel(label);
      setSelectedHostId(null);
      setSearchQuery('');
      setCollapsedGroupIds(new Set());
      setDensityMode(
        parsed.hosts.length > AUTO_COMPACT_HOST_THRESHOLD ? 'compact' : 'detailed'
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to parse Nmap XML file.'
      );
    }
  }, []);

  const handleFileSelected = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        loadXmlContent(text, file.name);
      } catch {
        setErrorMessage(`Could not read file "${file.name}".`);
      }
    },
    [loadXmlContent]
  );

  const handleLoadSample = useCallback(() => {
    loadXmlContent(SAMPLE_NMAP_XML, 'corp-lan-scan.xml (Sample)');
  }, [loadXmlContent]);

  const handleLoadEnterpriseSample = useCallback(() => {
    loadXmlContent(generateEnterpriseSampleXml(), 'enterprise-subnet-64.xml (Sample)');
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

  const showExportToast = useCallback((message: string) => {
    setExportSuccess(message);
    window.setTimeout(() => {
      setExportSuccess((curr) => (curr === message ? null : curr));
    }, 4000);
  }, []);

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
      showExportToast(`Exported ${filename}`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? `PNG export failed: ${err.message}` : 'PNG export failed.'
      );
    } finally {
      setIsExporting(false);
    }
  }, [scan, isExporting, exportTheme, showExportToast]);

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
      const filename = await exportAuditPdf(
        container,
        nodes,
        scan,
        scanLabel,
        exportTheme,
        groupingMode
      );
      showExportToast(`Exported ${filename}`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? `PDF export failed: ${err.message}` : 'PDF export failed.'
      );
    } finally {
      setIsExporting(false);
    }
  }, [scan, scanLabel, isExporting, exportTheme, groupingMode, showExportToast]);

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
    return scan.hosts.filter((h) => matchHostQuery(h, searchQuery).matches).length;
  }, [scan, searchQuery]);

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
        exportTheme={exportTheme}
        onExportThemeChange={setExportTheme}
        onExportPng={() => void handleExportPng()}
        onExportPdf={() => void handleExportPdf()}
      />

      {/* Export success toast */}
      {exportSuccess && (
        <div
          role="status"
          className="fixed bottom-16 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-emerald-500/40 bg-slate-900/95 px-3.5 py-2 text-xs text-emerald-200 shadow-xl backdrop-blur-md"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span className="font-mono">{exportSuccess}</span>
          <button
            type="button"
            onClick={() => setExportSuccess(null)}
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

      {/* Main Canvas Area */}
      <main className="relative flex-1 overflow-hidden">
        {scan ? (
          <NetworkMap
            scan={scan}
            layoutMode={layoutMode}
            groupingMode={groupingMode}
            densityMode={densityMode}
            collapsedGroupIds={collapsedGroupIds}
            onToggleGroupCollapse={handleToggleGroupCollapse}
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
          />
        )}

        <HostDetailsDrawer
          host={selectedHost}
          onClose={() => setSelectedHostId(null)}
        />
      </main>

      <DragDropOverlay visible={isDragging} />
    </div>
  );
}

export default App;
