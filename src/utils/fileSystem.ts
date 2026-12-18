import { formatScanDateForFilename } from './exportReport';

export interface ScanFolderEntry<THandle = FileSystemFileHandle> {
  name: string;
  handle: THandle;
}

export interface ScanFolderItem<THandle = FileSystemFileHandle> {
  id: string;
  baseName: string;
  displayName: string;
  xmlFile?: ScanFolderEntry<THandle>;
  projectFile?: ScanFolderEntry<THandle>;
  hasProject: boolean;
}

const PROJECT_SUFFIX = '.nmapviz.json';
const XML_SUFFIX = '.xml';

export function isFileSystemAccessSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'showDirectoryPicker' in window &&
    typeof window.showDirectoryPicker === 'function'
  );
}

export function stripScanExtension(filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith(PROJECT_SUFFIX)) {
    return filename.slice(0, -PROJECT_SUFFIX.length);
  }
  if (lower.endsWith(XML_SUFFIX)) {
    return filename.slice(0, -XML_SUFFIX.length);
  }
  if (lower.endsWith('.json')) {
    return filename.slice(0, -'.json'.length);
  }
  return filename;
}

/**
 * Derives a paired output filename (e.g., office-vlan10.xml -> office-vlan10.nmapviz.json or office-vlan10.pdf).
 * Falls back to date-stamped network-map-YYYY-MM-DD.<ext> when no real source filename is active.
 */
export function derivePairedFilename(
  sourceFilename: string | undefined,
  targetExtension: '.nmapviz.json' | '.pdf',
  startStr?: string,
  fallbackDate = new Date()
): string {
  const cleanSource = sourceFilename?.trim();
  if (cleanSource && !cleanSource.includes('(Sample)')) {
    const base = stripScanExtension(cleanSource).trim();
    if (base.length > 0) {
      return `${base}${targetExtension}`;
    }
  }

  const datePart = formatScanDateForFilename(startStr, fallbackDate);
  return `network-map-${datePart}${targetExtension}`;
}

/**
 * Pairs .xml and .nmapviz.json files sharing the same base filename (case-insensitive)
 * and returns a clean, alphabetically sorted list for the Folder Sidebar.
 */
export function pairScanFolderFiles<THandle = FileSystemFileHandle>(
  entries: Array<ScanFolderEntry<THandle>>
): Array<ScanFolderItem<THandle>> {
  const map = new Map<string, ScanFolderItem<THandle>>();

  for (const entry of entries) {
    const lower = entry.name.toLowerCase();
    const isProject = lower.endsWith(PROJECT_SUFFIX);
    const isXml = lower.endsWith(XML_SUFFIX);
    if (!isProject && !isXml) continue;

    const baseName = stripScanExtension(entry.name);
    const key = baseName.toLowerCase();

    const existing = map.get(key);
    if (existing) {
      if (isXml) {
        existing.xmlFile = entry;
        existing.displayName = entry.name;
      } else if (isProject) {
        existing.projectFile = entry;
        existing.hasProject = true;
      }
    } else {
      map.set(key, {
        id: key,
        baseName,
        displayName: entry.name,
        xmlFile: isXml ? entry : undefined,
        projectFile: isProject ? entry : undefined,
        hasProject: isProject,
      });
    }
  }

  return Array.from(map.values()).sort((a, b) =>
    a.baseName.localeCompare(b.baseName, undefined, {
      numeric: true,
      sensitivity: 'base',
    })
  );
}

export async function openScanDirectory(): Promise<FileSystemDirectoryHandle | null> {
  if (!isFileSystemAccessSupported() || !window.showDirectoryPicker) {
    throw new Error('Folder sync requires Chrome, Edge, or Brave.');
  }

  try {
    return await window.showDirectoryPicker({ mode: 'readwrite' });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return null;
    }
    throw err;
  }
}

export async function ensureDirectoryPermission(
  dirHandle: FileSystemDirectoryHandle,
  mode: FileSystemPermissionMode = 'readwrite'
): Promise<boolean> {
  if (typeof dirHandle.queryPermission === 'function') {
    const current = await dirHandle.queryPermission({ mode });
    if (current === 'granted') return true;
  }
  if (typeof dirHandle.requestPermission === 'function') {
    const requested = await dirHandle.requestPermission({ mode });
    return requested === 'granted';
  }
  return true;
}

export async function readScanFolder(
  dirHandle: FileSystemDirectoryHandle
): Promise<ScanFolderItem[]> {
  const rawFiles: ScanFolderEntry[] = [];

  for await (const [, handle] of dirHandle.entries()) {
    if (handle.kind !== 'file') continue;
    const lower = handle.name.toLowerCase();
    if (lower.endsWith(XML_SUFFIX) || lower.endsWith(PROJECT_SUFFIX)) {
      rawFiles.push({ name: handle.name, handle });
    }
  }

  return pairScanFolderFiles(rawFiles);
}

export async function writeTextToDirectory(
  dirHandle: FileSystemDirectoryHandle,
  filename: string,
  content: string
): Promise<void> {
  const granted = await ensureDirectoryPermission(dirHandle, 'readwrite');
  if (!granted) {
    throw new Error(`Write permission denied for folder "${dirHandle.name}".`);
  }

  const fileHandle = await dirHandle.getFileHandle(filename, { create: true });
  const writable = await fileHandle.createWritable();
  try {
    await writable.write(content);
  } finally {
    await writable.close();
  }
}

export async function writeBlobToDirectory(
  dirHandle: FileSystemDirectoryHandle,
  filename: string,
  blob: Blob
): Promise<void> {
  const granted = await ensureDirectoryPermission(dirHandle, 'readwrite');
  if (!granted) {
    throw new Error(`Write permission denied for folder "${dirHandle.name}".`);
  }

  const fileHandle = await dirHandle.getFileHandle(filename, { create: true });
  const writable = await fileHandle.createWritable();
  try {
    await writable.write(blob);
  } finally {
    await writable.close();
  }
}
