import { useEffect, useMemo, useRef, useState } from "react";
import {
  X, Type, Minus, Plus, Sun, Moon, Coffee, AlignLeft, AlignJustify,
  Volume2, VolumeX, Star, Bookmark, ExternalLink, Sparkles, Highlighter,
  Quote as QuoteIcon, Trash2, Map as MapIcon, Target,
} from "lucide-react";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import type { Article } from "../data";
import {
  summarize, extractQuotes, readability, personalReadTime, recordReadSpeed,
  getHighlights, addHighlight, removeHighlight, updateHighlight,
  savePosition, getPosition, todayProgress,
  type Highlight, type SummaryLevel, type StructuredSummary,
} from "../readingStudio";
import { ImageWithFallback } from "./figma/ImageWithFallback";
import { EASE_OUT_EXPO, SPRING_PANEL, SPRING_PILL } from "../motionChoreography";

type Theme = "light" | "dark" | "sepia";
type Width = "narrow" | "medium" | "wide";
type Align = "right" | "justify";

type Props = {
  article: Article;
  onClose: () => void;
  onToggleStar?: (id: string) => void;
  onToggleSave?: (id: string) => void;
  isSaved?: boolean;
  onPrev?: () => void;
  onNext?: () => void;
};

const FONTS = [
  { id: "vazir", label: "وزیرمتن", css: "'Vazirmatn', 'Hanken Grotesk', Tahoma, sans-serif" },
  { id: "estedad", label: "استعداد (سرمقاله)", css: "'Estedad', 'Newsreader', Georgia, serif" },
  { id: "serif", label: "کلاسیک چاپی", css: "'Newsreader', Georgia, 'Times New Roman', serif" },
];

const WIDTH_PX: Record<Width, string> = { narrow: "560px", medium: "680px", wide: "840px" };

const HIGHLIGHT_SWATCH: Record<Highlight["color"], string> = {
  yellow: "#eab308",
  green: "#10b981",
  blue: "#0ea5e9",
  rose: "#f43f5e",
};

export function ReadingMode({ article, onClose, onToggleStar, onToggleSave, isSaved, onPrev, onNext }: Props) {
  const stored = (k: string, fb: string) => { try { return localStorage.getItem(k) || fb; } catch { return fb; } };
  const storedNum = (k: string, fb: number) => { try { return Number(localStorage.getItem(k)) || fb; } catch { return fb; } };

  const [theme, setTheme] = useState<Theme>(stored("rm.theme", "light") as Theme);
  const [fontSize, setFontSize] = useState<number>(storedNum("rm.fs", 19));
  const [lineHeight, setLineHeight] = useState<number>(storedNum("rm.lh", 1.95));
  const [width, setWidth] = useState<Width>(stored("rm.w", "medium") as Width);
  const [align, setAlign] = useState<Align>(stored("rm.al", "justify") as Align);
  const [font, setFont] = useState(stored("rm.font", "vazir"));
  const [progress, setProgress] = useState(0);
  const [speaking, setSpeaking] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const articleBodyRef = useRef<HTMLDivElement>(null);
  const startTimeRef = useRef<number>(Date.now());
  const resumedRef = useRef<boolean>(false);

  const [panel, setPanel] = useState<null | "summary" | "highlights" | "quotes" | "minimap">(null);
  const [summaryLevel, setSummaryLevel] = useState<SummaryLevel>("short");
  const [highlights, setHighlights] = useState<Highlight[]>(() => getHighlights(article.id));
  const [selection, setSelection] = useState<{ text: string; rect: DOMRect } | null>(null);
  const [editingNote, setEditingNote] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");

  useEffect(() => {
    setHighlights(getHighlights(article.id));
    resumedRef.current = false;
    startTimeRef.current = Date.now();
  }, [article.id]);

  useEffect(() => { try { localStorage.setItem("rm.theme", theme); } catch {} }, [theme]);
  useEffect(() => { try { localStorage.setItem("rm.fs", String(fontSize)); } catch {} }, [fontSize]);
  useEffect(() => { try { localStorage.setItem("rm.lh", String(lineHeight)); } catch {} }, [lineHeight]);
  useEffect(() => { try { localStorage.setItem("rm.w", width); } catch {} }, [width]);
  useEffect(() => { try { localStorage.setItem("rm.al", align); } catch {} }, [align]);
  useEffect(() => { try { localStorage.setItem("rm.font", font); } catch {} }, [font]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onScroll = () => {
      const max = el.scrollHeight - el.clientHeight;
      const pct = max > 0 ? Math.min(1, Math.max(0, el.scrollTop / max)) : 0;
      setProgress(pct);
      savePosition(article.id, pct);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => el.removeEventListener("scroll", onScroll);
  }, [article?.id]);

  useEffect(() => {
    if (resumedRef.current) return;
    const t = setTimeout(() => {
      const el = containerRef.current;
      if (!el) return;
      const saved = getPosition(article.id);
      if (saved && saved > 0.1) {
        const max = el.scrollHeight - el.clientHeight;
        el.scrollTo({ top: saved * max, behavior: "smooth" });
      }
      resumedRef.current = true;
    }, 200);
    return () => clearTimeout(t);
  }, [article.id]);

  useEffect(() => {
    return () => {
      const seconds = (Date.now() - startTimeRef.current) / 1000;
      const words = (article.content || article.preview || "").trim().split(/\s+/).filter(Boolean).length;
      if (progress > 0.7) recordReadSpeed(Math.round(words * progress), seconds);
    };
  }, [article.id, progress, article.content, article.preview]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "j" || e.key === "ArrowDown") containerRef.current?.scrollBy({ top: 300, behavior: "smooth" });
      else if (e.key === "k" || e.key === "ArrowUp") containerRef.current?.scrollBy({ top: -300, behavior: "smooth" });
      else if (e.key === "ArrowLeft") onNext?.();
      else if (e.key === "ArrowRight") onPrev?.();
      else if (e.key.toLowerCase() === "s") setPanel(p => p === "summary" ? null : "summary");
      else if (e.key.toLowerCase() === "h") setPanel(p => p === "highlights" ? null : "highlights");
      else if (e.key.toLowerCase() === "q") setPanel(p => p === "quotes" ? null : "quotes");
      else if (e.key.toLowerCase() === "m") setPanel(p => p === "minimap" ? null : "minimap");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, onNext, onPrev]);

  useEffect(() => () => { try { window.speechSynthesis?.cancel(); } catch {} }, []);

  const speak = () => {
    try {
      if (speaking) { window.speechSynthesis.cancel(); setSpeaking(false); return; }
      const text = `${article.title}. ${article.content || article.preview || ""}`;
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "fa-IR";
      u.rate = 1.0;
      u.onend = () => setSpeaking(false);
      u.onerror = () => setSpeaking(false);
      window.speechSynthesis.speak(u);
      setSpeaking(true);
    } catch {}
  };

  const themeClasses = useMemo(() => {
    if (theme === "sepia") return "bg-[#F5EFE2] text-[#2F2515]";
    if (theme === "dark") return "bg-[#0F1112] text-[#F1F3F4]";
    return "bg-[#F9F8F6] text-[#111315]";
  }, [theme]);

  const fontFamily = FONTS.find(f => f.id === font)?.css || FONTS[0].css;
  const wordCount = (article.content || "").trim().split(/\s+/).filter(Boolean).length;
  const remainingMin = Math.max(1, Math.round((1 - progress) * personalReadTime(wordCount)));

  const paragraphs = (article.content || article.preview || "").split(/\n{2,}|\n/).filter(Boolean);

  const fullText = useMemo(() => (article.content || article.preview || ""), [article.content, article.preview]);
  const summary = useMemo(() => summarize(fullText, summaryLevel), [fullText, summaryLevel]);
  const quotes = useMemo(() => extractQuotes(fullText), [fullText]);
  const stats = useMemo(() => readability(fullText), [fullText]);
  const goal = todayProgress([]);

  const onTextMouseUp = () => {
    const sel = window.getSelection();
    const text = sel?.toString().trim();
    if (!text || text.length < 4) { setSelection(null); return; }
    const range = sel!.getRangeAt(0);
    setSelection({ text, rect: range.getBoundingClientRect() });
  };

  const applyHighlight = (color: Highlight["color"]) => {
    if (!selection) return;
    const h = addHighlight({ articleId: article.id, text: selection.text, color });
    setHighlights(prev => [...prev, h]);
    setSelection(null);
    window.getSelection()?.removeAllRanges();
  };

  const renderHighlightedParagraph = (p: string, idx: number) => {
    if (highlights.length === 0) return <p key={idx}>{p}</p>;
    const ranges: { start: number; end: number; color: Highlight["color"] }[] = [];
    for (const h of highlights) {
      let from = 0;
      while (true) {
        const i = p.indexOf(h.text, from);
        if (i < 0) break;
        ranges.push({ start: i, end: i + h.text.length, color: h.color });
        from = i + h.text.length;
      }
    }
    if (ranges.length === 0) return <p key={idx}>{p}</p>;
    ranges.sort((a, b) => a.start - b.start);
    const parts: any[] = [];
    let cursor = 0;
    const colorClass: Record<Highlight["color"], string> = {
      yellow: "bg-yellow-200/70 dark:bg-yellow-500/30",
      green: "bg-emerald-200/70 dark:bg-emerald-500/30",
      blue: "bg-sky-200/70 dark:bg-sky-500/30",
      rose: "bg-rose-200/70 dark:bg-rose-500/30",
    };
    for (const r of ranges) {
      if (r.start < cursor) continue;
      if (r.start > cursor) parts.push(p.slice(cursor, r.start));
      parts.push(
        <mark key={`${idx}-${r.start}`} className={`${colorClass[r.color]} rounded-sm px-0.5`}>
          {p.slice(r.start, r.end)}
        </mark>
      );
      cursor = r.end;
    }
    if (cursor < p.length) parts.push(p.slice(cursor));
    return <p key={idx}>{parts}</p>;
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
      className={`fixed inset-0 z-50 transition-colors duration-200 ${themeClasses}`}
      dir="rtl"
    >
      {/* Compositor-only scaleX reading progress line */}
      <div className="absolute top-0 left-0 right-0 h-[2px] bg-current/10 z-20 overflow-hidden">
        <div
          className="h-full w-full bg-[var(--brand-500)] origin-right transition-transform duration-100 ease-out"
          style={{ transform: `scaleX(${progress})` }}
        />
      </div>

      <div ref={containerRef} className="h-full overflow-y-auto">
        <motion.article
          key={article.id}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
          className="mx-auto px-6 pt-20 pb-36"
          style={{ maxWidth: WIDTH_PX[width], fontFamily, fontSize: `${fontSize}px`, lineHeight }}
        >
          <div className="text-xs opacity-65 mb-4 flex items-center gap-2 flex-wrap">
            <span className="font-semibold opacity-90">{article.source}</span>
            {article.author && <><span>·</span><span>{article.author}</span></>}
            {article.date && <><span>·</span><span className="tabular-nums">{article.date}</span></>}
            <span>·</span>
            <span className="tabular-nums">{article.readTime || `${Math.max(1, Math.ceil(wordCount / 200))} دقیقه مطالعه`}</span>
          </div>

          <h1
            style={{ fontSize: `${Math.round(fontSize * 1.85)}px`, lineHeight: 1.32 }}
            className="mb-6 font-bold tracking-tight font-[Estedad,Newsreader,Vazirmatn,serif]"
          >
            {article.title}
          </h1>

          {article.preview && (
            <p
              className="opacity-75 mb-8 pb-6 border-b border-current/10 leading-relaxed"
              style={{ fontSize: `${Math.round(fontSize * 1.04)}px` }}
            >
              {article.preview}
            </p>
          )}

          {article.image && (
            <div className="mb-9 rounded-2xl overflow-hidden border border-current/10">
              <ImageWithFallback
                src={article.image}
                alt={article.title}
                className="w-full max-h-[420px] object-cover"
              />
            </div>
          )}

          <div
            ref={articleBodyRef}
            onMouseUp={onTextMouseUp}
            onTouchEnd={onTextMouseUp}
            className="space-y-6"
            style={{ textAlign: align }}
          >
            {paragraphs.map((p, i) => renderHighlightedParagraph(p, i))}
          </div>

          <div className="mt-14 pt-6 border-t border-current/12 flex items-center justify-between text-xs opacity-65">
            <span className="tabular-nums">{remainingMin.toLocaleString("fa-IR")} دقیقه تا پایان مقاله</span>
            {article.link && (
              <a
                href={article.link}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 hover:opacity-100 underline underline-offset-4"
              >
                مشاهده در وب‌سایت اصلی <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
        </motion.article>
      </div>

      {/* Paper / Sepia / Dark surface switcher */}
      <LayoutGroup id="rm-theme-switcher">
        <div className="absolute top-3.5 right-4 flex items-center gap-0.5 bg-black/6 dark:bg-white/8 backdrop-blur-md rounded-full p-1 border border-current/10 z-20">
          {([
            { id: "light" as Theme, icon: Sun, title: "کاغذ روشن" },
            { id: "sepia" as Theme, icon: Coffee, title: "کاغذ گرم (سپیا)" },
            { id: "dark" as Theme, icon: Moon, title: "تاریک شبانه" },
          ]).map(t => {
            const Icon = t.icon;
            const active = theme === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTheme(t.id)}
                className={`relative p-2 rounded-full cursor-pointer transition-opacity ${active ? "opacity-100" : "opacity-60 hover:opacity-90"}`}
                title={t.title}
              >
                {active && (
                  <motion.span
                    layoutId="rm-theme-pill"
                    transition={SPRING_PILL}
                    className="absolute inset-0 rounded-full bg-current/12"
                  />
                )}
                <Icon className="relative z-10 w-3.5 h-3.5" />
              </button>
            );
          })}
        </div>
      </LayoutGroup>

      {/* Top-left tools & close */}
      <div className="absolute top-3.5 left-4 flex items-center gap-1.5 z-20">
        <button
          type="button"
          onClick={() => setPanel(panel === "summary" ? null : "summary")}
          className={`p-2 rounded-full transition-colors cursor-pointer ${
            panel === "summary" ? "bg-[var(--brand-600)] text-white" : "bg-black/6 dark:bg-white/10 hover:bg-black/12"
          }`}
          title="خلاصه (s)"
        >
          <Sparkles className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => setPanel(panel === "highlights" ? null : "highlights")}
          className={`relative p-2 rounded-full transition-colors cursor-pointer ${
            panel === "highlights" ? "bg-amber-500 text-white" : "bg-black/6 dark:bg-white/10 hover:bg-black/12"
          }`}
          title="هایلایت‌ها (h)"
        >
          <Highlighter className="w-4 h-4" />
          {highlights.length > 0 && (
            <span className="absolute -top-1 -left-1 bg-amber-500 text-white text-[9px] tabular-nums rounded-full min-w-[16px] h-4 px-1 grid place-items-center">
              {highlights.length.toLocaleString("fa-IR")}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setPanel(panel === "quotes" ? null : "quotes")}
          className={`p-2 rounded-full transition-colors cursor-pointer ${
            panel === "quotes" ? "bg-[var(--foreground)] text-[var(--background)]" : "bg-black/6 dark:bg-white/10 hover:bg-black/12"
          }`}
          title="نقل‌قول‌ها (q)"
        >
          <QuoteIcon className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => setPanel(panel === "minimap" ? null : "minimap")}
          className={`p-2 rounded-full transition-colors cursor-pointer ${
            panel === "minimap" ? "bg-[var(--brand-600)] text-white" : "bg-black/6 dark:bg-white/10 hover:bg-black/12"
          }`}
          title="نقشهٔ کوچک (m)"
        >
          <MapIcon className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onClose}
          className="p-2 rounded-full bg-black/8 dark:bg-white/12 hover:bg-black/15 cursor-pointer"
          title="بستن (Esc)"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Text selection highlight popover */}
      <AnimatePresence>
        {selection && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 4 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9 }}
            transition={SPRING_PILL}
            className="fixed z-50 flex items-center gap-1.5 bg-[#111315] text-white rounded-full shadow-2xl px-2 py-1.5 border border-white/15"
            style={{
              top: Math.max(8, selection.rect.top - 46),
              left: Math.max(8, selection.rect.left + selection.rect.width / 2 - 76),
            }}
          >
            {(["yellow", "green", "blue", "rose"] as Highlight["color"][]).map(c => (
              <button
                key={c}
                type="button"
                onClick={() => applyHighlight(c)}
                className="w-6 h-6 rounded-full border-2 border-white/30 hover:scale-110 transition-transform cursor-pointer"
                style={{ background: HIGHLIGHT_SWATCH[c] }}
                title={`هایلایت ${c}`}
              />
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Side Inspector Sheet */}
      <AnimatePresence>
        {panel && (
          <motion.aside
            key={panel}
            initial={{ opacity: 0, x: 18 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 14 }}
            transition={SPRING_PANEL}
            className="absolute top-16 right-4 bottom-20 w-80 max-w-[90vw] bg-[var(--popover)] text-[var(--popover-foreground)] rounded-2xl shadow-[var(--shadow-xl)] border border-[var(--border)] z-30 flex flex-col overflow-hidden"
            dir="rtl"
          >
            <div className="flex items-center gap-2 px-4 py-2.5 border-b border-[var(--border-subtle)]">
              <div className="text-xs font-semibold flex-1">
                {panel === "summary" && "خلاصهٔ ساختاری"}
                {panel === "highlights" && `هایلایت‌ها (${highlights.length.toLocaleString("fa-IR")})`}
                {panel === "quotes" && `نقل‌قول‌ها (${quotes.length.toLocaleString("fa-IR")})`}
                {panel === "minimap" && "نقشهٔ مقاله"}
              </div>
              <button
                type="button"
                onClick={() => setPanel(null)}
                className="p-1 hover:bg-[var(--accent)] rounded-lg cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {panel === "summary" && (
              <div className="flex-1 overflow-y-auto p-4 text-sm leading-relaxed">
                <LayoutGroup id="rm-summary-tabs">
                  <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--background-muted)] mb-3.5">
                    {(["tldr", "short", "structured"] as SummaryLevel[]).map(l => {
                      const active = summaryLevel === l;
                      return (
                        <button
                          key={l}
                          type="button"
                          onClick={() => setSummaryLevel(l)}
                          className={`relative text-[11px] px-2.5 py-1 rounded-lg cursor-pointer ${
                            active ? "text-[var(--foreground)] font-semibold" : "text-[var(--foreground-muted)]"
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="reading-mode-summary-pill"
                              transition={SPRING_PILL}
                              className="absolute inset-0 rounded-lg bg-[var(--card)] shadow-[var(--shadow-xs)] border border-[var(--border-subtle)]"
                            />
                          )}
                          <span className="relative z-10">
                            {l === "tldr" ? "چکیده" : l === "short" ? "پاراگراف" : "ساختاریافته"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </LayoutGroup>

                {summaryLevel === "structured" ? (
                  <div className="space-y-3">
                    {Object.entries(summary as StructuredSummary).map(([k, v]) => v && (
                      <div key={k} className="pb-2 border-b border-[var(--border-subtle)] last:border-b-0">
                        <div className="text-[10px] font-semibold text-[var(--foreground-subtle)] mb-0.5">
                          {k === "what" ? "موضوع" : k === "who" ? "کنشگران" : k === "where" ? "مکان" : k === "when" ? "زمان" : "علت و اهمیت"}
                        </div>
                        <div className="text-xs leading-relaxed">{v}</div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs leading-relaxed">{summary as string}</p>
                )}

                <div className="mt-4 pt-3 border-t border-[var(--border-subtle)] flex items-center gap-2 text-[11px] text-[var(--foreground-subtle)] tabular-nums">
                  <span>{stats.words.toLocaleString("fa-IR")} واژه</span>
                  <span>·</span>
                  <span>{stats.sentences.toLocaleString("fa-IR")} جمله</span>
                  <span>·</span>
                  <span className="font-medium text-[var(--foreground)]">سطح {stats.level}</span>
                </div>
              </div>
            )}

            {panel === "highlights" && (
              <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
                {highlights.length === 0 && (
                  <div className="text-xs text-[var(--foreground-subtle)] text-center py-10">
                    بخشی از متن را انتخاب کنید تا هایلایت شود.
                  </div>
                )}
                {highlights.map(h => (
                  <div
                    key={h.id}
                    className="rounded-xl p-3 border border-[var(--border-subtle)] bg-[var(--background-subtle)]"
                  >
                    <div className="flex items-start gap-2">
                      <span
                        className="mt-1.5 w-2 h-2 rounded-full shrink-0"
                        style={{ background: HIGHLIGHT_SWATCH[h.color] }}
                      />
                      <div className="text-xs leading-relaxed flex-1">{h.text}</div>
                    </div>
                    {editingNote === h.id ? (
                      <div className="mt-2">
                        <textarea
                          value={noteDraft}
                          onChange={e => setNoteDraft(e.target.value)}
                          rows={2}
                          className="w-full text-[11px] bg-[var(--card)] border border-[var(--border)] rounded-lg p-1.5 outline-none"
                        />
                        <div className="flex gap-1.5 mt-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              updateHighlight(h.id, { note: noteDraft });
                              setHighlights(getHighlights(article.id));
                              setEditingNote(null);
                            }}
                            className="text-[10px] px-2.5 py-1 bg-[var(--brand-600)] text-white rounded-md cursor-pointer"
                          >
                            ذخیره
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingNote(null)}
                            className="text-[10px] px-2.5 py-1 bg-[var(--background-muted)] rounded-md cursor-pointer"
                          >
                            انصراف
                          </button>
                        </div>
                      </div>
                    ) : h.note ? (
                      <div
                        className="mt-1.5 text-[11px] text-[var(--foreground-muted)] cursor-pointer"
                        onClick={() => { setEditingNote(h.id); setNoteDraft(h.note || ""); }}
                      >
                        {h.note}
                      </div>
                    ) : null}
                    <div className="mt-2 pt-1.5 border-t border-[var(--border-subtle)] flex items-center justify-between text-[10px] text-[var(--foreground-subtle)]">
                      <button
                        type="button"
                        onClick={() => { setEditingNote(h.id); setNoteDraft(h.note || ""); }}
                        className="hover:text-[var(--foreground)] cursor-pointer"
                      >
                        {h.note ? "ویرایش یادداشت" : "افزودن یادداشت"}
                      </button>
                      <button
                        type="button"
                        onClick={() => { removeHighlight(h.id); setHighlights(getHighlights(article.id)); }}
                        className="hover:text-rose-500 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" /> حذف
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {panel === "quotes" && (
              <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
                {quotes.length === 0 && (
                  <div className="text-xs text-[var(--foreground-subtle)] text-center py-10">
                    نقل‌قول مستقیمی در این متن شناسایی نشد.
                  </div>
                )}
                {quotes.map((q, i) => (
                  <blockquote
                    key={i}
                    className="rounded-xl p-3 bg-[var(--background-subtle)] border border-[var(--border-subtle)]"
                  >
                    <div className="text-xs leading-relaxed font-[Estedad,Newsreader,Vazirmatn,serif]">«{q.text}»</div>
                    {q.speaker && (
                      <footer className="text-[10px] text-[var(--foreground-subtle)] mt-1.5">— {q.speaker}</footer>
                    )}
                  </blockquote>
                ))}
              </div>
            )}

            {panel === "minimap" && (
              <div className="flex-1 overflow-y-auto p-3">
                <div className="text-[10px] text-[var(--foreground-subtle)] mb-2">
                  برای پرش سریع، روی هر بند کلیک کنید.
                </div>
                <div className="space-y-1">
                  {paragraphs.map((p, i) => {
                    const target = i / Math.max(1, paragraphs.length - 1);
                    const active = Math.abs(progress - target) < 1 / Math.max(2, paragraphs.length);
                    return (
                      <button
                        key={i}
                        type="button"
                        onClick={() => {
                          const el = containerRef.current;
                          if (!el) return;
                          el.scrollTo({ top: target * (el.scrollHeight - el.clientHeight), behavior: "smooth" });
                        }}
                        className={`w-full text-right text-[11px] line-clamp-2 px-2.5 py-1.5 rounded-lg cursor-pointer transition-colors ${
                          active
                            ? "bg-[var(--accent)] text-[var(--foreground)] font-medium border border-[var(--border-subtle)]"
                            : "text-[var(--foreground-muted)] hover:bg-[var(--background-subtle)]"
                        }`}
                      >
                        <span className="opacity-50 ml-1 tabular-nums">{(i + 1).toLocaleString("fa-IR")}.</span>
                        {p.slice(0, 80)}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Daily reading goal indicator */}
      <div
        className="hidden sm:block absolute bottom-20 right-4 bg-[var(--card)]/90 backdrop-blur-md rounded-xl shadow-[var(--shadow-sm)] border border-[var(--border-subtle)] px-3 py-2 text-[var(--foreground)]"
        dir="rtl"
      >
        <div className="flex items-center gap-2 text-[11px]">
          <Target className="w-3.5 h-3.5 text-[var(--brand-600)]" />
          <span>هدف مطالعهٔ روزانه</span>
          <span className="tabular-nums text-[var(--foreground-subtle)]">
            {goal.read.toLocaleString("fa-IR")}/{goal.total.toLocaleString("fa-IR")}
          </span>
        </div>
        <div className="h-1 bg-[var(--background-muted)] rounded-full overflow-hidden mt-1.5 w-36">
          <div
            className="h-full w-full bg-[var(--brand-500)] origin-right transition-transform duration-200"
            style={{ transform: `scaleX(${Math.min(1, Math.max(0, goal.pct))})` }}
          />
        </div>
      </div>

      {/* Floating Typographic Control Dock */}
      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-1 bg-[#111315]/92 text-white backdrop-blur-md rounded-full px-2.5 py-1.5 shadow-2xl border border-white/12 max-w-[95vw] overflow-x-auto scrollbar-none">
        <button
          type="button"
          onClick={() => setFontSize(s => Math.max(14, s - 1))}
          className="p-1.5 rounded-full hover:bg-white/12 cursor-pointer"
          title="کوچکتر"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <Type className="w-3.5 h-3.5 opacity-60 shrink-0" />
        <span className="text-[10px] font-mono tabular-nums w-6 text-center">{fontSize}</span>
        <button
          type="button"
          onClick={() => setFontSize(s => Math.min(30, s + 1))}
          className="p-1.5 rounded-full hover:bg-white/12 cursor-pointer"
          title="بزرگتر"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
        <span className="w-px h-4 bg-white/15 mx-1 shrink-0" />
        <select
          value={font}
          onChange={e => setFont(e.target.value)}
          className="bg-transparent text-[11px] outline-none cursor-pointer"
        >
          {FONTS.map(f => (
            <option key={f.id} value={f.id} className="text-slate-900">
              {f.label}
            </option>
          ))}
        </select>
        <span className="w-px h-4 bg-white/15 mx-1 shrink-0" />
        <button
          type="button"
          onClick={() => setLineHeight(h => Math.max(1.4, +(h - 0.1).toFixed(2)))}
          className="px-1.5 py-1 rounded-full hover:bg-white/12 text-[10px] cursor-pointer"
          title="فاصله سطر کمتر"
        >
          −سطر
        </button>
        <button
          type="button"
          onClick={() => setLineHeight(h => Math.min(2.4, +(h + 0.1).toFixed(2)))}
          className="px-1.5 py-1 rounded-full hover:bg-white/12 text-[10px] cursor-pointer"
          title="فاصله سطر بیشتر"
        >
          +سطر
        </button>
        <span className="w-px h-4 bg-white/15 mx-1 shrink-0" />
        <LayoutGroup id="rm-width-group">
          <div className="inline-flex items-center gap-0.5">
            {(["narrow", "medium", "wide"] as Width[]).map(w => {
              const active = width === w;
              return (
                <button
                  key={w}
                  type="button"
                  onClick={() => setWidth(w)}
                  className={`relative px-2 py-1 rounded-full text-[10px] cursor-pointer ${
                    active ? "text-white font-medium" : "opacity-60 hover:opacity-90"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="rm-width-pill"
                      transition={SPRING_PILL}
                      className="absolute inset-0 rounded-full bg-white/20"
                    />
                  )}
                  <span className="relative z-10">
                    {w === "narrow" ? "باریک" : w === "medium" ? "متوسط" : "پهن"}
                  </span>
                </button>
              );
            })}
          </div>
        </LayoutGroup>
        <span className="w-px h-4 bg-white/15 mx-1 shrink-0" />
        <button
          type="button"
          onClick={() => setAlign(a => a === "justify" ? "right" : "justify")}
          className="p-1.5 rounded-full hover:bg-white/12 cursor-pointer"
          title="ترازبندی"
        >
          {align === "justify" ? <AlignJustify className="w-3.5 h-3.5" /> : <AlignLeft className="w-3.5 h-3.5" />}
        </button>
        <button
          type="button"
          onClick={speak}
          className={`p-1.5 rounded-full cursor-pointer ${speaking ? "bg-[var(--brand-500)] text-slate-950" : "hover:bg-white/12"}`}
          title="پخش صوتی"
        >
          {speaking ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
        </button>
        {onToggleStar && (
          <button
            type="button"
            onClick={() => onToggleStar(article.id)}
            className={`p-1.5 rounded-full hover:bg-white/12 cursor-pointer ${article.starred ? "text-amber-400" : ""}`}
            title="نشان"
          >
            <Star className="w-3.5 h-3.5" fill={article.starred ? "currentColor" : "none"} />
          </button>
        )}
        {onToggleSave && (
          <button
            type="button"
            onClick={() => onToggleSave(article.id)}
            className={`p-1.5 rounded-full hover:bg-white/12 cursor-pointer ${isSaved ? "text-[var(--brand-400)]" : ""}`}
            title="ذخیره"
          >
            <Bookmark className="w-3.5 h-3.5" fill={isSaved ? "currentColor" : "none"} />
          </button>
        )}
      </div>
    </motion.div>
  );
}
