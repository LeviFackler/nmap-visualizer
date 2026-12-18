import dagre from 'dagre';
import { MarkerType, type Edge, type Node } from '@xyflow/react';
import { getIpv4Subnet24, type NmapHost, type ParsedNmapScan } from './nmapParser';

export type LayoutMode = 'hierarchical' | 'radial';

export interface HostNodeData extends Record<string, unknown> {
  host: NmapHost;
  isSelected: boolean;
  isDimmed: boolean;
  isHighlighted: boolean;
  matchBadge?: string;
}

export interface SubnetNodeData extends Record<string, unknown> {
  subnet: string;
  hostCount: number;
  openPortCount: number;
  isDimmed: boolean;
}

export interface HopNodeData extends Record<string, unknown> {
  ip: string;
  hostname?: string;
  rtt?: number;
  isDimmed: boolean;
}

export type TopologyNode =
  | Node<HostNodeData, 'hostNode'>
  | Node<SubnetNodeData, 'subnetNode'>
  | Node<HopNodeData, 'hopNode'>;

const NODE_DIMENSIONS: Record<string, { width: number; height: number }> = {
  hostNode: { width: 292, height: 138 },
  subnetNode: { width: 232, height: 84 },
  hopNode: { width: 204, height: 74 },
};

function getSubnetLabel(ip: string): string {
  const v4 = getIpv4Subnet24(ip);
  if (v4) return v4;
  if (ip.includes(':')) {
    const segs = ip.split(':').filter(Boolean);
    return segs.length >= 4 ? `${segs.slice(0, 4).join(':')}::/64` : 'IPv6 Subnet';
  }
  return 'Local Network';
}

export function buildTopologyGraph(
  scan: ParsedNmapScan,
  layoutMode: LayoutMode
): { nodes: TopologyNode[]; edges: Edge[] } {
  const nodes: TopologyNode[] = [];
  const edges: Edge[] = [];

  if (scan.hosts.length === 0) {
    return { nodes, edges };
  }

  const ipToNodeId = new Map<string, string>();
  for (const host of scan.hosts) {
    ipToNodeId.set(host.ip, host.id);
    if (host.ipv4) ipToNodeId.set(host.ipv4, host.id);
    if (host.ipv6) ipToNodeId.set(host.ipv6, host.id);

    nodes.push({
      id: host.id,
      type: 'hostNode',
      position: { x: 0, y: 0 },
      data: {
        host,
        isSelected: false,
        isDimmed: false,
        isHighlighted: false,
      },
    });
  }

  const edgeKeys = new Set<string>();
  const hopNodeIds = new Set<string>();
  const tracedHostIds = new Set<string>();

  const addEdgeUnique = (
    source: string,
    target: string,
    options: { isTrace: boolean; label?: string }
  ) => {
    if (source === target) return;
    const key = `${source}->${target}`;
    if (edgeKeys.has(key)) return;
    edgeKeys.add(key);

    edges.push({
      id: `edge-${source}-${target}`,
      source,
      target,
      type: 'smoothstep',
      animated: options.isTrace,
      label: options.label,
      labelBgPadding: [6, 3],
      labelBgBorderRadius: 4,
      style: options.isTrace
        ? { stroke: '#22d3ee', strokeWidth: 2 }
        : { stroke: '#475569', strokeWidth: 1.75 },
      markerEnd: {
        type: MarkerType.ArrowClosed,
        color: options.isTrace ? '#22d3ee' : '#64748b',
        width: 16,
        height: 16,
      },
      data: { isTrace: options.isTrace },
    });
  };

  // 1. Build edges from <trace> (traceroute) data where multi-hop paths exist
  for (const host of scan.hosts) {
    if (host.trace.length === 0) continue;

    // Build deduplicated hop sequence ending at the host
    const chain: Array<{ ip: string; host?: string; rtt?: number }> = [];
    for (const hop of host.trace) {
      if (chain.length === 0 || chain[chain.length - 1].ip !== hop.ipaddr) {
        chain.push({ ip: hop.ipaddr, host: hop.host, rtt: hop.rtt });
      }
    }
    if (chain.length > 0 && chain[chain.length - 1].ip !== host.ip) {
      chain.push({ ip: host.ip, host: host.hostname, rtt: host.latencyMs });
    }

    if (chain.length < 2) continue;

    tracedHostIds.add(host.id);

    for (let i = 0; i < chain.length - 1; i++) {
      const prev = chain[i];
      const curr = chain[i + 1];

      const ensureNodeForHop = (entry: { ip: string; host?: string; rtt?: number }): string => {
        const existing = ipToNodeId.get(entry.ip);
        if (existing) return existing;

        const hopId = `hop-${entry.ip}`;
        if (!hopNodeIds.has(hopId)) {
          hopNodeIds.add(hopId);
          ipToNodeId.set(entry.ip, hopId);
          nodes.push({
            id: hopId,
            type: 'hopNode',
            position: { x: 0, y: 0 },
            data: {
              ip: entry.ip,
              hostname: entry.host,
              rtt: entry.rtt,
              isDimmed: false,
            },
          });
        }
        return hopId;
      };

      const sourceId = ensureNodeForHop(prev);
      const targetId = ensureNodeForHop(curr);
      const rttLabel = curr.rtt !== undefined ? `${curr.rtt.toFixed(1)} ms` : undefined;

      addEdgeUnique(sourceId, targetId, { isTrace: true, label: rttLabel });
    }
  }

  // 2. For any hosts not connected via multi-hop <trace>, group into virtual /24 subnet hubs
  const subnetGroups = new Map<string, NmapHost[]>();
  for (const host of scan.hosts) {
    if (tracedHostIds.has(host.id)) continue;
    const subnet = getSubnetLabel(host.ip);
    const list = subnetGroups.get(subnet) ?? [];
    list.push(host);
    subnetGroups.set(subnet, list);
  }

  for (const [subnet, hostsInSubnet] of subnetGroups.entries()) {
    const subnetId = `subnet-${subnet}`;
    const openPortCount = hostsInSubnet.reduce((sum, h) => sum + h.openPortCount, 0);

    nodes.push({
      id: subnetId,
      type: 'subnetNode',
      position: { x: 0, y: 0 },
      data: {
        subnet,
        hostCount: hostsInSubnet.length,
        openPortCount,
        isDimmed: false,
      },
    });

    for (const host of hostsInSubnet) {
      addEdgeUnique(subnetId, host.id, { isTrace: false });
    }
  }

  return applyLayout(nodes, edges, layoutMode);
}

export function applyLayout(
  nodes: TopologyNode[],
  edges: Edge[],
  layoutMode: LayoutMode
): { nodes: TopologyNode[]; edges: Edge[] } {
  if (nodes.length === 0) return { nodes, edges };

  if (layoutMode === 'radial') {
    return applyRadialLayout(nodes, edges);
  }
  return applyHierarchicalLayout(nodes, edges);
}

function applyHierarchicalLayout(
  nodes: TopologyNode[],
  edges: Edge[]
): { nodes: TopologyNode[]; edges: Edge[] } {
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({
    rankdir: 'TB',
    nodesep: 56,
    ranksep: 112,
    marginx: 40,
    marginy: 40,
  });

  for (const node of nodes) {
    const dims = NODE_DIMENSIONS[node.type ?? 'hostNode'] ?? NODE_DIMENSIONS.hostNode;
    g.setNode(node.id, { width: dims.width, height: dims.height });
  }

  for (const edge of edges) {
    g.setEdge(edge.source, edge.target);
  }

  dagre.layout(g);

  const layoutedNodes = nodes.map((node) => {
    const pos = g.node(node.id);
    const dims = NODE_DIMENSIONS[node.type ?? 'hostNode'] ?? NODE_DIMENSIONS.hostNode;
    return {
      ...node,
      position: {
        x: Math.round(pos.x - dims.width / 2),
        y: Math.round(pos.y - dims.height / 2),
      },
    };
  });

  return { nodes: layoutedNodes, edges };
}

function applyRadialLayout(
  nodes: TopologyNode[],
  edges: Edge[]
): { nodes: TopologyNode[]; edges: Edge[] } {
  const adjacency = new Map<string, string[]>();
  const undirected = new Map<string, string[]>();
  const inDegree = new Map<string, number>();

  for (const n of nodes) {
    adjacency.set(n.id, []);
    undirected.set(n.id, []);
    inDegree.set(n.id, 0);
  }

  for (const e of edges) {
    adjacency.get(e.source)?.push(e.target);
    undirected.get(e.source)?.push(e.target);
    undirected.get(e.target)?.push(e.source);
    inDegree.set(e.target, (inDegree.get(e.target) ?? 0) + 1);
  }

  // Partition into connected components so multi-subnet graphs never overlap
  const visitedComp = new Set<string>();
  const components: TopologyNode[][] = [];
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  for (const n of nodes) {
    if (visitedComp.has(n.id)) continue;
    const comp: TopologyNode[] = [];
    const queue = [n.id];
    visitedComp.add(n.id);
    while (queue.length > 0) {
      const curr = queue.shift()!;
      const currNode = nodeMap.get(curr);
      if (currNode) comp.push(currNode);
      for (const nxt of undirected.get(curr) ?? []) {
        if (!visitedComp.has(nxt)) {
          visitedComp.add(nxt);
          queue.push(nxt);
        }
      }
    }
    components.push(comp);
  }

  const positions = new Map<string, { x: number; y: number }>();
  let offsetX = 0;

  for (const comp of components) {
    // Pick best root: subnetNode > hopNode with inDegree 0 > router host > highest degree
    const sortedRoots = [...comp].sort((a, b) => {
      const score = (node: TopologyNode) => {
        const degIn = inDegree.get(node.id) ?? 0;
        let s = degIn === 0 ? 100 : 0;
        if (node.type === 'subnetNode') s += 50;
        if (node.type === 'hopNode') s += 35;
        if (node.type === 'hostNode' && node.data.host.deviceType === 'router') s += 25;
        s += (adjacency.get(node.id)?.length ?? 0) * 5;
        return s;
      };
      return score(b) - score(a);
    });

    const root = sortedRoots[0];
    const depths = new Map<string, number>();
    const parentOf = new Map<string, string>();
    const rings = new Map<number, TopologyNode[]>();

    const bfsQueue = [root.id];
    depths.set(root.id, 0);

    while (bfsQueue.length > 0) {
      const currId = bfsQueue.shift()!;
      const currDepth = depths.get(currId)!;
      const currNode = nodeMap.get(currId)!;

      const ringList = rings.get(currDepth) ?? [];
      ringList.push(currNode);
      rings.set(currDepth, ringList);

      const neighbors = [
        ...(adjacency.get(currId) ?? []),
        ...(undirected.get(currId) ?? []),
      ];
      for (const nxt of neighbors) {
        if (!depths.has(nxt)) {
          depths.set(nxt, currDepth + 1);
          parentOf.set(nxt, currId);
          bfsQueue.push(nxt);
        }
      }
    }

    const angleOf = new Map<string, number>();
    const compPositions = new Map<string, { x: number; y: number }>();
    let maxRadius = 0;

    // Center root at (0, 0)
    compPositions.set(root.id, { x: 0, y: 0 });
    angleOf.set(root.id, -Math.PI / 2);

    const maxDepth = Math.max(...Array.from(rings.keys()));
    for (let d = 1; d <= maxDepth; d++) {
      const ring = rings.get(d) ?? [];
      if (ring.length === 0) continue;

      // Sort ring nodes by their parent's angle to minimize edge crossings
      ring.sort((a, b) => {
        const pa = parentOf.get(a.id);
        const pb = parentOf.get(b.id);
        return (pa ? angleOf.get(pa) ?? 0 : 0) - (pb ? angleOf.get(pb) ?? 0 : 0);
      });

      const baseRadius = d * 320;
      const circumferenceRadius = (ring.length * 310) / (2 * Math.PI);
      const radius = Math.max(baseRadius, circumferenceRadius);
      maxRadius = Math.max(maxRadius, radius);

      const startAngle = -Math.PI / 2;
      const step = (2 * Math.PI) / ring.length;

      ring.forEach((node, idx) => {
        const angle = startAngle + idx * step;
        angleOf.set(node.id, angle);
        const dims = NODE_DIMENSIONS[node.type ?? 'hostNode'] ?? NODE_DIMENSIONS.hostNode;
        compPositions.set(node.id, {
          x: Math.round(Math.cos(angle) * radius - dims.width / 2),
          y: Math.round(Math.sin(angle) * radius - dims.height / 2),
        });
      });
    }

    // Center root node itself by its own dimensions
    const rootDims = NODE_DIMENSIONS[root.type ?? 'hostNode'] ?? NODE_DIMENSIONS.hostNode;
    compPositions.set(root.id, {
      x: Math.round(-rootDims.width / 2),
      y: Math.round(-rootDims.height / 2),
    });

    const shiftX = offsetX + maxRadius;
    for (const [id, pt] of compPositions.entries()) {
      positions.set(id, { x: pt.x + shiftX, y: pt.y });
    }
    offsetX += maxRadius * 2 + 420;
  }

  const layoutedNodes = nodes.map((node) => ({
    ...node,
    position: positions.get(node.id) ?? { x: 0, y: 0 },
  }));

  return { nodes: layoutedNodes, edges };
}
