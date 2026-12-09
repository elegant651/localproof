"use client";

import { createContext, useCallback, useContext, useState } from "react";
import { useRouter } from "next/navigation";
import {
  LANG_COOKIE,
  LANGS,
  t,
  type DictKey,
  type Lang,
} from "@/lib/i18n/dict";

const LangContext = createContext<Lang>("en");

export function LangProvider({
  initialLang,
  children,
}: {
  initialLang: Lang;
  children: React.ReactNode;
}) {
  const [lang] = useState<Lang>(initialLang);
  return <LangContext.Provider value={lang}>{children}</LangContext.Provider>;
}

export function useLang(): Lang {
  return useContext(LangContext);
}

export function useT(): (key: DictKey) => string {
  const lang = useContext(LangContext);
  return useCallback((key: DictKey) => t(lang, key), [lang]);
}

const LANG_LABELS: Record<Lang, string> = {
  en: "EN",
  ko: "한국어",
  ja: "日本語",
  zh: "中文",
};

export function LangSwitcher() {
  const router = useRouter();
  const lang = useContext(LangContext);
  return (
    <select
      aria-label="Language"
      value={lang}
      onChange={(e) => {
        document.cookie = `${LANG_COOKIE}=${e.target.value}; path=/; max-age=31536000`;
        router.refresh();
      }}
      className="h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs font-bold text-slate-700"
    >
      {LANGS.map((l) => (
        <option key={l} value={l}>
          {LANG_LABELS[l]}
        </option>
      ))}
    </select>
  );
}
