import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  BrainCircuit,
  RefreshCw,
  Copy,
  Check,
  TrendingUp,
  AlertTriangle,
  Compass,
  SendHorizontal,
} from "lucide-react";
import { toast } from "sonner";
import type { Article } from "../../data";
import {
  splitByPeriod,
  computeKpis,
  sourceBreakdown,
  topicHeatmap,
  type Period,
} from "../../mediaAnalytics";
import { scoreArticle, sentimentLabelFa } from "../../sentiment";
import { api, type DatasetAiAnalysis } from "../../api";
import { studioUserId } from "../mobile/studio/studio";
import { faNum } from "../mobile/utils/fa";
import { EASE_OUT_EXPO, SPRING_TACTILE } from "../../motionChoreography";

type Props = {
  articles: Article[];
  period: Period;
};

const QUICK_FOCUS_PROMPTS = [
  "ناهنجاری‌ها و ریسک‌های پوشش رسانه‌ای",
  "جهت‌گیری و اختلاف لحن میان منابع",
  "فرصت‌های محتوایی و محورهای مغفول",
];

const MOOD_META: Record<DatasetAiAnalysis["mood"], { label: string; toneClass: string }> = {
  positive: { label: "غالب مثبت", toneClass: "text-emerald-700 dark:text-emerald-300" },
  negative: { label: "هشدار / منفی", toneClass: "text-rose-700 dark:text-rose-300" },
  neutral: { label: "متعادل / خنثی", toneClass: "text-[var(--foreground-muted)]" },
};

export function AiDataAnalysisPanel({ articles, period }: Props) {
  const [focusQuestion, setFocusQuestion] = useState("");
  const [analysis, setAnalysis] = useState<DatasetAiAnalysis | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const runAnalysis = async (questionOverride?: string) => {
    if (loading) return;
    const activeQuestion = (questionOverride ?? focusQuestion).trim();
    if (questionOverride !== undefined) setFocusQuestion(questionOverride);

    setLoading(true);
    setError("");
    try {
      const { current } = splitByPeriod(articles, period);
      const targetList = current.length > 0 ? current : articles;
      if (targetList.length === 0) {
        setError("داده‌ای برای تحلیل در این بازه موجود نیست.");
        setLoading(false);
        return;
      }

      let pos = 0;
      let neg = 0;
      let unreadCount = 0;
      let starredCount = 0;

      const headlines = targetList.slice(0, 40).map((a) => {
        const s = scoreArticle(a);
        return {
          title: a.title,
          source: a.source,
          category: a.category,
          sentiment: sentimentLabelFa(s.label),
        };
      });

      for (const a of targetList) {
        if (!a.read) unreadCount++;
        if (a.starred) starredCount++;
        const s = scoreArticle(a);
        if (s.label === "positive") pos++;
        else if (s.label === "negative") neg++;
      }

      const kpis = computeKpis(articles, period);
      const sources = sourceBreakdown(articles, period, Date.now(), 10).map((r) => ({
        name: r.name,
        count: r.total,
      }));
      const heat = topicHeatmap(articles, period, Date.now(), 10);
      const topicCounts = new Map<string, number>();
      for (const a of targetList) {
        const keys = (a.tags && a.tags.length ? a.tags : [a.category]).filter(Boolean) as string[];
        for (const k of keys) topicCounts.set(k, (topicCounts.get(k) ?? 0) + 1);
      }
      const topTopics = (heat.topics.length ? heat.topics : [...topicCounts.keys()])
        .slice(0, 10)
        .map((name) => ({ name, count: topicCounts.get(name) ?? 0 }));

      const total = targetList.length || 1;
      const result = await api.aiAnalyzeData(
        {
          period,
          focusQuestion: activeQuestion || undefined,
          metrics: {
            totalArticles: targetList.length,
            unreadCount,
            starredCount,
            activeSources: kpis.sources.value || sources.length,
            netSentiment: kpis.netSentiment.value,
            positiveRatio: Math.round((pos / total) * 100),
            negativeRatio: Math.round((neg / total) * 100),
          },
          topSources: sources,
          topTopics,
          headlines,
        },
        studioUserId(),
      );
      setAnalysis(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : "تحلیل هوشمند داده‌ها ناموفق بود");
    } finally {
      setLoading(false);
    }
  };

  const copyReport = async () => {
    if (!analysis) return;
    const text = [
      `📊 ${analysis.headline}`,
      "",
      analysis.unifiedNarrative,
      analysis.dataDrivers.length
        ? `\nمحرک‌های آماری و الگوها:\n${analysis.dataDrivers.map((d, i) => `${faNum(i + 1)}. ${d}`).join("\n")}`
        : "",
      analysis.anomaliesAndRisks.length
        ? `\nریسک‌ها و ناهنجاری‌ها:\n${analysis.anomaliesAndRisks.map((r) => `• ${r}`).join("\n")}`
        : "",
      analysis.recommendations.length
        ? `\nتوصیه‌های عملیاتی:\n${analysis.recommendations.map((r, i) => `${faNum(i + 1)}. ${r}`).join("\n")}`
        : "",
    ]
      .filter(Boolean)
      .join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success("گزارش تحلیل داده کپی شد");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* ignore */
    }
  };

  return (
    <section
      dir="rtl"
      data-testid="ai-data-analysis-panel"
      className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 sm:p-5 space-y-4 shadow-[var(--shadow-xs)]"
    >
      <div className="flex flex-wrap items-center gap-3">
        <div className="size-9 rounded-[var(--radius-md)] bg-[var(--primary)] text-[var(--primary-foreground)] grid place-items-center shrink-0">
          <BrainCircuit className={`size-4.5 text-[var(--brand-300)] ${loading ? "animate-pulse" : ""}`} />
        </div>
        <div className="flex-1 min-w-[200px]">
          <h3 className="text-sm font-semibold text-[var(--foreground)]">
            تحلیل یکپارچهٔ داده‌های رصد رسانه‌ای با هوش مصنوعی
          </h3>
          <p className="text-xs text-[var(--foreground-subtle)] mt-0.5">
            {analysis
              ? `مدل ${analysis.model} · فضای کلی: ${MOOD_META[analysis.mood].label}`
              : `ترکیب شاخص‌های کمّی و تیترهای ${faNum(period)} روز اخیر برای کشف الگو و ریسک`}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {analysis && !loading && (
            <button
              type="button"
              onClick={copyReport}
              className="h-8 px-2.5 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--background-subtle)] text-xs text-[var(--foreground-muted)] hover:text-[var(--foreground)] inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              {copied ? <Check className="size-3.5 text-emerald-600" /> : <Copy className="size-3.5" />}
              <span>{copied ? "کپی شد" : "کپی گزارش"}</span>
            </button>
          )}
          <motion.button
            type="button"
            whileTap={{ scale: 0.95 }}
            transition={SPRING_TACTILE}
            disabled={loading}
            data-testid="ai-data-analyze-trigger"
            onClick={() => runAnalysis()}
            className="h-9 px-3.5 rounded-[var(--radius-sm)] bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 cursor-pointer transition-colors"
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>{loading ? "در حال تحلیل داده…" : analysis ? "به‌روزرسانی تحلیل" : "تحلیل داده‌ها"}</span>
          </motion.button>
        </div>
      </div>

      {/* Focus Question Input + Presets */}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={focusQuestion}
            onChange={(e) => setFocusQuestion(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                runAnalysis();
              }
            }}
            placeholder="پرسش تحلیلی اختیاری دربارهٔ این داده‌ها (مثلاً: کدام موضوع بیشترین موج منفی را ساخته؟)"
            className="flex-1 h-9 px-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--background-subtle)] text-xs text-[var(--foreground)] placeholder:text-[var(--foreground-subtle)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)]"
          />
          <button
            type="button"
            disabled={loading}
            onClick={() => runAnalysis()}
            aria-label="اجرای تحلیل با سؤال محوری"
            className="h-9 px-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--background-subtle)] hover:bg-[var(--background-muted)] text-xs font-medium text-[var(--foreground)] inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
          >
            <SendHorizontal className="size-3.5 rotate-180" />
            <span className="hidden sm:inline">اجرا</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
          <span className="text-[var(--foreground-subtle)]">تمرکز سریع:</span>
          {QUICK_FOCUS_PROMPTS.map((q) => (
            <button
              key={q}
              type="button"
              disabled={loading}
              onClick={() => runAnalysis(q)}
              className="px-2 py-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--background-subtle)] hover:bg-[var(--background-muted)] text-[var(--foreground-muted)] hover:text-[var(--foreground)] transition-colors cursor-pointer disabled:opacity-60"
            >
              {q}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-[var(--radius-md)] border border-rose-300/60 dark:border-rose-800/60 bg-rose-50/70 dark:bg-rose-950/30 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {loading && !analysis && (
        <div className="space-y-2.5 py-2 animate-pulse">
          <div className="h-4 w-1/2 rounded bg-[var(--background-muted)]" />
          <div className="h-3 w-full rounded bg-[var(--background-muted)]" />
          <div className="h-3 w-11/12 rounded bg-[var(--background-muted)]" />
          <div className="h-3 w-4/5 rounded bg-[var(--background-muted)]" />
        </div>
      )}

      <AnimatePresence mode="wait">
        {analysis && (
          <motion.div
            key={analysis.generatedAt}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
            data-testid="ai-data-analysis-result"
            className="pt-3 border-t border-[var(--border-subtle)] space-y-4"
          >
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h4 className="text-[15px] font-display font-bold text-[var(--foreground)]">
                  {analysis.headline}
                </h4>
                <span className={`text-[11px] font-semibold ${MOOD_META[analysis.mood].toneClass}`}>
                  {MOOD_META[analysis.mood].label}
                </span>
              </div>
              <p className="text-[13.5px] leading-[1.85] text-[var(--foreground)] text-pretty">
                {analysis.unifiedNarrative}
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
              {analysis.dataDrivers.length > 0 && (
                <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--background-subtle)] p-3.5 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--foreground-muted)]">
                    <TrendingUp className="size-3.5 text-emerald-600" />
                    <span>محرک‌ها و الگوهای آماری</span>
                  </div>
                  <ul className="space-y-1.5">
                    {analysis.dataDrivers.map((d, i) => (
                      <li key={i} className="text-xs leading-relaxed text-[var(--foreground)] flex gap-1.5">
                        <span className="font-mono text-emerald-600 tabular-nums shrink-0">{faNum(i + 1)}.</span>
                        <span>{d}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {analysis.anomaliesAndRisks.length > 0 && (
                <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--background-subtle)] p-3.5 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--foreground-muted)]">
                    <AlertTriangle className="size-3.5 text-amber-600" />
                    <span>ریسک‌ها و نقاط کور</span>
                  </div>
                  <ul className="space-y-1.5">
                    {analysis.anomaliesAndRisks.map((r, i) => (
                      <li key={i} className="text-xs leading-relaxed text-[var(--foreground)] flex gap-1.5">
                        <span className="text-amber-600 shrink-0">•</span>
                        <span>{r}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {analysis.recommendations.length > 0 && (
                <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--background-subtle)] p-3.5 space-y-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--foreground-muted)]">
                    <Compass className="size-3.5 text-[var(--brand-600)]" />
                    <span>توصیه‌های عملیاتی</span>
                  </div>
                  <ul className="space-y-1.5">
                    {analysis.recommendations.map((rec, i) => (
                      <li key={i} className="text-xs leading-relaxed text-[var(--foreground)] flex gap-1.5">
                        <span className="font-mono text-[var(--brand-600)] tabular-nums shrink-0">{faNum(i + 1)}.</span>
                        <span>{rec}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
