import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Edge,
  type Node,
  type NodeMouseHandler,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import type { ParsedNmapScan } from '../utils/nmapParser';
import { classifyHost, type GroupingMode } from '../utils/hostClassifier';
import {
  buildTopologyGraph,
  getSubnetLabel,
  type DensityMode,
  type GroupNodeData,
  type HostNodeData,
  type LayoutMode,
  type TopologyNode,
} from '../utils/graphLayout';
import { matchHostQuery } from '../utils/searchFilter';
import { getDeviceMeta } from './DeviceIcon';
import { HostNode } from './nodes/HostNode';
import { SubnetNode } from './nodes/SubnetNode';
import { HopNode } from './nodes/HopNode';
import { GroupNode } from './nodes/GroupNode';

const nodeTypes = {
  hostNode: HostNode,
  subnetNode: SubnetNode,
  hopNode: HopNode,
  groupNode: GroupNode,
};

export interface NetworkMapExportHandle {
  getContainer: () => HTMLDivElement | null;
  getNodes: () => Node[];
}

interface NetworkMapProps {
  scan: ParsedNmapScan;
  layoutMode: LayoutMode;
  groupingMode: GroupingMode;
  densityMode: DensityMode;
  collapsedGroupIds: ReadonlySet<string>;
  onToggleGroupCollapse: (groupId: string) => void;
  searchQuery: string;
  selectedHostId: string | null;
  onSelectHost: (hostId: string | null) => void;
  exportHandleRef?: MutableRefObject<NetworkMapExportHandle | null>;
}

function NetworkMapInner({
  scan,
  layoutMode,
  groupingMode,
  densityMode,
  collapsedGroupIds,
  onToggleGroupCollapse,
  searchQuery,
  selectedHostId,
  onSelectHost,
  exportHandleRef,
}: NetworkMapProps) {
  const { fitView, getNodes } = useReactFlow();
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!exportHandleRef) return;
    exportHandleRef.current = {
      getContainer: () => containerRef.current,
      getNodes: () => getNodes(),
    };
    return () => {
      exportHandleRef.current = null;
    };
  }, [exportHandleRef, getNodes]);

  // Compute base graph layout whenever scan, layoutMode, groupingMode, densityMode, or collapsed state changes
  const baseGraph = useMemo(
    () =>
      buildTopologyGraph(scan, {
        layoutMode,
        groupingMode,
        densityMode,
        collapsedGroupIds,
      }),
    [scan, layoutMode, groupingMode, densityMode, collapsedGroupIds]
  );

  const [nodes, setNodes, onNodesChange] = useNodesState<TopologyNode>(baseGraph.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(baseGraph.edges);

  // Attach collapse handlers cleanly when baseGraph rebuilds, then fit view
  useEffect(() => {
    const withCallbacks = baseGraph.nodes.map((node) => {
      if (node.type === 'groupNode') {
        return {
          ...node,
          data: {
            ...node.data,
            onToggleCollapse: onToggleGroupCollapse,
          },
        };
      }
      return node;
    });

    setNodes(withCallbacks);
    setEdges(baseGraph.edges);
    const timer = window.setTimeout(() => {
      fitView({ padding: 0.16, duration: 300 });
    }, 35);
    return () => window.clearTimeout(timer);
  }, [baseGraph, onToggleGroupCollapse, setNodes, setEdges, fitView]);

  // Apply search filtering / highlighting and selected state without resetting dragged positions
  useEffect(() => {
    const hasQuery = searchQuery.trim().length > 0;
    const matchedNodeIds = new Set<string>();
    const groupMatchCounts = new Map<string, number>();

    if (hasQuery) {
      for (const host of scan.hosts) {
        if (matchHostQuery(host, searchQuery).matches) {
          matchedNodeIds.add(host.id);
          if (groupingMode !== 'flat') {
            const subnet = getSubnetLabel(host.ip);
            const cat = classifyHost(host, groupingMode);
            const gid = `group-${subnet}-${cat.key}`;
            groupMatchCounts.set(gid, (groupMatchCounts.get(gid) ?? 0) + 1);
            matchedNodeIds.add(gid);
          }
        }
      }
    }

    setNodes((prevNodes) =>
      prevNodes.map((node) => {
        if (node.type === 'hostNode') {
          const host = node.data.host;
          const result = matchHostQuery(host, searchQuery);
          return {
            ...node,
            data: {
              ...node.data,
              isSelected: host.id === selectedHostId,
              isDimmed: hasQuery && !result.matches,
              isHighlighted: hasQuery && result.matches,
              matchBadge: hasQuery && result.matches ? result.reasons[0] : undefined,
            },
          };
        }

        if (node.type === 'groupNode') {
          const matchCount = groupMatchCounts.get(node.data.groupId) ?? 0;
          return {
            ...node,
            data: {
              ...node.data,
              isDimmed: hasQuery && matchCount === 0,
              matchingCount: hasQuery ? matchCount : undefined,
              onToggleCollapse: onToggleGroupCollapse,
            },
          };
        }

        if (node.type === 'subnetNode') {
          return {
            ...node,
            data: {
              ...node.data,
              isDimmed: hasQuery,
            },
          };
        }

        return {
          ...node,
          data: {
            ...node.data,
            isDimmed: hasQuery,
          },
        };
      })
    );

    setEdges((prevEdges) =>
      prevEdges.map((edge) => {
        const isTrace = Boolean((edge.data as { isTrace?: boolean } | undefined)?.isTrace);
        if (!hasQuery) {
          return {
            ...edge,
            style: isTrace
              ? { stroke: '#22d3ee', strokeWidth: 2, opacity: 0.9 }
              : { stroke: '#475569', strokeWidth: 1.75, opacity: 0.85 },
          };
        }

        const touchesMatch =
          matchedNodeIds.has(edge.source) || matchedNodeIds.has(edge.target);
        return {
          ...edge,
          style: isTrace
            ? {
                stroke: '#22d3ee',
                strokeWidth: touchesMatch ? 2.2 : 1.5,
                opacity: touchesMatch ? 0.95 : 0.18,
              }
            : {
                stroke: touchesMatch ? '#34d399' : '#475569',
                strokeWidth: touchesMatch ? 2 : 1.5,
                opacity: touchesMatch ? 0.8 : 0.15,
              },
        };
      })
    );
  }, [scan.hosts, groupingMode, searchQuery, selectedHostId, onToggleGroupCollapse, setNodes, setEdges]);

  const handleNodeClick: NodeMouseHandler<TopologyNode> = (_event, node) => {
    if (node.type === 'hostNode') {
      onSelectHost(node.data.host.id);
    }
  };

  return (
    <div ref={containerRef} className="relative h-full w-full bg-slate-950">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeClick={handleNodeClick}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.16 }}
        minZoom={0.12}
        maxZoom={2}
        proOptions={{ hideAttribution: true }}
        className="bg-slate-950"
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={22}
          size={1.2}
          color="#1e293b"
        />

        <Controls
          position="bottom-left"
          showInteractive={false}
          className="!mb-14 !ml-4"
        />

        <MiniMap
          position="bottom-right"
          pannable
          zoomable
          style={{ width: 152, height: 100 }}
          className={[
            '!mb-14 !mr-4 hidden sm:block transition-opacity duration-200',
            selectedHostId ? 'opacity-0 pointer-events-none' : 'opacity-100',
          ].join(' ')}
          maskColor="rgba(2, 6, 23, 0.72)"
          nodeColor={(node) => {
            if (node.type === 'subnetNode') return '#22d3ee';
            if (node.type === 'hopNode') return '#64748b';
            if (node.type === 'groupNode') {
              const groupData = node.data as GroupNodeData;
              if (groupData.isDimmed) return '#0f172a';
              return groupData.collapsed ? groupData.category.minimapColor : '#1e293b';
            }
            if (node.type === 'hostNode') {
              const hostData = node.data as HostNodeData;
              if (hostData.isDimmed) return '#1e293b';
              return getDeviceMeta(hostData.host.deviceType).minimapColor;
            }
            return '#94a3b8';
          }}
        />
      </ReactFlow>

      {/* Bottom status / legend bar */}
      <div className="pointer-events-none absolute bottom-3 left-4 right-4 z-10 flex flex-wrap items-center justify-between gap-2">
        <div className="pointer-events-auto flex items-center gap-3 rounded-lg border border-slate-800/90 bg-slate-900/90 px-3 py-1.5 text-[11px] text-slate-400 backdrop-blur-md">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 rounded bg-slate-500" />
            Subnet Link
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-0.5 w-4 rounded bg-cyan-400" />
            Traceroute Hop
          </span>
          <span className="hidden md:inline text-slate-600">|</span>
          <span className="hidden md:inline text-slate-400">
            Click any host to inspect details · Collapse groups from headers
          </span>
        </div>

        {scan.metadata.args && (
          <div
            className="pointer-events-auto hidden xl:block max-w-md truncate rounded-lg border border-slate-800/90 bg-slate-900/90 px-3 py-1.5 font-mono text-[11px] text-slate-400 backdrop-blur-md"
            title={scan.metadata.args}
          >
            $ {scan.metadata.args}
          </div>
        )}
      </div>
    </div>
  );
}

export function NetworkMap(props: NetworkMapProps) {
  return (
    <ReactFlowProvider>
      <NetworkMapInner {...props} />
    </ReactFlowProvider>
  );
}
