import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, Columns3, Network, Sunrise, Workflow } from "lucide-react";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { DensityProvider, SkeletonStyles } from "./components/kian";
import { EASE_OUT_EXPO, SPRING_PILL, computeRtlStageDelta } from "./motionChoreography";
import {
  type MainWorkspaceTab,
  resolveWorkspaceTabForView,
  sanitizeSidebarCollapsed,
  sanitizeWorkspaceTab,
  toggleSidebarCollapsed,
} from "./workspaceTabState";
import { Sidebar } from "./components/Sidebar";
import { ArticleList } from "./components/ArticleList";
import { ArticleView } from "./components/ArticleView";
import { useKeyboardShortcuts } from "./components/useKeyboardShortcuts";
import type { SavedSearch } from "./savedSearches";
import { applySearch } from "./savedSearches";
import type { TopicQuery } from "./timeline";
import { relatedArticles } from "./knowledge";
import { buildIndex, semanticSearch } from "./semanticSearch";
import { setupPWA } from "./pwa";
import { useAutomationHeartbeat } from "./useAutomationHeartbeat";
import { offlineCache } from "./offlineCache";
import { useTheme } from "./components/ThemeToggle";
import type { SortMode } from "./components/ArticleList";
import { api, RemoteArticle, RemoteFeed } from "./api";
import { Toaster, toast } from "sonner";
import {
  useAutoTranslateTitles,
  getAutoTranslate,
  setAutoTranslate,
  useDedupeArticles,
  getTitleFa,
  setTitleFa,
  getPreviewFa,
  setPreviewFa,
} from "./translationCache";
import { articleNeedsPersianTranslation, hydrateArticlesWithTranslationCache } from "./translationHelpers";
import { studioUserId } from "./components/mobile/studio/studio";
import { seedMediaDirectory, directorySeeded } from "./seedDirectory";
import { articles as sampleArticles } from "./data";
import type { Article } from "./data";
import { searchArticles, dedupeArticles } from "./textsearch";
import { duplicatesForArticle } from "./duplicates";
import { TopicFocusBar } from "./components/TopicFocusBar";
import { TopicFocusStyles } from "./components/TopicFocusStyles";
import { TopicPctSync } from "./components/TopicPctSync";
import { TopicHighlightSync } from "./components/TopicHighlightSync";
import { TopicMinimap } from "./components/TopicMinimap";
import { TopicJumpCounter } from "./components/TopicJumpCounter";
import {
  scoreAll, scoreArticleForTopic, scoreAllPerTopic, combineForArticle,
  loadActiveTopicIds, saveActiveTopicIds,
  loadFocusMode, saveFocusMode, BUILT_IN_TOPICS,
  loadCustomTopics, saveCustomTopics,
  loadCombinator, saveCombinator,
  type FocusMode, type Topic, type Combinator,
} from "./topics";
import { FloatingAiAssistant } from "./components/FloatingAiAssistant";
import { useIsMobile } from "./components/mobile/hooks/useBreakpoint";
import {
  applySmartFilter, applyMute, loadMuteWords, saveMuteWords,
  loadActiveSmart, saveActiveSmart, type SmartFilterId,
} from "./smartFilters";
import {
  buildFeedLookup,
  extractTagFacets,
  inferArticleTopicTags,
  matchesCategoryFilters,
  matchesTagFilters,
  mergeTagIntoArticleTags,
  normalizeTagLabel,
  type RegionFilter,
  type TagMatchMode,
} from "./articleTaggingFilters";

const DesktopStudio = lazy(() => import("./components/mobile/studio/DesktopStudio").then(m => ({ default: m.DesktopStudio })));
const MobileAppExperience = lazy(() => import("./components/MobileAppExperience").then(m => ({ default: m.MobileAppExperience })));
const DailyDigest = lazy(() => import("./components/DailyDigest").then(m => ({ default: m.DailyDigest })));
const MediaAnalyticsDashboard = lazy(() => import("./components/analytics/MediaAnalyticsDashboard").then(m => ({ default: m.MediaAnalyticsDashboard })));
const GraphView = lazy(() => import("./components/GraphView").then(m => ({ default: m.GraphView })));
const InternationalView = lazy(() => import("./components/InternationalView").then(m => ({ default: m.InternationalView })));
const MonitoringRoom = lazy(() => import("./components/room/MonitoringRoom").then(m => ({ default: m.MonitoringRoom })));
const SocialListening = lazy(() => import("./components/SocialListening").then(m => ({ default: m.SocialListening })));
const WatchView = lazy(() => import("./components/WatchView").then(m => ({ default: m.WatchView })));
const NewspackBuilder = lazy(() => import("./components/newspack/NewspackBuilder").then(m => ({ default: m.NewspackBuilder })));
const ReadingMode = lazy(() => import("./components/ReadingMode").then(m => ({ default: m.ReadingMode })));
const AddFeedDialog = lazy(() => import("./components/AddFeedDialog").then(m => ({ default: m.AddFeedDialog })));
const OpmlDialog = lazy(() => import("./components/OpmlDialog").then(m => ({ default: m.OpmlDialog })));
const ShortcutsDialog = lazy(() => import("./components/ShortcutsDialog").then(m => ({ default: m.ShortcutsDialog })));
const RulesDialog = lazy(() => import("./components/RulesDialog").then(m => ({ default: m.RulesDialog })));
const CommandPalette = lazy(() => import("./components/CommandPalette").then(m => ({ default: m.CommandPalette })));
const SourceHub = lazy(() => import("./components/SourceHub").then(m => ({ default: m.SourceHub })));
const SavedSearches = lazy(() => import("./components/SavedSearches").then(m => ({ default: m.SavedSearches })));
const TimelineView = lazy(() => import("./components/TimelineView").then(m => ({ default: m.TimelineView })));
const KnowledgePanel = lazy(() => import("./components/KnowledgePanel").then(m => ({ default: m.KnowledgePanel })));
const Notes = lazy(() => import("./components/Notes").then(m => ({ default: m.Notes })));
const TopicBuilder = lazy(() => import("./components/TopicBuilder").then(m => ({ default: m.TopicBuilder })));

function LazyStageFallback() {
  return (
    <div className="flex-1 flex items-center justify-center p-8 text-xs text-[var(--foreground-subtle)]">
      در حال بارگذاری بخش…
    </div>
  );
}

function toArticle(a: RemoteArticle & { category?: string }): Article {
  const ms = a.date ? Date.parse(a.date) || undefined : undefined;
  return {
    id: a.id,
    feedId: a.feedId,
    title: a.title,
    source: a.source,
    sourceIcon: a.sourceIcon,
    author: a.author,
    date: a.date && ms ? new Date(ms).toLocaleString("fa-IR") : (a.date || ""),
    dateMs: ms,
    publishedAt: ms,
    readTime: a.readTime,
    preview: a.preview,
    content: a.content,
    image: a.image,
    starred: a.starred,
    read: a.read,
    category: (a as any).category || a.feedId,
    tags: a.tags || [],
    link: a.link,
    lang: a.lang,
  };
}

const AUTO_REFRESH_MS = 5 * 60 * 1000;

export default function App() {
  const { theme, toggle: toggleTheme } = useTheme();
  const [feeds, setFeeds] = useState<RemoteFeed[]>([]);
  const [items, setItems] = useState<Article[]>(sampleArticles);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeView, setActiveView] = useState("all");
  const [selectedFeed, setSelectedFeed] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(() =>
    typeof window !== "undefined" && window.innerWidth >= 768 && sampleArticles.length > 0
      ? sampleArticles[0].id
      : null
  );
  const [viewMode, setViewMode] = useState<'cards' | 'list' | 'magazine'>('list');
  const [addOpen, setAddOpen] = useState(false);
  const [opmlOpen, setOpmlOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>('newest');
  const [searchResults, setSearchResults] = useState<Article[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [feedStatus, setFeedStatus] = useState<Record<string, { ok: boolean; error?: string }>>({});
  const [search, setSearch] = useState("");
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);
  const [mobileDrawer, setMobileDrawer] = useState(false);
  const [savedIds, setSavedIds] = useState<Set<string>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem("saved") || "[]")); } catch { return new Set(); }
  });
  const feedCacheRef = useRef<Map<string, Article[]>>(new Map());
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [readingMode, setReadingMode] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [showDigest, setShowDigest] = useState(false);
  const [hubOpen, setHubOpen] = useState(false);
  const [savedSearchesOpen, setSavedSearchesOpen] = useState(false);
  const [activeSearch, setActiveSearch] = useState<SavedSearch | null>(null);
  const [knowledgeOpen, setKnowledgeOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [timelineOpen, setTimelineOpen] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);
  const [studioInitialView, setStudioInitialView] = useState<"workspace" | "visual_flow" | "hub">("visual_flow");
  const [workspaceTab, setWorkspaceTab] = useState<MainWorkspaceTab>(() => {
    try {
      return sanitizeWorkspaceTab(localStorage.getItem("kian.workspaceTab"));
    } catch {
      return "reader";
    }
  });
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return sanitizeSidebarCollapsed(localStorage.getItem("kian.sidebarCollapsed"));
    } catch {
      return false;
    }
  });
  const [timelineTopic, setTimelineTopic] = useState<TopicQuery | null>(null);
  const [activeAiModel, setActiveAiModel] = useState<string>("gpt-6-astra");

  useEffect(() => {
    let active = true;
    api.aiGetConfig(studioUserId())
      .then(cfg => {
        if (active && cfg?.model) setActiveAiModel(cfg.model);
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem("kian.workspaceTab", workspaceTab);
    } catch {
      // ignore
    }
  }, [workspaceTab]);

  useEffect(() => {
    try {
      localStorage.setItem("kian.sidebarCollapsed", String(sidebarCollapsed));
    } catch {
      // ignore
    }
  }, [sidebarCollapsed]);

  const prevWorkspaceTabRef = useRef<MainWorkspaceTab>(workspaceTab);
  const [stageDelta, setStageDelta] = useState<{ enterX: number; exitX: number }>({ enterX: 0, exitX: 0 });

  const selectWorkspaceTab = useCallback((tab: MainWorkspaceTab) => {
    const delta = computeRtlStageDelta(prevWorkspaceTabRef.current, tab);
    prevWorkspaceTabRef.current = tab;
    setStageDelta({ enterX: delta.enterX, exitX: delta.exitX });
    setWorkspaceTab(tab);
    setShowStats(false);
    setShowDigest(false);
    if (tab === "graph") {
      setActiveView("graph");
    } else if (tab === "reader") {
      setActiveView(prev => (prev === "graph" ? "all" : prev));
    }
  }, []);

  useEffect(() => { setupPWA(); }, []);
  useAutomationHeartbeat();
  useEffect(() => {
    import("./components/mobile/utils/accent").then(({ loadAccentId, applyAccent }) => {
      applyAccent(loadAccentId());
    });
  }, []);
  useEffect(() => { setShowStats(false); setShowDigest(false); }, [activeView, selectedFeed, selectedCategory]);

  const loadAll = useCallback(async (opts: { feedId?: string; category?: string } = {}) => {
    setLoading(true);
    setError(null);
    try {
      const [feedsList, remote] = await Promise.all([
        api.listFeeds(),
        api.listArticles(
          opts.feedId
            ? { feedId: opts.feedId, limit: 100 }
            : opts.category
              ? { category: opts.category, limit: 200 }
              : { limit: 600 }
        ),
      ]);
      setFeeds(feedsList);
      const mapped = hydrateArticlesWithTranslationCache(
        remote.map(toArticle),
        getTitleFa,
        getPreviewFa,
      );
      // Dedupe by id, then collapse cross-feed duplicates (same story, many outlets).
      const articleSig = (a: Article): string => {
        const link = (a.link || "")
          .trim()
          .replace(/^https?:\/\//i, "")
          .replace(/^www\./i, "")
          .replace(/[#?].*$/, "")
          .replace(/\/+$/, "")
          .toLowerCase();
        if (link) return "l:" + link;
        const t = (a.titleOriginal || a.title || "")
          .toLowerCase()
          .replace(/[ً-ْ]/g, "")
          .replace(/ی/g, "ي").replace(/ک/g, "ك")
          .replace(/[^\p{L}\p{N}]+/gu, " ")
          .trim();
        return "t:" + t.slice(0, 90);
      };
      const dedupe = (arr: Article[]) => {
        const seenId = new Set<string>();
        const seenSig = new Set<string>();
        return arr.filter(a => {
          if (seenId.has(a.id)) return false;
          seenId.add(a.id);
          const sig = articleSig(a);
          if (seenSig.has(sig)) return false;
          seenSig.add(sig);
          return true;
        });
      };
      if (opts.feedId) {
        feedCacheRef.current.set(opts.feedId, mapped);
        const newIds = new Set(mapped.map(m => m.id));
        setItems(prev => dedupe([...mapped, ...prev.filter(a => !newIds.has(a.id))]));
      } else if (opts.category) {
        feedCacheRef.current.set(`cat:${opts.category}`, mapped);
        const newIds = new Set(mapped.map(m => m.id));
        setItems(prev => dedupe([...mapped, ...prev.filter(a => !newIds.has(a.id))]));
      } else if (mapped.length === 0) {
        setItems(sampleArticles);
        if (typeof window !== "undefined" && window.innerWidth >= 768 && sampleArticles.length > 0) {
          setSelectedId(prev => prev ?? sampleArticles[0].id);
        }
      } else {
        const deduped = dedupe(mapped);
        setItems(deduped);
        if (typeof window !== "undefined" && window.innerWidth >= 768 && deduped.length > 0) {
          setSelectedId(prev => (deduped.some(x => x.id === prev) ? prev : deduped[0].id));
        }
      }
      if (mapped.length) offlineCache.saveBatch(mapped).catch(() => {});
      setLastRefresh(new Date());
      try { const s = await api.feedStatus(); setFeedStatus(s); } catch {}
    } catch (e) {
      console.log("load error:", e);
      try {
        const cached = await offlineCache.getAll();
        if (cached.length) {
          setItems(cached);
          setError("آفلاین — نمایش مقالات ذخیره‌شده محلی");
        } else {
          setError("خطا در دریافت خوراک‌ها. نمایش داده‌های نمونه.");
          if (items.length === 0) setItems(sampleArticles);
        }
      } catch {
        setError("خطا در دریافت خوراک‌ها.");
        if (items.length === 0) setItems(sampleArticles);
      }
    } finally {
      setLoading(false);
    }
  }, [items.length]);

  useEffect(() => {
    (async () => {
      // On first run (or after a directory-version bump), wipe existing feeds
      // and import the full CSV media directory (domestic Iran + international).
      try {
        if (!directorySeeded()) {
          const n = await seedMediaDirectory();
          if (n > 0) console.log(`Media directory seeded: ${n} feeds imported.`);
        }
      } catch (e) {
        console.log("Media directory seed failed:", e);
      }
      await loadAll();
    })();
    offlineCache.prune().catch(() => {});
  }, []);

  // Seamless headline + summary auto-translation (default ON, persisted in client + server caches).
  const translateAll = useAutoTranslateTitles();
  const toggleTranslateAll = useCallback(() => {
    setAutoTranslate(!getAutoTranslate());
  }, []);

  const dedupeOn = useDedupeArticles();

  const triedTextsRef = useRef<Set<string>>(new Set());
  const [translatingIds, setTranslatingIds] = useState<Set<string>>(new Set());

  // Translate both headlines and card summaries to Persian (batched + cached).
  const translateTitlesByIds = useCallback(async (ids: string[]) => {
    const wanted = new Set(ids);
    const pending: { id: string; needTitle: boolean; needPreview: boolean; titleSrc: string; previewSrc: string }[] = [];
    for (const a of items) {
      if (!wanted.has(a.id)) continue;
      const { needTitle, needPreview } = articleNeedsPersianTranslation(a);
      const titleSrc = a.titleOriginal || a.title || "";
      const previewSrc = a.previewOriginal || a.preview || "";
      const wantTitle = needTitle && !triedTextsRef.current.has(titleSrc);
      const wantPreview = needPreview && !triedTextsRef.current.has(previewSrc);
      if (wantTitle || wantPreview) {
        pending.push({ id: a.id, needTitle: wantTitle, needPreview: wantPreview, titleSrc, previewSrc });
      }
    }
    if (pending.length === 0) return;

    const toFetchSet = new Set<string>();
    const titleMap: Record<string, string> = {};
    const previewMap: Record<string, string> = {};

    for (const p of pending) {
      if (p.needTitle) {
        const cached = getTitleFa(p.titleSrc);
        if (cached) titleMap[p.titleSrc] = cached;
        else {
          triedTextsRef.current.add(p.titleSrc);
          toFetchSet.add(p.titleSrc);
        }
      }
      if (p.needPreview) {
        const cached = getPreviewFa(p.previewSrc);
        if (cached) previewMap[p.previewSrc] = cached;
        else {
          triedTextsRef.current.add(p.previewSrc);
          toFetchSet.add(p.previewSrc);
        }
      }
    }

    const pendingIds = new Set(pending.map(p => p.id));
    const applyMaps = (tMap: Record<string, string>, pMap: Record<string, string>) => {
      if (Object.keys(tMap).length === 0 && Object.keys(pMap).length === 0) return;
      setItems(prev => prev.map(a => {
        if (!pendingIds.has(a.id)) return a;
        const tSrc = a.titleOriginal || a.title;
        const prSrc = a.previewOriginal || a.preview;
        const nextTitle = !a.titleTranslated && tMap[tSrc] ? tMap[tSrc] : null;
        const nextPreview = !a.previewTranslated && pMap[prSrc] ? pMap[prSrc] : null;
        if (!nextTitle && !nextPreview) return a;
        return {
          ...a,
          ...(nextTitle ? { titleOriginal: tSrc, title: nextTitle, titleTranslated: true } : {}),
          ...(nextPreview ? { previewOriginal: prSrc, preview: nextPreview, previewTranslated: true } : {}),
        };
      }));
    };

    // Apply any already-cached entries immediately before network work.
    applyMaps(titleMap, previewMap);

    const toFetch = Array.from(toFetchSet);
    if (toFetch.length === 0) return;

    setTranslatingIds(prev => { const n = new Set(prev); pendingIds.forEach(id => n.add(id)); return n; });
    try {
      const fetchedMap: Record<string, string> = {};
      for (let i = 0; i < toFetch.length; i += 24) {
        const chunk = toFetch.slice(i, i + 24);
        const out = await api.aiTranslateBatch({ texts: chunk, to: "fa" }, studioUserId());
        chunk.forEach((src, j) => {
          const fa = out[j]?.trim();
          if (fa) {
            fetchedMap[src] = fa;
            if (pending.some(p => p.titleSrc === src)) setTitleFa(src, fa);
            if (pending.some(p => p.previewSrc === src)) setPreviewFa(src, fa);
          }
        });
      }
      applyMaps(fetchedMap, fetchedMap);
    } catch (e) {
      console.log("headline/summary translation failed:", e);
    } finally {
      setTranslatingIds(prev => { const n = new Set(prev); pendingIds.forEach(id => n.delete(id)); return n; });
    }
  }, [items]);

  // Eagerly translate the top visible headlines/summaries whenever auto-translate is ON
  // (covers mobile shell views as well as initial desktop paint).
  useEffect(() => {
    if (!translateAll || items.length === 0) return;
    const topNeeds = items
      .slice(0, 18)
      .filter((a) => {
        const { needTitle, needPreview } = articleNeedsPersianTranslation(a);
        const tSrc = a.titleOriginal || a.title || "";
        const pSrc = a.previewOriginal || a.preview || "";
        return (needTitle && !triedTextsRef.current.has(tSrc)) || (needPreview && !triedTextsRef.current.has(pSrc));
      })
      .map((a) => a.id);
    if (topNeeds.length > 0) {
      translateTitlesByIds(topNeeds);
    }
  }, [translateAll, items, translateTitlesByIds]);

  // Live health-check the whole feed directory and remove dead feeds, looping in
  // bounded batches until the sweep completes, then reload.
  const [pruning, setPruning] = useState(false);
  const pruneFeeds = useCallback(async () => {
    if (pruning) return;
    setPruning(true);
    let removed = 0;
    try {
      for (let i = 0; i < 30; i++) {
        const r = await api.pruneFeeds(60);
        removed += r.removed;
        if (r.remaining <= 0) break;
      }
      const s = await api.feedStatus().catch(() => ({}));
      setFeedStatus(s as any);
      await loadAll();
      setError(removed > 0 ? `بررسی سلامت انجام شد — ${removed} خوراک خراب حذف شد.` : "بررسی سلامت انجام شد — همهٔ خوراک‌ها سالم‌اند.");
    } catch (e) {
      console.log("prune feeds failed:", e);
      setError("بررسی سلامت خوراک‌ها ناموفق بود.");
    } finally {
      setPruning(false);
    }
  }, [pruning, loadAll]);

  const semIndex = useMemo(() => buildIndex(items), [items]);

  useEffect(() => {
    const q = search.trim();
    if (q.length < 2) { setSearchResults(null); return; }
    let cancelled = false;
    setSearching(true);

    // immediate client-side semantic search for low-latency UX
    try {
      const local = semanticSearch(semIndex, q, 50).map(r => r.article);
      if (!cancelled && local.length) setSearchResults(local);
    } catch {}

    const t = setTimeout(async () => {
      try {
        const r = await api.search(q);
        if (!cancelled && r.length) setSearchResults(r.map(toArticle));
      } catch (e) {
        console.log("search error:", e);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 600);
    return () => { cancelled = true; clearTimeout(t); };
  }, [search, semIndex]);


  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') loadAll(selectedFeed ? { feedId: selectedFeed } : {});
    }, AUTO_REFRESH_MS);
    return () => clearInterval(t);
  }, [loadAll, selectedFeed]);

  useEffect(() => {
    if (activeView === 'feed' && selectedFeed && !feedCacheRef.current.has(selectedFeed)) {
      loadAll({ feedId: selectedFeed });
    } else if (activeView === 'category' && selectedCategory && !feedCacheRef.current.has(`cat:${selectedCategory}`)) {
      loadAll({ category: selectedCategory });
    }
  }, [activeView, selectedFeed, selectedCategory, loadAll]);

  useEffect(() => {
    localStorage.setItem("saved", JSON.stringify(Array.from(savedIds)));
  }, [savedIds]);

  const sidebarFeeds = useMemo(() => feeds.map(f => {
    const count = items.filter(a => (a.feedId === f.id || a.category === f.id || a.source === f.name) && !a.read).length;
    return { id: f.id, name: f.name, count, icon: f.icon, category: (f as any).category || "" };
  }), [feeds, items]);

  const [activeTopicIds, setActiveTopicIds] = useState<string[]>(() => {
    try {
      const u = new URL(window.location.href);
      const q = u.searchParams.get("topic");
      if (q) return q.split(",").map(s => s.trim()).filter(Boolean);
    } catch {}
    return loadActiveTopicIds();
  });
  const [focusMode, setFocusMode] = useState<FocusMode>(() => {
    try {
      const u = new URL(window.location.href);
      const q = u.searchParams.get("mode");
      if (q === "highlight" || q === "dim" || q === "filter") return q;
    } catch {}
    return loadFocusMode();
  });
  const [combinator, setCombinator] = useState<Combinator>(() => {
    try {
      const u = new URL(window.location.href);
      const q = u.searchParams.get("combinator");
      if (q === "and" || q === "not" || q === "or") return q;
    } catch {}
    return loadCombinator();
  });
  const [muteWords, setMuteWords] = useState<string[]>(() => loadMuteWords());
  const [smartActive, setSmartActive] = useState<SmartFilterId | null>(() => loadActiveSmart());
  useEffect(() => { saveMuteWords(muteWords); }, [muteWords]);
  useEffect(() => { saveActiveSmart(smartActive); }, [smartActive]);
  const [customTopics, setCustomTopics] = useState<Topic[]>(() => loadCustomTopics());
  const [builderOpen, setBuilderOpen] = useState(false);
  const [builderInitial, setBuilderInitial] = useState<Topic | null>(null);
  useEffect(() => { saveActiveTopicIds(activeTopicIds); }, [activeTopicIds]);
  useEffect(() => { saveFocusMode(focusMode); }, [focusMode]);
  useEffect(() => { saveCombinator(combinator); }, [combinator]);
  useEffect(() => { saveCustomTopics(customTopics); }, [customTopics]);

  useEffect(() => {
    try {
      const u = new URL(window.location.href);
      if (activeTopicIds.length) {
        u.searchParams.set("topic", activeTopicIds.join(","));
        u.searchParams.set("mode", focusMode);
        if (combinator !== "or") u.searchParams.set("combinator", combinator);
        else u.searchParams.delete("combinator");
      } else {
        u.searchParams.delete("topic");
        u.searchParams.delete("mode");
        u.searchParams.delete("combinator");
      }
      window.history.replaceState(null, "", u.toString());
    } catch {}
  }, [activeTopicIds, focusMode, combinator]);

  const [selectedListCategories, setSelectedListCategories] = useState<string[]>(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem("flw.list.categories.v1") || "[]");
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
    } catch { return []; }
  });
  const [regionFilter, setRegionFilter] = useState<RegionFilter>(() => {
    try {
      const raw = localStorage.getItem("flw.list.region.v1");
      return raw === "domestic" || raw === "international" ? raw : "all";
    } catch { return "all"; }
  });
  const [selectedListTags, setSelectedListTags] = useState<string[]>(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem("flw.list.tags.v1") || "[]");
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : [];
    } catch { return []; }
  });
  const [tagMatchMode, setTagMatchMode] = useState<TagMatchMode>(() => {
    try {
      return localStorage.getItem("flw.list.tagMode.v1") === "all" ? "all" : "any";
    } catch { return "any"; }
  });
  const [untaggedOnly, setUntaggedOnly] = useState(false);

  useEffect(() => {
    try { localStorage.setItem("flw.list.categories.v1", JSON.stringify(selectedListCategories)); } catch {}
  }, [selectedListCategories]);
  useEffect(() => {
    try { localStorage.setItem("flw.list.region.v1", regionFilter); } catch {}
  }, [regionFilter]);
  useEffect(() => {
    try { localStorage.setItem("flw.list.tags.v1", JSON.stringify(selectedListTags)); } catch {}
  }, [selectedListTags]);
  useEffect(() => {
    try { localStorage.setItem("flw.list.tagMode.v1", tagMatchMode); } catch {}
  }, [tagMatchMode]);

  const allTopicsForFilter = useMemo(
    () => [...BUILT_IN_TOPICS, ...customTopics],
    [customTopics]
  );
  const activeTopics = useMemo(
    () => allTopicsForFilter.filter(t => activeTopicIds.includes(t.id)),
    [allTopicsForFilter, activeTopicIds]
  );
  const feedLookup = useMemo(() => buildFeedLookup(feeds), [feeds]);
  const availableListTags = useMemo(
    () => extractTagFacets(items, allTopicsForFilter).filter(t => t.kind === "user").map(t => t.tag),
    [items, allTopicsForFilter]
  );

  const saveCustomTopic = useCallback((t: Topic) => {
    setCustomTopics(prev => {
      const i = prev.findIndex(x => x.id === t.id);
      if (i >= 0) { const c = [...prev]; c[i] = t; return c; }
      return [...prev, t];
    });
  }, []);
  const deleteCustomTopic = useCallback((id: string) => {
    setCustomTopics(prev => prev.filter(t => t.id !== id));
    setActiveTopicIds(prev => prev.filter(x => x !== id));
  }, []);
  const topicScores = useMemo(() => {
    if (!activeTopics.length) return new Map();
    try {
      if (combinator === "or") return scoreAll(items, activeTopics);
      const per = scoreAllPerTopic(items, activeTopics);
      const ids = activeTopics.map(t => t.id);
      const out = new Map();
      for (const [aid, m] of per) out.set(aid, combineForArticle(m, ids, combinator));
      return out;
    } catch (e) { console.error("scoreAll failed:", e); return new Map(); }
  }, [items, activeTopics, combinator]);

  const pinnedTopics = useMemo(() => {
    if (!activeTopics.length) return [];
    return activeTopics.map(topic => {
      let count = 0;
      for (const a of items) {
        try { if (scoreArticleForTopic(a, topic).level !== "none") count++; } catch {}
      }
      return { topic, count, active: true };
    });
  }, [activeTopics, items]);

  const toggleTopic = useCallback((id: string) => {
    setActiveTopicIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  }, []);
  const clearTopics = useCallback(() => setActiveTopicIds([]), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tgt = e.target as HTMLElement | null;
      if (tgt && /^(INPUT|TEXTAREA|SELECT)$/.test(tgt.tagName)) return;
      if (tgt?.isContentEditable) return;
      if (e.key === "Escape" && activeTopicIds.length) {
        clearTopics();
        e.preventDefault();
        return;
      }
      if (e.key === "T" && e.shiftKey) {
        setFocusMode(m => m === "highlight" ? "dim" : m === "dim" ? "filter" : "highlight");
        e.preventDefault();
        return;
      }
      if (/^[1-9]$/.test(e.key) && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const idx = parseInt(e.key, 10) - 1;
        const list = [...BUILT_IN_TOPICS, ...customTopics];
        const t = list[idx];
        if (t) { toggleTopic(t.id); e.preventDefault(); }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeTopicIds.length, clearTopics, toggleTopic, customTopics]);

  const filtered = useMemo(() => {
    if (searchResults && search.trim().length >= 3) {
      const byId = new Map(items.map(a => [a.id, a]));
      return searchResults
        .map(r => byId.get(r.id) || r)
        .filter(a =>
          matchesCategoryFilters(a, selectedListCategories, regionFilter, feeds, feedLookup) &&
          matchesTagFilters(a, selectedListTags, tagMatchMode, untaggedOnly, allTopicsForFilter)
        );
    }
    let list = items;
    if (activeView === 'starred') list = list.filter(a => a.starred);
    else if (activeView === 'unread') list = list.filter(a => !a.read);
    else if (activeView === 'saved') list = list.filter(a => savedIds.has(a.id));
    else if (activeView === 'feed' && selectedFeed) {
      const targetFeed = feeds.find(f => f.id === selectedFeed);
      list = list.filter(a => a.feedId === selectedFeed || a.category === selectedFeed || (targetFeed && a.source === targetFeed.name));
    } else if (activeView === 'category' && selectedCategory) {
      const catFeeds = feeds.filter(f => ((f as any).category || '') === selectedCategory);
      const ids = new Set(catFeeds.map(f => f.id));
      const names = new Set(catFeeds.map(f => f.name));
      list = list.filter(a => a.category === selectedCategory || (a.feedId && ids.has(a.feedId)) || ids.has(a.category) || names.has(a.source));
    } else if (activeView === 'trending') {
      list = [...list].sort(() => Math.random() - 0.5).slice(0, 30);
    } else if (activeView === 'savedsearch' && activeSearch) {
      list = applySearch(list, activeSearch);
    }
    if (search.trim()) {
      // Persian-aware fuzzy full-text search (ی/ي, ک/ك, ZWNJ, digits normalized).
      list = searchArticles(list, search.trim());
    }
    if (selectedListCategories.length > 0 || regionFilter !== "all") {
      list = list.filter(a => matchesCategoryFilters(a, selectedListCategories, regionFilter, feeds, feedLookup));
    }
    if (selectedListTags.length > 0 || untaggedOnly) {
      list = list.filter(a => matchesTagFilters(a, selectedListTags, tagMatchMode, untaggedOnly, allTopicsForFilter));
    }
    if (activeTopics.length && focusMode === "filter") {
      list = list.filter(a => {
        const s = topicScores.get(a.id);
        return s && s.level !== "none";
      });
    }
    if (smartActive) list = applySmartFilter(list, smartActive);
    list = applyMute(list, muteWords);
    // Collapse near-duplicate headlines (same wire story across outlets) when
    // the preference is on. Skip while searching so every match stays visible.
    if (dedupeOn && !search.trim()) list = dedupeArticles(list);
    return list;
  }, [
    items, activeView, selectedFeed, selectedCategory, savedIds, search, feeds, feedLookup,
    searchResults, activeSearch, activeTopics, focusMode, topicScores, smartActive, muteWords, dedupeOn,
    selectedListCategories, regionFilter, selectedListTags, tagMatchMode, untaggedOnly, allTopicsForFilter,
  ]);

  const title = useMemo(() => {
    if (activeView === 'starred') return 'نشان شده‌ها';
    if (activeView === 'unread') return 'خوانده نشده';
    if (activeView === 'saved') return 'ذخیره شده‌ها';
    if (activeView === 'trending') return 'پرطرفدارها';
    if (activeView === 'savedsearch' && activeSearch) return `${activeSearch.icon || '🔍'} ${activeSearch.name}`;
    if (activeView === 'tags') return 'برچسب‌ها';
    if (activeView === 'international') return 'اخبار بین‌الملل';
    if (activeView === 'room') return 'اتاق رصد رسانه‌ای';
    if (activeView === 'social') return 'رصد اجتماعی';
    if (activeView === 'watch') return 'رصد تغییرات صفحه';
    if (activeView === 'newspack') return 'بسته‌های خبری سفارشی';
    if (activeView === 'feed' && selectedFeed) return feeds.find(f => f.id === selectedFeed)?.name || '';
    if (activeView === 'category' && selectedCategory) return selectedCategory;
    return 'همه مقالات';
  }, [activeView, selectedFeed, selectedCategory, feeds]);

  const totals = useMemo(() => ({
    all: items.length,
    unread: items.filter(a => !a.read).length,
    starred: items.filter(a => a.starred).length,
    saved: savedIds.size,
  }), [items, savedIds]);

  const selected = items.find(a => a.id === selectedId) || null;

  const related = useMemo(() => selected ? relatedArticles(semIndex, selected, 8) : [], [semIndex, selected?.id]);
  const duplicates = useMemo(() => selected ? duplicatesForArticle(selected, items, 0.4) : [], [selected?.id, items]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const inField = target?.tagName === "INPUT" || target?.tagName === "TEXTAREA" || target?.isContentEditable;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault(); setPaletteOpen(p => !p); return;
      }
      if (!inField && e.key === "f" && selected) { e.preventDefault(); setReadingMode(true); }
      if (!inField && e.key === "n") { e.preventDefault(); setNotesOpen(true); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected]);

  const markAllRead = async () => {
    const unreadIds = filtered.filter(a => !a.read).map(a => a.id);
    if (unreadIds.length === 0) return;
    const idSet = new Set(unreadIds);
    setItems(items.map(a => idSet.has(a.id) ? { ...a, read: true } : a));
    await Promise.all(unreadIds.map(id => api.markRead(id).catch(() => {})));
  };

  const navigate = (dir: 1 | -1) => {
    if (filtered.length === 0) return;
    const idx = filtered.findIndex(a => a.id === selectedId);
    const nextIdx = idx === -1 ? 0 : Math.min(filtered.length - 1, Math.max(0, idx + dir));
    const next = filtered[nextIdx];
    if (next) handleSelect(next.id);
  };

  const toggleReadSelected = async () => {
    if (!selected) return;
    const next = !selected.read;
    setItems(items.map(a => a.id === selected.id ? { ...a, read: next } : a));
    if (next) { try { await api.markRead(selected.id); } catch {} }
  };

  const toggleStar = async (id: string) => {
    const cur = items.find(a => a.id === id);
    if (!cur) return;
    const next = !cur.starred;
    setItems(items.map(a => a.id === id ? { ...a, starred: next } : a));
    try { await api.setStar(id, next); } catch (e) { console.log("star error:", e); }
  };

  const setArticleTags = useCallback(async (id: string, tags: string[]) => {
    setItems(prev => prev.map(a => a.id === id ? { ...a, tags } : a));
    try { await api.setTags(id, tags); } catch (e) { console.log("tags error:", e); }
  }, []);

  const toggleListCategory = useCallback((cat: string) => {
    setSelectedListCategories(prev => prev.includes(cat) ? prev.filter(c => c !== cat) : [...prev, cat]);
  }, []);
  const clearCategoryFilters = useCallback(() => {
    setSelectedListCategories([]);
    setRegionFilter("all");
  }, []);

  const toggleListTag = useCallback((tag: string) => {
    const clean = normalizeTagLabel(tag);
    if (!clean) return;
    setUntaggedOnly(false);
    setSelectedListTags(prev => prev.includes(clean) ? prev.filter(t => t !== clean) : [...prev, clean]);
  }, []);
  const clearTagFilters = useCallback(() => {
    setSelectedListTags([]);
    setUntaggedOnly(false);
  }, []);
  const clearAllListFilters = useCallback(() => {
    setSelectedListCategories([]);
    setRegionFilter("all");
    setSelectedListTags([]);
    setUntaggedOnly(false);
    setActiveTopicIds([]);
    setSmartActive(null);
  }, []);

  const bulkTagVisibleArticles = useCallback(async (rawTag: string) => {
    const clean = normalizeTagLabel(rawTag);
    if (!clean || filtered.length === 0) return;
    const targets = filtered.slice(0, 100);
    const updates = new Map<string, string[]>();
    for (const a of targets) {
      const next = mergeTagIntoArticleTags(a.tags, clean);
      if (next.length !== (a.tags?.length || 0)) {
        updates.set(a.id, next);
      }
    }
    if (updates.size === 0) {
      toast.info(`همهٔ ${targets.length.toLocaleString("fa-IR")} خبر فعلی از قبل برچسب «#${clean}» دارند`);
      return;
    }
    setItems(prev => prev.map(a => updates.has(a.id) ? { ...a, tags: updates.get(a.id)! } : a));
    await Promise.all(Array.from(updates.entries()).map(([id, tags]) => api.setTags(id, tags).catch(() => {})));
    toast.success(`برچسب «#${clean}» به ${updates.size.toLocaleString("fa-IR")} خبر افزوده شد`);
  }, [filtered]);

  const autoTagVisibleArticles = useCallback(async () => {
    if (filtered.length === 0) return;
    const targets = filtered.slice(0, 60);
    const updates = new Map<string, string[]>();
    for (const a of targets) {
      const top = inferArticleTopicTags(a, allTopicsForFilter, 1)[0];
      if (!top) continue;
      const next = mergeTagIntoArticleTags(a.tags, top.name);
      if (next.length !== (a.tags?.length || 0)) {
        updates.set(a.id, next);
      }
    }
    if (updates.size === 0) {
      toast.info("برچسب موضوعی تازه‌ای برای این مجموعه پیشنهاد نشد");
      return;
    }
    setItems(prev => prev.map(a => updates.has(a.id) ? { ...a, tags: updates.get(a.id)! } : a));
    await Promise.all(Array.from(updates.entries()).map(([id, tags]) => api.setTags(id, tags).catch(() => {})));
    toast.success(`${updates.size.toLocaleString("fa-IR")} خبر بر اساس موضوع هوشمندانه برچسب‌گذاری شدند`);
  }, [filtered, allTopicsForFilter]);

  const removeFeed = async (id: string) => {
    if (!confirm("حذف این خوراک؟")) return;
    try { await api.removeFeed(id); await loadAll(); } catch (e) { console.log("remove feed error:", e); }
  };

  const toggleSave = (id: string) => {
    const next = new Set(savedIds);
    next.has(id) ? next.delete(id) : next.add(id);
    setSavedIds(next);
  };

  const handleSelect = async (id: string) => {
    setSelectedId(id);
    setItems(items.map(a => a.id === id ? { ...a, read: true } : a));
    try { await api.markRead(id); } catch (e) { console.log("mark read error:", e); }
  };

  useKeyboardShortcuts({
    onNext: () => navigate(1),
    onPrev: () => navigate(-1),
    onStar: () => { if (selected) toggleStar(selected.id); },
    onMarkRead: () => { toggleReadSelected(); },
    onSave: () => { if (selected) toggleSave(selected.id); },
    onOpenOriginal: () => { if (selected?.link) window.open(selected.link, '_blank', 'noopener'); },
    onRefresh: () => loadAll(selectedFeed ? { feedId: selectedFeed } : {}),
    onClose: () => setSelectedId(null),
    onFocusSearch: () => {
      const el = document.querySelector<HTMLInputElement>('input[data-search-input]');
      el?.focus();
    },
    onHelp: () => setHelpOpen(true),
  });

  const showArticleView = !!selected;
  const closeMobileDrawer = () => setMobileDrawer(false);

  const isMobile = useIsMobile();

  // Social Listening — unread burst/emerging alert count, folded into the inbox.
  const [socialUnread, setSocialUnread] = useState(0);
  useEffect(() => {
    let alive = true;
    const run = async () => {
      try {
        const r = await api.socialGetAlerts({});
        if (!alive) return;
        setSocialUnread(r.unread);
      } catch (e) {
        console.log("social alerts sync error:", e);
      }
    };
    run();
    const t = setInterval(run, 90_000);
    return () => { alive = false; clearInterval(t); };
  }, [isMobile, activeView]);

  // Page Change Monitoring — unread change count.
  const [watchUnread, setWatchUnread] = useState(0);
  useEffect(() => {
    let alive = true;
    const run = async () => {
      try {
        const list = await api.watchList();
        if (!alive) return;
        const lastSeen = Number(localStorage.getItem("flw.watch.lastSeen") || 0);
        const allChanges = list.flatMap(w => (w.state?.changes || []).map(c => ({ w, c })));
        const fresh = allChanges.filter(x => x.c.ts > lastSeen);
        setWatchUnread(fresh.length);
        if (fresh.length) {
          const newest = fresh.sort((a, b) => b.c.ts - a.c.ts)[0];
          toast(`تغییر در «${newest.w.label}»`, {
            description: newest.c.summary || String(newest.c.diff || "").split("\n")[0] || "محتوای صفحه تغییر کرد",
            icon: "🎯",
            action: { label: "مشاهده", onClick: () => setActiveView("watch") },
          });
        }
      } catch (e) {
        console.log("watch changes sync error:", e);
      }
    };
    run();
    const t = setInterval(run, 90_000);
    return () => { alive = false; clearInterval(t); };
  }, []);

  useEffect(() => {
    if (activeView !== "watch") return;
    try { localStorage.setItem("flw.watch.lastSeen", String(Date.now())); } catch { /* ignore */ }
    setWatchUnread(0);
  }, [activeView]);

  if (isMobile) {
    return (
      <Suspense fallback={<LazyStageFallback />}>
        <MobileAppExperience
          items={items}
          setItems={setItems}
          savedIds={savedIds}
          selectedId={selectedId}
          setSelectedId={setSelectedId}
          toggleSave={toggleSave}
          loadAll={loadAll}
          selectedFeed={selectedFeed}
          setSelectedFeed={setSelectedFeed}
          setSelectedCategory={setSelectedCategory}
          activeView={activeView}
          setActiveView={setActiveView}
          workspaceTab={workspaceTab}
          theme={theme}
          toggleTheme={toggleTheme}
          activeAiModel={activeAiModel}
          socialUnread={socialUnread}
        />
      </Suspense>
    );
  }

  return (
    <>
    <DensityProvider />
    <SkeletonStyles />
    <Toaster position="top-center" dir="rtl" theme={theme} richColors closeButton />
    <div dir="rtl" lang="fa" className="size-full flex bg-[var(--background)] text-[var(--foreground)] overflow-hidden relative">
      <div className="md:hidden fixed top-0 right-0 left-0 z-30 flex items-center gap-2 px-3 h-12 bg-[var(--card)]/92 backdrop-blur-md border-b border-[var(--border-subtle)]">
        <button onClick={() => setMobileDrawer(true)} className="p-2 -mr-2 rounded-lg hover:bg-[var(--accent)]" aria-label="منو">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
        </button>
        <div className="text-sm font-semibold truncate flex-1">{title || 'کیان'}</div>
        <button onClick={() => loadAll(selectedFeed ? { feedId: selectedFeed } : {})} disabled={loading} className="p-2 -ml-2 rounded-lg hover:bg-[var(--accent)] disabled:opacity-50" aria-label="بروزرسانی">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className={loading ? 'animate-spin' : ''}><path d="M23 4v6h-6M1 20v-6h6"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></svg>
        </button>
      </div>
      {mobileDrawer && (
        <div className="md:hidden fixed inset-0 z-40 bg-black/50" onClick={closeMobileDrawer} />
      )}
      <div className={`md:relative md:translate-x-0 fixed top-0 right-0 bottom-0 z-40 transition-transform md:transition-none ${mobileDrawer ? 'translate-x-0' : 'translate-x-full md:translate-x-0'}`} onClick={(e) => { if ((e.target as HTMLElement).closest('button,a')) closeMobileDrawer(); }}>
      <Sidebar
        activeView={activeView}
        setActiveView={(v) => {
          setActiveView(v);
          setWorkspaceTab(resolveWorkspaceTabForView(v));
        }}
        selectedFeed={selectedFeed}
        setSelectedFeed={setSelectedFeed}
        selectedCategory={selectedCategory}
        setSelectedCategory={setSelectedCategory}
        theme={theme}
        onToggleTheme={toggleTheme}
        feeds={sidebarFeeds}
        onAddFeed={() => setHubOpen(true)}
        onOpenSourceHub={() => setHubOpen(true)}
        onOpenSavedSearches={() => setSavedSearchesOpen(true)}
        onOpenKnowledge={() => setKnowledgeOpen(true)}
        onOpenNotes={() => setNotesOpen(true)}
        onOpenTimeline={() => { setTimelineTopic(null); setTimelineOpen(true); }}
        onOpenStudio={() => selectWorkspaceTab("editorial")}
        onOpenVisualFlow={() => selectWorkspaceTab("visual_flow")}
        onRefresh={() => loadAll(selectedFeed ? { feedId: selectedFeed } : {})}
        loading={loading}
        totals={totals}
        search={search}
        setSearch={setSearch}
        lastRefresh={lastRefresh}
        feedStatus={feedStatus}
        onOpenOpml={() => setOpmlOpen(true)}
        onRemoveFeed={removeFeed}
        onPruneFeeds={pruneFeeds}
        pruning={pruning}
        onOpenHelp={() => setHelpOpen(true)}
        onOpenRules={() => setRulesOpen(true)}
        onOpenStats={() => { selectWorkspaceTab("reader"); setShowStats(true); setShowDigest(false); }}
        onOpenDigest={() => { selectWorkspaceTab("reader"); setShowDigest(true); setShowStats(false); }}
        onOpenPalette={() => setPaletteOpen(true)}
        pinnedTopics={pinnedTopics}
        onToggleTopic={toggleTopic}
        onClearTopics={clearTopics}
        onAddTopic={() => { setBuilderInitial(null); setBuilderOpen(true); }}
        socialUnread={socialUnread}
        watchUnread={watchUnread}
        collapsed={mobileDrawer ? false : sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed(toggleSidebarCollapsed)}
        activeWorkspaceTab={workspaceTab}
      />
      </div>
      {error && (
        <div className="absolute top-2 left-1/2 -translate-x-1/2 bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200 px-4 py-2 rounded-lg text-sm z-20">
          {error}
        </div>
      )}
      <div className="flex-1 flex flex-col min-w-0 pt-12 md:pt-0 pb-14 md:pb-0">
        {/* Main Workspace Tab Switcher — shared-layout spring pill across Reader, Editorial Desk, Visual Flow Studio, and GraphView */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 py-2 bg-[var(--background-subtle)] border-b border-[var(--border-subtle)]">
          <LayoutGroup id="main-workspace-tabs">
            <div
              role="tablist"
              aria-label="تب‌های فضای کاری اصلی"
              className="inline-flex items-center gap-0.5 p-1 rounded-[var(--radius-md)] bg-[var(--background-muted)] border border-[var(--border-subtle)] overflow-x-auto scrollbar-none max-w-full"
            >
              {[
                { id: "reader" as MainWorkspaceTab, label: "خواندن و رصد", icon: BookOpen, testId: "workspace-tab-reader" },
                { id: "editorial" as MainWorkspaceTab, label: "میز کار تحریریه", icon: Columns3, testId: "workspace-tab-editorial" },
                { id: "visual_flow" as MainWorkspaceTab, label: "بوم بصری اتوماسیون", icon: Workflow, testId: "workspace-tab-visual-flow" },
                { id: "graph" as MainWorkspaceTab, label: "نقشهٔ رسانه‌ای", icon: Network, testId: "workspace-tab-graph" },
              ].map(tab => {
                const Icon = tab.icon;
                const isActive = workspaceTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    data-testid={tab.testId}
                    onClick={() => selectWorkspaceTab(tab.id)}
                    className={`relative h-7 px-3 rounded-[var(--radius-sm)] text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      isActive
                        ? "text-[var(--foreground)] font-semibold"
                        : "text-[var(--foreground-muted)] hover:text-[var(--foreground)] font-medium"
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="workspace-main-tab-pill"
                        transition={SPRING_PILL}
                        className="absolute inset-0 rounded-[var(--radius-sm)] bg-[var(--card)] shadow-[var(--shadow-xs)] border border-[var(--border-subtle)]"
                      />
                    )}
                    <Icon className={`relative z-10 size-3.5 shrink-0 transition-colors ${isActive ? "text-[var(--brand-600)]" : ""}`} />
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          </LayoutGroup>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="topbar-open-digest"
              onClick={() => {
                selectWorkspaceTab("reader");
                setShowDigest(v => !v);
                setShowStats(false);
              }}
              aria-pressed={showDigest}
              className={`h-7 px-2.5 rounded-[var(--radius-sm)] text-xs font-medium inline-flex items-center gap-1.5 border transition-colors cursor-pointer whitespace-nowrap ${
                showDigest
                  ? "bg-[var(--primary)] text-[var(--primary-foreground)] border-transparent"
                  : "bg-[var(--card)] text-[var(--foreground)] border-[var(--border-subtle)] hover:bg-[var(--background-muted)]"
              }`}
            >
              <Sunrise className="size-3.5" />
              <span>گزارش روزانه</span>
            </button>
            <div className="hidden lg:flex items-center gap-2 text-[11px] text-[var(--foreground-subtle)] shrink-0 tabular-nums">
              <span>{(feeds.length || 47).toLocaleString("fa-IR")} منبع فعال</span>
              <span>·</span>
              <span data-testid="ai-model-status" className="text-[var(--foreground-muted)] font-medium">مدل پردازشی {activeAiModel}</span>
            </div>
          </div>
        </div>
      <div className="flex-1 flex min-w-0 min-h-0 overflow-hidden">
      <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={workspaceTab === "reader" ? `reader-${showStats ? "stats" : showDigest ? "digest" : activeView === "graph" ? "graph" : "main"}` : workspaceTab}
        initial={{ opacity: 0, x: stageDelta.enterX }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: stageDelta.exitX }}
        transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
        className="flex-1 flex min-w-0 min-h-0"
      >
      <Suspense fallback={<LazyStageFallback />}>
      {workspaceTab === "editorial" ? (
        <DesktopStudio
          key="embedded-editorial"
          articles={items}
          initialView="workspace"
          embedded
          onClose={() => selectWorkspaceTab("reader")}
        />
      ) : workspaceTab === "visual_flow" ? (
        <DesktopStudio
          key="embedded-visual-flow"
          articles={items}
          initialView="visual_flow"
          embedded
          onClose={() => selectWorkspaceTab("reader")}
        />
      ) : showStats ? (
        <MediaAnalyticsDashboard articles={items} savedIds={savedIds} onClose={() => setShowStats(false)} />
      ) : showDigest ? (
        <DailyDigest articles={items} onClose={() => setShowDigest(false)} onSelect={(id) => { setShowDigest(false); handleSelect(id); }} />
      ) : workspaceTab === "graph" || activeView === "graph" ? (
        <GraphView articles={items} loading={loading} onRefresh={() => loadAll()} />
      ) : activeView === 'room' ? (
        <MonitoringRoom
          articles={items}
          loading={loading}
          onRefresh={() => loadAll()}
          onSelect={(a) => handleSelect(a.id)}
          onSendToNewspack={(text) => {
            try { navigator.clipboard?.writeText(text); } catch { /* ignore */ }
            setActiveView('newspack');
            setSelectedId(null);
          }}
        />
      ) : activeView === 'social' ? (
        <SocialListening onOpenStudio={() => selectWorkspaceTab("editorial")} />
      ) : activeView === 'watch' ? (
        <WatchView />
      ) : activeView === 'newspack' ? (
        <NewspackBuilder userId="app" />
      ) : activeView === 'international' ? (
        <>
          <div className={`${showArticleView ? 'hidden md:flex' : 'flex'} flex-1 min-w-0`}>
            <InternationalView
              onSelectArticle={(a) => handleSelect(a.id)}
              selectedId={selectedId || undefined}
              onToggleStar={toggleStar}
              onMarkAllRead={markAllRead}
            />
          </div>
          <div className={`${showArticleView ? 'flex fixed md:relative inset-0 md:inset-auto z-20 md:z-auto bg-[var(--card)]' : 'hidden md:flex'} flex-1 min-w-0`}>
            <ArticleView article={selected} onClose={() => setSelectedId(null)} toggleStar={toggleStar} toggleSave={toggleSave} isSaved={selected ? savedIds.has(selected.id) : false} onTagsChange={setArticleTags} related={related} duplicates={duplicates} onSelectRelated={handleSelect} onOpenTimeline={(topic) => { setTimelineTopic(topic); setTimelineOpen(true); }} onOpenReadingMode={() => setReadingMode(true)} onOpenNotes={() => setNotesOpen(true)} />
          </div>
        </>
      ) : (
      <>
      <div className={`${showArticleView ? 'hidden md:flex' : 'flex'} flex-1 min-w-0 min-h-0 flex-col relative`}>
        <TopicFocusStyles scores={topicScores as any} mode={focusMode} active={activeTopicIds.length > 0} />
        <TopicPctSync scores={topicScores as any} active={activeTopicIds.length > 0} />
        <TopicHighlightSync scores={topicScores as any} active={activeTopicIds.length > 0} />
        <TopicMinimap articles={filtered} scores={topicScores as any} active={activeTopicIds.length > 0} />
        <TopicJumpCounter articles={filtered} scores={topicScores as any} active={activeTopicIds.length > 0} />
        <ArticleList
          subHeader={
            <TopicFocusBar
              articles={items}
              feeds={feeds}
              filteredCount={filtered.length}
              activeIds={activeTopicIds}
              onToggle={toggleTopic}
              onClear={clearTopics}
              mode={focusMode}
              onModeChange={setFocusMode}
              combinator={combinator}
              onCombinatorChange={setCombinator}
              customTopics={customTopics}
              onAddCustom={() => { setBuilderInitial(null); setBuilderOpen(true); }}
              onEditCustom={(t) => { setBuilderInitial(t); setBuilderOpen(true); }}
              smartActive={smartActive}
              onSmartChange={setSmartActive}
              muteWords={muteWords}
              onMuteChange={setMuteWords}
              selectedCategories={selectedListCategories}
              onToggleCategory={toggleListCategory}
              regionFilter={regionFilter}
              onRegionChange={setRegionFilter}
              onClearCategories={clearCategoryFilters}
              selectedTags={selectedListTags}
              onToggleTag={toggleListTag}
              tagMatchMode={tagMatchMode}
              onTagMatchModeChange={setTagMatchMode}
              untaggedOnly={untaggedOnly}
              onUntaggedOnlyChange={setUntaggedOnly}
              onClearTags={clearTagFilters}
              onBulkTagVisible={bulkTagVisibleArticles}
              onAutoTagVisible={autoTagVisibleArticles}
              onClearAllFilters={clearAllListFilters}
            />
          }
          articles={filtered}
          feeds={feeds}
          topics={allTopicsForFilter}
          allTags={availableListTags}
          selectedTags={selectedListTags}
          onToggleTagFilter={toggleListTag}
          onArticleTagsChange={setArticleTags}
          selectedId={selectedId}
          setSelectedId={handleSelect}
          viewMode={viewMode}
          setViewMode={setViewMode}
          title={title}
          toggleStar={toggleStar}
          sortMode={sortMode}
          setSortMode={setSortMode}
          onRefresh={() => loadAll(selectedFeed ? { feedId: selectedFeed } : {})}
          onMarkAllRead={markAllRead}
          loading={loading}
          translateAll={translateAll}
          onToggleTranslateAll={toggleTranslateAll}
          onTranslate={translateTitlesByIds}
          translatingIds={translatingIds}
        />
      </div>
      <div className={`${showArticleView ? 'flex fixed md:relative inset-0 md:inset-auto z-20 md:z-auto bg-[var(--card)]' : 'hidden md:flex'} flex-1 min-w-0`}>
        <ArticleView article={selected} onClose={() => setSelectedId(null)} toggleStar={toggleStar} toggleSave={toggleSave} isSaved={selected ? savedIds.has(selected.id) : false} onTagsChange={setArticleTags} related={related} duplicates={duplicates} onSelectRelated={handleSelect} onOpenTimeline={(topic) => { setTimelineTopic(topic); setTimelineOpen(true); }} onOpenReadingMode={() => setReadingMode(true)} onOpenNotes={() => setNotesOpen(true)} />
      </div>
      </>
      )}
      </Suspense>
      </motion.div>
      </AnimatePresence>
      </div>
      </div>

      <nav className="md:hidden fixed bottom-0 right-0 left-0 z-30 grid grid-cols-5 bg-white/95 dark:bg-slate-950/95 backdrop-blur border-t border-slate-200 dark:border-slate-800 h-14">
        {[
          { id: 'all', label: 'همه', path: 'M3 12h18M3 6h18M3 18h18' },
          { id: 'unread', label: 'نخوانده', path: 'M12 2v20M2 12h20' },
          { id: 'starred', label: 'نشان', path: 'M12 2l3 7h7l-5.5 4.5L18 21l-6-4-6 4 1.5-7.5L2 9h7z' },
          { id: 'international', label: 'بین‌الملل', path: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20' },
          { id: 'graph', label: 'گراف', path: 'M4 4h4v4H4zm12 0h4v4h-4zM4 16h4v4H4zm12 0h4v4h-4zM8 6h8M8 18h8M6 8v8M18 8v8' },
        ].map(n => (
          <button key={n.id} onClick={() => { setActiveView(n.id); setWorkspaceTab(resolveWorkspaceTabForView(n.id)); setSelectedId(null); }}
            className={`flex flex-col items-center justify-center gap-0.5 text-[10px] ${activeView === n.id ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500'}`}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={n.path}/></svg>
            {n.label}
          </button>
        ))}
      </nav>
      <Suspense fallback={null}>
      {paletteOpen && (
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        articles={items}
        feeds={feeds}
        theme={theme}
        actions={{
          setView: (v) => { setActiveView(v); setWorkspaceTab(resolveWorkspaceTabForView(v)); setSelectedId(null); setShowStats(false); setShowDigest(false); },
          selectFeed: (id) => { setActiveView('feed'); setWorkspaceTab('reader'); setSelectedFeed(id); setSelectedId(null); },
          selectArticle: (id) => { setWorkspaceTab('reader'); handleSelect(id); },
          refresh: () => loadAll(selectedFeed ? { feedId: selectedFeed } : {}),
          addFeed: () => setHubOpen(true),
          openSourceHub: () => setHubOpen(true),
          openSavedSearches: () => setSavedSearchesOpen(true),
          openKnowledge: () => setKnowledgeOpen(true),
          openTimeline: (topic) => { setTimelineTopic(topic ?? null); setTimelineOpen(true); },
          openNotes: () => setNotesOpen(true),
          importOpml: () => setOpmlOpen(true),
          openHelp: () => setHelpOpen(true),
          openRules: () => setRulesOpen(true),
          toggleTheme: () => toggleTheme(),
          markAllRead: () => markAllRead(),
          openStats: () => { selectWorkspaceTab('reader'); setShowStats(true); setShowDigest(false); },
          openDigest: () => { selectWorkspaceTab('reader'); setShowDigest(true); setShowStats(false); },
          toggleFocus: () => { if (selected) setReadingMode(true); },
        }}
      />
      )}
      <AnimatePresence>
        {readingMode && selected && (
          <ReadingMode
            key={`rm-${selected.id}`}
            article={selected}
            onClose={() => setReadingMode(false)}
            onToggleStar={toggleStar}
            onToggleSave={toggleSave}
            isSaved={savedIds.has(selected.id)}
            onPrev={() => navigate(-1)}
            onNext={() => navigate(1)}
          />
        )}
      </AnimatePresence>
      {addOpen && <AddFeedDialog open={addOpen} onClose={() => setAddOpen(false)} onDone={() => loadAll()} />}
      {hubOpen && <SourceHub open={hubOpen} onClose={() => setHubOpen(false)} feeds={feeds} onChanged={() => loadAll()} />}
      {savedSearchesOpen && (
        <SavedSearches open={savedSearchesOpen} onClose={() => setSavedSearchesOpen(false)} articles={items} feeds={feeds}
          onApply={(s) => { setActiveSearch(s); setActiveView('savedsearch'); setSelectedId(null); setSavedSearchesOpen(false); }} />
      )}
      {timelineOpen && <TimelineView open={timelineOpen} onClose={() => setTimelineOpen(false)} articles={items} initialTopic={timelineTopic} onSelectArticle={(id) => { setTimelineOpen(false); handleSelect(id); }} />}
      {knowledgeOpen && <KnowledgePanel open={knowledgeOpen} onClose={() => setKnowledgeOpen(false)} articles={items} onSelect={(id) => { setKnowledgeOpen(false); handleSelect(id); }} onOpenTimeline={(topic) => { setKnowledgeOpen(false); setTimelineTopic(topic); setTimelineOpen(true); }} />}
      {notesOpen && <Notes open={notesOpen} onClose={() => setNotesOpen(false)} onOpenArticle={(id) => { setNotesOpen(false); handleSelect(id); }} currentArticle={selected ? { id: selected.id, title: selected.title } : null} />}
      {studioOpen && <DesktopStudio articles={items} initialView={studioInitialView} onClose={() => setStudioOpen(false)} />}
      {opmlOpen && <OpmlDialog open={opmlOpen} onClose={() => setOpmlOpen(false)} onDone={() => loadAll()} />}
      {helpOpen && <ShortcutsDialog open={helpOpen} onClose={() => setHelpOpen(false)} />}
      {rulesOpen && <RulesDialog open={rulesOpen} onClose={() => setRulesOpen(false)} onDone={() => loadAll(selectedFeed ? { feedId: selectedFeed } : {})} />}
      {builderOpen && (
        <TopicBuilder
          open={builderOpen}
          onClose={() => setBuilderOpen(false)}
          articles={items}
          onSave={saveCustomTopic}
          onDelete={deleteCustomTopic}
          initial={builderInitial}
        />
      )}
      </Suspense>
      {searching && (
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 bg-slate-900/80 text-white text-xs px-3 py-1.5 rounded-full z-20">
          در حال جستجو در متن مقالات...
        </div>
      )}
      <FloatingAiAssistant
        variant="desktop"
        workspaceTab={workspaceTab}
        activeView={activeView}
        showStats={showStats}
        showDigest={showDigest}
        articles={filtered}
        selectedArticle={selected}
        activeAiModel={activeAiModel}
        onOpenNotes={() => setNotesOpen(true)}
      />
    </div>
    </>
  );
}
