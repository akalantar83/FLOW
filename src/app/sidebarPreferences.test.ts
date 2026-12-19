import test from "node:test";
import assert from "node:assert/strict";
import {
  ADVANCED_TOOLS_VIEW_IDS,
  PRIMARY_DISCOVER_VIEW_IDS,
  PRIMARY_READING_VIEW_IDS,
  isInternationalCategory,
  partitionFeedCategories,
  sanitizeAdvancedToolsOpen,
} from "./sidebarPreferences";

test("sidebar primary groups contain core reading + AI digest + discovery without secondary clutter", () => {
  assert.ok(PRIMARY_READING_VIEW_IDS.includes("digest"));
  assert.ok(PRIMARY_READING_VIEW_IDS.includes("all"));
  assert.ok(PRIMARY_DISCOVER_VIEW_IDS.includes("international"));
  assert.ok(!PRIMARY_READING_VIEW_IDS.includes("room" as any));
  assert.ok(!PRIMARY_DISCOVER_VIEW_IDS.includes("watch" as any));
  assert.ok(ADVANCED_TOOLS_VIEW_IDS.includes("editorial"));
  assert.ok(ADVANCED_TOOLS_VIEW_IDS.includes("graph"));
});

test("sanitizeAdvancedToolsOpen defaults collapsed (false) unless explicitly opened", () => {
  assert.equal(sanitizeAdvancedToolsOpen(null), false);
  assert.equal(sanitizeAdvancedToolsOpen(undefined), false);
  assert.equal(sanitizeAdvancedToolsOpen("0"), false);
  assert.equal(sanitizeAdvancedToolsOpen("true"), true);
  assert.equal(sanitizeAdvancedToolsOpen("1"), true);
  assert.equal(sanitizeAdvancedToolsOpen(true), true);
});

test("partitionFeedCategories separates domestic categories from international regions cleanly", () => {
  const entries: [string, number[]][] = [
    ["اخبار عمومی", [1, 2]],
    ["بین‌الملل — اروپا", [3, 4, 5]],
    ["اقتصادی", [6]],
    ["بین‌الملل — خاورمیانه", [7]],
  ];
  assert.equal(isInternationalCategory("بین‌الملل — اروپا"), true);
  assert.equal(isInternationalCategory("اقتصادی"), false);

  const { domestic, international } = partitionFeedCategories(entries);
  assert.deepEqual(
    domestic.map(([name]) => name),
    ["اخبار عمومی", "اقتصادی"],
  );
  assert.deepEqual(
    international.map(([name]) => name),
    ["بین‌الملل — اروپا", "بین‌الملل — خاورمیانه"],
  );
});
