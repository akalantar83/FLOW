import { useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { MobileBottomNav, type MobileTab } from "./MobileBottomNav";
import { ToastProvider } from "../primitives/Toast";
import { OfflineBanner } from "../primitives/OfflineBanner";
import { EASE_OUT_EXPO } from "../../../motionChoreography";

type Props = {
  /** Render-prop per tab so each screen owns its TopBar + body. */
  renderTab: (tab: MobileTab, setTab: (t: MobileTab) => void) => ReactNode;
  badges?: Partial<Record<MobileTab, number>>;
  /** Overlays (reader, sheets) rendered above tabs but below toasts. */
  overlays?: ReactNode;
  initialTab?: MobileTab;
};

/**
 * Top-level mobile container. Renders the active tab's content with a crisp
 * compositor crossfade and shared spring BottomNav.
 */
export function MobileShell({ renderTab, badges, overlays, initialTab = "home" }: Props) {
  const [tab, setTab] = useState<MobileTab>(initialTab);
  return (
    <ToastProvider>
      <div
        dir="rtl"
        lang="fa"
        className="kian-mobile-theme md:hidden fixed inset-0 bg-[var(--background)] text-[var(--foreground)] overflow-hidden"
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={tab}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
            className="h-full w-full"
          >
            {renderTab(tab, setTab)}
          </motion.div>
        </AnimatePresence>
        <OfflineBanner />
        <MobileBottomNav active={tab} onChange={setTab} badges={badges} />
        {overlays}
      </div>
    </ToastProvider>
  );
}
