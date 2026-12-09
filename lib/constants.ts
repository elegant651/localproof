export const AREAS = [
  {
    slug: "gwangalli",
    name: "Gwangalli",
    categories: ["seafood", "cafe", "bar"],
  },
  {
    slug: "nampo",
    name: "Nampo-dong",
    categories: ["street-food", "market", "shopping"],
  },
  {
    slug: "haeundae",
    name: "Haeundae",
    categories: ["seafood", "attraction", "activity"],
  },
] as const;

export const SUPPORTED_LANGUAGES = ["en", "ko", "ja", "zh"] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];

export const BUSINESS_CATEGORIES = [
  "seafood",
  "korean",
  "bbq",
  "cafe",
  "bar",
  "street-food",
  "market",
  "shopping",
  "attraction",
  "activity",
] as const;
