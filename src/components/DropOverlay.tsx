import { useRef, useState } from 'react';
import { Check, Copy, FileCode2, FolderOpen, Shield, Sparkles, UploadCloud } from 'lucide-react';

interface DropOverlayProps {
  visible: boolean;
}

export function DragDropOverlay({ visible }: DropOverlayProps) {
  if (!visible) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm">
      <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-cyan-400 bg-slate-900/95 px-12 py-10 text-center shadow-[0_0_50px_rgba(34,211,238,0.2)]">
        <div className="flex h-14 w-14 items-center justify-center rounded-xl border border-cyan-500/40 bg-cyan-500/15 text-cyan-300">
          <UploadCloud className="h-7 w-7" />
        </div>
        <h2 className="text-lg font-semibold text-slate-100">
          Drop Nmap XML or Project JSON Here
        </h2>
        <p className="max-w-xs text-xs text-slate-400">
          Supports Nmap <code className="font-mono text-cyan-300">.xml</code> scans and saved{' '}
          <code className="font-mono text-emerald-300">.nmapviz.json</code> project files. Everything runs locally in your browser.
        </p>
      </div>
    </div>
  );
}

interface EmptyStateProps {
  onFileSelected: (file: File) => void;
  onLoadSample: () => void;
  onLoadEnterpriseSample: () => void;
  isFolderSyncSupported: boolean;
  onOpenFolder: () => void;
}

const EXAMPLE_CMD = 'nmap -sS -sV -O -sC --traceroute -oX scan.xml 192.168.1.0/24';

export function EmptyCanvasState({
  onFileSelected,
  onLoadSample,
  onLoadEnterpriseSample,
  isFolderSyncSupported,
  onOpenFolder,
}: EmptyStateProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard?.writeText(EXAMPLE_CMD);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden bg-slate-950 p-6">
      {/* Subtle tactical dot grid */}
      <div
        className="pointer-events-none absolute inset-0 opacity-35"
        style={{
          backgroundImage: 'radial-gradient(rgba(148, 163, 184, 0.28) 1px, transparent 1px)',
          backgroundSize: '24px 24px',
        }}
      />
      <div className="pointer-events-none absolute h-[420px] w-[420px] rounded-full bg-cyan-500/10 blur-[110px]" />

      <div className="relative z-10 w-full max-w-xl rounded-2xl border border-slate-800/90 bg-slate-900/85 p-8 shadow-2xl backdrop-blur-xl">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-cyan-500/40 bg-cyan-500/15 text-cyan-300">
            <FileCode2 className="h-5.5 w-5.5" />
          </div>
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-slate-100">
              Visualize Nmap XML Topology
            </h2>
            <p className="text-xs text-slate-400">
              Inspect hosts, open ports, OS fingerprints, traceroute hops, and NSE script output.
            </p>
          </div>
        </div>

        <input
          ref={inputRef}
          type="file"
          accept=".xml,.json,text/xml,application/xml,application/json"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              onFileSelected(file);
              e.target.value = '';
            }
          }}
          className="hidden"
        />

        {/* Clickable drop zone */}
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="mt-6 flex w-full flex-col items-center justify-center gap-2.5 rounded-xl border border-dashed border-slate-700 bg-slate-950/60 px-6 py-9 text-center transition-all hover:border-cyan-500/70 hover:bg-slate-950/90 cursor-pointer"
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-full border border-slate-800 bg-slate-900 text-cyan-400">
            <UploadCloud className="h-5 w-5" />
          </div>
          <div className="text-sm font-medium text-slate-200">
            Drag &amp; drop an Nmap <code className="font-mono text-cyan-300">.xml</code> or saved{' '}
            <code className="font-mono text-emerald-300">.nmapviz.json</code> file, or click to browse
          </div>
          <p className="text-xs text-slate-500">
            Supports raw Nmap <code className="font-mono text-slate-400">-oX</code> scans and saved annotated workspaces
          </p>
        </button>

        {/* Sample scan CTA */}
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Shield className="h-4 w-4 text-emerald-400 shrink-0" />
            <span>100% client-side — scan files never leave your browser</span>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isFolderSyncSupported && (
              <button
                type="button"
                onClick={onOpenFolder}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-700 bg-slate-800/90 px-3 py-2 text-xs font-semibold text-slate-100 transition-colors hover:border-cyan-500/60 hover:text-cyan-200 cursor-pointer"
              >
                <FolderOpen className="h-3.5 w-3.5 text-cyan-400" />
                <span>Open Scan Folder</span>
              </button>
            )}
            <button
              type="button"
              onClick={onLoadSample}
              className="inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-cyan-500/50 bg-cyan-500/20 px-3.5 py-2 text-xs font-semibold text-cyan-100 transition-colors hover:bg-cyan-500/30 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
              <span>Load Sample Scan</span>
            </button>
            <button
              type="button"
              onClick={onLoadEnterpriseSample}
              className="inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200 transition-colors hover:bg-emerald-500/25 cursor-pointer"
            >
              <span>64-Host Subnet</span>
            </button>
          </div>
        </div>

        {/* Example CLI command */}
        <div className="mt-6 rounded-lg border border-slate-800 bg-slate-950/90 p-3">
          <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-500">
            <span>Generate compatible XML with Nmap:</span>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-slate-400 hover:bg-slate-800 hover:text-cyan-300 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="h-3 w-3 text-emerald-400" />
                  <span className="text-emerald-400">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
          <code className="block overflow-x-auto font-mono text-xs text-emerald-300/90">
            {EXAMPLE_CMD}
          </code>
        </div>
      </div>
    </div>
  );
}
