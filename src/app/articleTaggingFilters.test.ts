import test from "node:test";
import assert from "node:assert/strict";
import type { Article } from "./data";
import { BUILT_IN_TOPICS } from "./topics";
import {
  extractCategoryFacets,
  extractTagFacets,
  inferArticleTopicTags,
  matchesCategoryFilters,
  matchesTagFilters,
  mergeTagIntoArticleTags,
  removeTagFromArticleTags,
  resolveArticleCategory,
} from "./articleTaggingFilters";

function mk(overrides: Partial<Article>): Article {
  return {
    id: overrides.id || "a1",
    feedId: overrides.feedId,
    title: overrides.title || "گزارش فناوری و هوش مصنوعی",
    source: overrides.source || "زومیت",
    sourceIcon: "🔷",
    author: "",
    date: "2026-12-18T10:00:00Z",
    readTime: "۳ دقیقه",
    preview: overrides.preview || "توسعه ابزارهای هوش مصنوعی و بازار استارتاپ‌ها",
    content: overrides.content || "",
    starred: Boolean(overrides.starred),
    read: Boolean(overrides.read),
    category: overrides.category ?? "",
    tags: overrides.tags,
    lang: overrides.lang,
  };
}

test("resolveArticleCategory uses article category, feedId lookup, and source name cleanly", () => {
  const feeds = [
    { id: "feed_zoomit", name: "زومیت", category: "داخلی · فناوری و دیجیتال" },
    { id: "feed_bbc", name: "BBC World", category: "بین‌الملل · اروپا" },
  ];

  assert.equal(
    resolveArticleCategory(mk({ feedId: "feed_zoomit", category: "" }), feeds),
    "داخلی · فناوری و دیجیتال",
  );
  assert.equal(
    resolveArticleCategory(mk({ feedId: undefined, category: "feed_bbc" }), feeds),
    "بین‌الملل · اروپا",
  );
  assert.equal(
    resolveArticleCategory(mk({ feedId: undefined, category: "", source: "BBC World" }), feeds),
    "بین‌الملل · اروپا",
  );
});

test("extractCategoryFacets and matchesCategoryFilters partition domestic vs international and multi-select categories", () => {
  const feeds = [
    { id: "f1", name: "زومیت", category: "داخلی · فناوری و دیجیتال" },
    { id: "f2", name: "دنیای اقتصاد", category: "داخلی · اقتصاد، بازار و انرژی" },
    { id: "f3", name: "Reuters", category: "بین‌الملل · اروپا" },
  ];
  const arts = [
    mk({ id: "1", feedId: "f1", category: "داخلی · فناوری و دیجیتال", lang: "fa" }),
    mk({ id: "2", feedId: "f1", category: "داخلی · فناوری و دیجیتال", lang: "fa" }),
    mk({ id: "3", feedId: "f2", category: "داخلی · اقتصاد، بازار و انرژی", lang: "fa" }),
    mk({ id: "4", feedId: "f3", category: "بین‌الملل · اروپا", lang: "other" }),
  ];

  const facets = extractCategoryFacets(arts, feeds);
  assert.equal(facets.length, 3);
  assert.equal(facets[0].group, "domestic");
  assert.equal(facets[0].count, 2);
  assert.equal(facets[2].group, "international");

  assert.equal(matchesCategoryFilters(arts[0], [], "domestic", feeds), true);
  assert.equal(matchesCategoryFilters(arts[3], [], "domestic", feeds), false);
  assert.equal(matchesCategoryFilters(arts[3], [], "international", feeds), true);
  assert.equal(
    matchesCategoryFilters(arts[2], ["داخلی · فناوری و دیجیتال", "داخلی · اقتصاد، بازار و انرژی"], "all", feeds),
    true,
  );
  assert.equal(
    matchesCategoryFilters(arts[3], ["داخلی · فناوری و دیجیتال"], "all", feeds),
    false,
  );
});

test("inferArticleTopicTags, extractTagFacets, and matchesTagFilters support both user tags and semantic topic tags", () => {
  const a1 = mk({
    id: "t1",
    title: "نشست وزیر اقتصاد و بانک مرکزی درباره تورم و بازار ارز",
    preview: "بررسی نرخ ارز و بودجه سال آینده در هیئت دولت",
    tags: ["اولویت", "گزارش ویژه"],
  });
  const a2 = mk({
    id: "t2",
    title: "نسخه جدید مدل هوش مصنوعی و اپلیکیشن موبایل منتشر شد",
    preview: "گزارش فنی درباره گوگل و اپل",
    tags: [],
  });

  const inferred1 = inferArticleTopicTags(a1, BUILT_IN_TOPICS, 2);
  assert.ok(inferred1.length >= 1);
  assert.ok(inferred1.some((t) => t.name === "اقتصادی" || t.name === "دولت"));

  const facets = extractTagFacets([a1, a2], BUILT_IN_TOPICS);
  assert.ok(facets.some((f) => f.tag === "اولویت" && f.kind === "user" && f.count === 1));
  assert.ok(facets.some((f) => f.tag === "فناوری" && f.kind === "topic" && f.count === 1));

  // Match "any" across user tag and topic tag
  assert.equal(matchesTagFilters(a1, ["اولویت"], "any", false, BUILT_IN_TOPICS), true);
  assert.equal(matchesTagFilters(a2, ["فناوری"], "any", false, BUILT_IN_TOPICS), true);

  // Match "all" requires all requested tags
  assert.equal(matchesTagFilters(a1, ["اولویت", "اقتصادی"], "all", false, BUILT_IN_TOPICS), true);
  assert.equal(matchesTagFilters(a2, ["اولویت", "فناوری"], "all", false, BUILT_IN_TOPICS), false);

  // Untagged-only checks explicit user tags
  assert.equal(matchesTagFilters(a1, [], "any", true, BUILT_IN_TOPICS), false);
  assert.equal(matchesTagFilters(a2, [], "any", true, BUILT_IN_TOPICS), true);
});

test("mergeTagIntoArticleTags and removeTagFromArticleTags deduplicate and preserve existing tags", () => {
  const step1 = mergeTagIntoArticleTags(["اخبار مهم"], "#تحلیل_بازار");
  assert.deepEqual(step1, ["اخبار مهم", "تحلیل_بازار"]);
  const step2 = mergeTagIntoArticleTags(step1, "تحلیل_بازار");
  assert.deepEqual(step2, ["اخبار مهم", "تحلیل_بازار"]);
  const step3 = removeTagFromArticleTags(step2, "اخبار مهم");
  assert.deepEqual(step3, ["تحلیل_بازار"]);
});
