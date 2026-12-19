import { useEffect, useMemo, useState } from "react";
import { Columns3, Workflow } from "lucide-react";
import { Toaster } from "sonner";
import type { Article } from "../data";
import { DensityProvider, SkeletonStyles } from "./kian";
import { FloatingAiAssistant } from "./FloatingAiAssistant";
import {
  MobileShell,
  HomeScreen,
  DiscoverScreen,
  SavedScreen,
  TopicsScreen,
  MeScreen,
  NotesScreen,
  NoteEditorScreen,
  SettingsScreen,
  HistoryScreen,
  NotificationsScreen,
  ProfileSettingsScreen,
  CategoryScreen,
  DailyBriefingScreen,
  ReadingStatsScreen,
  SourceScreen,
  InternationalNewsScreen,
  MobileReader,
  SearchSheet,
  MobileOnboardingV2,
  AuthScreen,
  loadUser,
  clearUser,
  type KianUser,
  InstallSheet,
  wasInstallDismissedRecently,
  useInstallPrompt,
  ArticleContextSheet,
  ShareSheet,
  WidgetPreviewSheet,
  WhatsNewSheet,
  QuickNoteSheet,
  StudioScreen,
  SocialScreen,
} from "./mobile";
import { NewspackScreen } from "./mobile/screens/NewspackScreen";

type Props = {
  items: Article[];
  setItems: React.Dispatch<React.SetStateAction<Article[]>>;
  savedIds: Set<string>;
  selectedId: string | null;
  setSelectedId: (id: string | null) => void;
  toggleSave: (id: string) => void;
  loadAll: (opts?: { feedId?: string; category?: string }) => Promise<void>;
  selectedFeed: string | null;
  setSelectedFeed: (id: string | null) => void;
  setSelectedCategory: (cat: string | null) => void;
  activeView: string;
  setActiveView: (v: string) => void;
  workspaceTab: "reader" | "editorial" | "visual_flow" | "graph";
  theme: "light" | "dark";
  toggleTheme: () => void;
  activeAiModel: string;
  socialUnread: number;
};

export function MobileAppExperience({
  items,
  setItems,
  savedIds,
  selectedId,
  setSelectedId,
  toggleSave,
  loadAll,
  selectedFeed,
  setSelectedFeed,
  setSelectedCategory,
  activeView,
  setActiveView,
  workspaceTab,
  theme,
  toggleTheme,
  activeAiModel,
  socialUnread,
}: Props) {
  const [mobileHiddenIds, setMobileHiddenIds] = useState<Set<string>>(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem("kian.mobile.hidden") || "[]"));
    } catch {
      return new Set();
    }
  });
  const hideMobileArticle = (a: Article) => {
    setMobileHiddenIds((prev) => {
      const next = new Set(prev);
      next.add(a.id);
      try {
        localStorage.setItem("kian.mobile.hidden", JSON.stringify([...next]));
      } catch {}
      return next;
    });
  };

  const mobileItems = useMemo(
    () =>
      items
        .filter((a) => !mobileHiddenIds.has(a.id))
        .map((a) => ({ ...a, starred: savedIds.has(a.id) })),
    [items, savedIds, mobileHiddenIds],
  );
  const selected = items.find((a) => a.id === selectedId) || null;
  const mobileSelected = useMemo(
    () => (selected ? { ...selected, starred: savedIds.has(selected.id) } : null),
    [selected, savedIds],
  );

  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [mobileOnboardOpen, setMobileOnboardOpen] = useState(false);
  const [mobileActionFor, setMobileActionFor] = useState<Article | null>(null);
  const [mobileShareFor, setMobileShareFor] = useState<Article | null>(null);
  const [mobileWidgetPreviewOpen, setMobileWidgetPreviewOpen] = useState(false);
  const [mobileWhatsNewOpen, setMobileWhatsNewOpen] = useState(false);
  const [mobileInstallOpen, setMobileInstallOpen] = useState(false);
  const [mobileQuickNoteOpen, setMobileQuickNoteOpen] = useState(false);
  const [mobileNotesOpen, setMobileNotesOpen] = useState(false);
  const [mobileEditingNote, setMobileEditingNote] = useState<import("../notes").Note | null>(null);
  const [mobileSettingsOpen, setMobileSettingsOpen] = useState(false);
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);
  const [mobileStatsOpen, setMobileStatsOpen] = useState(false);
  const [mobileTopicsOpen, setMobileTopicsOpen] = useState(false);
  const [mobileStudioOpen, setMobileStudioOpen] = useState(false);
  const [studioInitialView, setStudioInitialView] = useState<"workspace" | "visual_flow" | "hub">("visual_flow");
  const [mobileSocialOpen, setMobileSocialOpen] = useState(false);
  const [mobileNewspackOpen, setMobileNewspackOpen] = useState(false);
  const [mobileAuthOpen, setMobileAuthOpen] = useState(false);
  const [mobileProfileOpen, setMobileProfileOpen] = useState(false);
  const [mobileCategoryOpen, setMobileCategoryOpen] = useState<string | null>(null);
  const [mobileSourceOpen, setMobileSourceOpen] = useState<string | null>(null);
  const [mobileBriefingOpen, setMobileBriefingOpen] = useState(false);
  const [mobileUser, setMobileUser] = useState<KianUser | null>(() => loadUser());
  const [mobileNotifsOpen, setMobileNotifsOpen] = useState(false);
  const [mobileUnreadNotifs, setMobileUnreadNotifs] = useState(0);

  useEffect(() => {
    import("./mobile/utils/notifications").then((m) => {
      const list = m.seedFromArticles(mobileItems);
      setMobileUnreadNotifs(list.filter((n) => !n.read).length);
    });
  }, [mobileItems, mobileNotifsOpen]);

  const { canInstall: mobileCanInstall } = useInstallPrompt();
  useEffect(() => {
    if (!mobileCanInstall || mobileOnboardOpen) return;
    if (wasInstallDismissedRecently()) return;
    const t = setTimeout(() => setMobileInstallOpen(true), 4000);
    return () => clearTimeout(t);
  }, [mobileCanInstall, mobileOnboardOpen]);

  return (
    <>
      <DensityProvider />
      <SkeletonStyles />
      <Toaster position="top-center" dir="rtl" theme={theme} richColors closeButton />
      <MobileShell
        renderTab={(tab) => {
          switch (tab) {
            case "home":
              return (
                <HomeScreen
                  headerSlot={
                    <div
                      dir="rtl"
                      className="flex items-center gap-2 px-3 py-2 bg-[var(--background-subtle)] border-b border-[var(--border-subtle)] overflow-x-auto scrollbar-none"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setStudioInitialView("visual_flow");
                          setMobileStudioOpen(true);
                        }}
                        data-testid="mobile-top-open-visual-flow"
                        className="shrink-0 h-8 px-3 rounded-[var(--radius-sm)] bg-[var(--card)] text-[var(--foreground)] border border-[var(--border-subtle)] text-[11.5px] font-medium inline-flex items-center gap-1.5 shadow-[var(--shadow-xs)] active:scale-[0.98] transition-transform"
                      >
                        <Workflow className="size-3.5 text-[var(--brand-600)]" />
                        <span>بوم بصری اتوماسیون</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setStudioInitialView("workspace");
                          setMobileStudioOpen(true);
                        }}
                        data-testid="mobile-top-open-workspace"
                        className="shrink-0 h-8 px-3 rounded-[var(--radius-sm)] bg-[var(--card)] text-[var(--foreground)] border border-[var(--border-subtle)] text-[11.5px] font-medium inline-flex items-center gap-1.5 shadow-[var(--shadow-xs)] active:scale-[0.98] transition-transform"
                      >
                        <Columns3 className="size-3.5 text-[var(--brand-600)]" />
                        <span>میز کار تحریریه</span>
                      </button>
                    </div>
                  }
                  articles={mobileItems}
                  onOpen={(a) => setSelectedId(a.id)}
                  onToggleSave={(a) => toggleSave(a.id)}
                  onLongPress={(a) => setMobileActionFor(a)}
                  onRefresh={() => loadAll(selectedFeed ? { feedId: selectedFeed } : {})}
                  onSearch={() => setMobileSearchOpen(true)}
                  onCompose={() => setMobileQuickNoteOpen(true)}
                />
              );
            case "discover":
              return (
                <DiscoverScreen
                  articles={mobileItems}
                  onOpen={(a) => setSelectedId(a.id)}
                  onToggleSave={(a) => toggleSave(a.id)}
                  onLongPress={(a) => setMobileActionFor(a)}
                  onPickCategory={(name) => setMobileCategoryOpen(name)}
                />
              );
            case "saved":
              return (
                <SavedScreen
                  articles={mobileItems}
                  onOpen={(a) => setSelectedId(a.id)}
                  onToggleSave={(a) => toggleSave(a.id)}
                  onLongPress={(a) => setMobileActionFor(a)}
                />
              );
            case "international":
              return (
                <InternationalNewsScreen
                  embedded
                  onOpenArticle={(a) => {
                    setItems((prev) => (prev.some((p) => p.id === a.id) ? prev : [a, ...prev]));
                    setSelectedId(a.id);
                  }}
                />
              );
            case "me":
              return (
                <MeScreen
                  name={mobileUser?.name}
                  email={mobileUser?.email}
                  isAuthed={!!mobileUser}
                  onOpenAuth={() => setMobileAuthOpen(true)}
                  onOpenProfile={() => setMobileProfileOpen(true)}
                  onOpenBriefing={() => setMobileBriefingOpen(true)}
                  onSignOut={() => {
                    clearUser();
                    setMobileUser(null);
                  }}
                  onToggleTheme={() => toggleTheme()}
                  onOpenNotes={() => setMobileNotesOpen(true)}
                  onOpenSettings={() => setMobileSettingsOpen(true)}
                  onOpenHistory={() => setMobileHistoryOpen(true)}
                  onOpenStats={() => setMobileStatsOpen(true)}
                  onOpenTopics={() => setMobileTopicsOpen(true)}
                  onOpenStudio={() => {
                    setStudioInitialView("hub");
                    setMobileStudioOpen(true);
                  }}
                  onOpenSocial={() => setMobileSocialOpen(true)}
                  onOpenNewspack={() => setMobileNewspackOpen(true)}
                  socialUnread={socialUnread}
                  onOpenNotifications={() => setMobileNotifsOpen(true)}
                  unreadNotifs={mobileUnreadNotifs}
                />
              );
          }
        }}
        badges={{ saved: savedIds.size || undefined }}
        overlays={
          <>
            <MobileReader
              article={mobileSelected}
              onClose={() => setSelectedId(null)}
              onToggleSave={(a) => toggleSave(a.id)}
              onAddNote={() => setMobileQuickNoteOpen(true)}
              pool={mobileItems}
              onOpenArticle={(a) => setSelectedId(a.id)}
            />
            <SearchSheet
              open={mobileSearchOpen}
              onClose={() => setMobileSearchOpen(false)}
              articles={mobileItems}
              onOpenArticle={(a) => setSelectedId(a.id)}
              onToggleSave={(a) => toggleSave(a.id)}
            />
            <MobileOnboardingV2 open={mobileOnboardOpen} onDone={() => setMobileOnboardOpen(false)} />
            <InstallSheet open={mobileInstallOpen} onClose={() => setMobileInstallOpen(false)} />
            <QuickNoteSheet
              open={mobileQuickNoteOpen}
              onClose={() => setMobileQuickNoteOpen(false)}
              articleId={mobileSelected?.id}
            />
            {mobileNotesOpen && (
              <div className="fixed inset-0 z-[var(--z-mobile-reader)] bg-[var(--background)]">
                <NotesScreen
                  onClose={() => setMobileNotesOpen(false)}
                  onOpenNote={(n) => setMobileEditingNote(n)}
                />
              </div>
            )}
            {mobileEditingNote && (
              <div className="fixed inset-0 z-[calc(var(--z-mobile-reader)+1)] bg-[var(--background)]">
                <NoteEditorScreen
                  note={mobileEditingNote}
                  onClose={() => setMobileEditingNote(null)}
                />
              </div>
            )}
            {mobileSettingsOpen && (
              <div className="fixed inset-0 z-[var(--z-mobile-reader)] bg-[var(--background)]">
                <SettingsScreen
                  onClose={() => setMobileSettingsOpen(false)}
                  onToggleTheme={() => toggleTheme()}
                  onOpenWidgetPreview={() => setMobileWidgetPreviewOpen(true)}
                />
              </div>
            )}
            {mobileStudioOpen && (
              <div className="fixed inset-0 z-[var(--z-mobile-reader)] bg-[var(--background)]">
                <StudioScreen
                  articles={mobileItems}
                  initialView={studioInitialView}
                  onClose={() => setMobileStudioOpen(false)}
                />
              </div>
            )}
            {mobileSocialOpen && (
              <div className="fixed inset-0 z-[var(--z-mobile-reader)] bg-[var(--background)]">
                <SocialScreen
                  onClose={() => setMobileSocialOpen(false)}
                  onOpenStudio={() => {
                    setMobileSocialOpen(false);
                    setMobileStudioOpen(true);
                  }}
                />
              </div>
            )}
            {mobileNewspackOpen && (
              <div className="fixed inset-0 z-[var(--z-mobile-reader)] bg-[var(--background)]">
                <NewspackScreen onClose={() => setMobileNewspackOpen(false)} />
              </div>
            )}
            <AuthScreen
              open={mobileAuthOpen}
              onClose={() => setMobileAuthOpen(false)}
              onSuccess={(u) => {
                setMobileUser(u);
                setMobileAuthOpen(false);
              }}
            />
            {mobileBriefingOpen && (
              <div className="fixed inset-0 z-[var(--z-mobile-reader)] bg-[var(--background)]">
                <DailyBriefingScreen
                  articles={mobileItems}
                  onClose={() => setMobileBriefingOpen(false)}
                  onOpenArticle={(a) => {
                    setMobileBriefingOpen(false);
                    setSelectedId(a.id);
                  }}
                />
              </div>
            )}
            {mobileCategoryOpen && (
              <div className="fixed inset-0 z-[var(--z-mobile-reader)] bg-[var(--background)]">
                <CategoryScreen
                  category={mobileCategoryOpen}
                  articles={mobileItems}
                  onClose={() => setMobileCategoryOpen(null)}
                  onOpen={(a) => setSelectedId(a.id)}
                  onToggleSave={(a) => toggleSave(a.id)}
                  onLongPress={(a) => setMobileActionFor(a)}
                />
              </div>
            )}
            {mobileSourceOpen && (
              <div className="fixed inset-0 z-[var(--z-mobile-reader)] bg-[var(--background)]">
                <SourceScreen
                  source={mobileSourceOpen}
                  articles={mobileItems}
                  onClose={() => setMobileSourceOpen(null)}
                  onOpen={(a) => setSelectedId(a.id)}
                  onToggleSave={(a) => toggleSave(a.id)}
                  onLongPress={(a) => setMobileActionFor(a)}
                />
              </div>
            )}
            {mobileProfileOpen && mobileUser && (
              <div className="fixed inset-0 z-[var(--z-mobile-reader)] bg-[var(--background)]">
                <ProfileSettingsScreen
                  user={mobileUser}
                  onClose={() => setMobileProfileOpen(false)}
                  onUpdated={(u) => setMobileUser(u)}
                  onDelete={() => {
                    clearUser();
                    setMobileUser(null);
                    setMobileProfileOpen(false);
                  }}
                />
              </div>
            )}
            {mobileNotifsOpen && (
              <div className="fixed inset-0 z-[var(--z-mobile-reader)] bg-[var(--background)]">
                <NotificationsScreen
                  onClose={() => setMobileNotifsOpen(false)}
                  articles={mobileItems}
                  onOpenArticle={(id) => setSelectedId(id)}
                />
              </div>
            )}
            {mobileHistoryOpen && (
              <div className="fixed inset-0 z-[var(--z-mobile-reader)] bg-[var(--background)]">
                <HistoryScreen
                  onClose={() => setMobileHistoryOpen(false)}
                  articles={mobileItems}
                  onOpen={(a) => setSelectedId(a.id)}
                  onToggleSave={(a) => toggleSave(a.id)}
                  onLongPress={(a) => setMobileActionFor(a)}
                />
              </div>
            )}
            {mobileStatsOpen && (
              <div className="fixed inset-0 z-[var(--z-mobile-reader)] bg-[var(--background)]">
                <ReadingStatsScreen
                  onClose={() => setMobileStatsOpen(false)}
                  articles={mobileItems}
                  savedCount={savedIds.size}
                />
              </div>
            )}
            {mobileTopicsOpen && (
              <div className="fixed inset-0 z-[var(--z-mobile-reader)] bg-[var(--background)]">
                <TopicsScreen
                  onClose={() => setMobileTopicsOpen(false)}
                  onSelectCategory={(id) => {
                    setSelectedCategory(id);
                    setActiveView("category");
                    setMobileTopicsOpen(false);
                    setMobileCategoryOpen(id);
                  }}
                  onSelectFeed={(id) => {
                    setSelectedFeed(id);
                    setActiveView("feed");
                    setMobileTopicsOpen(false);
                  }}
                />
              </div>
            )}
            <ArticleContextSheet
              open={!!mobileActionFor}
              onClose={() => setMobileActionFor(null)}
              article={mobileActionFor}
              onToggleSave={(a) => toggleSave(a.id)}
              onShare={(a) => {
                setMobileActionFor(null);
                setMobileShareFor(a);
              }}
              onAskAI={(a) => {
                setMobileActionFor(null);
                setSelectedId(a.id);
              }}
              onHide={(a) => hideMobileArticle(a)}
              onOpenSource={(s) => {
                setMobileActionFor(null);
                setMobileSourceOpen(s);
              }}
            />
            <ShareSheet
              open={!!mobileShareFor}
              onClose={() => setMobileShareFor(null)}
              article={mobileShareFor}
            />
            <WidgetPreviewSheet
              open={mobileWidgetPreviewOpen}
              onClose={() => setMobileWidgetPreviewOpen(false)}
              articles={mobileItems}
            />
            <WhatsNewSheet
              open={mobileWhatsNewOpen}
              onClose={() => setMobileWhatsNewOpen(false)}
            />
            <FloatingAiAssistant
              variant="mobile"
              workspaceTab={workspaceTab}
              activeView={activeView}
              showStats={mobileStatsOpen}
              showDigest={mobileBriefingOpen}
              articles={mobileItems}
              selectedArticle={mobileSelected}
              activeAiModel={activeAiModel}
              onOpenNotes={() => setMobileNotesOpen(true)}
            />
          </>
        }
      />
    </>
  );
}
