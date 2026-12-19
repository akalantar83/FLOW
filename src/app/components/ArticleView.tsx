import {
  Star, Bookmark, Share2, Link2, Printer, X, ExternalLink,
  Highlighter, Plus, Quote, Clock, Languages, Loader2, Maximize2, NotebookPen, BookOpen,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { toast } from "sonner";
import { Article } from "../data";
import { ImageWithFallback } from "./figma/ImageWithFallback";
import { TagEditor } from "./TagEditor";
import { SentimentBadge } from "./SentimentBadge";
import { loadNotes, newNote, appendHighlight, getLastNoteId, setLastNoteId, quotesForArticle, type Note } from "../notes";
import type { TopicQuery } from "../timeline";
import { api } from "../api";
import { studioUserId } from "./mobile/studio/studio";
import { extractFullContent, getFullContent, getArticleFa, setArticleFa } from "../translationCache";
import type { DuplicateHit } from "../duplicates";
import { EASE_OUT_EXPO, SPRING_TACTILE, progressToScaleX, detectTextDir } from "../motionChoreography";
import { UnifiedExplanationPanel } from "./UnifiedExplanationPanel";

type Props = {
  article: Article | null;
  onClose: () => void;
  toggleStar: (id: string) => void;
  toggleSave?: (id: string) => void;
  isSaved?: boolean;
  onTagsChange?: (id: string, tags: string[]) => void;
  related?: { article: Article; score: number }[];
  duplicates?: DuplicateHit[];
  onSelectRelated?: (id: string) => void;
  onOpenTimeline?: (topic: TopicQuery) => void;
  onOpenReadingMode?: () => void;
  onOpenNotes?: () => void;
};

export function ArticleView({
  article, onClose, toggleStar, toggleSave, isSaved,
  onTagsChange, related, duplicates, onSelectRelated, onOpenTimeline,
  onOpenReadingMode, onOpenNotes,
}: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);
  const [hl, setHl] = useState<{ x: number; y: number; quote: string } | null>(null);
  const [picker, setPicker] = useState<{ quote: string } | null>(null);
  const [quoteTick, setQuoteTick] = useState(0);
  const quotes = useMemo(() => article ? quotesForArticle(article.id) : [], [article?.id, quoteTick]);

  // On-demand full-article translation to Persian (title + body), toggleable.
  const [trans, setTrans] = useState<{ title: string; content: string } | null>(null);
  const [translating, setTranslating] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
  const [showOriginalHeadline, setShowOriginalHeadline] = useState(false);
  const [transFromCache, setTransFromCache] = useState(false);
  const [imgUnavailable, setImgUnavailable] = useState(false);
  const [imgVerified, setImgVerified] = useState(false);
  useEffect(() => {
    setTrans(null);
    setTranslating(false);
    setShowOriginal(false);
    setShowOriginalHeadline(false);
    setTransFromCache(false);
    setImgUnavailable(false);
    const local = Boolean(article?.image && (article.image.startsWith("/") || article.image.startsWith("data:")));
    setImgVerified(local);
  }, [article?.id, article?.image]);

  // Full-text extraction
  const [fullContent, setFullContent] = useState<string | null>(null);
  const [loadingFull, setLoadingFull] = useState(false);
  const [fullError, setFullError] = useState(false);
  const baseContent = fullContent ?? (article?.content || "");

  const loadFull = async () => {
    if (!article?.link || loadingFull) return;
    setLoadingFull(true);
    setFullError(false);
    const content = await extractFullContent(article.link);
    if (content && content.length > (article.content?.length || 0)) {
      setFullContent(content);
      setTrans(null);
    } else if (!article.content?.trim()) {
      setFullError(true);
    }
    setLoadingFull(false);
  };

  useEffect(() => {
    setFullContent(null); setLoadingFull(false); setFullError(false);
    if (!article?.link) return;
    const cached = getFullContent(article.link);
    if (cached && cached.length > (article.content?.length || 0)) {
      setFullContent(cached);
      return;
    }
    const short = (article.content?.trim().length || 0) < 600;
    if (short) {
      let cancelled = false;
      (async () => {
        setLoadingFull(true);
        const content = await extractFullContent(article.link!);
        if (cancelled) return;
        if (content && content.length > (article.content?.length || 0)) setFullContent(content);
        else if (!article.content?.trim()) setFullError(true);
        setLoadingFull(false);
      })();
      return () => { cancelled = true; };
    }
  }, [article?.id]);

  const translateArticle = async () => {
    if (!article || translating) return;
    if (trans) { setShowOriginal(v => !v); return; }
    const cached = getArticleFa(article.id);
    if (cached && cached.content) { setTrans(cached); setTransFromCache(true); setShowOriginal(false); return; }
    setTranslating(true);
    try {
      const paras = baseContent.split("\n\n");
      const texts = [article.title, ...paras];
      const out: string[] = [];
      for (let i = 0; i < texts.length; i += 20) {
        const chunk = texts.slice(i, i + 20);
        const r = await api.aiTranslateBatch({ texts: chunk, to: "fa" }, studioUserId());
        chunk.forEach((t, j) => out.push(r[j]?.trim() || t));
      }
      const value = { title: out[0] || article.title, content: out.slice(1).join("\n\n") };
      setArticleFa(article.id, value);
      setTrans(value);
      setTransFromCache(false);
      setShowOriginal(false);
    } catch (e) {
      console.log("article translation failed:", e);
    } finally {
      setTranslating(false);
    }
  };

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onScroll = () => {
      const max = el.scrollHeight - el.clientHeight;
      setProgress(max > 0 ? Math.min(100, (el.scrollTop / max) * 100) : 0);
    };
    onScroll();
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, [article?.id]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
    setHl(null); setPicker(null);
  }, [article?.id]);

  useEffect(() => {
    const onUp = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) { setHl(null); return; }
      const text = sel.toString().trim();
      if (text.length < 4) { setHl(null); return; }
      const root = contentRef.current;
      if (!root) return;
      const anchor = sel.anchorNode;
      const node = anchor?.nodeType === 1 ? (anchor as Node) : anchor?.parentNode;
      if (!node || !root.contains(node)) { setHl(null); return; }
      const r = sel.getRangeAt(0).getBoundingClientRect();
      const sr = scrollRef.current?.getBoundingClientRect();
      if (!sr) return;
      setHl({ x: r.left + r.width / 2 - sr.left, y: r.top - sr.top - 8, quote: text });
    };
    document.addEventListener("mouseup", onUp);
    document.addEventListener("touchend", onUp);
    return () => {
      document.removeEventListener("mouseup", onUp);
      document.removeEventListener("touchend", onUp);
    };
  }, [article?.id]);

  const quickHighlight = () => {
    if (!hl || !article) return;
    const last = getLastNoteId();
    const all = loadNotes();
    const target = (last && all.find(n => n.id === last)) || all[0];
    if (target) {
      appendHighlight(target.id, hl.quote, article.title, article.id);
      setLastNoteId(target.id);
      setHl(null); setQuoteTick(t => t + 1);
      window.getSelection()?.removeAllRanges();
      toast.success("نقل‌قول به یادداشت افزوده شد");
    } else {
      setPicker({ quote: hl.quote }); setHl(null);
    }
  };

  const pickHighlight = (noteId: string) => {
    if (!picker || !article) return;
    appendHighlight(noteId, picker.quote, article.title, article.id);
    setLastNoteId(noteId);
    setPicker(null); setQuoteTick(t => t + 1);
    window.getSelection()?.removeAllRanges();
    toast.success("نقل‌قول ذخیره شد");
  };

  const createAndAttach = () => {
    if (!picker || !article) return;
    const n = newNote(`نقل‌قول‌های «${article.title.slice(0, 40)}»`);
    appendHighlight(n.id, picker.quote, article.title, article.id);
    setLastNoteId(n.id);
    setPicker(null); setQuoteTick(t => t + 1);
    window.getSelection()?.removeAllRanges();
    toast.success("یادداشت تازه ایجاد و ذخیره شد");
  };

  const copyLink = () => {
    const url = article?.link || window.location.href;
    navigator.clipboard?.writeText(url).then(() => {
      toast.success("پیوند خبر در حافظه کپی شد");
    }).catch(() => {});
  };

  const shareArticle = () => {
    if (!article) return;
    const shareUrl = article.link || window.location.href;
    if (navigator.share) {
      navigator.share({ title: article.title, text: article.preview, url: shareUrl }).catch(() => {});
    } else {
      navigator.clipboard?.writeText(`${article.title}\n${shareUrl}`).then(() => {
        toast.success("عنوان و پیوند خبر برای اشتراک‌گذاری کپی شد");
      }).catch(() => {});
    }
  };

  if (!article) {
    return (
      <aside className="flex-1 min-w-0 bg-[var(--background-subtle)] border-r border-[var(--border-subtle)] flex flex-col items-center justify-center p-10 text-center select-none">
        <div className="size-14 rounded-2xl bg-[var(--card)] border border-[var(--border-subtle)] grid place-items-center text-[var(--foreground-subtle)] mb-4">
          <BookOpen className="size-6 stroke-[1.5]" />
        </div>
        <div className="text-base font-display font-semibold text-[var(--foreground)] mb-1">
          مقاله‌ای برای مطالعه انتخاب نشده است
        </div>
        <div className="text-xs text-[var(--foreground-subtle)] max-w-xs leading-relaxed">
          یکی از تیترهای فهرست سمت راست را انتخاب کنید یا با کلیدهای <kbd className="px-1.5 py-0.5 rounded bg-[var(--background-muted)] font-mono text-[10px]">J</kbd> و <kbd className="px-1.5 py-0.5 rounded bg-[var(--background-muted)] font-mono text-[10px]">K</kbd> بین خبرها حرکت کنید.
        </div>
      </aside>
    );
  }

  return (
    <aside className="w-full md:w-[460px] lg:w-[540px] xl:w-[620px] shrink-0 bg-[var(--background)] border-r border-[var(--border-subtle)] flex flex-col relative overflow-hidden">
      {/* GPU-Composited Reading Progress Hairline */}
      <div className="absolute top-0 left-0 right-0 h-[2px] bg-[var(--border-subtle)]/60 z-20 overflow-hidden">
        <div
          className="h-full w-full bg-[var(--brand-500)] origin-right transition-transform duration-150 ease-out"
          style={{ transform: `scaleX(${progressToScaleX(progress)})` }}
        />
      </div>

      {/* Editorial Reader Action Bar */}
      <div className="shrink-0 border-b border-[var(--border-subtle)] px-4 py-2.5 flex items-center gap-1 bg-[var(--background)]/92 backdrop-blur-md z-10">
        <motion.button
          type="button"
          whileTap={{ scale: 0.85 }}
          animate={article.starred ? { scale: [1, 1.22, 1] } : { scale: 1 }}
          transition={SPRING_TACTILE}
          onClick={() => toggleStar(article.id)}
          aria-label={article.starred ? "حذف نشان" : "نشان‌دار کردن"}
          title={article.starred ? "حذف نشان (s)" : "نشان‌دار کردن (s)"}
          className="p-2 hover:bg-[var(--background-muted)] rounded-[var(--radius-md)] transition-colors cursor-pointer"
        >
          <Star className={`w-4 h-4 ${article.starred ? 'fill-amber-400 text-amber-400' : 'text-[var(--foreground-muted)]'}`} />
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.85 }}
          transition={SPRING_TACTILE}
          onClick={() => toggleSave?.(article.id)}
          aria-label={isSaved ? "حذف از ذخیره‌شده‌ها" : "ذخیره برای مطالعه بعدی"}
          className="p-2 hover:bg-[var(--background-muted)] rounded-[var(--radius-md)] transition-colors cursor-pointer"
          title="ذخیره برای بعد (b)"
        >
          <Bookmark className={`w-4 h-4 ${isSaved ? 'fill-[var(--brand-500)] text-[var(--brand-500)]' : 'text-[var(--foreground-muted)]'}`} />
        </motion.button>

        <div className="w-px h-4 bg-[var(--border-subtle)] mx-1" />

        {onOpenReadingMode && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.9 }}
            onClick={onOpenReadingMode}
            aria-label="حالت مطالعه متمرکز"
            title="حالت مطالعه متمرکز تمام‌صفحه (f)"
            className="p-2 hover:bg-[var(--background-muted)] text-[var(--foreground-muted)] hover:text-[var(--foreground)] rounded-[var(--radius-md)] transition-colors cursor-pointer"
          >
            <Maximize2 className="w-4 h-4" />
          </motion.button>
        )}

        <motion.button
          type="button"
          whileTap={{ scale: 0.9 }}
          onClick={translateArticle}
          disabled={translating}
          aria-label="ترجمه کامل متن به فارسی"
          className={`p-2 rounded-[var(--radius-md)] disabled:opacity-50 transition-colors cursor-pointer ${
            trans && !showOriginal
              ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
              : 'text-[var(--foreground-muted)] hover:text-[var(--foreground)] hover:bg-[var(--background-muted)]'
          }`}
          title={trans ? (showOriginal ? 'نمایش ترجمهٔ فارسی' : 'نمایش متن اصلی') : 'ترجمهٔ کامل خبر به فارسی'}
        >
          {translating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Languages className="w-4 h-4" />}
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.9 }}
          onClick={copyLink}
          aria-label="کپی پیوند خبر"
          className="p-2 hover:bg-[var(--background-muted)] text-[var(--foreground-muted)] hover:text-[var(--foreground)] rounded-[var(--radius-md)] transition-colors cursor-pointer"
          title="کپی پیوند"
        >
          <Link2 className="w-4 h-4" />
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.9 }}
          onClick={shareArticle}
          aria-label="اشتراک‌گذاری خبر"
          className="p-2 hover:bg-[var(--background-muted)] text-[var(--foreground-muted)] hover:text-[var(--foreground)] rounded-[var(--radius-md)] transition-colors cursor-pointer"
          title="اشتراک‌گذاری"
        >
          <Share2 className="w-4 h-4" />
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.9 }}
          onClick={() => window.print()}
          aria-label="چاپ مقاله"
          className="p-2 hover:bg-[var(--background-muted)] text-[var(--foreground-muted)] hover:text-[var(--foreground)] rounded-[var(--radius-md)] transition-colors cursor-pointer"
          title="چاپ"
        >
          <Printer className="w-4 h-4" />
        </motion.button>

        {article.link && (
          <a
            href={article.link}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="مشاهده در منبع اصلی"
            className="p-2 hover:bg-[var(--background-muted)] text-[var(--foreground-muted)] hover:text-[var(--foreground)] rounded-[var(--radius-md)] transition-colors"
            title="مشاهده در منبع اصلی (v)"
          >
            <ExternalLink className="w-4 h-4" />
          </a>
        )}

        <div className="flex-1" />

        <motion.button
          type="button"
          whileTap={{ scale: 0.9 }}
          onClick={onClose}
          aria-label="بستن پنل مطالعه"
          title="بستن (Esc)"
          className="p-2 hover:bg-[var(--background-muted)] text-[var(--foreground-muted)] hover:text-[var(--foreground)] rounded-[var(--radius-md)] transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </motion.button>
      </div>

      {/* Scrollable Editorial Article Canvas */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto relative">
        <AnimatePresence>
          {hl && (
            <motion.button
              type="button"
              initial={{ opacity: 0, scale: 0.9, y: 4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.92 }}
              transition={{ duration: 0.14, ease: EASE_OUT_EXPO }}
              onClick={quickHighlight}
              style={{ left: Math.max(60, Math.min(hl.x, 420)), top: Math.max(8, hl.y) }}
              className="absolute z-30 -translate-x-1/2 -translate-y-full bg-[var(--primary)] text-[var(--primary-foreground)] text-xs px-3 py-1.5 rounded-[var(--radius-md)] shadow-[var(--shadow-lg)] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Highlighter className="w-3.5 h-3.5" /> ذخیره در یادداشت
            </motion.button>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {picker && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-30 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4"
              onClick={() => setPicker(null)}
            >
              <motion.div
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.96, opacity: 0 }}
                transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
                onClick={(e) => e.stopPropagation()}
                className="w-80 max-h-[70%] bg-[var(--popover)] text-[var(--popover-foreground)] rounded-[var(--radius-lg)] shadow-[var(--shadow-xl)] flex flex-col overflow-hidden border border-[var(--border)]"
              >
                <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] text-xs font-semibold">افزودن نقل‌قول به یادداشت</div>
                <div className="px-4 py-2.5 text-[11.5px] text-[var(--foreground-muted)] border-b border-[var(--border-subtle)] line-clamp-3 italic">
                  «{picker.quote}»
                </div>
                <div className="flex-1 overflow-y-auto">
                  {loadNotes().sort((a: Note, b: Note) => b.updatedAt - a.updatedAt).map((n: Note) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => pickHighlight(n.id)}
                      className="w-full text-right px-4 py-2 hover:bg-[var(--background-muted)] border-b border-[var(--border-subtle)] text-xs truncate cursor-pointer"
                    >
                      {n.title || "بدون عنوان"}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={createAndAttach}
                  className="px-4 py-2.5 bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--primary-foreground)] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> ایجاد یادداشت جدید
                </button>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence mode="wait" initial={false}>
          <motion.article
            key={article.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
            className="max-w-[65ch] mx-auto w-full px-6 sm:px-8 pt-7 pb-24"
          >
            {/* Kicker: Source + Author */}
            <div className="flex items-center gap-2 text-xs text-[var(--foreground-subtle)] mb-3 flex-wrap">
              <span className="text-sm" aria-hidden="true">{article.sourceIcon}</span>
              {onOpenTimeline ? (
                <button
                  type="button"
                  onClick={() => onOpenTimeline({ kind: "source", source: article.source })}
                  className="font-semibold text-[var(--foreground-muted)] hover:text-[var(--brand-600)] inline-flex items-center gap-1 transition-colors cursor-pointer"
                  title="مشاهده خط زمانی این منبع"
                >
                  <span>{article.source}</span>
                  <Clock className="w-3 h-3 opacity-70" />
                </button>
              ) : (
                <span className="font-semibold text-[var(--foreground-muted)]">{article.source}</span>
              )}
              {article.author && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{article.author}</span>
                </>
              )}
            </div>

            {/* Editorial Headline */}
            {(() => {
              const activeTitle = trans
                ? (showOriginal ? (article.titleOriginal || article.title) : trans.title)
                : (showOriginalHeadline && article.titleOriginal ? article.titleOriginal : article.title);
              const titleDir = detectTextDir(activeTitle);
              return (
                <div className="mb-3.5">
                  <h1
                    dir={titleDir}
                    className={`text-[23px] sm:text-[26px] font-display font-bold text-[var(--foreground)] leading-[1.38] ${
                      titleDir === 'ltr' ? 'text-left' : 'text-right'
                    }`}
                  >
                    {activeTitle}
                  </h1>
                  {!trans && article.titleTranslated && article.titleOriginal && (
                    <button
                      type="button"
                      onClick={() => setShowOriginalHeadline(v => !v)}
                      className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-[var(--foreground-subtle)] hover:text-[var(--brand-600)] transition-colors cursor-pointer"
                    >
                      <Languages className="w-3 h-3" />
                      <span>{showOriginalHeadline ? "بازگشت به تیتر فارسی" : "مشاهده تیتر اصلی"}</span>
                    </button>
                  )}
                </div>
              );
            })()}

            {/* Clean Unboxed Metadata Strip */}
            <div className="flex items-center gap-2 text-xs text-[var(--foreground-subtle)] mb-5 flex-wrap tabular-nums">
              {article.date && <span>{article.date}</span>}
              {article.readTime && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{article.readTime} مطالعه</span>
                </>
              )}
              <SentimentBadge article={article} size="sm" />
              {duplicates && duplicates.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[var(--foreground-muted)]">
                    پوشش در {(duplicates.length + 1).toLocaleString("fa-IR")} رسانه
                  </span>
                </>
              )}
              {article.link && (
                <>
                  <span aria-hidden="true">·</span>
                  <a
                    href={article.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[var(--brand-600)] dark:text-[var(--brand-400)] hover:underline font-medium"
                  >
                    <span>منبع اصلی</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </>
              )}
            </div>

            {/* Tag Editor */}
            <div className="mb-6 pb-4 border-b border-[var(--border-subtle)]">
              <TagEditor
                tags={article.tags || []}
                onChange={(t) => onTagsChange?.(article.id, t)}
              />
            </div>

            {/* Lead Photograph — stays zero-height until verified for external RSS URLs so dead/slow feeds never show blank boxes */}
            {article.image && !imgUnavailable && (
              <figure
                className={
                  imgVerified
                    ? "mb-7 rounded-[var(--radius-lg)] overflow-hidden border border-[var(--border-subtle)] bg-[var(--background-muted)]"
                    : "h-0 overflow-hidden opacity-0 pointer-events-none"
                }
              >
                <ImageWithFallback
                  src={article.image}
                  alt={article.title}
                  collapseOnError
                  onImageVerified={() => setImgVerified(true)}
                  onImageUnavailable={() => setImgUnavailable(true)}
                  className="w-full max-h-72 object-cover"
                />
              </figure>
            )}

            {/* AI Unified Explanation & Deep Synthesis */}
            <UnifiedExplanationPanel
              article={article}
              contentText={baseContent}
              related={related}
              variant="desktop"
            />

            {/* Translation Banner */}
            {trans && (
              <div className="mb-4 py-2 px-3 rounded-[var(--radius-md)] bg-[var(--background-subtle)] border border-[var(--border-subtle)] text-xs text-[var(--foreground-muted)] flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5">
                  <Languages className="w-3.5 h-3.5 text-[var(--brand-500)]" />
                  <span>{showOriginal ? 'در حال نمایش متن زبان اصلی' : 'ترجمه‌شده به فارسی با هوش مصنوعی'}</span>
                  {!showOriginal && transFromCache && (
                    <span className="text-[11px] text-[var(--foreground-subtle)]">· از حافظه</span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => setShowOriginal(v => !v)}
                  className="text-[var(--brand-600)] dark:text-[var(--brand-400)] font-medium hover:underline cursor-pointer whitespace-nowrap"
                >
                  {showOriginal ? 'نمایش ترجمه' : 'نمایش متن اصلی'}
                </button>
              </div>
            )}

            {/* Body Prose */}
            <div ref={contentRef} className="text-[15.5px] text-[var(--foreground)] leading-[1.9] space-y-4">
              {((trans && !showOriginal ? trans.content : baseContent).split('\n\n')).filter(Boolean).map((p, i) => {
                const pDir = detectTextDir(p);
                return (
                  <p key={i} dir={pDir} className={`text-pretty ${pDir === 'ltr' ? 'text-left' : 'text-right'}`}>
                    {p}
                  </p>
                );
              })}

              {loadingFull && (
                <div className="flex items-center gap-2 text-xs text-[var(--foreground-subtle)] pt-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--brand-500)]" />
                  <span>در حال واکشی متن کامل مقاله…</span>
                </div>
              )}
              {!loadingFull && fullError && article.link && (
                <div className="pt-2 text-xs text-[var(--foreground-subtle)]">
                  امکان استخراج خودکار متن کامل نبود ·{" "}
                  <a href={article.link} target="_blank" rel="noopener noreferrer" className="text-[var(--brand-600)] dark:text-[var(--brand-400)] hover:underline">
                    مطالعه در وبگاه منبع
                  </a>
                </div>
              )}
              {!loadingFull && !fullContent && !fullError && article.link && (baseContent.trim().length >= 600) && (
                <button
                  type="button"
                  onClick={loadFull}
                  className="pt-2 text-xs font-medium text-[var(--brand-600)] dark:text-[var(--brand-400)] hover:underline cursor-pointer"
                >
                  واکشی متن کامل از منبع اصلی
                </button>
              )}
            </div>

            {/* Saved Editorial Pull-Quotes (hairline top/bottom dividers, zero thick side accent bars) */}
            {quotes.length > 0 && (
              <div className="mt-8 pt-6 border-t border-[var(--border-subtle)]">
                <div className="text-xs font-semibold text-[var(--foreground-muted)] mb-3 flex items-center gap-1.5">
                  <Quote className="w-3.5 h-3.5 text-[var(--brand-500)]" />
                  <span>گزیده‌های ذخیره‌شده در یادداشت‌ها</span>
                </div>
                <div className="space-y-3">
                  {quotes.map(({ note, quotes: qs }) => (
                    <div key={note.id} className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--background-subtle)] p-4">
                      <div className="text-[11px] text-[var(--foreground-subtle)] mb-2">یادداشت: {note.title || "بدون عنوان"}</div>
                      <div className="divide-y divide-[var(--border-subtle)]">
                        {qs.map((q, i) => (
                          <blockquote key={i} className="py-2 first:pt-0 last:pb-0 text-sm font-display italic text-[var(--foreground)] leading-relaxed">
                            «{q}»
                          </blockquote>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Related Articles */}
            {related && related.length > 0 && (
              <div className="mt-8 pt-6 border-t border-[var(--border-subtle)]">
                <div className="text-xs font-semibold text-[var(--foreground-muted)] mb-3">
                  مقالات مرتبط در جریان خبر
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {related.slice(0, 6).map(r => (
                    <motion.button
                      key={r.article.id}
                      type="button"
                      whileHover={{ y: -1.5 }}
                      whileTap={{ scale: 0.985 }}
                      onClick={() => onSelectRelated?.(r.article.id)}
                      className="text-right p-3 rounded-[var(--radius-md)] bg-[var(--background-subtle)] hover:bg-[var(--background-muted)] border border-[var(--border-subtle)] transition-colors cursor-pointer"
                    >
                      <div className="text-[11px] text-[var(--foreground-subtle)] mb-1 tabular-nums">
                        {r.article.source} · {(Math.round(r.score * 100)).toLocaleString("fa-IR")}٪ قرابت معنایی
                      </div>
                      <div className="text-xs font-medium text-[var(--foreground)] line-clamp-2 leading-relaxed">
                        {r.article.title}
                      </div>
                    </motion.button>
                  ))}
                </div>
              </div>
            )}

            {/* Real Reader Workflow Actions */}
            <div className="mt-8 pt-6 border-t border-[var(--border-subtle)] flex items-center flex-wrap gap-2.5">
              {onOpenReadingMode && (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={onOpenReadingMode}
                  className="flex items-center gap-2 px-4 py-2 bg-[var(--primary)] text-[var(--primary-foreground)] hover:bg-[var(--primary-hover)] rounded-[var(--radius-md)] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Maximize2 className="w-3.5 h-3.5" /> مطالعه در نمای متمرکز
                </motion.button>
              )}
              {onOpenNotes && (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={onOpenNotes}
                  className="flex items-center gap-2 px-4 py-2 bg-[var(--background-subtle)] hover:bg-[var(--background-muted)] border border-[var(--border-subtle)] text-[var(--foreground)] rounded-[var(--radius-md)] text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                >
                  <NotebookPen className="w-3.5 h-3.5" /> یادداشت‌برداری درباره این خبر
                </motion.button>
              )}
            </div>
          </motion.article>
        </AnimatePresence>
      </div>
    </aside>
  );
}
