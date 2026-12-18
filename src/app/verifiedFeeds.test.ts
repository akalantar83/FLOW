import test from "node:test";
import assert from "node:assert/strict";
import { SEED_FEEDS } from "./feedsData";
import { INTL_FEEDS } from "./internationalFeeds";
import { buildDirectoryPayload, normalizeFeedUrlKey } from "./seedDirectory";

const EXPECTED_REGIONS = [
  "بین‌المللی",
  "آمریکای شمالی",
  "آمریکای لاتین",
  "اروپا",
  "اروپای شرقی",
  "اسکاندیناوی",
  "خاورمیانه",
  "آسیای مرکزی",
  "قفقاز",
  "آسیای جنوبی",
  "آسیای شرقی",
  "آسیای جنوب شرقی",
  "اقیانوسیه",
  "جزایر اقیانوس آرام",
  "آفریقا",
  "کارائیب",
  "بشردوستانه/سازمان ملل",
  "نظامی/دفاعی",
  "هوانوردی",
  "دریایی",
  "کشاورزی",
  "فضا",
  "مالی/اقتصادی",
  "ورزشی",
  "دیجیتال",
  "دینی",
];

test("all verified domestic feeds have valid http(s) URLs and Persian categories", () => {
  assert.ok(SEED_FEEDS.length >= 90, `expected >= 90 domestic feeds, got ${SEED_FEEDS.length}`);
  const seen = new Set<string>();
  for (const f of SEED_FEEDS) {
    assert.match(f.url, /^https?:\/\/.+/i, `invalid URL: ${f.url}`);
    assert.ok(f.name.trim().length > 0, `empty name for ${f.url}`);
    assert.ok(f.category.trim().length > 0, `empty category for ${f.url}`);
    assert.ok(!/n\/a|invalid/i.test(f.url), `placeholder URL detected: ${f.url}`);
    const key = normalizeFeedUrlKey(f.url);
    assert.ok(!seen.has(key), `duplicate normalized domestic URL: ${f.url}`);
    seen.add(key);
  }
});

test("all verified international feeds have valid URLs, metadata, and all 26 regions covered", () => {
  assert.ok(INTL_FEEDS.length >= 350, `expected >= 350 intl feeds, got ${INTL_FEEDS.length}`);
  const seen = new Set<string>();
  const regions = new Set<string>();
  for (const f of INTL_FEEDS) {
    assert.match(f.url, /^https?:\/\/.+/i, `invalid URL: ${f.url}`);
    assert.ok(f.name.trim().length > 0, `empty name for ${f.url}`);
    assert.ok(f.country.trim().length >= 2, `empty country code for ${f.url}`);
    assert.ok(f.countryName.trim().length > 0, `empty countryName for ${f.url}`);
    assert.ok(f.flag.trim().length > 0, `empty flag for ${f.url}`);
    assert.ok(f.region.trim().length > 0, `empty region for ${f.url}`);
    assert.ok(f.categoryFa.trim().length > 0, `empty categoryFa for ${f.url}`);
    assert.ok(!/n\/a|invalid/i.test(f.url), `placeholder URL detected: ${f.url}`);
    const key = normalizeFeedUrlKey(f.url);
    assert.ok(!seen.has(key), `duplicate normalized intl URL: ${f.url}`);
    seen.add(key);
    regions.add(f.region);
  }
  for (const expected of EXPECTED_REGIONS) {
    assert.ok(regions.has(expected), `missing expected region: ${expected}`);
  }
});

test("buildDirectoryPayload produces deduplicated categorized domestic and international entries", () => {
  const payload = buildDirectoryPayload();
  assert.equal(payload.length, SEED_FEEDS.length + INTL_FEEDS.length);
  const seen = new Set<string>();
  let domesticCount = 0;
  let intlCount = 0;
  for (const item of payload) {
    const key = normalizeFeedUrlKey(item.url);
    assert.ok(!seen.has(key), `duplicate in payload: ${item.url}`);
    seen.add(key);
    if (item.category?.startsWith("داخلی · ")) domesticCount++;
    else if (item.category?.startsWith("بین‌الملل · ")) intlCount++;
    else assert.fail(`unexpected category prefix: ${item.category}`);
  }
  assert.equal(domesticCount, SEED_FEEDS.length);
  assert.equal(intlCount, INTL_FEEDS.length);
});
