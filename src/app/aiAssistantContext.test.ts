import test from "node:test";
import assert from "node:assert/strict";
import {
  buildAssistantContextSnapshot,
  getContextualSuggestions,
  parseAssistantBlocks,
  resolveWorkspaceLabel,
} from "./aiAssistantContext";
import type { Article } from "./data";

const sampleArticles: Article[] = [
  {
    id: "a1",
    title: "تحلیل بازار ارز و سیاست‌های پولی",
    link: "https://example.com/1",
    source: "ایرنا",
    sourceIcon: "📰",
    author: "سردبیر",
    date: "۱۰ دقیقه پیش",
    category: "اقتصاد",
    preview: "گزارشی از تغییرات نرخ بهره",
    content: "متن کامل گزارش اقتصادی",
    read: false,
    starred: true,
    readTime: "۳ دقیقه",
  },
  {
    id: "a2",
    title: "AI Chips Supply Chain Update",
    link: "https://example.com/2",
    source: "Reuters",
    sourceIcon: "🌐",
    author: "Tech Desk",
    date: "۱ ساعت پیش",
    category: "فناوری",
    preview: "Semiconductor supply chains adapt",
    content: "Global chipmakers expand capacity.",
    read: true,
    starred: false,
    readTime: "۴ دقیقه",
  },
];

test("resolveWorkspaceLabel prioritizes stats/digest over active workspace tab", () => {
  assert.equal(resolveWorkspaceLabel("reader", "all", true, false), "داشبورد آنالیتیک و تحلیل داده");
  assert.equal(resolveWorkspaceLabel("editorial", "all", false, false), "میز کار تحریریه و تولید محتوا");
  assert.equal(resolveWorkspaceLabel("reader", "international", false, false), "رصد اخبار بین‌الملل");
});

test("buildAssistantContextSnapshot summarizes counts and bounds article context cleanly", () => {
  const snap = buildAssistantContextSnapshot({
    workspaceTab: "reader",
    scope: "article",
    articles: sampleArticles,
    selectedArticle: sampleArticles[1],
  });

  assert.equal(snap.feedStats.total, 2);
  assert.equal(snap.feedStats.unread, 1);
  assert.equal(snap.feedStats.starred, 1);
  assert.equal(snap.feedStats.sources, 2);
  assert.equal(snap.activeArticle?.id, "a2");
  assert.equal(snap.activeArticle?.source, "Reuters");
  assert.equal(snap.topHeadlines.length, 2);
});

test("getContextualSuggestions adapts cleanly to open article vs analytics view", () => {
  const withArticle = getContextualSuggestions({
    selectedArticle: sampleArticles[0],
    workspaceTab: "reader",
  });
  assert.equal(withArticle.length, 4);
  assert.ok(withArticle.some((s) => s.id === "unified-explain"));

  const analyticsMode = getContextualSuggestions({
    selectedArticle: null,
    workspaceTab: "reader",
    showStats: true,
  });
  assert.equal(analyticsMode.length, 4);
  assert.ok(analyticsMode.some((s) => s.id === "data-patterns"));
});

test("parseAssistantBlocks extracts headings, bullets, numbered items, and paragraphs", () => {
  const blocks = parseAssistantBlocks(`
### تصویر کلی
وضعیت پوشش خبری متعادل است.

- نکته اول
- نکته دوم

1. گام نخست
2. گام دوم
  `);
  assert.equal(blocks.length, 4);
  assert.deepEqual(blocks[0], { kind: "heading", text: "تصویر کلی" });
  assert.deepEqual(blocks[1], { kind: "paragraph", text: "وضعیت پوشش خبری متعادل است." });
  assert.deepEqual(blocks[2], { kind: "bullet", items: ["نکته اول", "نکته دوم"] });
  assert.deepEqual(blocks[3], { kind: "numbered", items: ["گام نخست", "گام دوم"] });
});
