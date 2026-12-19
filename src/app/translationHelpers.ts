// Pure script detection & headline/summary translation cache hydration helpers.

export function looksNonPersian(text: string): boolean {
  const t = String(text || "").trim();
  if (!t) return false;
  const arabicScript = (t.match(/[؀-ۿ]/g) || []).length;
  const latinOrCyrillic = (t.match(/[A-Za-zЀ-ӿͰ-Ͽ]/g) || []).length;
  return latinOrCyrillic > 0 && latinOrCyrillic >= arabicScript;
}

export function articleNeedsPersianTranslation(a: {
  title?: string;
  preview?: string;
  lang?: string;
  titleTranslated?: boolean;
  previewTranslated?: boolean;
}): { needTitle: boolean; needPreview: boolean } {
  const hasTitle = Boolean(a.title && a.title.trim());
  const hasPreview = Boolean(a.preview && a.preview.trim() && a.preview.trim() !== (a.title || "").trim());
  const titleNonFa = hasTitle && !a.titleTranslated && (a.lang ? a.lang !== "fa" : looksNonPersian(a.title!));
  const previewNonFa =
    hasPreview &&
    !a.previewTranslated &&
    (a.lang ? a.lang !== "fa" : looksNonPersian(a.preview!));
  return {
    needTitle: Boolean(titleNonFa),
    needPreview: Boolean(previewNonFa),
  };
}

export function hydrateArticlesWithTranslationCache<
  T extends {
    id: string;
    title: string;
    preview: string;
    titleOriginal?: string;
    previewOriginal?: string;
    titleTranslated?: boolean;
    previewTranslated?: boolean;
  },
>(
  articles: T[],
  lookupTitleFa: (originalTitle: string) => string | undefined,
  lookupPreviewFa: (originalPreview: string) => string | undefined,
): T[] {
  return articles.map((a) => {
    const titleSrc = a.titleOriginal || a.title;
    const previewSrc = a.previewOriginal || a.preview;
    const cachedTitle = !a.titleTranslated && titleSrc ? lookupTitleFa(titleSrc) : undefined;
    const cachedPreview = !a.previewTranslated && previewSrc ? lookupPreviewFa(previewSrc) : undefined;
    if (!cachedTitle && !cachedPreview) return a;
    return {
      ...a,
      ...(cachedTitle ? { titleOriginal: titleSrc, title: cachedTitle, titleTranslated: true } : {}),
      ...(cachedPreview ? { previewOriginal: previewSrc, preview: cachedPreview, previewTranslated: true } : {}),
    };
  });
}
