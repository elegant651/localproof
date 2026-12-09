import Link from "next/link";
import { t, type Lang } from "@/lib/i18n/dict";
import { LangSwitcher } from "@/components/lang-provider";

export function SiteHeader({ lang }: { lang: Lang }) {
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-6">
        <Link href="/" className="text-lg font-extrabold tracking-tight">
          LocalProof
          <span className="ml-2 rounded bg-teal-100 px-1.5 py-0.5 text-xs font-bold text-teal-800">
            BUSAN
          </span>
        </Link>
        <nav className="flex items-center gap-4 text-sm font-semibold">
          <Link href="/search" className="text-slate-600 hover:text-slate-900">
            {t(lang, "nav.search")}
          </Link>
          <Link
            href="/my-trips"
            className="text-slate-600 hover:text-slate-900"
          >
            {t(lang, "nav.trips")}
          </Link>
          <Link
            href="/merchant"
            className="text-slate-600 hover:text-slate-900"
          >
            {t(lang, "nav.merchants")}
          </Link>
          <LangSwitcher />
        </nav>
      </div>
    </header>
  );
}
