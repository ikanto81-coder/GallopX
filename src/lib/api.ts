/**
 * API origin for split hosting (Firebase Hosting SPA → VPS API).
 * Empty = same-origin relative paths (local/dev or monolith Docker).
 */
function readApiBase(): string {
  try {
    const v = (import.meta as ImportMeta & { env?: Record<string, string> }).env
      ?.VITE_API_BASE;
    if (typeof v === 'string' && v.trim()) {
      return v.trim().replace(/\/+$/, '');
    }
  } catch {
    /* ignore */
  }
  return '';
}

export const API_BASE = readApiBase();

/** Prefix path with VITE_API_BASE when set. Paths should start with `/`. */
export function apiUrl(path: string): string {
  const p = path.startsWith('/') ? path : `/${path}`;
  return API_BASE ? `${API_BASE}${p}` : p;
}
