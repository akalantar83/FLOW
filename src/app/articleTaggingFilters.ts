import type { Article } from "./data";
import { BUILT_IN_TOPICS, scoreArticleForTopic, type Topic } from "./topics";

export type RegionFilter = "all" | "domestic" | "international";
export type TagMatchMode = "any" | "all";

export type CategoryFacet = {
  name: string;
  shortLabel: string;
  group: "domestic" | "international" | "other";
  count: number;
};

export type TagFacet = {
  tag: string;
  count: number;
  kind: "user" | "topic";
  icon?: string;
};

type FeedLike = {
  id: string;
  name: string;
  category?: string;
};

function normalizeText(s: string): string {
  return String(s || "")
    .replace(/[\u200C\u200B\u200D]/g, " ")
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeTagLabel(raw: string): string {
  return normalizeText(raw).replace(/^#+/, "").slice(0, 36).trim();
}

export function buildFeedLookup(feeds: FeedLike[]) {
  const byId = new Map<string, FeedLike>();
  const byName = new Map<string, FeedLike>();
  for (const f of feeds) {
    if (f.id) byId.set(f.id, f);
    if (f.name) byName.set(normalizeText(f.name).toLowerCase(), f);
  }
  return { byId, byName };
}

export function resolveArticleCategory(
  article: Pick<Article, "category" | "feedId" | "source">,
  feeds: FeedLike[] = [],
  lookup?: ReturnType<typeof buildFeedLookup>,
): string {
  const lk = lookup ?? buildFeedLookup(feeds);
  if (article.feedId) {
    const feed = lk.byId.get(article.feedId);
    if (feed?.category && feed.category.trim()) return feed.category.trim();
  }
  const rawCat = String(article.category || "").trim();
  if (rawCat) {
    // Some legacy items store feedId in `category`
    const maybeFeed = lk.byId.get(rawCat);
    if (maybeFeed?.category && maybeFeed.category.trim()) return maybeFeed.category.trim();
    if (!rawCat.startsWith("feed_")) return rawCat;
  }
  if (article.source) {
    const byName = lk.byName.get(normalizeText(article.source).toLowerCase());
    if (byName?.category && byName.category.trim()) return byName.category.trim();
  }
  return "";
}

export function classifyCategoryGroup(
  category: string,
  lang?: string,
): "domestic" | "international" | "other" {
  const c = normalizeText(category);
  if (c.startsWith("بین الملل") || c.startsWith("بینالملل") || c.toLowerCase().includes("international")) {
    return "international";
  }
  if (c.startsWith("داخلی")) return "domestic";
  if (lang && lang !== "fa") return "international";
  return c ? "other" : "other";
}

export function formatShortCategoryLabel(category: string): string {
  return String(category || "")
    .replace(/^(داخلی|بین‌الملل)\s*[·—:-]\s*/, "")
    .trim() || String(category || "");
}

export function extractCategoryFacets(
  articles: Article[],
  feeds: FeedLike[] = [],
): CategoryFacet[] {
  const lk = buildFeedLookup(feeds);
  const map = new Map<string, CategoryFacet>();
  for (const a of articles) {
    const cat = resolveArticleCategory(a, feeds, lk);
    if (!cat) continue;
    const existing = map.get(cat);
    if (existing) {
      existing.count++;
    } else {
      map.set(cat, {
        name: cat,
        shortLabel: formatShortCategoryLabel(cat),
        group: classifyCategoryGroup(cat, a.lang),
        count: 1,
      });
    }
  }
  const orderWeight = (g: CategoryFacet["group"]) => (g === "domestic" ? 0 : g === "other" ? 1 : 2);
  return Array.from(map.values()).sort(
    (a, b) => orderWeight(a.group) - orderWeight(b.group) || b.count - a.count || a.shortLabel.localeCompare(b.shortLabel, "fa"),
  );
}

export function matchesCategoryFilters(
  article: Article,
  selectedCategories: string[],
  regionFilter: RegionFilter,
  feeds: FeedLike[] = [],
  lookup?: ReturnType<typeof buildFeedLookup>,
): boolean {
  const cat = resolveArticleCategory(article, feeds, lookup);
  const group = classifyCategoryGroup(cat, article.lang);

  if (regionFilter === "domestic") {
    // Domestic means explicitly domestic category or Persian domestic/other sources (not international)
    if (group === "international") return false;
  } else if (regionFilter === "international") {
    if (group !== "international") return false;
  }

  if (selectedCategories.length > 0) {
    const wanted = new Set(selectedCategories.map((c) => normalizeText(c)));
    if (!wanted.has(normalizeText(cat))) return false;
  }
  return true;
}

export type MatchedTopicTag = {
  id: string;
  name: string;
  icon: string;
  score: number;
};

export function inferArticleTopicTags(
  article: Article,
  topics: Topic[] = BUILT_IN_TOPICS,
  limit = 2,
): MatchedTopicTag[] {
  const hits: MatchedTopicTag[] = [];
  for (const t of topics) {
    const res = scoreArticleForTopic(article, t);
    if (res.level === "none") continue;
    hits.push({ id: t.id, name: t.name, icon: t.icon, score: res.score });
  }
  hits.sort((a, b) => b.score - a.score);
  return hits.slice(0, limit);
}

export function getEffectiveTagsForArticle(
  article: Article,
  topics: Topic[] = BUILT_IN_TOPICS,
): string[] {
  const set = new Set<string>();
  for (const t of article.tags || []) {
    const norm = normalizeTagLabel(t);
    if (norm) set.add(norm);
  }
  for (const mt of inferArticleTopicTags(article, topics, 3)) {
    const norm = normalizeTagLabel(mt.name);
    if (norm) set.add(norm);
  }
  return Array.from(set);
}

export function extractTagFacets(
  articles: Article[],
  topics: Topic[] = BUILT_IN_TOPICS,
): TagFacet[] {
  const userCounts = new Map<string, number>();
  const topicCounts = new Map<string, { count: number; icon: string }>();

  for (const a of articles) {
    const seenUser = new Set<string>();
    for (const raw of a.tags || []) {
      const label = normalizeTagLabel(raw);
      if (!label || seenUser.has(label)) continue;
      seenUser.add(label);
      userCounts.set(label, (userCounts.get(label) || 0) + 1);
    }

    const inferred = inferArticleTopicTags(a, topics, 3);
    for (const mt of inferred) {
      const label = normalizeTagLabel(mt.name);
      if (!label) continue;
      const prev = topicCounts.get(label);
      if (prev) prev.count++;
      else topicCounts.set(label, { count: 1, icon: mt.icon });
    }
  }

  const out: TagFacet[] = [];
  for (const [tag, count] of Array.from(userCounts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "fa"))) {
    out.push({ tag, count, kind: "user" });
  }
  for (const [tag, meta] of Array.from(topicCounts.entries()).sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0], "fa"))) {
    if (!userCounts.has(tag)) {
      out.push({ tag, count: meta.count, kind: "topic", icon: meta.icon });
    }
  }
  return out;
}

export function matchesTagFilters(
  article: Article,
  selectedTags: string[],
  tagMatchMode: TagMatchMode,
  untaggedOnly: boolean,
  topics: Topic[] = BUILT_IN_TOPICS,
): boolean {
  const userTags = (article.tags || []).map(normalizeTagLabel).filter(Boolean);
  if (untaggedOnly) {
    return userTags.length === 0;
  }
  if (selectedTags.length === 0) return true;

  const effective = new Set(getEffectiveTagsForArticle(article, topics).map((t) => normalizeText(t)));
  const wanted = selectedTags.map((t) => normalizeText(normalizeTagLabel(t))).filter(Boolean);
  if (wanted.length === 0) return true;

  if (tagMatchMode === "all") {
    return wanted.every((w) => effective.has(w));
  }
  return wanted.some((w) => effective.has(w));
}

export function mergeTagIntoArticleTags(existingTags: string[] | undefined, newTag: string): string[] {
  const clean = normalizeTagLabel(newTag);
  const current = Array.isArray(existingTags) ? existingTags.map(normalizeTagLabel).filter(Boolean) : [];
  if (!clean) return current;
  if (current.some((t) => normalizeText(t) === normalizeText(clean))) return current;
  return [...current, clean];
}

export function removeTagFromArticleTags(existingTags: string[] | undefined, tagToRemove: string): string[] {
  const target = normalizeText(normalizeTagLabel(tagToRemove));
  const current = Array.isArray(existingTags) ? existingTags.map(normalizeTagLabel).filter(Boolean) : [];
  return current.filter((t) => normalizeText(t) !== target);
}
