import type { Article } from "./data";

export type AssistantScope = "feed" | "article" | "analytics";

export type AssistantContextPayload = {
  workspaceLabel: string;
  scope: AssistantScope;
  feedStats: {
    total: number;
    unread: number;
    starred: number;
    sources: number;
    topSources: string[];
    topCategories: string[];
  };
  activeArticle?: {
    id: string;
    title: string;
    source: string;
    date: string;
    category: string;
    content: string;
    preview: string;
  };
  topHeadlines: {
    title: string;
    source: string;
    category: string;
  }[];
};

export type AssistantSuggestion = {
  id: string;
  label: string;
  prompt: string;
};

export type AssistantBlock =
  | { kind: "heading"; text: string }
  | { kind: "bullet"; items: string[] }
  | { kind: "numbered"; items: string[] }
  | { kind: "paragraph"; text: string };

const WORKSPACE_LABELS: Record<string, string> = {
  reader: "خواندن و رصد خبر",
  editorial: "میز کار تحریریه و تولید محتوا",
  visual_flow: "بوم بصری اتوماسیون انتشار",
  graph: "نقشهٔ رسانه‌ای و خوشه‌بندی روایت",
  stats: "داشبورد آنالیتیک و تحلیل داده",
  digest: "گزارش روزانهٔ هوش مصنوعی",
};

export function resolveWorkspaceLabel(workspaceTab: string, activeView?: string, showStats?: boolean, showDigest?: boolean): string {
  if (showStats) return WORKSPACE_LABELS.stats;
  if (showDigest) return WORKSPACE_LABELS.digest;
  if (workspaceTab && workspaceTab !== "reader" && WORKSPACE_LABELS[workspaceTab]) {
    return WORKSPACE_LABELS[workspaceTab];
  }
  if (activeView === "international") return "رصد اخبار بین‌الملل";
  if (activeView === "room") return "اتاق رصد رسانه‌ای";
  if (activeView === "social") return "رصد شبکه‌های اجتماعی";
  return WORKSPACE_LABELS[workspaceTab] || "خواندن و رصد خبر";
}

export function buildAssistantContextSnapshot(params: {
  workspaceTab: string;
  activeView?: string;
  showStats?: boolean;
  showDigest?: boolean;
  scope: AssistantScope;
  articles: Article[];
  selectedArticle: Article | null;
}): AssistantContextPayload {
  const { workspaceTab, activeView, showStats, showDigest, scope, articles, selectedArticle } = params;
  const sourceCounts = new Map<string, number>();
  const categoryCounts = new Map<string, number>();
  let unread = 0;
  let starred = 0;

  for (const a of articles) {
    if (!a.read) unread++;
    if (a.starred) starred++;
    if (a.source) sourceCounts.set(a.source, (sourceCounts.get(a.source) ?? 0) + 1);
    if (a.category) categoryCounts.set(a.category, (categoryCounts.get(a.category) ?? 0) + 1);
  }

  const topSources = [...sourceCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([name, count]) => `${name} (${count})`);

  const topCategories = [...categoryCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([name, count]) => `${name} (${count})`);

  const payload: AssistantContextPayload = {
    workspaceLabel: resolveWorkspaceLabel(workspaceTab, activeView, showStats, showDigest),
    scope,
    feedStats: {
      total: articles.length,
      unread,
      starred,
      sources: sourceCounts.size,
      topSources,
      topCategories,
    },
    topHeadlines: articles.slice(0, 20).map((a) => ({
      title: String(a.title || "").slice(0, 180),
      source: String(a.source || "").slice(0, 48),
      category: String(a.category || "").slice(0, 48),
    })),
  };

  if (selectedArticle && (scope === "article" || scope === "feed")) {
    payload.activeArticle = {
      id: selectedArticle.id,
      title: String(selectedArticle.title || "").slice(0, 280),
      source: String(selectedArticle.source || "").slice(0, 60),
      date: String(selectedArticle.date || "").slice(0, 50),
      category: String(selectedArticle.category || "").slice(0, 50),
      preview: String(selectedArticle.preview || "").slice(0, 600),
      content: String(selectedArticle.content || selectedArticle.preview || "").slice(0, 3200),
    };
  }

  return payload;
}

export function getContextualSuggestions(params: {
  selectedArticle: Article | null;
  workspaceTab: string;
  showStats?: boolean;
}): AssistantSuggestion[] {
  const { selectedArticle, workspaceTab, showStats } = params;

  if (selectedArticle) {
    return [
      {
        id: "unified-explain",
        label: "توضیح یکپارچه و عمیق این خبر",
        prompt: "یک توضیح یکپارچه و تحلیلی از خبرِ بازشده ارائه بده: هستهٔ رویداد، زمینه و پیشینه، بازیگران کلیدی و پیامدهای مهم آن چیست؟",
      },
      {
        id: "translate-refine",
        label: "ترجمهٔ دقیق و چکیدهٔ تحریریه",
        prompt: "تیتر و مفاهیم اصلی خبرِ بازشده را به فارسی روان و حرفه‌ای روزنامه‌نگاری برگردان و ۳ نکتهٔ کلیدی آن را استخراج کن.",
      },
      {
        id: "narrative-angle",
        label: "تحلیل زاویه دید و سوگیری منبع",
        prompt: "زاویهٔ دید، لحن و واژگان کلیدی خبرِ بازشده را تحلیل کن و بگو چه ابعادی ممکن است از نگاه این رسانه مغفول مانده باشد.",
      },
      {
        id: "draft-channel",
        label: "تبدیل به پست حرفه‌ای تلگرام و X",
        prompt: "بر اساس خبرِ بازشده، یک نسخهٔ فوری و حرفه‌ای برای کانال تلگرام (با تیتر و بولت) و یک توییت کوتاه تحلیلی برای X بنویس.",
      },
    ];
  }

  if (showStats || workspaceTab === "graph") {
    return [
      {
        id: "data-patterns",
        label: "تحلیل داده‌ها و الگوی تیترهای امروز",
        prompt: "داده‌ها و تیترهای فعلی جریان خبر را تحلیل کن: مهم‌ترین خوشه‌های موضوعی، جهت‌گیری غالب منابع و سیگنال‌های غیرعادی کدام‌ها هستند؟",
      },
      {
        id: "blindspots",
        label: "کشف نقاط کور و اختلاف روایت",
        prompt: "بین منابع داخلی و بین‌المللی موجود در فهرست فعلی، چه موضوعاتی کانون توجه هستند و کجا شکاف روایی یا نقطهٔ کور دیده می‌شود؟",
      },
      {
        id: "exec-brief",
        label: "گزارش خلاصهٔ مدیریتی ۳ دقیقه‌ای",
        prompt: "یک گزارش یکپارچهٔ مدیریتی از وضعیت فعلی رصد بنویس: تصویر کلی، ۳ تحول کلیدی و ۱ پیشنهاد برای تیم تحریریه.",
      },
      {
        id: "translate-digest",
        label: "مرور تیترهای خارجی به فارسی",
        prompt: "مهم‌ترین تیترهای غیرفارسی موجود در فهرست فعلی را به فارسی دقیق ترجمه و دسته‌بندی کن.",
      },
    ];
  }

  return [
    {
      id: "feed-briefing",
      label: "جمع‌بندی یکپارچهٔ جریان خبرها",
      prompt: "بر اساس تیترهای فعلی موجود در رصدخانه، مهم‌ترین تحولات را به‌صورت یکپارچه و دسته‌بندی‌شده به فارسی جمع‌بندی کن.",
    },
    {
      id: "data-trend",
      label: "تحلیل روندها و لحن رسانه‌ها",
      prompt: "الگوی آماری منابع، موضوعات داغ و فضای کلی اخبار فعلی را تحلیل کن و محورهای پرریسک یا مهم را برجسته ساز.",
    },
    {
      id: "intl-translate",
      label: "ترجمه و تبیین تیترهای بین‌الملل",
      prompt: "خبرهای بین‌المللی و غیرفارسی فهرست فعلی را شناسایی کن، به فارسی روان ترجمه کن و اهمیت هرکدام را در یک خط توضیح بده.",
    },
    {
      id: "editorial-pitch",
      label: "پیشنهاد سوژه برای میز کار تحریریه",
      prompt: "از دل اخبار فعلی، ۳ سوژهٔ ارزشمند برای گزارش تحلیلی یا انتشار در شبکه‌های اجتماعی همراه با زاویهٔ پیشنهادی معرفی کن.",
    },
  ];
}

export function parseAssistantBlocks(raw: string): AssistantBlock[] {
  const lines = String(raw || "").replace(/\r\n/g, "\n").split("\n");
  const blocks: AssistantBlock[] = [];
  let paraBuf: string[] = [];
  let bulletBuf: string[] = [];
  let numBuf: string[] = [];

  const flushPara = () => {
    if (paraBuf.length > 0) {
      blocks.push({ kind: "paragraph", text: paraBuf.join(" ").trim() });
      paraBuf = [];
    }
  };
  const flushBullets = () => {
    if (bulletBuf.length > 0) {
      blocks.push({ kind: "bullet", items: bulletBuf });
      bulletBuf = [];
    }
  };
  const flushNums = () => {
    if (numBuf.length > 0) {
      blocks.push({ kind: "numbered", items: numBuf });
      numBuf = [];
    }
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      flushPara();
      flushBullets();
      flushNums();
      continue;
    }

    const hMatch = trimmed.match(/^#{1,4}\s+(.+)$/);
    if (hMatch) {
      flushPara();
      flushBullets();
      flushNums();
      blocks.push({ kind: "heading", text: hMatch[1].trim() });
      continue;
    }

    const bMatch = trimmed.match(/^(?:[-*•])\s+(.+)$/);
    if (bMatch) {
      flushPara();
      flushNums();
      bulletBuf.push(bMatch[1].trim());
      continue;
    }

    const nMatch = trimmed.match(/^(?:[\d۰-۹]+)[.)]\s+(.+)$/);
    if (nMatch) {
      flushPara();
      flushBullets();
      numBuf.push(nMatch[1].trim());
      continue;
    }

    flushBullets();
    flushNums();
    paraBuf.push(trimmed);
  }

  flushPara();
  flushBullets();
  flushNums();

  return blocks;
}
