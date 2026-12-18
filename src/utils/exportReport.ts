import { getNodesBounds, getViewportForBounds, type Node } from '@xyflow/react';
import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { NmapHost, ParsedNmapScan } from './nmapParser';
import {
  classifyHostWithOverride,
  getCategoriesForMode,
  type GroupingMode,
} from './hostClassifier';
import type { HostAnnotationsMap } from './annotations';
import { getSubnetLabel } from './graphLayout';

export type ExportTheme = 'print' | 'dark';

export interface PdfExportOptions {
  groupingMode?: GroupingMode;
  annotations?: HostAnnotationsMap;
  onlyHostsWithNotes?: boolean;
  customFilename?: string;
  saveBlob?: (blob: Blob, filename: string) => Promise<boolean>;
}

export interface CapturedMapImage {
  dataUrl: string;
  width: number;
  height: number;
}

export interface DocumentationEntry {
  ip: string;
  deviceName: string;
  categoryLabel: string;
  notes: string;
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
  groupNode: { width: 320, height: 180 },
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

function sortHostsByCategoryAndIp(
  hosts: NmapHost[],
  groupingMode: GroupingMode,
  annotations: HostAnnotationsMap
) {
  const decorated = hosts.map((host) => {
    const ann = annotations[host.ip];
    if (groupingMode === 'flat') {
      const subnet = getSubnetLabel(host.ip);
      return {
        host,
        ann,
        sortOrder: 0,
        categoryLabel: subnet,
        fullCategoryLabel: subnet,
      };
    }
    const cat = classifyHostWithOverride(host, groupingMode, ann).category;
    return {
      host,
      ann,
      sortOrder: cat.order,
      categoryLabel: cat.shortLabel,
      fullCategoryLabel: cat.label,
    };
  });

  decorated.sort((a, b) => {
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    const catCmp = a.categoryLabel.localeCompare(b.categoryLabel);
    if (catCmp !== 0) return catCmp;
    return compareIpStrings(a.host.ip, b.host.ip);
  });

  return decorated;
}

/**
 * Builds rows for Appendix A: Host Inventory.
 * Keeps long notes out of the main inventory table so Open Ports & Services stays roomy,
 * showing a clean "Documented" indicator when notes or custom documentation exist.
 */
export function buildHostInventoryRows(
  hosts: NmapHost[],
  groupingMode: GroupingMode = 'role',
  annotations: HostAnnotationsMap = {}
): string[][] {
  const sorted = sortHostsByCategoryAndIp(hosts, groupingMode, annotations);

  return sorted.map(({ host, ann, categoryLabel }) => {
    const ipCell = host.ipv4 && host.ipv6 ? `${host.ipv4}\n${host.ipv6}` : host.ip;
    const customName = ann?.customName?.trim();
    let nameHostCell = host.hostname ?? '—';
    if (customName && host.hostname) {
      nameHostCell = `${customName}\n(${host.hostname})`;
    } else if (customName) {
      nameHostCell = customName;
    }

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
    const hasNotes = Boolean(ann?.notes?.trim());
    const docsCell = hasNotes ? 'Documented' : '—';

    return [
      categoryLabel,
      ipCell,
      nameHostCell,
      macVendorCell,
      osCell,
      portsCell,
      docsCell,
    ];
  });
}

/**
 * Counts hosts that have either a custom name or auditor notes entered.
 */
export function countDocumentedHosts(
  hosts: NmapHost[],
  annotations: HostAnnotationsMap
): number {
  return hosts.filter((h) => {
    const ann = annotations[h.ip];
    return Boolean(ann?.customName?.trim() || ann?.notes?.trim());
  }).length;
}

/**
 * Builds sorted entries for Appendix B: Device Documentation & Auditor Notes.
 * Preserves line breaks inside multi-line notes without truncation.
 */
export function buildDocumentationEntries(
  hosts: NmapHost[],
  groupingMode: GroupingMode = 'role',
  annotations: HostAnnotationsMap = {},
  onlyHostsWithNotes = true
): DocumentationEntry[] {
  const sorted = sortHostsByCategoryAndIp(hosts, groupingMode, annotations);
  const entries: DocumentationEntry[] = [];

  for (const { host, ann, fullCategoryLabel } of sorted) {
    const rawNotes = ann?.notes?.replace(/\r\n/g, '\n').trim() ?? '';
    const customName = ann?.customName?.trim() ?? '';

    const shouldInclude = onlyHostsWithNotes
      ? rawNotes.length > 0
      : rawNotes.length > 0 || customName.length > 0;

    if (!shouldInclude) continue;

    const deviceName = customName || host.hostname || 'Unresolved Host';
    entries.push({
      ip: host.ip,
      deviceName,
      categoryLabel: fullCategoryLabel,
      notes: rawNotes || '—',
    });
  }

  return entries;
}

function nextTwoFrames(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => resolve());
    });
  });
}

function ensureMeasuredTopLevelNodes(nodes: Node[]): Node[] {
  const topLevel = nodes.filter((n) => !n.parentId);
  const source = topLevel.length > 0 ? topLevel : nodes;

  return source.map((node) => {
    const styleW = typeof node.style?.width === 'number' ? node.style.width : undefined;
    const styleH = typeof node.style?.height === 'number' ? node.style.height : undefined;
    const fallback = FALLBACK_DIMS[node.type ?? 'hostNode'] ?? FALLBACK_DIMS.hostNode;
    const width = node.measured?.width ?? node.width ?? styleW ?? fallback.width;
    const height = node.measured?.height ?? node.height ?? styleH ?? fallback.height;

    return {
      ...node,
      measured: { width, height },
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

  const measuredNodes = ensureMeasuredTopLevelNodes(nodes);
  const bounds = getNodesBounds(measuredNodes);

  const pad = 72;
  const imageWidth = Math.max(1200, Math.ceil(bounds.width + pad * 2));
  const imageHeight = Math.max(680, Math.ceil(bounds.height + pad * 2));

  const area = imageWidth * imageHeight;
  let pixelRatio = desiredPixelRatio;
  if (area > 6_000_000) {
    pixelRatio = Math.min(pixelRatio, 1.5);
  } else if (area > 2_800_000) {
    pixelRatio = Math.min(pixelRatio, 2);
  }

  const viewport = getViewportForBounds(
    bounds,
    imageWidth,
    imageHeight,
    0.1,
    2,
    0.05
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

function getGroupingLabel(mode: GroupingMode): string {
  if (mode === 'role') return 'Device Role';
  if (mode === 'os') return 'OS Family';
  return 'Flat Subnet';
}

export async function exportAuditPdf(
  containerEl: HTMLElement,
  nodes: Node[],
  scan: ParsedNmapScan,
  scanLabel: string | undefined,
  theme: ExportTheme,
  options: PdfExportOptions = {}
): Promise<string> {
  const groupingMode = options.groupingMode ?? 'role';
  const annotations = options.annotations ?? {};
  const onlyHostsWithNotes = options.onlyHostsWithNotes ?? true;

  const captured = await captureTopologyToPng(containerEl, nodes, theme, 2.5);
  const filename =
    options.customFilename?.trim() || buildExportFilename(scan.metadata.startStr, 'pdf');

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
  const scopeText = scanLabel || 'Nmap XML Scan';
  const timestampText = scan.metadata.startStr || 'Timestamp not recorded';

  // ==================== PAGE 1: NETWORK TOPOLOGY ====================
  if (!isPrint) {
    doc.setFillColor(2, 6, 23);
    doc.rect(0, 0, pageWidth, pageHeight, 'F');
  }

  const headerY = 26;
  const headerH = 62;
  doc.setFillColor(isPrint ? 248 : 15, isPrint ? 250 : 23, isPrint ? 252 : 42);
  doc.setDrawColor(isPrint ? 226 : 30, isPrint ? 232 : 41, isPrint ? 240 : 59);
  doc.roundedRect(marginX, headerY, pageWidth - marginX * 2, headerH, 6, 6, 'FD');

  doc.setFillColor(isPrint ? 2 : 34, isPrint ? 132 : 211, isPrint ? 199 : 238);
  doc.rect(marginX, headerY + 10, 4, headerH - 20, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(isPrint ? 15 : 241, isPrint ? 23 : 245, isPrint ? 42 : 249);
  doc.text('Network Topology Audit Report', marginX + 16, headerY + 23);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(isPrint ? 71 : 148, isPrint ? 85 : 163, isPrint ? 105 : 184);
  doc.text(
    `Scope / Source: ${scopeText}  ·  Grouping: ${getGroupingLabel(groupingMode)}`,
    marginX + 16,
    headerY + 39
  );
  doc.text(`Scan Timestamp: ${timestampText}`, marginX + 16, headerY + 52);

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
  const mapTop = headerY + headerH + 12;
  const legendH = 36;
  const footerReserve = 28;
  const mapFrameH = pageHeight - mapTop - legendH - footerReserve - 10;
  const mapFrameW = pageWidth - marginX * 2;

  doc.setFillColor(isPrint ? 255 : 2, isPrint ? 255 : 6, isPrint ? 255 : 23);
  doc.setDrawColor(isPrint ? 226 : 30, isPrint ? 232 : 41, isPrint ? 240 : 59);
  doc.roundedRect(marginX, mapTop, mapFrameW, mapFrameH, 6, 6, 'FD');

  const innerPad = 8;
  const availW = mapFrameW - innerPad * 2;
  const availH = mapFrameH - innerPad * 2;
  const scale = Math.min(availW / captured.width, availH / captured.height);
  const drawW = captured.width * scale;
  const drawH = captured.height * scale;
  const drawX = marginX + innerPad + (availW - drawW) / 2;
  const drawY = mapTop + innerPad + (availH - drawH) / 2;

  doc.addImage(captured.dataUrl, 'PNG', drawX, drawY, drawW, drawH, undefined, 'FAST');

  // Legend bar at bottom of Page 1
  const legendY = mapTop + mapFrameH + 8;
  doc.setFillColor(isPrint ? 248 : 15, isPrint ? 250 : 23, isPrint ? 252 : 42);
  doc.setDrawColor(isPrint ? 226 : 30, isPrint ? 232 : 41, isPrint ? 240 : 59);
  doc.roundedRect(marginX, legendY, mapFrameW, legendH, 5, 5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(isPrint ? 71 : 148, isPrint ? 85 : 163, isPrint ? 105 : 184);
  doc.text('LEGEND:', marginX + 12, legendY + 21);

  type LegendEntry = {
    label: string;
    rgb: [number, number, number];
    kind: 'box' | 'dot' | 'line' | 'dashed';
  };

  const categoryEntries: LegendEntry[] =
    groupingMode === 'flat'
      ? [
          { label: 'Router / Gateway', rgb: [14, 116, 144], kind: 'box' },
          { label: 'Linux / Unix', rgb: [4, 120, 87], kind: 'box' },
          { label: 'Windows', rgb: [3, 105, 161], kind: 'box' },
          { label: 'IoT / Appliance', rgb: [180, 83, 9], kind: 'box' },
          { label: 'Unknown OS', rgb: [100, 116, 139], kind: 'box' },
        ]
      : getCategoriesForMode(groupingMode).map((c) => ({
          label: c.shortLabel,
          rgb: c.pdfRgb,
          kind: 'box' as const,
        }));

  const legendItems: LegendEntry[] = [
    ...categoryEntries,
    { label: 'Host Up', rgb: [16, 185, 129], kind: 'dot' },
    { label: 'Subnet Link', rgb: [71, 85, 105], kind: 'line' },
    { label: 'Traceroute Hop', rgb: [2, 132, 199], kind: 'dashed' },
  ];

  let cursorX = marginX + 62;
  const itemY = legendY + 18;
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
    cursorX += doc.getTextWidth(item.label) + 16;
  }

  // ==================== APPENDIX A: HOST INVENTORY ====================
  doc.addPage('a4', 'landscape');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42);
  doc.text('Appendix A: Host Inventory', marginX, 40);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `${scan.hosts.length} discovered hosts (status="up")  ·  ${scan.metadata.totalOpenPorts} total open ports  ·  Sorted by ${getGroupingLabel(groupingMode)} & IP  ·  Source: ${scopeText}`,
    marginX,
    55
  );

  const inventoryRows = buildHostInventoryRows(scan.hosts, groupingMode, annotations);
  const categoryColHeading = groupingMode === 'flat' ? 'Subnet' : 'Category';

  autoTable(doc, {
    startY: 68,
    margin: { left: marginX, right: marginX, bottom: 38 },
    rowPageBreak: 'avoid',
    head: [
      [
        categoryColHeading,
        'IP Address',
        'Name / Hostname',
        'MAC & Vendor',
        'Top OS Guess',
        'Open Ports & Services',
        'Notes',
      ],
    ],
    body: inventoryRows,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: 5,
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
      fontSize: 8.2,
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 74, fontStyle: 'bold', textColor: [30, 41, 59] },
      1: { cellWidth: 102, font: 'courier', fontStyle: 'bold', fontSize: 7.8 },
      2: { cellWidth: 116 },
      3: { cellWidth: 118 },
      4: { cellWidth: 122 },
      5: { cellWidth: 'auto', font: 'courier', fontSize: 7.6 },
      6: { cellWidth: 64, halign: 'center' },
    },
    didParseCell: (hookData) => {
      if (hookData.section === 'body' && hookData.column.index === 6) {
        if (hookData.cell.raw === 'Documented') {
          hookData.cell.styles.textColor = [4, 120, 87];
          hookData.cell.styles.fontStyle = 'bold';
        } else {
          hookData.cell.styles.textColor = [148, 163, 184];
        }
      }
    },
  });

  // ==================== APPENDIX B: DEVICE DOCUMENTATION & AUDITOR NOTES ====================
  const docEntries = buildDocumentationEntries(
    scan.hosts,
    groupingMode,
    annotations,
    onlyHostsWithNotes
  );

  if (docEntries.length > 0) {
    doc.addPage('a4', 'landscape');

    const documentedTotal = countDocumentedHosts(scan.hosts, annotations);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(15, 23, 42);
    doc.text('Appendix B: Device Documentation & Auditor Notes', marginX, 40);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(
      'Asset identification, physical locations, and operational justification for discovered hosts',
      marginX,
      54
    );

    // Summary stat pill line below header
    doc.setFillColor(240, 249, 255);
    doc.setDrawColor(186, 230, 253);
    doc.roundedRect(marginX, 64, pageWidth - marginX * 2, 24, 4, 4, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(3, 105, 161);
    const filterNote = onlyHostsWithNotes
      ? `Showing ${docEntries.length} ${docEntries.length === 1 ? 'host' : 'hosts'} with notes`
      : `Showing ${docEntries.length} ${docEntries.length === 1 ? 'host' : 'hosts'} with custom name or notes`;
    doc.text(
      `Documented Hosts: ${documentedTotal} of ${scan.hosts.length} total hosts   ·   ${filterNote}`,
      marginX + 10,
      79
    );

    const docRows = docEntries.map((entry) => [
      entry.ip,
      `${entry.deviceName}\n${entry.categoryLabel}`,
      entry.notes,
    ]);

    autoTable(doc, {
      startY: 98,
      margin: { left: marginX, right: marginX, bottom: 38 },
      rowPageBreak: 'avoid',
      head: [['IP Address', 'Device Name & Category', 'Documentation / Notes']],
      body: docRows,
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 8.8,
        cellPadding: 7,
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
        fontSize: 8.8,
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252],
      },
      columnStyles: {
        0: { cellWidth: 112, font: 'courier', fontStyle: 'bold', fontSize: 8.8 },
        1: { cellWidth: 196 },
        2: { cellWidth: 'auto', fontSize: 8.8 },
      },
      willDrawCell: (hookData) => {
        if (hookData.section === 'body' && hookData.column.index === 1) {
          // Suppress autoTable's default text draw so didDrawCell renders styled lines without duplicate PDF text
          hookData.cell.text = [];
        }
      },
      didDrawCell: (hookData) => {
        // Render Device Name in bold dark slate and Category underneath in muted slate
        if (hookData.section === 'body' && hookData.column.index === 1) {
          const entry = docEntries[hookData.row.index];
          if (!entry) return;

          const { x, y, width } = hookData.cell;
          const padX = 7;
          const padTop = 7;
          const maxW = width - padX * 2;

          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8.8);
          doc.setTextColor(15, 23, 42);
          const nameLines = doc.splitTextToSize(entry.deviceName, maxW) as string[];
          let cursorY = y + padTop + 8;
          for (const line of nameLines) {
            doc.text(line, x + padX, cursorY);
            cursorY += 11;
          }

          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.8);
          doc.setTextColor(100, 116, 139);
          doc.text(entry.categoryLabel, x + padX, cursorY + 1);
        }
      },
    });
  }

  // ==================== CONSISTENT PAGE FOOTERS ====================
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
    doc.setTextColor(100, 116, 139);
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

  if (options.saveBlob) {
    const pdfBlob = doc.output('blob');
    const savedDirectly = await options.saveBlob(pdfBlob, filename);
    if (savedDirectly) {
      return filename;
    }
  }

  doc.save(filename);
  return filename;
}
