import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { Waypoints } from 'lucide-react';
import type { HopNodeData } from '../../utils/graphLayout';

function HopNodeComponent({ data }: NodeProps) {
  const { ip, hostname, rtt, isDimmed } = data as HopNodeData;

  return (
    <div
      className={[
        'nmap-hop-card w-[204px] rounded-xl border border-dashed border-slate-600/90 bg-slate-900/85 px-3 py-2.5 backdrop-blur-md transition-opacity duration-200 select-none',
        isDimmed ? 'opacity-30' : 'opacity-100',
      ].join(' ')}
    >
      <Handle
        type="target"
        position={Position.Top}
        className="!h-2 !w-2 !border-2 !border-slate-900 !bg-cyan-400"
      />

      <div className="flex items-center gap-2.5">
        <div className="nmap-hop-icon flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-slate-800/80 text-cyan-300">
          <Waypoints className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-1">
            <span className="nmap-secondary-text text-[10px] font-medium uppercase tracking-wider text-slate-400">
              Trace Hop
            </span>
            {rtt !== undefined && (
              <span className="nmap-rtt-text font-mono text-[10px] text-cyan-400">
                {rtt.toFixed(1)}ms
              </span>
            )}
          </div>
          <div className="nmap-primary-text truncate font-mono text-xs font-semibold text-slate-100">
            {ip}
          </div>
          {hostname && (
            <div className="nmap-secondary-text truncate text-[11px] text-slate-400" title={hostname}>
              {hostname}
            </div>
          )}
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

export const HopNode = memo(HopNodeComponent);
