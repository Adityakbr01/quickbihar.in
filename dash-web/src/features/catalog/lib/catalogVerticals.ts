/**
 * Central catalog-vertical config shared by the admin + seller product forms
 * and the global admin vertical switcher.
 * Server enum: CLOTHING | JEWELERY | FOOD (+ GLOBAL for shared categories/banners/coupons).
 * Backend spelling is JEWELERY (not JEWELLERY) — keep in sync.
 */

export type CatalogVertical = "CLOTHING" | "JEWELERY" | "FOOD";
export type AdminVerticalFilter = CatalogVertical | "ALL";
export type CatalogScopeVertical = CatalogVertical | "GLOBAL";

export const CATALOG_VERTICALS: Array<{ value: CatalogVertical; label: string; hint: string }> = [
  { value: "CLOTHING", label: "Clothing", hint: "Apparel, footwear, fashion" },
  { value: "JEWELERY", label: "Jewelry", hint: "Gold, diamond, BIS hallmarked" },
  { value: "FOOD", label: "Food", hint: "Meals, snacks, beverages, grocery" },
];

export const ADMIN_VERTICAL_OPTIONS: Array<{ value: AdminVerticalFilter; label: string }> = [
  { value: "CLOTHING", label: "Clothing" },
  { value: "JEWELERY", label: "Jewelry" },
  { value: "FOOD", label: "Food" },
  { value: "ALL", label: "All Verticals" },
];

export function verticalLabel(value?: string): string {
  switch (value) {
    case "CLOTHING":
      return "Clothing";
    case "JEWELERY":
      return "Jewelry";
    case "FOOD":
      return "Food";
    case "GLOBAL":
      return "Global";
    case "ALL":
      return "All Verticals";
    default:
      return "Clothing";
  }
}

export const JEWELERY_PURITIES = [
  "24K",
  "22K",
  "18K",
  "14K",
  "925 Silver",
  "Platinum",
  "Other",
] as const;

export const FOOD_DIETARY_TYPES = [
  { value: "VEG", label: "Veg" },
  { value: "NON_VEG", label: "Non-Veg" },
  { value: "EGG", label: "Egg" },
  { value: "VEGAN", label: "Vegan" },
] as const;

export const FOOD_SPICE_LEVELS = [
  { value: "NONE", label: "None" },
  { value: "MILD", label: "Mild" },
  { value: "MEDIUM", label: "Medium" },
  { value: "SPICY", label: "Spicy" },
] as const;

export interface JeweleryDetailsForm {
  metalType?: string;
  purity?: string;
  hallmark?: boolean;
  bisMark?: string;
  gemstone?: string;
  stoneWeightCt?: number;
  weightGrams?: number;
  makingCharge?: number;
  wastagePct?: number;
  certNo?: string;
  certUrl?: string;
}

export function isCatalogVertical(value: unknown): value is CatalogVertical {
  return value === "CLOTHING" || value === "JEWELERY" || value === "FOOD";
}

export function toCatalogVertical(value: unknown, fallback: CatalogVertical = "CLOTHING"): CatalogVertical {
  return isCatalogVertical(value) ? value : fallback;
}
