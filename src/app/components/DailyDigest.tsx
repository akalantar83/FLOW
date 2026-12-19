import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Sunrise,
  Sparkles,
  ChevronLeft,
  RefreshCw,
  Globe2,
  MapPin,
  X,
  Target,
  Newspaper,
} from "lucide-react";
import type { Article } from "../data";
import { api } from "../api";
import { studioUserId } from "./mobile/studio/studio";
import {
  buildLocalFallbackDigest,
  getDailyDigestDayKey,
  isDigestCacheFresh,
  selectDigestCandidates,
  type DailyAiDigestResult,
  type DailyDigestHighlight,
} from "../dailyDigestHelpers";

type Props = {
  articles: Article[];
  onSelect: (id: string) => void;
  onClose: () => void;
};

const DIGEST_STORAGE_KEY = "kian.dailyDigest.v1";

const MOOD_STYLES: Record<DailyAiDigestResult["mood"], { label: string; cls: string }> = {
  positive: {
    label: "فضای کلی مثبت",
    cls: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25",
  },
  negative: {
    label: "فضای کلی ملتهب",
    cls: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25",
  },
  neutral: {
    label: "فضای کلی متعادل",
    cls: "bg-[var(--background-muted)] text-[var(--foreground-muted)] border-[var(--border-subtle)]",
  },
};

function readCachedDigest(dayKey: string): DailyAiDigestResult | null {
  try {
    const raw = localStorage.getItem(DIGEST_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return isDigestCacheFresh(parsed, dayKey) ? parsed : null;
  } catch {
    return null;
  }
}

function saveCachedDigest(digest: DailyAiDigestResult) {
  try {
    localStorage.setItem(DIGEST_STORAGE_KEY, JSON.stringify(digest));
  } catch {
    // ignore quota errors
  }
}

export function DailyDigest({ articles, onSelect, onClose }: Props) {
  const dayKey = useMemo(() => getDailyDigestDayKey(), []);
  const [digest, setDigest] = useState<DailyAiDigestResult | null>(() => readCachedDigest(dayKey));
  const [loading, setLoading] = useState<boolean>(false);
  const [errorNote, setErrorNote] = useState<string>("");

  const candidates = useMemo(() => selectDigestCandidates(articles, Date.now(), 16), [articles]);

  const loadDigest = useCallback(
    async (forceRefresh = false) => {
      if (articles.length === 0) return;
      if (!forceRefresh) {
        const cached = readCachedDigest(dayKey);
        if (cached && cached.domesticHighlights.length + cached.globalHighlights.length > 0) {
          setDigest(cached);
          return;
        }
      }
      setLoading(true);
      setErrorNote("");
      try {
        const res = await api.aiDailyBriefing(
          {
            dayKey,
            forceRefresh,
            domestic: candidates.domestic.map((a) => ({
              id: a.id,
              title: a.title,
              preview: a.preview,
              source: a.source,
              category: a.category,
            })),
            global: candidates.global.map((a) => ({
              id: a.id,
              title: a.title,
              preview: a.preview,
              source: a.source,
              category: a.category,
            })),
          },
          studioUserId(),
        );
        const normalized: DailyAiDigestResult = {
          ...res,
          dayKey: res.dayKey || dayKey,
          generatedAt: res.generatedAt || Date.now(),
          aiGenerated: res.aiGenerated ?? false,
        };
        setDigest(normalized);
        if (normalized.aiGenerated) saveCachedDigest(normalized);
      } catch (e) {
        console.log("Daily AI briefing fallback used:", String(e));
        const fallback = buildLocalFallbackDigest(articles);
        setDigest(fallback);
        setErrorNote("خلاصه با الگوریتم محلی ساخته شد (اتصال لحظه‌ای به سرویس تحلیل برقرار نشد).");
      } finally {
        setLoading(false);
      }
    },
    [articles, candidates, dayKey],
  );

  useEffect(() => {
    loadDigest(false);
  }, [dayKey, articles.length > 0]);

  const todayFa = new Date().toLocaleDateString("fa-IR", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  const activeDigest = digest ?? (articles.length > 0 ? buildLocalFallbackDigest(articles) : null);

  const renderHighlightCard = (item: DailyDigestHighlight, index: number) => (
    <button
      key={`${item.region}-${item.articleId}-${index}`}
      type="button"
      onClick={() => onSelect(item.articleId)}
      className="group w-full text-right p-4 rounded-[var(--radius-lg)] bg-[var(--card)] border border-[var(--border-subtle)] hover:border-[var(--brand-400)] transition-colors cursor-pointer flex items-start gap-3"
    >
      <span
        className={`w-6 h-6 shrink-0 rounded-[var(--radius-sm)] text-[11px] font-semibold grid place-items-center tabular-nums mt-0.5 ${
          item.importance === "high"
            ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
            : "bg-[var(--background-muted)] text-[var(--foreground-muted)]"
        }`}
      >
        {(index + 1).toLocaleString("fa-IR")}
      </span>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 text-[11.5px] text-[var(--foreground-subtle)] mb-1">
          <span className="font-medium text-[var(--foreground-muted)] truncate">{item.source}</span>
          {item.category && (
            <>
              <span aria-hidden="true">·</span>
              <span className="truncate">{item.category.replace(/^بین‌الملل\s*—\s*/, "")}</span>
            </>
          )}
        </div>
        <div className="text-[14px] font-semibold text-[var(--foreground)] group-hover:text-[var(--brand-600)] dark:group-hover:text-[var(--brand-400)] leading-snug line-clamp-2 transition-colors">
          {item.title}
        </div>
        {item.summary && (
          <p className="text-xs text-[var(--foreground-muted)] leading-relaxed mt-1.5 line-clamp-2">
            {item.summary}
          </p>
        )}
      </div>
      <ChevronLeft className="w-4 h-4 text-[var(--foreground-subtle)] group-hover:-translate-x-0.5 transition-transform shrink-0 self-center" />
    </button>
  );

  return (
    <div
      data-testid="daily-digest-view"
      className="flex-1 overflow-y-auto bg-[var(--background)] text-[var(--foreground)]"
    >
      <div className="max-w-5xl mx-auto px-5 sm:px-8 py-6 space-y-6">
        {/* Editorial Header */}
        <header className="flex flex-wrap items-center gap-3 pb-4 border-b border-[var(--border-subtle)]">
          <div className="size-11 rounded-[var(--radius-lg)] bg-[var(--primary)] text-[var(--primary-foreground)] grid place-items-center shrink-0">
            <Sunrise className="w-5 h-5" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg font-display font-bold text-[var(--foreground)]">
                گزارش روزانه هوشمند
              </h2>
              {activeDigest?.aiGenerated && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[var(--radius-sm)] text-[11px] font-medium bg-[var(--accent)] text-[var(--accent-foreground)]">
                  <Sparkles className="w-3 h-3" /> تحلیل یکپارچه داخلی و جهان
                </span>
              )}
            </div>
            <div className="text-xs text-[var(--foreground-subtle)] mt-0.5 tabular-nums">
              {todayFa} · بررسی {candidates.domestic.length.toLocaleString("fa-IR")} خبر داخلی و{" "}
              {candidates.global.length.toLocaleString("fa-IR")} خبر بین‌الملل از{" "}
              {candidates.sourcesCount.toLocaleString("fa-IR")} منبع
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => loadDigest(true)}
              disabled={loading || articles.length === 0}
              data-testid="digest-regenerate-btn"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--radius-md)] text-xs font-medium bg-[var(--card)] border border-[var(--border-subtle)] hover:bg-[var(--background-muted)] text-[var(--foreground)] disabled:opacity-50 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-[var(--brand-500)]" : ""}`} />
              <span>{loading ? "در حال تحلیل…" : "بروزرسانی تحلیل روز"}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="بستن گزارش روزانه"
              className="p-2 rounded-[var(--radius-md)] hover:bg-[var(--background-muted)] text-[var(--foreground-muted)] hover:text-[var(--foreground)] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {errorNote && (
          <div className="px-3.5 py-2 rounded-[var(--radius-md)] bg-[var(--background-subtle)] border border-[var(--border-subtle)] text-xs text-[var(--foreground-muted)]">
            {errorNote}
          </div>
        )}

        {loading && !digest && (
          <div className="p-6 rounded-[var(--radius-lg)] bg-[var(--card)] border border-[var(--border-subtle)] space-y-3 animate-pulse">
            <div className="h-4 w-48 rounded bg-[var(--background-muted)]" />
            <div className="h-3.5 w-full rounded bg-[var(--background-muted)]" />
            <div className="h-3.5 w-5/6 rounded bg-[var(--background-muted)]" />
          </div>
        )}

        {activeDigest && (
          <>
            {/* Executive Overview Card */}
            <section className="p-5 rounded-[var(--radius-lg)] bg-[var(--background-subtle)] border border-[var(--border-subtle)] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--foreground)]">
                  <Newspaper className="w-4 h-4 text-[var(--brand-500)]" />
                  <span>تصویر کلان امروز</span>
                </div>
                <span
                  className={`text-[11px] px-2.5 py-0.5 rounded-[var(--radius-sm)] border font-medium ${MOOD_STYLES[activeDigest.mood].cls}`}
                >
                  {MOOD_STYLES[activeDigest.mood].label}
                </span>
              </div>

              <p className="text-[14.5px] leading-[1.85] text-[var(--foreground)]">
                {activeDigest.executiveOverview}
              </p>

              {activeDigest.keyThemes.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-[11px] text-[var(--foreground-subtle)] ml-1">محورهای اصلی:</span>
                  {activeDigest.keyThemes.map((themeLabel) => (
                    <span
                      key={themeLabel}
                      className="px-2.5 py-1 rounded-[var(--radius-sm)] bg-[var(--card)] border border-[var(--border-subtle)] text-xs text-[var(--foreground-muted)]"
                    >
                      {themeLabel}
                    </span>
                  ))}
                </div>
              )}

              {activeDigest.actionableTakeaway && (
                <div className="flex items-start gap-2 pt-3 border-t border-[var(--border-subtle)] text-xs text-[var(--foreground-muted)] leading-relaxed">
                  <Target className="w-4 h-4 text-[var(--brand-500)] shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-[var(--foreground)] font-semibold">نکتهٔ سردبیری: </strong>
                    {activeDigest.actionableTakeaway}
                  </span>
                </div>
              )}
            </section>

            {/* Dual Column Highlights: Domestic vs Global */}
            <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Domestic Iran Section */}
              <div className="space-y-3" data-testid="digest-domestic-section">
                <div className="flex items-center justify-between px-1">
                  <h3 className="text-sm font-display font-bold text-[var(--foreground)] flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-[var(--brand-500)]" />
                    <span>مهم‌ترین‌های ایران</span>
                  </h3>
                  <span className="text-[11px] text-[var(--foreground-subtle)] tabular-nums">
                    {activeDigest.domesticHighlights.length.toLocaleString("fa-IR")} تیتر منتخب
                  </span>
                </div>
                {activeDigest.domesticHighlights.length > 0 ? (
                  <div className="space-y-2.5">
                    {activeDigest.domesticHighlights.map((item, idx) => renderHighlightCard(item, idx))}
                  </div>
                ) : (
                  <div className="p-6 rounded-[var(--radius-lg)] bg-[var(--background-subtle)] border border-[var(--border-subtle)] text-xs text-[var(--foreground-subtle)] text-center">
                    هنوز خبر داخلی در جریان فعلی نیست.
                  </div>
                )}
              </div>

              {/* International Section */}
              <div className="space-y-3" data-testid="digest-global-section">
                <div className="flex items-center justify-between px-1">
                  <h3 className="text-sm font-display font-bold text-[var(--foreground)] flex items-center gap-2">
                    <Globe2 className="w-4 h-4 text-[var(--brand-500)]" />
                    <span>مهم‌ترین‌های جهان</span>
                  </h3>
                  <span className="text-[11px] text-[var(--foreground-subtle)] tabular-nums">
                    {activeDigest.globalHighlights.length.toLocaleString("fa-IR")} تیتر منتخب (فارسی)
                  </span>
                </div>
                {activeDigest.globalHighlights.length > 0 ? (
                  <div className="space-y-2.5">
                    {activeDigest.globalHighlights.map((item, idx) => renderHighlightCard(item, idx))}
                  </div>
                ) : (
                  <div className="p-6 rounded-[var(--radius-lg)] bg-[var(--background-subtle)] border border-[var(--border-subtle)] text-xs text-[var(--foreground-subtle)] text-center">
                    هنوز خبر بین‌المللی در جریان فعلی نیست.
                  </div>
                )}
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
