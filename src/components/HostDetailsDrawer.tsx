import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Cpu,
  Globe,
  HardDrive,
  Network,
  PencilLine,
  RotateCcw,
  Search,
  Terminal,
  X,
} from 'lucide-react';
import type { NmapHost, NmapScript } from '../utils/nmapParser';
import type { HostAnnotation } from '../utils/annotations';
import {
  classifyHostWithOverride,
  getCategoriesForMode,
  getOverrideValueForCategory,
  type GroupingMode,
} from '../utils/hostClassifier';
import { DeviceIcon, getDeviceMeta } from './DeviceIcon';

interface HostDetailsDrawerProps {
  host: NmapHost | null;
  annotation?: HostAnnotation;
  groupingMode: GroupingMode;
  onUpdateAnnotation: (hostIp: string, patch: Partial<HostAnnotation>) => void;
  onClose: () => void;
}

type SortField = 'port' | 'state' | 'service' | 'product';
type SortDir = 'asc' | 'desc';

function formatUptime(seconds: number): string {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

function getPortStateStyle(state: string): string {
  switch (state) {
    case 'open':
      return 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300';
    case 'open|filtered':
      return 'border-amber-500/40 bg-amber-500/15 text-amber-300';
    case 'filtered':
      return 'border-slate-600 bg-slate-800/90 text-slate-300';
    case 'closed':
      return 'border-rose-500/40 bg-rose-500/15 text-rose-300';
    default:
      return 'border-slate-700 bg-slate-800/80 text-slate-400';
  }
}

export function HostDetailsDrawer({
  host,
  annotation,
  groupingMode,
  onUpdateAnnotation,
  onClose,
}: HostDetailsDrawerProps) {
  const [portFilter, setPortFilter] = useState('');
  const [sortField, setSortField] = useState<SortField>('port');
  const [sortDir, setSortDir] = useState<SortDir>('asc');
  const [expandedScripts, setExpandedScripts] = useState<Set<string>>(new Set());
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  // Reset local filters and scroll position cleanly when switching hosts
  useEffect(() => {
    setPortFilter('');
    scrollContainerRef.current?.scrollTo({ top: 0 });
    if (!host) {
      setExpandedScripts(new Set());
      return;
    }
    const initial = new Set<string>();
    const firstHostScript = host.hostScripts[0];
    if (firstHostScript) {
      initial.add(`host-${firstHostScript.id}-0`);
    } else {
      const firstPortScript = host.ports.flatMap((p) =>
        p.scripts.map((s, idx) => `port-${p.portId}-${s.id}-${idx}`)
      )[0];
      if (firstPortScript) initial.add(firstPortScript);
    }
    setExpandedScripts(initial);
  }, [host?.id]);

  // Close on Escape key
  useEffect(() => {
    if (!host) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [host, onClose]);

  const handleCopy = (key: string, text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDir('asc');
    }
  };

  const filteredSortedPorts = useMemo(() => {
    if (!host) return [];
    const q = portFilter.trim().toLowerCase();
    const list = q
      ? host.ports.filter((p) => {
          const hay = [
            String(p.portId),
            `${p.portId}/${p.protocol}`,
            p.state,
            p.serviceName ?? '',
            p.product ?? '',
            p.version ?? '',
            p.extraInfo ?? '',
          ]
            .join(' ')
            .toLowerCase();
          return hay.includes(q);
        })
      : [...host.ports];

    list.sort((a, b) => {
      let cmp = 0;
      if (sortField === 'port') {
        cmp = a.portId - b.portId;
      } else if (sortField === 'state') {
        cmp = a.state.localeCompare(b.state);
      } else if (sortField === 'service') {
        cmp = (a.serviceName ?? '').localeCompare(b.serviceName ?? '');
      } else if (sortField === 'product') {
        const prodA = `${a.product ?? ''} ${a.version ?? ''}`.trim();
        const prodB = `${b.product ?? ''} ${b.version ?? ''}`.trim();
        cmp = prodA.localeCompare(prodB);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return list;
  }, [host, portFilter, sortField, sortDir]);

  const allScripts = useMemo(() => {
    if (!host) return [] as Array<{ key: string; script: NmapScript }>;
    const items: Array<{ key: string; script: NmapScript }> = [];
    host.hostScripts.forEach((script, idx) => {
      items.push({ key: `host-${script.id}-${idx}`, script });
    });
    host.ports.forEach((port) => {
      port.scripts.forEach((script, idx) => {
        items.push({ key: `port-${port.portId}-${script.id}-${idx}`, script });
      });
    });
    return items;
  }, [host]);

  const toggleScript = (key: string) => {
    setExpandedScripts((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) return <ArrowUpDown className="h-3 w-3 text-slate-600" />;
    return sortDir === 'asc' ? (
      <ArrowUp className="h-3 w-3 text-cyan-400" />
    ) : (
      <ArrowDown className="h-3 w-3 text-cyan-400" />
    );
  };

  const meta = host ? getDeviceMeta(host.deviceType) : null;
  const effectiveCategoryMode: GroupingMode = groupingMode === 'os' ? 'os' : 'role';
  const categoryOptions = getCategoriesForMode(effectiveCategoryMode);
  const categoryInfo = host
    ? classifyHostWithOverride(host, effectiveCategoryMode, annotation)
    : null;
  const customName = annotation?.customName?.trim() || undefined;

  return (
    <aside
      aria-label="Host details drawer"
      className={[
        'absolute top-0 right-0 bottom-0 z-30 flex w-full max-w-[470px] flex-col border-l border-slate-800/95 bg-slate-950/95 shadow-[-16px_0_40px_rgba(0,0,0,0.65)] backdrop-blur-xl transition-transform duration-300 ease-out',
        host ? 'translate-x-0' : 'translate-x-full pointer-events-none',
      ].join(' ')}
    >
      {host && meta && (
        <>
          {/* Drawer Header */}
          <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-800/90 bg-slate-900/70 px-5 py-4">
            <div className="flex items-start gap-3 min-w-0">
              <div
                className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${meta.accentBg} ${meta.accentBorder} ${meta.accentText}`}
              >
                <DeviceIcon deviceType={host.deviceType} className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="truncate font-mono text-base font-semibold text-slate-100">
                    {customName ?? host.ip}
                  </h2>
                  <button
                    type="button"
                    onClick={() => handleCopy('ip', host.ip)}
                    className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-cyan-300 cursor-pointer"
                    title="Copy IP address"
                    aria-label="Copy IP address"
                  >
                    {copiedKey === 'ip' ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-emerald-300">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                    {host.status}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-xs text-slate-400">
                  {customName ? (
                    <span className="font-mono">
                      {host.ip}
                      {host.hostname ? ` · ${host.hostname}` : ''}
                    </span>
                  ) : host.hostname ? (
                    host.hostname
                  ) : (
                    `${meta.label} — No PTR hostname`
                  )}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100 cursor-pointer"
              aria-label="Close host details"
            >
              <X className="h-4.5 w-4.5" />
            </button>
          </div>

          {/* Scrollable Body */}
          <div ref={scrollContainerRef} className="flex-1 overflow-y-auto px-5 py-4 space-y-6">
            {/* Section 0: Editable Device Annotations */}
            <section
              aria-labelledby="section-annotations"
              className="rounded-xl border border-cyan-500/25 bg-slate-900/75 p-3.5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-cyan-300">
                  <PencilLine className="h-3.5 w-3.5 text-cyan-400" />
                  <h3 id="section-annotations">Device Annotations</h3>
                </div>
                {categoryInfo?.isOverridden && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateAnnotation(host.ip, { categoryOverride: undefined })
                    }
                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-slate-400 hover:bg-slate-800 hover:text-cyan-300 cursor-pointer"
                    title="Revert category to automatic classification"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Reset Category</span>
                  </button>
                )}
              </div>

              <div className="space-y-2.5">
                {/* Custom Name */}
                <div>
                  <label
                    htmlFor="annotation-custom-name"
                    className="mb-1 block text-[11px] font-medium text-slate-400"
                  >
                    Custom Name
                  </label>
                  <input
                    id="annotation-custom-name"
                    type="text"
                    value={annotation?.customName ?? ''}
                    onChange={(e) =>
                      onUpdateAnnotation(host.ip, { customName: e.target.value })
                    }
                    placeholder="e.g., Aruba Switch - Core"
                    className="h-8.5 w-full rounded-lg border border-slate-700/90 bg-slate-950/90 px-3 text-xs text-slate-100 placeholder:text-slate-600 focus:border-cyan-500/70 focus:outline-none focus:ring-2 focus:ring-cyan-500/20"
                  />
                </div>

                {/* Device Category Dropdown */}
                {categoryInfo && (
                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label
                        htmlFor="annotation-category"
                        className="text-[11px] font-medium text-slate-400"
                      >
                        Device Category
                      </label>
                      <span className="text-[10px] text-slate-500">
                        Auto: {categoryInfo.autoCategory.shortLabel}
                      </span>
                    </div>
                    <select
                      id="annotation-category"
                      aria-label="Device Category"
                      value={getOverrideValueForCategory(categoryInfo.category)}
                      onChange={(e) => {
                        const selectedVal = e.target.value;
                        const autoVal = getOverrideValueForCategory(
                          categoryInfo.autoCategory
                        );
                        onUpdateAnnotation(host.ip, {
                          categoryOverride:
                            selectedVal === autoVal ? undefined : selectedVal,
                        });
                      }}
                      className="h-8.5 w-full rounded-lg border border-slate-700/90 bg-slate-950/90 px-2.5 text-xs text-slate-100 focus:border-cyan-500/70 focus:outline-none focus:ring-2 focus:ring-cyan-500/20 cursor-pointer"
                    >
                      {categoryOptions.map((cat) => {
                        const val = getOverrideValueForCategory(cat);
                        const isAuto = cat.key === categoryInfo.autoCategory.key;
                        return (
                          <option
                            key={cat.key}
                            value={val}
                            className="bg-slate-900 text-slate-100"
                          >
                            {cat.label}
                            {isAuto ? ' (Auto)' : ''}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                )}

                {/* Notes / Location */}
                <div>
                  <label
                    htmlFor="annotation-notes"
                    className="mb-1 block text-[11px] font-medium text-slate-400"
                  >
                    Notes / Location
                  </label>
                  <textarea
                    id="annotation-notes"
                    rows={3}
                    value={annotation?.notes ?? ''}
                    onChange={(e) =>
                      onUpdateAnnotation(host.ip, { notes: e.target.value })
                    }
                    placeholder="e.g., Upstairs IT closet next to north side public bathroom"
                    className="w-full resize-y rounded-lg border border-slate-700/90 bg-slate-950/90 px-3 py-2 text-xs leading-relaxed text-slate-100 placeholder:text-slate-600 focus:border-cyan-500/70 focus:outline-none focus:ring-2 focus:ring-cyan-500/20"
                  />
                </div>
              </div>
            </section>

            {/* Section 1: Host Overview */}
            <section aria-labelledby="section-overview">
              <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                <Globe className="h-3.5 w-3.5 text-cyan-400" />
                <h3 id="section-overview">Host Overview</h3>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <OverviewItem label="IPv4 Address" value={host.ipv4 ?? 'Not reported'} mono />
                <OverviewItem
                  label="Latency (SRTT)"
                  value={host.latencyMs !== undefined ? `${host.latencyMs} ms` : 'Unavailable'}
                  mono
                />
                {host.ipv6 && (
                  <div className="col-span-2">
                    <OverviewItem label="IPv6 Address" value={host.ipv6} mono />
                  </div>
                )}
                <OverviewItem
                  label="MAC Address"
                  value={host.mac ?? 'Unavailable'}
                  mono={Boolean(host.mac)}
                />
                <OverviewItem label="NIC Vendor" value={host.vendor ?? 'Unknown'} />
                <OverviewItem
                  label="Hostname"
                  value={
                    host.hostnames.length > 0
                      ? host.hostnames.map((h) => h.name).join(', ')
                      : 'Unresolved'
                  }
                  mono={host.hostnames.length > 0}
                />
                <OverviewItem
                  label="Status Reason"
                  value={
                    host.statusReason ? `${host.status} (${host.statusReason})` : host.status
                  }
                  mono
                />
                {host.uptimeSeconds !== undefined && (
                  <div className="col-span-2 flex items-center justify-between rounded-lg border border-slate-800/90 bg-slate-900/70 px-3 py-2 text-xs">
                    <span className="flex items-center gap-1.5 text-slate-400">
                      <Clock className="h-3.5 w-3.5 text-slate-500" />
                      Uptime
                    </span>
                    <span className="font-mono text-slate-200">
                      {formatUptime(host.uptimeSeconds)}
                      {host.lastBoot ? (
                        <span className="ml-2 text-[11px] text-slate-500">
                          (since {host.lastBoot})
                        </span>
                      ) : null}
                    </span>
                  </div>
                )}
              </div>
            </section>

            {/* Section 2: OS Detection */}
            <section aria-labelledby="section-os">
              <div className="mb-2.5 flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  <Cpu className="h-3.5 w-3.5 text-cyan-400" />
                  <h3 id="section-os">OS Detection</h3>
                </div>
                <span className={`rounded-md border px-2 py-0.5 text-[10px] font-medium ${meta.accentBg} ${meta.accentBorder} ${meta.accentText}`}>
                  {meta.label}
                </span>
              </div>

              {host.osMatches.length > 0 ? (
                <div className="space-y-2">
                  {host.osMatches.slice(0, 5).map((match, i) => (
                    <div
                      key={`${match.name}-${i}`}
                      className="rounded-lg border border-slate-800/90 bg-slate-900/70 p-3"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-slate-100">{match.name}</span>
                        <span className="shrink-0 font-mono font-semibold text-cyan-300">
                          {match.accuracy}%
                        </span>
                      </div>
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-emerald-400"
                          style={{ width: `${Math.min(100, Math.max(0, match.accuracy))}%` }}
                        />
                      </div>
                      {match.osClasses.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {match.osClasses.slice(0, 2).map((cls, cIdx) => (
                            <span
                              key={cIdx}
                              className="rounded border border-slate-800 bg-slate-950/80 px-1.5 py-0.5 text-[10px] text-slate-400"
                            >
                              {[cls.vendor, cls.osFamily, cls.osGen, cls.type]
                                .filter(Boolean)
                                .join(' · ')}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-slate-800 bg-slate-900/40 px-3.5 py-3 text-xs text-slate-500">
                  No OS fingerprint matches recorded. Run Nmap with{' '}
                  <code className="font-mono text-slate-400">-O</code> (root/sudo) for OS detection.
                </div>
              )}
            </section>

            {/* Section 3: Open Ports & Services */}
            <section aria-labelledby="section-ports">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  <Network className="h-3.5 w-3.5 text-cyan-400" />
                  <h3 id="section-ports">Ports &amp; Services</h3>
                </div>
                <span className="font-mono text-[11px] text-slate-400">
                  <strong className="text-emerald-300">{host.openPortCount}</strong> open /{' '}
                  {host.ports.length} listed
                </span>
              </div>

              {host.ports.length > 0 ? (
                <div className="space-y-2.5">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                    <input
                      type="text"
                      value={portFilter}
                      onChange={(e) => setPortFilter(e.target.value)}
                      placeholder="Filter ports, services, or versions..."
                      aria-label="Filter host ports"
                      className="h-8 w-full rounded-lg border border-slate-800 bg-slate-900/80 pl-8 pr-3 text-xs text-slate-200 placeholder:text-slate-500 focus:border-cyan-500/60 focus:outline-none"
                    />
                  </div>

                  <div className="overflow-hidden rounded-lg border border-slate-800/90 bg-slate-900/50">
                    <div className="overflow-x-auto">
                      <table className="w-full border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-800 bg-slate-900/90 text-[11px] text-slate-400">
                            <th className="px-3 py-2 font-medium">
                              <button
                                type="button"
                                onClick={() => handleSort('port')}
                                className="inline-flex items-center gap-1 hover:text-slate-200 cursor-pointer"
                              >
                                Port {renderSortIcon('port')}
                              </button>
                            </th>
                            <th className="px-2 py-2 font-medium">
                              <button
                                type="button"
                                onClick={() => handleSort('state')}
                                className="inline-flex items-center gap-1 hover:text-slate-200 cursor-pointer"
                              >
                                State {renderSortIcon('state')}
                              </button>
                            </th>
                            <th className="px-2 py-2 font-medium">
                              <button
                                type="button"
                                onClick={() => handleSort('service')}
                                className="inline-flex items-center gap-1 hover:text-slate-200 cursor-pointer"
                              >
                                Service {renderSortIcon('service')}
                              </button>
                            </th>
                            <th className="px-3 py-2 font-medium">
                              <button
                                type="button"
                                onClick={() => handleSort('product')}
                                className="inline-flex items-center gap-1 hover:text-slate-200 cursor-pointer"
                              >
                                Product / Version {renderSortIcon('product')}
                              </button>
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/70">
                          {filteredSortedPorts.length > 0 ? (
                            filteredSortedPorts.map((port) => {
                              const prodVer = [port.product, port.version]
                                .filter(Boolean)
                                .join(' ');
                              return (
                                <tr
                                  key={`${port.protocol}-${port.portId}`}
                                  className="hover:bg-slate-800/40"
                                >
                                  <td className="whitespace-nowrap px-3 py-2.5 font-mono font-semibold text-slate-100">
                                    {port.portId}
                                    <span className="font-normal text-slate-500">
                                      /{port.protocol}
                                    </span>
                                  </td>
                                  <td className="whitespace-nowrap px-2 py-2.5">
                                    <span
                                      className={`inline-block rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium ${getPortStateStyle(port.state)}`}
                                    >
                                      {port.state}
                                    </span>
                                  </td>
                                  <td className="whitespace-nowrap px-2 py-2.5 font-mono text-cyan-300">
                                    {port.serviceName ?? '—'}
                                  </td>
                                  <td className="px-3 py-2.5 text-slate-300">
                                    <div>{prodVer || <span className="text-slate-600">—</span>}</div>
                                    {port.extraInfo && (
                                      <div className="mt-0.5 text-[10px] text-slate-500">
                                        {port.extraInfo}
                                      </div>
                                    )}
                                  </td>
                                </tr>
                              );
                            })
                          ) : (
                            <tr>
                              <td
                                colSpan={4}
                                className="px-3 py-4 text-center text-xs text-slate-500"
                              >
                                No ports match &ldquo;{portFilter}&rdquo;
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-slate-800 bg-slate-900/40 px-3.5 py-3 text-xs text-slate-500">
                  No port scan results present for this host.
                </div>
              )}
            </section>

            {/* Section 4: NSE Scripts */}
            <section aria-labelledby="section-scripts">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  <Terminal className="h-3.5 w-3.5 text-cyan-400" />
                  <h3 id="section-scripts">NSE Scripts</h3>
                  <span className="rounded-full bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                    {allScripts.length}
                  </span>
                </div>

                {allScripts.length > 0 && (
                  <div className="flex items-center gap-2 text-[11px]">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedScripts(new Set(allScripts.map((s) => s.key)))
                      }
                      className="text-cyan-400 hover:text-cyan-300 cursor-pointer"
                    >
                      Expand all
                    </button>
                    <span className="text-slate-700">|</span>
                    <button
                      type="button"
                      onClick={() => setExpandedScripts(new Set())}
                      className="text-slate-400 hover:text-slate-200 cursor-pointer"
                    >
                      Collapse
                    </button>
                  </div>
                )}
              </div>

              {allScripts.length > 0 ? (
                <div className="space-y-2">
                  {allScripts.map(({ key, script }) => {
                    const isOpen = expandedScripts.has(key);
                    return (
                      <div
                        key={key}
                        className="overflow-hidden rounded-lg border border-slate-800/90 bg-slate-900/70"
                      >
                        <button
                          type="button"
                          onClick={() => toggleScript(key)}
                          className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors hover:bg-slate-800/60 cursor-pointer"
                          aria-expanded={isOpen}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {isOpen ? (
                              <ChevronDown className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
                            ) : (
                              <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                            )}
                            <span className="truncate font-mono text-xs font-medium text-slate-100">
                              {script.id}
                            </span>
                          </div>
                          <span
                            className={[
                              'shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px]',
                              script.scope === 'host'
                                ? 'border-purple-500/35 bg-purple-500/15 text-purple-300'
                                : 'border-cyan-500/35 bg-cyan-500/15 text-cyan-300',
                            ].join(' ')}
                          >
                            {script.scope === 'host'
                              ? 'HOST'
                              : `${script.portId}/${script.protocol ?? 'tcp'}`}
                          </span>
                        </button>

                        {isOpen && (
                          <div className="relative border-t border-slate-800/90 bg-slate-950/95 p-3">
                            <button
                              type="button"
                              onClick={() => handleCopy(key, script.output)}
                              className="absolute right-2.5 top-2.5 rounded border border-slate-800 bg-slate-900/90 p-1 text-slate-400 hover:border-slate-700 hover:text-cyan-300 cursor-pointer"
                              title="Copy script output"
                              aria-label="Copy script output"
                            >
                              {copiedKey === key ? (
                                <Check className="h-3 w-3 text-emerald-400" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                            </button>
                            <pre className="overflow-x-auto pr-7 font-mono text-[11px] leading-relaxed text-emerald-200/90 whitespace-pre-wrap break-words">
                              {script.output || '(no output)'}
                            </pre>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-slate-800 bg-slate-900/40 px-3.5 py-3 text-xs text-slate-500">
                  No NSE script output recorded for this host. Run Nmap with{' '}
                  <code className="font-mono text-slate-400">-sC</code> or{' '}
                  <code className="font-mono text-slate-400">--script</code> to collect script data.
                </div>
              )}
            </section>

            {/* Optional Traceroute Summary if present */}
            {host.trace.length > 0 && (
              <section aria-labelledby="section-trace">
                <div className="mb-2.5 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  <HardDrive className="h-3.5 w-3.5 text-cyan-400" />
                  <h3 id="section-trace">Traceroute Path</h3>
                </div>
                <div className="space-y-1.5 rounded-lg border border-slate-800/90 bg-slate-900/60 p-3">
                  {host.trace.map((hop) => (
                    <div
                      key={`${hop.ttl}-${hop.ipaddr}`}
                      className="flex items-center justify-between gap-2 font-mono text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-800 text-[10px] text-cyan-300">
                          {hop.ttl}
                        </span>
                        <span className="truncate text-slate-200">{hop.ipaddr}</span>
                        {hop.host && (
                          <span className="truncate text-[11px] text-slate-500">
                            ({hop.host})
                          </span>
                        )}
                      </div>
                      {hop.rtt !== undefined && (
                        <span className="shrink-0 text-[11px] text-emerald-300">
                          {hop.rtt.toFixed(2)} ms
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        </>
      )}
    </aside>
  );
}

function OverviewItem({
  label,
  value,
  mono = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <div className="rounded-lg border border-slate-800/90 bg-slate-900/70 px-3 py-2">
      <div className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
        {label}
      </div>
      <div
        className={[
          'mt-0.5 truncate text-xs text-slate-200',
          mono ? 'font-mono' : '',
        ].join(' ')}
        title={value}
      >
        {value}
      </div>
    </div>
  );
}
