import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { Network } from 'lucide-react';
import type { SubnetNodeData } from '../../utils/graphLayout';

function SubnetNodeComponent({ data }: NodeProps) {
  const { subnet, hostCount, openPortCount, isDimmed } = data as SubnetNodeData;

  return (
    <div
      className={[
        'nmap-subnet-card w-[232px] rounded-xl border border-cyan-500/40 bg-slate-900/90 px-3.5 py-2.5 shadow-[0_0_24px_rgba(34,211,238,0.1)] backdrop-blur-md transition-opacity duration-200 select-none',
        isDimmed ? 'opacity-35' : 'opacity-100',
      ].join(' ')}
    >
      <Handle
        type="target"
        position={Position.Top}
        className="!h-2 !w-2 !border-2 !border-slate-900 !bg-cyan-400"
      />

      <div className="flex items-center gap-2.5">
        <div className="nmap-subnet-icon flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-cyan-500/40 bg-cyan-500/15 text-cyan-300">
          <Network className="h-4.5 w-4.5" />
        </div>
        <div className="min-w-0">
          <div className="nmap-subnet-kicker text-[10px] font-semibold uppercase tracking-wider text-cyan-400/90">
            Virtual Subnet Hub
          </div>
          <div className="nmap-primary-text truncate font-mono text-sm font-semibold text-slate-100">
            {subnet}
          </div>
        </div>
      </div>

      <div className="nmap-card-divider nmap-secondary-text mt-2 flex items-center justify-between border-t border-slate-800/90 pt-1.5 text-[11px] text-slate-400">
        <span>
          <strong className="nmap-primary-text font-mono text-slate-200">{hostCount}</strong>{' '}
          {hostCount === 1 ? 'host' : 'hosts'}
        </span>
        <span>
          <strong className="nmap-stat-emerald font-mono text-emerald-300">
            {openPortCount}
          </strong>{' '}
          open ports
        </span>
      </div>

      <Handle
        type="source"
        position={Position.Bottom}
        className="!h-2.5 !w-2.5 !border-2 !border-slate-900 !bg-cyan-400"
      />
    </div>
  );
}

export const SubnetNode = memo(SubnetNodeComponent);
