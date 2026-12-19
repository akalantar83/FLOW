import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import type { Article } from "../data";
import {
  BUILT_IN_TOPICS, type Topic, type FocusMode, type Combinator,
  scoreArticleForTopic, topicColorClasses,
} from "../topics";
import {
  Eye, EyeOff, Filter, X, Plus, Link2, Check, VolumeX,
  FolderTree, Tags, Sparkles, Search, Globe2,
} from "lucide-react";
import { TopicSparkline } from "./TopicSparkline";
import { SMART_FILTERS, type SmartFilterId, applySmartFilter, applyMute } from "../smartFilters";
import { SPRING_PILL, EASE_OUT_EXPO } from "../motionChoreography";
import {
  extractCategoryFacets,
  extractTagFacets,
  formatShortCategoryLabel,
  type RegionFilter,
  type TagMatchMode,
} from "../articleTaggingFilters";

function parseDateMs(s: string): number {
  const t = new Date(s).getTime();
  return isNaN(t) ? 0 : t;
}
const SPARK_BUCKETS = 8;

type FeedLike = { id: string; name: string; category?: string };

type Props = {
  articles: Article[];
  feeds?: FeedLike[];
  filteredCount?: number;
  activeIds: string[];
  onToggle: (id: string) => void;
  onClear: () => void;
  mode: FocusMode;
  onModeChange: (m: FocusMode) => void;
  combinator?: Combinator;
  onCombinatorChange?: (c: Combinator) => void;
  customTopics?: Topic[];
  onAddCustom?: () => void;
  onEditCustom?: (t: Topic) => void;
  smartActive: SmartFilterId | null;
  onSmartChange: (v: SmartFilterId | null) => void;
  muteWords: string[];
  onMuteChange: (arr: string[]) => void;
  selectedCategories?: string[];
  onToggleCategory?: (cat: string) => void;
  regionFilter?: RegionFilter;
  onRegionChange?: (r: RegionFilter) => void;
  onClearCategories?: () => void;
  selectedTags?: string[];
  onToggleTag?: (tag: string) => void;
  tagMatchMode?: TagMatchMode;
  onTagMatchModeChange?: (m: TagMatchMode) => void;
  untaggedOnly?: boolean;
  onUntaggedOnlyChange?: (v: boolean) => void;
  onClearTags?: () => void;
  onBulkTagVisible?: (tag: string) => void;
  onAutoTagVisible?: () => void;
  onClearAllFilters?: () => void;
};

export function TopicFocusBar({
  articles, feeds = [], filteredCount,
  activeIds, onToggle, onClear, mode, onModeChange,
  combinator = "or", onCombinatorChange,
  customTopics = [], onAddCustom, onEditCustom,
  smartActive, onSmartChange, muteWords, onMuteChange,
  selectedCategories = [], onToggleCategory, regionFilter = "all", onRegionChange, onClearCategories,
  selectedTags = [], onToggleTag, tagMatchMode = "any", onTagMatchModeChange,
  untaggedOnly = false, onUntaggedOnlyChange, onClearTags,
  onBulkTagVisible, onAutoTagVisible, onClearAllFilters,
}: Props) {
  const allTopics = useMemo(() => [...BUILT_IN_TOPICS, ...customTopics], [customTopics]);
  const [copied, setCopied] = useState(false);
  const [muteOpen, setMuteOpen] = useState(false);
  const [muteInput, setMuteInput] = useState("");
  const [openMenu, setOpenMenu] = useState<"categories" | "tags" | null>(null);
  const [catSearch, setCatSearch] = useState("");
  const [tagSearch, setTagSearch] = useState("");
  const [bulkTagInput, setBulkTagInput] = useState("");
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openMenu) return;
    const onDown = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpenMenu(null);
    };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [openMenu]);

  const categoryFacets = useMemo(() => extractCategoryFacets(articles, feeds), [articles, feeds]);
  const tagFacets = useMemo(() => extractTagFacets(articles, allTopics), [articles, allTopics]);

  const filteredCategories = useMemo(() => {
    const q = catSearch.trim().toLowerCase();
    if (!q) return categoryFacets;
    return categoryFacets.filter(
      (c) => c.name.toLowerCase().includes(q) || c.shortLabel.toLowerCase().includes(q),
    );
  }, [categoryFacets, catSearch]);

  const filteredTagFacets = useMemo(() => {
    const q = tagSearch.trim().toLowerCase();
    if (!q) return tagFacets;
    return tagFacets.filter((t) => t.tag.toLowerCase().includes(q));
  }, [tagFacets, tagSearch]);

  const userTagFacets = useMemo(() => filteredTagFacets.filter((t) => t.kind === "user"), [filteredTagFacets]);
  const topicTagFacets = useMemo(() => filteredTagFacets.filter((t) => t.kind === "topic"), [filteredTagFacets]);

  const smartCounts = useMemo(() => {
    const out: Record<string, number> = {};
    for (const f of SMART_FILTERS) {
      try { out[f.id] = applyMute(applySmartFilter(articles, f.id), muteWords).length; }
      catch { out[f.id] = 0; }
    }
    return out;
  }, [articles, muteWords]);

  const addMuteWord = () => {
    const w = muteInput.trim();
    if (!w) return;
    if (!muteWords.includes(w)) onMuteChange([...muteWords, w]);
    setMuteInput("");
  };

  const handleBulkSubmit = () => {
    const tag = bulkTagInput.trim();
    if (!tag || !onBulkTagVisible) return;
    onBulkTagVisible(tag);
    setBulkTagInput("");
  };

  const { counts, sparks } = useMemo(() => {
    const counts: Record<string, number> = {};
    const sparks: Record<string, number[]> = {};
    const now = Date.now();
    const span = 24 * 3600 * 1000;
    const bucket = span / SPARK_BUCKETS;
    for (const t of allTopics) {
      let n = 0;
      const arr = new Array(SPARK_BUCKETS).fill(0);
      for (const a of articles) {
        const s = scoreArticleForTopic(a, t);
        if (s.level === "none") continue;
        n++;
        const ts = parseDateMs(a.date);
        if (!ts) continue;
        const age = now - ts;
        if (age < 0 || age > span) continue;
        const idx = Math.min(SPARK_BUCKETS - 1, Math.floor((span - age) / bucket));
        arr[idx]++;
      }
      counts[t.id] = n;
      sparks[t.id] = arr;
    }
    return { counts, sparks };
  }, [articles, allTopics]);

  const copyShareLink = () => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.set("topic", activeIds.join(","));
      url.searchParams.set("mode", mode);
      if (combinator !== "or") url.searchParams.set("combinator", combinator);
      else url.searchParams.delete("combinator");
      navigator.clipboard.writeText(url.toString());
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {}
  };

  const cycleCombinator = () => {
    const next: Combinator = combinator === "or" ? "and" : combinator === "and" ? "not" : "or";
    onCombinatorChange?.(next);
  };
  const combLabel = combinator === "or" ? "هرکدام" : combinator === "and" ? "همه با هم" : "به‌جز";

  const matchedTotal = activeIds.reduce((s, id) => s + (counts[id] || 0), 0);
  const hasTopicActive = activeIds.length > 0;
  const hasCatOrRegion = selectedCategories.length > 0 || regionFilter !== "all";
  const hasTagFilter = selectedTags.length > 0 || untaggedOnly;
  const hasAnyFilterSummary = hasTopicActive || hasCatOrRegion || hasTagFilter || Boolean(smartActive);

  const ModeBtn = ({ m, label, Icon }: { m: FocusMode; label: string; Icon: any }) => {
    const isActive = mode === m;
    return (
      <button
        type="button"
        onClick={() => onModeChange(m)}
        title={label}
        aria-label={label}
        aria-pressed={isActive}
        className={`relative p-1.5 rounded-[var(--radius-xs)] transition-colors cursor-pointer ${
          isActive
            ? "text-[var(--foreground)]"
            : "text-[var(--foreground-subtle)] hover:text-[var(--foreground)]"
        }`}
      >
        {isActive && (
          <motion.span
            layoutId="topic-focus-mode-pill"
            transition={SPRING_PILL}
            className="absolute inset-0 rounded-[var(--radius-xs)] bg-[var(--card)] shadow-[var(--shadow-xs)] border border-[var(--border-subtle)]"
          />
        )}
        <Icon className="w-3.5 h-3.5 relative z-10" />
      </button>
    );
  };

  return (
    <div ref={barRef} className="relative shrink-0 z-30 bg-[var(--background-subtle)]/95 backdrop-blur-md border-b border-[var(--border-subtle)]">
      <div className="px-5 py-2 flex items-center flex-wrap gap-2">
        <LayoutGroup id="topic-focus-modes">
          <div className="inline-flex items-center gap-0.5 p-0.5 rounded-[var(--radius-sm)] bg-[var(--background-muted)] shrink-0">
            <ModeBtn m="highlight" label="برجسته‌سازی اخبار مرتبط" Icon={Eye} />
            <ModeBtn m="dim" label="کمرنگ کردن غیرمرتبط" Icon={EyeOff} />
            <ModeBtn m="filter" label="فقط اخبار مرتبط" Icon={Filter} />
          </div>
        </LayoutGroup>

        <div className="h-4 w-px bg-[var(--border-subtle)] shrink-0" />

        {onCombinatorChange && activeIds.length > 1 && (
          <>
            <button
              type="button"
              onClick={cycleCombinator}
              title="تغییر ترکیب موضوعات"
              className="shrink-0 px-2.5 py-1 rounded-[var(--radius-sm)] text-[11px] bg-[var(--card)] border border-[var(--border-subtle)] hover:border-[var(--border)] font-medium tabular-nums cursor-pointer whitespace-nowrap"
            >
              {combLabel}
            </button>
            <div className="h-4 w-px bg-[var(--border-subtle)] shrink-0" />
          </>
        )}

        {/* Topics Dropdown */}
        <details className="relative group [&_summary::-webkit-details-marker]:hidden shrink-0">
          <summary
            className={`list-none cursor-pointer select-none flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--radius-sm)] text-xs transition-colors border whitespace-nowrap ${
              activeIds.length
                ? "bg-[var(--primary)] text-[var(--primary-foreground)] border-transparent font-medium"
                : "bg-[var(--card)] hover:bg-[var(--background-muted)] text-[var(--foreground-muted)] border-[var(--border-subtle)]"
            }`}
          >
            <span>موضوعات</span>
            {activeIds.length > 0 && (
              <span className="text-[11px] tabular-nums opacity-85">
                · {activeIds.length.toLocaleString("fa-IR")}
              </span>
            )}
            <svg className="w-3 h-3 transition-transform duration-150 group-open:rotate-180" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9" /></svg>
          </summary>
          <div className="absolute z-30 mt-1.5 right-0 min-w-[250px] max-h-80 overflow-y-auto bg-[var(--popover)] border border-[var(--border)] rounded-[var(--radius-lg)] shadow-[var(--shadow-xl)] p-1.5 flex flex-col gap-1">
            {allTopics.map(t => {
              const cls = topicColorClasses(t.color);
              const active = activeIds.includes(t.id);
              const c = counts[t.id] || 0;
              const disabled = c === 0 && !active;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onToggle(t.id)}
                  onDoubleClick={() => t.custom && onEditCustom?.(t)}
                  title={t.custom ? "دابل‌کلیک برای ویرایش" : undefined}
                  disabled={disabled}
                  className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[var(--radius-md)] text-xs transition-colors border cursor-pointer ${
                    active
                      ? `${cls.chip} border-transparent ring-1 ${cls.ring}`
                      : disabled
                        ? "bg-transparent text-[var(--foreground-subtle)] border-transparent opacity-45 cursor-not-allowed"
                        : "bg-transparent hover:bg-[var(--background-muted)] text-[var(--foreground)] border-transparent"
                  }`}
                >
                  <span>{t.icon}</span>
                  <span className="font-medium flex-1 text-right truncate">{t.name}</span>
                  {sparks[t.id] && c > 0 && (
                    <TopicSparkline buckets={sparks[t.id]} />
                  )}
                  <span className="text-[11px] tabular-nums opacity-75">
                    {c.toLocaleString("fa-IR")}
                  </span>
                </button>
              );
            })}
            {onAddCustom && (
              <button
                type="button"
                onClick={onAddCustom}
                title="موضوع سفارشی"
                className="w-full flex items-center justify-center gap-1 px-2 py-1.5 mt-0.5 rounded-[var(--radius-md)] text-xs border border-dashed border-[var(--border)] text-[var(--foreground-muted)] hover:bg-[var(--background-muted)] transition-colors cursor-pointer"
              >
                <Plus className="w-3 h-3" /> موضوع سفارشی
              </button>
            )}
          </div>
        </details>

        {/* Category & Region Multi-Select Filter */}
        {onToggleCategory && (
          <div className="relative shrink-0">
            <button
              type="button"
              data-testid="list-category-filter"
              aria-expanded={openMenu === "categories"}
              onClick={() => setOpenMenu(m => m === "categories" ? null : "categories")}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--radius-sm)] text-xs transition-colors border whitespace-nowrap cursor-pointer ${
                hasCatOrRegion
                  ? "bg-[var(--primary)] text-[var(--primary-foreground)] border-transparent font-medium"
                  : "bg-[var(--card)] hover:bg-[var(--background-muted)] text-[var(--foreground-muted)] border-[var(--border-subtle)]"
              }`}
            >
              <FolderTree className="w-3.5 h-3.5 opacity-80" />
              <span>دسته‌بندی‌ها</span>
              {hasCatOrRegion && (
                <span className="text-[11px] tabular-nums opacity-85">
                  · {(selectedCategories.length || (regionFilter !== "all" ? 1 : 0)).toLocaleString("fa-IR")}
                </span>
              )}
              <svg className={`w-3 h-3 transition-transform duration-150 ${openMenu === "categories" ? "rotate-180" : ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9" /></svg>
            </button>

            <AnimatePresence>
              {openMenu === "categories" && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.98 }}
                  transition={{ duration: 0.14, ease: EASE_OUT_EXPO }}
                  className="absolute z-50 mt-1.5 right-0 w-72 bg-[var(--card)] border border-[var(--border)] rounded-[var(--radius-lg)] shadow-[var(--shadow-xl)] p-2.5 flex flex-col gap-2"
                >
                  {onRegionChange && (
                    <div>
                      <div className="text-[10.5px] font-semibold text-[var(--foreground-subtle)] mb-1 flex items-center gap-1">
                        <Globe2 className="w-3 h-3" /> حوزهٔ جغرافیایی
                      </div>
                      <div role="group" aria-label="فیلتر جغرافیایی" className="grid grid-cols-3 gap-1 p-0.5 bg-[var(--background-muted)] rounded-[var(--radius-sm)]">
                        {([
                          { id: "all" as const, label: "همه" },
                          { id: "domestic" as const, label: "ایران" },
                          { id: "international" as const, label: "بین‌الملل" },
                        ]).map((r) => (
                          <button
                            key={r.id}
                            type="button"
                            data-testid={`region-filter-${r.id}`}
                            aria-pressed={regionFilter === r.id}
                            onClick={() => onRegionChange(r.id)}
                            className={`px-2 py-1 rounded-[var(--radius-xs)] text-[11px] font-medium transition-colors cursor-pointer ${
                              regionFilter === r.id
                                ? "bg-[var(--card)] text-[var(--foreground)] shadow-[var(--shadow-xs)]"
                                : "text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                            }`}
                          >
                            {r.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {categoryFacets.length > 6 && (
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-[var(--foreground-subtle)] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        value={catSearch}
                        onChange={(e) => setCatSearch(e.target.value)}
                        placeholder="جستجوی دسته…"
                        className="w-full pr-8 pl-2.5 py-1 text-xs bg-[var(--background-subtle)] border border-[var(--border-subtle)] rounded-[var(--radius-sm)] outline-none focus:border-[var(--brand-500)]"
                      />
                    </div>
                  )}

                  <div className="max-h-56 overflow-y-auto space-y-0.5">
                    {filteredCategories.length === 0 ? (
                      <div className="py-4 text-center text-[11px] text-[var(--foreground-subtle)]">
                        دسته‌ای یافت نشد
                      </div>
                    ) : (
                      filteredCategories.map((cat) => {
                        const checked = selectedCategories.includes(cat.name);
                        return (
                          <button
                            key={cat.name}
                            type="button"
                            data-testid={`category-option-${cat.name}`}
                            aria-pressed={checked}
                            onClick={() => onToggleCategory(cat.name)}
                            className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-[var(--radius-sm)] text-xs text-right transition-colors cursor-pointer ${
                              checked
                                ? "bg-[var(--accent)] text-[var(--accent-foreground)] font-medium"
                                : "hover:bg-[var(--background-muted)] text-[var(--foreground)]"
                            }`}
                          >
                            <span
                              className={`w-3.5 h-3.5 rounded-[3px] border grid place-items-center shrink-0 ${
                                checked
                                  ? "bg-[var(--primary)] border-[var(--primary)] text-[var(--primary-foreground)]"
                                  : "border-[var(--border)] bg-[var(--card)]"
                              }`}
                            >
                              {checked && <Check className="w-2.5 h-2.5" />}
                            </span>
                            <span className="flex-1 truncate" title={cat.name}>
                              {cat.shortLabel}
                            </span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--background-muted)] text-[var(--foreground-subtle)] shrink-0">
                              {cat.group === "international" ? "جهان" : "ایران"}
                            </span>
                            <span className="text-[11px] tabular-nums text-[var(--foreground-subtle)] shrink-0">
                              {cat.count.toLocaleString("fa-IR")}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>

                  {hasCatOrRegion && onClearCategories && (
                    <button
                      type="button"
                      onClick={() => { onClearCategories(); setCatSearch(""); }}
                      className="w-full py-1.5 text-[11px] font-medium text-[var(--brand-600)] dark:text-[var(--brand-400)] hover:bg-[var(--background-muted)] rounded-[var(--radius-sm)] border-t border-[var(--border-subtle)] cursor-pointer"
                    >
                      پاک کردن فیلتر دسته‌بندی‌ها
                    </button>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {/* Topic & Custom Tagging Filter */}
        {onToggleTag && (
          <div className="relative shrink-0">
            <button
              type="button"
              data-testid="list-tag-filter"
              aria-expanded={openMenu === "tags"}
              onClick={() => setOpenMenu(m => m === "tags" ? null : "tags")}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--radius-sm)] text-xs transition-colors border whitespace-nowrap cursor-pointer ${
                hasTagFilter
                  ? "bg-[var(--primary)] text-[var(--primary-foreground)] border-transparent font-medium"
                  : "bg-[var(--card)] hover:bg-[var(--background-muted)] text-[var(--foreground-muted)] border-[var(--border-subtle)]"
              }`}
            >
              <Tags className="w-3.5 h-3.5 opacity-80" />
              <span>برچسب‌های موضوعی</span>
              {hasTagFilter && (
                <span className="text-[11px] tabular-nums opacity-85">
                  · {(selectedTags.length || (untaggedOnly ? 1 : 0)).toLocaleString("fa-IR")}
                </span>
              )}
              <svg className={`w-3 h-3 transition-transform duration-150 ${openMenu === "tags" ? "rotate-180" : ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9" /></svg>
            </button>

            <AnimatePresence>
              {openMenu === "tags" && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.98 }}
                  transition={{ duration: 0.14, ease: EASE_OUT_EXPO }}
                  className="absolute z-50 mt-1.5 right-0 w-80 bg-[var(--card)] border border-[var(--border)] rounded-[var(--radius-lg)] shadow-[var(--shadow-xl)] p-2.5 flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[11px] font-semibold text-[var(--foreground-muted)]">فیلتر و برچسب‌گذاری پیشرفته</div>
                    {onTagMatchModeChange && selectedTags.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onTagMatchModeChange(tagMatchMode === "any" ? "all" : "any")}
                        className="px-2 py-0.5 rounded-[var(--radius-xs)] text-[10.5px] bg-[var(--background-muted)] text-[var(--foreground)] font-medium cursor-pointer"
                      >
                        {tagMatchMode === "any" ? "تطبیق: هرکدام" : "تطبیق: همه با هم"}
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <div className="relative flex-1">
                      <Search className="w-3.5 h-3.5 text-[var(--foreground-subtle)] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        value={tagSearch}
                        onChange={(e) => setTagSearch(e.target.value)}
                        placeholder="جستجوی برچسب…"
                        className="w-full pr-8 pl-2.5 py-1 text-xs bg-[var(--background-subtle)] border border-[var(--border-subtle)] rounded-[var(--radius-sm)] outline-none focus:border-[var(--brand-500)]"
                      />
                    </div>
                    {onUntaggedOnlyChange && (
                      <button
                        type="button"
                        data-testid="filter-untagged-toggle"
                        aria-pressed={untaggedOnly}
                        onClick={() => onUntaggedOnlyChange(!untaggedOnly)}
                        className={`px-2 py-1 rounded-[var(--radius-sm)] text-[11px] border whitespace-nowrap cursor-pointer ${
                          untaggedOnly
                            ? "bg-[var(--accent)] border-[var(--brand-500)] text-[var(--accent-foreground)] font-medium"
                            : "bg-[var(--card)] border-[var(--border-subtle)] text-[var(--foreground-muted)] hover:bg-[var(--background-muted)]"
                        }`}
                      >
                        بدون برچسب
                      </button>
                    )}
                  </div>

                  <div className="max-h-52 overflow-y-auto space-y-2.5 pl-0.5">
                    {userTagFacets.length > 0 && (
                      <div>
                        <div className="text-[10.5px] font-semibold text-[var(--foreground-subtle)] mb-1">برچسب‌های سفارشی</div>
                        <div className="flex flex-wrap gap-1">
                          {userTagFacets.map((tf) => {
                            const active = selectedTags.includes(tf.tag);
                            return (
                              <button
                                key={`u-${tf.tag}`}
                                type="button"
                                data-testid={`tag-option-${tf.tag}`}
                                aria-pressed={active}
                                onClick={() => onToggleTag(tf.tag)}
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-xs)] text-[11px] border transition-colors cursor-pointer ${
                                  active
                                    ? "bg-[var(--primary)] text-[var(--primary-foreground)] border-transparent font-medium"
                                    : "bg-[var(--background-subtle)] hover:bg-[var(--background-muted)] text-[var(--foreground)] border-[var(--border-subtle)]"
                                }`}
                              >
                                <span>#{tf.tag}</span>
                                <span className="tabular-nums opacity-75">{tf.count.toLocaleString("fa-IR")}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {topicTagFacets.length > 0 && (
                      <div>
                        <div className="text-[10.5px] font-semibold text-[var(--foreground-subtle)] mb-1">موضوعات استخراج‌شدهٔ هوشمند</div>
                        <div className="flex flex-wrap gap-1">
                          {topicTagFacets.map((tf) => {
                            const active = selectedTags.includes(tf.tag);
                            return (
                              <button
                                key={`t-${tf.tag}`}
                                type="button"
                                data-testid={`tag-option-${tf.tag}`}
                                aria-pressed={active}
                                onClick={() => onToggleTag(tf.tag)}
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded-[var(--radius-xs)] text-[11px] border transition-colors cursor-pointer ${
                                  active
                                    ? "bg-[var(--primary)] text-[var(--primary-foreground)] border-transparent font-medium"
                                    : "bg-[var(--card)] hover:bg-[var(--background-muted)] text-[var(--foreground-muted)] border-[var(--border-subtle)]"
                                }`}
                              >
                                {tf.icon && <span>{tf.icon}</span>}
                                <span>{tf.tag}</span>
                                <span className="tabular-nums opacity-70">{tf.count.toLocaleString("fa-IR")}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {userTagFacets.length === 0 && topicTagFacets.length === 0 && (
                      <div className="py-3 text-center text-[11px] text-[var(--foreground-subtle)]">
                        برچسبی یافت نشد
                      </div>
                    )}
                  </div>

                  {(onBulkTagVisible || onAutoTagVisible) && (
                    <div className="pt-2 border-t border-[var(--border-subtle)] space-y-1.5">
                      <div className="text-[10.5px] font-semibold text-[var(--foreground-subtle)]">
                        برچسب‌گذاری گروهی روی فهرست فعلی
                      </div>
                      {onBulkTagVisible && (
                        <div className="flex items-center gap-1">
                          <input
                            data-testid="bulk-tag-input"
                            value={bulkTagInput}
                            onChange={(e) => setBulkTagInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                handleBulkSubmit();
                              }
                            }}
                            placeholder="نام برچسب گروهی…"
                            className="flex-1 min-w-0 px-2 py-1 text-xs bg-[var(--background-subtle)] border border-[var(--border-subtle)] rounded-[var(--radius-sm)] outline-none focus:border-[var(--brand-500)]"
                          />
                          <button
                            type="button"
                            data-testid="bulk-tag-apply"
                            onClick={handleBulkSubmit}
                            disabled={!bulkTagInput.trim()}
                            className="px-2.5 py-1 rounded-[var(--radius-sm)] text-[11px] font-medium bg-[var(--primary)] text-[var(--primary-foreground)] disabled:opacity-45 cursor-pointer whitespace-nowrap"
                          >
                            اعمال
                          </button>
                        </div>
                      )}
                      {onAutoTagVisible && (
                        <button
                          type="button"
                          data-testid="bulk-auto-tag"
                          onClick={onAutoTagVisible}
                          className="w-full py-1.5 px-2.5 rounded-[var(--radius-sm)] text-[11px] font-medium bg-[var(--background-muted)] hover:bg-[var(--accent)] text-[var(--foreground)] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-[var(--brand-500)]" />
                          <span>برچسب‌گذاری خودکار موضوعی برای خبرهای فهرست</span>
                        </button>
                      )}
                    </div>
                  )}

                  {hasTagFilter && onClearTags && (
                    <button
                      type="button"
                      onClick={() => { onClearTags(); setTagSearch(""); }}
                      className="w-full py-1 text-[11px] font-medium text-[var(--brand-600)] dark:text-[var(--brand-400)] hover:bg-[var(--background-muted)] rounded-[var(--radius-sm)] cursor-pointer"
                    >
                      پاک کردن فیلتر برچسب‌ها
                    </button>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}

        {/* Smart Filters */}
        <details className="relative group [&_summary::-webkit-details-marker]:hidden shrink-0 text-xs">
          <summary
            className={`list-none cursor-pointer select-none flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--radius-sm)] border transition-colors whitespace-nowrap ${
              smartActive
                ? "bg-[var(--primary)] text-[var(--primary-foreground)] border-transparent font-medium"
                : "bg-[var(--card)] border-[var(--border-subtle)] hover:bg-[var(--background-muted)] text-[var(--foreground-muted)]"
            }`}
          >
            {(() => {
              const af = SMART_FILTERS.find(f => f.id === smartActive);
              return af ? (
                <>
                  <span>{af.icon}</span>
                  <span>{af.name}</span>
                  <span className="tabular-nums opacity-80">· {(smartCounts[af.id] || 0).toLocaleString("fa-IR")}</span>
                </>
              ) : (
                <>
                  <Filter className="w-3 h-3 opacity-75" />
                  <span>فیلتر هوشمند</span>
                </>
              );
            })()}
            <svg className="w-3 h-3 transition-transform duration-150 group-open:rotate-180" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9" /></svg>
          </summary>
          <div className="absolute z-50 mt-1.5 right-0 min-w-[220px] max-h-72 overflow-y-auto bg-[var(--card)] border border-[var(--border)] rounded-[var(--radius-lg)] shadow-[var(--shadow-xl)] p-1.5">
            <button
              type="button"
              onClick={(e) => { onSmartChange(null); (e.currentTarget.closest("details") as HTMLDetailsElement | null)?.removeAttribute("open"); }}
              className={`w-full text-right flex items-center gap-2 px-2.5 py-1.5 rounded-[var(--radius-md)] transition-colors cursor-pointer ${
                !smartActive ? "bg-[var(--accent)] text-[var(--accent-foreground)] font-semibold" : "hover:bg-[var(--background-muted)] text-[var(--foreground)]"
              }`}
            >
              <span className="flex-1">همه مقالات (بدون فیلتر)</span>
            </button>
            {SMART_FILTERS.map(f => {
              const active = smartActive === f.id;
              const c = smartCounts[f.id] || 0;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={(e) => { onSmartChange(active ? null : f.id); (e.currentTarget.closest("details") as HTMLDetailsElement | null)?.removeAttribute("open"); }}
                  title={f.description}
                  disabled={!active && c === 0}
                  className={`w-full text-right flex items-center gap-2 px-2.5 py-1.5 rounded-[var(--radius-md)] transition-colors cursor-pointer ${
                    active
                      ? "bg-[var(--accent)] text-[var(--accent-foreground)] font-semibold"
                      : c === 0
                        ? "opacity-40 cursor-not-allowed text-[var(--foreground-subtle)]"
                        : "hover:bg-[var(--background-muted)] text-[var(--foreground)]"
                  }`}
                >
                  <span className="shrink-0">{f.icon}</span>
                  <span className="flex-1 truncate">{f.name}</span>
                  <span className="tabular-nums text-[11px] opacity-70">{c.toLocaleString("fa-IR")}</span>
                </button>
              );
            })}
          </div>
        </details>

        <button
          type="button"
          onClick={() => setMuteOpen(o => !o)}
          title="فیلتر واژگان بی‌صدا (Mute)"
          className={`shrink-0 flex items-center gap-1.5 px-2.5 py-1 rounded-[var(--radius-sm)] border text-xs transition-colors cursor-pointer whitespace-nowrap ${
            muteWords.length
              ? "bg-rose-500/12 border-rose-500/30 text-rose-700 dark:text-rose-300 font-medium"
              : "bg-[var(--card)] border-[var(--border-subtle)] hover:bg-[var(--background-muted)] text-[var(--foreground-muted)]"
          }`}
        >
          <VolumeX className="w-3.5 h-3.5" />
          <span>بی‌صدا</span>
          {muteWords.length > 0 && <span className="tabular-nums">· {muteWords.length.toLocaleString("fa-IR")}</span>}
        </button>

        {hasTopicActive && (
          <div className="flex items-center gap-1.5 shrink-0 mr-auto">
            <span className="text-[11px] text-[var(--foreground-subtle)] tabular-nums whitespace-nowrap">
              {matchedTotal.toLocaleString("fa-IR")} از {articles.length.toLocaleString("fa-IR")} منطبق
            </span>
            <button
              type="button"
              onClick={copyShareLink}
              title="کپی پیوند فیلتر موضوعی"
              aria-label="کپی پیوند فیلتر موضوعی"
              className="p-1 rounded-[var(--radius-xs)] hover:bg-[var(--background-muted)] text-[var(--foreground-muted)] cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Link2 className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={onClear}
              title="پاک کردن فیلتر موضوعی"
              aria-label="پاک کردن فیلتر موضوعی"
              className="p-1 rounded-[var(--radius-xs)] hover:bg-[var(--background-muted)] text-[var(--foreground-muted)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Active Category, Tag, Region & Topic Chips Strip */}
      {hasAnyFilterSummary && (
        <div
          data-testid="active-filter-strip"
          className="px-5 pb-2 pt-0.5 flex items-center gap-1.5 flex-wrap text-[11px]"
        >
          {typeof filteredCount === "number" && (
            <span className="text-[var(--foreground-subtle)] tabular-nums ml-1">
              نتیجه: {filteredCount.toLocaleString("fa-IR")} خبر
            </span>
          )}
          {regionFilter !== "all" && onRegionChange && (
            <button
              type="button"
              onClick={() => onRegionChange("all")}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-xs)] bg-[var(--accent)] text-[var(--accent-foreground)] border border-[var(--brand-300)]/40 cursor-pointer"
            >
              <span>حوزه: {regionFilter === "domestic" ? "ایران" : "بین‌الملل"}</span>
              <X className="w-3 h-3 opacity-75" />
            </button>
          )}
          {selectedCategories.map((cat) => (
            <button
              key={`fc-${cat}`}
              type="button"
              onClick={() => onToggleCategory?.(cat)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-xs)] bg-[var(--card)] text-[var(--foreground)] border border-[var(--border)] cursor-pointer hover:border-rose-400"
            >
              <span>دسته: {formatShortCategoryLabel(cat)}</span>
              <X className="w-3 h-3 opacity-70" />
            </button>
          ))}
          {untaggedOnly && onUntaggedOnlyChange && (
            <button
              type="button"
              onClick={() => onUntaggedOnlyChange(false)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-xs)] bg-[var(--card)] text-[var(--foreground)] border border-[var(--border)] cursor-pointer"
            >
              <span>فقط بدون برچسب</span>
              <X className="w-3 h-3 opacity-70" />
            </button>
          )}
          {selectedTags.map((t) => (
            <button
              key={`ft-${t}`}
              type="button"
              onClick={() => onToggleTag?.(t)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-xs)] bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 cursor-pointer"
            >
              <span>#{t}</span>
              <X className="w-3 h-3 opacity-75" />
            </button>
          ))}
          {onClearAllFilters && (
            <button
              type="button"
              data-testid="clear-all-list-filters"
              onClick={onClearAllFilters}
              className="mr-auto text-[11px] font-medium text-[var(--brand-600)] dark:text-[var(--brand-400)] hover:underline cursor-pointer"
            >
              پاک کردن همه فیلترها
            </button>
          )}
        </div>
      )}

      <AnimatePresence initial={false}>
        {muteOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
            className="overflow-hidden"
          >
            <div className="px-5 pb-2.5 pt-0.5 flex items-center gap-1.5 flex-wrap">
              {muteWords.map(w => (
                <span key={w} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-xs)] text-[11px] bg-rose-500/12 text-rose-700 dark:text-rose-300 border border-rose-500/20">
                  {w}
                  <button
                    type="button"
                    onClick={() => onMuteChange(muteWords.filter(x => x !== w))}
                    aria-label={`حذف واژه ${w}`}
                    className="hover:opacity-70 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
              <input
                value={muteInput}
                onChange={e => setMuteInput(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addMuteWord(); } }}
                placeholder="واژهٔ مورد نظر برای پنهان‌سازی…"
                className="flex-1 min-w-[160px] max-w-xs px-2.5 py-1 text-xs bg-[var(--card)] border border-[var(--border-subtle)] rounded-[var(--radius-sm)] outline-none focus:border-[var(--brand-500)]"
              />
              <button
                type="button"
                onClick={addMuteWord}
                aria-label="افزودن واژه بی‌صدا"
                className="px-2.5 py-1 rounded-[var(--radius-sm)] text-xs bg-[var(--primary)] text-[var(--primary-foreground)] hover:bg-[var(--primary-hover)] flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3 h-3" /> افزودن
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

