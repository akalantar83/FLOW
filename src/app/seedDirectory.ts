import { api } from "./api";
import { SEED_FEEDS } from "./feedsData";
import { INTL_FEEDS } from "./internationalFeeds";

// Authoritative directory version synced with verified FINAL_EXPANDED_RSS + verified Iranian feeds.
export const DIRECTORY_VERSION = "verified-2026-12-18-v4";
const LS_KEY = "kian.mediaDirectory.version";
const LEGACY_INTL_KEY = "kian.mobile.intlFeedsImported.v1";

export function directorySeeded(): boolean {
  try { return localStorage.getItem(LS_KEY) === DIRECTORY_VERSION; } catch { return false; }
}

export function normalizeFeedUrlKey(url: string): string {
  return String(url || "")
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\/(www\.)?/, "")
    .replace(/\/+$/, "");
}

// Build the full categorized payload: verified domestic Iran first, then verified international/thematic by region.
export function buildDirectoryPayload(): { url: string; name: string; icon?: string; category?: string }[] {
  const domestic = SEED_FEEDS.map(f => ({
    url: f.url,
    name: f.name,
    icon: "📰",
    category: `داخلی · ${f.category}`,
  }));
  const international = INTL_FEEDS.map(f => ({
    url: f.url,
    name: f.nameFa || f.name,
    icon: f.flag || "🌐",
    category: `بین‌الملل · ${f.region || "بین‌المللی"}`,
  }));
  // Dedupe by normalized URL (domestic wins on collision).
  const seen = new Set<string>();
  const out: { url: string; name: string; icon?: string; category?: string }[] = [];
  for (const item of [...domestic, ...international]) {
    if (!item.url) continue;
    const key = normalizeFeedUrlKey(item.url);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

let inFlight: Promise<number> | null = null;

/**
 * Ensure the verified categorized media directory is synced.
 * Note: The server automatically upgrades `feeds:list` on boot/request via
 * `meta:feed_directory_version`; when `force` is false and the server already
 * has feeds, this completes without wiping existing subscriptions.
 */
export function seedMediaDirectory(opts: { force?: boolean } = {}): Promise<number> {
  if (!opts.force && directorySeeded()) return Promise.resolve(0);
  if (inFlight) return inFlight;
  inFlight = doSeed(!!opts.force).finally(() => { inFlight = null; });
  return inFlight;
}

async function doSeed(force = false): Promise<number> {
  const payload = buildDirectoryPayload();

  if (!force) {
    try {
      const existing = await api.listFeeds();
      if (Array.isArray(existing) && existing.length > 0) {
        try {
          localStorage.setItem(LS_KEY, DIRECTORY_VERSION);
          localStorage.setItem(LEGACY_INTL_KEY, "1");
        } catch { /* ignore storage errors */ }
        return 0;
      }
    } catch { /* proceed with seed */ }
  }

  if (force) {
    await api.clearFeeds();
  }

  const CHUNK = 120;
  let added = 0;
  for (let i = 0; i < payload.length; i += CHUNK) {
    const slice = payload.slice(i, i + CHUNK);
    try {
      await api.bulkAdd(slice);
      added += slice.length;
    } catch (e) {
      console.log(`seedMediaDirectory bulkAdd chunk ${i}-${i + slice.length} failed:`, e);
      throw e;
    }
  }

  try {
    localStorage.setItem(LS_KEY, DIRECTORY_VERSION);
    localStorage.setItem(LEGACY_INTL_KEY, "1");
  } catch { /* ignore storage errors */ }

  return added;
}
