export interface HostAnnotation {
  customName?: string;
  notes?: string;
  categoryOverride?: string;
}

export type HostAnnotationsMap = Record<string, HostAnnotation>;

export function hasAnnotationContent(annotation?: HostAnnotation): boolean {
  if (!annotation) return false;
  return Boolean(
    annotation.customName?.trim() ||
      annotation.notes?.trim() ||
      annotation.categoryOverride?.trim()
  );
}

export function updateHostAnnotation(
  prev: HostAnnotationsMap,
  ip: string,
  patch: Partial<HostAnnotation>
): HostAnnotationsMap {
  const existing = prev[ip] ?? {};
  const merged: HostAnnotation = {
    ...existing,
    ...patch,
  };

  // Normalize empty values to undefined so state stays clean
  const cleaned: HostAnnotation = {};
  if (merged.customName !== undefined && merged.customName !== '') {
    cleaned.customName = merged.customName;
  }
  if (merged.notes !== undefined && merged.notes !== '') {
    cleaned.notes = merged.notes;
  }
  if (merged.categoryOverride !== undefined && merged.categoryOverride.trim() !== '') {
    cleaned.categoryOverride = merged.categoryOverride.trim();
  }

  const next = { ...prev };
  if (hasAnnotationContent(cleaned)) {
    next[ip] = cleaned;
  } else {
    delete next[ip];
  }
  return next;
}
