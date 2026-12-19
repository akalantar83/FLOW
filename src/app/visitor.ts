// Per-browser visitor isolation helpers shared by frontend API client and backend routes.
// Keeps shared RSS feeds, crawled article cache, and translation caches global while
// isolating personal read/starred/tags state per browser visitor on published links.

const VISITOR_STORAGE_KEY = "kian.visitor.v1";
const LEGACY_STUDIO_KEY = "kian.mobile.studioDevice";

export function sanitizeVisitorId(raw: unknown): string {
  if (typeof raw !== "string") return "anon";
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, "");
  if (cleaned.length < 3 || cleaned.length > 48) return "anon";
  return cleaned;
}

export function visitorStateKeys(visitorId?: unknown): {
  visitorId: string;
  readKey: string;
  starredKey: string;
  tagsKey: string;
} {
  const uid = sanitizeVisitorId(visitorId);
  return {
    visitorId: uid,
    readKey: `state:read:${uid}`,
    starredKey: `state:starred:${uid}`,
    tagsKey: `state:tags:${uid}`,
  };
}

export function getVisitorId(): string {
  if (typeof window === "undefined") return "anon";
  try {
    const existing = window.localStorage.getItem(VISITOR_STORAGE_KEY);
    if (existing) {
      const clean = sanitizeVisitorId(existing);
      if (clean !== "anon") return clean;
    }
    const legacy = window.localStorage.getItem(LEGACY_STUDIO_KEY);
    if (legacy) {
      const cleanLegacy = sanitizeVisitorId(legacy);
      if (cleanLegacy !== "anon") {
        window.localStorage.setItem(VISITOR_STORAGE_KEY, cleanLegacy);
        return cleanLegacy;
      }
    }
    const generated = sanitizeVisitorId(
      `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    );
    window.localStorage.setItem(VISITOR_STORAGE_KEY, generated);
    return generated;
  } catch {
    return "anon";
  }
}
