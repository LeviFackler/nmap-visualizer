import type { NmapHost } from './nmapParser';
import type { HostAnnotation } from './annotations';

export type GroupingMode = 'role' | 'os' | 'flat';

export type DeviceRoleCategory =
  | 'infrastructure'
  | 'servers'
  | 'workstations'
  | 'printers_iot'
  | 'other';

export type OsFamilyCategory =
  | 'network_os'
  | 'windows'
  | 'linux_unix'
  | 'macos'
  | 'unknown';

export type HostCategoryKey = DeviceRoleCategory | OsFamilyCategory;

export interface CategoryMeta {
  key: HostCategoryKey;
  label: string;
  shortLabel: string;
  order: number;
  headerBg: string;
  headerBorder: string;
  headerText: string;
  badgeBg: string;
  badgeText: string;
  containerBorder: string;
  minimapColor: string;
  pdfRgb: [number, number, number];
}

export const ROLE_CATEGORIES: Record<DeviceRoleCategory, CategoryMeta> = {
  infrastructure: {
    key: 'infrastructure',
    label: 'Network Infrastructure',
    shortLabel: 'Infrastructure',
    order: 0,
    headerBg: 'bg-cyan-500/12',
    headerBorder: 'border-cyan-500/35',
    headerText: 'text-cyan-200',
    badgeBg: 'bg-cyan-500/20',
    badgeText: 'text-cyan-300',
    containerBorder: 'border-cyan-500/30',
    minimapColor: '#22d3ee',
    pdfRgb: [14, 116, 144],
  },
  servers: {
    key: 'servers',
    label: 'Servers',
    shortLabel: 'Servers',
    order: 1,
    headerBg: 'bg-emerald-500/12',
    headerBorder: 'border-emerald-500/35',
    headerText: 'text-emerald-200',
    badgeBg: 'bg-emerald-500/20',
    badgeText: 'text-emerald-300',
    containerBorder: 'border-emerald-500/30',
    minimapColor: '#34d399',
    pdfRgb: [4, 120, 87],
  },
  workstations: {
    key: 'workstations',
    label: 'Workstations',
    shortLabel: 'Workstations',
    order: 2,
    headerBg: 'bg-sky-500/12',
    headerBorder: 'border-sky-500/35',
    headerText: 'text-sky-200',
    badgeBg: 'bg-sky-500/20',
    badgeText: 'text-sky-300',
    containerBorder: 'border-sky-500/30',
    minimapColor: '#38bdf8',
    pdfRgb: [3, 105, 161],
  },
  printers_iot: {
    key: 'printers_iot',
    label: 'Printers & IoT',
    shortLabel: 'Printers & IoT',
    order: 3,
    headerBg: 'bg-amber-500/12',
    headerBorder: 'border-amber-500/35',
    headerText: 'text-amber-200',
    badgeBg: 'bg-amber-500/20',
    badgeText: 'text-amber-300',
    containerBorder: 'border-amber-500/30',
    minimapColor: '#fbbf24',
    pdfRgb: [180, 83, 9],
  },
  other: {
    key: 'other',
    label: 'Unclassified / Other',
    shortLabel: 'Other',
    order: 4,
    headerBg: 'bg-slate-500/15',
    headerBorder: 'border-slate-600/50',
    headerText: 'text-slate-200',
    badgeBg: 'bg-slate-700/80',
    badgeText: 'text-slate-300',
    containerBorder: 'border-slate-700/60',
    minimapColor: '#94a3b8',
    pdfRgb: [100, 116, 139],
  },
};

export const OS_CATEGORIES: Record<OsFamilyCategory, CategoryMeta> = {
  network_os: {
    key: 'network_os',
    label: 'Network OS',
    shortLabel: 'Network OS',
    order: 0,
    headerBg: 'bg-cyan-500/12',
    headerBorder: 'border-cyan-500/35',
    headerText: 'text-cyan-200',
    badgeBg: 'bg-cyan-500/20',
    badgeText: 'text-cyan-300',
    containerBorder: 'border-cyan-500/30',
    minimapColor: '#22d3ee',
    pdfRgb: [14, 116, 144],
  },
  windows: {
    key: 'windows',
    label: 'Windows',
    shortLabel: 'Windows',
    order: 1,
    headerBg: 'bg-sky-500/12',
    headerBorder: 'border-sky-500/35',
    headerText: 'text-sky-200',
    badgeBg: 'bg-sky-500/20',
    badgeText: 'text-sky-300',
    containerBorder: 'border-sky-500/30',
    minimapColor: '#38bdf8',
    pdfRgb: [3, 105, 161],
  },
  linux_unix: {
    key: 'linux_unix',
    label: 'Linux / Unix',
    shortLabel: 'Linux / Unix',
    order: 2,
    headerBg: 'bg-emerald-500/12',
    headerBorder: 'border-emerald-500/35',
    headerText: 'text-emerald-200',
    badgeBg: 'bg-emerald-500/20',
    badgeText: 'text-emerald-300',
    containerBorder: 'border-emerald-500/30',
    minimapColor: '#34d399',
    pdfRgb: [4, 120, 87],
  },
  macos: {
    key: 'macos',
    label: 'macOS',
    shortLabel: 'macOS',
    order: 3,
    headerBg: 'bg-violet-500/12',
    headerBorder: 'border-violet-500/35',
    headerText: 'text-violet-200',
    badgeBg: 'bg-violet-500/20',
    badgeText: 'text-violet-300',
    containerBorder: 'border-violet-500/30',
    minimapColor: '#a78bfa',
    pdfRgb: [109, 40, 217],
  },
  unknown: {
    key: 'unknown',
    label: 'Unknown OS',
    shortLabel: 'Unknown',
    order: 4,
    headerBg: 'bg-slate-500/15',
    headerBorder: 'border-slate-600/50',
    headerText: 'text-slate-200',
    badgeBg: 'bg-slate-700/80',
    badgeText: 'text-slate-300',
    containerBorder: 'border-slate-700/60',
    minimapColor: '#94a3b8',
    pdfRgb: [100, 116, 139],
  },
};

const INFRA_VENDORS = [
  'cisco',
  'fortinet',
  'juniper',
  'ubiquiti',
  'aruba',
  'meraki',
  'palo alto',
  'mikrotik',
  'arista',
  'sonicwall',
  'watchguard',
  'ruckus',
  'sophos',
  'netgear',
  'tp-link',
];

const INFRA_OS_KEYWORDS = [
  'cisco ios',
  'ios-xe',
  'nx-os',
  'fortios',
  'fortigate',
  'junos',
  'edgeos',
  'unifi',
  'routeros',
  'pan-os',
  'arubaos',
  'pfsense',
  'opnsense',
  'openwrt',
  'dd-wrt',
  'vyos',
  'meraki',
];

const INFRA_OS_TYPES = ['router', 'switch', 'firewall', 'wap', 'bridge', 'load balancer', 'broadband'];

const INFRA_PORTS = new Set([22, 23, 161, 443, 8443, 179, 500]);

const PRINTER_IOT_VENDORS = [
  'xerox',
  'canon',
  'brother',
  'epson',
  'ricoh',
  'lexmark',
  'kyocera',
  'konica',
  'axis',
  'hikvision',
  'dahua',
  'espressif',
  'sonos',
  'philips',
  'shelly',
  'ring',
  'wyze',
  'reolink',
  'nest',
  'zebra',
];

const PRINTER_IOT_OS_TYPES = ['printer', 'webcam', 'media device', 'power-device', 'voip', 'specialized', 'iot'];

const SERVER_PORTS = new Set([
  53, 80, 88, 389, 443, 636, 1433, 3268, 3306, 5432, 6379, 8080, 9090, 27017, 25, 143, 993, 2049,
]);

function getOpenPortSet(host: NmapHost): Set<number> {
  return new Set(
    host.ports
      .filter((p) => p.state === 'open' || p.state === 'open|filtered')
      .map((p) => p.portId)
  );
}

function collectHostText(host: NmapHost) {
  const osText = host.osMatches
    .flatMap((m) => [
      m.name,
      ...m.osClasses.flatMap((c) => [c.type ?? '', c.vendor ?? '', c.osFamily ?? '', c.osGen ?? '']),
    ])
    .join(' ')
    .toLowerCase();

  const osTypes = host.osMatches
    .flatMap((m) => m.osClasses.map((c) => (c.type ?? '').toLowerCase()))
    .filter(Boolean);

  const vendorLower = (host.vendor ?? '').toLowerCase();
  const hostnameLower = (host.hostname ?? '').toLowerCase();
  const servicesText = host.ports
    .map((p) => `${p.serviceName ?? ''} ${p.product ?? ''} ${p.osType ?? ''} ${p.extraInfo ?? ''}`)
    .join(' ')
    .toLowerCase();

  return { osText, osTypes, vendorLower, hostnameLower, servicesText };
}

export function classifyByDeviceRole(host: NmapHost): DeviceRoleCategory {
  const openPorts = getOpenPortSet(host);
  const { osText, osTypes, vendorLower, hostnameLower, servicesText } = collectHostText(host);

  // 1. Network Infrastructure (Routers, Firewalls, Switches, APs)
  const hasInfraPort = Array.from(openPorts).some((p) => INFRA_PORTS.has(p));
  const isInfraVendor = INFRA_VENDORS.some((v) => vendorLower.includes(v));
  const isInfraOs =
    INFRA_OS_TYPES.some((t) => osTypes.some((ot) => ot.includes(t))) ||
    INFRA_OS_KEYWORDS.some((k) => osText.includes(k) || servicesText.includes(k));
  const isInfraHostname = /^(gw|rtr|router|fw|firewall|sw|switch|ap|wap|wlc|core)[-._0-9]/.test(
    hostnameLower
  );

  if (
    host.deviceType === 'router' ||
    isInfraOs ||
    (isInfraVendor && (hasInfraPort || openPorts.size === 0 || isInfraHostname)) ||
    (isInfraHostname && hasInfraPort)
  ) {
    return 'infrastructure';
  }

  // 2. Printers & IoT
  const port9100 = host.ports.find((p) => p.portId === 9100 && p.state.startsWith('open'));
  const isPrometheus9100 = Boolean(
    port9100 &&
      /(prometheus|node exporter)/i.test(
        `${port9100.product ?? ''} ${port9100.extraInfo ?? ''}`
      )
  );
  const hasPrinterOrRtspPort =
    openPorts.has(515) ||
    openPorts.has(631) ||
    openPorts.has(554) ||
    (Boolean(port9100) && !isPrometheus9100);

  const isPrinterIotVendor = PRINTER_IOT_VENDORS.some((v) => vendorLower.includes(v));
  const isHpPrinter =
    (vendorLower.includes('hewlett') || vendorLower.includes('hp ')) &&
    (hasPrinterOrRtspPort ||
      osText.includes('printer') ||
      osText.includes('jetdirect') ||
      hostnameLower.includes('prn') ||
      hostnameLower.includes('print'));
  const isPrinterIotOs =
    PRINTER_IOT_OS_TYPES.some((t) => osTypes.some((ot) => ot.includes(t))) ||
    /(printer|jetdirect|laserjet|officejet|camera|ipcam|hikvision|axis|embedded|iot|thermostat)/.test(
      osText
    );
  const isPrinterIotHostname = /(prn|print|mfp|cam|iot|sensor|badge|tv|display)/.test(
    hostnameLower
  );

  if (
    host.deviceType === 'iot' ||
    hasPrinterOrRtspPort ||
    isPrinterIotOs ||
    isPrinterIotVendor ||
    isHpPrinter ||
    isPrinterIotHostname
  ) {
    return 'printers_iot';
  }

  // 3. Servers
  const isDesktopOs =
    /(windows\s*(10|11|7|8|8\.1|vista|xp)|mac\s*os|macos|darwin|ubuntu desktop|fedora workstation|linux mint|pop!_os|manjaro)/.test(
      osText
    );
  const isServerOs =
    /(windows server|server 20\d\d|ubuntu.*lts|debian|centos|red hat|rhel|rocky|almalinux|vmware esxi|esxi|proxmox|freebsd|openbsd|solaris)/.test(
      osText
    ) && !isDesktopOs;
  const hasServerPort =
    Array.from(openPorts).some((p) => SERVER_PORTS.has(p)) ||
    (openPorts.has(445) && openPorts.has(3389)) ||
    isPrometheus9100;
  const isServerHostname = /^(srv|web|app|db|sql|dc|ad|mail|mx|dns|ntp|api|k8s|prod|mon|bastion|proxy|files?|nas)[-._0-9]/.test(
    hostnameLower
  );

  if (isServerOs || hasServerPort || isServerHostname) {
    return 'servers';
  }

  // 4. Workstations
  const isWorkstationHostname = /^(ws|wkstn|pc|lt|laptop|desk|desktop|macbook|imac|mbp|workstation|eng|corp-pc|win1[01])[-._0-9]/.test(
    hostnameLower
  );
  const isAppleClient =
    vendorLower.includes('apple') && !isServerOs && !hasServerPort;
  const hasWorkstationPortsOnly =
    (openPorts.has(445) || openPorts.has(135) || openPorts.has(3389) || openPorts.has(5900) || openPorts.has(5353)) &&
    !hasServerPort;

  if (isDesktopOs || isWorkstationHostname || isAppleClient || hasWorkstationPortsOnly) {
    return 'workstations';
  }

  return 'other';
}

export function classifyByOsFamily(host: NmapHost): OsFamilyCategory {
  const { osText, osTypes, vendorLower, servicesText } = collectHostText(host);

  // 1. Network OS
  if (
    host.deviceType === 'router' ||
    INFRA_OS_TYPES.some((t) => osTypes.some((ot) => ot.includes(t))) ||
    INFRA_OS_KEYWORDS.some((k) => osText.includes(k) || servicesText.includes(k))
  ) {
    return 'network_os';
  }

  // 2. macOS
  if (
    /(mac\s*os|macos|os\s*x|darwin)/.test(osText) ||
    /(mac\s*os|macos|darwin|apple)/.test(servicesText) ||
    (vendorLower.includes('apple') && !osText.includes('windows') && !osText.includes('linux'))
  ) {
    return 'macos';
  }

  // 3. Windows
  if (
    host.deviceType === 'windows' ||
    osText.includes('windows') ||
    osText.includes('microsoft') ||
    servicesText.includes('windows') ||
    servicesText.includes('microsoft')
  ) {
    return 'windows';
  }

  // 4. Linux / Unix
  if (
    host.deviceType === 'linux' ||
    /(linux|ubuntu|debian|centos|red hat|rhel|fedora|rocky|alma|alpine|suse|arch|freebsd|openbsd|netbsd|unix|solaris|esxi)/.test(
      osText
    ) ||
    /(linux|ubuntu|debian|openssh|nginx|apache)/.test(servicesText)
  ) {
    return 'linux_unix';
  }

  return 'unknown';
}

export function classifyHost(host: NmapHost, mode: GroupingMode): CategoryMeta {
  if (mode === 'os') {
    return OS_CATEGORIES[classifyByOsFamily(host)];
  }
  return ROLE_CATEGORIES[classifyByDeviceRole(host)];
}

export function getCategoriesForMode(mode: GroupingMode): CategoryMeta[] {
  const source = mode === 'os' ? OS_CATEGORIES : ROLE_CATEGORIES;
  return Object.values(source).sort((a, b) => a.order - b.order);
}

export function getOverrideValueForCategory(category: CategoryMeta): string {
  if (category.key === 'other') return 'Unclassified';
  return category.label;
}

export function resolveCategoryOverride(
  override: string | undefined,
  mode: GroupingMode
): CategoryMeta | null {
  if (!override || !override.trim()) return null;
  const normalized = override.trim().toLowerCase();
  const categories = getCategoriesForMode(mode);

  for (const cat of categories) {
    if (
      cat.key.toLowerCase() === normalized ||
      cat.label.toLowerCase() === normalized ||
      cat.shortLabel.toLowerCase() === normalized
    ) {
      return cat;
    }
  }

  // Friendly aliases (e.g. "Unclassified" -> other)
  if (mode !== 'os') {
    if (normalized === 'unclassified' || normalized === 'unclassified / other') {
      return ROLE_CATEGORIES.other;
    }
    if (normalized === 'printers' || normalized === 'iot') {
      return ROLE_CATEGORIES.printers_iot;
    }
  } else {
    if (normalized === 'linux' || normalized === 'unix') {
      return OS_CATEGORIES.linux_unix;
    }
    if (normalized === 'unknown') {
      return OS_CATEGORIES.unknown;
    }
  }

  return null;
}

export function classifyHostWithOverride(
  host: NmapHost,
  mode: GroupingMode,
  annotation?: HostAnnotation
): { category: CategoryMeta; autoCategory: CategoryMeta; isOverridden: boolean } {
  const autoCategory = classifyHost(host, mode);
  const overrideCat = resolveCategoryOverride(annotation?.categoryOverride, mode);
  if (overrideCat) {
    return {
      category: overrideCat,
      autoCategory,
      isOverridden: overrideCat.key !== autoCategory.key || Boolean(annotation?.categoryOverride),
    };
  }
  return {
    category: autoCategory,
    autoCategory,
    isOverridden: false,
  };
}
