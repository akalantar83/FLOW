import { useMemo, useState } from "react";
import { X, Loader2, Search, Check, Globe2 } from "lucide-react";
import { SEED_FEEDS } from "../feedsData";
import { INTL_FEEDS } from "../internationalFeeds";
import { normalizeFeedUrlKey } from "../seedDirectory";
import { api } from "../api";
import { toFa } from "./mobile/utils/fa";

type Props = {
  open: boolean;
  onClose: () => void;
  onDone: () => void;
};

type CatalogItem = {
  url: string;
  name: string;
  category: string;
  groupLabel: string;
  subLabel: string;
  icon: string;
  scope: "domestic" | "international";
  searchText: string;
};

const CATEGORY_ICON: Record<string, string> = {
  "همه اخبار": "📰",
  "سیاسی": "🏛️",
  "اقتصاد": "💰",
  "ورزشی": "⚽",
  "ورزش": "⚽",
  "فرهنگ": "🎭",
  "اجتماعی": "👥",
  "بین‌الملل": "🌍",
  "فناوری": "💻",
  "علمی": "🔬",
  "سلامت": "🩺",
  "حوادث": "🚨",
};

function iconFor(cat: string) {
  for (const k of Object.keys(CATEGORY_ICON)) if (cat?.includes(k)) return CATEGORY_ICON[k];
  return "📡";
}

const UNIFIED_CATALOG: CatalogItem[] = (() => {
  const seen = new Set<string>();
  const out: CatalogItem[] = [];

  for (const f of SEED_FEEDS) {
    const k = normalizeFeedUrlKey(f.url);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    const cat = `داخلی · ${f.category}`;
    out.push({
      url: f.url,
      name: f.name,
      category: cat,
      groupLabel: cat,
      subLabel: `${f.category} · ${f.type}`,
      icon: iconFor(f.category),
      scope: "domestic",
      searchText: `${f.name} ${f.category} ${f.type} ${f.url} ایران داخلی`.toLowerCase(),
    });
  }

  for (const f of INTL_FEEDS) {
    const k = normalizeFeedUrlKey(f.url);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    const cat = `بین‌الملل · ${f.region || "بین‌المللی"}`;
    const displayName = f.nameFa || f.name;
    out.push({
      url: f.url,
      name: displayName,
      category: cat,
      groupLabel: cat,
      subLabel: `${f.countryName} · ${f.categoryFa}`,
      icon: f.flag || "🌐",
      scope: "international",
      searchText: `${f.name} ${f.nameFa} ${f.countryName} ${f.country} ${f.region} ${f.categoryFa} ${f.url} بین‌الملل`.toLowerCase(),
    });
  }
  return out;
})();

const GROUP_OPTIONS: { value: string; label: string; count: number }[] = (() => {
  const counts = new Map<string, number>();
  let domesticCount = 0;
  let intlCount = 0;
  for (const item of UNIFIED_CATALOG) {
    counts.set(item.groupLabel, (counts.get(item.groupLabel) ?? 0) + 1);
    if (item.scope === "domestic") domesticCount++;
    else intlCount++;
  }
  const opts: { value: string; label: string; count: number }[] = [
    { value: "all", label: "همه دسته‌ها و مناطق", count: UNIFIED_CATALOG.length },
    { value: "__domestic__", label: "منابع داخلی ایران", count: domesticCount },
    { value: "__international__", label: "منابع بین‌المللی و تخصصی", count: intlCount },
  ];
  for (const [label, count] of counts.entries()) {
    opts.push({ value: label, label, count });
  }
  return opts;
})();

export function AddFeedDialog({ open, onClose, onDone }: Props) {
  const [query, setQuery] = useState("");
  const [groupFilter, setGroupFilter] = useState("all");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [customUrl, setCustomUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [tab, setTab] = useState<"browse" | "custom">("browse");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return UNIFIED_CATALOG.filter((item) => {
      if (groupFilter === "__domestic__" && item.scope !== "domestic") return false;
      if (groupFilter === "__international__" && item.scope !== "international") return false;
      if (groupFilter !== "all" && groupFilter !== "__domestic__" && groupFilter !== "__international__" && item.groupLabel !== groupFilter) {
        return false;
      }
      if (!q) return true;
      return item.searchText.includes(q);
    });
  }, [query, groupFilter]);

  const grouped = useMemo(() => {
    const m = new Map<string, CatalogItem[]>();
    for (const item of filtered) {
      if (!m.has(item.groupLabel)) m.set(item.groupLabel, []);
      m.get(item.groupLabel)!.push(item);
    }
    return Array.from(m.entries());
  }, [filtered]);

  if (!open) return null;

  const toggle = (url: string) => {
    const next = new Set(selected);
    next.has(url) ? next.delete(url) : next.add(url);
    setSelected(next);
  };

  const selectAllFiltered = () => {
    const next = new Set(selected);
    filtered.forEach(f => next.add(f.url));
    setSelected(next);
  };

  const submitSelected = async () => {
    if (selected.size === 0) return;
    setLoading(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const toAdd = UNIFIED_CATALOG.filter(f => selected.has(f.url)).map(f => ({
        url: f.url,
        name: f.name,
        icon: f.icon,
        category: f.category,
      }));
      await api.bulkAdd(toAdd);
      setSelected(new Set());
      setStatusMsg(`${toFa(toAdd.length)} منبع با موفقیت افزوده شد`);
      onDone();
      onClose();
    } catch (e) {
      setErrorMsg(`خطا در افزودن منابع: ${String(e)}`);
    } finally {
      setLoading(false);
    }
  };

  const addAllFilteredOrCatalog = async () => {
    const items = filtered.length > 0 ? filtered : UNIFIED_CATALOG;
    setLoading(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const CHUNK = 120;
      const payload = items.map(f => ({ url: f.url, name: f.name, icon: f.icon, category: f.category }));
      for (let i = 0; i < payload.length; i += CHUNK) {
        await api.bulkAdd(payload.slice(i, i + CHUNK));
      }
      setStatusMsg(`${toFa(payload.length)} منبع با موفقیت افزوده شد`);
      onDone();
      onClose();
    } catch (e) {
      setErrorMsg(`خطا در افزودن کاتالوگ: ${String(e)}`);
    } finally {
      setLoading(false);
    }
  };

  const submitCustom = async () => {
    if (!customUrl.trim()) return;
    setLoading(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await api.addFeed(customUrl.trim());
      setCustomUrl("");
      onDone();
      onClose();
    } catch (e) {
      setErrorMsg(`خطا در افزودن نشانی: ${String(e)}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div onClick={e => e.stopPropagation()} className="bg-white dark:bg-slate-900 rounded-xl w-full max-w-4xl h-[82vh] flex flex-col shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between p-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Globe2 className="w-4 h-4 text-emerald-600" />
            <h3 className="font-semibold text-sm">افزودن خوراک و منابع خبری</h3>
          </div>
          <button onClick={onClose} aria-label="بستن" className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex border-b border-slate-200 dark:border-slate-800">
          <button onClick={() => setTab("browse")} className={`px-4 py-2 text-sm ${tab === "browse" ? "border-b-2 border-emerald-500 text-emerald-600 dark:text-emerald-400 font-medium" : "text-slate-500"}`}>
            کاتالوگ جامع منابع تأییدشده ({toFa(UNIFIED_CATALOG.length)})
          </button>
          <button onClick={() => setTab("custom")} className={`px-4 py-2 text-sm ${tab === "custom" ? "border-b-2 border-emerald-500 text-emerald-600 dark:text-emerald-400 font-medium" : "text-slate-500"}`}>
            افزودن نشانی دلخواه
          </button>
        </div>

        {errorMsg && (
          <div className="px-4 py-2 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs border-b border-rose-200 dark:border-rose-900">
            {errorMsg}
          </div>
        )}
        {statusMsg && (
          <div className="px-4 py-2 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 text-xs border-b border-emerald-200 dark:border-emerald-900">
            {statusMsg}
          </div>
        )}

        {tab === "browse" && (
          <>
            <div className="p-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2">
              <div className="flex-1 min-w-[200px] relative">
                <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  value={query}
                  onChange={e => setQuery(e.target.value)}
                  placeholder="جستجو در نام، کشور، منطقه یا دسته‌بندی..."
                  className="w-full bg-slate-100 dark:bg-slate-800 rounded-lg pr-9 pl-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <select
                value={groupFilter}
                onChange={e => setGroupFilter(e.target.value)}
                aria-label="فیلتر منطقه یا دسته"
                className="bg-slate-100 dark:bg-slate-800 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500 max-w-[230px]"
              >
                {GROUP_OPTIONS.map(opt => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label} ({toFa(opt.count)})
                  </option>
                ))}
              </select>
              <button onClick={selectAllFiltered} className="text-xs px-3 py-2 bg-slate-100 dark:bg-slate-800 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700">
                انتخاب نتایج ({toFa(filtered.length)})
              </button>
              <button onClick={addAllFilteredOrCatalog} disabled={loading || filtered.length === 0} className="text-xs px-3 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50">
                افزودن نتایج به منابع
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3">
              {grouped.map(([groupName, list]) => (
                <div key={groupName} className="mb-4">
                  <div className="px-2 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 sticky top-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-b border-slate-100 dark:border-slate-800/70 mb-1 flex items-center justify-between">
                    <span>{groupName}</span>
                    <span className="text-[11px] text-slate-400">{toFa(list.length)} منبع</span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                    {list.map((f, i) => {
                      const isSel = selected.has(f.url);
                      return (
                        <button
                          key={`${f.url}__${i}`}
                          onClick={() => toggle(f.url)}
                          className={`flex items-center gap-2 p-2 rounded-lg text-right text-sm border ${isSel ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400" : "border-slate-200/60 dark:border-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800"}`}
                        >
                          <div className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${isSel ? "bg-emerald-600 border-emerald-600" : "border-slate-300 dark:border-slate-600"}`}>
                            {isSel && <Check className="w-3 h-3 text-white" />}
                          </div>
                          <span className="shrink-0">{f.icon}</span>
                          <div className="flex-1 min-w-0">
                            <div className="truncate font-medium text-xs">{f.name}</div>
                            <div className="text-[11px] text-slate-500 truncate">{f.subLabel}</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
              {filtered.length === 0 && <div className="text-center text-slate-500 py-12">نتیجه‌ای یافت نشد</div>}
            </div>

            <div className="p-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2">
              <div className="flex-1 text-xs text-slate-500">{toFa(selected.size)} مورد انتخاب شده</div>
              <button
                onClick={submitSelected}
                disabled={loading || selected.size === 0}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg text-xs font-medium flex items-center gap-2"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                افزودن موارد انتخابی
              </button>
            </div>
          </>
        )}

        {tab === "custom" && (
          <div className="p-6 flex-1">
            <label className="text-sm text-slate-600 dark:text-slate-400 block mb-2">نشانی RSS یا وب‌سایت خبری را وارد کنید</label>
            <input
              dir="ltr"
              value={customUrl}
              onChange={e => setCustomUrl(e.target.value)}
              placeholder="https://example.com/feed.xml"
              className="w-full bg-slate-100 dark:bg-slate-800 rounded-lg px-3 py-2 text-sm mb-3 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <button
              onClick={submitCustom}
              disabled={loading || !customUrl.trim()}
              className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-lg py-2 flex items-center justify-center gap-2"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              افزودن
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
