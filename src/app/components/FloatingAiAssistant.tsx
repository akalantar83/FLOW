import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Sparkles,
  X,
  Maximize2,
  Minimize2,
  Trash2,
  SendHorizontal,
  Square,
  Copy,
  Check,
  NotebookPen,
  Loader2,
  Compass,
  Newspaper,
  BarChart3,
} from "lucide-react";
import { toast } from "sonner";
import type { Article } from "../data";
import type { MainWorkspaceTab } from "../workspaceTabState";
import {
  buildAssistantContextSnapshot,
  getContextualSuggestions,
  parseAssistantBlocks,
  resolveWorkspaceLabel,
  type AssistantScope,
} from "../aiAssistantContext";
import { api } from "../api";
import { studioUserId } from "./mobile/studio/studio";
import { linkArticle, newNote, updateNote } from "../notes";
import { EASE_OUT_EXPO, SPRING_TACTILE, detectTextDir } from "../motionChoreography";
import { faNum } from "./mobile/utils/fa";

type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  text: string;
  model?: string;
  streaming?: boolean;
  phase?: "thinking" | "writing";
  error?: string;
};

type Props = {
  workspaceTab: MainWorkspaceTab;
  activeView: string;
  showStats: boolean;
  showDigest: boolean;
  articles: Article[];
  selectedArticle: Article | null;
  activeAiModel?: string;
  onOpenNotes?: () => void;
  variant?: "desktop" | "mobile";
};

const SCOPE_OPTIONS: { id: AssistantScope; label: string; icon: typeof Newspaper }[] = [
  { id: "feed", label: "جریان فعلی", icon: Compass },
  { id: "article", label: "خبر بازشده", icon: Newspaper },
  { id: "analytics", label: "تحلیل داده‌ها", icon: BarChart3 },
];

export function FloatingAiAssistant({
  workspaceTab,
  activeView,
  showStats,
  showDigest,
  articles,
  selectedArticle,
  activeAiModel = "gpt-6-astra",
  onOpenNotes,
  variant = "desktop",
}: Props) {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [scope, setScope] = useState<AssistantScope>(() =>
    showStats ? "analytics" : selectedArticle ? "article" : "feed",
  );
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [liveModel, setLiveModel] = useState(activeAiModel);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    setLiveModel(activeAiModel);
  }, [activeAiModel]);

  useEffect(() => {
    if (showStats) {
      setScope("analytics");
    } else if (selectedArticle && scope === "analytics") {
      setScope("article");
    } else if (!selectedArticle && scope === "article") {
      setScope("feed");
    }
  }, [showStats, selectedArticle?.id]);

  // Capture-phase Escape closes only this drawer without dismissing open articles behind it.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [open]);

  useEffect(() => {
    if (open) {
      const t = setTimeout(() => inputRef.current?.focus(), 140);
      return () => clearTimeout(t);
    }
  }, [open]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, open]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const workspaceLabel = useMemo(
    () => resolveWorkspaceLabel(workspaceTab, activeView, showStats, showDigest),
    [workspaceTab, activeView, showStats, showDigest],
  );

  const suggestions = useMemo(
    () =>
      getContextualSuggestions({
        selectedArticle: scope === "article" || scope === "feed" ? selectedArticle : null,
        workspaceTab,
        showStats: showStats || scope === "analytics",
      }),
    [selectedArticle, workspaceTab, showStats, scope],
  );

  const stopStreaming = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
    setMessages((prev) =>
      prev.map((m) => (m.streaming ? { ...m, streaming: false, phase: undefined } : m)),
    );
  };

  const sendMessage = async (rawText?: string) => {
    const prompt = (rawText ?? input).trim();
    if (!prompt || streaming) return;

    if (!rawText) setInput("");

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      role: "user",
      text: prompt,
    };
    const assistantId = `a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const placeholderMsg: ChatMessage = {
      id: assistantId,
      role: "assistant",
      text: "",
      model: liveModel,
      streaming: true,
      phase: "thinking",
    };

    const historySnapshot = messages
      .filter((m) => !m.error && m.text.trim())
      .slice(-8)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg, placeholderMsg]);
    setStreaming(true);

    const ctrl = new AbortController();
    abortRef.current = ctrl;

    const contextSnapshot = buildAssistantContextSnapshot({
      workspaceTab,
      activeView,
      showStats,
      showDigest,
      scope,
      articles,
      selectedArticle,
    });

    try {
      const res = await api.aiAssistantStream(
        {
          message: prompt,
          history: historySnapshot,
          context: contextSnapshot,
        },
        {
          u: studioUserId(),
          signal: ctrl.signal,
          onMeta: (m) => {
            if (m) setLiveModel(m);
            setMessages((prev) =>
              prev.map((msg) => (msg.id === assistantId ? { ...msg, model: m || liveModel } : msg)),
            );
          },
          onStatus: (phase) => {
            setMessages((prev) =>
              prev.map((msg) => (msg.id === assistantId ? { ...msg, phase } : msg)),
            );
          },
          onDelta: (delta) => {
            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === assistantId
                  ? { ...msg, phase: "writing", text: msg.text + delta }
                  : msg,
              ),
            );
          },
        },
      );

      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === assistantId
            ? {
                ...msg,
                text: res.text || msg.text || "پاسخی از مدل دریافت نشد.",
                model: res.model || msg.model || liveModel,
                streaming: false,
                phase: undefined,
              }
            : msg,
        ),
      );
    } catch (err: any) {
      if (err?.name === "AbortError") {
        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === assistantId
              ? {
                  ...msg,
                  text: msg.text || "پاسخ‌گویی متوقف شد.",
                  streaming: false,
                  phase: undefined,
                }
              : msg,
          ),
        );
      } else {
        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === assistantId
              ? {
                  ...msg,
                  streaming: false,
                  phase: undefined,
                  error: err?.message || "خطا در ارتباط با دستیار هوش مصنوعی",
                }
              : msg,
          ),
        );
      }
    } finally {
      if (abortRef.current === ctrl) abortRef.current = null;
      setStreaming(false);
    }
  };

  const copyMessage = async (msg: ChatMessage) => {
    if (!msg.text) return;
    try {
      await navigator.clipboard.writeText(msg.text);
      setCopiedId(msg.id);
      toast.success("متن پاسخ کپی شد");
      setTimeout(() => setCopiedId((id) => (id === msg.id ? null : id)), 1800);
    } catch {
      /* ignore */
    }
  };

  const saveToNote = (msg: ChatMessage) => {
    if (!msg.text) return;
    const baseTitle = selectedArticle
      ? `تحلیل دستیار دربارهٔ «${selectedArticle.title.slice(0, 36)}»`
      : `تحلیل دستیار کیان (${workspaceLabel})`;
    const created = newNote(baseTitle);
    updateNote(created.id, { body: msg.text });
    if (selectedArticle) linkArticle(created.id, selectedArticle.id);
    toast.success("تحلیل در بخش یادداشت‌ها ذخیره شد", {
      action: onOpenNotes
        ? { label: "مشاهده یادداشت‌ها", onClick: onOpenNotes }
        : undefined,
    });
  };

  const isMobileVariant = variant === "mobile";

  return (
    <>
      {/* Floating Trigger Button */}
      <motion.button
        type="button"
        data-testid="floating-ai-trigger"
        onClick={() => setOpen((v) => !v)}
        whileHover={{ y: -2, scale: 1.02 }}
        whileTap={{ scale: 0.95 }}
        transition={SPRING_TACTILE}
        aria-label={open ? "بستن دستیار هوشمند کیان" : "گشودن دستیار هوشمند کیان"}
        aria-expanded={open}
        style={
          isMobileVariant
            ? { bottom: "calc(var(--bottomnav-h, 65px) + var(--safe-bottom, 0px) + 14px)" }
            : undefined
        }
        className={
          isMobileVariant
            ? "fixed right-3.5 z-[96] size-12 rounded-full bg-[var(--primary)] text-[var(--primary-foreground)] border border-[var(--brand-400)]/45 shadow-[var(--shadow-lg)] grid place-items-center cursor-pointer"
            : "fixed bottom-5 left-5 z-[60] h-11 px-4 rounded-full bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--primary-foreground)] border border-[var(--brand-400)]/45 shadow-[var(--shadow-xl)] inline-flex items-center gap-2 cursor-pointer"
        }
      >
        <span className="relative grid place-items-center">
          <Sparkles className="size-4 text-[var(--brand-300)]" />
          <span
            aria-hidden="true"
            className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-[var(--brand-400)] ring-2 ring-[var(--primary)]"
          />
        </span>
        {!isMobileVariant && (
          <span className="text-xs font-semibold tracking-tight whitespace-nowrap">
            دستیار کیان
          </span>
        )}
      </motion.button>

      {/* Floating Assistant Workspace Drawer */}
      <AnimatePresence>
        {open && (
          <>
            {isMobileVariant && (
              <motion.div
                key="ai-assistant-scrim"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                onClick={() => setOpen(false)}
                className="fixed inset-0 z-[97] bg-black/40 backdrop-blur-[2px]"
              />
            )}
            <motion.section
              key="ai-assistant-drawer"
              dir="rtl"
              lang="fa"
              role="dialog"
              aria-label="دستیار هوشمند کیان"
              data-testid="ai-assistant-panel"
              initial={{ opacity: 0, y: 18, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 14, scale: 0.97 }}
              transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
              style={
                isMobileVariant
                  ? {
                      top: "calc(var(--safe-top, 0px) + 12px)",
                      bottom: "calc(var(--safe-bottom, 0px) + 12px)",
                    }
                  : undefined
              }
              className={
                isMobileVariant
                  ? "fixed inset-x-2.5 z-[98] rounded-2xl border border-[var(--border)] bg-[var(--card)] text-[var(--foreground)] shadow-[var(--shadow-2xl)] flex flex-col overflow-hidden"
                  : `fixed bottom-20 left-5 z-[65] ${
                      expanded ? "w-[580px]" : "w-[430px]"
                    } max-w-[calc(100vw-2rem)] h-[min(640px,calc(100vh-7rem))] rounded-2xl border border-[var(--border)] bg-[var(--card)] text-[var(--foreground)] shadow-[var(--shadow-2xl)] flex flex-col overflow-hidden transition-[width] duration-200`
              }
            >
            {/* Header */}
            <header className="shrink-0 px-4 py-3 bg-[var(--primary)] text-[var(--primary-foreground)] flex items-center gap-2.5">
              <div className="size-8 rounded-[var(--radius-md)] bg-white/10 border border-white/15 grid place-items-center shrink-0">
                <Sparkles className="size-4 text-[var(--brand-300)]" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-[13px] font-bold leading-tight">
                  دستیار تحلیلگر کیان
                </div>
                <div className="text-[10.5px] text-white/75 truncate mt-0.5 font-mono">
                  {liveModel} · {workspaceLabel}
                </div>
              </div>

              {!isMobileVariant && (
                <button
                  type="button"
                  onClick={() => setExpanded((v) => !v)}
                  aria-label={expanded ? "کوچک‌کردن پنجره" : "بزرگ‌کردن پنجره"}
                  title={expanded ? "نمای استاندارد" : "نمای عریض"}
                  className="size-8 rounded-lg hover:bg-white/10 grid place-items-center text-white/80 hover:text-white transition-colors cursor-pointer"
                >
                  {expanded ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
                </button>
              )}

              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    if (streaming) stopStreaming();
                    setMessages([]);
                  }}
                  aria-label="پاک‌کردن گفتگو"
                  title="گفتگوی تازه"
                  className="size-8 rounded-lg hover:bg-white/10 grid place-items-center text-white/80 hover:text-white transition-colors cursor-pointer"
                >
                  <Trash2 className="size-4" />
                </button>
              )}

              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="بستن دستیار"
                title="بستن (Esc)"
                className="size-8 rounded-lg hover:bg-white/10 grid place-items-center text-white/80 hover:text-white transition-colors cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </header>

            {/* Context Scope Selector */}
            <div className="shrink-0 px-3 py-2 border-b border-[var(--border-subtle)] bg-[var(--background-subtle)] space-y-1.5">
              <div className="flex items-center gap-1">
                {SCOPE_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const disabled = opt.id === "article" && !selectedArticle;
                  const active = scope === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => setScope(opt.id)}
                      className={`flex-1 h-7 px-2 rounded-[var(--radius-sm)] text-[11px] font-medium inline-flex items-center justify-center gap-1 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                        active
                          ? "bg-[var(--card)] text-[var(--foreground)] border border-[var(--border)] shadow-[var(--shadow-xs)] font-semibold"
                          : "text-[var(--foreground-muted)] hover:text-[var(--foreground)]"
                      }`}
                    >
                      <Icon className={`size-3 ${active ? "text-[var(--brand-600)]" : ""}`} />
                      <span className="truncate">{opt.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="text-[10.5px] text-[var(--foreground-subtle)] truncate px-0.5 tabular-nums">
                {scope === "article" && selectedArticle
                  ? `متصل به خبر: ${selectedArticle.title}`
                  : `متصل به ${faNum(articles.length)} خبر در نمای «${workspaceLabel}»`}
              </div>
            </div>

            {/* Messages / Empty Welcome Canvas */}
            <div className="flex-1 min-h-0 overflow-y-auto px-3.5 py-3.5 space-y-3">
              {messages.length === 0 ? (
                <div className="space-y-3 pt-1">
                  <div className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--background-subtle)] p-3.5 space-y-1.5">
                    <div className="text-[12.5px] font-semibold text-[var(--foreground)]">
                      متخصص رصد رسانه‌ای، ترجمه و تحلیل داده‌های کیان
                    </div>
                    <p className="text-[11.5px] text-[var(--foreground-muted)] leading-relaxed">
                      دربارهٔ تیترهای فعلی، خبرِ بازشده، روند آمارها، نقاط کور رسانه‌ای، ترجمهٔ دقیق یا نگارش پیش‌نویس تحریریه بپرسید.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[11px] font-semibold text-[var(--foreground-subtle)] px-0.5">
                      پیشنهادهای متناسب با نمای فعلی
                    </div>
                    <div className="grid grid-cols-1 gap-1.5">
                      {suggestions.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          data-testid="assistant-suggestion"
                          onClick={() => sendMessage(s.prompt)}
                          className="w-full text-right p-2.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--background)] hover:bg-[var(--background-subtle)] hover:border-[var(--brand-400)] transition-colors cursor-pointer group"
                        >
                          <div className="text-[12px] font-semibold text-[var(--foreground)] group-hover:text-[var(--brand-700)] dark:group-hover:text-[var(--brand-300)]">
                            {s.label}
                          </div>
                          <div className="text-[11px] text-[var(--foreground-subtle)] line-clamp-1 mt-0.5">
                            {s.prompt}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                messages.map((msg) => {
                  const isUser = msg.role === "user";
                  if (isUser) {
                    const uDir = detectTextDir(msg.text);
                    return (
                      <div key={msg.id} className="flex justify-start">
                        <div
                          dir={uDir}
                          className="max-w-[86%] rounded-2xl rounded-tr-sm bg-[var(--primary)] text-[var(--primary-foreground)] px-3.5 py-2.5 text-[12.5px] leading-relaxed whitespace-pre-wrap"
                        >
                          {msg.text}
                        </div>
                      </div>
                    );
                  }

                  const blocks = parseAssistantBlocks(msg.text);
                  return (
                    <div key={msg.id} className="flex justify-end">
                      <div className="w-full rounded-2xl rounded-tl-sm border border-[var(--border-subtle)] bg-[var(--background-subtle)] px-3.5 py-3 space-y-2.5">
                        {msg.streaming && msg.phase === "thinking" && !msg.text && (
                          <div className="flex items-center gap-2 text-xs text-[var(--brand-600)] dark:text-[var(--brand-400)]">
                            <Loader2 className="size-3.5 animate-spin shrink-0" />
                            <span>در حال تحلیل و استدلال با {msg.model || liveModel}…</span>
                          </div>
                        )}

                        {msg.error && (
                          <div className="text-xs text-rose-600 dark:text-rose-400 leading-relaxed">
                            {msg.error}
                          </div>
                        )}

                        {blocks.length > 0 && (
                          <div className="space-y-2 text-[12.5px] leading-[1.8] text-[var(--foreground)]">
                            {blocks.map((b, bi) => {
                              if (b.kind === "heading") {
                                const d = detectTextDir(b.text);
                                return (
                                  <h5
                                    key={bi}
                                    dir={d}
                                    className="font-bold text-[13px] text-[var(--foreground)] pt-1 border-b border-[var(--border-subtle)] pb-0.5"
                                  >
                                    {b.text}
                                  </h5>
                                );
                              }
                              if (b.kind === "bullet") {
                                return (
                                  <ul key={bi} className="space-y-1">
                                    {b.items.map((it, ii) => {
                                      const d = detectTextDir(it);
                                      return (
                                        <li key={ii} dir={d} className="flex items-start gap-2">
                                          <span className="mt-2 size-1.5 rounded-full bg-[var(--brand-500)] shrink-0" />
                                          <span className="flex-1 text-pretty">{it}</span>
                                        </li>
                                      );
                                    })}
                                  </ul>
                                );
                              }
                              if (b.kind === "numbered") {
                                return (
                                  <ol key={bi} className="space-y-1">
                                    {b.items.map((it, ii) => {
                                      const d = detectTextDir(it);
                                      return (
                                        <li key={ii} dir={d} className="flex items-start gap-1.5">
                                          <span className="font-mono text-[11px] font-bold text-[var(--brand-600)] tabular-nums shrink-0 mt-0.5">
                                            {faNum(ii + 1)}.
                                          </span>
                                          <span className="flex-1 text-pretty">{it}</span>
                                        </li>
                                      );
                                    })}
                                  </ol>
                                );
                              }
                              const d = detectTextDir(b.text);
                              return (
                                <p key={bi} dir={d} className="text-pretty">
                                  {b.text}
                                </p>
                              );
                            })}
                          </div>
                        )}

                        {msg.streaming && msg.text && (
                          <div className="flex items-center gap-1.5 text-[10.5px] text-[var(--foreground-subtle)]">
                            <Loader2 className="size-3 animate-spin text-[var(--brand-500)]" />
                            <span>در حال نگارش…</span>
                          </div>
                        )}

                        {!msg.streaming && msg.text && (
                          <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
                            <span className="text-[10px] font-mono text-[var(--foreground-subtle)]">
                              {msg.model || liveModel}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => copyMessage(msg)}
                                className="h-6 px-2 rounded-[var(--radius-xs)] border border-[var(--border-subtle)] bg-[var(--card)] text-[10.5px] text-[var(--foreground-muted)] hover:text-[var(--foreground)] inline-flex items-center gap-1 cursor-pointer"
                              >
                                {copiedId === msg.id ? (
                                  <Check className="size-3 text-emerald-600" />
                                ) : (
                                  <Copy className="size-3" />
                                )}
                                <span>{copiedId === msg.id ? "کپی شد" : "کپی"}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => saveToNote(msg)}
                                className="h-6 px-2 rounded-[var(--radius-xs)] border border-[var(--border-subtle)] bg-[var(--card)] text-[10.5px] text-[var(--foreground-muted)] hover:text-[var(--foreground)] inline-flex items-center gap-1 cursor-pointer"
                              >
                                <NotebookPen className="size-3" />
                                <span>یادداشت</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={scrollEndRef} />
            </div>

            {/* Composer Footer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage();
              }}
              className="shrink-0 p-3 border-t border-[var(--border-subtle)] bg-[var(--background)] flex items-end gap-2"
            >
              <textarea
                ref={inputRef}
                data-testid="ai-assistant-input"
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage();
                  }
                }}
                placeholder="تحلیل داده، ترجمهٔ خبر، توضیح یکپارچه یا ایدهٔ انتشار بخواهید…"
                className="flex-1 resize-none rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--background-subtle)] px-3 py-2 text-xs text-[var(--foreground)] placeholder:text-[var(--foreground-subtle)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)] leading-relaxed"
              />

              {streaming ? (
                <button
                  type="button"
                  onClick={stopStreaming}
                  aria-label="توقف پاسخ‌گویی"
                  className="size-10 shrink-0 rounded-[var(--radius-md)] bg-rose-600 hover:bg-rose-700 text-white grid place-items-center cursor-pointer transition-colors"
                >
                  <Square className="size-4 fill-current" />
                </button>
              ) : (
                <button
                  type="submit"
                  data-testid="ai-assistant-send"
                  disabled={!input.trim()}
                  aria-label="ارسال پیام"
                  className="size-10 shrink-0 rounded-[var(--radius-md)] bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-[var(--primary-foreground)] grid place-items-center disabled:opacity-45 cursor-pointer transition-colors"
                >
                  <SendHorizontal className="size-4 rotate-180" />
                </button>
              )}
            </form>
            </motion.section>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
