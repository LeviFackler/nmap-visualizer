import type { NmapHost, NmapScanMetadata, ParsedNmapScan } from './nmapParser';
import type { GroupingMode } from './hostClassifier';
import type { DensityMode, LayoutMode } from './graphLayout';
import type { HostAnnotation, HostAnnotationsMap } from './annotations';
import { formatScanDateForFilename } from './exportReport';

export const PROJECT_SCHEMA_VERSION = 1;
const LOCAL_STORAGE_KEY = 'netmap-xml-workspace-v1';

export interface ProjectViewSettings {
  groupBy: GroupingMode;
  density: DensityMode;
  layoutMode?: LayoutMode;
  collapsedGroupIds?: string[];
}

export interface NmapVizProjectFile {
  schemaVersion: number;
  savedAt: string;
  scanLabel?: string;
  metadata: NmapScanMetadata;
  hosts: NmapHost[];
  annotations: HostAnnotationsMap;
  viewSettings: ProjectViewSettings;
}

export function buildProjectFilename(startStr?: string, fallbackDate = new Date()): string {
  const datePart = formatScanDateForFilename(startStr, fallbackDate);
  return `network-map-${datePart}.nmapviz.json`;
}

export function createProjectSnapshot(params: {
  scan: ParsedNmapScan;
  scanLabel?: string;
  annotations: HostAnnotationsMap;
  groupBy: GroupingMode;
  density: DensityMode;
  layoutMode: LayoutMode;
  collapsedGroupIds: ReadonlySet<string>;
}): NmapVizProjectFile {
  return {
    schemaVersion: PROJECT_SCHEMA_VERSION,
    savedAt: new Date().toISOString(),
    scanLabel: params.scanLabel,
    metadata: params.scan.metadata,
    hosts: params.scan.hosts,
    annotations: params.annotations,
    viewSettings: {
      groupBy: params.groupBy,
      density: params.density,
      layoutMode: params.layoutMode,
      collapsedGroupIds: Array.from(params.collapsedGroupIds),
    },
  };
}

export function downloadProjectFile(project: NmapVizProjectFile): string {
  const filename = buildProjectFilename(project.metadata.startStr);
  const json = JSON.stringify(project, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  // Revoke object URL shortly after click so browser finishes initiating download
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}

function isValidGroupingMode(val: unknown): val is GroupingMode {
  return val === 'role' || val === 'os' || val === 'flat';
}

function isValidDensityMode(val: unknown): val is DensityMode {
  return val === 'detailed' || val === 'compact';
}

function isValidLayoutMode(val: unknown): val is LayoutMode {
  return val === 'hierarchical' || val === 'radial';
}

function sanitizeAnnotations(raw: unknown): HostAnnotationsMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const result: HostAnnotationsMap = {};
  for (const [ip, entry] of Object.entries(raw as Record<string, unknown>)) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const obj = entry as Record<string, unknown>;
    const clean: HostAnnotation = {};
    if (typeof obj.customName === 'string' && obj.customName.length > 0) {
      clean.customName = obj.customName;
    }
    if (typeof obj.notes === 'string' && obj.notes.length > 0) {
      clean.notes = obj.notes;
    }
    if (typeof obj.categoryOverride === 'string' && obj.categoryOverride.trim().length > 0) {
      clean.categoryOverride = obj.categoryOverride.trim();
    }
    if (clean.customName || clean.notes || clean.categoryOverride) {
      result[ip] = clean;
    }
  }
  return result;
}

export function parseProjectFile(jsonText: string): NmapVizProjectFile {
  const trimmed = jsonText.trim();
  if (!trimmed) {
    throw new Error('The uploaded project file is empty.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error('Invalid JSON file: could not parse project data.');
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Invalid NetMap project file format.');
  }

  const obj = parsed as Record<string, unknown>;

  if (!Array.isArray(obj.hosts)) {
    throw new Error('Invalid NetMap project file: missing "hosts" array.');
  }

  if (!obj.metadata || typeof obj.metadata !== 'object' || Array.isArray(obj.metadata)) {
    throw new Error('Invalid NetMap project file: missing "metadata" object.');
  }

  // Validate basic host shape
  const hosts = (obj.hosts as unknown[]).filter(
    (h): h is NmapHost =>
      Boolean(
        h &&
          typeof h === 'object' &&
          typeof (h as NmapHost).id === 'string' &&
          typeof (h as NmapHost).ip === 'string' &&
          Array.isArray((h as NmapHost).ports)
      )
  );

  if (hosts.length === 0 && (obj.hosts as unknown[]).length > 0) {
    throw new Error('Invalid NetMap project file: host entries are malformed.');
  }

  const rawView =
    obj.viewSettings && typeof obj.viewSettings === 'object'
      ? (obj.viewSettings as Record<string, unknown>)
      : {};

  const viewSettings: ProjectViewSettings = {
    groupBy: isValidGroupingMode(rawView.groupBy) ? rawView.groupBy : 'role',
    density: isValidDensityMode(rawView.density)
      ? rawView.density
      : hosts.length > 25
        ? 'compact'
        : 'detailed',
    layoutMode: isValidLayoutMode(rawView.layoutMode) ? rawView.layoutMode : 'hierarchical',
    collapsedGroupIds: Array.isArray(rawView.collapsedGroupIds)
      ? rawView.collapsedGroupIds.filter((id): id is string => typeof id === 'string')
      : [],
  };

  return {
    schemaVersion:
      typeof obj.schemaVersion === 'number' ? obj.schemaVersion : PROJECT_SCHEMA_VERSION,
    savedAt:
      typeof obj.savedAt === 'string' ? obj.savedAt : new Date().toISOString(),
    scanLabel: typeof obj.scanLabel === 'string' ? obj.scanLabel : undefined,
    metadata: obj.metadata as NmapScanMetadata,
    hosts,
    annotations: sanitizeAnnotations(obj.annotations),
    viewSettings,
  };
}

export function saveWorkspaceToLocalStorage(project: NmapVizProjectFile): void {
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(project));
  } catch {
    // Ignore storage quota or private-mode restrictions gracefully
  }
}

export function loadWorkspaceFromLocalStorage(): NmapVizProjectFile | null {
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return null;
    return parseProjectFile(raw);
  } catch {
    return null;
  }
}

export function clearWorkspaceLocalStorage(): void {
  try {
    window.localStorage.removeItem(LOCAL_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}
