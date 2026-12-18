import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { ShieldCheck, StickyNote } from 'lucide-react';
import type { HostNodeData } from '../../utils/graphLayout';
import { DeviceIcon, getDeviceMeta } from '../DeviceIcon';

function HostNodeComponent({ data }: NodeProps) {
  const {
    host,
    annotation,
    density,
    isSelected,
    isDimmed,
    isHighlighted,
    matchBadge,
    inGroup,
  } = data as HostNodeData;
  const meta = getDeviceMeta(host.deviceType);
  const topOs = host.osMatches[0];
  const customName = annotation?.customName?.trim() || undefined;
  const notes = annotation?.notes?.trim() || undefined;

  if (density === 'compact') {
    const tooltip = [
      customName,
      host.ip,
      host.hostname,
      topOs?.name ?? host.vendor ?? meta.label,
      `${host.openPortCount} open ports`,
      notes ? `Note: ${notes}` : undefined,
    ]
      .filter(Boolean)
      .join(' · ');

    return (
      <div
        title={tooltip}
        className={[
          'nmap-host-card nmap-host-compact group relative flex h-[46px] w-[206px] items-center justify-between gap-1.5 rounded-lg border bg-slate-900/95 px-2.5 backdrop-blur-md transition-[opacity,transform] duration-200 select-none cursor-grab active:cursor-grabbing',
          isSelected
            ? 'border-cyan-400 shadow-[0_0_0_2px_rgba(34,211,238,0.28),0_6px_16px_rgba(0,0,0,0.55)]'
            : isHighlighted
              ? 'border-emerald-400/80 shadow-[0_0_0_2px_rgba(52,211,153,0.22),0_4px_12px_rgba(0,0,0,0.45)]'
              : 'border-slate-700/80 hover:border-cyan-500/60 shadow-[0_4px_12px_rgba(0,0,0,0.35)]',
          isDimmed ? 'opacity-20 scale-[0.98]' : 'opacity-100',
        ].join(' ')}
      >
        <Handle
          type="target"
          position={Position.Top}
          className={
            inGroup
              ? '!h-1.5 !w-1.5 !opacity-0 !pointer-events-none'
              : '!h-2 !w-2 !border-2 !border-slate-900 !bg-cyan-400'
          }
        />

        <div className="flex items-center gap-2 min-w-0">
          <div
            data-device={host.deviceType}
            className={`nmap-device-icon flex h-6.5 w-6.5 shrink-0 items-center justify-center rounded-md border ${meta.accentBg} ${meta.accentBorder} ${meta.accentText}`}
          >
            <DeviceIcon deviceType={host.deviceType} className="h-3.5 w-3.5" />
          </div>
          <div className="min-w-0 leading-tight">
            {customName ? (
              <>
                <div className="flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                  <span className="nmap-primary-text truncate text-[11px] font-semibold text-slate-100">
                    {customName}
                  </span>
                </div>
                <div className="nmap-secondary-text truncate font-mono text-[10px] text-slate-400">
                  {host.ip}
                </div>
              </>
            ) : (
              <>
                <div className="flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                  <span className="nmap-primary-text truncate font-mono text-xs font-semibold text-slate-100">
                    {host.ip}
                  </span>
                </div>
                {host.hostname && (
                  <div className="nmap-secondary-text truncate text-[10px] text-slate-400">
                    {host.hostname}
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {notes && (
            <span
              className="nmap-note-badge flex h-5 w-5 items-center justify-center rounded border border-amber-500/35 bg-amber-500/15 text-amber-300"
              title={notes}
              aria-label="Has device notes"
            >
              <StickyNote className="h-3 w-3" />
            </span>
          )}
          <span
            className={[
              'whitespace-nowrap rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold',
              host.openPortCount > 0
                ? 'nmap-open-badge border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                : 'nmap-open-badge-empty border-slate-700 bg-slate-800/80 text-slate-400',
            ].join(' ')}
          >
            {host.openPortCount}p
          </span>
        </div>

        <Handle
          type="source"
          position={Position.Bottom}
          className={
            inGroup
              ? '!h-1.5 !w-1.5 !opacity-0 !pointer-events-none'
              : '!h-2 !w-2 !border-2 !border-slate-900 !bg-cyan-400'
          }
        />
      </div>
    );
  }

  const openPortsPreview = host.ports
    .filter((p) => p.state === 'open' || p.state === 'open|filtered')
    .slice(0, 4);

  return (
    <div
      className={[
        'nmap-host-card group relative w-[292px] rounded-xl border bg-slate-900/95 backdrop-blur-md transition-[opacity,transform] duration-200 select-none cursor-grab active:cursor-grabbing',
        isSelected
          ? 'border-cyan-400 shadow-[0_0_0_2px_rgba(34,211,238,0.28),0_12px_32px_rgba(0,0,0,0.65)]'
          : isHighlighted
            ? 'border-emerald-400/80 shadow-[0_0_0_2px_rgba(52,211,153,0.2),0_10px_24px_rgba(0,0,0,0.55)]'
            : 'border-slate-700/80 hover:border-cyan-500/60 shadow-[0_8px_24px_rgba(0,0,0,0.45)]',
        isDimmed ? 'opacity-25 scale-[0.98]' : 'opacity-100',
      ].join(' ')}
    >
      <Handle
        type="target"
        position={Position.Top}
        className={
          inGroup
            ? '!h-2 !w-2 !opacity-0 !pointer-events-none'
            : '!h-2.5 !w-2.5 !border-2 !border-slate-900 !bg-cyan-400'
        }
      />

      {/* Top accent strip */}
      <div className="flex items-start justify-between gap-2 px-3.5 pt-3 pb-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            data-device={host.deviceType}
            className={`nmap-device-icon flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${meta.accentBg} ${meta.accentBorder} ${meta.accentText}`}
          >
            <DeviceIcon deviceType={host.deviceType} className="h-4.5 w-4.5" />
          </div>
          <div className="min-w-0">
            {customName ? (
              <>
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]" />
                  <span
                    className="nmap-primary-text truncate text-[13px] font-semibold tracking-tight text-slate-100"
                    title={customName}
                  >
                    {customName}
                  </span>
                </div>
                <p
                  className="nmap-secondary-text truncate font-mono text-[11px] text-slate-400"
                  title={host.hostname ? `${host.ip} · ${host.hostname}` : host.ip}
                >
                  {host.ip}
                  {host.hostname ? ` · ${host.hostname}` : ''}
                </p>
              </>
            ) : (
              <>
                <div className="flex items-center gap-1.5">
                  <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]" />
                  <span className="nmap-primary-text truncate font-mono text-[13px] font-semibold tracking-tight text-slate-100">
                    {host.ip}
                  </span>
                </div>
                <p
                  className="nmap-secondary-text truncate text-xs text-slate-400"
                  title={host.hostname ?? meta.label}
                >
                  {host.hostname ?? meta.label}
                </p>
              </>
            )}
          </div>
        </div>

        {/* Right badges: optional note badge + open ports badge */}
        <div className="flex items-center gap-1 shrink-0">
          {notes && (
            <span
              className="nmap-note-badge flex h-5.5 w-5.5 items-center justify-center rounded-md border border-amber-500/35 bg-amber-500/15 text-amber-300"
              title={notes}
              aria-label="Has device notes"
            >
              <StickyNote className="h-3 w-3" />
            </span>
          )}
          <div
            className={[
              'whitespace-nowrap rounded-md border px-2 py-0.5 font-mono text-[10px] font-semibold',
              host.openPortCount > 0
                ? 'nmap-open-badge border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                : 'nmap-open-badge-empty border-slate-700 bg-slate-800/80 text-slate-400',
            ].join(' ')}
            title={`${host.openPortCount} open port${host.openPortCount === 1 ? '' : 's'}`}
          >
            {host.openPortCount} {host.openPortCount === 1 ? 'port' : 'ports'}
          </div>
        </div>
      </div>

      {/* OS / Vendor subtitle + quick port pills */}
      <div className="nmap-card-divider border-t border-slate-800/90 px-3.5 py-2.5 space-y-2">
        <div className="nmap-secondary-text flex items-center justify-between gap-2 text-[11px] text-slate-400">
          <span className="truncate" title={topOs?.name ?? host.vendor ?? 'No OS fingerprint'}>
            {topOs ? topOs.name : host.vendor ? host.vendor : 'OS fingerprint unavailable'}
          </span>
          {host.latencyMs !== undefined && (
            <span className="nmap-muted-text shrink-0 font-mono text-[10px] text-slate-500">
              {host.latencyMs}ms
            </span>
          )}
        </div>

        {openPortsPreview.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1">
            {openPortsPreview.map((p) => (
              <span
                key={`${p.protocol}-${p.portId}`}
                className="nmap-port-pill rounded border border-slate-700/80 bg-slate-950/80 px-1.5 py-0.5 font-mono text-[10px] text-slate-300"
              >
                {p.portId}
                {p.serviceName ? (
                  <span className="text-slate-500">/{p.serviceName}</span>
                ) : null}
              </span>
            ))}
            {host.openPortCount > openPortsPreview.length && (
              <span className="nmap-more-ports font-mono text-[10px] text-cyan-400/90 pl-0.5">
                +{host.openPortCount - openPortsPreview.length}
              </span>
            )}
          </div>
        ) : (
          <div className="nmap-muted-text flex items-center gap-1 text-[11px] text-slate-500">
            <ShieldCheck className="h-3.5 w-3.5 text-slate-600" />
            <span>No open ports detected</span>
          </div>
        )}
      </div>

      {matchBadge && !isDimmed && (
        <div className="absolute -top-2.5 right-3 rounded-full border border-emerald-400/50 bg-slate-950 px-2 py-0.5 text-[10px] font-medium text-emerald-300 shadow">
          {matchBadge}
        </div>
      )}

      <Handle
        type="source"
        position={Position.Bottom}
        className={
          inGroup
            ? '!h-2 !w-2 !opacity-0 !pointer-events-none'
            : '!h-2.5 !w-2.5 !border-2 !border-slate-900 !bg-cyan-400'
        }
      />
    </div>
  );
}

export const HostNode = memo(HostNodeComponent);
