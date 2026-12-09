import { t, type DictKey, type Lang } from "@/lib/i18n/dict";

export function formatKrw(n: number | null): string {
  if (n == null) return "Unknown";
  return `${n.toLocaleString("en-US")} KRW`;
}

export function formatPriceRange(
  min: number | null,
  max: number | null,
): string {
  if (min == null && max == null) return "Unknown";
  if (min != null && max != null && min !== max)
    return `${min.toLocaleString("en-US")}–${max.toLocaleString("en-US")} KRW`;
  return formatKrw(min ?? max);
}

export function triStateLabel(v: boolean | null, lang: Lang = "en"): string {
  if (v === true) return t(lang, "fact.yes");
  if (v === false) return t(lang, "fact.no");
  return t(lang, "fact.unknown");
}

export function areaName(slug: string, lang: Lang = "en"): string {
  const key = `area.${slug}` as DictKey;
  return (t(lang, key) as string | undefined) ?? slug;
}

export function categoryName(slug: string, lang: Lang = "en"): string {
  const key = `cat.${slug}` as DictKey;
  const known = t(lang, key) as string | undefined;
  if (known) return known;
  return slug
    .split("-")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}
