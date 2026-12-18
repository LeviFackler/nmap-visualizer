import type { NmapHost } from './nmapParser';
import type { HostAnnotation } from './annotations';

export interface HostSearchMatch {
  matches: boolean;
  matchedPortIds: number[];
  reasons: string[];
}

export function matchHostQuery(
  host: NmapHost,
  rawQuery: string,
  annotation?: HostAnnotation
): HostSearchMatch {
  const query = rawQuery.trim().toLowerCase();
  if (!query) {
    return { matches: true, matchedPortIds: [], reasons: [] };
  }

  const reasons: string[] = [];
  const matchedPortIds: number[] = [];

  if (annotation?.customName?.toLowerCase().includes(query)) {
    reasons.push('Custom Name');
  }

  if (annotation?.notes?.toLowerCase().includes(query)) {
    reasons.push('Notes');
  }

  if (annotation?.categoryOverride?.toLowerCase().includes(query)) {
    reasons.push('Category');
  }

  if (
    host.ip.toLowerCase().includes(query) ||
    host.ipv4?.toLowerCase().includes(query) ||
    host.ipv6?.toLowerCase().includes(query)
  ) {
    reasons.push('IP');
  }

  if (
    host.hostname?.toLowerCase().includes(query) ||
    host.hostnames.some((h) => h.name.toLowerCase().includes(query))
  ) {
    reasons.push('Hostname');
  }

  if (host.mac?.toLowerCase().includes(query) || host.vendor?.toLowerCase().includes(query)) {
    reasons.push('Hardware');
  }

  if (
    host.deviceType.toLowerCase().includes(query) ||
    host.osMatches.some((os) => os.name.toLowerCase().includes(query))
  ) {
    reasons.push('OS');
  }

  for (const port of host.ports) {
    const portStr = String(port.portId);
    const portProto = `${port.portId}/${port.protocol}`.toLowerCase();
    const serviceMatch =
      portStr === query ||
      portStr.includes(query) ||
      portProto.includes(query) ||
      (port.serviceName?.toLowerCase().includes(query) ?? false) ||
      (port.product?.toLowerCase().includes(query) ?? false) ||
      (port.version?.toLowerCase().includes(query) ?? false) ||
      (port.extraInfo?.toLowerCase().includes(query) ?? false) ||
      port.scripts.some((s) => s.id.toLowerCase().includes(query));

    if (serviceMatch) {
      matchedPortIds.push(port.portId);
    }
  }

  if (matchedPortIds.length > 0) {
    reasons.push(`Port ${matchedPortIds.slice(0, 2).join(', ')}`);
  }

  if (host.hostScripts.some((s) => s.id.toLowerCase().includes(query))) {
    reasons.push('NSE Script');
  }

  return {
    matches: reasons.length > 0,
    matchedPortIds,
    reasons,
  };
}
