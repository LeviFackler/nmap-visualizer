import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import {
  ChevronDown,
  ChevronRight,
  Cpu,
  HelpCircle,
  Layers,
  Monitor,
  Printer,
  Router,
  Server,
} from 'lucide-react';
import type { GroupNodeData } from '../../utils/graphLayout';
import type { HostCategoryKey } from '../../utils/hostClassifier';

function CategoryIcon({
  categoryKey,
  className = 'h-4 w-4',
}: {
  categoryKey: HostCategoryKey;
  className?: string;
}) {
  switch (categoryKey) {
    case 'infrastructure':
    case 'network_os':
      return <Router className={className} />;
    case 'servers':
    case 'linux_unix':
      return <Server className={className} />;
    case 'workstations':
    case 'windows':
    case 'macos':
      return <Monitor className={className} />;
    case 'printers_iot':
      return <Printer className={className} />;
    case 'other':
    case 'unknown':
      return <HelpCircle className={className} />;
    default:
      return <Cpu className={className} />;
  }
}

function GroupNodeComponent({ data }: NodeProps) {
  const {
    groupId,
    category,
    hostCount,
    openPortCount,
    collapsed,
    isDimmed,
    isDropTarget,
    matchingCount,
    onToggleCollapse,
  } = data as GroupNodeData;

  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    onToggleCollapse?.(groupId);
  };

  const dropGlowClasses = isDropTarget
    ? '!border-cyan-400 ring-2 ring-cyan-400/60 !bg-cyan-500/15 shadow-[0_0_36px_rgba(34,211,238,0.42)]'
    : '';

  if (collapsed) {
    return (
      <div
        data-category={category.key}
        data-drop-target={isDropTarget ? 'true' : 'false'}
        className={[
          'nmap-group-card nmap-group-collapsed flex h-full w-full flex-col justify-between rounded-xl border bg-slate-900/92 px-3.5 py-2.5 shadow-[0_8px_24px_rgba(0,0,0,0.45)] backdrop-blur-md transition-all duration-150 select-none',
          category.containerBorder,
          dropGlowClasses,
          isDimmed && !isDropTarget ? 'opacity-30' : 'opacity-100',
        ].join(' ')}
      >
        <Handle
          type="target"
          position={Position.Top}
          className="!h-2.5 !w-2.5 !border-2 !border-slate-900 !bg-cyan-400"
        />

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div
              data-category={category.key}
              className={`nmap-group-icon flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${category.headerBg} ${category.headerBorder} ${category.headerText}`}
            >
              <CategoryIcon categoryKey={category.key} className="h-3.5 w-3.5" />
            </div>
            <div className="min-w-0">
              <div className="nmap-primary-text truncate text-xs font-semibold text-slate-100">
                {category.label}{' '}
                <span className={`font-mono ${category.badgeText}`}>({hostCount})</span>
              </div>
              <div className="nmap-secondary-text flex items-center gap-2 text-[10px] text-slate-400">
                {isDropTarget ? (
                  <span className="font-semibold text-cyan-300">Drop to move here</span>
                ) : (
                  <>
                    <span>
                      <strong className="font-mono text-emerald-300 nmap-stat-emerald">
                        {openPortCount}
                      </strong>{' '}
                      open ports
                    </span>
                    <span>·</span>
                    <span>Collapsed</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleToggle}
            className="nmap-group-toggle nodrag nopan flex h-7 shrink-0 items-center gap-1 rounded-md border border-slate-700/80 bg-slate-800/80 px-2 text-[10px] font-medium text-slate-200 transition-colors hover:border-cyan-500/60 hover:text-cyan-200 cursor-pointer"
            title={`Expand ${category.label}`}
            aria-label={`Expand ${category.label}`}
          >
            <ChevronRight className="h-3.5 w-3.5" />
            <span>Expand</span>
          </button>
        </div>

        <Handle
          type="source"
          position={Position.Bottom}
          className="!h-2 !w-2 !border-2 !border-slate-900 !bg-cyan-400"
        />
      </div>
    );
  }

  return (
    <div
      data-category={category.key}
      data-drop-target={isDropTarget ? 'true' : 'false'}
      className={[
        'nmap-group-card h-full w-full rounded-2xl border bg-slate-900/45 shadow-[0_12px_36px_rgba(0,0,0,0.35)] transition-all duration-150',
        category.containerBorder,
        dropGlowClasses,
        isDimmed && !isDropTarget ? 'opacity-35' : 'opacity-100',
      ].join(' ')}
    >
      <Handle
        type="target"
        position={Position.Top}
        className="!h-2.5 !w-2.5 !border-2 !border-slate-900 !bg-cyan-400"
      />

      {/* Group Header Bar */}
      <div
        data-category={category.key}
        className={[
          'nmap-group-header flex h-[40px] items-center justify-between gap-2 rounded-t-2xl border-b px-3.5',
          isDropTarget
            ? 'bg-cyan-500/25 border-cyan-400/70'
            : `${category.headerBg} ${category.headerBorder}`,
        ].join(' ')}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className={`shrink-0 ${isDropTarget ? 'text-cyan-200' : category.headerText}`}>
            <CategoryIcon categoryKey={category.key} className="h-4 w-4" />
          </span>
          <span className="nmap-primary-text truncate text-xs font-semibold tracking-tight text-slate-100">
            {category.label}
          </span>
          <span
            data-category={category.key}
            className={`nmap-group-count shrink-0 rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold ${category.badgeBg} ${category.badgeText}`}
          >
            {matchingCount !== undefined ? `${matchingCount}/${hostCount}` : hostCount}
          </span>
          {isDropTarget && (
            <span className="shrink-0 rounded-full border border-cyan-400/70 bg-cyan-500/25 px-2 py-0.5 text-[10px] font-semibold text-cyan-100">
              Drop here
            </span>
          )}
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <span className="nmap-secondary-text hidden sm:inline-flex items-center gap-1 font-mono text-[10px] text-slate-400">
            <Layers className="h-3 w-3 opacity-70" />
            {openPortCount} open
          </span>
          <button
            type="button"
            onClick={handleToggle}
            className="nmap-group-toggle nodrag nopan flex h-6 w-6 items-center justify-center rounded-md border border-slate-700/70 bg-slate-900/70 text-slate-300 transition-colors hover:border-cyan-500/60 hover:text-cyan-200 cursor-pointer"
            title={`Collapse ${category.label}`}
            aria-label={`Collapse ${category.label}`}
          >
            <ChevronDown className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <Handle
        type="source"
        position={Position.Bottom}
        className="!h-2 !w-2 !border-2 !border-slate-900 !bg-cyan-400"
      />
    </div>
  );
}

export const GroupNode = memo(GroupNodeComponent);
