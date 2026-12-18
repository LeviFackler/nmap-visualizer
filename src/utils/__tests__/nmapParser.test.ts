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
  derivePairedFilename,
  isFileSystemAccessSupported,
  openScanDirectory,
  pairScanFolderFiles,
  readScanFolder,
  stripScanExtension,
  writeBlobToDirectory,
  writeTextToDirectory,
} from '../fileSystem';
import {
  buildDocumentationEntries,
  buildExportFilename,
  buildHostInventoryRows,
  countDocumentedHosts,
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

    // PDF Appendix A rows place overridden host in Infrastructure with custom name and compact "Documented" indicator
    const rows = buildHostInventoryRows(parsed.hosts, 'role', annotations);
    const pdfRow = rows.find((r) => r[1] === '10.10.20.241');
    expect(pdfRow?.[0]).toBe('Infrastructure');
    expect(pdfRow?.[2]).toBe('Aruba Switch - Core');
    expect(pdfRow?.[6]).toBe('Documented');
  });

  it('builds Appendix B documentation entries sorted by category and numeric IP with filter toggle', () => {
    const parsed = parseNmapXml(generateEnterpriseSampleXml());
    let annotations: HostAnnotationsMap = {};

    // Host with customName + multi-line notes in Infrastructure (high last octet .241)
    annotations = updateHostAnnotation(annotations, '10.10.20.241', {
      customName: 'Aruba Switch - Core',
      notes: 'Location: Upstairs IT closet\nOwner: NetOps Team\nTicket: CHG-4821',
      categoryOverride: 'Network Infrastructure',
    });
    // Host with notes only in Infrastructure (low last octet .2 -> must sort BEFORE .241 numerically)
    annotations = updateHostAnnotation(annotations, '10.10.20.2', {
      notes: 'Core L3 Catalyst switch in MDF Rack 1',
    });
    // Host with customName ONLY (no notes) in Servers
    annotations = updateHostAnnotation(annotations, '10.10.20.10', {
      customName: 'Primary AD Domain Controller',
    });

    expect(countDocumentedHosts(parsed.hosts, annotations)).toBe(3);

    // Default: onlyHostsWithNotes = true (excludes 10.10.20.10)
    const notesOnly = buildDocumentationEntries(parsed.hosts, 'role', annotations, true);
    expect(notesOnly).toHaveLength(2);
    expect(notesOnly[0].ip).toBe('10.10.20.2');
    expect(notesOnly[0].deviceName).toBe('sw-core-01.corp.local');
    expect(notesOnly[1].ip).toBe('10.10.20.241');
    expect(notesOnly[1].deviceName).toBe('Aruba Switch - Core');
    expect(notesOnly[1].notes).toContain('\nOwner: NetOps Team\n');

    // Unchecked: onlyHostsWithNotes = false (includes custom-named 10.10.20.10 with "—" notes)
    const allDocumented = buildDocumentationEntries(parsed.hosts, 'role', annotations, false);
    expect(allDocumented).toHaveLength(3);
    expect(allDocumented[2].ip).toBe('10.10.20.10');
    expect(allDocumented[2].deviceName).toBe('Primary AD Domain Controller');
    expect(allDocumented[2].categoryLabel).toBe('Servers');
    expect(allDocumented[2].notes).toBe('—');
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

describe('fileSystem helpers', () => {
  it('strips scan extensions and derives paired project/PDF filenames cleanly', () => {
    expect(stripScanExtension('office-vlan10.xml')).toBe('office-vlan10');
    expect(stripScanExtension('office-vlan10.nmapviz.json')).toBe('office-vlan10');

    expect(
      derivePairedFilename('office-vlan10.xml', '.nmapviz.json', 'Fri Dec 18 09:00:00 2026')
    ).toBe('office-vlan10.nmapviz.json');

    expect(
      derivePairedFilename('office-vlan10.nmapviz.json', '.pdf', 'Fri Dec 18 09:00:00 2026')
    ).toBe('office-vlan10.pdf');

    // Built-in sample labels fall back to date-stamped filenames
    expect(
      derivePairedFilename(
        'enterprise-subnet-64.xml (Sample)',
        '.nmapviz.json',
        'Fri Dec 18 09:00:00 2026'
      )
    ).toBe('network-map-2026-12-18.nmapviz.json');
  });

  it('pairs matching .xml and .nmapviz.json files and sorts alphabetically', () => {
    const items = pairScanFolderFiles([
      { name: 'subnet-b.xml', handle: 'h-b-xml' },
      { name: 'subnet-a.nmapviz.json', handle: 'h-a-json' },
      { name: 'subnet-a.xml', handle: 'h-a-xml' },
      { name: 'README.md', handle: 'h-readme' },
      { name: 'standalone-audit.nmapviz.json', handle: 'h-standalone' },
    ]);

    expect(items).toHaveLength(3);
    expect(items.map((i) => i.baseName)).toEqual([
      'standalone-audit',
      'subnet-a',
      'subnet-b',
    ]);

    // Paired item has both xmlFile and projectFile with hasProject=true
    const subnetA = items[1];
    expect(subnetA.displayName).toBe('subnet-a.xml');
    expect(subnetA.hasProject).toBe(true);
    expect(subnetA.xmlFile?.handle).toBe('h-a-xml');
    expect(subnetA.projectFile?.handle).toBe('h-a-json');

    // Unpaired XML has hasProject=false
    expect(items[2].hasProject).toBe(false);
    expect(items[2].xmlFile?.handle).toBe('h-b-xml');
  });

  it('detects File System Access support, handles picker cancel, and reads/writes directory handles', async () => {
    const originalPicker = window.showDirectoryPicker;
    try {
      // Unsupported browser path (e.g. Safari/Firefox)
      delete window.showDirectoryPicker;
      expect(isFileSystemAccessSupported()).toBe(false);

      // In-memory mock FileSystemDirectoryHandle
      const files = new Map<string, string | Blob>([
        ['office-vlan10.xml', '<nmaprun/>'],
        ['dmz-servers.xml', '<nmaprun/>'],
        ['notes.txt', 'ignore me'],
      ]);

      const makeFileHandle = (name: string): FileSystemFileHandle =>
        ({
          kind: 'file',
          name,
          getFile: async () => new File([files.get(name) ?? ''], name),
          createWritable: async () => {
            let written: unknown = '';
            return {
              write: async (data: unknown) => {
                written = data;
              },
              close: async () => {
                files.set(name, written instanceof Blob ? written : String(written));
              },
            } as unknown as FileSystemWritableFileStream;
          },
        }) as unknown as FileSystemFileHandle;

      const mockDir = {
        kind: 'directory',
        name: 'nmap-scans',
        queryPermission: async () => 'granted',
        entries: async function* () {
          for (const name of files.keys()) {
            yield [name, makeFileHandle(name)] as [string, FileSystemFileHandle];
          }
        },
        values: async function* () {
          for (const name of files.keys()) {
            yield makeFileHandle(name);
          }
        },
        getFileHandle: async (name: string) => makeFileHandle(name),
      } as unknown as FileSystemDirectoryHandle;

      // Supported browser path + AbortError handling
      window.showDirectoryPicker = async () => {
        throw new DOMException('User cancelled', 'AbortError');
      };
      expect(isFileSystemAccessSupported()).toBe(true);
      expect(await openScanDirectory()).toBeNull();

      // Open directory, read initial files, write paired JSON & PDF directly, then re-read
      window.showDirectoryPicker = async () => mockDir;
      const opened = await openScanDirectory();
      expect(opened?.name).toBe('nmap-scans');

      const initialItems = await readScanFolder(mockDir);
      expect(initialItems.map((i) => i.displayName)).toEqual([
        'dmz-servers.xml',
        'office-vlan10.xml',
      ]);
      expect(initialItems[1].hasProject).toBe(false);

      await writeTextToDirectory(mockDir, 'office-vlan10.nmapviz.json', '{"schemaVersion":1}');
      await writeBlobToDirectory(mockDir, 'office-vlan10.pdf', new Blob(['%PDF-1.4']));

      expect(files.get('office-vlan10.nmapviz.json')).toBe('{"schemaVersion":1}');
      expect(files.get('office-vlan10.pdf')).toBeInstanceOf(Blob);

      const refreshed = await readScanFolder(mockDir);
      expect(refreshed).toHaveLength(2);
      const office = refreshed.find((i) => i.baseName === 'office-vlan10');
      expect(office?.hasProject).toBe(true);
      expect(office?.projectFile?.name).toBe('office-vlan10.nmapviz.json');
    } finally {
      if (originalPicker) {
        window.showDirectoryPicker = originalPicker;
      } else {
        delete window.showDirectoryPicker;
      }
    }
  });
});
