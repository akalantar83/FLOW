import {
  Star, CheckCheck, RefreshCw, SlidersHorizontal, LayoutGrid, List, Newspaper,
  Share2, ArrowDownAZ, ArrowUpZA, Calendar, Inbox, Languages, Loader2,
  Tag, X, Plus, Sparkles, Check,
} from "lucide-react";
import { useMemo, useEffect, useRef, useState, type ReactNode, type MouseEvent } from "react";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { toast } from "sonner";
import { Article } from "../data";
import { ImageWithFallback } from "./figma/ImageWithFallback";
import {
  SPRING_PILL, SPRING_TACTILE, EASE_OUT_EXPO,
  computeBoundedStagger, computeCardPointerKinematics, detectTextDir,
} from "../motionChoreography";
import { articleNeedsPersianTranslation } from "../translationHelpers";
import { BUILT_IN_TOPICS, type Topic } from "../topics";
import {
  buildFeedLookup,
  formatShortCategoryLabel,
  inferArticleTopicTags,
  mergeTagIntoArticleTags,
  normalizeTagLabel,
  removeTagFromArticleTags,
  resolveArticleCategory,
} from "../articleTaggingFilters";

function needsFa(a: Article): boolean {
  const { needTitle, needPreview } = articleNeedsPersianTranslation(a);
  return needTitle || needPreview;
}

const ROW_H = 88;
const VIRT_THRESHOLD = 80;

export type SortMode = 'newest' | 'oldest' | 'source';

type FeedLike = {
  id: string;
  name: string;
  category?: string;
};

type Props = {
  articles: Article[];
  feeds?: FeedLike[];
  topics?: Topic[];
  allTags?: string[];
  selectedTags?: string[];
  onToggleTagFilter?: (tag: string) => void;
  onArticleTagsChange?: (id: string, tags: string[]) => void;
  selectedId: string | null;
  setSelectedId: (id: string) => void;
  viewMode: 'cards' | 'list' | 'magazine';
  setViewMode: (v: 'cards' | 'list' | 'magazine') => void;
  title: string;
  toggleStar: (id: string) => void;
  sortMode?: SortMode;
  setSortMode?: (s: SortMode) => void;
  onRefresh?: () => void;
  onMarkAllRead?: () => void;
  loading?: boolean;
  translateAll?: boolean;
  onToggleTranslateAll?: () => void;
  onTranslate?: (ids: string[]) => void;
  translatingIds?: Set<string>;
  subHeader?: ReactNode;
};

function parseDate(a: Article): number {
  if (a.dateMs) return a.dateMs;
  if (a.publishedAt) return a.publishedAt;
  const t = new Date(a.date).getTime();
  return isNaN(t) ? 0 : t;
}

function handleSpotlightMove(e: MouseEvent<HTMLElement>) {
  const el = e.currentTarget;
  const rect = el.getBoundingClientRect();
  const { spotX, spotY } = computeCardPointerKinematics(e.clientX, e.clientY, rect);
  el.style.setProperty("--spot-x", `${spotX}%`);
  el.style.setProperty("--spot-y", `${spotY}%`);
}

export function ArticleList({
  articles, feeds = [], topics = BUILT_IN_TOPICS, allTags = [],
  selectedTags = [], onToggleTagFilter, onArticleTagsChange,
  selectedId, setSelectedId, viewMode, setViewMode, title, toggleStar,
  sortMode = 'newest', setSortMode, onRefresh, onMarkAllRead, loading,
  translateAll = false, onToggleTranslateAll, onTranslate, translatingIds, subHeader,
}: Props) {
  const [showFilters, setShowFilters] = useState(true);
  const [brokenImgIds, setBrokenImgIds] = useState<Set<string>>(() => new Set());
  const [verifiedImgIds, setVerifiedImgIds] = useState<Set<string>>(() => new Set());
  const [taggingArticleId, setTaggingArticleId] = useState<string | null>(null);
  const [quickTagInput, setQuickTagInput] = useState("");
  const [popoverCoords, setPopoverCoords] = useState<{ top: number; left: number } | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const feedLookup = useMemo(() => buildFeedLookup(feeds), [feeds]);

  const markImgBroken = (id: string) => {
    setBrokenImgIds(prev => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  };
  const markImgVerified = (id: string) => {
    setVerifiedImgIds(prev => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  };
  const hasVisibleImg = (a: Article) => {
    if (!a.image || brokenImgIds.has(a.id)) return false;
    if (a.image.startsWith("/") || a.image.startsWith("data:")) return true;
    return verifiedImgIds.has(a.id);
  };

  const sorted = useMemo(() => {
    const arr = [...articles];
    if (sortMode === 'newest') arr.sort((a, b) => parseDate(b) - parseDate(a));
    else if (sortMode === 'oldest') arr.sort((a, b) => parseDate(a) - parseDate(b));
    else if (sortMode === 'source') arr.sort((a, b) => a.source.localeCompare(b.source, 'fa'));
    return arr;
  }, [articles, sortMode]);

  const selectedRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [vRange, setVRange] = useState({ start: 0, end: 60 });

  const virtualize = viewMode === 'list' && sorted.length > VIRT_THRESHOLD;

  useEffect(() => {
    if (!virtualize) {
      selectedRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      return;
    }
    const el = scrollRef.current;
    if (!el) return;
    const update = () => {
      const top = el.scrollTop;
      const h = el.clientHeight;
      const start = Math.max(0, Math.floor(top / ROW_H) - 8);
      const end = Math.min(sorted.length, Math.ceil((top + h) / ROW_H) + 8);
      setVRange({ start, end });
    };
    update();
    el.addEventListener('scroll', update, { passive: true });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => { el.removeEventListener('scroll', update); ro.disconnect(); };
  }, [virtualize, sorted.length, selectedId]);

  useEffect(() => {
    if (!virtualize) return;
    const idx = sorted.findIndex(a => a.id === selectedId);
    if (idx < 0) return;
    const el = scrollRef.current;
    if (!el) return;
    const top = idx * ROW_H;
    if (top < el.scrollTop || top + ROW_H > el.scrollTop + el.clientHeight) {
      el.scrollTo({ top: top - el.clientHeight / 2, behavior: 'smooth' });
    }
  }, [selectedId, virtualize, sorted]);

  useEffect(() => {
    if (!translateAll || !onTranslate) return;
    const root = scrollRef.current;
    if (!root) return;
    let queued = new Set<string>();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const flush = () => {
      if (queued.size) { onTranslate(Array.from(queued)); queued = new Set(); }
    };
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.isIntersecting) {
          const id = (e.target as HTMLElement).dataset.aid;
          if (id) queued.add(id);
        }
      }
      clearTimeout(timer);
      timer = setTimeout(flush, 300);
    }, { root, rootMargin: "300px 0px" });
    const observe = () => root.querySelectorAll("[data-aid]").forEach(el => io.observe(el));
    observe();
    const mo = new MutationObserver(observe);
    mo.observe(root, { childList: true, subtree: true });
    return () => { io.disconnect(); mo.disconnect(); clearTimeout(timer); };
  }, [translateAll, onTranslate, viewMode, sorted]);

  const SortIcon = sortMode === 'oldest' ? ArrowUpZA : sortMode === 'source' ? ArrowDownAZ : Calendar;
  const nextSort: SortMode = sortMode === 'newest' ? 'oldest' : sortMode === 'oldest' ? 'source' : 'newest';
  const sortLabel = sortMode === 'newest' ? 'جدیدترین' : sortMode === 'oldest' ? 'قدیمی‌ترین' : 'بر اساس منبع';
  const isEmpty = !loading && sorted.length === 0;

  const handleShareView = () => {
    try {
      navigator.clipboard?.writeText(window.location.href);
      toast.success("پیوند نمای فعلی کپی شد");
    } catch {
      toast("امکان کپی خودکار پیوند نبود");
    }
  };

  const TransBtn = ({ a }: { a: Article }) => {
    if (!onTranslate || !needsFa(a)) return null;
    const busy = translatingIds?.has(a.id);
    return (
      <motion.button
        type="button"
        whileTap={{ scale: 0.88 }}
        onClick={(e) => { e.stopPropagation(); onTranslate([a.id]); }}
        disabled={busy}
        aria-label="ترجمهٔ این تیتر به فارسی"
        className="p-1.5 rounded-[var(--radius-sm)] text-[var(--foreground-subtle)] hover:text-[var(--brand-600)] hover:bg-[var(--background-muted)] transition-colors cursor-pointer"
        title="ترجمهٔ این تیتر به فارسی"
      >
        {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Languages className="w-3.5 h-3.5" />}
      </motion.button>
    );
  };

  const StarBtn = ({ a }: { a: Article }) => (
    <motion.button
      type="button"
      whileTap={{ scale: 0.82 }}
      animate={a.starred ? { scale: [1, 1.24, 1] } : { scale: 1 }}
      transition={SPRING_TACTILE}
      onClick={(e) => { e.stopPropagation(); toggleStar(a.id); }}
      aria-label={a.starred ? `حذف نشان از «${a.title}»` : `نشان‌دار کردن «${a.title}»`}
      title={a.starred ? "حذف نشان" : "نشان‌دار کردن"}
      className="p-1.5 rounded-[var(--radius-sm)] hover:bg-[var(--background-muted)] transition-colors cursor-pointer shrink-0"
    >
      <Star className={`w-4 h-4 transition-colors ${a.starred ? 'fill-amber-400 text-amber-400' : 'text-[var(--foreground-subtle)] hover:text-[var(--foreground)]'}`} />
    </motion.button>
  );

  const formatCardDate = (raw: string | undefined, ms: number | undefined, compact: boolean): string => {
    const s = (raw || "").trim();
    if (!s && !ms) return "";
    // If raw is an ISO timestamp (or numeric), render clean Persian Shamsi date/time instead of raw 2026-12-18T...Z
    if (/^\d{4}-\d{2}-\d{2}T/.test(s) || (!s && ms)) {
      const ts = ms || Date.parse(s);
      if (Number.isFinite(ts) && ts > 0) {
        try {
          return compact
            ? new Date(ts).toLocaleDateString("fa-IR")
            : new Date(ts).toLocaleString("fa-IR", { dateStyle: "short", timeStyle: "short" });
        } catch { /* fallback below */ }
      }
    }
    return compact ? s.split(/[،,]/)[0]?.trim() || s : s;
  };

  const taggingArticle = useMemo(
    () => (taggingArticleId ? articles.find(a => a.id === taggingArticleId) || null : null),
    [articles, taggingArticleId],
  );

  useEffect(() => {
    if (!taggingArticleId) return;
    const onDown = (e: globalThis.MouseEvent) => {
      const tgt = e.target as HTMLElement | null;
      if (popoverRef.current?.contains(tgt)) return;
      if (tgt?.closest?.('[data-quick-tag-trigger="true"]')) return;
      setTaggingArticleId(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setTaggingArticleId(null);
    };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [taggingArticleId]);

  const openQuickTag = (e: MouseEvent<HTMLButtonElement>, articleId: string) => {
    e.stopPropagation();
    if (taggingArticleId === articleId) {
      setTaggingArticleId(null);
      return;
    }
    const rootRect = rootRef.current?.getBoundingClientRect();
    const btnRect = e.currentTarget.getBoundingClientRect();
    if (rootRect) {
      const popW = Math.min(288, Math.max(240, rootRect.width - 24));
      const popH = 260;
      const rawTop = btnRect.bottom - rootRect.top + 6;
      const maxTop = Math.max(56, rootRect.height - popH - 12);
      const top = Math.min(Math.max(52, rawTop), maxTop);
      const rawLeft = btnRect.left - rootRect.left;
      const maxLeft = Math.max(12, rootRect.width - popW - 12);
      const left = Math.min(Math.max(12, rawLeft), maxLeft);
      setPopoverCoords({ top, left });
    } else {
      setPopoverCoords({ top: 64, left: 16 });
    }
    setQuickTagInput("");
    setTaggingArticleId(articleId);
  };

  const handleToggleQuickTag = (article: Article, rawTag: string) => {
    if (!onArticleTagsChange) return;
    const clean = normalizeTagLabel(rawTag);
    if (!clean) return;
    const current = (article.tags || []).map(normalizeTagLabel).filter(Boolean);
    const exists = current.some(t => t === clean);
    const next = exists
      ? removeTagFromArticleTags(current, clean)
      : mergeTagIntoArticleTags(current, clean);
    onArticleTagsChange(article.id, next);
  };

  const TagBtn = ({ a }: { a: Article }) => {
    if (!onArticleTagsChange) return null;
    const active = taggingArticleId === a.id;
    const hasUserTags = (a.tags?.length || 0) > 0;
    return (
      <motion.button
        type="button"
        data-quick-tag-trigger="true"
        data-testid={`article-quick-tag-${a.id}`}
        whileTap={{ scale: 0.85 }}
        onClick={(e) => openQuickTag(e, a.id)}
        aria-label={`برچسب‌گذاری «${a.title}»`}
        aria-expanded={active}
        title="افزودن یا ویرایش برچسب"
        className={`p-1.5 rounded-[var(--radius-sm)] transition-colors cursor-pointer shrink-0 ${
          active
            ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
            : hasUserTags
              ? "text-emerald-600 dark:text-emerald-400 hover:bg-[var(--background-muted)]"
              : "text-[var(--foreground-subtle)] hover:text-[var(--foreground)] hover:bg-[var(--background-muted)]"
        }`}
      >
        <Tag className="w-3.5 h-3.5" />
      </motion.button>
    );
  };

  const selectedTagSet = useMemo(() => new Set(selectedTags.map(normalizeTagLabel)), [selectedTags]);

  const ArticleTagsStrip = ({ a, maxUser = 2, maxTopic = 1 }: { a: Article; maxUser?: number; maxTopic?: number }) => {
    const userTags = (a.tags || []).map(normalizeTagLabel).filter(Boolean);
    const userSet = new Set(userTags);
    const inferred = inferArticleTopicTags(a, topics, maxTopic + 1).filter(
      (mt) => !userSet.has(normalizeTagLabel(mt.name)),
    );
    const visibleUser = userTags.slice(0, maxUser);
    const visibleTopics = inferred.slice(0, maxTopic);
    if (visibleUser.length === 0 && visibleTopics.length === 0) return null;

    return (
      <div className="mt-1 flex items-center gap-1 overflow-hidden flex-nowrap max-h-[22px]">
        {visibleUser.map((tag) => {
          const active = selectedTagSet.has(tag);
          return (
            <button
              key={`u-${tag}`}
              type="button"
              data-testid={`row-tag-chip-${tag}`}
              onClick={(e) => {
                e.stopPropagation();
                onToggleTagFilter?.(tag);
              }}
              className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[var(--radius-sm)] text-[10.5px] font-medium border whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                active
                  ? "bg-emerald-600 text-white border-emerald-600"
                  : "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25 hover:bg-emerald-500/20"
              }`}
              title={`فیلتر بر اساس #${tag}`}
            >
              <span>#{tag}</span>
            </button>
          );
        })}
        {userTags.length > maxUser && (
          <span className="text-[10px] text-[var(--foreground-subtle)] px-1 shrink-0 tabular-nums">
            +{(userTags.length - maxUser).toLocaleString("fa-IR")}
          </span>
        )}
        {visibleTopics.map((mt) => {
          const active = selectedTagSet.has(normalizeTagLabel(mt.name));
          return (
            <button
              key={`t-${mt.id}`}
              type="button"
              data-testid={`row-topic-chip-${mt.name}`}
              onClick={(e) => {
                e.stopPropagation();
                onToggleTagFilter?.(mt.name);
              }}
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[var(--radius-sm)] text-[10.5px] border whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                active
                  ? "bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)]"
                  : "bg-[var(--background-subtle)] text-[var(--foreground-muted)] border-[var(--border-subtle)] hover:border-[var(--brand-400)] hover:text-[var(--foreground)]"
              }`}
              title={`موضوع پیشنهادی: ${mt.name} — کلیک برای فیلتر`}
            >
              <span aria-hidden="true" className="text-[10px]">{mt.icon}</span>
              <span>{mt.name}</span>
            </button>
          );
        })}
      </div>
    );
  };

  const InlineMeta = ({ a, compact = false }: { a: Article; compact?: boolean }) => {
    const formattedDate = formatCardDate(a.date, a.dateMs, compact);
    const cat = resolveArticleCategory(a, feeds, feedLookup);
    const shortCat = cat ? formatShortCategoryLabel(cat) : "";
    return (
      <div className="flex items-center gap-1.5 text-[11.5px] text-[var(--foreground-subtle)] tabular-nums min-w-0 overflow-hidden">
        <span aria-hidden="true" className="shrink-0 text-xs">{a.sourceIcon}</span>
        <span className="font-medium text-[var(--foreground-muted)] truncate max-w-[140px] shrink-0">{a.source}</span>
        {shortCat && (
          <span className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-[var(--radius-sm)] bg-[var(--background-subtle)] border border-[var(--border-subtle)] text-[10px] text-[var(--foreground-muted)] whitespace-nowrap max-w-[100px] overflow-hidden shrink-0">
            {shortCat}
          </span>
        )}
        {formattedDate && (
          <>
            <span aria-hidden="true" className="shrink-0">·</span>
            <span className="shrink-0 whitespace-nowrap">{formattedDate}</span>
          </>
        )}
        {a.readTime && (
          <>
            <span aria-hidden="true" className="shrink-0">·</span>
            <span className="shrink-0 whitespace-nowrap">{a.readTime}</span>
          </>
        )}
      </div>
    );
  };

  return (
    <div ref={rootRef} className="relative flex-1 flex flex-col bg-[var(--background)] min-w-0 min-h-0 h-full">
      {/* Editorial Feed Header */}
      <div className="border-b border-[var(--border-subtle)] px-4 py-3 flex items-center gap-1.5 sticky top-0 bg-[var(--background)]/92 backdrop-blur-md z-10">
        <div className="flex-1 min-w-0 flex items-baseline gap-2">
          <h2 className="text-[17px] font-bold font-display text-[var(--foreground)] whitespace-nowrap truncate max-w-[200px] sm:max-w-[260px]">{title}</h2>
          <span className="text-xs text-[var(--foreground-subtle)] tabular-nums shrink-0">
            {sorted.length.toLocaleString("fa-IR")} مقاله
          </span>
        </div>

        <motion.button
          type="button"
          whileTap={{ scale: 0.9 }}
          onClick={onRefresh}
          disabled={loading}
          aria-label="بروزرسانی فهرست مقالات"
          className="p-1.5 hover:bg-[var(--background-muted)] text-[var(--foreground-muted)] hover:text-[var(--foreground)] rounded-[var(--radius-md)] disabled:opacity-50 transition-colors cursor-pointer shrink-0"
          title="بروزرسانی"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-[var(--brand-500)]' : ''}`} />
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.9 }}
          onClick={onMarkAllRead}
          aria-label="علامت‌گذاری همه به عنوان خوانده‌شده"
          className="p-1.5 hover:bg-[var(--background-muted)] text-[var(--foreground-muted)] hover:text-[var(--foreground)] rounded-[var(--radius-md)] transition-colors cursor-pointer shrink-0"
          title="علامت‌گذاری همه به عنوان خوانده شده"
        >
          <CheckCheck className="w-4 h-4" />
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.92 }}
          onClick={() => setSortMode?.(nextSort)}
          aria-label={`مرتب‌سازی: ${sortLabel}`}
          className="px-2 py-1.5 hover:bg-[var(--background-muted)] text-[var(--foreground-muted)] hover:text-[var(--foreground)] rounded-[var(--radius-md)] flex items-center gap-1.5 text-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
          title={`ترتیب فعلی: ${sortLabel} — کلیک برای تغییر`}
        >
          <SortIcon className="w-3.5 h-3.5" />
          <span className="hidden 2xl:inline">{sortLabel}</span>
        </motion.button>

        {subHeader && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.92 }}
            onClick={() => setShowFilters(v => !v)}
            aria-expanded={showFilters}
            aria-label="نمایش یا پنهان کردن نوار فیلتر موضوعی"
            title="نوار تمرکز و فیلتر موضوعی"
            className={`p-2 rounded-[var(--radius-md)] transition-colors cursor-pointer ${
              showFilters
                ? "bg-[var(--background-muted)] text-[var(--foreground)]"
                : "text-[var(--foreground-muted)] hover:bg-[var(--background-muted)] hover:text-[var(--foreground)]"
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
          </motion.button>
        )}

        {onToggleTranslateAll && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            onClick={onToggleTranslateAll}
            aria-pressed={translateAll}
            className={`px-2.5 py-1.5 rounded-[var(--radius-md)] flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              translateAll
                ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                : 'text-[var(--foreground-muted)] hover:text-[var(--foreground)] hover:bg-[var(--background-muted)]'
            }`}
            title={translateAll ? 'ترجمهٔ خودکار تیتر و خلاصه به فارسی روشن است' : 'ترجمهٔ خودکار تیترها و خلاصه‌های غیرفارسی'}
          >
            {translatingIds && translatingIds.size > 0
              ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
              : <Languages className="w-3.5 h-3.5" />}
            <span className="hidden 2xl:inline">ترجمه همه</span>
          </motion.button>
        )}

        <div className="w-px h-5 bg-[var(--border-subtle)] mx-0.5 shrink-0" />

        {/* Shared-Layout View Mode Switcher */}
        <LayoutGroup id="article-view-modes">
          <div
            role="group"
            aria-label="حالت نمایش مقالات"
            className="inline-flex items-center bg-[var(--background-muted)] rounded-[var(--radius-md)] p-0.5 shrink-0"
          >
            {([
              { id: 'cards' as const, label: 'کارت‌ها', Icon: LayoutGrid },
              { id: 'list' as const, label: 'فهرست', Icon: List },
              { id: 'magazine' as const, label: 'مجله', Icon: Newspaper },
            ]).map(({ id, label, Icon }) => {
              const active = viewMode === id;
              return (
                <button
                  key={id}
                  type="button"
                  data-testid={`view-mode-${id}`}
                  onClick={() => setViewMode(id)}
                  aria-label={`نمایش ${label}`}
                  aria-pressed={active}
                  title={label}
                  className={`relative p-1.5 rounded-[var(--radius-sm)] transition-colors cursor-pointer ${
                    active ? 'text-[var(--foreground)]' : 'text-[var(--foreground-subtle)] hover:text-[var(--foreground)]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="article-view-mode-pill"
                      transition={SPRING_PILL}
                      className="absolute inset-0 rounded-[var(--radius-sm)] bg-[var(--card)] shadow-[var(--shadow-xs)] border border-[var(--border-subtle)]"
                    />
                  )}
                  <Icon className="w-4 h-4 relative z-10" />
                </button>
              );
            })}
          </div>
        </LayoutGroup>

        <motion.button
          type="button"
          whileTap={{ scale: 0.9 }}
          onClick={handleShareView}
          aria-label="کپی پیوند این نما"
          title="کپی پیوند این نما"
          className="p-2 hover:bg-[var(--background-muted)] text-[var(--foreground-muted)] hover:text-[var(--foreground)] rounded-[var(--radius-md)] transition-colors cursor-pointer"
        >
          <Share2 className="w-4 h-4" />
        </motion.button>
      </div>

      <AnimatePresence initial={false}>
        {subHeader && showFilters && (
          <motion.div
            key="topic-subheader"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
            className="relative z-30 overflow-visible"
          >
            {subHeader}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Scrollable Feed */}
      <div ref={scrollRef} className="relative z-0 flex-1 min-h-0 overflow-y-auto">
        {loading && articles.length === 0 && (
          <div className="divide-y divide-[var(--border-subtle)]">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="px-5 py-4 flex items-start gap-3 animate-pulse">
                <div className="w-2 h-2 rounded-full mt-2 bg-[var(--border)]" />
                <div className="flex-1 space-y-2.5">
                  <div className="h-3 w-36 bg-[var(--background-muted)] rounded" />
                  <div className="h-4 w-4/5 bg-[var(--background-muted)] rounded" />
                </div>
              </div>
            ))}
          </div>
        )}

        {isEmpty && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
            className="p-14 text-center text-[var(--foreground-muted)] flex flex-col items-center gap-3"
          >
            <div className="size-14 rounded-2xl bg-[var(--background-muted)] grid place-items-center text-[var(--foreground-subtle)]">
              <Inbox className="w-7 h-7 stroke-[1.5]" />
            </div>
            <div className="text-base font-semibold text-[var(--foreground)]">مقاله‌ای در این نما یافت نشد</div>
            <div className="text-xs text-[var(--foreground-subtle)] max-w-xs leading-relaxed">
              فیلترهای فعال یا واژهٔ جستجو را تغییر دهید، یا از بخش منبع‌یاب خوراک‌های تازه بیفزایید.
            </div>
          </motion.div>
        )}

        {!isEmpty && (
          <AnimatePresence mode="wait" initial={false}>
            {viewMode === 'list' && (
              <motion.div
                key="mode-list"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.14 }}
              >
                {virtualize ? (
                  <div style={{ height: sorted.length * ROW_H, position: 'relative' }}>
                    <div className="divide-y divide-[var(--border-subtle)] absolute left-0 right-0" style={{ top: vRange.start * ROW_H }}>
                      {sorted.slice(vRange.start, vRange.end).map(a => {
                        const isSelected = selectedId === a.id;
                        return (
                          <div
                            key={a.id}
                            role="button"
                            tabIndex={0}
                            onClick={() => setSelectedId(a.id)}
                            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedId(a.id); } }}
                            style={{ height: ROW_H }}
                            data-aid={a.id}
                            className={`topic-row group cursor-pointer w-full px-5 flex items-center gap-3 text-right transition-colors ${
                              isSelected
                                ? 'bg-[var(--accent)]/60'
                                : 'hover:bg-[var(--background-subtle)]'
                            } ${a.read && !isSelected ? 'opacity-65 hover:opacity-100' : ''}`}
                          >
                            <span
                              aria-hidden="true"
                              className={`w-1.5 h-1.5 rounded-full shrink-0 transition-transform duration-150 group-hover:scale-125 ${
                                a.read ? 'bg-transparent' : 'bg-[var(--brand-500)]'
                              }`}
                            />
                            <div className="flex-1 min-w-0">
                              <InlineMeta a={a} />
                              <div
                                dir={detectTextDir(a.title)}
                                className={`truncate text-[14.5px] mt-0.5 transition-transform duration-150 group-hover:-translate-x-0.5 ${
                                  detectTextDir(a.title) === 'ltr' ? 'text-left' : 'text-right'
                                } ${
                                  isSelected || !a.read ? 'font-semibold text-[var(--foreground)]' : 'font-normal text-[var(--foreground)]'
                                }`}
                              >
                                {a.title}
                              </div>
                              <ArticleTagsStrip a={a} maxUser={2} maxTopic={1} />
                            </div>
                            <div className="flex items-center gap-0.5 shrink-0">
                              <TagBtn a={a} />
                              <TransBtn a={a} />
                              <StarBtn a={a} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--border-subtle)]">
                    {sorted.map((a, idx) => {
                      const isSelected = selectedId === a.id;
                      return (
                        <motion.div
                          key={a.id}
                          ref={isSelected ? selectedRef : undefined}
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{
                            duration: 0.2,
                            delay: computeBoundedStagger(idx, 0.018, 8),
                            ease: EASE_OUT_EXPO,
                          }}
                          role="button"
                          tabIndex={0}
                          onClick={() => setSelectedId(a.id)}
                          onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedId(a.id); } }}
                          data-aid={a.id}
                          className={`topic-row group relative cursor-pointer w-full px-5 py-3.5 flex items-start gap-3 text-right transition-colors ${
                            isSelected
                              ? 'bg-[var(--accent)]/55'
                              : 'hover:bg-[var(--background-subtle)]'
                          } ${a.read && !isSelected ? 'opacity-68 hover:opacity-100' : ''}`}
                        >
                          <span
                            aria-hidden="true"
                            className={`w-1.5 h-1.5 rounded-full mt-2 shrink-0 transition-transform duration-150 group-hover:scale-125 ${
                              a.read ? 'bg-transparent' : 'bg-[var(--brand-500)]'
                            }`}
                          />
                            <div className="flex-1 min-w-0">
                            <InlineMeta a={a} />
                            <div
                              dir={detectTextDir(a.title)}
                              className={`text-[14.5px] leading-snug line-clamp-2 mt-1 transition-transform duration-150 group-hover:-translate-x-0.5 ${
                                detectTextDir(a.title) === 'ltr' ? 'text-left' : 'text-right'
                              } ${
                                isSelected || !a.read ? 'font-semibold text-[var(--foreground)]' : 'font-normal text-[var(--foreground)]'
                              }`}
                            >
                              {a.title}
                            </div>
                            <ArticleTagsStrip a={a} maxUser={2} maxTopic={1} />
                          </div>
                          {a.image && !brokenImgIds.has(a.id) && (
                            <div className={hasVisibleImg(a) ? "hidden sm:block shrink-0 w-16 h-12 rounded-[var(--radius-sm)] overflow-hidden bg-[var(--background-muted)] border border-[var(--border-subtle)]" : "w-0 h-0 overflow-hidden opacity-0"}>
                              <ImageWithFallback
                                src={a.image}
                                alt={a.title}
                                collapseOnError
                                onImageVerified={() => markImgVerified(a.id)}
                                onImageUnavailable={() => markImgBroken(a.id)}
                                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                              />
                            </div>
                          )}
                          <div className="flex items-center gap-0.5 shrink-0">
                            <TagBtn a={a} />
                            <TransBtn a={a} />
                            <StarBtn a={a} />
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>
                )}
              </motion.div>
            )}

            {viewMode === 'cards' && (
              <motion.div
                key="mode-cards"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                className="p-5 grid gap-4 grid-cols-1 lg:grid-cols-2"
              >
                {sorted.map((a, idx) => {
                  const isLead = idx === 0;
                  const isSelected = selectedId === a.id;
                  return (
                    <motion.article
                      key={a.id}
                      data-aid={a.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.24,
                        delay: computeBoundedStagger(idx, 0.022, 7),
                        ease: EASE_OUT_EXPO,
                      }}
                      onMouseMove={handleSpotlightMove}
                      onClick={() => setSelectedId(a.id)}
                      className={`topic-row group editorial-spotlight interactive-lift cursor-pointer bg-[var(--card)] border rounded-[var(--radius-lg)] overflow-hidden flex flex-col ${
                        isLead ? 'lg:col-span-2 lg:grid lg:grid-cols-12 lg:items-stretch' : ''
                      } ${
                        isSelected
                          ? 'border-[var(--brand-500)] ring-1 ring-[var(--brand-500)]/40'
                          : 'border-[var(--border-subtle)] hover:border-[var(--border)]'
                      } ${a.read && !isSelected ? 'opacity-80 hover:opacity-100' : ''}`}
                    >
                      {a.image && !brokenImgIds.has(a.id) && (
                        <div className={
                          hasVisibleImg(a)
                            ? `overflow-hidden bg-[var(--background-muted)] ${isLead ? 'lg:col-span-6 h-52 lg:h-full min-h-[210px]' : 'h-44'}`
                            : 'w-0 h-0 overflow-hidden opacity-0 pointer-events-none'
                        }>
                          <ImageWithFallback
                            src={a.image}
                            alt={a.title}
                            collapseOnError
                            onImageVerified={() => markImgVerified(a.id)}
                            onImageUnavailable={() => markImgBroken(a.id)}
                            className="w-full h-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.035]"
                          />
                        </div>
                      )}
                      <div className={`p-5 flex flex-col justify-between flex-1 ${isLead && hasVisibleImg(a) ? 'lg:col-span-6' : isLead ? 'lg:col-span-12' : ''}`}>
                        <div>
                          <InlineMeta a={a} compact />
                          <h3
                            dir={detectTextDir(a.title)}
                            className={`mt-2 mb-2 text-[var(--foreground)] font-display ${
                              detectTextDir(a.title) === 'ltr' ? 'text-left' : 'text-right'
                            } ${
                              isLead ? 'text-xl lg:text-[22px] leading-snug line-clamp-3' : 'text-[16.5px] leading-snug line-clamp-2'
                            }`}
                          >
                            {a.title}
                          </h3>
                          <p
                            dir={detectTextDir(a.preview)}
                            className={`text-[13.5px] text-[var(--foreground-muted)] leading-relaxed ${
                              detectTextDir(a.preview) === 'ltr' ? 'text-left' : 'text-right'
                            } ${
                              isLead ? 'line-clamp-3 mb-2' : 'line-clamp-2 mb-2'
                            }`}
                          >
                            {a.preview}
                          </p>
                          <div className="mb-3">
                            <ArticleTagsStrip a={a} maxUser={3} maxTopic={2} />
                          </div>
                        </div>
                        <div className="pt-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--foreground-subtle)]">
                          <span className="tabular-nums">{a.read ? 'خوانده‌شده' : 'جدید'}</span>
                          <div className="flex items-center gap-0.5">
                            <TagBtn a={a} />
                            <TransBtn a={a} />
                            <StarBtn a={a} />
                          </div>
                        </div>
                      </div>
                    </motion.article>
                  );
                })}
              </motion.div>
            )}

            {viewMode === 'magazine' && (
              <motion.div
                key="mode-magazine"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                className="p-6 space-y-6"
              >
                {sorted.map((a, idx) => {
                  const isLead = idx === 0;
                  const isSelected = selectedId === a.id;
                  return (
                    <motion.article
                      key={a.id}
                      data-aid={a.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.22,
                        delay: computeBoundedStagger(idx, 0.02, 7),
                        ease: EASE_OUT_EXPO,
                      }}
                      onClick={() => setSelectedId(a.id)}
                      className={`topic-row group cursor-pointer pb-6 border-b border-[var(--border-subtle)] transition-colors ${
                        isLead ? 'flex flex-col gap-4' : 'flex flex-col sm:flex-row gap-4 items-start'
                      } ${a.read && !isSelected ? 'opacity-75 hover:opacity-100' : ''}`}
                    >
                      {a.image && !brokenImgIds.has(a.id) && (
                        <div className={
                          hasVisibleImg(a)
                            ? `${isLead ? 'w-full h-56 sm:h-64' : 'w-full sm:w-44 h-32'} shrink-0 rounded-[var(--radius-md)] overflow-hidden bg-[var(--background-muted)] border border-[var(--border-subtle)]`
                            : 'w-0 h-0 overflow-hidden opacity-0 pointer-events-none'
                        }>
                          <ImageWithFallback
                            src={a.image}
                            alt={a.title}
                            collapseOnError
                            onImageVerified={() => markImgVerified(a.id)}
                            onImageUnavailable={() => markImgBroken(a.id)}
                            className="w-full h-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.03]"
                          />
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <InlineMeta a={a} compact />
                        <h3
                          dir={detectTextDir(a.title)}
                          className={`mt-1.5 mb-2 font-display transition-colors group-hover:text-[var(--brand-700)] dark:group-hover:text-[var(--brand-300)] ${
                            detectTextDir(a.title) === 'ltr' ? 'text-left' : 'text-right'
                          } ${
                            isLead ? 'text-xl sm:text-2xl leading-snug' : 'text-lg leading-snug'
                          } ${isSelected ? 'text-[var(--brand-700)] dark:text-[var(--brand-300)]' : 'text-[var(--foreground)]'}`}
                        >
                          {a.title}
                        </h3>
                        <p
                          dir={detectTextDir(a.preview)}
                          className={`text-sm text-[var(--foreground-muted)] leading-relaxed line-clamp-2 mb-2 ${
                            detectTextDir(a.preview) === 'ltr' ? 'text-left' : 'text-right'
                          }`}
                        >
                          {a.preview}
                        </p>
                        <div className="mb-2.5">
                          <ArticleTagsStrip a={a} maxUser={3} maxTopic={2} />
                        </div>
                        <div className="flex items-center gap-2 text-xs text-[var(--foreground-subtle)]">
                          <TagBtn a={a} />
                          <TransBtn a={a} />
                          <StarBtn a={a} />
                        </div>
                      </div>
                    </motion.article>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>
        )}
      </div>

      {/* Anchored Quick-Tag Popover */}
      <AnimatePresence>
        {taggingArticle && onArticleTagsChange && (
          <motion.div
            ref={popoverRef}
            key={taggingArticle.id}
            data-testid="quick-tag-popover"
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.14, ease: EASE_OUT_EXPO }}
            style={
              popoverCoords
                ? { top: popoverCoords.top, left: popoverCoords.left }
                : { top: 64, left: 16 }
            }
            onClick={(e) => e.stopPropagation()}
            className="absolute z-40 w-[min(288px,calc(100%-24px))] rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--card)] shadow-[var(--shadow-lg)] p-3 text-right"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border-subtle)]">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--foreground)] min-w-0">
                <Tag className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                <span className="truncate">برچسب‌گذاری سریع</span>
              </div>
              <button
                type="button"
                onClick={() => setTaggingArticleId(null)}
                aria-label="بستن پنجره برچسب‌گذاری"
                className="p-1 rounded hover:bg-[var(--background-muted)] text-[var(--foreground-subtle)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="mt-2 text-[11px] text-[var(--foreground-muted)] truncate" dir={detectTextDir(taggingArticle.title)}>
              {taggingArticle.title}
            </div>

            <form
              className="mt-2 flex items-center gap-1.5"
              onSubmit={(e) => {
                e.preventDefault();
                const clean = normalizeTagLabel(quickTagInput);
                if (!clean) return;
                const next = mergeTagIntoArticleTags(taggingArticle.tags, clean);
                onArticleTagsChange(taggingArticle.id, next);
                setQuickTagInput("");
                toast.success(`برچسب «#${clean}» افزوده شد`);
              }}
            >
              <input
                autoFocus
                value={quickTagInput}
                onChange={(e) => setQuickTagInput(e.target.value)}
                data-testid="quick-tag-input"
                placeholder="برچسب دلخواه + Enter..."
                className="flex-1 min-w-0 px-2 py-1 text-xs rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--background-subtle)] text-[var(--foreground)] focus:outline-none focus:border-emerald-500"
              />
              <button
                type="submit"
                data-testid="quick-tag-submit"
                className="px-2 py-1 rounded-[var(--radius-sm)] bg-emerald-600 text-white hover:bg-emerald-700 text-[11px] font-medium flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>افزودن</span>
              </button>
            </form>

            {(taggingArticle.tags?.length || 0) > 0 && (
              <div className="mt-2.5">
                <div className="text-[10.5px] font-medium text-[var(--foreground-subtle)] mb-1">برچسب‌های فعلی</div>
                <div className="flex flex-wrap gap-1">
                  {taggingArticle.tags.map((tag) => {
                    const clean = normalizeTagLabel(tag);
                    return (
                      <span
                        key={clean}
                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[var(--radius-sm)] bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 text-[11px]"
                      >
                        <span>#{clean}</span>
                        <button
                          type="button"
                          onClick={() => onArticleTagsChange(taggingArticle.id, removeTagFromArticleTags(taggingArticle.tags, clean))}
                          aria-label={`حذف برچسب ${clean}`}
                          className="hover:text-rose-600 cursor-pointer"
                        >
                          <X className="w-2.5 h-2.5" />
                        </button>
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            {(() => {
              const suggested = inferArticleTopicTags(taggingArticle, topics, 4);
              const existingSet = new Set((taggingArticle.tags || []).map(normalizeTagLabel));
              const extraTags = allTags
                .map(normalizeTagLabel)
                .filter(Boolean)
                .filter((t) => !existingSet.has(t) && !suggested.some((s) => normalizeTagLabel(s.name) === t))
                .slice(0, 8);

              if (suggested.length === 0 && extraTags.length === 0) return null;

              return (
                <div className="mt-2.5 pt-2 border-t border-[var(--border-subtle)] space-y-2">
                  {suggested.length > 0 && (
                    <div>
                      <div className="flex items-center gap-1 text-[10.5px] font-medium text-[var(--foreground-subtle)] mb-1">
                        <Sparkles className="w-3 h-3 text-[var(--brand-500)]" />
                        <span>موضوعات پیشنهادی</span>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {suggested.map((mt) => {
                          const attached = existingSet.has(normalizeTagLabel(mt.name));
                          return (
                            <button
                              key={mt.id}
                              type="button"
                              onClick={() => handleToggleQuickTag(taggingArticle, mt.name)}
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[var(--radius-sm)] text-[11px] border transition-colors cursor-pointer ${
                                attached
                                  ? "bg-emerald-600 text-white border-emerald-600"
                                  : "bg-[var(--background-subtle)] text-[var(--foreground-muted)] border-[var(--border-subtle)] hover:border-emerald-500"
                              }`}
                            >
                              {attached ? <Check className="w-2.5 h-2.5" /> : <span>{mt.icon}</span>}
                              <span>{mt.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {extraTags.length > 0 && (
                    <div>
                      <div className="text-[10.5px] font-medium text-[var(--foreground-subtle)] mb-1">برچسب‌های موجود</div>
                      <div className="flex flex-wrap gap-1">
                        {extraTags.map((tag) => (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => handleToggleQuickTag(taggingArticle, tag)}
                            className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-[var(--radius-sm)] text-[11px] border border-[var(--border-subtle)] bg-[var(--background-subtle)] text-[var(--foreground-muted)] hover:border-emerald-500 hover:text-[var(--foreground)] cursor-pointer"
                          >
                            <span>#{tag}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
