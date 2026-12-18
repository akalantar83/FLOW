import {
  Star, CheckCheck, RefreshCw, SlidersHorizontal, LayoutGrid, List, Newspaper,
  Share2, ArrowDownAZ, ArrowUpZA, Calendar, Inbox, Languages, Loader2,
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

// Fallback language guess for cached/legacy articles that lack a server `lang`.
function looksNonPersian(title: string): boolean {
  const t = String(title || "");
  if (!t.trim()) return false;
  const arabicScript = (t.match(/[؀-ۿ]/g) || []).length;
  const latin = (t.match(/[A-Za-zЀ-ӿͰ-Ͽ]/g) || []).length;
  return latin > 0 && latin >= arabicScript;
}

function needsFa(a: Article): boolean {
  if (a.titleTranslated || !a.title) return false;
  return a.lang ? a.lang !== "fa" : looksNonPersian(a.title);
}

const ROW_H = 68;
const VIRT_THRESHOLD = 80;

export type SortMode = 'newest' | 'oldest' | 'source';

type Props = {
  articles: Article[];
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
  articles, selectedId, setSelectedId, viewMode, setViewMode, title, toggleStar,
  sortMode = 'newest', setSortMode, onRefresh, onMarkAllRead, loading,
  translateAll = false, onToggleTranslateAll, onTranslate, translatingIds, subHeader,
}: Props) {
  const [showFilters, setShowFilters] = useState(true);
  const [brokenImgIds, setBrokenImgIds] = useState<Set<string>>(() => new Set());
  const [verifiedImgIds, setVerifiedImgIds] = useState<Set<string>>(() => new Set());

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

  const InlineMeta = ({ a, compact = false }: { a: Article; compact?: boolean }) => {
    const formattedDate = formatCardDate(a.date, a.dateMs, compact);
    return (
      <div className="flex items-center gap-1.5 text-[11.5px] text-[var(--foreground-subtle)] tabular-nums min-w-0 overflow-hidden">
        <span aria-hidden="true" className="shrink-0 text-xs">{a.sourceIcon}</span>
        <span className="font-medium text-[var(--foreground-muted)] truncate max-w-[160px] shrink-0">{a.source}</span>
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
    <div className="flex-1 flex flex-col bg-[var(--background)] min-w-0 min-h-0 h-full">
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
            title={translateAll ? 'ترجمه خودکار تیترها روشن است' : 'ترجمه همهٔ تیترهای غیرفارسی به فارسی'}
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
            className="overflow-visible"
          >
            {subHeader}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Scrollable Feed */}
      <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto">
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
                            </div>
                            <TransBtn a={a} />
                            <StarBtn a={a} />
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
                              isLead ? 'line-clamp-3 mb-4' : 'line-clamp-2 mb-3'
                            }`}
                          >
                            {a.preview}
                          </p>
                        </div>
                        <div className="pt-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between text-xs text-[var(--foreground-subtle)]">
                          <span className="tabular-nums">{a.read ? 'خوانده‌شده' : 'جدید'}</span>
                          <div className="flex items-center gap-0.5">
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
                          className={`text-sm text-[var(--foreground-muted)] leading-relaxed line-clamp-2 mb-3 ${
                            detectTextDir(a.preview) === 'ltr' ? 'text-left' : 'text-right'
                          }`}
                        >
                          {a.preview}
                        </p>
                        <div className="flex items-center gap-2 text-xs text-[var(--foreground-subtle)]">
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
    </div>
  );
}
