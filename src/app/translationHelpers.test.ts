import test from "node:test";
import assert from "node:assert/strict";
import {
  articleNeedsPersianTranslation,
  hydrateArticlesWithTranslationCache,
  looksNonPersian,
} from "./translationHelpers";

test("looksNonPersian identifies Latin/foreign text accurately while leaving Persian intact", () => {
  assert.equal(looksNonPersian("گزارش تازه درباره اقتصاد دیجیتال ایران"), false);
  assert.equal(looksNonPersian("AI models reach new benchmarks in 2026"), true);
  assert.equal(looksNonPersian("هوش مصنوعی OpenAI و GPT در ایران"), false);
});

test("articleNeedsPersianTranslation detects untranslated foreign headline and preview", () => {
  assert.deepEqual(
    articleNeedsPersianTranslation({
      title: "Global trade summit begins",
      preview: "Leaders gathered in Geneva to discuss tariffs.",
      lang: "other",
    }),
    { needTitle: true, needPreview: true },
  );
  assert.deepEqual(
    articleNeedsPersianTranslation({
      title: "اجلاس تجارت جهانی آغاز شد",
      preview: "Leaders gathered in Geneva.",
      lang: "other",
      titleTranslated: true,
      previewTranslated: false,
    }),
    { needTitle: false, needPreview: true },
  );
  assert.deepEqual(
    articleNeedsPersianTranslation({
      title: "خبر فوری داخلی",
      preview: "توضیح کوتاه فارسی",
      lang: "fa",
    }),
    { needTitle: false, needPreview: false },
  );
});

test("hydrateArticlesWithTranslationCache preserves originals while applying cached Persian titles and summaries", () => {
  const input = [
    {
      id: "1",
      title: "Global economy report",
      preview: "Growth projections shifted upward.",
    },
  ];
  const out = hydrateArticlesWithTranslationCache(
    input,
    (t) => (t === "Global economy report" ? "گزارش اقتصاد جهانی" : undefined),
    (p) => (p === "Growth projections shifted upward." ? "پیش‌بینی رشد افزایش یافت." : undefined),
  );
  assert.equal(out[0].title, "گزارش اقتصاد جهانی");
  assert.equal(out[0].titleOriginal, "Global economy report");
  assert.equal(out[0].titleTranslated, true);
  assert.equal(out[0].preview, "پیش‌بینی رشد افزایش یافت.");
  assert.equal(out[0].previewOriginal, "Growth projections shifted upward.");
  assert.equal(out[0].previewTranslated, true);
});
