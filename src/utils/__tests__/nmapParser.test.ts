import { describe, expect, it } from 'vitest';
import { getIpv4Subnet24, parseNmapXml } from '../nmapParser';
import { SAMPLE_NMAP_XML } from '../../data/sampleScan';
import { buildTopologyGraph } from '../graphLayout';
import { matchHostQuery } from '../searchFilter';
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

describe('graphLayout & searchFilter', () => {
  it('connects LAN hosts to a /24 subnet hub and traced hosts via traceroute edges', () => {
    const parsed = parseNmapXml(SAMPLE_NMAP_XML);
    const hier = buildTopologyGraph(parsed, 'hierarchical');
    const radial = buildTopologyGraph(parsed, 'radial');

    const subnetNodes = hier.nodes.filter((n) => n.type === 'subnetNode');
    expect(subnetNodes).toHaveLength(1);
    expect(subnetNodes[0].id).toBe('subnet-192.168.10.0/24');

    // Edge from gateway 192.168.10.1 -> DMZ db 10.20.30.15
    const traceEdge = hier.edges.find(
      (e) => e.source === 'host-192.168.10.1' && e.target === 'host-10.20.30.15'
    );
    expect(traceEdge).toBeDefined();
    expect(traceEdge?.animated).toBe(true);

    // Radial layout positions every node without NaN coordinates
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
      '192.168.10.58', // has 8443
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

  it('builds sorted host inventory rows for the PDF appendix', () => {
    const parsed = parseNmapXml(SAMPLE_NMAP_XML);
    const rows = buildHostInventoryRows(parsed.hosts);

    expect(rows).toHaveLength(5);
    // Numeric IP sorting places 10.20.30.15 first, then 192.168.10.1, .10, .24, .58
    expect(rows[0][0]).toBe('10.20.30.15');
    expect(rows[1][0]).toBe('192.168.10.1');
    expect(rows[2][0]).toBe('192.168.10.10');
    expect(rows[3][0]).toContain('192.168.10.24');
    expect(rows[4][0]).toBe('192.168.10.58');

    // Verify open ports formatting excludes filtered ports (e.g. 5432 on web-prod-01)
    expect(rows[3][4]).toContain('443/tcp (https)');
    expect(rows[3][4]).not.toContain('5432');
  });
});
