import {
  Search, Rss, FileText, Star, Circle, Settings, Plus, TrendingUp, Bookmark, Tag, FileUp,
  ChevronDown, RefreshCw, AlertTriangle, Trash2, Network, Globe2, BarChart3, Sunrise,
  Command, Sparkles, Filter, Brain, NotebookPen, Clock, Pin, X, Wand2, Radar, Package,
  MonitorDot, Crosshair, Workflow, Columns3, PanelRightClose, PanelRightOpen, HelpCircle,
  Languages, CopyMinus,
} from "lucide-react";
import { useMemo, useState } from "react";
import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { ThemeToggle } from "./ThemeToggle";
import { type Topic, topicColorClasses } from "../topics";
import {
  useAutoTranslateTitles, getAutoTranslate, setAutoTranslate,
  useDedupeArticles, getDedupe, setDedupe,
} from "../translationCache";
import { SPRING_PILL, SPRING_TACTILE, EASE_OUT_EXPO } from "../motionChoreography";
import { partitionFeedCategories, sanitizeAdvancedToolsOpen } from "../sidebarPreferences";

export type SidebarFeed = { id: string; name: string; count: number; icon: string; category: string };
export type PinnedTopic = { topic: Topic; count: number; active: boolean };

type Props = {
  activeView: string;
  setActiveView: (v: string) => void;
  selectedFeed: string | null;
  setSelectedFeed: (id: string | null) => void;
  selectedCategory: string | null;
  setSelectedCategory: (c: string | null) => void;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  feeds: SidebarFeed[];
  onAddFeed: () => void;
  onRefresh: () => void;
  loading: boolean;
  totals: { all: number; unread: number; starred: number; saved: number };
  search: string;
  setSearch: (s: string) => void;
  lastRefresh: Date | null;
  feedStatus?: Record<string, { ok: boolean; error?: string }>;
  onOpenOpml?: () => void;
  onRemoveFeed?: (id: string) => void;
  onPruneFeeds?: () => void;
  pruning?: boolean;
  onOpenStats?: () => void;
  onOpenDigest?: () => void;
  onOpenPalette?: () => void;
  onOpenSourceHub?: () => void;
  onOpenSavedSearches?: () => void;
  onOpenKnowledge?: () => void;
  onOpenNotes?: () => void;
  onOpenTimeline?: () => void;
  onOpenStudio?: () => void;
  onOpenVisualFlow?: () => void;
  pinnedTopics?: PinnedTopic[];
  onToggleTopic?: (id: string) => void;
  onClearTopics?: () => void;
  onAddTopic?: () => void;
  socialUnread?: number;
  watchUnread?: number;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  activeWorkspaceTab?: "reader" | "editorial" | "visual_flow" | "graph";
};

export function Sidebar({
  activeView, setActiveView, selectedFeed, setSelectedFeed,
  selectedCategory = null, setSelectedCategory = () => {},
  theme, onToggleTheme, feeds, onAddFeed, onRefresh, loading,
  totals = { all: 0, unread: 0, starred: 0, saved: 0 },
  search = "", setSearch = () => {}, lastRefresh = null,
  feedStatus = {}, onOpenOpml = () => {}, onRemoveFeed, onPruneFeeds, pruning = false, onOpenHelp, onOpenRules,
  onOpenStats, onOpenDigest, onOpenPalette, onOpenSourceHub, onOpenSavedSearches, onOpenKnowledge, onOpenNotes, onOpenTimeline, onOpenStudio, onOpenVisualFlow,
  pinnedTopics = [], onToggleTopic, onClearTopics, onAddTopic, socialUnread = 0, watchUnread = 0,
  collapsed: controlledCollapsed, onToggleCollapse, activeWorkspaceTab,
}: Props & { onOpenHelp?: () => void; onOpenRules?: () => void }) {
  const [internalCollapsed, setInternalCollapsed] = useState(false);
  const isCollapsed = controlledCollapsed ?? internalCollapsed;
  const handleToggleCollapse = () => {
    if (onToggleCollapse) onToggleCollapse();
    else setInternalCollapsed(v => !v);
  };
  const [feedsOpen, setFeedsOpen] = useState(false);
  const [catsOpen, setCatsOpen] = useState(true);
  const [intlCatsOpen, setIntlCatsOpen] = useState(false);
  const [expandedCats, setExpandedCats] = useState<Set<string>>(new Set());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState<boolean>(() => {
    try { return sanitizeAdvancedToolsOpen(localStorage.getItem("kian.sidebar.advancedOpen")); } catch { return false; }
  });
  const toggleAdvancedOpen = () => {
    setAdvancedOpen(prev => {
      const next = !prev;
      try { localStorage.setItem("kian.sidebar.advancedOpen", next ? "1" : "0"); } catch {}
      return next;
    });
  };
  const autoTranslate = useAutoTranslateTitles();
  const dedupe = useDedupeArticles();
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());

  const toggleGroup = (id: string) => {
    setCollapsedGroups(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const primaryGroups = [
    {
      id: 'reading',
      label: 'خواندن و خلاصهٔ روز',
      icon: FileText,
      items: [
        { id: 'all', label: 'همه مقالات', icon: FileText, count: totals.all },
        { id: 'unread', label: 'خوانده نشده', icon: Circle, count: totals.unread },
        { id: 'digest', label: 'گزارش روزانه هوشمند', icon: Sunrise, count: null, action: onOpenDigest, testId: 'sidebar-open-digest' },
        { id: 'starred', label: 'نشان شده‌ها', icon: Star, count: totals.starred },
        { id: 'saved', label: 'ذخیره شده‌ها', icon: Bookmark, count: totals.saved },
      ],
    },
    {
      id: 'discover',
      label: 'کشف و جهان',
      icon: Globe2,
      items: [
        { id: 'international', label: 'اخبار بین‌الملل', icon: Globe2, count: null },
        { id: 'trending', label: 'پرطرفدارها', icon: TrendingUp, count: null },
        { id: 'tags', label: 'برچسب‌ها', icon: Tag, count: null },
      ],
    },
  ];

  const advancedItems = [
    { id: 'studio', label: 'میز کار تحریریه', icon: Columns3, count: null, action: onOpenStudio, testId: 'sidebar-open-studio-workspace' },
    { id: 'visual-flow', label: 'بوم بصری اتوماسیون', icon: Workflow, count: null, action: onOpenVisualFlow || onOpenStudio, testId: 'sidebar-open-visual-flow' },
    { id: 'graph', label: 'نقشهٔ رسانه‌ای', icon: Network, count: null },
    { id: 'room', label: 'اتاق رصد رسانه‌ای', icon: MonitorDot, count: null },
    { id: 'social', label: 'رصد اجتماعی', icon: Radar, count: null, badge: socialUnread || null },
    { id: 'watch', label: 'رصد تغییرات صفحه', icon: Crosshair, count: null, badge: watchUnread || null },
    { id: 'newspack', label: 'بسته‌های خبری سفارشی', icon: Package, count: null },
    { id: 'stats', label: 'داشبورد آمار', icon: BarChart3, count: null, action: onOpenStats },
    { id: 'source-hub', label: 'منبع‌یاب چندپلتفرمی', icon: Sparkles, count: null, action: onOpenSourceHub },
    { id: 'saved-searches', label: 'فیلترهای ذخیره‌شده', icon: Filter, count: null, action: onOpenSavedSearches },
    { id: 'knowledge', label: 'موتور دانش', icon: Brain, count: null, action: onOpenKnowledge },
    { id: 'notes', label: 'یادداشت‌ها', icon: NotebookPen, count: null, action: onOpenNotes },
    { id: 'timeline', label: 'خط زمانی موضوع', icon: Clock, count: null, action: onOpenTimeline },
  ];

  const grouped = useMemo(() => {
    const m = new Map<string, SidebarFeed[]>();
    for (const f of feeds) {
      const k = f.category || 'سایر';
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(f);
    }
    return Array.from(m.entries()).sort((a, b) => b[1].length - a[1].length);
  }, [feeds]);
  const { domestic: domesticCategories, international: intlCategories } = useMemo(
    () => partitionFeedCategories(grouped),
    [grouped],
  );

  const toggleCat = (name: string) => {
    const next = new Set(expandedCats);
    next.has(name) ? next.delete(name) : next.add(name);
    setExpandedCats(next);
  };

  return (
    <aside
      data-testid="app-sidebar"
      data-collapsed={isCollapsed ? "true" : "false"}
      className={`${
        isCollapsed ? "w-[68px]" : "w-[280px] max-w-[85vw]"
      } shrink-0 bg-[var(--background-subtle)] border-l border-[var(--border-subtle)] flex flex-col h-full transition-[width] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] overflow-x-hidden select-none`}
    >
      {/* Top Brand + Account + Search */}
      <div className={`${isCollapsed ? "p-2.5 space-y-2.5 flex flex-col items-center" : "px-4 pt-4 pb-3.5"} border-b border-[var(--border-subtle)]`}>
        {isCollapsed ? (
          <>
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              transition={SPRING_TACTILE}
              onClick={handleToggleCollapse}
              data-testid="sidebar-collapse-toggle"
              aria-expanded={false}
              aria-label="باز کردن نوار کناری"
              title="باز کردن نوار کناری"
              className="size-9 grid place-items-center rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--card)] hover:bg-[var(--background-muted)] text-[var(--foreground-muted)] hover:text-[var(--foreground)] transition-colors cursor-pointer"
            >
              <PanelRightOpen className="w-4 h-4" />
            </motion.button>
            <div
              title="FLOW — کیان"
              className="size-9 rounded-[var(--radius-md)] bg-[var(--primary)] text-[var(--primary-foreground)] flex items-center justify-center text-sm font-bold font-display"
            >
              ک
            </div>
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={() => handleToggleCollapse()}
              aria-label="جستجو در مقالات"
              title="جستجو در مقالات (باز کردن نوار کناری)"
              className="size-9 grid place-items-center rounded-[var(--radius-md)] hover:bg-[var(--background-muted)] text-[var(--foreground-muted)] hover:text-[var(--foreground)] transition-colors cursor-pointer"
            >
              <Search className="w-4 h-4" />
            </motion.button>
            {onOpenPalette && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.92 }}
                onClick={onOpenPalette}
                aria-label="پنل دستورات"
                title="پنل دستورات (Ctrl K)"
                className="size-9 grid place-items-center rounded-[var(--radius-md)] hover:bg-[var(--background-muted)] text-[var(--foreground-muted)] hover:text-[var(--foreground)] transition-colors cursor-pointer"
              >
                <Command className="w-4 h-4" />
              </motion.button>
            )}
          </>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2 mb-3.5">
              <div className="flex items-baseline gap-2">
                <span className="text-[21px] font-bold tracking-tight font-display text-[var(--foreground)]">FLOW</span>
                <span className="text-xs text-[var(--foreground-subtle)] font-medium">کیان</span>
              </div>
              <div className="flex items-center gap-1">
                <ThemeToggle theme={theme} onToggle={onToggleTheme} />
                <div className="relative">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.92 }}
                    onClick={() => setSettingsOpen(o => !o)}
                    aria-label="تنظیمات"
                    title="تنظیمات"
                    className={`size-8 grid place-items-center rounded-[var(--radius-md)] transition-colors cursor-pointer ${
                      settingsOpen
                        ? "bg-[var(--background-muted)] text-[var(--foreground)]"
                        : "text-[var(--foreground-muted)] hover:bg-[var(--background-muted)] hover:text-[var(--foreground)]"
                    }`}
                  >
                    <Settings className="w-4 h-4" />
                  </motion.button>
                  <AnimatePresence>
                    {settingsOpen && (
                      <>
                        <div className="fixed inset-0 z-40" onClick={() => setSettingsOpen(false)} />
                        <motion.div
                          initial={{ opacity: 0, scale: 0.95, y: -6 }}
                          animate={{ opacity: 1, scale: 1, y: 0 }}
                          exit={{ opacity: 0, scale: 0.96, y: -4 }}
                          transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
                          className="absolute left-0 top-full mt-2 z-50 w-72 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--popover)] text-[var(--popover-foreground)] shadow-[var(--shadow-xl)] p-3 origin-top-left"
                          dir="rtl"
                        >
                          <div className="flex items-center justify-between mb-2 pb-2 border-b border-[var(--border-subtle)]">
                            <span className="text-xs font-semibold text-[var(--foreground)]">تنظیمات خواندن و هوش مصنوعی</span>
                            <button
                              type="button"
                              onClick={() => setSettingsOpen(false)}
                              aria-label="بستن تنظیمات"
                              className="p-1 rounded-md hover:bg-[var(--background-muted)] text-[var(--foreground-subtle)]"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => setAutoTranslate(!getAutoTranslate())}
                            className="w-full flex items-center gap-3 p-2 rounded-[var(--radius-md)] hover:bg-[var(--background-muted)] text-right transition-colors cursor-pointer"
                          >
                            <span className="shrink-0 w-8 h-8 rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-foreground)] grid place-items-center">
                              <Languages className="w-4 h-4" />
                            </span>
                            <span className="flex-1 min-w-0">
                              <span className="block text-xs font-semibold text-[var(--foreground)]">ترجمهٔ خودکار تیتر و خلاصه</span>
                              <span className="block text-[11px] text-[var(--foreground-subtle)] leading-tight">نمایش فارسی خبرهای بین‌المللی</span>
                            </span>
                            <span className={`shrink-0 w-9 h-5 rounded-full transition-colors relative ${autoTranslate ? "bg-[var(--brand-500)]" : "bg-[var(--border)]"}`}>
                              <span className={`absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-white shadow-xs transition-transform duration-200 ${autoTranslate ? "-translate-x-4" : ""}`} />
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setDedupe(!getDedupe())}
                            className="w-full flex items-center gap-3 p-2 mt-1 rounded-[var(--radius-md)] hover:bg-[var(--background-muted)] text-right transition-colors cursor-pointer"
                          >
                            <span className="shrink-0 w-8 h-8 rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-foreground)] grid place-items-center">
                              <CopyMinus className="w-4 h-4" />
                            </span>
                            <span className="flex-1 min-w-0">
                              <span className="block text-xs font-semibold text-[var(--foreground)]">ادغام خبرهای تکراری</span>
                              <span className="block text-[11px] text-[var(--foreground-subtle)] leading-tight">تجمیع تیترهای مشابه از منابع مختلف</span>
                            </span>
                            <span className={`shrink-0 w-9 h-5 rounded-full transition-colors relative ${dedupe ? "bg-[var(--brand-500)]" : "bg-[var(--border)]"}`}>
                              <span className={`absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-white shadow-xs transition-transform duration-200 ${dedupe ? "-translate-x-4" : ""}`} />
                            </span>
                          </button>
                        </motion.div>
                      </>
                    )}
                  </AnimatePresence>
                </div>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.92 }}
                  onClick={handleToggleCollapse}
                  data-testid="sidebar-collapse-toggle"
                  aria-expanded={true}
                  aria-label="جمع کردن نوار کناری"
                  title="جمع کردن نوار کناری"
                  className="hidden md:grid size-8 place-items-center rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--card)] hover:bg-[var(--background-muted)] text-[var(--foreground-muted)] hover:text-[var(--foreground)] transition-colors cursor-pointer"
                >
                  <PanelRightClose className="w-4 h-4" />
                </motion.button>
              </div>
            </div>

            {/* Search Input + Command Palette Trigger */}
            <div className="relative group">
              <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[var(--foreground-subtle)] group-focus-within:text-[var(--brand-500)] transition-colors pointer-events-none" />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                type="text"
                data-search-input
                placeholder="جستجوی معنایی مقالات… ( / )"
                className="w-full bg-[var(--card)] border border-[var(--border-subtle)] focus:border-[var(--brand-500)] rounded-[var(--radius-md)] py-2 pr-8.5 pl-8 text-xs text-[var(--foreground)] placeholder:text-[var(--foreground-subtle)] focus:outline-none focus:ring-2 focus:ring-[var(--ring)] transition-all"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="پاک کردن جستجو"
                  className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--foreground-subtle)] hover:text-[var(--foreground)]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {onOpenPalette && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.985 }}
                onClick={onOpenPalette}
                className="mt-2 w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[var(--radius-md)] bg-[var(--card)]/70 hover:bg-[var(--card)] border border-[var(--border-subtle)] hover:border-[var(--border)] text-xs text-[var(--foreground-muted)] hover:text-[var(--foreground)] transition-colors cursor-pointer"
              >
                <Command className="w-3.5 h-3.5 text-[var(--foreground-subtle)]" />
                <span className="flex-1 text-right">فرمان‌ها و پرش سریع</span>
                <kbd className="text-[10px] font-mono text-[var(--foreground-subtle)] bg-[var(--background-muted)] rounded px-1.5 py-0.5">Ctrl K</kbd>
              </motion.button>
            )}
          </>
        )}
      </div>

      {/* Scrollable Navigation Body */}
      <LayoutGroup id="sidebar-nav">
        <div className={`flex-1 overflow-y-auto overflow-x-hidden ${isCollapsed ? "p-2 space-y-2" : "px-3 py-3"}`}>
          <nav className={isCollapsed ? "flex flex-col items-center gap-1" : "mb-4 space-y-3.5"}>
            {primaryGroups.map((group, gIdx) => {
              const GroupIcon = group.icon;
              const collapsed = collapsedGroups.has(group.id);
              const groupBadge = group.items.reduce((s, it) => s + (Number((it as any).badge) || 0), 0);

              if (isCollapsed) {
                return (
                  <div
                    key={group.id}
                    className={`w-full flex flex-col items-center gap-1 ${
                      gIdx > 0 ? "pt-2 mt-1 border-t border-[var(--border-subtle)]" : ""
                    }`}
                  >
                    {group.items.map(item => {
                      const Icon = item.icon;
                      const active =
                        (!activeWorkspaceTab || activeWorkspaceTab === "reader") && activeView === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          data-testid={(item as any).testId}
                          title={item.count !== null && item.count !== undefined ? `${item.label} (${item.count})` : item.label}
                          aria-label={item.label}
                          aria-current={active ? "page" : undefined}
                          onClick={() => {
                            if ((item as any).action) { (item as any).action(); return; }
                            setActiveView(item.id); setSelectedFeed(null); setSelectedCategory(null);
                          }}
                          className={`relative size-10 grid place-items-center rounded-[var(--radius-md)] transition-colors cursor-pointer ${
                            active
                              ? "text-[var(--accent-foreground)] font-semibold"
                              : "text-[var(--foreground-muted)] hover:text-[var(--foreground)] hover:bg-[var(--background-muted)]"
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="sidebar-collapsed-pill"
                              transition={SPRING_PILL}
                              className="absolute inset-0 rounded-[var(--radius-md)] bg-[var(--accent)] -z-0"
                            />
                          )}
                          <Icon className="w-4 h-4 relative z-10" />
                        </button>
                      );
                    })}
                  </div>
                );
              }

              return (
                <div key={group.id}>
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.id)}
                    aria-expanded={!collapsed}
                    className="w-full flex items-center gap-2 px-2.5 py-1 rounded-[var(--radius-sm)] text-[var(--foreground-subtle)] hover:text-[var(--foreground)] transition-colors cursor-pointer"
                  >
                    <motion.span
                      animate={{ rotate: collapsed ? 90 : 0 }}
                      transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
                      className="grid place-items-center"
                    >
                      <ChevronDown className="w-3 h-3" />
                    </motion.span>
                    <GroupIcon className="w-3.5 h-3.5 opacity-75" />
                    <span className="flex-1 text-right text-[11.5px] font-semibold">{group.label}</span>
                    {collapsed && groupBadge > 0 && (
                      <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                        {groupBadge.toLocaleString("fa-IR")}
                      </span>
                    )}
                    <span className="text-[11px] text-[var(--foreground-subtle)] tabular-nums opacity-70">
                      {group.items.length.toLocaleString("fa-IR")}
                    </span>
                  </button>

                  <AnimatePresence initial={false}>
                    {!collapsed && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                        className="overflow-hidden"
                      >
                        <div className="space-y-0.5 mt-1">
                          {group.items.map(item => {
                            const Icon = item.icon;
                            const active =
                              (!activeWorkspaceTab || activeWorkspaceTab === "reader") && activeView === item.id;
                            return (
                              <button
                                key={item.id}
                                type="button"
                                data-testid={(item as any).testId}
                                aria-current={active ? "page" : undefined}
                                onClick={() => {
                                  if ((item as any).action) { (item as any).action(); return; }
                                  setActiveView(item.id); setSelectedFeed(null); setSelectedCategory(null);
                                }}
                                className={`group relative w-full flex items-center gap-2.5 px-3 py-1.5 rounded-[var(--radius-md)] text-right transition-colors cursor-pointer ${
                                  active
                                    ? "text-[var(--accent-foreground)] font-semibold"
                                    : "text-[var(--foreground-muted)] hover:text-[var(--foreground)] hover:bg-[var(--background-muted)]/65"
                                }`}
                              >
                                {active && (
                                  <motion.span
                                    layoutId="sidebar-expanded-pill"
                                    transition={SPRING_PILL}
                                    className="absolute inset-0 rounded-[var(--radius-md)] bg-[var(--accent)] border border-[var(--brand-300)]/40 dark:border-[var(--brand-400)]/25"
                                  />
                                )}
                                <Icon className={`w-4 h-4 shrink-0 relative z-10 transition-transform duration-150 group-hover:-translate-x-0.5 ${active ? "text-[var(--brand-700)] dark:text-[var(--brand-300)]" : "opacity-80"}`} />
                                <span className="flex-1 text-[13px] truncate relative z-10">{item.label}</span>
                                {item.count !== null && item.count !== undefined && (
                                  <span className={`relative z-10 text-[11.5px] tabular-nums ${active ? "font-semibold opacity-90" : "text-[var(--foreground-subtle)]"}`}>
                                    {item.count.toLocaleString("fa-IR")}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}

            {/* Secondary & Power Tools — cleanly collapsed by default */}
            {isCollapsed ? (
              <div className="w-full flex flex-col items-center gap-1 pt-2 mt-1 border-t border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => onOpenStudio?.()}
                  data-testid="sidebar-open-studio-workspace"
                  aria-label="میز کار تحریریه"
                  title="میز کار تحریریه"
                  className={`size-10 grid place-items-center rounded-[var(--radius-md)] transition-colors cursor-pointer ${
                    activeWorkspaceTab === "editorial"
                      ? "bg-[var(--accent)] text-[var(--accent-foreground)]"
                      : "text-[var(--foreground-muted)] hover:text-[var(--foreground)] hover:bg-[var(--background-muted)]"
                  }`}
                >
                  <Columns3 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => (onOpenVisualFlow ? onOpenVisualFlow() : onOpenStudio?.())}
                  data-testid="sidebar-open-visual-flow"
                  aria-label="بوم بصری اتوماسیون"
                  title="بوم بصری اتوماسیون"
                  className={`size-10 grid place-items-center rounded-[var(--radius-md)] transition-colors cursor-pointer ${
                    activeWorkspaceTab === "visual_flow"
                      ? "bg-[var(--accent)] text-[var(--accent-foreground)]"
                      : "text-[var(--foreground-muted)] hover:text-[var(--foreground)] hover:bg-[var(--background-muted)]"
                  }`}
                >
                  <Workflow className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="pt-2 border-t border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={toggleAdvancedOpen}
                  aria-expanded={advancedOpen}
                  data-testid="sidebar-advanced-toggle"
                  className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[var(--radius-sm)] text-[var(--foreground-subtle)] hover:text-[var(--foreground)] transition-colors cursor-pointer"
                >
                  <motion.span
                    animate={{ rotate: advancedOpen ? 0 : 90 }}
                    transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
                    className="grid place-items-center"
                  >
                    <ChevronDown className="w-3 h-3" />
                  </motion.span>
                  <Wand2 className="w-3.5 h-3.5 opacity-75" />
                  <span className="flex-1 text-right text-[11.5px] font-semibold">ابزارهای پیشرفته و استودیو</span>
                  {!advancedOpen && (socialUnread + watchUnread) > 0 && (
                    <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                      {(socialUnread + watchUnread).toLocaleString("fa-IR")}
                    </span>
                  )}
                  <span className="text-[11px] text-[var(--foreground-subtle)] tabular-nums opacity-70">
                    {advancedItems.length.toLocaleString("fa-IR")}
                  </span>
                </button>

                <AnimatePresence initial={false}>
                  {advancedOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                      className="overflow-hidden"
                    >
                      <div className="space-y-0.5 mt-1">
                        {advancedItems.map(item => {
                          const Icon = item.icon;
                          const active =
                            (item.id === "studio" && activeWorkspaceTab === "editorial") ||
                            (item.id === "visual-flow" && activeWorkspaceTab === "visual_flow") ||
                            (item.id === "graph" && activeWorkspaceTab === "graph") ||
                            ((!activeWorkspaceTab || activeWorkspaceTab === "reader") && activeView === item.id);
                          return (
                            <button
                              key={item.id}
                              type="button"
                              data-testid={(item as any).testId}
                              aria-current={active ? "page" : undefined}
                              onClick={() => {
                                if ((item as any).action) { (item as any).action(); return; }
                                setActiveView(item.id); setSelectedFeed(null); setSelectedCategory(null);
                              }}
                              className={`group relative w-full flex items-center gap-2.5 px-3 py-1.5 rounded-[var(--radius-md)] text-right transition-colors cursor-pointer ${
                                active
                                  ? "text-[var(--accent-foreground)] font-semibold"
                                  : "text-[var(--foreground-muted)] hover:text-[var(--foreground)] hover:bg-[var(--background-muted)]/65"
                              }`}
                            >
                              {active && (
                                <motion.span
                                  layoutId="sidebar-expanded-pill"
                                  transition={SPRING_PILL}
                                  className="absolute inset-0 rounded-[var(--radius-md)] bg-[var(--accent)] border border-[var(--brand-300)]/40 dark:border-[var(--brand-400)]/25"
                                />
                              )}
                              <Icon className={`w-4 h-4 shrink-0 relative z-10 transition-transform duration-150 group-hover:-translate-x-0.5 ${active ? "text-[var(--brand-700)] dark:text-[var(--brand-300)]" : "opacity-80"}`} />
                              <span className="flex-1 text-[12.5px] truncate relative z-10">{item.label}</span>
                              {(item as any).badge ? (
                                <span className="relative z-10 text-[11px] font-semibold text-rose-600 dark:text-rose-400 tabular-nums">
                                  {(item as any).badge.toLocaleString("fa-IR")} جدید
                                </span>
                              ) : null}
                            </button>
                          );
                        })}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}
          </nav>

          {/* Pinned Topics */}
          {!isCollapsed && pinnedTopics.length > 0 && (
            <div className="mb-4 pt-3 border-t border-[var(--border-subtle)]">
              <div className="flex items-center gap-1.5 px-2.5 py-1 text-[var(--foreground-subtle)] text-[11.5px] font-semibold">
                <Pin className="w-3 h-3" />
                <span className="flex-1 text-right">موضوعات سنجاق‌شده</span>
                {pinnedTopics.some(p => p.active) && onClearTopics && (
                  <button type="button" onClick={onClearTopics} title="پاک کردن همه" className="p-0.5 hover:bg-[var(--background-muted)] rounded">
                    <X className="w-3 h-3" />
                  </button>
                )}
                {onAddTopic && (
                  <button type="button" onClick={onAddTopic} title="موضوع سفارشی" className="p-0.5 hover:bg-[var(--background-muted)] rounded">
                    <Plus className="w-3 h-3" />
                  </button>
                )}
              </div>
              <div className="space-y-0.5 mt-1">
                {pinnedTopics.map(({ topic, count, active }) => {
                  const cls = topicColorClasses(topic.color);
                  return (
                    <button
                      key={topic.id}
                      type="button"
                      onClick={() => onToggleTopic?.(topic.id)}
                      disabled={count === 0 && !active}
                      className={`w-full flex items-center gap-2 px-3 py-1.5 rounded-[var(--radius-md)] text-right text-xs transition cursor-pointer ${
                        active
                          ? `${cls.chip} ring-1 ${cls.ring}`
                          : count === 0
                            ? "opacity-50 cursor-not-allowed"
                            : "hover:bg-[var(--background-muted)]"
                      }`}
                    >
                      <span>{topic.icon}</span>
                      <span className="flex-1 truncate">{topic.name}</span>
                      <span className="text-[11px] tabular-nums opacity-75">
                        {count.toLocaleString("fa-IR")}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Categories & Feeds */}
          {isCollapsed ? (
            <div className="pt-2 mt-2 border-t border-[var(--border-subtle)] flex flex-col items-center gap-1">
              <button
                type="button"
                onClick={handleToggleCollapse}
                title={`همه خوراک‌ها (${feeds.length})`}
                aria-label="نمایش دسته‌بندی‌ها و خوراک‌ها"
                className="size-10 grid place-items-center rounded-[var(--radius-md)] text-[var(--foreground-muted)] hover:text-[var(--foreground)] hover:bg-[var(--background-muted)] transition-colors cursor-pointer"
              >
                <Rss className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onRefresh}
                title="بروزرسانی خوراک‌ها"
                aria-label="بروزرسانی خوراک‌ها"
                className="size-10 grid place-items-center rounded-[var(--radius-md)] text-[var(--foreground-muted)] hover:text-[var(--foreground)] hover:bg-[var(--background-muted)] transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={onAddFeed}
                title="افزودن خوراک"
                aria-label="افزودن خوراک"
                className="size-10 grid place-items-center rounded-[var(--radius-md)] text-[var(--foreground-muted)] hover:text-[var(--foreground)] hover:bg-[var(--background-muted)] transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="pt-3 border-t border-[var(--border-subtle)] space-y-3">
              {/* Categories */}
              <div>
                <button
                  type="button"
                  onClick={() => setCatsOpen(!catsOpen)}
                  aria-expanded={catsOpen}
                  className="w-full flex items-center gap-2 px-2.5 py-1 text-[var(--foreground-subtle)] hover:text-[var(--foreground)] text-[11.5px] font-semibold rounded-[var(--radius-sm)] transition-colors cursor-pointer"
                >
                  <motion.span
                    animate={{ rotate: catsOpen ? 0 : 90 }}
                    transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
                  >
                    <ChevronDown className="w-3 h-3" />
                  </motion.span>
                  <span className="flex-1 text-right">دسته‌بندی‌ها</span>
                  <span className="text-[11px] tabular-nums opacity-70">{grouped.length.toLocaleString("fa-IR")}</span>
                </button>
                <AnimatePresence initial={false}>
                  {catsOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                      className="overflow-hidden"
                    >
                      <div className="space-y-0.5 mt-1">
                        {domesticCategories.map(([cat, list]) => {
                          const unread = list.reduce((s, f) => s + f.count, 0);
                          const expanded = expandedCats.has(cat);
                          const catActive = selectedCategory === cat && activeView === 'category';
                          return (
                            <div key={cat}>
                              <div className="flex items-center gap-0.5">
                                <button
                                  type="button"
                                  onClick={() => toggleCat(cat)}
                                  aria-label={`باز کردن دسته ${cat}`}
                                  className="p-1 text-[var(--foreground-subtle)] hover:text-[var(--foreground)] rounded cursor-pointer"
                                >
                                  <motion.span
                                    animate={{ rotate: expanded ? 0 : 90 }}
                                    transition={{ duration: 0.15 }}
                                    className="block"
                                  >
                                    <ChevronDown className="w-3 h-3" />
                                  </motion.span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => { setActiveView('category'); setSelectedCategory(cat); setSelectedFeed(null); }}
                                  className={`flex-1 flex items-center gap-2 px-2 py-1.5 rounded-[var(--radius-md)] text-right text-[12.5px] transition-colors cursor-pointer ${
                                    catActive
                                      ? "bg-[var(--accent)] text-[var(--accent-foreground)] font-semibold"
                                      : "text-[var(--foreground-muted)] hover:text-[var(--foreground)] hover:bg-[var(--background-muted)]/60"
                                  }`}
                                >
                                  <span className="flex-1 truncate">{cat}</span>
                                  <span className="text-[11px] text-[var(--foreground-subtle)] tabular-nums">
                                    {unread > 0 ? unread.toLocaleString("fa-IR") : list.length.toLocaleString("fa-IR")}
                                  </span>
                                </button>
                              </div>
                              <AnimatePresence initial={false}>
                                {expanded && (
                                  <motion.div
                                    initial={{ height: 0, opacity: 0 }}
                                    animate={{ height: "auto", opacity: 1 }}
                                    exit={{ height: 0, opacity: 0 }}
                                    transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
                                    className="mr-5 pr-2 border-r border-[var(--border-subtle)] space-y-0.5 mt-0.5 overflow-hidden"
                                  >
                                    {list.map(feed => {
                                      const st = feedStatus[feed.id];
                                      const broken = st && st.ok === false;
                                      return (
                                        <div key={feed.id} className="group flex items-center gap-1">
                                          <button
                                            type="button"
                                            onClick={() => { setSelectedFeed(feed.id); setActiveView('feed'); setSelectedCategory(null); }}
                                            className={`flex-1 flex items-center gap-2 px-2 py-1 rounded-[var(--radius-sm)] text-right text-xs transition-colors cursor-pointer ${
                                              selectedFeed === feed.id
                                                ? "bg-[var(--accent)] text-[var(--accent-foreground)] font-medium"
                                                : "text-[var(--foreground-muted)] hover:bg-[var(--background-muted)]"
                                            }`}
                                          >
                                            <span className="text-xs">{feed.icon}</span>
                                            <span className={`flex-1 truncate ${broken ? 'text-rose-500' : ''}`}>{feed.name}</span>
                                            {broken && <AlertTriangle className="w-3 h-3 text-rose-500" title={st.error || 'خطا در دریافت'} />}
                                            {feed.count > 0 && <span className="text-[11px] text-[var(--foreground-subtle)] tabular-nums">{feed.count.toLocaleString("fa-IR")}</span>}
                                          </button>
                                          {onRemoveFeed && (
                                            <button
                                              type="button"
                                              onClick={() => onRemoveFeed(feed.id)}
                                              aria-label={`حذف ${feed.name}`}
                                              className="opacity-0 group-hover:opacity-100 p-1 text-[var(--foreground-subtle)] hover:text-rose-500 transition-opacity"
                                            >
                                              <Trash2 className="w-3 h-3" />
                                            </button>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </motion.div>
                                )}
                              </AnimatePresence>
                            </div>
                          );
                        })}

                        {intlCategories.length > 0 && (
                          <div className="pt-1.5 mt-1 border-t border-[var(--border-subtle)]/60">
                            <button
                              type="button"
                              onClick={() => setIntlCatsOpen(v => !v)}
                              aria-expanded={intlCatsOpen}
                              className="w-full flex items-center gap-2 px-2 py-1.5 rounded-[var(--radius-md)] text-right text-[12px] text-[var(--foreground-subtle)] hover:text-[var(--foreground)] hover:bg-[var(--background-muted)]/60 transition-colors cursor-pointer"
                            >
                              <motion.span
                                animate={{ rotate: intlCatsOpen ? 0 : 90 }}
                                transition={{ duration: 0.15 }}
                                className="block"
                              >
                                <ChevronDown className="w-3 h-3" />
                              </motion.span>
                              <Globe2 className="w-3.5 h-3.5 opacity-75" />
                              <span className="flex-1 truncate">منابع بین‌الملل ({intlCategories.length.toLocaleString("fa-IR")} منطقه)</span>
                            </button>
                            <AnimatePresence initial={false}>
                              {intlCatsOpen && (
                                <motion.div
                                  initial={{ height: 0, opacity: 0 }}
                                  animate={{ height: "auto", opacity: 1 }}
                                  exit={{ height: 0, opacity: 0 }}
                                  transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
                                  className="mr-3 pr-2 border-r border-[var(--border-subtle)] space-y-0.5 mt-0.5 overflow-hidden"
                                >
                                  {intlCategories.map(([cat, list]) => {
                                    const unread = list.reduce((s, f) => s + f.count, 0);
                                    const catActive = selectedCategory === cat && activeView === 'category';
                                    return (
                                      <button
                                        key={cat}
                                        type="button"
                                        onClick={() => { setActiveView('category'); setSelectedCategory(cat); setSelectedFeed(null); }}
                                        className={`w-full flex items-center gap-2 px-2 py-1 rounded-[var(--radius-sm)] text-right text-xs transition-colors cursor-pointer ${
                                          catActive
                                            ? "bg-[var(--accent)] text-[var(--accent-foreground)] font-semibold"
                                            : "text-[var(--foreground-muted)] hover:text-[var(--foreground)] hover:bg-[var(--background-muted)]/60"
                                        }`}
                                      >
                                        <span className="flex-1 truncate">{cat.replace(/^بین‌الملل\s*—\s*/, "")}</span>
                                        <span className="text-[11px] text-[var(--foreground-subtle)] tabular-nums">
                                          {unread > 0 ? unread.toLocaleString("fa-IR") : list.length.toLocaleString("fa-IR")}
                                        </span>
                                      </button>
                                    );
                                  })}
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* All Feeds */}
              <div>
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => setFeedsOpen(!feedsOpen)}
                    aria-expanded={feedsOpen}
                    className="flex-1 flex items-center gap-2 px-2.5 py-1 text-[var(--foreground-subtle)] hover:text-[var(--foreground)] text-[11.5px] font-semibold rounded-[var(--radius-sm)] transition-colors cursor-pointer"
                  >
                    <motion.span
                      animate={{ rotate: feedsOpen ? 0 : 90 }}
                      transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
                    >
                      <ChevronDown className="w-3 h-3" />
                    </motion.span>
                    <Rss className="w-3 h-3 opacity-75" />
                    <span className="flex-1 text-right">همه خوراک‌ها</span>
                    <span className="text-[11px] tabular-nums opacity-70">{feeds.length.toLocaleString("fa-IR")}</span>
                  </button>
                  <button type="button" onClick={onRefresh} aria-label="بروزرسانی خوراک‌ها" className="p-1.5 text-[var(--foreground-subtle)] hover:text-[var(--foreground)] hover:bg-[var(--background-muted)] rounded-[var(--radius-sm)] cursor-pointer" title="بروزرسانی">
                    <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
                  </button>
                  {onPruneFeeds && (
                    <button
                      type="button"
                      onClick={onPruneFeeds}
                      disabled={pruning}
                      aria-label="بررسی سلامت خوراک‌ها"
                      className="p-1.5 text-[var(--foreground-subtle)] hover:text-[var(--foreground)] hover:bg-[var(--background-muted)] rounded-[var(--radius-sm)] disabled:opacity-50 cursor-pointer"
                      title="بررسی سلامت و حذف خوراک‌های خراب"
                    >
                      <Wand2 className={`w-3 h-3 ${pruning ? 'animate-spin text-[var(--brand-500)]' : ''}`} />
                    </button>
                  )}
                  <button type="button" onClick={onAddFeed} aria-label="افزودن خوراک جدید" className="p-1.5 text-[var(--foreground-subtle)] hover:text-[var(--foreground)] hover:bg-[var(--background-muted)] rounded-[var(--radius-sm)] cursor-pointer" title="افزودن خوراک">
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
                <AnimatePresence initial={false}>
                  {feedsOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                      className="overflow-hidden"
                    >
                      <div className="space-y-0.5 mt-1 max-h-56 overflow-y-auto">
                        {feeds.length === 0 && (
                          <div className="px-3 py-2 text-xs text-[var(--foreground-subtle)]">هنوز خوراکی اضافه نشده</div>
                        )}
                        {feeds.slice(0, 100).map(feed => {
                          const st = feedStatus[feed.id];
                          const broken = st && st.ok === false;
                          return (
                            <div key={feed.id} className="group flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => { setSelectedFeed(feed.id); setActiveView('feed'); setSelectedCategory(null); }}
                                className={`flex-1 flex items-center gap-2.5 px-2.5 py-1.5 rounded-[var(--radius-md)] text-right text-xs transition-colors cursor-pointer ${
                                  selectedFeed === feed.id
                                    ? "bg-[var(--accent)] text-[var(--accent-foreground)] font-medium"
                                    : "text-[var(--foreground-muted)] hover:bg-[var(--background-muted)]/65"
                                }`}
                              >
                                <span>{feed.icon}</span>
                                <span className={`flex-1 truncate ${broken ? 'text-rose-500' : ''}`}>{feed.name}</span>
                                {broken && <AlertTriangle className="w-3.5 h-3.5 text-rose-500" title={st.error || 'خطا'} />}
                                {feed.count > 0 && <span className="text-[11px] text-[var(--foreground-subtle)] tabular-nums">{feed.count.toLocaleString("fa-IR")}</span>}
                              </button>
                              {onRemoveFeed && (
                                <button
                                  type="button"
                                  onClick={() => onRemoveFeed(feed.id)}
                                  aria-label={`حذف ${feed.name}`}
                                  className="opacity-0 group-hover:opacity-100 p-1 text-[var(--foreground-subtle)] hover:text-rose-500 transition-opacity"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                        {feeds.length > 100 && (
                          <div className="px-3 py-1 text-[11px] text-[var(--foreground-subtle)] tabular-nums">
                            و {(feeds.length - 100).toLocaleString("fa-IR")} منبع دیگر…
                          </div>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          )}
        </div>
      </LayoutGroup>

      {/* Footer Utility Actions */}
      <div className={`${isCollapsed ? "p-2 flex flex-col items-center gap-1" : "px-3 py-2.5"} border-t border-[var(--border-subtle)] bg-[var(--background-subtle)]`}>
        {isCollapsed ? (
          <>
            <button
              type="button"
              onClick={onOpenOpml}
              title="ورود و خروج OPML"
              aria-label="OPML"
              className="size-9 grid place-items-center rounded-[var(--radius-md)] text-[var(--foreground-muted)] hover:text-[var(--foreground)] hover:bg-[var(--background-muted)] transition-colors cursor-pointer"
            >
              <FileUp className="w-4 h-4" />
            </button>
            {onOpenRules && (
              <button
                type="button"
                onClick={onOpenRules}
                title="قوانین برچسب خودکار"
                aria-label="قوانین"
                className="size-9 grid place-items-center rounded-[var(--radius-md)] text-[var(--foreground-muted)] hover:text-[var(--foreground)] hover:bg-[var(--background-muted)] transition-colors cursor-pointer"
              >
                <Tag className="w-4 h-4" />
              </button>
            )}
            {onOpenHelp && (
              <button
                type="button"
                onClick={onOpenHelp}
                title="میان‌برها (?)"
                aria-label="میان‌برها"
                className="size-9 grid place-items-center rounded-[var(--radius-md)] text-[var(--foreground-muted)] hover:text-[var(--foreground)] hover:bg-[var(--background-muted)] transition-colors cursor-pointer"
              >
                <HelpCircle className="w-4 h-4" />
              </button>
            )}
          </>
        ) : (
          <>
            {lastRefresh && (
              <div className="text-[11px] text-[var(--foreground-subtle)] text-center mb-2 tabular-nums">
                آخرین همگام‌سازی · {lastRefresh.toLocaleTimeString('fa-IR')}
              </div>
            )}
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={onOpenOpml}
                className="flex-1 flex items-center justify-center gap-1.5 text-xs py-1.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--card)] hover:bg-[var(--background-muted)] text-[var(--foreground-muted)] hover:text-[var(--foreground)] transition-colors cursor-pointer whitespace-nowrap"
              >
                <FileUp className="w-3.5 h-3.5" /> OPML
              </button>
              {onOpenRules && (
                <button
                  type="button"
                  onClick={onOpenRules}
                  className="flex-1 flex items-center justify-center gap-1.5 text-xs py-1.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--card)] hover:bg-[var(--background-muted)] text-[var(--foreground-muted)] hover:text-[var(--foreground)] transition-colors cursor-pointer whitespace-nowrap"
                  title="قوانین برچسب خودکار"
                >
                  <Tag className="w-3.5 h-3.5" /> قوانین
                </button>
              )}
              {onOpenHelp && (
                <button
                  type="button"
                  onClick={onOpenHelp}
                  aria-label="میان‌برهای صفحه‌کلید"
                  className="px-2.5 text-xs py-1.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--card)] hover:bg-[var(--background-muted)] text-[var(--foreground-muted)] hover:text-[var(--foreground)] transition-colors cursor-pointer"
                  title="میان‌برها (?)"
                >
                  ؟
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
