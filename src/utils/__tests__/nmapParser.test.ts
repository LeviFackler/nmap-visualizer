import { describe, expect, it } from 'vitest';
import { getIpv4Subnet24, parseNmapXml } from '../nmapParser';
import { generateEnterpriseSampleXml, SAMPLE_NMAP_XML } from '../../data/sampleScan';
import { buildTopologyGraph } from '../graphLayout';
import { matchHostQuery } from '../searchFilter';
import {
  classifyByDeviceRole,
  classifyByOsFamily,
  classifyHostWithOverride,
} from '../hostClassifier';
import { updateHostAnnotation, type HostAnnotationsMap } from '../annotations';
import {
  buildProjectFilename,
  createProjectSnapshot,
  parseProjectFile,
} from '../projectStorage';
import {
  buildExportFilename,
  buildHostInventoryRows,
  formatScanDateForFilename,
} from '../exportReport';

describe('nmapParser', () => {
  it('parses the sample Nmap XML scan accurately and skips down hosts', () => {
    const parsed = parseNmapXml(SAMPLE_NMAP_XML);

    expect(parsed.hosts).toHaveLength(5);
    expect(parsed.metadata.hostsDown).toBe(1);
    expect(parsed.metadata.hasTraceData).toBe(true);
    expect(parsed.metadata.totalOpenPorts).toBeGreaterThan(15);

    const router = parsed.hosts.find((h) => h.ip === '192.168.10.1');
    expect(router?.deviceType).toBe('router');
    expect(router?.vendor).toBe('Ubiquiti Networks');
    expect(router?.latencyMs).toBe(0.61);

    const web = parsed.hosts.find((h) => h.ip === '192.168.10.24');
    expect(web?.deviceType).toBe('linux');
    expect(web?.ipv6).toBe('fe80::250:56ff:fe8a:3c19');
    expect(web?.openPortCount).toBe(4); // 5432 is filtered

    const dc = parsed.hosts.find((h) => h.ip === '192.168.10.10');
    expect(dc?.deviceType).toBe('windows');
    expect(dc?.hostScripts.length).toBe(3);

    const cam = parsed.hosts.find((h) => h.ip === '192.168.10.58');
    expect(cam?.deviceType).toBe('iot');

    const db = parsed.hosts.find((h) => h.ip === '10.20.30.15');
    expect(db?.trace).toHaveLength(2);
    expect(db?.trace[0].ipaddr).toBe('192.168.10.1');
  });

  it('handles minimal unprivileged scans gracefully (no OS, no MAC, no scripts)', () => {
    const minimalXml = `<?xml version="1.0"?>
      <nmaprun scanner="nmap">
        <host>
          <status state="up" reason="conn-refused"/>
          <address addr="10.0.5.12" addrtype="ipv4"/>
          <ports>
            <port protocol="tcp" portid="8080">
              <state state="open"/>
              <service name="http-proxy"/>
            </port>
          </ports>
        </host>
      </nmaprun>`;

    const parsed = parseNmapXml(minimalXml);
    expect(parsed.hosts).toHaveLength(1);
    const host = parsed.hosts[0];
    expect(host.ip).toBe('10.0.5.12');
    expect(host.mac).toBeUndefined();
    expect(host.osMatches).toHaveLength(0);
    expect(host.deviceType).toBe('unknown');
    expect(host.openPortCount).toBe(1);
  });

  it('throws clear errors on invalid or non-Nmap XML', () => {
    expect(() => parseNmapXml('')).toThrow(/empty/i);
    expect(() => parseNmapXml('<not-nmap></not-nmap>')).toThrow(/nmaprun/i);
    expect(() => parseNmapXml('<nmaprun><broken')).toThrow(/invalid xml/i);
  });

  it('computes /24 IPv4 subnets correctly', () => {
    expect(getIpv4Subnet24('192.168.10.24')).toBe('192.168.10.0/24');
    expect(getIpv4Subnet24('fe80::1')).toBeNull();
  });
});

describe('hostClassifier', () => {
  it('classifies all 64 enterprise sample hosts accurately by Device Role and OS Family', () => {
    const parsed = parseNmapXml(generateEnterpriseSampleXml());
    expect(parsed.hosts).toHaveLength(64);

    const roleCounts = new Map<string, number>();
    const osCounts = new Map<string, number>();
    for (const h of parsed.hosts) {
      const role = classifyByDeviceRole(h);
      const os = classifyByOsFamily(h);
      roleCounts.set(role, (roleCounts.get(role) ?? 0) + 1);
      osCounts.set(os, (osCounts.get(os) ?? 0) + 1);
    }

    expect(roleCounts.get('infrastructure')).toBe(4);
    expect(roleCounts.get('servers')).toBe(14);
    expect(roleCounts.get('workstations')).toBe(32);
    expect(roleCounts.get('printers_iot')).toBe(10);
    expect(roleCounts.get('other')).toBe(4);

    // Ensure Prometheus Node Exporter on port 9100 stays classified as Server, not Printer
    const pgPrimary = parsed.hosts.find((h) => h.ip === '10.10.20.24');
    expect(pgPrimary).toBeDefined();
    expect(classifyByDeviceRole(pgPrimary!)).toBe('servers');

    // OS family breakdown
    expect(osCounts.get('network_os')).toBe(4);
    expect(osCounts.get('windows')).toBe(24); // 4 Win Servers + 20 Win11 Workstations
    expect(osCounts.get('macos')).toBe(8);
    expect(osCounts.get('linux_unix')).toBeGreaterThanOrEqual(14);
    expect(osCounts.get('unknown')).toBeGreaterThanOrEqual(4);
  });
});

describe('graphLayout & searchFilter', () => {
  it('supports grouped container layout with 2D grids and collapsible groups', () => {
    const parsed = parseNmapXml(generateEnterpriseSampleXml());

    const expanded = buildTopologyGraph(parsed, {
      layoutMode: 'hierarchical',
      groupingMode: 'role',
      densityMode: 'compact',
    });

    const groupNodes = expanded.nodes.filter((n) => n.type === 'groupNode');
    const hostNodes = expanded.nodes.filter((n) => n.type === 'hostNode');
    expect(groupNodes).toHaveLength(5);
    expect(hostNodes).toHaveLength(64);

    // Parents must precede their child nodes for React Flow
    const indexMap = new Map(expanded.nodes.map((n, i) => [n.id, i]));
    for (const hostNode of hostNodes) {
      expect(hostNode.parentId).toBeDefined();
      expect(indexMap.get(hostNode.parentId!)!).toBeLessThan(indexMap.get(hostNode.id)!);
    }

    // Verify landscape-proportioned bounding box (NOT a wide single horizontal strip)
    const topLevel = expanded.nodes.filter((n) => !n.parentId);
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const n of topLevel) {
      const w = n.width ?? 232;
      const h = n.height ?? 84;
      minX = Math.min(minX, n.position.x);
      maxX = Math.max(maxX, n.position.x + w);
      minY = Math.min(minY, n.position.y);
      maxY = Math.max(maxY, n.position.y + h);
    }
    const aspectRatio = (maxX - minX) / Math.max(1, maxY - minY);
    expect(aspectRatio).toBeGreaterThan(1.1);
    expect(aspectRatio).toBeLessThan(3.2);

    // Collapsing the Workstations group removes its 32 child nodes from canvas
    const collapsed = buildTopologyGraph(parsed, {
      layoutMode: 'hierarchical',
      groupingMode: 'role',
      densityMode: 'compact',
      collapsedGroupIds: new Set(['group-10.10.20.0/24-workstations']),
    });
    expect(collapsed.nodes.filter((n) => n.type === 'hostNode')).toHaveLength(32);
  });

  it('connects LAN hosts to a /24 subnet hub and traced hosts via traceroute edges in flat mode', () => {
    const parsed = parseNmapXml(SAMPLE_NMAP_XML);
    const hier = buildTopologyGraph(parsed, {
      layoutMode: 'hierarchical',
      groupingMode: 'flat',
      densityMode: 'detailed',
    });
    const radial = buildTopologyGraph(parsed, {
      layoutMode: 'radial',
      groupingMode: 'flat',
      densityMode: 'detailed',
    });

    const subnetNodes = hier.nodes.filter((n) => n.type === 'subnetNode');
    expect(subnetNodes).toHaveLength(1);
    expect(subnetNodes[0].id).toBe('subnet-192.168.10.0/24');

    const traceEdge = hier.edges.find(
      (e) => e.source === 'host-192.168.10.1' && e.target === 'host-10.20.30.15'
    );
    expect(traceEdge).toBeDefined();
    expect(traceEdge?.animated).toBe(true);

    for (const node of radial.nodes) {
      expect(Number.isFinite(node.position.x)).toBe(true);
      expect(Number.isFinite(node.position.y)).toBe(true);
    }
  });

  it('matches hosts by port number, service name, hostname, and IP', () => {
    const parsed = parseNmapXml(SAMPLE_NMAP_XML);

    const sshMatches = parsed.hosts.filter((h) => matchHostQuery(h, 'ssh').matches);
    expect(sshMatches.map((h) => h.ip).sort()).toEqual([
      '10.20.30.15',
      '192.168.10.1',
      '192.168.10.24',
    ]);

    const port443Matches = parsed.hosts.filter((h) => matchHostQuery(h, '443').matches);
    expect(port443Matches.map((h) => h.ip).sort()).toEqual([
      '192.168.10.1',
      '192.168.10.24',
      '192.168.10.58',
    ]);

    const dcMatch = parsed.hosts.filter((h) => matchHostQuery(h, 'dc01').matches);
    expect(dcMatch).toHaveLength(1);
    expect(dcMatch[0].ip).toBe('192.168.10.10');
  });
});

describe('exportReport helpers', () => {
  it('formats dynamic export filenames using scan startstr with safe fallback', () => {
    expect(buildExportFilename('Thu Dec 17 11:00:00 2026', 'pdf')).toBe(
      'network-map-2026-12-17.pdf'
    );
    expect(buildExportFilename('Thu Dec 17 11:00:00 2026', 'png')).toBe(
      'network-map-2026-12-17.png'
    );
    expect(
      formatScanDateForFilename(undefined, new Date(2026, 0, 5))
    ).toBe('2026-01-05');
  });

  it('builds category-sorted host inventory rows for the PDF appendix', () => {
    const parsed = parseNmapXml(SAMPLE_NMAP_XML);
    const rows = buildHostInventoryRows(parsed.hosts, 'role');

    expect(rows).toHaveLength(5);
    // Role ordering: Infrastructure (192.168.10.1) -> Servers (10.20.30.15, 192.168.10.10, 192.168.10.24) -> Printers & IoT (192.168.10.58)
    expect(rows[0][0]).toBe('Infrastructure');
    expect(rows[0][1]).toBe('192.168.10.1');
    expect(rows[1][0]).toBe('Servers');
    expect(rows[1][1]).toBe('10.20.30.15');
    expect(rows[2][1]).toBe('192.168.10.10');
    expect(rows[3][1]).toContain('192.168.10.24');
    expect(rows[4][0]).toBe('Printers & IoT');
    expect(rows[4][1]).toBe('192.168.10.58');

    // Verify open ports formatting excludes filtered ports (e.g. 5432 on web-prod-01)
    expect(rows[3][5]).toContain('443/tcp (https)');
    expect(rows[3][5]).not.toContain('5432');
    expect(rows[3][6]).toBe('—');
  });

  it('merges customName, notes, and categoryOverride into search, layout, and PDF rows', () => {
    const parsed = parseNmapXml(generateEnterpriseSampleXml());
    let annotations: HostAnnotationsMap = {};

    // Recategorize an Unclassified host (10.10.20.241) into Network Infrastructure with custom name & notes
    annotations = updateHostAnnotation(annotations, '10.10.20.241', {
      customName: 'Aruba Switch - Core',
      notes: 'Upstairs IT closet next to north side public bathroom',
      categoryOverride: 'Network Infrastructure',
    });

    const targetHost = parsed.hosts.find((h) => h.ip === '10.10.20.241')!;
    const classified = classifyHostWithOverride(targetHost, 'role', annotations['10.10.20.241']);
    expect(classified.category.key).toBe('infrastructure');
    expect(classified.isOverridden).toBe(true);

    // Search finds the host via customName and notes
    expect(matchHostQuery(targetHost, 'Aruba Switch', annotations['10.10.20.241']).matches).toBe(
      true
    );
    expect(matchHostQuery(targetHost, 'IT closet', annotations['10.10.20.241']).matches).toBe(
      true
    );

    // Layout moves host from Unclassified (4 -> 3) into Network Infrastructure (4 -> 5)
    const graph = buildTopologyGraph(parsed, {
      layoutMode: 'hierarchical',
      groupingMode: 'role',
      densityMode: 'compact',
      annotations,
    });
    const infraGroup = graph.nodes.find((n) => n.id === 'group-10.10.20.0/24-infrastructure');
    const otherGroup = graph.nodes.find((n) => n.id === 'group-10.10.20.0/24-other');
    expect(infraGroup?.type === 'groupNode' && infraGroup.data.hostCount).toBe(5);
    expect(otherGroup?.type === 'groupNode' && otherGroup.data.hostCount).toBe(3);

    // PDF rows place overridden host in Infrastructure with custom name and notes
    const rows = buildHostInventoryRows(parsed.hosts, 'role', annotations);
    const pdfRow = rows.find((r) => r[1] === '10.10.20.241');
    expect(pdfRow?.[0]).toBe('Infrastructure');
    expect(pdfRow?.[2]).toBe('Aruba Switch - Core');
    expect(pdfRow?.[6]).toBe('Upstairs IT closet next to north side public bathroom');
  });

  it('serializes and reloads .nmapviz.json project files cleanly', () => {
    const parsed = parseNmapXml(SAMPLE_NMAP_XML);
    const annotations = updateHostAnnotation({}, '192.168.10.1', {
      customName: 'HQ Edge Router',
      notes: 'Rack A1',
    });

    const snapshot = createProjectSnapshot({
      scan: parsed,
      scanLabel: 'corp-lan-scan.xml',
      annotations,
      groupBy: 'role',
      density: 'detailed',
      layoutMode: 'hierarchical',
      collapsedGroupIds: new Set(['group-192.168.10.0/24-servers']),
    });

    expect(buildProjectFilename(parsed.metadata.startStr)).toBe(
      'network-map-2026-12-17.nmapviz.json'
    );

    const reloaded = parseProjectFile(JSON.stringify(snapshot));
    expect(reloaded.schemaVersion).toBe(1);
    expect(reloaded.hosts).toHaveLength(5);
    expect(reloaded.annotations['192.168.10.1']?.customName).toBe('HQ Edge Router');
    expect(reloaded.annotations['192.168.10.1']?.notes).toBe('Rack A1');
    expect(reloaded.viewSettings.groupBy).toBe('role');
    expect(reloaded.viewSettings.collapsedGroupIds).toEqual([
      'group-192.168.10.0/24-servers',
    ]);
  });
});
