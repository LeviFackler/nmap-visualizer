import dagre from 'dagre';
import { MarkerType, type Edge, type Node } from '@xyflow/react';
import { getIpv4Subnet24, type NmapHost, type ParsedNmapScan } from './nmapParser';
import {
  classifyHostWithOverride,
  type CategoryMeta,
  type GroupingMode,
} from './hostClassifier';
import type { HostAnnotation, HostAnnotationsMap } from './annotations';

export type LayoutMode = 'hierarchical' | 'radial';
export type DensityMode = 'detailed' | 'compact';

export interface HostNodeData extends Record<string, unknown> {
  host: NmapHost;
  annotation?: HostAnnotation;
  density: DensityMode;
  inGroup?: boolean;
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

export interface GroupNodeData extends Record<string, unknown> {
  groupId: string;
  subnet: string;
  category: CategoryMeta;
  hostCount: number;
  openPortCount: number;
  collapsed: boolean;
  isDimmed: boolean;
  isDropTarget?: boolean;
  matchingCount?: number;
  onToggleCollapse?: (groupId: string) => void;
}

export type TopologyNode =
  | Node<HostNodeData, 'hostNode'>
  | Node<SubnetNodeData, 'subnetNode'>
  | Node<HopNodeData, 'hopNode'>
  | Node<GroupNodeData, 'groupNode'>;

export interface TopologyLayoutOptions {
  layoutMode: LayoutMode;
  groupingMode: GroupingMode;
  densityMode: DensityMode;
  collapsedGroupIds?: ReadonlySet<string>;
  annotations?: HostAnnotationsMap;
}

const CARD_DIMS: Record<DensityMode, { width: number; height: number; gapX: number; gapY: number }> = {
  detailed: { width: 292, height: 138, gapX: 14, gapY: 12 },
  compact: { width: 206, height: 46, gapX: 10, gapY: 8 },
};

const SUBNET_DIMS = { width: 232, height: 84 };
const HOP_DIMS = { width: 204, height: 74 };
const COLLAPSED_GROUP_DIMS = { width: 284, height: 72 };
const GROUP_PAD_X = 14;
const GROUP_HEADER_H = 50;
const GROUP_PAD_BOTTOM = 14;

export function getSubnetLabel(ip: string): string {
  const v4 = getIpv4Subnet24(ip);
  if (v4) return v4;
  if (ip.includes(':')) {
    const segs = ip.split(':').filter(Boolean);
    return segs.length >= 4 ? `${segs.slice(0, 4).join(':')}::/64` : 'IPv6 Subnet';
  }
  return 'Local Network';
}

function compareIpStrings(a: string, b: string): number {
  const partsA = a.split('.').map(Number);
  const partsB = b.split('.').map(Number);
  if (
    partsA.length === 4 &&
    partsB.length === 4 &&
    partsA.every((n) => Number.isInteger(n)) &&
    partsB.every((n) => Number.isInteger(n))
  ) {
    for (let i = 0; i < 4; i++) {
      if (partsA[i] !== partsB[i]) return partsA[i] - partsB[i];
    }
    return 0;
  }
  return a.localeCompare(b);
}

function getGridColumnCount(hostCount: number, density: DensityMode): number {
  if (density === 'compact') {
    if (hostCount <= 2) return hostCount;
    if (hostCount <= 4) return 2;
    if (hostCount <= 9) return 3;
    if (hostCount <= 20) return 4;
    if (hostCount <= 42) return 5;
    if (hostCount <= 78) return 6;
    return Math.min(8, Math.ceil(Math.sqrt(hostCount * 1.35)));
  }
  if (hostCount <= 2) return hostCount;
  if (hostCount <= 6) return 3;
  if (hostCount <= 16) return 4;
  return 5;
}

function createEdge(
  source: string,
  target: string,
  options: { isTrace: boolean; label?: string }
): Edge {
  return {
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
  };
}

export function buildTopologyGraph(
  scan: ParsedNmapScan,
  options: TopologyLayoutOptions
): { nodes: TopologyNode[]; edges: Edge[] } {
  if (scan.hosts.length === 0) {
    return { nodes: [], edges: [] };
  }

  if (options.groupingMode === 'flat') {
    return buildFlatTopologyGraph(scan, options);
  }

  return buildGroupedTopologyGraph(scan, options);
}

interface LayoutBox {
  id: string;
  width: number;
  height: number;
}

/**
 * Packs category group containers into balanced horizontal rows below a subnet hub
 * targeting a ~16:9 / 1.85 landscape aspect ratio ideal for screen and A4 Landscape PDF export.
 */
function packContainersLandscape(
  boxes: LayoutBox[],
  hubHeight: number,
  hubGap: number
): { positions: Map<string, { x: number; y: number }>; width: number; height: number } {
  const positions = new Map<string, { x: number; y: number }>();
  if (boxes.length === 0) {
    return { positions, width: SUBNET_DIMS.width, height: hubHeight };
  }

  const gapX = 28;
  const gapY = 34;
  const targetRatio = 1.85;

  const evaluateRows = (rows: LayoutBox[][]) => {
    const rowWidths = rows.map(
      (r) => r.reduce((sum, b) => sum + b.width, 0) + Math.max(0, r.length - 1) * gapX
    );
    const rowHeights = rows.map((r) => Math.max(...r.map((b) => b.height)));
    const totalW = Math.max(SUBNET_DIMS.width, ...rowWidths);
    const totalH =
      hubHeight +
      hubGap +
      rowHeights.reduce((sum, h) => sum + h, 0) +
      Math.max(0, rows.length - 1) * gapY;
    const ratio = totalW / Math.max(1, totalH);
    const ratioDiff = Math.abs(Math.log(ratio / targetRatio));
    const widthSpread =
      rows.length > 1
        ? (Math.max(...rowWidths) - Math.min(...rowWidths)) / Math.max(1, totalW)
        : 0;
    const score = ratioDiff + widthSpread * 0.35;
    return { rows, rowWidths, rowHeights, totalW, totalH, score };
  };

  const candidates: Array<ReturnType<typeof evaluateRows>> = [];

  // Candidate 1: single row
  candidates.push(evaluateRows([boxes]));

  // Candidate 2: balanced 2-row greedy bin pack (place boxes into whichever row is currently narrower)
  if (boxes.length >= 2) {
    // Also test ordered splits for 2 rows
    for (let split = 1; split < boxes.length; split++) {
      candidates.push(evaluateRows([boxes.slice(0, split), boxes.slice(split)]));
    }

    // Balanced 2-row assignment keeping largest boxes balanced
    const r0: LayoutBox[] = [];
    const r1: LayoutBox[] = [];
    let w0 = 0;
    let w1 = 0;
    const byWidthDesc = [...boxes].sort((a, b) => b.width - a.width);
    for (const box of byWidthDesc) {
      if (w0 <= w1) {
        r0.push(box);
        w0 += box.width + gapX;
      } else {
        r1.push(box);
        w1 += box.width + gapX;
      }
    }
    if (r0.length > 0 && r1.length > 0) {
      candidates.push(evaluateRows([r0, r1]));
    }
  }

  // Candidate 3: balanced 3-row assignment for large multi-category layouts
  if (boxes.length >= 4) {
    const rows3: LayoutBox[][] = [[], [], []];
    const widths3 = [0, 0, 0];
    const byWidthDesc = [...boxes].sort((a, b) => b.width - a.width);
    for (const box of byWidthDesc) {
      const minIdx = widths3[0] <= widths3[1]
        ? widths3[0] <= widths3[2] ? 0 : 2
        : widths3[1] <= widths3[2] ? 1 : 2;
      rows3[minIdx].push(box);
      widths3[minIdx] += box.width + gapX;
    }
    const nonEmpty = rows3.filter((r) => r.length > 0);
    if (nonEmpty.length > 1) {
      candidates.push(evaluateRows(nonEmpty));
    }
  }

  candidates.sort((a, b) => a.score - b.score);
  const best = candidates[0];

  let cursorY = hubHeight + hubGap;
  best.rows.forEach((row, rIdx) => {
    const rowW = best.rowWidths[rIdx];
    let cursorX = -rowW / 2;
    for (const box of row) {
      positions.set(box.id, {
        x: Math.round(cursorX),
        y: Math.round(cursorY),
      });
      cursorX += box.width + gapX;
    }
    cursorY += best.rowHeights[rIdx] + gapY;
  });

  return { positions, width: best.totalW, height: best.totalH };
}

function buildGroupedTopologyGraph(
  scan: ParsedNmapScan,
  options: TopologyLayoutOptions
): { nodes: TopologyNode[]; edges: Edge[] } {
  const { layoutMode, groupingMode, densityMode, annotations } = options;
  const collapsedSet = options.collapsedGroupIds ?? new Set<string>();
  const cardDims = CARD_DIMS[densityMode];

  const nodes: TopologyNode[] = [];
  const edges: Edge[] = [];
  const edgeKeys = new Set<string>();

  const addEdgeUnique = (source: string, target: string, isTrace: boolean, label?: string) => {
    if (source === target) return;
    const key = `${source}->${target}`;
    if (edgeKeys.has(key)) return;
    edgeKeys.add(key);
    edges.push(createEdge(source, target, { isTrace, label }));
  };

  // Identify multi-hop traced hosts (e.g., DMZ host behind a core gateway)
  const tracedHostIds = new Set<string>();
  const traceChains = new Map<
    string,
    Array<{ ip: string; host?: string; rtt?: number }>
  >();

  for (const host of scan.hosts) {
    if (host.trace.length === 0) continue;
    const chain: Array<{ ip: string; host?: string; rtt?: number }> = [];
    for (const hop of host.trace) {
      if (chain.length === 0 || chain[chain.length - 1].ip !== hop.ipaddr) {
        chain.push({ ip: hop.ipaddr, host: hop.host, rtt: hop.rtt });
      }
    }
    if (chain.length > 0 && chain[chain.length - 1].ip !== host.ip) {
      chain.push({ ip: host.ip, host: host.hostname, rtt: host.latencyMs });
    }
    if (chain.length >= 2) {
      tracedHostIds.add(host.id);
      traceChains.set(host.id, chain);
    }
  }

  // Group untraced hosts by /24 subnet
  const subnetGroups = new Map<string, NmapHost[]>();
  for (const host of scan.hosts) {
    if (tracedHostIds.has(host.id)) continue;
    const subnet = getSubnetLabel(host.ip);
    const list = subnetGroups.get(subnet) ?? [];
    list.push(host);
    subnetGroups.set(subnet, list);
  }

  // Track where every host/IP resolves (node id, or its collapsed group id)
  const ipToEffectiveNodeId = new Map<string, string>();
  const hostAbsoluteBottomMap = new Map<string, { centerX: number; bottomY: number }>();

  let subnetOffsetX = 0;
  const subnetGapX = 120;
  let globalMaxY = 0;

  for (const [subnet, hostsInSubnet] of subnetGroups.entries()) {
    const subnetId = `subnet-${subnet}`;
    const totalSubnetOpenPorts = hostsInSubnet.reduce((s, h) => s + h.openPortCount, 0);

    // Bucket hosts in this subnet by active grouping mode (respecting user overrides)
    const categoryBuckets = new Map<string, { meta: CategoryMeta; hosts: NmapHost[] }>();
    for (const host of hostsInSubnet) {
      const cat = classifyHostWithOverride(host, groupingMode, annotations?.[host.ip]).category;
      const existing = categoryBuckets.get(cat.key);
      if (existing) {
        existing.hosts.push(host);
      } else {
        categoryBuckets.set(cat.key, { meta: cat, hosts: [host] });
      }
    }

    const orderedBuckets = Array.from(categoryBuckets.values()).sort(
      (a, b) => a.meta.order - b.meta.order
    );

    // Precompute container boxes & child layouts
    const containerSpecs = orderedBuckets.map(({ meta, hosts }) => {
      const sortedHosts = [...hosts].sort((a, b) => compareIpStrings(a.ip, b.ip));
      const groupId = `group-${subnet}-${meta.key}`;
      const collapsed = collapsedSet.has(groupId);
      const openPortCount = sortedHosts.reduce((sum, h) => sum + h.openPortCount, 0);

      let width: number;
      let height: number;
      const childPositions: Array<{ host: NmapHost; x: number; y: number }> = [];

      if (collapsed) {
        width = COLLAPSED_GROUP_DIMS.width;
        height = COLLAPSED_GROUP_DIMS.height;
      } else {
        const cols = getGridColumnCount(sortedHosts.length, densityMode);
        const rows = Math.ceil(sortedHosts.length / cols);
        width =
          GROUP_PAD_X * 2 +
          cols * cardDims.width +
          Math.max(0, cols - 1) * cardDims.gapX;
        height =
          GROUP_HEADER_H +
          rows * cardDims.height +
          Math.max(0, rows - 1) * cardDims.gapY +
          GROUP_PAD_BOTTOM;

        sortedHosts.forEach((host, idx) => {
          const col = idx % cols;
          const row = Math.floor(idx / cols);
          childPositions.push({
            host,
            x: GROUP_PAD_X + col * (cardDims.width + cardDims.gapX),
            y: GROUP_HEADER_H + row * (cardDims.height + cardDims.gapY),
          });
        });
      }

      return {
        groupId,
        meta,
        hosts: sortedHosts,
        collapsed,
        openPortCount,
        width,
        height,
        childPositions,
      };
    });

    // Position the subnet hub + its category containers
    const hubGap = 68;
    let blockWidth = SUBNET_DIMS.width;
    let blockHeight = SUBNET_DIMS.height;
    let hubLocalX = -SUBNET_DIMS.width / 2;
    let hubLocalY = 0;
    const containerPosMap = new Map<string, { x: number; y: number }>();

    if (layoutMode === 'radial' && containerSpecs.length > 0) {
      // Arrange category containers radially around the Subnet Hub without overlaps
      const maxDiag = Math.max(
        ...containerSpecs.map((c) => Math.hypot(c.width, c.height) / 2)
      );
      const perimeterSum = containerSpecs.reduce(
        (sum, c) => sum + Math.max(c.width, c.height) + 48,
        0
      );
      const radius = Math.max(
        260 + maxDiag,
        perimeterSum / (2 * Math.PI) + 40
      );

      let minX = -SUBNET_DIMS.width / 2;
      let maxX = SUBNET_DIMS.width / 2;
      let minY = -SUBNET_DIMS.height / 2;
      let maxY = SUBNET_DIMS.height / 2;

      hubLocalX = -SUBNET_DIMS.width / 2;
      hubLocalY = -SUBNET_DIMS.height / 2;

      const step = (2 * Math.PI) / containerSpecs.length;
      const startAngle = -Math.PI / 2;

      containerSpecs.forEach((spec, idx) => {
        const angle = startAngle + idx * step;
        const x = Math.round(Math.cos(angle) * radius - spec.width / 2);
        const y = Math.round(Math.sin(angle) * radius - spec.height / 2);
        containerPosMap.set(spec.groupId, { x, y });
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x + spec.width);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y + spec.height);
      });

      // Normalize so top starts at y = 0 and center is at x = 0
      const shiftX = -(minX + maxX) / 2;
      const shiftY = -minY;
      hubLocalX = Math.round(hubLocalX + shiftX);
      hubLocalY = Math.round(hubLocalY + shiftY);
      for (const [id, pt] of containerPosMap.entries()) {
        containerPosMap.set(id, {
          x: Math.round(pt.x + shiftX),
          y: Math.round(pt.y + shiftY),
        });
      }
      blockWidth = maxX - minX;
      blockHeight = maxY - minY;
    } else {
      const packed = packContainersLandscape(
        containerSpecs.map((c) => ({ id: c.groupId, width: c.width, height: c.height })),
        SUBNET_DIMS.height,
        hubGap
      );
      blockWidth = packed.width;
      blockHeight = packed.height;
      for (const [id, pt] of packed.positions.entries()) {
        containerPosMap.set(id, pt);
      }
    }

    const blockCenterX = subnetOffsetX + blockWidth / 2;

    // Emit Subnet Hub Node
    nodes.push({
      id: subnetId,
      type: 'subnetNode',
      position: {
        x: Math.round(blockCenterX + hubLocalX),
        y: Math.round(hubLocalY),
      },
      width: SUBNET_DIMS.width,
      height: SUBNET_DIMS.height,
      data: {
        subnet,
        hostCount: hostsInSubnet.length,
        openPortCount: totalSubnetOpenPorts,
        isDimmed: false,
      },
    });

    // Emit Category Group Containers (parents MUST precede children in React Flow)
    for (const spec of containerSpecs) {
      const localPos = containerPosMap.get(spec.groupId) ?? { x: 0, y: 160 };
      const absX = Math.round(blockCenterX + localPos.x);
      const absY = Math.round(localPos.y);

      nodes.push({
        id: spec.groupId,
        type: 'groupNode',
        position: { x: absX, y: absY },
        width: spec.width,
        height: spec.height,
        zIndex: 0,
        style: { width: spec.width, height: spec.height },
        data: {
          groupId: spec.groupId,
          subnet,
          category: spec.meta,
          hostCount: spec.hosts.length,
          openPortCount: spec.openPortCount,
          collapsed: spec.collapsed,
          isDimmed: false,
          isDropTarget: false,
        },
      });

      addEdgeUnique(subnetId, spec.groupId, false);

      if (spec.collapsed) {
        for (const host of spec.hosts) {
          ipToEffectiveNodeId.set(host.ip, spec.groupId);
          if (host.ipv4) ipToEffectiveNodeId.set(host.ipv4, spec.groupId);
          if (host.ipv6) ipToEffectiveNodeId.set(host.ipv6, spec.groupId);
          hostAbsoluteBottomMap.set(spec.groupId, {
            centerX: absX + spec.width / 2,
            bottomY: absY + spec.height,
          });
        }
      } else {
        for (const child of spec.childPositions) {
          const { host } = child;
          ipToEffectiveNodeId.set(host.ip, host.id);
          if (host.ipv4) ipToEffectiveNodeId.set(host.ipv4, host.id);
          if (host.ipv6) ipToEffectiveNodeId.set(host.ipv6, host.id);

          hostAbsoluteBottomMap.set(host.id, {
            centerX: absX + child.x + cardDims.width / 2,
            bottomY: absY + spec.height,
          });

          nodes.push({
            id: host.id,
            type: 'hostNode',
            parentId: spec.groupId,
            position: { x: child.x, y: child.y },
            width: cardDims.width,
            height: cardDims.height,
            zIndex: 10,
            data: {
              host,
              annotation: annotations?.[host.ip],
              density: densityMode,
              inGroup: true,
              isSelected: false,
              isDimmed: false,
              isHighlighted: false,
            },
          });
        }
      }
    }

    globalMaxY = Math.max(globalMaxY, blockHeight);
    subnetOffsetX += blockWidth + subnetGapX;
  }

  // Place traced remote hosts & intermediate hops neatly below their anchor / gateway
  if (tracedHostIds.size > 0) {
    const tracedHosts = scan.hosts.filter((h) => tracedHostIds.has(h.id));
    const hopNodeIds = new Set<string>();
    const placedTraceNodes = new Set<string>();
    let traceSlot = 0;

    for (const host of tracedHosts) {
      const chain = traceChains.get(host.id) ?? [];
      if (chain.length < 2) continue;

      // Determine anchor position from the first hop if it's already placed on the map
      const firstAnchorId = ipToEffectiveNodeId.get(chain[0].ip);
      const anchorPt = firstAnchorId ? hostAbsoluteBottomMap.get(firstAnchorId) : undefined;
      const baseX = anchorPt
        ? anchorPt.centerX - cardDims.width / 2 + traceSlot * (cardDims.width + 40)
        : traceSlot * (cardDims.width + 48);
      let cursorY = anchorPt
        ? Math.max(anchorPt.bottomY + 86, globalMaxY + 64)
        : globalMaxY + 64;

      let prevNodeId: string | null = null;

      for (let i = 0; i < chain.length; i++) {
        const entry = chain[i];
        const isTargetHost = entry.ip === host.ip;
        let currNodeId = ipToEffectiveNodeId.get(entry.ip);

        if (!currNodeId) {
          if (isTargetHost) {
            currNodeId = host.id;
            ipToEffectiveNodeId.set(host.ip, host.id);
            if (!placedTraceNodes.has(currNodeId)) {
              placedTraceNodes.add(currNodeId);
              nodes.push({
                id: host.id,
                type: 'hostNode',
                position: { x: Math.round(baseX), y: Math.round(cursorY) },
                width: cardDims.width,
                height: cardDims.height,
                zIndex: 10,
                data: {
                  host,
                  annotation: annotations?.[host.ip],
                  density: densityMode,
                  inGroup: false,
                  isSelected: false,
                  isDimmed: false,
                  isHighlighted: false,
                },
              });
              cursorY += cardDims.height + 68;
            }
          } else {
            const hopId = `hop-${entry.ip}`;
            currNodeId = hopId;
            ipToEffectiveNodeId.set(entry.ip, hopId);
            if (!hopNodeIds.has(hopId)) {
              hopNodeIds.add(hopId);
              nodes.push({
                id: hopId,
                type: 'hopNode',
                position: {
                  x: Math.round(baseX + (cardDims.width - HOP_DIMS.width) / 2),
                  y: Math.round(cursorY),
                },
                width: HOP_DIMS.width,
                height: HOP_DIMS.height,
                data: {
                  ip: entry.ip,
                  hostname: entry.host,
                  rtt: entry.rtt,
                  isDimmed: false,
                },
              });
              cursorY += HOP_DIMS.height + 64;
            }
          }
        }

        if (prevNodeId && currNodeId) {
          const rttLabel = entry.rtt !== undefined ? `${entry.rtt.toFixed(1)} ms` : undefined;
          addEdgeUnique(prevNodeId, currNodeId, true, rttLabel);
        }
        prevNodeId = currNodeId;
      }

      traceSlot += 1;
    }
  }

  return { nodes, edges };
}

function buildFlatTopologyGraph(
  scan: ParsedNmapScan,
  options: TopologyLayoutOptions
): { nodes: TopologyNode[]; edges: Edge[] } {
  const { layoutMode, densityMode, annotations } = options;
  const cardDims = CARD_DIMS[densityMode];
  const nodes: TopologyNode[] = [];
  const edges: Edge[] = [];

  const ipToNodeId = new Map<string, string>();
  for (const host of scan.hosts) {
    ipToNodeId.set(host.ip, host.id);
    if (host.ipv4) ipToNodeId.set(host.ipv4, host.id);
    if (host.ipv6) ipToNodeId.set(host.ipv6, host.id);

    nodes.push({
      id: host.id,
      type: 'hostNode',
      position: { x: 0, y: 0 },
      width: cardDims.width,
      height: cardDims.height,
      data: {
        host,
        annotation: annotations?.[host.ip],
        density: densityMode,
        inGroup: false,
        isSelected: false,
        isDimmed: false,
        isHighlighted: false,
      },
    });
  }

  const edgeKeys = new Set<string>();
  const hopNodeIds = new Set<string>();
  const tracedHostIds = new Set<string>();

  const addEdgeUnique = (source: string, target: string, isTrace: boolean, label?: string) => {
    if (source === target) return;
    const key = `${source}->${target}`;
    if (edgeKeys.has(key)) return;
    edgeKeys.add(key);
    edges.push(createEdge(source, target, { isTrace, label }));
  };

  for (const host of scan.hosts) {
    if (host.trace.length === 0) continue;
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
            width: HOP_DIMS.width,
            height: HOP_DIMS.height,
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

      addEdgeUnique(sourceId, targetId, true, rttLabel);
    }
  }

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
      width: SUBNET_DIMS.width,
      height: SUBNET_DIMS.height,
      data: {
        subnet,
        hostCount: hostsInSubnet.length,
        openPortCount,
        isDimmed: false,
      },
    });

    for (const host of hostsInSubnet) {
      addEdgeUnique(subnetId, host.id, false);
    }
  }

  if (layoutMode === 'radial') {
    return applyRadialFlatLayout(nodes, edges, cardDims);
  }
  return applyHierarchicalFlatLayout(nodes, edges, cardDims);
}

function getFlatDims(
  node: TopologyNode,
  cardDims: { width: number; height: number }
): { width: number; height: number } {
  if (node.type === 'subnetNode') return SUBNET_DIMS;
  if (node.type === 'hopNode') return HOP_DIMS;
  return cardDims;
}

function applyHierarchicalFlatLayout(
  nodes: TopologyNode[],
  edges: Edge[],
  cardDims: { width: number; height: number }
): { nodes: TopologyNode[]; edges: Edge[] } {
  const g = new dagre.graphlib.Graph();
  g.setDefaultEdgeLabel(() => ({}));
  g.setGraph({
    rankdir: 'TB',
    nodesep: 42,
    ranksep: 100,
    marginx: 40,
    marginy: 40,
  });

  for (const node of nodes) {
    const dims = getFlatDims(node, cardDims);
    g.setNode(node.id, { width: dims.width, height: dims.height });
  }

  for (const edge of edges) {
    g.setEdge(edge.source, edge.target);
  }

  dagre.layout(g);

  const layoutedNodes = nodes.map((node) => {
    const pos = g.node(node.id);
    const dims = getFlatDims(node, cardDims);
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

function applyRadialFlatLayout(
  nodes: TopologyNode[],
  edges: Edge[],
  cardDims: { width: number; height: number }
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

    compPositions.set(root.id, { x: 0, y: 0 });
    angleOf.set(root.id, -Math.PI / 2);

    const maxDepth = Math.max(...Array.from(rings.keys()));
    for (let d = 1; d <= maxDepth; d++) {
      const ring = rings.get(d) ?? [];
      if (ring.length === 0) continue;

      ring.sort((a, b) => {
        const pa = parentOf.get(a.id);
        const pb = parentOf.get(b.id);
        return (pa ? angleOf.get(pa) ?? 0 : 0) - (pb ? angleOf.get(pb) ?? 0 : 0);
      });

      const spacingPerNode = cardDims.width + 24;
      const baseRadius = d * 320;
      const circumferenceRadius = (ring.length * spacingPerNode) / (2 * Math.PI);
      const radius = Math.max(baseRadius, circumferenceRadius);
      maxRadius = Math.max(maxRadius, radius);

      const startAngle = -Math.PI / 2;
      const step = (2 * Math.PI) / ring.length;

      ring.forEach((node, idx) => {
        const angle = startAngle + idx * step;
        angleOf.set(node.id, angle);
        const dims = getFlatDims(node, cardDims);
        compPositions.set(node.id, {
          x: Math.round(Math.cos(angle) * radius - dims.width / 2),
          y: Math.round(Math.sin(angle) * radius - dims.height / 2),
        });
      });
    }

    const rootDims = getFlatDims(root, cardDims);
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
