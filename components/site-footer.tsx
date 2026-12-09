import { t, type Lang } from "@/lib/i18n/dict";

export function SiteFooter({ lang }: { lang: Lang }) {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-1 px-6 py-6 text-sm text-slate-600 sm:flex-row sm:items-center sm:justify-between">
        <p className="font-semibold text-slate-900">LocalProof</p>
        <p>{t(lang, "footer.tagline")}</p>
      </div>
    </footer>
  );
}
