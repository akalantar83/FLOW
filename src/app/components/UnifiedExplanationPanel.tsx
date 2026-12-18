import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Sparkles,
  RefreshCw,
  Copy,
  Check,
  ChevronDown,
  BookOpenCheck,
  Users,
  Compass,
  Scale,
} from "lucide-react";
import { toast } from "sonner";
import type { Article } from "../data";
import { api, type UnifiedExplanation } from "../api";
import { studioUserId } from "./mobile/studio/studio";
import { EASE_OUT_EXPO, SPRING_TACTILE, detectTextDir } from "../motionChoreography";
import { faNum } from "./mobile/utils/fa";

type Props = {
  article: Article;
  contentText?: string;
  related?: { article: Article; score: number }[];
  variant?: "desktop" | "mobile";
};

const explanationCache = new Map<string, UnifiedExplanation>();

export function UnifiedExplanationPanel({
  article,
  contentText,
  related,
  variant = "desktop",
}: Props) {
  const [explanation, setExplanation] = useState<UnifiedExplanation | null>(
    () => explanationCache.get(article.id) ?? null,
  );
  const [expanded, setExpanded] = useState<boolean>(() => explanationCache.has(article.id));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const cached = explanationCache.get(article.id) ?? null;
    setExplanation(cached);
    setExpanded(Boolean(cached));
    setLoading(false);
    setError("");
    setCopied(false);
  }, [article.id]);

  const generate = async (force = false) => {
    if (loading) return;
    if (!force && explanation) {
      setExpanded((v) => !v);
      return;
    }
    setExpanded(true);
    setLoading(true);
    setError("");
    try {
      const result = await api.aiExplain(
        {
          title: article.title || "",
          content: contentText || article.content || article.preview || "",
          source: article.source,
          date: article.date,
          category: article.category,
          related: (related || []).slice(0, 5).map((r) => ({
            title: r.article.title,
            source: r.article.source,
          })),
        },
        studioUserId(),
      );
      explanationCache.set(article.id, result);
      setExplanation(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا در تولید توضیح یکپارچه");
    } finally {
      setLoading(false);
    }
  };

  const copyAll = async () => {
    if (!explanation) return;
    const text = [
      explanation.headlineFa,
      "",
      explanation.executiveSummary,
      explanation.contextAndBackground ? `\nپیشینه و زمینه:\n${explanation.contextAndBackground}` : "",
      explanation.analyticalTakeaways.length
        ? `\nنکات و پیامدهای تحلیلی:\n${explanation.analyticalTakeaways.map((t, i) => `${faNum(i + 1)}. ${t}`).join("\n")}`
        : "",
      explanation.crossSourceAngle ? `\nزاویهٔ دید رسانه‌ای:\n${explanation.crossSourceAngle}` : "",
    ]
      .filter(Boolean)
      .join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success("توضیح یکپارچه در حافظه کپی شد");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* ignore */
    }
  };

  const headlineDir = explanation ? detectTextDir(explanation.headlineFa) : "rtl";

  return (
    <section
      dir="rtl"
      data-testid="unified-explanation-panel"
      className={`rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--background-subtle)]/85 overflow-hidden ${
        variant === "desktop" ? "mb-6" : ""
      }`}
    >
      <div className="px-4 py-3 flex items-center gap-2.5 flex-wrap">
        <div className="size-8 rounded-[var(--radius-md)] bg-[var(--primary)] text-[var(--primary-foreground)] grid place-items-center shrink-0">
          <Sparkles className={`size-4 text-[var(--brand-300)] ${loading ? "animate-pulse" : ""}`} />
        </div>

        <div className="flex-1 min-w-0">
          <div className="text-[13px] font-semibold text-[var(--foreground)] leading-snug">
            توضیح یکپارچه و تحلیل هوشمند خبر
          </div>
          <div className="text-[11px] text-[var(--foreground-subtle)] truncate">
            {loading
              ? "در حال استخراج ترجمه، پیشینه، بازیگران و پیامدها…"
              : explanation
                ? `پردازش‌شده با ${explanation.model} · لحن: ${explanation.sentimentTone}`
                : "ترجمهٔ دقیق، زمینهٔ رویداد، بازیگران کلیدی و تحلیل زاویهٔ دید"}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {explanation && !loading && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={copyAll}
              aria-label="کپی توضیح یکپارچه"
              className="h-8 px-2.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--card)] text-[11.5px] text-[var(--foreground-muted)] hover:text-[var(--foreground)] inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              {copied ? <Check className="size-3.5 text-[var(--brand-600)]" /> : <Copy className="size-3.5" />}
              <span>{copied ? "کپی شد" : "کپی"}</span>
            </motion.button>
          )}

          <motion.button
            type="button"
            whileTap={{ scale: 0.94 }}
            transition={SPRING_TACTILE}
            disabled={loading}
            data-testid="unified-explanation-trigger"
            onClick={() => generate(Boolean(explanation))}
            className={`h-8 px-3 rounded-[var(--radius-sm)] text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60 ${
              explanation
                ? "border border-[var(--border-subtle)] bg-[var(--card)] text-[var(--foreground)] hover:bg-[var(--background-muted)]"
                : "bg-[var(--primary)] text-[var(--primary-foreground)] hover:bg-[var(--primary-hover)]"
            }`}
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>{loading ? "در حال تحلیل…" : explanation ? "بازتولید" : "تولید توضیح یکپارچه"}</span>
          </motion.button>

          {explanation && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-expanded={expanded}
              aria-label={expanded ? "جمع‌کردن توضیح یکپارچه" : "بازکردن توضیح یکپارچه"}
              className="size-8 rounded-[var(--radius-sm)] grid place-items-center text-[var(--foreground-subtle)] hover:text-[var(--foreground)] hover:bg-[var(--background-muted)] transition-colors cursor-pointer"
            >
              <ChevronDown className={`size-4 transition-transform duration-200 ${expanded ? "rotate-180" : ""}`} />
            </button>
          )}
        </div>
      </div>

      <AnimatePresence initial={false}>
        {expanded && (loading || error || explanation) && (
          <motion.div
            key="body"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
            className="overflow-hidden border-t border-[var(--border-subtle)] bg-[var(--card)]/70"
          >
            <div className="p-4 space-y-4">
              {loading && !explanation && (
                <div className="space-y-2.5 animate-pulse">
                  <div className="h-3.5 w-2/3 rounded bg-[var(--background-muted)]" />
                  <div className="h-3 w-full rounded bg-[var(--background-muted)]" />
                  <div className="h-3 w-11/12 rounded bg-[var(--background-muted)]" />
                  <div className="h-3 w-4/5 rounded bg-[var(--background-muted)]" />
                </div>
              )}

              {error && (
                <div className="rounded-[var(--radius-md)] border border-rose-300/60 dark:border-rose-800/60 bg-rose-50/70 dark:bg-rose-950/30 p-3 flex items-center justify-between gap-2 text-xs text-rose-700 dark:text-rose-300">
                  <span>{error}</span>
                  <button
                    type="button"
                    onClick={() => generate(true)}
                    className="font-semibold underline shrink-0 cursor-pointer"
                  >
                    تلاش مجدد
                  </button>
                </div>
              )}

              {explanation && (
                <>
                  <div className="space-y-1.5">
                    <h4
                      dir={headlineDir}
                      className={`text-[15px] font-display font-bold text-[var(--foreground)] leading-snug ${
                        headlineDir === "ltr" ? "text-left" : "text-right"
                      }`}
                    >
                      {explanation.headlineFa}
                    </h4>
                    <p className="text-[13.5px] leading-[1.85] text-[var(--foreground)] text-pretty">
                      {explanation.executiveSummary}
                    </p>
                  </div>

                  {explanation.contextAndBackground && (
                    <div className="pt-3 border-t border-[var(--border-subtle)] space-y-1">
                      <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--foreground-muted)]">
                        <BookOpenCheck className="size-3.5 text-[var(--brand-600)]" />
                        <span>پیشینه و زمینهٔ رویداد</span>
                      </div>
                      <p className="text-[13px] leading-[1.85] text-[var(--foreground-muted)] text-pretty">
                        {explanation.contextAndBackground}
                      </p>
                    </div>
                  )}

                  {explanation.analyticalTakeaways.length > 0 && (
                    <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
                      <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--foreground-muted)]">
                        <Compass className="size-3.5 text-[var(--brand-600)]" />
                        <span>پیامدها و محورهای تحلیلی</span>
                      </div>
                      <ol className="space-y-1.5">
                        {explanation.analyticalTakeaways.map((item, idx) => (
                          <li
                            key={idx}
                            className="flex items-start gap-2 text-[13px] leading-[1.75] text-[var(--foreground)]"
                          >
                            <span className="mt-0.5 text-[11px] font-mono font-bold text-[var(--brand-600)] tabular-nums shrink-0">
                              {faNum(idx + 1)}.
                            </span>
                            <span className="text-pretty">{item}</span>
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}

                  {explanation.entitiesAndActors.length > 0 && (
                    <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
                      <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--foreground-muted)]">
                        <Users className="size-3.5 text-[var(--brand-600)]" />
                        <span>بازیگران و نهادهای کلیدی</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {explanation.entitiesAndActors.map((actor, idx) => (
                          <div
                            key={`${actor.name}-${idx}`}
                            className="rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--background-subtle)] px-2.5 py-2"
                          >
                            <div className="text-[12px] font-semibold text-[var(--foreground)]">
                              {actor.name}
                            </div>
                            {actor.role && (
                              <div className="text-[11px] text-[var(--foreground-subtle)] mt-0.5 leading-relaxed">
                                {actor.role}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {explanation.crossSourceAngle && (
                    <div className="pt-3 border-t border-[var(--border-subtle)] space-y-1">
                      <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--foreground-muted)]">
                        <Scale className="size-3.5 text-[var(--brand-600)]" />
                        <span>زاویهٔ دید و مقایسهٔ روایت رسانه‌ای</span>
                      </div>
                      <p className="text-[12.5px] leading-[1.8] text-[var(--foreground-muted)] text-pretty">
                        {explanation.crossSourceAngle}
                      </p>
                    </div>
                  )}
                </>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
