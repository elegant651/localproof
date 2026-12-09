"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { AREAS, BUSINESS_CATEGORIES } from "@/lib/constants";
import { categoryName } from "@/lib/format";
import { useLang, useT } from "@/components/lang-provider";
import { areaName } from "@/lib/format";

function Toggle({
  label,
  active,
  onClick,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full border px-3 py-1 text-xs font-medium ${
        active
          ? "border-teal-700 bg-teal-700 text-white"
          : "border-slate-300 bg-white text-slate-700 hover:border-teal-600"
      }`}
    >
      {label}
    </button>
  );
}

export function SearchFilters() {
  const router = useRouter();
  const params = useSearchParams();
  const t = useT();
  const lang = useLang();

  const set = (key: string, value: string | null) => {
    const next = new URLSearchParams(params.toString());
    if (value === null || value === "") next.delete(key);
    else next.set(key, value);
    router.push(`/search?${next.toString()}`);
  };

  const area = params.get("area") ?? "";
  const category = params.get("category") ?? "";
  const englishMenu = params.get("english_menu") === "true";
  const foreignCard = params.get("foreign_card") === "true";

  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
      <div>
        <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
          {t("filters.area")}
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Toggle
            label={t("filters.allAreas")}
            active={area === ""}
            onClick={() => set("area", null)}
          />
          {AREAS.map((a) => (
            <Toggle
              key={a.slug}
              label={areaName(a.slug, lang)}
              active={area === a.slug}
              onClick={() => set("area", area === a.slug ? null : a.slug)}
            />
          ))}
        </div>
      </div>
      <div>
        <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
          {t("filters.category")}
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Toggle
            label={t("filters.all")}
            active={category === ""}
            onClick={() => set("category", null)}
          />
          {BUSINESS_CATEGORIES.map((c) => (
            <Toggle
              key={c}
              label={categoryName(c, lang)}
              active={category === c}
              onClick={() => set("category", category === c ? null : c)}
            />
          ))}
        </div>
      </div>
      <div>
        <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
          {t("filters.needs")}
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Toggle
            label={t("filters.englishMenu")}
            active={englishMenu}
            onClick={() => set("english_menu", englishMenu ? null : "true")}
          />
          <Toggle
            label={t("filters.intlCards")}
            active={foreignCard}
            onClick={() => set("foreign_card", foreignCard ? null : "true")}
          />
        </div>
      </div>
    </div>
  );
}
