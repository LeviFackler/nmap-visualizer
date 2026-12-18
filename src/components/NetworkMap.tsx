import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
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
  type OnNodeDrag,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import type { ParsedNmapScan } from '../utils/nmapParser';
import {
  classifyHostWithOverride,
  type CategoryMeta,
  type GroupingMode,
} from '../utils/hostClassifier';
import type { HostAnnotationsMap } from '../utils/annotations';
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
  annotations: HostAnnotationsMap;
  layoutMode: LayoutMode;
  groupingMode: GroupingMode;
  densityMode: DensityMode;
  collapsedGroupIds: ReadonlySet<string>;
  onToggleGroupCollapse: (groupId: string) => void;
  onRecategorizeHost: (hostIp: string, category: CategoryMeta) => void;
  searchQuery: string;
  selectedHostId: string | null;
  onSelectHost: (hostId: string | null) => void;
  exportHandleRef?: MutableRefObject<NetworkMapExportHandle | null>;
}

function NetworkMapInner({
  scan,
  annotations,
  layoutMode,
  groupingMode,
  densityMode,
  collapsedGroupIds,
  onToggleGroupCollapse,
  onRecategorizeHost,
  searchQuery,
  selectedHostId,
  onSelectHost,
  exportHandleRef,
}: NetworkMapProps) {
  const { fitView, getNodes, getNode } = useReactFlow();
  const containerRef = useRef<HTMLDivElement>(null);
  const [dropTargetGroupId, setDropTargetGroupId] = useState<string | null>(null);
  const dropTargetRef = useRef<string | null>(null);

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

  // Serialize ONLY categoryOverrides so typing customName/notes does NOT trigger full layout/fitView resets
  const categoryOverrideSignature = useMemo(() => {
    return Object.entries(annotations)
      .filter(([, a]) => Boolean(a.categoryOverride))
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([ip, a]) => `${ip}=${a.categoryOverride}`)
      .join('|');
  }, [annotations]);

  // Compute base graph layout whenever scan, layout/grouping/density, collapsed groups, or category overrides change
  const baseGraph = useMemo(
    () =>
      buildTopologyGraph(scan, {
        layoutMode,
        groupingMode,
        densityMode,
        collapsedGroupIds,
        annotations,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scan, layoutMode, groupingMode, densityMode, collapsedGroupIds, categoryOverrideSignature]
  );

  const [nodes, setNodes, onNodesChange] = useNodesState<TopologyNode>(baseGraph.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(baseGraph.edges);

  // Track which major view change requires fitView (scan, layoutMode, groupingMode, densityMode, collapsedGroupIds)
  const prevFitKeyRef = useRef<string>('');
  const fitKey = `${scan.metadata.startStr ?? ''}|${scan.hosts.length}|${layoutMode}|${groupingMode}|${densityMode}|${Array.from(collapsedGroupIds).sort().join(',')}`;

  useEffect(() => {
    const withLiveAnnotations = baseGraph.nodes.map((node) => {
      if (node.type === 'groupNode') {
        return {
          ...node,
          data: {
            ...node.data,
            isDropTarget: node.id === dropTargetRef.current,
            onToggleCollapse: onToggleGroupCollapse,
          },
        };
      }
      if (node.type === 'hostNode') {
        return {
          ...node,
          data: {
            ...node.data,
            annotation: annotations[node.data.host.ip],
          },
        };
      }
      return node;
    });

    setNodes(withLiveAnnotations);
    setEdges(baseGraph.edges);

    if (prevFitKeyRef.current !== fitKey) {
      prevFitKeyRef.current = fitKey;
      const timer = window.setTimeout(() => {
        fitView({ padding: 0.16, duration: 300 });
      }, 35);
      return () => window.clearTimeout(timer);
    }
  }, [baseGraph, fitKey, onToggleGroupCollapse, setNodes, setEdges, fitView]);

  // Apply live annotations (customName/notes), search filtering, selected host, and drop target glow in-place
  useEffect(() => {
    const hasQuery = searchQuery.trim().length > 0;
    const matchedNodeIds = new Set<string>();
    const groupMatchCounts = new Map<string, number>();

    if (hasQuery) {
      for (const host of scan.hosts) {
        const ann = annotations[host.ip];
        if (matchHostQuery(host, searchQuery, ann).matches) {
          matchedNodeIds.add(host.id);
          if (groupingMode !== 'flat') {
            const subnet = getSubnetLabel(host.ip);
            const cat = classifyHostWithOverride(host, groupingMode, ann).category;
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
          const ann = annotations[host.ip];
          const result = matchHostQuery(host, searchQuery, ann);
          return {
            ...node,
            data: {
              ...node.data,
              annotation: ann,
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
              isDropTarget: node.id === dropTargetGroupId,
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
  }, [
    scan.hosts,
    annotations,
    groupingMode,
    searchQuery,
    selectedHostId,
    dropTargetGroupId,
    onToggleGroupCollapse,
    setNodes,
    setEdges,
  ]);

  // Hit-test a dragged host node against all other Category Group Containers
  const findDropTargetGroup = useCallback(
    (draggedNode: TopologyNode): Node<GroupNodeData, 'groupNode'> | null => {
      if (draggedNode.type !== 'hostNode' || groupingMode === 'flat') {
        return null;
      }

      const parentNode = draggedNode.parentId ? getNode(draggedNode.parentId) : undefined;
      const absX = (parentNode?.position.x ?? 0) + draggedNode.position.x;
      const absY = (parentNode?.position.y ?? 0) + draggedNode.position.y;
      const nodeW = draggedNode.measured?.width ?? draggedNode.width ?? 206;
      const nodeH = draggedNode.measured?.height ?? draggedNode.height ?? 46;
      const centerX = absX + nodeW / 2;
      const centerY = absY + nodeH / 2;

      const allNodes = getNodes() as TopologyNode[];
      let bestOverlapGroup: Node<GroupNodeData, 'groupNode'> | null = null;
      let bestOverlapArea = 0;

      for (const candidate of allNodes) {
        if (candidate.type !== 'groupNode') continue;
        if (candidate.id === draggedNode.parentId) continue;

        const gx = candidate.position.x;
        const gy = candidate.position.y;
        const gw =
          candidate.measured?.width ??
          candidate.width ??
          (typeof candidate.style?.width === 'number' ? candidate.style.width : 284);
        const gh =
          candidate.measured?.height ??
          candidate.height ??
          (typeof candidate.style?.height === 'number' ? candidate.style.height : 72);

        // Priority 1: center of dragged card is inside the target container
        if (centerX >= gx && centerX <= gx + gw && centerY >= gy && centerY <= gy + gh) {
          return candidate;
        }

        // Priority 2: generous bounding-box overlap for quick drops onto compact/collapsed groups
        const overlapX = Math.max(0, Math.min(absX + nodeW, gx + gw) - Math.max(absX, gx));
        const overlapY = Math.max(0, Math.min(absY + nodeH, gy + gh) - Math.max(absY, gy));
        const area = overlapX * overlapY;
        if (area > bestOverlapArea) {
          bestOverlapArea = area;
          bestOverlapGroup = candidate;
        }
      }

      return bestOverlapArea > 0 ? bestOverlapGroup : null;
    },
    [groupingMode, getNode, getNodes]
  );

  const handleNodeDrag: OnNodeDrag<TopologyNode> = useCallback(
    (_event, node) => {
      if (node.type !== 'hostNode' || groupingMode === 'flat') return;
      const target = findDropTargetGroup(node);
      const nextTargetId = target?.id ?? null;
      if (dropTargetRef.current !== nextTargetId) {
        dropTargetRef.current = nextTargetId;
        setDropTargetGroupId(nextTargetId);
      }
    },
    [groupingMode, findDropTargetGroup]
  );

  const handleNodeDragStop: OnNodeDrag<TopologyNode> = useCallback(
    (_event, node) => {
      if (node.type !== 'hostNode' || groupingMode === 'flat') return;

      const target = findDropTargetGroup(node);
      dropTargetRef.current = null;
      setDropTargetGroupId(null);

      if (target) {
        onRecategorizeHost(node.data.host.ip, target.data.category);
        return;
      }

      // Snap host neatly back into its grid slot if dropped outside any other group container
      const originalNode = baseGraph.nodes.find((n) => n.id === node.id);
      if (originalNode) {
        setNodes((prev) =>
          prev.map((n) =>
            n.id === node.id ? { ...n, position: { ...originalNode.position } } : n
          )
        );
      }
    },
    [groupingMode, findDropTargetGroup, onRecategorizeHost, baseGraph.nodes, setNodes]
  );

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
        onNodeDrag={handleNodeDrag}
        onNodeDragStop={handleNodeDragStop}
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
            Click a host to edit notes · Drag hosts between groups to recategorize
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
