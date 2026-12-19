// Streamlined sidebar group layout & category partitioning helpers.
// Keeps daily reading + AI briefing + global discovery primary, while isolating
// secondary/studio/monitoring tools behind a clean collapsible disclosure.

export const PRIMARY_READING_VIEW_IDS = ["all", "unread", "digest", "starred", "saved"] as const;
export const PRIMARY_DISCOVER_VIEW_IDS = ["international", "trending", "tags"] as const;

export const ADVANCED_TOOLS_VIEW_IDS = [
  "editorial",
  "visual-flow",
  "graph",
  "room",
  "social",
  "watch",
  "newspack",
  "stats",
  "source-hub",
  "saved-searches",
  "knowledge",
  "notes",
  "timeline",
] as const;

export function sanitizeAdvancedToolsOpen(raw: unknown): boolean {
  return raw === true || raw === "true" || raw === "1";
}

export function isInternationalCategory(category: string): boolean {
  const c = String(category || "").trim();
  return c.startsWith("بین‌الملل") || c.toLowerCase().includes("international");
}

export function partitionFeedCategories<T>(
  groupedEntries: [string, T[]][],
): { domestic: [string, T[]][]; international: [string, T[]][] } {
  const domestic: [string, T[]][] = [];
  const international: [string, T[]][] = [];
  for (const entry of groupedEntries) {
    if (isInternationalCategory(entry[0])) international.push(entry);
    else domestic.push(entry);
  }
  return { domestic, international };
}
