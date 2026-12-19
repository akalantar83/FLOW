import test from "node:test";
import assert from "node:assert/strict";
import type { Article } from "./data";
import {
  buildLocalFallbackDigest,
  getDailyDigestDayKey,
  isDigestCacheFresh,
  isGlobalArticle,
  partitionDomesticAndGlobal,
  selectDigestCandidates,
} from "./dailyDigestHelpers";

function makeArticle(overrides: Partial<Article>): Article {
  return {
    id: overrides.id || "id_1",
    title: overrides.title || "تیتر نمونه",
    source: overrides.source || "زومیت",
    sourceIcon: "🔷",
    author: "",
    date: overrides.date || new Date().toISOString(),
    dateMs: overrides.dateMs,
    readTime: "۳ دقیقه",
    preview: overrides.preview || "متن خلاصهٔ نمونه برای آزمایش تحلیل روزانه",
    content: "متن کامل خبر",
    starred: Boolean(overrides.starred),
    read: Boolean(overrides.read),
    category: overrides.category || "فناوری",
    lang: overrides.lang,
    titleOriginal: overrides.titleOriginal,
  };
}

test("isGlobalArticle distinguishes domestic Persian sources from international and foreign-language articles", () => {
  assert.equal(isGlobalArticle(makeArticle({ lang: "fa", category: "اقتصادی" })), false);
  assert.equal(isGlobalArticle(makeArticle({ lang: "fa", category: "بین‌الملل — اروپا" })), true);
  assert.equal(isGlobalArticle(makeArticle({ lang: "other", title: "اروپا توافق تازه امضا کرد", category: "عمومی" })), true);
  assert.equal(isGlobalArticle(makeArticle({ title: "Global markets rally ahead of central bank briefing", category: "عمومی" })), true);
});

test("selectDigestCandidates balances domestic and global stories with per-source diversity cap", () => {
  const now = Date.now();
  const sample: Article[] = [
    makeArticle({ id: "d1", source: "ایرنا", category: "سیاسی", dateMs: now - 1000 }),
    makeArticle({ id: "d2", source: "ایرنا", category: "سیاسی", dateMs: now - 2000 }),
    makeArticle({ id: "d3", source: "ایرنا", category: "سیاسی", dateMs: now - 3000 }),
    makeArticle({ id: "d4", source: "زومیت", category: "فناوری", starred: true, dateMs: now - 4000 }),
    makeArticle({ id: "g1", source: "Reuters", category: "بین‌الملل — اروپا", lang: "other", title: "EU summit opens", dateMs: now - 1000 }),
    makeArticle({ id: "g2", source: "BBC World", category: "بین‌الملل — جهان", lang: "other", title: "Global energy update", dateMs: now - 2000 }),
  ];
  const { domestic, global } = partitionDomesticAndGlobal(sample);
  assert.equal(domestic.length, 4);
  assert.equal(global.length, 2);

  const selected = selectDigestCandidates(sample, now, 10);
  // Per-source cap limits "ایرنا" to max 2
  assert.equal(selected.domestic.filter((a) => a.source === "ایرنا").length, 2);
  assert.equal(selected.domestic.length, 3);
  assert.equal(selected.global.length, 2);
});

test("digest cache freshness honors dayKey and TTL, and fallback produces structured highlights", () => {
  const now = Date.now();
  const articles = [
    makeArticle({ id: "d1", source: "ایرنا", title: "گزارش بورس تهران", category: "اقتصادی", dateMs: now }),
    makeArticle({ id: "g1", source: "Reuters", title: "Oil prices stabilize", category: "بین‌الملل — انرژی", lang: "other", dateMs: now }),
  ];
  const fallback = buildLocalFallbackDigest(articles, now);
  assert.equal(fallback.domesticHighlights.length, 1);
  assert.equal(fallback.globalHighlights.length, 1);
  assert.equal(fallback.aiGenerated, false);

  const dayKey = getDailyDigestDayKey(now);
  assert.equal(isDigestCacheFresh(fallback, dayKey, now + 60_000), true);
  assert.equal(isDigestCacheFresh(fallback, "1999-01-01", now + 60_000), false);
  assert.equal(isDigestCacheFresh(fallback, dayKey, now + 5 * 60 * 60 * 1000), false);
});

test("selectDigestCandidates diversifies outlets before repeating any source", () => {
  const now = Date.UTC(2026, 11, 18, 12, 0, 0);
  const articles = [
    makeArticle({ id: "g1", source: "FENA", category: "بین‌الملل — اروپا", lang: "other", title: "Alpha story", dateMs: now - 1000 }),
    makeArticle({ id: "g2", source: "FENA", category: "بین‌الملل — اروپا", lang: "other", title: "Beta story", dateMs: now - 2000 }),
    makeArticle({ id: "g3", source: "Reuters", category: "بین‌الملل — اروپا", lang: "other", title: "Gamma story", dateMs: now - 3000 }),
    makeArticle({ id: "g4", source: "BBC", category: "بین‌الملل — اروپا", lang: "other", title: "Delta story", dateMs: now - 4000 }),
    makeArticle({ id: "g5", source: "AFP", category: "بین‌الملل — اروپا", lang: "other", title: "Epsilon story", dateMs: now - 5000 }),
  ];
  const { global } = selectDigestCandidates(articles, now, 4);
  assert.equal(new Set(global.map((a) => a.source)).size, 4);
});

