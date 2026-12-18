export type DeviceType = 'linux' | 'windows' | 'router' | 'iot' | 'unknown';

export interface NmapScript {
  id: string;
  output: string;
  scope: 'host' | 'port';
  portId?: number;
  protocol?: string;
}

export interface NmapPort {
  portId: number;
  protocol: string;
  state: string;
  stateReason?: string;
  serviceName?: string;
  product?: string;
  version?: string;
  extraInfo?: string;
  osType?: string;
  cpes: string[];
  scripts: NmapScript[];
}

export interface NmapOsClass {
  type?: string;
  vendor?: string;
  osFamily?: string;
  osGen?: string;
  accuracy?: number;
}

export interface NmapOsMatch {
  name: string;
  accuracy: number;
  osClasses: NmapOsClass[];
}

export interface NmapTraceHop {
  ttl: number;
  ipaddr: string;
  rtt?: number;
  host?: string;
}

export interface NmapHostname {
  name: string;
  type?: string;
}

export interface NmapHost {
  id: string;
  ip: string;
  ipv4?: string;
  ipv6?: string;
  mac?: string;
  vendor?: string;
  hostname?: string;
  hostnames: NmapHostname[];
  status: string;
  statusReason?: string;
  latencyMs?: number;
  osMatches: NmapOsMatch[];
  deviceType: DeviceType;
  ports: NmapPort[];
  openPortCount: number;
  hostScripts: NmapScript[];
  trace: NmapTraceHop[];
  uptimeSeconds?: number;
  lastBoot?: string;
}

export interface NmapScanMetadata {
  scanner?: string;
  args?: string;
  startStr?: string;
  version?: string;
  elapsed?: string;
  summary?: string;
  totalHostsScanned: number;
  hostsUp: number;
  hostsDown: number;
  totalOpenPorts: number;
  hasTraceData: boolean;
}

export interface ParsedNmapScan {
  metadata: NmapScanMetadata;
  hosts: NmapHost[];
}

function getAttr(el: Element | null, name: string): string | undefined {
  if (!el) return undefined;
  const val = el.getAttribute(name);
  return val !== null && val.trim() !== '' ? val.trim() : undefined;
}

function parseNumber(val: string | undefined): number | undefined {
  if (val === undefined) return undefined;
  const num = Number(val);
  return Number.isFinite(num) ? num : undefined;
}

function parseScripts(parent: Element | null, scope: 'host' | 'port', portId?: number, protocol?: string): NmapScript[] {
  if (!parent) return [];
  const scripts: NmapScript[] = [];
  const children = Array.from(parent.children).filter((c) => c.tagName.toLowerCase() === 'script');

  for (const scriptEl of children) {
    const id = getAttr(scriptEl, 'id') ?? 'unknown-script';
    let output = scriptEl.getAttribute('output') ?? '';

    // Some NSE scripts store structured data in <elem> / <table> with empty output attr
    if (!output.trim()) {
      const lines: string[] = [];
      const elems = scriptEl.querySelectorAll('elem');
      elems.forEach((el) => {
        const key = el.getAttribute('key');
        const text = el.textContent?.trim();
        if (text) {
          lines.push(key ? `${key}: ${text}` : text);
        }
      });
      output = lines.join('\n');
    }

    scripts.push({
      id,
      output: output.replace(/^\n+/, '').trimEnd(),
      scope,
      portId,
      protocol,
    });
  }

  return scripts;
}

function detectDeviceType(
  osMatches: NmapOsMatch[],
  ports: NmapPort[],
  vendor?: string,
  hostname?: string
): DeviceType {
  const osText = osMatches
    .flatMap((m) => [
      m.name,
      ...m.osClasses.flatMap((c) => [c.type ?? '', c.vendor ?? '', c.osFamily ?? '']),
    ])
    .join(' ')
    .toLowerCase();

  const osTypes = osMatches
    .flatMap((m) => m.osClasses.map((c) => (c.type ?? '').toLowerCase()))
    .filter(Boolean);

  const vendorLower = (vendor ?? '').toLowerCase();
  const hostnameLower = (hostname ?? '').toLowerCase();
  const portServicesText = ports
    .map((p) => `${p.serviceName ?? ''} ${p.product ?? ''} ${p.osType ?? ''} ${p.extraInfo ?? ''}`)
    .join(' ')
    .toLowerCase();

  // 1. Router / Network infrastructure checks
  const routerTypeKeywords = ['router', 'switch', 'firewall', 'wap', 'bridge', 'load balancer', 'broadband'];
  const routerVendorKeywords = [
    'cisco',
    'ubiquiti',
    'mikrotik',
    'juniper',
    'pfsense',
    'opnsense',
    'edgeos',
    'routeros',
    'fortinet',
    'fortigate',
    'palo alto',
    'openwrt',
    'dd-wrt',
    'vyos',
    'arista',
    'meraki',
  ];

  if (
    osTypes.some((t) => routerTypeKeywords.some((k) => t.includes(k))) ||
    routerVendorKeywords.some((k) => osText.includes(k))
  ) {
    return 'router';
  }

  // 2. IoT / Embedded appliance checks
  const iotTypeKeywords = ['webcam', 'printer', 'media device', 'power-device', 'voip', 'specialized', 'iot'];
  const iotKeywords = [
    'hikvision',
    'dahua',
    'axis',
    'espressif',
    'philips hue',
    'sonos',
    'wyze',
    'reolink',
    'ring',
    'nest',
    'shelly',
    'tuya',
    'ipcam',
    'camera',
    'thermostat',
  ];

  if (
    osTypes.some((t) => iotTypeKeywords.some((k) => t.includes(k))) ||
    iotKeywords.some((k) => osText.includes(k) || vendorLower.includes(k) || portServicesText.includes(k))
  ) {
    return 'iot';
  }

  // 3. Windows checks from OS detection
  if (osText.includes('windows') || osText.includes('microsoft')) {
    return 'windows';
  }

  // 4. Linux / Unix checks from OS detection
  const linuxKeywords = [
    'linux',
    'ubuntu',
    'debian',
    'centos',
    'red hat',
    'rhel',
    'fedora',
    'alpine',
    'arch',
    'suse',
    'freebsd',
    'openbsd',
    'netbsd',
    'unix',
    'mac os',
    'macos',
    'darwin',
  ];
  if (linuxKeywords.some((k) => osText.includes(k))) {
    return 'linux';
  }

  // 5. Fallback heuristics when -O OS detection was not performed
  if (
    routerVendorKeywords.some((k) => vendorLower.includes(k)) ||
    /^(gw|rtr|router|fw|firewall|sw|switch)[-._0-9]/.test(hostnameLower)
  ) {
    return 'router';
  }

  if (
    ports.some((p) => p.portId === 554 || p.serviceName === 'rtsp') ||
    /(cam|iot|sensor|printer|thermostat|hub)/.test(hostnameLower)
  ) {
    return 'iot';
  }

  const openPortNumbers = new Set(ports.filter((p) => p.state === 'open').map((p) => p.portId));
  if (
    portServicesText.includes('windows') ||
    portServicesText.includes('microsoft') ||
    portServicesText.includes('iis') ||
    openPortNumbers.has(3389) ||
    (openPortNumbers.has(445) && (openPortNumbers.has(135) || openPortNumbers.has(88) || openPortNumbers.has(389)))
  ) {
    return 'windows';
  }

  if (
    linuxKeywords.some((k) => portServicesText.includes(k)) ||
    portServicesText.includes('openssh') ||
    portServicesText.includes('nginx') ||
    portServicesText.includes('apache')
  ) {
    return 'linux';
  }

  return 'unknown';
}

export function getIpv4Subnet24(ip: string): string | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  const nums = parts.map((p) => Number(p));
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  return `${parts[0]}.${parts[1]}.${parts[2]}.0/24`;
}

export function parseNmapXml(xmlString: string): ParsedNmapScan {
  const trimmed = xmlString.trim();
  if (!trimmed) {
    throw new Error('The uploaded file is empty.');
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(trimmed, 'application/xml');

  const parserError = doc.querySelector('parsererror');
  if (parserError) {
    const detail = parserError.textContent?.split('\n')[0]?.trim() || 'Malformed XML document';
    throw new Error(`Invalid XML file: ${detail}`);
  }

  const root = doc.documentElement;
  if (!root || root.tagName.toLowerCase() !== 'nmaprun') {
    throw new Error('Not a valid Nmap XML file (missing <nmaprun> root element).');
  }

  const hostElements = Array.from(root.querySelectorAll(':scope > host'));
  const upHosts: NmapHost[] = [];
  let downCount = 0;
  let totalOpenPorts = 0;
  let hasTraceData = false;

  hostElements.forEach((hostEl, idx) => {
    const statusEl = hostEl.querySelector(':scope > status');
    const status = getAttr(statusEl, 'state') ?? 'unknown';
    const statusReason = getAttr(statusEl, 'reason');

    if (status !== 'up') {
      downCount += 1;
      return;
    }

    // Addresses
    const addressEls = Array.from(hostEl.querySelectorAll(':scope > address'));
    let ipv4: string | undefined;
    let ipv6: string | undefined;
    let mac: string | undefined;
    let vendor: string | undefined;

    for (const addrEl of addressEls) {
      const addr = getAttr(addrEl, 'addr');
      const addrType = getAttr(addrEl, 'addrtype')?.toLowerCase();
      if (!addr) continue;

      if (addrType === 'ipv4' && !ipv4) {
        ipv4 = addr;
      } else if (addrType === 'ipv6' && !ipv6) {
        ipv6 = addr;
      } else if (addrType === 'mac' && !mac) {
        mac = addr;
        vendor = getAttr(addrEl, 'vendor');
      }
    }

    const ip = ipv4 ?? ipv6 ?? `unknown-host-${idx + 1}`;

    // Hostnames
    const hostnameEls = Array.from(hostEl.querySelectorAll(':scope > hostnames > hostname'));
    const hostnames: NmapHostname[] = [];
    const seenHostnames = new Set<string>();
    for (const hnEl of hostnameEls) {
      const name = getAttr(hnEl, 'name');
      if (name && !seenHostnames.has(name)) {
        seenHostnames.add(name);
        hostnames.push({
          name,
          type: getAttr(hnEl, 'type'),
        });
      }
    }
    const primaryHostname =
      hostnames.find((h) => h.type === 'PTR')?.name ??
      hostnames.find((h) => h.type === 'user')?.name ??
      hostnames[0]?.name;

    // Latency (<times srtt="..." /> in microseconds)
    const timesEl = hostEl.querySelector(':scope > times');
    const srttRaw = parseNumber(getAttr(timesEl, 'srtt'));
    const latencyMs = srttRaw !== undefined ? Number((srttRaw / 1000).toFixed(2)) : undefined;

    // Uptime
    const uptimeEl = hostEl.querySelector(':scope > uptime');
    const uptimeSeconds = parseNumber(getAttr(uptimeEl, 'seconds'));
    const lastBoot = getAttr(uptimeEl, 'lastboot');

    // OS Matches
    const osMatchEls = Array.from(hostEl.querySelectorAll(':scope > os > osmatch'));
    const osMatches: NmapOsMatch[] = osMatchEls
      .map((matchEl) => {
        const name = getAttr(matchEl, 'name') ?? 'Unknown OS';
        const accuracy = parseNumber(getAttr(matchEl, 'accuracy')) ?? 0;
        const osClasses: NmapOsClass[] = Array.from(matchEl.querySelectorAll(':scope > osclass')).map(
          (clsEl) => ({
            type: getAttr(clsEl, 'type'),
            vendor: getAttr(clsEl, 'vendor'),
            osFamily: getAttr(clsEl, 'osfamily'),
            osGen: getAttr(clsEl, 'osgen'),
            accuracy: parseNumber(getAttr(clsEl, 'accuracy')),
          })
        );
        return { name, accuracy, osClasses };
      })
      .sort((a, b) => b.accuracy - a.accuracy);

    // Ports
    const portEls = Array.from(hostEl.querySelectorAll(':scope > ports > port'));
    const ports: NmapPort[] = portEls.map((portEl) => {
      const portId = parseNumber(getAttr(portEl, 'portid')) ?? 0;
      const protocol = getAttr(portEl, 'protocol') ?? 'tcp';
      const stateEl = portEl.querySelector(':scope > state');
      const state = getAttr(stateEl, 'state') ?? 'unknown';
      const stateReason = getAttr(stateEl, 'reason');

      const serviceEl = portEl.querySelector(':scope > service');
      const serviceName = getAttr(serviceEl, 'name');
      const product = getAttr(serviceEl, 'product');
      const version = getAttr(serviceEl, 'version');
      const extraInfo = getAttr(serviceEl, 'extrainfo');
      const osType = getAttr(serviceEl, 'ostype');

      const cpes = Array.from(portEl.querySelectorAll(':scope > service > cpe'))
        .map((c) => c.textContent?.trim())
        .filter((c): c is string => Boolean(c));

      const scripts = parseScripts(portEl, 'port', portId, protocol);

      return {
        portId,
        protocol,
        state,
        stateReason,
        serviceName,
        product,
        version,
        extraInfo,
        osType,
        cpes,
        scripts,
      };
    });

    ports.sort((a, b) => a.portId - b.portId);

    const openPortCount = ports.filter((p) => p.state === 'open' || p.state === 'open|filtered').length;
    totalOpenPorts += openPortCount;

    // Host-level NSE scripts
    const hostscriptEl = hostEl.querySelector(':scope > hostscript');
    const hostScripts = parseScripts(hostscriptEl, 'host');

    // Traceroute hops
    const hopEls = Array.from(hostEl.querySelectorAll(':scope > trace > hop'));
    const trace: NmapTraceHop[] = hopEls
      .map((hopEl) => ({
        ttl: parseNumber(getAttr(hopEl, 'ttl')) ?? 0,
        ipaddr: getAttr(hopEl, 'ipaddr') ?? '',
        rtt: parseNumber(getAttr(hopEl, 'rtt')),
        host: getAttr(hopEl, 'host'),
      }))
      .filter((hop) => hop.ipaddr !== '')
      .sort((a, b) => a.ttl - b.ttl);

    if (trace.length > 0) {
      hasTraceData = true;
    }

    const deviceType = detectDeviceType(osMatches, ports, vendor, primaryHostname);

    upHosts.push({
      id: `host-${ip}`,
      ip,
      ipv4,
      ipv6,
      mac,
      vendor,
      hostname: primaryHostname,
      hostnames,
      status,
      statusReason,
      latencyMs,
      osMatches,
      deviceType,
      ports,
      openPortCount,
      hostScripts,
      trace,
      uptimeSeconds,
      lastBoot,
    });
  });

  // Deduplicate host IDs in rare cases where duplicate IPs appear in an XML
  const seenIds = new Map<string, number>();
  for (const host of upHosts) {
    const count = seenIds.get(host.id) ?? 0;
    if (count > 0) {
      host.id = `${host.id}-${count + 1}`;
    }
    seenIds.set(host.id, count + 1);
  }

  const runstatsFinished = root.querySelector(':scope > runstats > finished');
  const runstatsHosts = root.querySelector(':scope > runstats > hosts');

  const hostsUpStat = parseNumber(getAttr(runstatsHosts, 'up')) ?? upHosts.length;
  const hostsDownStat = parseNumber(getAttr(runstatsHosts, 'down')) ?? downCount;
  const totalHostsStat = parseNumber(getAttr(runstatsHosts, 'total')) ?? upHosts.length + downCount;

  return {
    metadata: {
      scanner: getAttr(root, 'scanner') ?? 'nmap',
      args: getAttr(root, 'args'),
      startStr: getAttr(root, 'startstr'),
      version: getAttr(root, 'version'),
      elapsed: getAttr(runstatsFinished, 'elapsed'),
      summary: getAttr(runstatsFinished, 'summary'),
      totalHostsScanned: totalHostsStat,
      hostsUp: Math.max(upHosts.length, hostsUpStat),
      hostsDown: hostsDownStat,
      totalOpenPorts,
      hasTraceData,
    },
    hosts: upHosts,
  };
}
