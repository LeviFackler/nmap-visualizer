import { getNodesBounds, getViewportForBounds, type Node } from '@xyflow/react';
import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { NmapHost, ParsedNmapScan } from './nmapParser';

export type ExportTheme = 'print' | 'dark';

export interface CapturedMapImage {
  dataUrl: string;
  width: number;
  height: number;
}

const EXCLUDED_CLASSES = [
  'react-flow__controls',
  'react-flow__minimap',
  'react-flow__panel',
  'react-flow__attribution',
];

const FALLBACK_DIMS: Record<string, { width: number; height: number }> = {
  hostNode: { width: 292, height: 138 },
  subnetNode: { width: 232, height: 84 },
  hopNode: { width: 204, height: 74 },
};

export function formatScanDateForFilename(startStr?: string, fallbackDate = new Date()): string {
  const pad2 = (n: number) => String(n).padStart(2, '0');
  const formatDate = (d: Date) =>
    `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

  if (startStr) {
    const parsed = new Date(startStr);
    if (!Number.isNaN(parsed.getTime())) {
      return formatDate(parsed);
    }
  }
  return formatDate(fallbackDate);
}

export function buildExportFilename(
  startStr: string | undefined,
  extension: 'png' | 'pdf',
  fallbackDate = new Date()
): string {
  const datePart = formatScanDateForFilename(startStr, fallbackDate);
  return `network-map-${datePart}.${extension}`;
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

export function formatHostOpenPortsSummary(host: NmapHost): string {
  const openPorts = host.ports.filter(
    (p) => p.state === 'open' || p.state === 'open|filtered'
  );
  if (openPorts.length === 0) return 'None detected';
  return openPorts
    .map((p) =>
      p.serviceName ? `${p.portId}/${p.protocol} (${p.serviceName})` : `${p.portId}/${p.protocol}`
    )
    .join(', ');
}

export function buildHostInventoryRows(hosts: NmapHost[]): string[][] {
  const sorted = [...hosts].sort((a, b) => compareIpStrings(a.ip, b.ip));

  return sorted.map((host) => {
    const ipCell = host.ipv4 && host.ipv6 ? `${host.ipv4}\n${host.ipv6}` : host.ip;
    const hostnameCell = host.hostname ?? '—';

    let macVendorCell = '—';
    if (host.mac && host.vendor) {
      macVendorCell = `${host.mac}\n(${host.vendor})`;
    } else if (host.mac) {
      macVendorCell = host.mac;
    } else if (host.vendor) {
      macVendorCell = host.vendor;
    }

    const topOs = host.osMatches[0];
    const osCell = topOs
      ? `${topOs.name} (${topOs.accuracy}%)`
      : 'Unknown / Not detected';

    const portsCell = formatHostOpenPortsSummary(host);

    return [ipCell, hostnameCell, macVendorCell, osCell, portsCell];
  });
}

function nextTwoFrames(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => resolve());
    });
  });
}

function ensureMeasuredNodes(nodes: Node[]): Node[] {
  return nodes.map((node) => {
    if (node.measured?.width && node.measured?.height) {
      return node;
    }
    const fallback = FALLBACK_DIMS[node.type ?? 'hostNode'] ?? FALLBACK_DIMS.hostNode;
    return {
      ...node,
      measured: {
        width: node.measured?.width ?? fallback.width,
        height: node.measured?.height ?? fallback.height,
      },
    };
  });
}

export async function captureTopologyToPng(
  containerEl: HTMLElement,
  nodes: Node[],
  theme: ExportTheme,
  desiredPixelRatio = 3
): Promise<CapturedMapImage> {
  const viewportEl = containerEl.querySelector('.react-flow__viewport') as HTMLElement | null;
  if (!viewportEl) {
    throw new Error('Could not locate React Flow viewport for export.');
  }
  if (nodes.length === 0) {
    throw new Error('No nodes available to export.');
  }

  const measuredNodes = ensureMeasuredNodes(nodes);
  const bounds = getNodesBounds(measuredNodes);

  const pad = 88;
  const imageWidth = Math.max(1200, Math.ceil(bounds.width + pad * 2));
  const imageHeight = Math.max(700, Math.ceil(bounds.height + pad * 2));

  // Keep canvas area safe on very large topologies while staying razor-sharp
  const pixelRatio = imageWidth * imageHeight > 4_000_000 ? 2 : desiredPixelRatio;

  const viewport = getViewportForBounds(
    bounds,
    imageWidth,
    imageHeight,
    0.15,
    2,
    0.08
  );

  const isPrintMode = theme === 'print';
  if (isPrintMode) {
    containerEl.classList.add('export-print-mode');
    await nextTwoFrames();
  }

  try {
    const dataUrl = await toPng(viewportEl, {
      backgroundColor: isPrintMode ? '#ffffff' : '#020617',
      width: imageWidth,
      height: imageHeight,
      pixelRatio,
      style: {
        width: `${imageWidth}px`,
        height: `${imageHeight}px`,
        transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
        transformOrigin: '0 0',
      },
      filter: (domNode) => {
        if (domNode instanceof Element) {
          const classList = domNode.classList;
          if (classList && EXCLUDED_CLASSES.some((c) => classList.contains(c))) {
            return false;
          }
        }
        return true;
      },
    });

    return { dataUrl, width: imageWidth, height: imageHeight };
  } finally {
    if (isPrintMode) {
      containerEl.classList.remove('export-print-mode');
    }
  }
}

export function triggerDownload(dataUrl: string, filename: string): void {
  const link = document.createElement('a');
  link.download = filename;
  link.href = dataUrl;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export async function exportTopologyPng(
  containerEl: HTMLElement,
  nodes: Node[],
  scan: ParsedNmapScan,
  theme: ExportTheme
): Promise<string> {
  const captured = await captureTopologyToPng(containerEl, nodes, theme, 3);
  const filename = buildExportFilename(scan.metadata.startStr, 'png');
  triggerDownload(captured.dataUrl, filename);
  return filename;
}

export async function exportAuditPdf(
  containerEl: HTMLElement,
  nodes: Node[],
  scan: ParsedNmapScan,
  scanLabel: string | undefined,
  theme: ExportTheme
): Promise<string> {
  const captured = await captureTopologyToPng(containerEl, nodes, theme, 2.5);
  const filename = buildExportFilename(scan.metadata.startStr, 'pdf');

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'pt',
    format: 'a4',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 841.89 pt
  const pageHeight = doc.internal.pageSize.getHeight(); // 595.28 pt
  const marginX = 36;
  const isPrint = theme === 'print';

  // ==================== PAGE 1: NETWORK TOPOLOGY ====================
  if (!isPrint) {
    doc.setFillColor(2, 6, 23); // #020617
    doc.rect(0, 0, pageWidth, pageHeight, 'F');
  }

  // Header band
  const headerY = 28;
  const headerH = 62;
  doc.setFillColor(isPrint ? 248 : 15, isPrint ? 250 : 23, isPrint ? 252 : 42);
  doc.setDrawColor(isPrint ? 226 : 30, isPrint ? 232 : 41, isPrint ? 240 : 59);
  doc.roundedRect(marginX, headerY, pageWidth - marginX * 2, headerH, 6, 6, 'FD');

  // Accent bar on left of header
  doc.setFillColor(isPrint ? 2 : 34, isPrint ? 132 : 211, isPrint ? 199 : 238);
  doc.rect(marginX, headerY + 10, 4, headerH - 20, 'F');

  // Title & Scope metadata
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(isPrint ? 15 : 241, isPrint ? 23 : 245, isPrint ? 42 : 249);
  doc.text('Network Topology Audit Report', marginX + 16, headerY + 23);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(isPrint ? 71 : 148, isPrint ? 85 : 163, isPrint ? 105 : 184);
  const scopeText = scanLabel || 'Nmap XML Scan';
  const timestampText = scan.metadata.startStr || 'Timestamp not recorded';
  doc.text(`Scope / Source: ${scopeText}`, marginX + 16, headerY + 39);
  doc.text(`Scan Timestamp: ${timestampText}`, marginX + 16, headerY + 52);

  // Right-side summary stat pills
  const statW = 94;
  const statH = 42;
  const statY = headerY + 10;
  const stat2X = pageWidth - marginX - 12 - statW;
  const stat1X = stat2X - 10 - statW;

  const drawStatBox = (
    x: number,
    label: string,
    value: string,
    accentRgb: [number, number, number]
  ) => {
    doc.setFillColor(isPrint ? 255 : 2, isPrint ? 255 : 6, isPrint ? 255 : 23);
    doc.setDrawColor(isPrint ? 203 : 51, isPrint ? 213 : 65, isPrint ? 225 : 85);
    doc.roundedRect(x, statY, statW, statH, 5, 5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.setTextColor(accentRgb[0], accentRgb[1], accentRgb[2]);
    doc.text(value, x + statW / 2, statY + 21, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(isPrint ? 100 : 148, isPrint ? 116 : 163, isPrint ? 139 : 184);
    doc.text(label, x + statW / 2, statY + 34, { align: 'center' });
  };

  drawStatBox(
    stat1X,
    'HOSTS UP',
    String(scan.hosts.length),
    isPrint ? [4, 120, 87] : [52, 211, 153]
  );
  drawStatBox(
    stat2X,
    'OPEN PORTS',
    String(scan.metadata.totalOpenPorts),
    isPrint ? [3, 105, 161] : [34, 211, 238]
  );

  // Topology diagram frame
  const mapTop = headerY + headerH + 14;
  const legendH = 38;
  const footerReserve = 30;
  const mapFrameH = pageHeight - mapTop - legendH - footerReserve - 12;
  const mapFrameW = pageWidth - marginX * 2;

  doc.setFillColor(isPrint ? 255 : 2, isPrint ? 255 : 6, isPrint ? 255 : 23);
  doc.setDrawColor(isPrint ? 226 : 30, isPrint ? 232 : 41, isPrint ? 240 : 59);
  doc.roundedRect(marginX, mapTop, mapFrameW, mapFrameH, 6, 6, 'FD');

  const innerPad = 10;
  const availW = mapFrameW - innerPad * 2;
  const availH = mapFrameH - innerPad * 2;
  const scale = Math.min(availW / captured.width, availH / captured.height);
  const drawW = captured.width * scale;
  const drawH = captured.height * scale;
  const drawX = marginX + innerPad + (availW - drawW) / 2;
  const drawY = mapTop + innerPad + (availH - drawH) / 2;

  doc.addImage(captured.dataUrl, 'PNG', drawX, drawY, drawW, drawH, undefined, 'FAST');

  // Legend bar at bottom of Page 1
  const legendY = mapTop + mapFrameH + 10;
  doc.setFillColor(isPrint ? 248 : 15, isPrint ? 250 : 23, isPrint ? 252 : 42);
  doc.setDrawColor(isPrint ? 226 : 30, isPrint ? 232 : 41, isPrint ? 240 : 59);
  doc.roundedRect(marginX, legendY, mapFrameW, legendH, 5, 5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(isPrint ? 71 : 148, isPrint ? 85 : 163, isPrint ? 105 : 184);
  doc.text('LEGEND:', marginX + 12, legendY + 22);

  const legendItems: Array<{
    label: string;
    rgb: [number, number, number];
    kind: 'box' | 'dot' | 'line' | 'dashed';
  }> = [
    { label: 'Router / Gateway', rgb: [14, 116, 144], kind: 'box' },
    { label: 'Linux / Unix', rgb: [4, 120, 87], kind: 'box' },
    { label: 'Windows', rgb: [3, 105, 161], kind: 'box' },
    { label: 'IoT / Appliance', rgb: [180, 83, 9], kind: 'box' },
    { label: 'Unknown OS', rgb: [100, 116, 139], kind: 'box' },
    { label: 'Host Up', rgb: [16, 185, 129], kind: 'dot' },
    { label: 'Subnet Link', rgb: [71, 85, 105], kind: 'line' },
    { label: 'Traceroute Hop', rgb: [2, 132, 199], kind: 'dashed' },
  ];

  let cursorX = marginX + 64;
  const itemY = legendY + 19;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);

  for (const item of legendItems) {
    const [r, g, b] = item.rgb;
    if (item.kind === 'box') {
      doc.setFillColor(r, g, b);
      doc.roundedRect(cursorX, itemY - 5, 8, 8, 2, 2, 'F');
      cursorX += 12;
    } else if (item.kind === 'dot') {
      doc.setFillColor(r, g, b);
      doc.circle(cursorX + 4, itemY - 1, 3.5, 'F');
      cursorX += 12;
    } else if (item.kind === 'line') {
      doc.setDrawColor(r, g, b);
      doc.setLineWidth(1.5);
      doc.line(cursorX, itemY - 1, cursorX + 14, itemY - 1);
      cursorX += 18;
    } else if (item.kind === 'dashed') {
      doc.setDrawColor(r, g, b);
      doc.setLineWidth(1.5);
      doc.setLineDashPattern([3, 2], 0);
      doc.line(cursorX, itemY - 1, cursorX + 14, itemY - 1);
      doc.setLineDashPattern([], 0);
      cursorX += 18;
    }

    doc.setTextColor(isPrint ? 51 : 203, isPrint ? 65 : 213, isPrint ? 85 : 225);
    doc.text(item.label, cursorX, itemY + 2);
    cursorX += doc.getTextWidth(item.label) + 18;
  }

  // ==================== PAGE 2+: HOST INVENTORY APPENDIX ====================
  doc.addPage('a4', 'landscape');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42);
  doc.text('Host Inventory Appendix', marginX, 40);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `${scan.hosts.length} discovered hosts (status="up")  ·  ${scan.metadata.totalOpenPorts} total open ports  ·  Source: ${scopeText}`,
    marginX,
    55
  );

  const inventoryRows = buildHostInventoryRows(scan.hosts);

  autoTable(doc, {
    startY: 68,
    margin: { left: marginX, right: marginX, bottom: 38 },
    head: [['IP Address', 'Hostname', 'MAC & Vendor', 'Top OS Guess', 'Open Ports & Services']],
    body: inventoryRows,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      cellPadding: 6,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.5,
      valign: 'top',
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [248, 250, 252],
      fontStyle: 'bold',
      fontSize: 8.5,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 128, font: 'courier', fontStyle: 'bold', fontSize: 8 },
      1: { cellWidth: 120 },
      2: { cellWidth: 140 },
      3: { cellWidth: 150 },
      4: { cellWidth: 'auto', font: 'courier', fontSize: 8 },
    },
  });

  // Add consistent page footers across all pages
  const totalPages = doc.getNumberOfPages();
  const reportDate = formatScanDateForFilename(scan.metadata.startStr);

  for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
    doc.setPage(pageNum);
    const darkFooter = pageNum === 1 && !isPrint;

    doc.setDrawColor(darkFooter ? 30 : 226, darkFooter ? 41 : 232, darkFooter ? 59 : 240);
    doc.setLineWidth(0.5);
    doc.line(marginX, pageHeight - 24, pageWidth - marginX, pageHeight - 24);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(darkFooter ? 100 : 100, darkFooter ? 116 : 116, darkFooter ? 139 : 139);
    doc.text(
      `NetMap // XML Audit Export  ·  Scan Date: ${reportDate}`,
      marginX,
      pageHeight - 12
    );
    doc.text(
      `Page ${pageNum} of ${totalPages}`,
      pageWidth - marginX,
      pageHeight - 12,
      { align: 'right' }
    );
  }

  doc.save(filename);
  return filename;
}
