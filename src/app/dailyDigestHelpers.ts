import type { Article } from "./data";

export type DailyDigestHighlight = {
  articleId: string;
  title: string;
  summary: string;
  source: string;
  category?: string;
  region: "domestic" | "global";
  importance: "high" | "medium";
};

export type DailyAiDigestResult = {
  executiveOverview: string;
  domesticHighlights: DailyDigestHighlight[];
  globalHighlights: DailyDigestHighlight[];
  keyThemes: string[];
  actionableTakeaway: string;
  mood: "positive" | "negative" | "neutral";
  stats: {
    domesticCount: number;
    globalCount: number;
    sourcesCount: number;
  };
  generatedAt: number;
  dayKey: string;
  aiGenerated?: boolean;
};

export function parseArticleTimestamp(a: Pick<Article, "date" | "dateMs" | "publishedAt">): number {
  if (typeof a.dateMs === "number" && Number.isFinite(a.dateMs) && a.dateMs > 0) return a.dateMs;
  if (typeof a.publishedAt === "number" && Number.isFinite(a.publishedAt) && a.publishedAt > 0) return a.publishedAt;
  if (a.date) {
    const parsed = Date.parse(a.date);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return 0;
}

export function isGlobalArticle(
  a: Pick<Article, "lang" | "category" | "title" | "titleOriginal" | "source">,
): boolean {
  const cat = String(a.category || "").trim();
  if (cat.startsWith("بین‌الملل") || cat.toLowerCase().includes("international") || cat.toLowerCase().includes("global")) {
    return true;
  }
  if (a.lang && a.lang !== "fa") return true;
  const sample = String(a.titleOriginal || a.title || "");
  const persianChars = (sample.match(/[؀-ۿ]/g) || []).length;
  const latinChars = (sample.match(/[A-Za-z]/g) || []).length;
  if (latinChars > 4 && latinChars >= persianChars) return true;
  return false;
}

export function partitionDomesticAndGlobal<T extends Pick<Article, "lang" | "category" | "title" | "titleOriginal" | "source">>(
  articles: T[],
): { domestic: T[]; global: T[] } {
  const domestic: T[] = [];
  const global: T[] = [];
  for (const a of articles) {
    if (isGlobalArticle(a)) global.push(a);
    else domestic.push(a);
  }
  return { domestic, global };
}

function rankCandidates(pool: Article[], now: number, limit: number): Article[] {
  const dayMs = 24 * 60 * 60 * 1000;
  const scored = pool.map((a) => {
    const ts = parseArticleTimestamp(a);
    const ageDays = ts > 0 ? Math.max(0, (now - ts) / dayMs) : 1.5;
    const recency = Math.max(0.1, 1.5 - ageDays * 0.45);
    const starBoost = a.starred ? 1.45 : 1;
    const unreadBoost = !a.read ? 1.15 : 0.9;
    const previewRichness = (a.preview || "").trim().length > 40 ? 1.12 : 1;
    return { a, score: recency * starBoost * unreadBoost * previewRichness };
  });
  scored.sort((x, y) => y.score - x.score);

  const picked: Article[] = [];
  const pickedIds = new Set<string>();
  const perSource = new Map<string, number>();

  // Pass 1: diversify outlets by picking at most 1 top story per source
  for (const { a } of scored) {
    const src = a.source || "unknown";
    if ((perSource.get(src) || 0) >= 1) continue;
    perSource.set(src, 1);
    picked.push(a);
    pickedIds.add(a.id);
    if (picked.length >= limit) break;
  }

  // Pass 2: if still short of limit, allow a second story per source
  if (picked.length < limit) {
    for (const { a } of scored) {
      if (pickedIds.has(a.id)) continue;
      const src = a.source || "unknown";
      const count = perSource.get(src) || 0;
      if (count >= 2) continue;
      perSource.set(src, count + 1);
      picked.push(a);
      pickedIds.add(a.id);
      if (picked.length >= limit) break;
    }
  }
  return picked;
}

export function selectDigestCandidates(
  articles: Article[],
  now = Date.now(),
  maxPerRegion = 22,
): { domestic: Article[]; global: Article[]; allCount: number; sourcesCount: number } {
  const { domestic, global } = partitionDomesticAndGlobal(articles);
  const pickedDomestic = rankCandidates(domestic, now, maxPerRegion);
  const pickedGlobal = rankCandidates(global, now, maxPerRegion);
  const sources = new Set<string>();
  for (const a of [...pickedDomestic, ...pickedGlobal]) {
    if (a.source) sources.add(a.source);
  }
  return {
    domestic: pickedDomestic,
    global: pickedGlobal,
    allCount: domestic.length + global.length,
    sourcesCount: sources.size,
  };
}

export function getDailyDigestDayKey(now = Date.now()): string {
  const d = new Date(now);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function isDigestCacheFresh(
  cached: Partial<DailyAiDigestResult> | null | undefined,
  dayKey: string,
  now = Date.now(),
  ttlMs = 3 * 60 * 60 * 1000,
): cached is DailyAiDigestResult {
  if (!cached || cached.dayKey !== dayKey) return false;
  if (!cached.executiveOverview || !cached.generatedAt) return false;
  if (now - cached.generatedAt > ttlMs) return false;
  return Array.isArray(cached.domesticHighlights) && Array.isArray(cached.globalHighlights);
}

export function buildLocalFallbackDigest(articles: Article[], now = Date.now()): DailyAiDigestResult {
  const dayKey = getDailyDigestDayKey(now);
  const { domestic, global, sourcesCount } = selectDigestCandidates(articles, now, 6);
  const domesticHighlights: DailyDigestHighlight[] = domestic.slice(0, 4).map((a, idx) => ({
    articleId: a.id,
    title: a.title,
    summary: a.preview || a.source,
    source: a.source,
    category: a.category,
    region: "domestic",
    importance: idx === 0 ? "high" : "medium",
  }));
  const globalHighlights: DailyDigestHighlight[] = global.slice(0, 4).map((a, idx) => ({
    articleId: a.id,
    title: a.title,
    summary: a.preview || a.source,
    source: a.source,
    category: a.category,
    region: "global",
    importance: idx === 0 ? "high" : "medium",
  }));
  const categories = Array.from(
    new Set(
      [...domestic, ...global]
        .map((a) => String(a.category || "").replace(/^بین‌الملل\s*—\s*/, "").trim())
        .filter(Boolean),
    ),
  ).slice(0, 5);

  return {
    executiveOverview: `مرور سریع امروز از میان ${articles.length.toLocaleString("fa-IR")} خبر و ${sourcesCount.toLocaleString("fa-IR")} منبع برگزیده، تحولات کلیدی داخلی و بین‌المللی را در یک نگاه کنار هم قرار داده است.`,
    domesticHighlights,
    globalHighlights,
    keyThemes: categories.length > 0 ? categories : ["تحولات داخلی", "اخبار جهان"],
    actionableTakeaway: domesticHighlights[0]
      ? `پیشنهاد شروع مطالعه با تیتر «${domesticHighlights[0].title}» از ${domesticHighlights[0].source} و سپس مرور جمع‌بندی بین‌الملل.`
      : "خبرهای برگزیدهٔ امروز برای مطالعه آماده هستند.",
    mood: "neutral",
    stats: {
      domesticCount: domestic.length,
      globalCount: global.length,
      sourcesCount,
    },
    generatedAt: now,
    dayKey,
    aiGenerated: false,
  };
}
