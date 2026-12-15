import { useMemo } from "react";
import { Article } from "../data";
import { scoreArticle, sentimentLabelFa } from "../sentiment";
import { toFa } from "./mobile/utils/fa";

type Props = {
  article: Article;
  size?: "sm" | "md";
  showScore?: boolean;
};

export function SentimentBadge({ article, size = "sm", showScore = false }: Props) {
  const s = useMemo(() => scoreArticle(article), [article]);
  if (s.confidence < 0.15 && s.label === "neutral") return null;
  const textCls =
    s.label === "positive"
      ? "text-emerald-700 dark:text-emerald-400"
      : s.label === "negative"
        ? "text-rose-700 dark:text-rose-400"
        : "text-[var(--foreground-subtle)]";
  const fontCls = size === "md" ? "text-xs" : "text-[11.5px]";
  return (
    <span
      className={`inline-flex items-center gap-1 font-medium ${fontCls} ${textCls}`}
      title={`تحلیل لحن: ${sentimentLabelFa(s.label)} · امتیاز: ${toFa(s.score.toFixed(2))}`}
    >
      <span>لحن {sentimentLabelFa(s.label)}</span>
      {showScore && <span className="opacity-70 tabular-nums">({toFa(s.score.toFixed(2))})</span>}
    </span>
  );
}

export function SentimentSummary({ articles }: { articles: Article[] }) {
  const agg = useMemo(() => {
    let pos = 0, neg = 0, neu = 0, avg = 0;
    for (const a of articles) {
      const s = scoreArticle(a);
      if (s.label === "positive") pos++;
      else if (s.label === "negative") neg++;
      else neu++;
      avg += s.score;
    }
    return { pos, neg, neu, avg: articles.length ? avg / articles.length : 0, total: articles.length };
  }, [articles]);

  if (agg.total === 0) return null;
  const pct = (n: number) => Math.round((n / agg.total) * 100);
  return (
    <div className="bg-[var(--card)] border border-[var(--border-subtle)] rounded-[var(--radius-lg)] p-4">
      <div className="flex items-center justify-between mb-3">
        <h4 className="text-sm font-semibold text-[var(--foreground)]">تحلیل لحن رسانه‌ای</h4>
        <span className="text-xs text-[var(--foreground-subtle)] tabular-nums">{toFa(agg.total)} مقاله</span>
      </div>
      <div className="flex h-2.5 rounded-full overflow-hidden bg-[var(--background-muted)] mb-3">
        <div className="bg-emerald-500 transition-all duration-300" style={{ width: `${pct(agg.pos)}%` }} title={`مثبت ${toFa(pct(agg.pos))}٪`} />
        <div className="bg-stone-400 dark:bg-stone-600 transition-all duration-300" style={{ width: `${pct(agg.neu)}%` }} title={`خنثی ${toFa(pct(agg.neu))}٪`} />
        <div className="bg-rose-500 transition-all duration-300" style={{ width: `${pct(agg.neg)}%` }} title={`منفی ${toFa(pct(agg.neg))}٪`} />
      </div>
      <div className="grid grid-cols-3 gap-2 text-center text-xs tabular-nums">
        <div>
          <div className="text-emerald-600 dark:text-emerald-400 font-semibold">{toFa(agg.pos)}</div>
          <div className="text-[var(--foreground-subtle)]">مثبت · {toFa(pct(agg.pos))}٪</div>
        </div>
        <div>
          <div className="text-[var(--foreground-muted)] font-semibold">{toFa(agg.neu)}</div>
          <div className="text-[var(--foreground-subtle)]">خنثی · {toFa(pct(agg.neu))}٪</div>
        </div>
        <div>
          <div className="text-rose-600 dark:text-rose-400 font-semibold">{toFa(agg.neg)}</div>
          <div className="text-[var(--foreground-subtle)]">منفی · {toFa(pct(agg.neg))}٪</div>
        </div>
      </div>
      <div className="mt-3 pt-3 border-t border-[var(--border-subtle)] text-xs text-[var(--foreground-subtle)] text-center tabular-nums">
        میانگین شاخص لحن:{" "}
        <span className={`font-semibold ${agg.avg > 0.1 ? "text-emerald-600 dark:text-emerald-400" : agg.avg < -0.1 ? "text-rose-600 dark:text-rose-400" : "text-[var(--foreground)]"}`}>
          {toFa(agg.avg.toFixed(2))}
        </span>
      </div>
    </div>
  );
}
